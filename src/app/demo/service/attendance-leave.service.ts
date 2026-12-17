import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { environment } from 'src/environments/environment';
import { attendanceCapabilities, currentUserId } from 'src/app/core/session';

export type LeaveTypeCode = 'CASUAL' | 'SICK' | 'PAID' | 'UNPAID' | 'OTHERS';
export type LeaveDurationMode = 'FULL' | 'HALF' | 'MULTI';
export type HalfDaySlot = 'FIRST_HALF' | 'SECOND_HALF';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'HALF_DAY' | 'CHECKED_OUT' | 'ON_LEAVE' | 'ABSENT' | 'MISSED_CHECKOUT' | 'WEEKEND';

export interface LeaveBalanceItem {
  leaveType: LeaveTypeCode;
  label: string;
  allocated: number;
  carryForward: number;
  used: number;
  pending: number;
  available: number;
  paid: boolean;
}

export interface LeaveRequestItem {
  _id: string;
  staffId: string;
  employeeName: string;
  employeeRole: string;
  department?: string;
  leaveType: LeaveTypeCode;
  durationMode: LeaveDurationMode;
  halfDaySlot?: HalfDaySlot | null;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  attachmentName?: string;
  attachmentUrl?: string;
  status: LeaveStatus;
  reviewerComment?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  conflictWarning?: string;
  createdAt?: string;
}

export interface HolidayItem {
  date: string;
  name: string;
  isHalfDay?: boolean;
}

export interface LeaveTypeConfig {
  code: LeaveTypeCode;
  label: string;
  annualAllowance: number;
  paid: boolean;
  carryForwardMax: number;
  requiresDocumentAfterDays: number;
  allowHalfDay: boolean;
}

export interface AttendanceLeavePolicy {
  timezone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  halfDayHours: number;
  fullDayHours: number;
  weekendDays: string[];
  missedCheckoutCutoff: string;
  allowOvernightShifts: boolean;
  minDepartmentCoverage: number;
  doctorCanApproveStaff: boolean;
  holidays: HolidayItem[];
  leaveTypes: LeaveTypeConfig[];
}

export interface ClinicNotificationItem {
  _id: string;
  title: string;
  message: string;
  category: 'LEAVE' | 'ATTENDANCE' | 'POLICY';
  read: boolean;
  createdAt: string;
  route?: string;
}

export function defaultPolicy(): AttendanceLeavePolicy {
  return {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    shiftStart: '09:00',
    shiftEnd: '18:00',
    graceMinutes: 15,
    halfDayHours: 4,
    fullDayHours: 8,
    weekendDays: ['Sun'],
    missedCheckoutCutoff: '23:59',
    allowOvernightShifts: true,
    minDepartmentCoverage: 1,
    doctorCanApproveStaff: false,
    holidays: [],
    leaveTypes: [
      { code: 'CASUAL', label: 'Casual', annualAllowance: 12, paid: true, carryForwardMax: 0, requiresDocumentAfterDays: 3, allowHalfDay: true },
      { code: 'SICK', label: 'Sick', annualAllowance: 10, paid: true, carryForwardMax: 0, requiresDocumentAfterDays: 2, allowHalfDay: true },
      { code: 'PAID', label: 'Paid', annualAllowance: 15, paid: true, carryForwardMax: 5, requiresDocumentAfterDays: 5, allowHalfDay: false },
      { code: 'UNPAID', label: 'Unpaid', annualAllowance: 30, paid: false, carryForwardMax: 0, requiresDocumentAfterDays: 5, allowHalfDay: true },
      { code: 'OTHERS', label: 'Others', annualAllowance: 5, paid: true, carryForwardMax: 0, requiresDocumentAfterDays: 2, allowHalfDay: true }
    ]
  };
}

export function toIsoDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = /^\d{4}-\d{2}-\d{2}/.exec(value.trim());
    if (match) return match[0];
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateWorkingLeaveDays(
  startInput: Date | string | null,
  endInput: Date | string | null,
  mode: LeaveDurationMode,
  weekendDays: string[] = ['Sun'],
  holidays: HolidayItem[] = []
): number {
  const startIso = toIsoDate(startInput);
  if (!startIso) return 0;
  if (mode === 'HALF') {
    const d = new Date(`${startIso}T00:00:00`);
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
    const fullHoliday = holidays.some(h => h.date === startIso && !h.isHalfDay);
    return weekendDays.includes(weekday) || fullHoliday ? 0 : 0.5;
  }
  const endIso = mode === 'FULL' ? startIso : toIsoDate(endInput);
  if (!endIso || endIso < startIso) return 0;

  let days = 0;
  const cursor = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  while (cursor <= end) {
    const iso = toIsoDate(cursor);
    const weekday = cursor.toLocaleDateString('en-US', { weekday: 'short' });
    const holiday = holidays.find(h => h.date === iso);
    if (!weekendDays.includes(weekday)) {
      if (!holiday) days += 1;
      else if (holiday.isHalfDay) days += 0.5;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function leavesOverlap(
  a: { startDate: string; endDate: string; durationMode?: LeaveDurationMode; halfDaySlot?: HalfDaySlot | null },
  b: { startDate: string; endDate: string; durationMode?: LeaveDurationMode; halfDaySlot?: HalfDaySlot | null }
): boolean {
  if (!a.startDate || !a.endDate || !b.startDate || !b.endDate) return false;
  if (a.endDate < b.startDate || a.startDate > b.endDate) return false;
  if (
    a.startDate === a.endDate &&
    b.startDate === b.endDate &&
    a.startDate === b.startDate &&
    a.durationMode === 'HALF' &&
    b.durationMode === 'HALF' &&
    a.halfDaySlot &&
    b.halfDaySlot &&
    a.halfDaySlot !== b.halfDaySlot
  ) {
    return false;
  }
  return true;
}

export function canDecideLeaveRequest(
  request: { staffId?: unknown; status?: string },
  actorUser: Record<string, any> | null
): { allowed: boolean; reason?: string } {
  const caps = attendanceCapabilities(actorUser);
  if (!caps.canApproveLeave) {
    return { allowed: false, reason: 'You do not have permission to approve or reject leave requests.' };
  }
  const applicantId = typeof request.staffId === 'object' && request.staffId !== null
    ? String((request.staffId as Record<string, unknown>)['_id'] || (request.staffId as Record<string, unknown>)['id'] || '')
    : String(request.staffId || '');
  const actorId = currentUserId(actorUser);
  if (applicantId && actorId && applicantId === actorId) {
    return { allowed: false, reason: 'Self-approval is not permitted. Another authorized Admin or Owner must review this request.' };
  }
  if (request.status && request.status !== 'PENDING') {
    return { allowed: false, reason: 'Only pending leave requests can be approved or rejected.' };
  }
  return { allowed: true };
}

export function formatMinutesToDuration(totalMinutes: number | null | undefined): string {
  if (totalMinutes == null || !Number.isFinite(Number(totalMinutes))) return '—';
  const mins = Math.max(0, Math.round(Number(totalMinutes)));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatElapsedSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

@Injectable({ providedIn: 'root' })
export class AttendanceLeaveService {
  private readonly pendingLeaveCountSubject = new BehaviorSubject<number>(0);
  readonly pendingLeaveCount$ = this.pendingLeaveCountSubject.asObservable();

  private readonly unreadNotificationsSubject = new BehaviorSubject<number>(0);
  readonly unreadNotificationsCount$ = this.unreadNotificationsSubject.asObservable();

  constructor(private readonly http: HttpClient) {}

  setPendingLeaveCount(count: number): void {
    this.pendingLeaveCountSubject.next(Math.max(0, Number(count) || 0));
  }

  setUnreadNotificationsCount(count: number): void {
    this.unreadNotificationsSubject.next(Math.max(0, Number(count) || 0));
  }

  // ================= ATTENDANCE =================

  clockIn(): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/attendance/clock-in`, {});
  }

  clockOut(): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/attendance/clock-out`, {});
  }

  getTodayAttendance(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance/me/today`);
  }

  getMyAttendance(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance/me`, { params });
  }

  getAttendanceList(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance`, { params });
  }

  getAttendanceSummary(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance/summary`, { params });
  }

  correctAttendance(id: string, payload: {
    status: AttendanceStatus;
    clockIn?: string | null;
    clockOut?: string | null;
    reason: string;
  }): Observable<any> {
    return this.http.patch(`${environment.apiUrl}/api/attendance/${encodeURIComponent(id)}/correct`, payload);
  }

  getAuditLogs(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance/audit-logs`, { params });
  }

  exportAttendanceReport(params: Record<string, string | number> = {}): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/attendance/export`, { params, responseType: 'blob' });
  }

  // ================= LEAVES =================

  getMyLeaveBalances(year = new Date().getFullYear()): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/leaves/balances/me`, { params: { year } });
  }

  getMyLeaves(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/leaves/me`, { params });
  }

  applyLeave(payload: Record<string, unknown> | FormData): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/leaves`, payload);
  }

  updateLeave(id: string, payload: Record<string, unknown> | FormData): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/leaves/${encodeURIComponent(id)}`, payload);
  }

  withdrawLeave(id: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/leaves/${encodeURIComponent(id)}/withdraw`, {});
  }

  getLeaveRequests(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/leaves`, { params }).pipe(
      tap((res: any) => {
        const list = Array.isArray(res?.data) ? res.data : res?.data?.requests || [];
        const pending = typeof res?.pendingCount === 'number'
          ? res.pendingCount
          : list.filter((item: any) => item?.status === 'PENDING').length;
        if (params['status'] === undefined || params['status'] === '' || params['status'] === 'PENDING') {
          this.setPendingLeaveCount(pending);
        }
      })
    );
  }

  approveLeave(id: string, comment = ''): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/leaves/${encodeURIComponent(id)}/approve`, { comment });
  }

  rejectLeave(id: string, reason: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/leaves/${encodeURIComponent(id)}/reject`, { reason });
  }

  getLeaveCalendar(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/leaves/calendar`, { params });
  }

  getLeaveReports(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/leaves/reports`, { params });
  }

  exportLeaveReport(params: Record<string, string | number> = {}): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/leaves/export`, { params, responseType: 'blob' });
  }

  // ================= POLICIES & NOTIFICATIONS =================

  getPolicies(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/policies/attendance-leave`);
  }

  updatePolicies(payload: AttendanceLeavePolicy): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/policies/attendance-leave`, payload);
  }

  getNotifications(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/notifications`).pipe(
      tap((res: any) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        const unread = typeof res?.unreadCount === 'number'
          ? res.unreadCount
          : list.filter((item: any) => !item?.read).length;
        this.setUnreadNotificationsCount(unread);
      })
    );
  }

  markNotificationRead(id: string): Observable<any> {
    return this.http.patch(`${environment.apiUrl}/api/notifications/${encodeURIComponent(id)}/read`, {});
  }

  markAllNotificationsRead(): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/notifications/read-all`, {}).pipe(
      tap(() => this.setUnreadNotificationsCount(0))
    );
  }
}
