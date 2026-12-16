import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { clearSession, startSession } from 'src/app/core/session';
import { AppointmentComponent } from './appointment.component';
import { AppointmentModule } from './appointment.module';

describe('AppointmentComponent', () => {
    let fixture: ComponentFixture<AppointmentComponent>;
    let component: AppointmentComponent;
    let http: HttpTestingController;

    const createComponent = async (query: Record<string, string> = {}) => {
        await TestBed.configureTestingModule({
            imports: [AppointmentModule],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                MessageService,
                {
                    provide: ActivatedRoute,
                    useValue: {
                        snapshot: {
                            queryParamMap: {
                                get: (key: string) => query[key] ?? null
                            }
                        }
                    }
                }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(AppointmentComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
    };

    const flushInit = (patients: any[] = [{ _id: 'p1', firstName: 'Asha', lastName: 'Rao', phone: '9876543210' }]) => {
        http.expectOne(req => req.url.endsWith('/api/treatmentmaster/categories')).flush({
            data: [{ _id: 'cat-1', name: 'Dental', codeType: 'SA', code: '9993', color: '#0d78ad', setAppointmentDuration: true, durationMinutes: 45 }]
        });
        http.expectOne(req => req.url.includes('/api/patients')).flush({ data: patients, count: patients.length, totalPages: 1 });
    };

    afterEach(() => {
        clearSession();
        TestBed.resetTestingModule();
    });

    it('preserves selected appointment time when choosing or changing dates', async () => {
        startSession({ token: 't', user: { profileRole: 'Owner' } });
        await createComponent();
        flushInit();

        const initialTime = component.appointmentForm.get('time')?.value;
        expect(initialTime).toBeInstanceOf(Date);

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        component.appointmentForm.get('date')?.setValue(today);
        expect(component.appointmentForm.get('time')?.value).toBe(initialTime);

        const nextDay = new Date(today.getTime() + 86400000);
        component.appointmentForm.get('date')?.setValue(nextDay);
        expect(component.appointmentForm.get('time')?.value).toBe(initialTime);
    });

    it('rejects past dates and outside-clinic-hours times, and applies category duration', async () => {
        startSession({ token: 't', user: { profileRole: 'Owner' } });
        await createComponent();
        flushInit();

        const yesterday = new Date(Date.now() - 86400000);
        component.appointmentForm.get('date')?.setValue(yesterday);
        expect(component.appointmentForm.get('date')?.hasError('pastDate')).toBe(true);

        const early = new Date();
        early.setHours(7, 30, 0, 0);
        component.appointmentForm.get('time')?.setValue(early);
        expect(component.appointmentForm.get('time')?.hasError('outsideClinicHours')).toBe(true);

        component.applyCategoryDuration('cat-1');
        expect(component.appointmentForm.get('durationMinutes')?.value).toBe(45);
    });

    it('accepts PrimeNG AutoComplete string IDs for patient and doctor and submits their IDs', async () => {
        startSession({ token: 't', user: { profileRole: 'Owner' } });
        await createComponent();
        flushInit();

        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 1);
        futureDate.setHours(0, 0, 0, 0);
        const validTime = new Date();
        validTime.setHours(11, 30, 0, 0);

        component.appointmentForm.patchValue({
            patientName: 'pat-1',
            doctorId: 'doc-1',
            date: futureDate,
            time: validTime,
            status: 'CF'
        });

        expect(component.appointmentForm.valid).toBe(true);
        component.onSubmit();

        const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/appointments'));
        expect(req.request.body.patientId).toBe('pat-1');
        expect(req.request.body.doctorId).toBe('doc-1');
        req.flush({ data: { _id: 'appt-new' } });
    });

    it('loads appointment details including completed status and redirects doctors away from creation', async () => {
        startSession({ token: 't', user: { profileRole: 'Owner' } });
        await createComponent({ id: 'appt-1' });
        flushInit();

        http.expectOne(req => req.url.endsWith('/api/appointments/appt-1')).flush({
            data: {
                appointment: {
                    _id: 'appt-1',
                    patientId: { _id: 'p1', firstName: 'Asha', lastName: 'Rao' },
                    doctorId: { _id: 'd1', staffname: 'Dr. Mehta' },
                    date: '2099-05-01',
                    time: '10:30',
                    status: 'COMPLETED',
                    durationMinutes: 45
                }
            }
        });
        fixture.detectChanges();

        expect(component.isEdit).toBe(true);
        expect(component.appointmentForm.get('status')?.value).toBe('CO');

        TestBed.resetTestingModule();
        startSession({ token: 't', user: { profileRole: 'Doctor' } });
        const navSpy = vi.fn();
        await TestBed.configureTestingModule({
            imports: [AppointmentModule],
            providers: [
                { provide: Router, useValue: { navigate: navSpy, navigateByUrl: navSpy } },
                provideHttpClient(),
                provideHttpClientTesting(),
                MessageService,
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } }
            ]
        }).compileComponents();
        const docFixture = TestBed.createComponent(AppointmentComponent);
        docFixture.detectChanges();
        expect(navSpy).toHaveBeenCalledWith(['/pages/appointment-list']);
    });
});
