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

    it('blocks staff attendance calls even when opened directly', async () => {
        startSession({ token: 'staff', user: { role: 'Staff' } });
        await TestBed.configureTestingModule({
            imports: [AttendanceModule],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
        }).compileComponents();

        fixture = TestBed.createComponent(AttendanceComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();

        component.load();
        component.punch('in');
        component.punch('out');
        expect(component.canClockIn).toBe(false);
        expect(component.canClockOut).toBe(false);
        http.expectNone(req=>req.url.includes('/attendance'));
        http.verify();
    });

    it('loads founder staff summary and recent attendance records', async () => {
        startSession({ token: 'founder', user: { role: 'Owner' } });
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
            count: 12,
            summary: { total: 12, checkedOut: 11, present: 10, late: 2, absent: 0, onLeave: 0 },
            totalPages: 2
        });
        http.expectOne(req => req.url.includes('/api/attendance/summary')).flush({
            data: [{ staffname: 'Asha', role: 'Staff', present: 20, absent: 0, late: 1, totalHours: 160 }]
        });
        fixture.detectChanges();

        expect(component.summaryKpis.checkedOut).toBe(11);
        expect(component.summaryKpis.total).toBe(12);
        expect(component.summary.length).toBe(1);
        expect(component.visibleRecords.length).toBe(1);

        component.openCorrection({ _id: 'att-1', staffId: { staffname: 'Asha' }, date: '2026-12-16', status: 'PRESENT' });
        component.correctionReason = 'ok';
        component.submitCorrection();
        expect(component.correctionError).toContain('minimum 5 characters');

        expect(component.correctionClockIn).toBe('');
        expect(component.correctionClockOut).toBe('');
        component.correctionStatus = 'CHECKED_OUT';
        component.correctionReason = 'Verified with staff';
        component.submitCorrection();
        expect(component.correctionError).toContain('both times');
        component.correctionClockIn = '09:00';
        component.correctionClockOut = '17:30';
        component.correctionReason = 'Forgot punch-out after morning shift.';
        component.submitCorrection();
        const patch = http.expectOne(req => req.method === 'PATCH' && req.url.endsWith('/api/attendance/att-1/correct'));
        expect(patch.request.body.status).toBe('PRESENT');
        expect(patch.request.body.clockIn).toBe(new Date('2026-12-16T09:00').toISOString());
        expect(patch.request.body.clockOut).toBe(new Date('2026-12-16T17:30').toISOString());
        patch.flush({ message: 'Updated' });
        http.expectOne(req => req.url.includes('/api/attendance/summary')).flush({ data: [] });
        http.expectOne(req => req.urlWithParams.includes('/api/attendance?')).flush({ data: [], count: 0, totalPages: 1 });
    });
});
