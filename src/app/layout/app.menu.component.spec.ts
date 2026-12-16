import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { clearSession, startSession } from 'src/app/core/session';
import { AuthService } from 'src/app/demo/service/auth.service';
import { AppLayoutModule } from './app.layout.module';
import { AppMenuComponent } from './app.menu.component';

describe('AppMenuComponent', () => {
    let fixture: ComponentFixture<AppMenuComponent>;
    let component: AppMenuComponent;

    const createComponent = async () => {
        await TestBed.configureTestingModule({
            imports: [AppLayoutModule],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                {
                    provide: AuthService,
                    useValue: { getPlans: vi.fn().mockReturnValue(of({ data: [] })) }
                }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(AppMenuComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    };

    afterEach(() => {
        clearSession();
        TestBed.resetTestingModule();
    });

    it('exposes Dashboard, Membership, Patients, Calendar, Appointment, and Attendance for Doctors', async () => {
        startSession({
            token: 'doc-token',
            user: { _id: 'doc-1', profileRole: 'Doctor' },
            clinic: { _id: 'c-1', plan: 'PRO' }
        });

        await createComponent();
        const labels = (component.model[0]?.items || []).map((item: any) => item.label);
        expect(labels).toContain('Attendance');
        expect(labels).toContain('Appointment');
        expect(labels).not.toContain('Staff');
    });

    it('exposes Attendance for Staff while keeping admin-only sections hidden', async () => {
        startSession({
            token: 'staff-token',
            user: { _id: 'st-1', profileRole: 'Staff' },
            clinic: { _id: 'c-1', plan: 'PRO' }
        });

        await createComponent();
        const labels = (component.model[0]?.items || []).map((item: any) => item.label);
        expect(labels).toContain('Attendance');
        expect(labels).toContain('Patients');
        expect(labels).not.toContain('Clinic Details');
    });
});
