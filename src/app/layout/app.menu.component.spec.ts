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

    it('exposes appointments only for Doctors', async () => {
        startSession({
            token: 'doc-token',
            user: { _id: 'doc-1', role: 'Doctor' },
            clinic: { _id: 'c-1', plan: 'PRO' }
        });

        await createComponent();
        const labels = (component.model[0]?.items || []).map((item: any) => item.label);
        expect(labels).not.toContain('Attendance');
        expect(labels).toContain('Appointments');
        expect(labels).not.toContain('Staff');
    });

    it('hides Attendance for Staff while keeping founder-only sections hidden', async () => {
        startSession({
            token: 'staff-token',
            user: { _id: 'st-1', role: 'Staff' },
            clinic: { _id: 'c-1', plan: 'PRO' }
        });

        await createComponent();
        const labels = (component.model[0]?.items || []).map((item: any) => item.label);
        expect(labels).not.toContain('Attendance');
        expect(labels).toContain('Patients');
        expect(labels).not.toContain('Clinic Details');
    });
});
