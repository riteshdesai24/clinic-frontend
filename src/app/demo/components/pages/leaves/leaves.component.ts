import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';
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
  weekday: string;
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
  policyReady = false;
  historyReady = false;
  private unconfirmed?: {
    id: string | null; leaveType: LeaveTypeCode; durationMode: string; halfDaySession: HalfDaySlot | null;
    startDate: string; endDate: string; reason: string; hadFile: boolean;
  };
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
  readonly calendarWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  readonly todayIso = toIsoDate(new Date());
  selectedDate = '';
  agenda: CalendarDayCell[] = [];

  selectDay(iso: string): void {
    this.selectedDate = this.selectedDate === iso ? '' : iso;
    this.updateAgenda();
  }

  private updateAgenda(): void {
    this.agenda = this.calendarCells.filter(day => day.inMonth &&
      (this.selectedDate ? day.iso === this.selectedDate : day.holiday || day.leaves.length));
  }

  private savedHolidays: AttendanceLeavePolicy['holidays'] = [];
  get leaveTypeOptions() { return this.policy.leaveTypes; }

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
    this.balances = [];
    this.policyReady = false;
    this.historyReady = false;
    forkJoin({
      policy: this.leaveApi.getPolicies(),
      balances: this.leaveApi.getMyLeaveBalances().pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ policy, balances }) => {
        this.policy = { ...defaultPolicy(), ...policy?.data };
        this.savedHolidays = [...this.policy.holidays];
        if (!this.policy.leaveTypes.some(t => t.code === this.leaveForm.value.leaveType)) {
          this.leaveForm.patchValue({ leaveType: this.policy.leaveTypes[0]?.code });
        }
        if (policy.capabilities?.canApproveLeave && !this.caps.canApproveLeave) {
          this.caps.canApproveLeave = true;
          if (!this.caps.canViewTeamAttendance) this.loadTeamLeaves();
        }
        this.policyReady = true;
        if (Array.isArray(balances?.data)) {
          this.balances = this.normalizeBalances(balances.data);
        } else {
          this.loadError = 'Could not load your leave balances. Retry before applying.';
        }
        this.rebuildCalendar();
      },
      error: () => {
        if (!this.unconfirmed) this.loadError = 'Could not load the clinic policy or your leave balances. Retry before making changes.';
      }
    });

    this.leaveApi.getMyLeaves().subscribe({
      next: (res: any) => {
        this.historyReady = true;
        this.myLeaves = this.normalizeRequests(res?.data);
        this.checkUnconfirmedSave();
        if (!this.caps.canApproveLeave && !this.caps.canViewTeamAttendance) {
          this.calendarLeaves = this.myLeaves.filter(r => ['APPROVED', 'PENDING'].includes(r.status));
          this.rebuildCalendar();
        }
        this.loading = false;
      },
      error: (err: any) => {
        this.myLeaves = [];
        this.loading = false;
        if (this.unconfirmed) this.submitError = 'Your draft is still here. Reconnect to check whether it was saved.';
        this.loadError = this.unconfirmed
          ? 'Could not verify your request. Reconnect and select Retry to check your history without submitting again.'
          : 'Could not load your leave history. Check your connection and retry.';
      }
    });

    if (this.caps.canApproveLeave || this.caps.canViewTeamAttendance) {
      this.loadTeamLeaves();
      if (this.caps.canExportReports) this.loadReports();
    }
  }

  loadTeamLeaves(): void {
    this.leaveApi.getLeaveRequests().subscribe({
      next: (res: any) => {
        this.approvalQueue = this.normalizeRequests(res?.data);
        this.calendarLeaves = this.approvalQueue.filter(r => ['APPROVED', 'PENDING'].includes(r.status));
        this.setQueueFilter(this.queueFilter);
        this.rebuildCalendar();
      },
      error: () => {
        this.approvalQueue = [];
        this.calendarLeaves = [];
        this.setQueueFilter(this.queueFilter);
        this.rebuildCalendar();
        if (!this.unconfirmed) this.loadError = 'Could not load team leave requests. Retry to refresh the queue.';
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
        employeeRole: String(item?.employeeRole || staffObj?.role || staffObj?.profileRole || 'Staff').toUpperCase(),
        department: item?.department || staffObj?.department || 'General',
        leaveType: String(item?.leaveType || 'CASUAL').toUpperCase() as LeaveTypeCode,
        durationMode: String(item?.durationMode || 'FULL').toUpperCase().replace(/_DAY$/, '') as LeaveDurationMode,
        halfDaySlot: item?.halfDaySession || item?.halfDaySlot || null,
        startDate: toIsoDate(item?.startDate),
        endDate: toIsoDate(item?.endDate || item?.startDate),
        days: Number(item?.billableDays ?? item?.days ?? 1),
        reason: String(item?.reason || ''),
        workingDates: item?.workingDates,
        attachmentId: item?.attachmentId,
        attachmentName: item?.attachmentName || item?.attachments?.[0]?.fileName || '',
        attachmentUrl: item?.attachmentUrl || item?.attachments?.[0]?.url || '',
        status: String(item?.status || 'PENDING').toUpperCase() as LeaveStatus,
        reviewerComment: item?.reviewComment || item?.reviewerComment || '',
        reviewedByName: item?.reviewedByName || item?.reviewedBy?.staffname || item?.reviewedBy?.name || '',
        reviewedAt: item?.reviewedAt || '',
        conflictWarning: item?.conflictWarning || (item?.conflictSummary?.shortageWarning ? 'Coverage below clinic minimum' : ''),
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
    // A different year's allowance is checked by the API for each affected year.
    const { startDate, endDate } = this.leaveForm.getRawValue();
    const year = String(new Date().getFullYear());
    if ([startDate, endDate].some(d => d && !toIsoDate(d).startsWith(year))) return false;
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

  private checkUnconfirmedSave(): void {
    const pending = this.unconfirmed;
    if (!pending) return;
    this.unconfirmed = undefined;
    const match = this.myLeaves.find(item =>
      (!pending.id || item._id === pending.id) && ['PENDING', 'APPROVED'].includes(item.status) &&
      item.leaveType === pending.leaveType && item.durationMode + '_DAY' === pending.durationMode &&
      item.halfDaySlot === pending.halfDaySession && item.startDate === pending.startDate &&
      item.endDate === pending.endDate && item.reason === pending.reason);
    if (!match) {
      this.submitError = 'Your changes are not in request history yet. Review the dates and try again.';
      return;
    }
    this.submitError = '';
    this.myStatusFilter = 'ALL';
    this.messages.add({
      severity: pending.hadFile ? 'warn' : 'success', summary: 'Request found in history',
      detail: pending.hadFile ? 'Check the supporting document. Edit the pending request to attach it if needed.'
        : 'Your leave request is already recorded. No need to submit again.'
    });
    this.resetForm();
  }

  submitLeave(): void {
    this.submitError = '';
    this.leaveForm.markAllAsTouched();
    if (this.saving || !this.historyReady || !this.balances.length) return;
    const values = this.leaveForm.getRawValue();
    const type = this.policy.leaveTypes.find(t => t.code === values.leaveType);
    if (!type || (values.durationMode === 'HALF' && type.allowHalfDay === false)) {
      this.submitError = 'Select a leave type that supports this duration.';
      return;
    }
    const existing = this.myLeaves.find(item => item._id === this.editingId);
    if (this.calculatedDays > type.requiresDocumentAfterDays && !this.selectedAttachment &&
        !existing?.attachmentUrl && !existing?.attachmentName) {
      this.submitError = 'Attach a supporting document for leave longer than ' + type.requiresDocumentAfterDays + ' days.';
      return;
    }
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
    const payload = {
      leaveType: v.leaveType, durationMode: v.durationMode + '_DAY',
      halfDaySession: v.durationMode === 'HALF' ? v.halfDaySlot : null,
      startDate: startIso, endDate: endIso, reason: String(v.reason || '').trim()
    };
    this.saving = true;
    const attempt = { ...payload, id: this.editingId, hadFile: !!this.selectedAttachment };
    this.leaveApi.saveLeave(this.editingId, payload, this.selectedAttachment).subscribe({
      next: result => {
        this.saving = false;
        this.submitError = '';
        if (result.uploadFailed) {
          this.messages.add({ severity: 'warn', summary: 'Leave saved without document',
            detail: 'Edit your pending request to retry the attachment upload.' });
        } else this.messages.add({
          severity: 'success',
          summary: this.editingId ? 'Leave updated' : 'Leave submitted',
          detail: this.editingId ? 'Pending leave request updated.' : 'Your leave request has been submitted for review.'
        });
        this.resetForm();
        this.loadAll();
      },
      error: (err: any) => {
        this.saving = false;
        if (err?.status === 0) {
          // A lost response can follow a committed write. Refresh reads only.
          this.unconfirmed = attempt;
          this.submitError = 'Connection interrupted. Checking your request history…';
          this.loadAll();
          return;
        }
        this.submitError = err?.status === 404
          ? 'Leave request unavailable (HTTP 404). Refresh your history and try again.'
          : (err?.error?.message || 'Unable to save your leave request. Please try again.');
        this.messages.add({ severity: 'error', summary: 'Could not save leave', detail: this.submitError });
      }
    });
  }

  editPending(item: LeaveRequestItem): void {
    if (item.status !== 'PENDING') return;
    this.editingId = item._id;
    this.submitError = '';
    this.selectedAttachment = null;
    this.attachmentError = '';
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
      acceptLabel: 'Withdraw',
      rejectLabel: 'Keep request',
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

  setQueueFilter(filter: 'PENDING' | 'ALL'): void {
    this.queueFilter = filter;
    const rows = this.visibleQueue;
    const current = rows.find(row => row._id === this.selectedRequest?._id);
    if (current) this.selectedRequest = current;
    else this.selectRequest(rows.find(row => this.canDecide(row).allowed) ?? rows[0] ?? null);
  }

  selectRequest(item: LeaveRequestItem | null): void {
    this.selectedRequest = item;
    this.decisionComment = '';
    this.decisionError = '';
  }

  canDecide(item: LeaveRequestItem | null): { allowed: boolean; reason?: string } {
    if (!item) return { allowed: false };
    return canDecideLeaveRequest(item, { ...this.currentUser, canApproveLeave: this.caps.canApproveLeave });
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
        this.selectedRequest = null;
        this.approvalQueue = [];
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

  resetCalendar(): void {
    this.selectedDate = '';
    this.calendarMonth = new Date();
    this.rebuildCalendar();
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

    const lastDay = new Date(year, month + 1, 0).getDate();
    const cellCount = Math.ceil((startOffset + lastDay) / 7) * 7;
    for (let i = 0; i < cellCount; i++) {
      const cur = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toIsoDate(cur);
      const weekday = cur.toLocaleDateString('en-US', { weekday: 'short' });
      const leaves = this.calendarLeaves.filter(l => l.workingDates ? l.workingDates.includes(iso) : l.startDate <= iso && l.endDate >= iso);
      const approvedCount = leaves.filter(l => l.status === 'APPROVED').length;
      cells.push({
        iso,
        weekday,
        dayNumber: cur.getDate(),
        inMonth: cur.getMonth() === month,
        isWeekend: this.policy.weekendDays.includes(weekday),
        holiday: this.policy.holidays.find(h => h.date === iso),
        leaves,
        shortageWarning: approvedCount >= 2 || leaves.some(l => !!l.conflictWarning)
      });
    }
    this.calendarCells = cells;
    if (!cells.some(day => day.inMonth && day.iso === this.selectedDate)) this.selectedDate = '';
    this.updateAgenda();
  }

  private download(blob: Blob, name: string): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  downloadProof(item: LeaveRequestItem): void {
    if (!item.attachmentId) return;
    this.leaveApi.downloadProof(item._id, item.attachmentId).subscribe({
      next: blob => this.download(blob, item.attachmentName || 'document'),
      error: () => this.messages.add({ severity: 'error', summary: 'Could not download document' })
    });
  }

  exportLeavesCsv(): void {
    if (!this.caps.canExportReports) return;
    this.leaveApi.exportLeaveReport({ format: 'csv' }).subscribe({
      next: blob => this.download(blob, `leave-report-${toIsoDate(new Date())}.csv`),
      error: err => this.messages.add({ severity: 'error', summary: 'Export failed',
        detail: err.status === 413 ? 'The report exceeds 5,000 leave records.' : 'Could not download the report.' })
    });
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
    if (!this.policyReady) return;
    const inRange = (value: number, min: number, max: number) =>
      Number.isFinite(value) && value >= min && value <= max;
    const p = this.policy;
    if (!p.shiftStart || !inRange(p.missedCheckoutHours, 4, 48) ||
        !inRange(p.graceMinutes, 0, 240) || !inRange(p.halfDayHours, 0.5, 12) ||
        !inRange(p.minCoveragePercent, 0, 100) ||
        p.leaveTypes.some(t => !inRange(t.annualAllowance, 0, 365) ||
          !inRange(t.carryForwardMax, 0, 30) || !inRange(t.requiresDocumentAfterDays, 1, 30))) {
      this.messages.add({ severity: 'warn', summary: 'Check policy settings', detail: 'Complete shift times and check the allowed ranges for all numeric fields.' });
      return;
    }
    this.savingPolicy = true;
    this.leaveApi.updatePolicies(this.policy, this.savedHolidays).subscribe({
      next: () => {
        this.savingPolicy = false;
        this.messages.add({ severity: 'success', summary: 'Policies saved', detail: 'Attendance schedule and leave allowances updated.' });
        this.loadAll();
      },
      error: (err: any) => {
        this.loadAll();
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
