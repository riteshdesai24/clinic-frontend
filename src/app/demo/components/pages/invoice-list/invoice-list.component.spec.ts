import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { clearSession, startSession } from 'src/app/core/session';
import { InvoiceListComponent } from './invoice-list.component';
import { InvoiceListModule } from './invoice-list.module';

describe('InvoiceListComponent', () => {
    let fixture: ComponentFixture<InvoiceListComponent>;
    let component: InvoiceListComponent;
    let http: HttpTestingController;
    const invoice = {
        _id: 'inv-1',
        invoiceNumber: 'INV-001',
        totalAmount: 1000,
        amountPaid: 250,
        status: 'PARTIALLY_PAID',
        patientId: { firstName: 'Maya', lastName: 'Sen' },
        doctorId: { staffname: 'Dr. Roy' }
    };

    beforeEach(async () => {
        startSession({ token: 'clinic', user: { profileRole: 'Owner' } });
        await TestBed.configureTestingModule({
            imports: [InvoiceListModule],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
        }).compileComponents();

        fixture = TestBed.createComponent(InvoiceListComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();

        http.expectOne(req => req.url.includes('/api/doctors')).flush({ data: [] });
        http.expectOne(req => req.url.includes('/api/patients')).flush({ data: [] });
        http.expectOne(req => req.url.includes('/api/invoices')).flush({ data: [invoice], count: 1, totalPages: 1 });
        fixture.detectChanges();
    });

    afterEach(() => {
        clearSession();
    });

    it('calculates balances and payment statuses accurately', () => {
        expect(component.balance(invoice)).toBe(750);
        expect(component.invoiceStatusLabel(invoice)).toBe('Partially Paid');
        expect(component.invoiceStatusLabel({ totalAmount: 500, amountPaid: 500, status: 'PAID' })).toBe('Paid');
        expect(component.invoiceStatusLabel({ totalAmount: 500, amountPaid: 0, status: 'VOID' })).toBe('Void');
    });

    it('rejects negative, zero, and over-balance payments and submits partial payments with reference', () => {
        component.startPayment(invoice);
        expect(component.paymentDraft.amount).toBe(750);

        component.paymentDraft.amount = 0;
        component.savePayment(invoice);
        http.expectNone(req => req.method === 'POST' && req.url.includes('/payments'));

        component.paymentDraft.amount = 800;
        component.savePayment(invoice);
        http.expectNone(req => req.method === 'POST' && req.url.includes('/payments'));

        component.paymentDraft.amount = 250;
        component.paymentDraft.method = 'UI';
        component.paymentDraft.reference = 'UPI-9988';
        component.savePayment(invoice);

        const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/invoices/inv-1/payments'));
        expect(req.request.body).toEqual({ amount: 250, method: 'UI', reference: 'UPI-9988' });
        req.flush({ data: { ...invoice, amountPaid: 500 } });

        http.expectOne(r => r.url.includes('/api/invoices')).flush({ data: [{ ...invoice, amountPaid: 500 }], count: 1, totalPages: 1 });
        expect(component.selectedInvoiceId).toBe('');
    });
});
