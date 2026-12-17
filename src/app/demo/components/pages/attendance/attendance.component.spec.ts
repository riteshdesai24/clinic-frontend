import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { clearSession, startSession } from 'src/app/core/session';
import { AttendanceComponent } from './attendance.component';
import { AttendanceModule } from './attendance.module';

describe('AttendanceComponent', () => {
    let fixture: ComponentFixture<AttendanceComponent>;
    let component: AttendanceComponent;
    let http: HttpTestingController;

    afterEach(() => {
        clearSession();
        TestBed.resetTestingModule();
    });

    it('supports staff clock-in and clock-out without today-panel loading race', async () => {
        startSession({ token: 'staff', user: { profileRole: 'Staff' } });
        await TestBed.configureTestingModule({
            imports: [AttendanceModule],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
        }).compileComponents();

        fixture = TestBed.createComponent(AttendanceComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();

        http.expectOne(req => req.url.endsWith('/api/attendance/me/today')).flush({ data: null });
        http.expectOne(req => req.urlWithParams.includes('/api/attendance/me?')).flush({ data: [], count: 0, totalPages: 1 });
        fixture.detectChanges();

        expect(component.todayLoading).toBe(false);
        expect(component.canClockIn).toBe(true);
        expect(component.canClockOut).toBe(false);

        component.punch('in');
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/attendance/clock-in')).flush({ message: 'Clocked in' });
        http.expectOne(req => req.url.endsWith('/api/attendance/me/today')).flush({ data: { status: 'PRESENT', clockIn: '2026-12-16T09:00:00Z' } });
        http.expectOne(req => req.urlWithParams.includes('/api/attendance/me?')).flush({ data: [{ date: '2026-12-16', status: 'PRESENT' }], count: 1, totalPages: 1 });

        expect(component.canClockIn).toBe(false);
        expect(component.canClockOut).toBe(true);
    });

    it('loads admin staff summary and recent attendance records', async () => {
        startSession({ token: 'admin', user: { profileRole: 'Owner' } });
        await TestBed.configureTestingModule({
            imports: [AttendanceModule],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
        }).compileComponents();

        fixture = TestBed.createComponent(AttendanceComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();

        http.expectOne(req => req.urlWithParams.includes('/api/attendance?')).flush({
            data: [{ staffId: { staffname: 'Asha' }, date: '2026-12-16', status: 'PRESENT' }],
            count: 1,
            totalPages: 1
        });
        http.expectOne(req => req.url.includes('/api/attendance/summary')).flush({
            data: [{ staffname: 'Asha', role: 'STAFF', present: 20, absent: 0, late: 1, totalHours: 160 }]
        });
        fixture.detectChanges();

        expect(component.summary.length).toBe(1);
        expect(component.visibleRecords.length).toBe(1);

        component.openCorrection({ _id: 'att-1', staffId: { staffname: 'Asha' }, date: '2026-12-16', status: 'PRESENT' });
        component.correctionReason = 'ok';
        component.submitCorrection();
        expect(component.correctionError).toContain('minimum 5 characters');

        component.correctionStatus = 'HALF_DAY';
        component.correctionReason = 'Forgot punch-out after morning shift.';
        component.submitCorrection();
        const patch = http.expectOne(req => req.method === 'PATCH' && req.url.endsWith('/api/attendance/att-1/correct'));
        expect(patch.request.body.status).toBe('HALF_DAY');
        patch.flush({ message: 'Updated' });
        http.expectOne(req => req.urlWithParams.includes('/api/attendance?')).flush({ data: [], count: 0, totalPages: 1 });
    });
});
