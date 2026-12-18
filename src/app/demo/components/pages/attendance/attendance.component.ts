import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { MessageService } from 'primeng/api';
import { attendanceCapabilities, AttendanceLeaveCapabilities, clinicViewRole } from 'src/app/core/session';
import { AuthService } from 'src/app/demo/service/auth.service';
import {
  AttendanceLeaveService,
  AttendanceStatus,
  formatElapsedSeconds,
  formatMinutesToDuration,
  toIsoDate
} from 'src/app/demo/service/attendance-leave.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  selector: 'app-attendance',
  templateUrl: './attendance.component.html',
  styleUrls: ['./attendance.component.scss']
})
export class AttendanceComponent implements OnInit, OnDestroy {
  role = '';
  caps: AttendanceLeaveCapabilities = attendanceCapabilities(null);
  today: any = null;
  records: any[] = [];
  summary: any[] = [];
  auditLogs: any[] = [];
  loading = true;
  todayLoading = false;
  todayFailed = false;
  auditFailed = false;
  private todayRequest?: Subscription;
  auditLoading = false;
  working = false;
  activeSection: 'monitor' | 'audit' = 'monitor';

  page = 1;
  readonly pageSize = 10;
  totalRecords = 0;

  // Live timer
  liveDuration = '00:00:00';
  private timerHandle?: ReturnType<typeof setInterval>;

  // Team filters
  filtersExpanded = false;

  get activeFilterCount(): number {
    return [this.selectedDepartment, this.selectedStatus, this.selectedDate].filter(Boolean).length;
  }

  searchQuery = '';
  selectedDepartment = '';
  selectedStatus = '';
  selectedDate: Date | null = null;

  // Correction modal
  correctionVisible = false;
  savingCorrection = false;
  correctingRecord: any = null;
  correctionStatus: AttendanceStatus = 'PRESENT';
  correctionClockIn = '';
  correctionClockOut = '';
  correctionReason = '';
  correctionError = '';

  readonly statusOptions = [
    { label: 'All statuses', value: '' },
    { label: 'Present', value: 'PRESENT' },
    { label: 'Late', value: 'LATE' },
    { label: 'On Leave', value: 'ON_LEAVE' },
    { label: 'Half Day', value: 'HALF_DAY' },
    { label: 'Checked Out', value: 'CHECKED_OUT' },
    { label: 'Absent', value: 'ABSENT' },
    { label: 'Missed Check-Out', value: 'MISSED_CHECKOUT' }
  ];

  readonly correctionStatusOptions: { label: string; value: AttendanceStatus }[] = [
    { label: 'Present', value: 'PRESENT' },
    { label: 'Late', value: 'LATE' },
    { label: 'Half Day', value: 'HALF_DAY' },
    { label: 'Checked Out', value: 'CHECKED_OUT' },
    { label: 'On Leave', value: 'ON_LEAVE' },
    { label: 'Absent', value: 'ABSENT' }
  ];

  exporting = false;
  teamTotals?: { total: number; present: number; absent: number; late: number; onLeave: number; checkedOut: number };
  personalTotals?: { present: number; halfDay: number; late: number; onLeave: number; totalMinutes: number };
  private summaryRequest?: Subscription;
  private listRequest?: Subscription;

  constructor(
    private readonly api: AuthService,
    private readonly leaveApi: AttendanceLeaveService,
    private readonly messages: MessageService
  ) {}

  ngOnDestroy(): void {
    this.summaryRequest?.unsubscribe();
    this.todayRequest?.unsubscribe();
    this.listRequest?.unsubscribe();
    if (this.timerHandle) clearInterval(this.timerHandle);
  }

  ngOnInit(): void {
    try {
      const storedUser = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
      this.role = clinicViewRole(storedUser);
      this.caps = attendanceCapabilities(storedUser);
    } catch {
      this.role = '';
      this.caps = attendanceCapabilities(null);
    }
    if (this.role === 'Owner') this.loadRecords(1);

    else this.loading = false;
  }

  load(): void {
    if(!this.caps.canPunchSelf)return;
    this.todayLoading = true;
    this.todayFailed = false;
    this.todayRequest = this.api.getTodayAttendance().subscribe({
      next: (response: any) => {
        this.today = response?.data || null;
        this.todayLoading = false;
        this.syncLiveTimer();
      },
      error: (error: any) => {
        this.todayLoading = false;
        this.todayFailed = true;
        this.today = null;
        this.syncLiveTimer();
        this.messages.add({ severity: 'error', summary: 'Attendance unavailable', detail: error?.error?.message || 'Unable to load today’s attendance.' });
      }
    });
    this.loadRecords(1);
  }

  private syncLiveTimer(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = undefined;
    }
    const update = () => {
      if (this.today?.clockIn && !this.today?.clockOut) {
        const started = new Date(this.today.clockIn).getTime();
        if (Number.isFinite(started)) {
          this.liveDuration = formatElapsedSeconds((Date.now() - started) / 1000);
          return;
        }
      }
      if (this.today?.durationMinutes != null) {
        this.liveDuration = formatMinutesToDuration(this.today.durationMinutes);
      } else {
        this.liveDuration = '00:00:00';
      }
    };
    update();
    if (this.today?.clockIn && !this.today?.clockOut) {
      this.timerHandle = setInterval(update, 1000);
    }
  }

  private filters(): Record<string, string | number> {
    const params: Record<string, string | number> = {};
    if (this.role === 'Owner' || this.caps.canViewTeamAttendance) {
      if (this.searchQuery.trim()) params['search'] = this.searchQuery.trim();
      if (this.selectedDepartment) params['department'] = this.selectedDepartment;
      if (this.selectedStatus) params['status'] = this.selectedStatus;
      if (this.selectedDate) params['date'] = toIsoDate(this.selectedDate);
    }
    return params;
  }

  private loadRecords(page: number): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    const filters = this.filters();
    const params = { ...filters, page, limit: this.pageSize };
    if (this.caps.canViewTeamAttendance) {
      this.summaryRequest?.unsubscribe();
      this.summaryRequest = this.api.getAttendanceSummary(filters).subscribe({
        next: response => this.summary = response?.data ?? [],
        error: () => this.summary = []
      });
    }
    const request = (this.role === 'Owner' || this.caps.canViewTeamAttendance)
      ? this.api.getAttendanceList(params)
      : this.api.getMyAttendance(params);

    this.listRequest = request.subscribe({
      next: response => {
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) { this.loadRecords(lastPage); return; }
        this.teamTotals = response.summary;
        this.personalTotals = response.monthlySummary;
        this.records = response.data ?? [];
        this.totalRecords = response.count ?? this.records.length;
        this.page = page;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.records = [];
        this.teamTotals = undefined;
        this.personalTotals = undefined;
        this.totalRecords = 0;
        this.messages.add({ severity: 'error', summary: 'Attendance unavailable', detail: error?.error?.message || 'Unable to load attendance records.' });
      }
    });
  }

  get departmentOptions(): { label: string; value: string }[] {
    const depts = Array.from(new Set(
      [...this.summary, ...this.records].map(item => String(item?.department || item?.staffId?.department || '').trim()).filter(Boolean)
    )).sort();
    return [{ label: 'All departments', value: '' }, ...depts.map(d => ({ label: d, value: d }))];
  }

  get visibleRecords(): any[] {
    return this.records;
  }

  get summaryKpis(): { total: number; present: number; absent: number; late: number; onLeave: number; checkedOut: number } {
    if (this.teamTotals) return this.teamTotals;
    const rows = this.visibleRecords;
    const total = rows.length;
    const countStatus = (codes: string[]) => rows.filter(r => codes.includes(String(r?.status || '').toUpperCase())).length;
    return {
      total,
      present: countStatus(['PRESENT', 'HALF_DAY']),
      absent: countStatus(['ABSENT']),
      late: countStatus(['LATE']),
      onLeave: countStatus(['ON_LEAVE']),
      checkedOut: rows.filter(r => !!r.clockOut).length
    };
  }

  get pageStats(): { present: number; late: number; halfDay: number; onLeave: number; totalHours: string } {
    if (this.personalTotals) return {
      ...this.personalTotals, totalHours: formatMinutesToDuration(this.personalTotals.totalMinutes)
    };
    const totalMins = this.records.reduce((sum, r) => sum + Number(r?.durationMinutes || 0), 0);
    return {
      present: this.records.filter(r => ['PRESENT', 'CHECKED_OUT'].includes(String(r?.status || '').toUpperCase())).length,
      late: this.records.filter(r => String(r?.status || '').toUpperCase() === 'LATE').length,
      halfDay: this.records.filter(r => String(r?.status || '').toUpperCase() === 'HALF_DAY').length,
      onLeave: this.records.filter(r => String(r?.status || '').toUpperCase() === 'ON_LEAVE').length,
      totalHours: formatMinutesToDuration(totalMins)
    };
  }

  applyFilters(): void {
    this.loadRecords(1);
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.selectedDepartment = '';
    this.selectedStatus = '';
    this.selectedDate = null;
    this.loadRecords(1);
  }

  changePage(page: number): void { this.loadRecords(page); }

  punch(action: 'in' | 'out'): void {
    if (this.working) return;
    if (action === 'in' && !this.canClockIn) return;
    if (action === 'out' && !this.canClockOut) return;
    this.working = true;
    const request = action === 'in' ? this.api.clockIn() : this.api.clockOut();
    request.subscribe({
      next: (response: any) => {
        this.messages.add({ severity: 'success', summary: 'Attendance saved', detail: response?.message || `Clocked ${action}.` });
        this.working = false;
        this.load();
      },
      error: (error: any) => {
        this.working = false;
        this.messages.add({ severity: 'error', summary: 'Could not save attendance', detail: error?.error?.message || 'Please try again.' });
      }
    });
  }

  openCorrection(record: any): void {
    if (!this.caps.canCorrectAttendance) return;
    this.correctingRecord = record;
    this.correctionStatus = (String(record?.status || 'PRESENT').toUpperCase() as AttendanceStatus);
    this.correctionClockIn = record?.clockIn ? new Date(record.clockIn).toTimeString().slice(0, 5) : '';
    this.correctionClockOut = record?.clockOut ? new Date(record.clockOut).toTimeString().slice(0, 5) : '';
    this.correctionReason = '';
    this.correctionError = '';
    this.correctionVisible = true;
  }

  submitCorrection(): void {
    if (!this.caps.canCorrectAttendance || !this.correctingRecord || this.savingCorrection) return;
    const reason = this.correctionReason.trim();
    if (reason.length < 5) {
      this.correctionError = 'Provide a clear audit reason (minimum 5 characters).';
      return;
    }
    this.correctionError = '';
    if (this.correctionClockOut && !this.correctionClockIn) {
      this.correctionError = 'Enter a clock-in time before adding a clock-out time.';
      return;
    }
    if (this.correctionStatus === 'CHECKED_OUT' && !this.correctionClockOut) {
      this.correctionError = 'Enter both times for a checked-out shift.';
      return;
    }
    const record = this.correctingRecord;
    // Keep the original seconds and overnight date when only the reason/status changes.
    const timestamp = (time: string, original?: string) => {
      if (!time) return null;
      if (original && new Date(original).toTimeString().slice(0, 5) === time) return original;
      const day = original ? toIsoDate(new Date(original)) : record.date;
      return new Date(day + 'T' + time).toISOString();
    };
    const clockIn = timestamp(this.correctionClockIn, record.clockIn);
    const clockOut = timestamp(this.correctionClockOut, record.clockOut);
    if (clockIn && clockOut && Date.parse(clockOut) < Date.parse(clockIn)) {
      this.correctionError = 'Clock-out must follow clock-in.';
      return;
    }
    this.savingCorrection = true;
    this.leaveApi.correctAttendance(String(record._id), {
      status: this.correctionStatus === 'CHECKED_OUT'
        ? (['HALF_DAY', 'LATE'].includes(record.status) ? record.status : 'PRESENT')
        : this.correctionStatus,
      clockIn,
      clockOut,
      reason
    }).subscribe({
      next: () => {
        this.savingCorrection = false;
        this.correctionVisible = false;
        this.messages.add({ severity: 'success', summary: 'Correction saved', detail: 'Attendance updated and recorded in the audit log.' });
        this.loadRecords(this.page);
      },
      error: (err: any) => {
        this.savingCorrection = false;
        this.correctionError = err?.error?.message || 'Unable to save attendance correction.';
      }
    });
  }

  switchSection(section: 'monitor' | 'audit'): void {
    this.activeSection = section;
    if (section === 'audit') {
      this.auditFailed = false;
      this.auditLoading = true;
      this.leaveApi.getAuditLogs().subscribe({
        next: (res: any) => {
          this.auditLogs = Array.isArray(res?.data) ? res.data : [];
          this.auditLoading = false;
        },
        error: () => {
          this.auditFailed = true;
          this.auditLogs = [];
          this.auditLoading = false;
        }
      });
    }
  }

  exportCsv(): void {
    if (!this.caps.canExportReports || this.loading || this.exporting || !this.visibleRecords.length) return;
    this.exporting = true;
    this.leaveApi.exportAttendanceReport({ ...this.filters(), format: 'csv' }).subscribe({
      next: blob => {
        this.exporting = false;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance-report-${toIsoDate(new Date())}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: err => {
        this.exporting = false;
        this.messages.add({ severity: 'error', summary: 'Export failed', detail: err.status === 413
          ? 'More than 5,000 records. Narrow the filters and try again.' : 'Unable to export attendance. Please try again.' });
      }
    });
  }

  formatDuration(minutes: number | null | undefined): string {
    return formatMinutesToDuration(minutes);
  }

  statusTone(status: string): string {
    switch (String(status || '').toUpperCase()) {
      case 'PRESENT': return 'tone-mint';
      case 'LATE':
      case 'HALF_DAY': return 'tone-peach';
      case 'ON_LEAVE': return 'tone-sky';
      case 'ABSENT':
      case 'MISSED_CHECKOUT': return 'tone-rose';
      default: return 'tone-muted';
    }
  }

  get canClockIn(): boolean { return this.caps.canPunchSelf && !this.todayLoading && !this.todayFailed && !this.today?.clockIn && String(this.today?.status || '').toUpperCase() !== 'ON_LEAVE'; }
  get canClockOut(): boolean { return this.caps.canPunchSelf && !this.todayLoading && !this.todayFailed && !!this.today?.clockIn && !this.today?.clockOut; }
}
