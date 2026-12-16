import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { TreatmentRecordComponent } from './treatment-record.component';
import { TreatmentRecordModule } from './treatment-record.module';

describe('TreatmentRecordComponent', () => {
    let fixture: ComponentFixture<TreatmentRecordComponent>;
    let component: TreatmentRecordComponent;
    let http: HttpTestingController;
    let router: Router;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [TreatmentRecordModule],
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
                                get: (key: string) => key === 'appointmentId' ? 'appt-1' : null
                            }
                        }
                    }
                }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(TreatmentRecordComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
        fixture.detectChanges();

        http.expectOne(req => req.url.endsWith('/api/appointments/appt-1')).flush({
            data: {
                appointment: {
                    _id: 'appt-1',
                    date: '2099-01-15',
                    time: '10:00',
                    status: 'CONFIRMED',
                    patientId: { firstName: 'Rohan', lastName: 'Patel' }
                }
            }
        });
        http.expectOne(req => req.url.endsWith('/api/treatmentmaster/categories')).flush({
            data: [{ _id: 'cat-1', name: 'General', codeType: 'SA', code: '9993', color: '#0d78ad', setAppointmentDuration: false, durationMinutes: null }]
        });
        fixture.detectChanges();
    });

    it('unwraps nested appointment details and preselects the appointment', () => {
        expect(component.appointments.length).toBe(1);
        expect(component.form.get('appointmentId')?.value).toBe('appt-1');
    });

    it('compares numeric cost and discount accurately even with string values', () => {
        const row = component.treatments.at(0);
        row.patchValue({
            treatmentCategoryId: 'cat-1',
            treatmentMasterId: 'tm-1',
            cost: '100',
            discount: '20'
        });
        expect(row.hasError('discountExceedsCost')).toBe(false);

        row.patchValue({ discount: '150' });
        expect(row.hasError('discountExceedsCost')).toBe(true);
    });

    it('retries invoice issuance without duplicating the saved treatment record', () => {
        const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
        component.treatments.at(0).patchValue({ treatmentCategoryId: 'cat-1' });
        component.onCategorySelected(0, 'cat-1');
        http.expectOne(req => req.urlWithParams.includes('/api/treatmentmaster?')).flush({
            data: [{ _id: 'tm-1', name: 'Consultation', price: 500, duration: 30 }],
            page: 1,
            totalPages: 1
        });
        component.treatments.at(0).patchValue({ treatmentMasterId: 'tm-1' });
        component.onTreatmentSelected(0);
        component.form.patchValue({ diagnosis: 'Routine checkup' });

        component.save();
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/treatments')).flush({ data: { _id: 'tr-1' } });
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/invoices'))
            .flush({ message: 'Invoice service busy' }, { status: 503, statusText: 'Unavailable' });

        expect(component.treatmentSaved).toBe(true);
        expect(component.invoiceError).toContain('Invoice service busy');

        component.issueInvoice();
        http.expectNone(req => req.method === 'POST' && req.url.endsWith('/api/treatments'));
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/invoices'))
            .flush({ data: { invoiceNumber: 'INV-101', totalAmount: 500 } });

        expect(navSpy).toHaveBeenCalledWith(['/pages/invoice-list']);
    });
});
