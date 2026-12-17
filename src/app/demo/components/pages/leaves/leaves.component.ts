import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import {
  AttendanceLeavePolicy,
  AttendanceLeaveService,
  calculateWorkingLeaveDays,
  canDecideLeaveRequest,
  defaultPolicy,
  HalfDaySlot,
  HolidayItem,
  LeaveBalanceItem,
  LeaveDurationMode,
  LeaveRequestItem,
  LeaveStatus,
  leavesOverlap,
  LeaveTypeCode,
  toIsoDate
} from 'src/app/demo/service/attendance-leave.service';
import { attendanceCapabilities, AttendanceLeaveCapabilities } from 'src/app/core/session';

type LeavesTab = 'my-leaves' | 'approvals' | 'calendar' | 'policies';

interface CalendarDayCell {
  iso: string;
  dayNumber: number;
  inMonth: boolean;
  isWeekend: boolean;
  holiday?: HolidayItem;
  leaves: LeaveRequestItem[];
  shortageWarning: boolean;
}

@Component({
  selector: 'app-leaves',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './leaves.component.html',
  styleUrls: ['./leaves.component.scss']
})
export class LeavesComponent implements OnInit {
  caps: AttendanceLeaveCapabilities = attendanceCapabilities(null);
  currentUser: Record<string, any> = {};
  activeTab: LeavesTab = 'my-leaves';

  loading = true;
  loadError = '';
  submitError = '';
  saving = false;
  deciding = false;
  savingPolicy = false;

  policy: AttendanceLeavePolicy = defaultPolicy();
  balances: LeaveBalanceItem[] = [];
  myLeaves: LeaveRequestItem[] = [];
  approvalQueue: LeaveRequestItem[] = [];
  calendarLeaves: LeaveRequestItem[] = [];
  leaveReports: any[] = [];

  myStatusFilter: 'ALL' | LeaveStatus = 'ALL';
  queueFilter: 'PENDING' | 'ALL' = 'PENDING';
  selectedRequest: LeaveRequestItem | null = null;
  decisionComment = '';
  decisionError = '';

  editingId: string | null = null;
  selectedAttachment: File | null = null;
  attachmentError = '';

  leaveForm!: FormGroup;
  newHolidayDate: Date | null = null;
  newHolidayName = '';
  newHolidayHalfDay = false;

  calendarMonth = new Date();
  calendarCells: CalendarDayCell[] = [];

  readonly leaveTypeOptions: { label: string; code: LeaveTypeCode }[] = [
    { label: 'Casual Leave', code: 'CASUAL' },
    { label: 'Sick Leave', code: 'SICK' },
    { label: 'Paid Leave', code: 'PAID' },
    { label: 'Unpaid Leave', code: 'UNPAID' },
    { label: 'Others', code: 'OTHERS' }
  ];

  readonly durationModes: { label: string; code: LeaveDurationMode }[] = [
    { label: 'Full Day', code: 'FULL' },
    { label: 'Half Day', code: 'HALF' },
    { label: 'Multi-Day', code: 'MULTI' }
  ];

  readonly halfDaySlots: { label: string; code: HalfDaySlot }[] = [
    { label: 'First Half (Morning)', code: 'FIRST_HALF' },
    { label: 'Second Half (Afternoon)', code: 'SECOND_HALF' }
  ];

  readonly weekdayOptions = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  constructor(
    private readonly fb: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly leaveApi: AttendanceLeaveService,
    private readonly messages: MessageService,
    private readonly confirm: ConfirmationService
  ) {}

  ngOnInit(): void {
    try {
      const raw = localStorage.getItem('user') || sessionStorage.getItem('user') || '{}';
      this.currentUser = JSON.parse(raw);
    } catch {
      this.currentUser = {};
    }
    this.caps = attendanceCapabilities(this.currentUser);
    const requestedTab = this.route.snapshot?.queryParamMap?.get('tab') as LeavesTab | null;
    if (requestedTab === 'policies' && this.caps.canConfigurePolicies) {
      this.activeTab = 'policies';
    } else if (requestedTab === 'approvals' && this.caps.canApproveLeave) {
      this.activeTab = 'approvals';
    } else if (requestedTab === 'calendar') {
      this.activeTab = 'calendar';
    } else if (!this.caps.canPunchSelf && this.caps.canApproveLeave) {
      this.activeTab = 'approvals';
    } else {
      this.activeTab = 'my-leaves';
    }
    this.initForm();
    this.loadAll();
  }

  private initForm(): void {
    const today = new Date();
    const trimmedMin = (minLen: number) => (ctrl: { value: unknown }) => {
      const len = String(ctrl.value ?? '').trim().length;
      if (!len) return { required: true };
      return len < minLen ? { minlength: { requiredLength: minLen, actualLength: len } } : null;
    };
    this.leaveForm = this.fb.group({
      leaveType: ['CASUAL', Validators.required],
      durationMode: ['FULL', Validators.required],
      halfDaySlot: ['FIRST_HALF'],
      startDate: [today, Validators.required],
      endDate: [{ value: today, disabled: true }, Validators.required],
      reason: ['', [trimmedMin(3), Validators.maxLength(500)]]
    });
    this.leaveForm.controls['startDate'].valueChanges.subscribe((startVal: Date | null) => {
      if (!startVal) return;
      const mode = this.leaveForm.getRawValue().durationMode as LeaveDurationMode;
      const currentEnd = this.leaveForm.getRawValue().endDate;
      if (mode !== 'MULTI' || toIsoDate(currentEnd) < toIsoDate(startVal)) {
        this.leaveForm.controls['endDate'].setValue(startVal, { emitEvent: false });
      }
    });
  }

  loadAll(): void {
    this.loading = true;
    this.loadError = '';
    this.leaveApi.getPolicies().subscribe({
      next: (res: any) => {
        const data = res?.data;
        if (data && typeof data === 'object') {
          this.policy = { ...defaultPolicy(), ...data };
        }
        this.rebuildCalendar();
      },
      error: () => {
        this.policy = defaultPolicy();
        this.rebuildCalendar();
      }
    });

    this.leaveApi.getMyLeaveBalances().subscribe({
      next: (res: any) => {
        this.balances = this.normalizeBalances(res?.data);
      },
      error: () => {
        this.balances = this.normalizeBalances(null);
      }
    });

    this.leaveApi.getMyLeaves().subscribe({
      next: (res: any) => {
        this.myLeaves = this.normalizeRequests(res?.data);
        this.loading = false;
      },
      error: (err: any) => {
        this.myLeaves = [];
        this.loading = false;
        this.loadError = (err?.status === 404 || err?.status === 0)
          ? 'Leave Management API (/api/leaves) is unavailable on the backend server (HTTP ' + (err?.status || 0) + '). Ensure the backend Leave endpoints are running.'
          : (err?.error?.message || 'Unable to load leave records right now.');
      }
    });

    if (this.caps.canApproveLeave || this.caps.canViewTeamAttendance) {
      this.loadTeamLeaves();
      this.loadReports();
    }
  }

  loadTeamLeaves(): void {
    this.leaveApi.getLeaveRequests().subscribe({
      next: (res: any) => {
        this.approvalQueue = this.normalizeRequests(res?.data);
        this.calendarLeaves = this.approvalQueue.filter(r => ['APPROVED', 'PENDING'].includes(r.status));
        if (!this.selectedRequest && this.visibleQueue.length) {
          this.selectedRequest = this.visibleQueue[0];
        } else if (this.selectedRequest) {
          this.selectedRequest = this.approvalQueue.find(r => r._id === this.selectedRequest?._id) || this.visibleQueue[0] || null;
        }
        this.rebuildCalendar();
      },
      error: () => {
        this.approvalQueue = [];
      }
    });
  }

  loadReports(): void {
    this.leaveApi.getLeaveReports({ year: new Date().getFullYear() }).subscribe({
      next: (res: any) => {
        this.leaveReports = Array.isArray(res?.data) ? res.data : [];
      },
      error: () => {
        this.leaveReports = [];
      }
    });
  }

  private normalizeBalances(raw: any): LeaveBalanceItem[] {
    const list = Array.isArray(raw) ? raw : [];
    const byCode = new Map<string, any>(list.map(item => [String(item?.leaveType || item?.code || '').toUpperCase(), item]));
    return this.policy.leaveTypes.map(cfg => {
      const hit = byCode.get(cfg.code) || {};
      const allocated = Number(hit.allocated ?? cfg.annualAllowance ?? 0);
      const carryForward = Number(hit.carryForward ?? 0);
      const used = Number(hit.used ?? 0);
      const pending = Number(hit.pending ?? 0);
      const available = Number(hit.available ?? Math.max(0, allocated + carryForward - used - pending));
      return {
        leaveType: cfg.code,
        label: cfg.label,
        allocated,
        carryForward,
        used,
        pending,
        available,
        paid: cfg.paid
      };
    });
  }

  private normalizeRequests(raw: any): LeaveRequestItem[] {
    const rows = Array.isArray(raw) ? raw : raw?.requests || [];
    return rows.map((item: any) => {
      const staffObj = item?.staffId && typeof item.staffId === 'object' ? item.staffId : null;
      return {
        _id: String(item?._id || item?.id || ''),
        staffId: String(staffObj?._id || staffObj?.id || item?.staffId || ''),
        employeeName: item?.employeeName || staffObj?.staffname || staffObj?.name || 'Clinic Member',
        employeeRole: String(item?.employeeRole || staffObj?.role || staffObj?.profileRole || 'STAFF').toUpperCase(),
        department: item?.department || staffObj?.department || 'General',
        leaveType: String(item?.leaveType || 'CASUAL').toUpperCase() as LeaveTypeCode,
        durationMode: String(item?.durationMode || 'FULL').toUpperCase() as LeaveDurationMode,
        halfDaySlot: item?.halfDaySlot || null,
        startDate: toIsoDate(item?.startDate),
        endDate: toIsoDate(item?.endDate || item?.startDate),
        days: Number(item?.days ?? 1),
        reason: String(item?.reason || ''),
        attachmentName: item?.attachmentName || item?.attachments?.[0]?.fileName || '',
        attachmentUrl: item?.attachmentUrl || item?.attachments?.[0]?.url || '',
        status: String(item?.status || 'PENDING').toUpperCase() as LeaveStatus,
        reviewerComment: item?.reviewerComment || '',
        reviewedByName: item?.reviewedByName || item?.reviewedBy?.staffname || item?.reviewedBy?.name || '',
        reviewedAt: item?.reviewedAt || '',
        conflictWarning: item?.conflictWarning || '',
        createdAt: item?.createdAt || ''
      };
    });
  }

  setTab(tab: LeavesTab): void {
    this.activeTab = tab;
    if (tab === 'calendar') this.rebuildCalendar();
  }

  onDurationModeChange(mode: LeaveDurationMode): void {
    this.submitError = '';
    this.leaveForm.patchValue({ durationMode: mode });
    const endCtrl = this.leaveForm.controls['endDate'];
    if (mode !== 'MULTI') {
      endCtrl.setValue(this.leaveForm.getRawValue().startDate, { emitEvent: false });
      endCtrl.disable({ emitEvent: false });
    } else {
      endCtrl.enable({ emitEvent: false });
      const raw = this.leaveForm.getRawValue();
      if (toIsoDate(raw.endDate) < toIsoDate(raw.startDate)) {
        endCtrl.setValue(raw.startDate, { emitEvent: false });
      }
    }
  }

  get calculatedDays(): number {
    const { startDate, endDate, durationMode } = this.leaveForm.getRawValue();
    return calculateWorkingLeaveDays(startDate, endDate, durationMode, this.policy.weekendDays, this.policy.holidays);
  }

  get selectedBalance(): LeaveBalanceItem | undefined {
    const code = this.leaveForm.getRawValue().leaveType as LeaveTypeCode;
    return this.balances.find(b => b.leaveType === code);
  }

  get hasInsufficientBalance(): boolean {
    const code = this.leaveForm.getRawValue().leaveType as LeaveTypeCode;
    if (code === 'UNPAID') return false;
    const bal = this.selectedBalance;
    if (!bal) return false;
    const editingExistingDays = this.editingId
      ? (this.myLeaves.find(l => l._id === this.editingId && l.leaveType === code)?.days || 0)
      : 0;
    return this.calculatedDays > (bal.available + editingExistingDays);
  }

  get overlappingRequest(): LeaveRequestItem | undefined {
    const { startDate, endDate, durationMode, halfDaySlot } = this.leaveForm.getRawValue();
    const startIso = toIsoDate(startDate);
    const endIso = durationMode === 'MULTI' ? toIsoDate(endDate) : startIso;
    if (!startIso || !endIso) return undefined;
    return this.myLeaves.find(existing =>
      existing._id !== this.editingId &&
      ['PENDING', 'APPROVED'].includes(existing.status) &&
      leavesOverlap(
        { startDate: startIso, endDate: endIso, durationMode, halfDaySlot },
        existing
      )
    );
  }

  get visibleMyLeaves(): LeaveRequestItem[] {
    if (this.myStatusFilter === 'ALL') return this.myLeaves;
    return this.myLeaves.filter(item => item.status === this.myStatusFilter);
  }

  get visibleQueue(): LeaveRequestItem[] {
    if (this.queueFilter === 'ALL') return this.approvalQueue;
    return this.approvalQueue.filter(item => item.status === 'PENDING');
  }

  get pendingQueueCount(): number {
    return this.approvalQueue.filter(item => item.status === 'PENDING').length;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    input.value = '';
    this.attachmentError = '';
    if (!file) return;
    if (!/\.(pdf|png|jpe?g)$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
      this.attachmentError = 'Upload a PDF, PNG, or JPG file up to 5 MB.';
      return;
    }
    this.selectedAttachment = file;
  }

  submitLeave(): void {
    this.submitError = '';
    this.leaveForm.markAllAsTouched();
    if (this.saving) return;
    if (this.leaveForm.invalid) {
      this.submitError = 'Please complete all required leave fields (enter a reason of at least 3 characters).';
      this.messages.add({ severity: 'warn', summary: 'Check leave form', detail: this.submitError });
      return;
    }
    if (this.calculatedDays <= 0) {
      this.submitError = 'Selected dates contain 0 working days (weekend or clinic holiday). Pick a working date.';
      this.messages.add({ severity: 'warn', summary: 'No working days', detail: this.submitError });
      return;
    }
    if (this.overlappingRequest) {
      this.submitError = `Overlaps with existing ${this.overlappingRequest.status.toLowerCase()} leave (${this.overlappingRequest.startDate} to ${this.overlappingRequest.endDate}).`;
      this.messages.add({ severity: 'warn', summary: 'Overlapping leave', detail: this.submitError });
      return;
    }
    if (this.hasInsufficientBalance) {
      this.submitError = `Insufficient ${this.leaveForm.getRawValue().leaveType} balance (${this.selectedBalance?.available ?? 0}d available).`;
      this.messages.add({ severity: 'warn', summary: 'Insufficient balance', detail: this.submitError });
      return;
    }

    const v = this.leaveForm.getRawValue();
    const startIso = toIsoDate(v.startDate);
    const endIso = v.durationMode === 'MULTI' ? toIsoDate(v.endDate) : startIso;
    let payload: Record<string, unknown> | FormData;

    if (this.selectedAttachment) {
      const formData = new FormData();
      formData.append('leaveType', v.leaveType);
      formData.append('durationMode', v.durationMode);
      if (v.durationMode === 'HALF') formData.append('halfDaySlot', v.halfDaySlot);
      formData.append('startDate', startIso);
      formData.append('endDate', endIso);
      formData.append('days', String(this.calculatedDays));
      formData.append('reason', String(v.reason || '').trim());
      formData.append('attachment', this.selectedAttachment);
      payload = formData;
    } else {
      payload = {
        leaveType: v.leaveType,
        durationMode: v.durationMode,
        halfDaySlot: v.durationMode === 'HALF' ? v.halfDaySlot : null,
        startDate: startIso,
        endDate: endIso,
        days: this.calculatedDays,
        reason: String(v.reason || '').trim()
      };
    }

    this.saving = true;
    const request$ = this.editingId
      ? this.leaveApi.updateLeave(this.editingId, payload)
      : this.leaveApi.applyLeave(payload);

    request$.subscribe({
      next: () => {
        this.saving = false;
        this.submitError = '';
        this.messages.add({
          severity: 'success',
          summary: this.editingId ? 'Leave updated' : 'Leave submitted',
          detail: this.editingId ? 'Pending leave request updated.' : 'Your leave request has been submitted for review.'
        });
        this.resetForm();
        this.loadAll();
      },
      error: (err: any) => {
        this.saving = false;
        this.submitError = (err?.status === 404 || err?.status === 0)
          ? 'Could not submit leave: Backend endpoint POST /api/leaves returned HTTP ' + (err?.status || 0) + '. Add/start the backend Leave APIs to save live requests.'
          : (err?.error?.message || 'Unable to submit leave request. Please try again.');
        this.messages.add({ severity: 'error', summary: 'Could not save leave', detail: this.submitError });
      }
    });
  }

  editPending(item: LeaveRequestItem): void {
    if (item.status !== 'PENDING') return;
    this.editingId = item._id;
    this.submitError = '';
    this.selectedAttachment = null;
    this.onDurationModeChange(item.durationMode);
    this.leaveForm.patchValue({
      leaveType: item.leaveType,
      durationMode: item.durationMode,
      halfDaySlot: item.halfDaySlot || 'FIRST_HALF',
      startDate: new Date(`${item.startDate}T00:00:00`),
      endDate: new Date(`${item.endDate}T00:00:00`),
      reason: item.reason
    });
    this.setTab('my-leaves');
  }

  resetForm(): void {
    this.editingId = null;
    this.selectedAttachment = null;
    this.attachmentError = '';
    this.initForm();
  }

  confirmWithdraw(item: LeaveRequestItem): void {
    if (item.status !== 'PENDING') return;
    this.confirm.confirm({
      message: `Withdraw your pending ${item.leaveType.toLowerCase()} leave (${item.startDate}${item.endDate !== item.startDate ? ' to ' + item.endDate : ''})?`,
      header: 'Withdraw Leave Request',
      icon: 'pi pi-exclamation-triangle',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.leaveApi.withdrawLeave(item._id).subscribe({
          next: () => {
            this.messages.add({ severity: 'success', summary: 'Request withdrawn', detail: 'Pending leave balance has been restored.' });
            if (this.editingId === item._id) this.resetForm();
            this.loadAll();
          },
          error: (err: any) => {
            this.messages.add({ severity: 'error', summary: 'Could not withdraw', detail: err?.error?.message || 'Unable to withdraw this request.' });
          }
        });
      }
    });
  }

  selectRequest(item: LeaveRequestItem): void {
    this.selectedRequest = item;
    this.decisionComment = '';
    this.decisionError = '';
  }

  canDecide(item: LeaveRequestItem | null): { allowed: boolean; reason?: string } {
    if (!item) return { allowed: false };
    return canDecideLeaveRequest(item, this.currentUser);
  }

  decideSelected(decision: 'APPROVED' | 'REJECTED'): void {
    const req = this.selectedRequest;
    if (!req || this.deciding) return;
    const guard = this.canDecide(req);
    if (!guard.allowed) {
      this.decisionError = guard.reason || 'Action not allowed.';
      return;
    }
    const note = this.decisionComment.trim();
    if (decision === 'REJECTED' && note.length < 3) {
      this.decisionError = 'Please enter a rejection reason so the employee knows why it was declined.';
      return;
    }
    this.decisionError = '';
    this.deciding = true;
    const call$ = decision === 'APPROVED'
      ? this.leaveApi.approveLeave(req._id, note)
      : this.leaveApi.rejectLeave(req._id, note);

    call$.subscribe({
      next: () => {
        this.deciding = false;
        this.decisionComment = '';
        this.messages.add({
          severity: 'success',
          summary: decision === 'APPROVED' ? 'Leave approved' : 'Leave rejected',
          detail: decision === 'APPROVED'
            ? `${req.employeeName} marked On Leave for ${req.startDate}${req.endDate !== req.startDate ? ' – ' + req.endDate : ''}.`
            : `Request rejected and ${req.employeeName} notified.`
        });
        this.loadAll();
      },
      error: (err: any) => {
        this.deciding = false;
        this.decisionError = err?.error?.message || 'Unable to process this decision.';
      }
    });
  }

  shiftCalendarMonth(delta: number): void {
    const next = new Date(this.calendarMonth.getFullYear(), this.calendarMonth.getMonth() + delta, 1);
    this.calendarMonth = next;
    this.rebuildCalendar();
  }

  get calendarMonthLabel(): string {
    return this.calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  rebuildCalendar(): void {
    const year = this.calendarMonth.getFullYear();
    const month = this.calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    const cells: CalendarDayCell[] = [];

    for (let i = 0; i < 35; i++) {
      const cur = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toIsoDate(cur);
      const weekday = cur.toLocaleDateString('en-US', { weekday: 'short' });
      const leaves = this.calendarLeaves.filter(l => l.startDate <= iso && l.endDate >= iso);
      const approvedCount = leaves.filter(l => l.status === 'APPROVED').length;
      cells.push({
        iso,
        dayNumber: cur.getDate(),
        inMonth: cur.getMonth() === month,
        isWeekend: this.policy.weekendDays.includes(weekday),
        holiday: this.policy.holidays.find(h => h.date === iso),
        leaves,
        shortageWarning: approvedCount >= 2 || leaves.some(l => !!l.conflictWarning)
      });
    }
    this.calendarCells = cells;
  }

  exportLeavesCsv(): void {
    const source = this.approvalQueue.length ? this.approvalQueue : this.myLeaves;
    const headers = ['Employee', 'Department', 'Type', 'Mode', 'Start Date', 'End Date', 'Days', 'Status', 'Reason', 'Reviewer Note'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = source.map(r => [r.employeeName, r.department || '', r.leaveType, r.durationMode, r.startDate, r.endDate, r.days, r.status, r.reason, r.reviewerComment || '']);
    const csv = [headers.map(esc).join(','), ...rows.map(row => row.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `leave-report-${toIsoDate(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.messages.add({ severity: 'success', summary: 'Report exported', detail: 'Downloaded leave report CSV.' });
  }

  toggleWeekend(day: string): void {
    const exists = this.policy.weekendDays.includes(day);
    this.policy.weekendDays = exists
      ? this.policy.weekendDays.filter(d => d !== day)
      : [...this.policy.weekendDays, day];
  }

  addHoliday(): void {
    const iso = toIsoDate(this.newHolidayDate);
    const name = this.newHolidayName.trim();
    if (!iso || !name) return;
    if (this.policy.holidays.some(h => h.date === iso)) {
      this.messages.add({ severity: 'warn', summary: 'Duplicate holiday', detail: 'A holiday already exists on this date.' });
      return;
    }
    this.policy.holidays = [...this.policy.holidays, { date: iso, name, isHalfDay: this.newHolidayHalfDay }].sort((a, b) => a.date.localeCompare(b.date));
    this.newHolidayDate = null;
    this.newHolidayName = '';
    this.newHolidayHalfDay = false;
  }

  removeHoliday(date: string): void {
    this.policy.holidays = this.policy.holidays.filter(h => h.date !== date);
  }

  savePolicies(): void {
    if (this.savingPolicy || !this.caps.canConfigurePolicies) return;
    this.savingPolicy = true;
    this.leaveApi.updatePolicies(this.policy).subscribe({
      next: () => {
        this.savingPolicy = false;
        this.messages.add({ severity: 'success', summary: 'Policies saved', detail: 'Attendance schedule and leave allowances updated.' });
        this.rebuildCalendar();
      },
      error: (err: any) => {
        this.savingPolicy = false;
        this.messages.add({ severity: 'error', summary: 'Policy update failed', detail: err?.error?.message || 'Unable to save policy changes.' });
      }
    });
  }

  statusTone(status: string): string {
    switch (status) {
      case 'APPROVED': return 'tone-mint';
      case 'PENDING': return 'tone-peach';
      case 'REJECTED': return 'tone-rose';
      default: return 'tone-muted';
    }
  }
}
