import { clinicViewRole } from 'src/app/core/session';
import { Subscription } from 'rxjs';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { MessageService } from 'primeng/api';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-attendance',
  templateUrl: './attendance.component.html',
  styleUrls: ['./attendance.component.scss']
})
export class AttendanceComponent implements OnInit, OnDestroy {
  role = '';
  today: any = null;
  records: any[] = [];
  summary: any[] = [];
  loading = true;
  todayLoading = false;
  page = 1;
  readonly pageSize = 10;

  totalRecords = 0;

  get visibleRecords(): any[] { return this.records; }

  changePage(page: number): void { this.loadRecords(page); }
  working = false;

  constructor(private api: AuthService, private messages: MessageService) {}

  private listRequest?: Subscription;

  ngOnDestroy(): void {
    this.listRequest?.unsubscribe();
  }

  ngOnInit(): void {
    try {
      const storedUser = localStorage.getItem('user') || sessionStorage.getItem('user') || '{}';
      this.role = clinicViewRole(JSON.parse(storedUser));
    } catch {
      this.role = '';
    }
    if (this.role === 'ADMIN') this.loadAdmin();
    else if (this.role === 'STAFF' || this.role === 'ST' || this.role === 'DOCTOR' || this.role === 'DR') this.load();
    else this.loading = false;
  }

  load(): void {
    this.todayLoading = true;
    this.api.getTodayAttendance().subscribe({
      next: (response: any) => {
        this.today = response?.data || null;
        this.todayLoading = false;
      },
      error: (error: any) => {
        this.todayLoading = false;
        this.messages.add({ severity: 'error', summary: 'Attendance unavailable', detail: error?.error?.message || 'Unable to load today’s attendance.' });
      }
    });
    this.loadRecords(1);
  }

  private loadRecords(page: number): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    const params = { page, limit: this.pageSize };
    const request = this.role === 'ADMIN' ? this.api.getAttendanceList(params) : this.api.getMyAttendance(params);
    this.listRequest = request.subscribe({
      next: response => {
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) { this.loadRecords(lastPage); return; }
        this.records = response.data ?? [];
        this.totalRecords = response.count ?? this.records.length;
        this.page = page;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.messages.add({ severity: 'error', summary: 'Attendance unavailable', detail: error?.error?.message || 'Unable to load attendance records.' });
      }
    });
  }

  private loadAdmin(): void {
    this.loadRecords(1);
    this.api.getAttendanceSummary().subscribe({
      next: (response: any) => this.summary = response?.data || [],
      error: () => this.summary = []
    });
  }

  punch(action: 'in' | 'out'): void {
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

  get canClockIn(): boolean { return !this.today?.clockIn; }
  get canClockOut(): boolean { return !!this.today?.clockIn && !this.today?.clockOut; }
}
