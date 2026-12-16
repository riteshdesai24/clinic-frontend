import './invoice-create.module';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, Subject } from 'rxjs';
import { AuthService } from 'src/app/demo/service/auth.service';
import { InvoiceCreateComponent } from './invoice-create.component';

describe('Invoice creation', () => {
    const appointmentRequests = new Map<string, Subject<unknown>>();
    const api = {
        createInvoice: vi.fn(),
        getInvoices: vi.fn(() => of({ data: [] })),
        getAppointmentList: vi.fn(({ patientId }: { patientId: string }) => {
            const stream = new Subject<unknown>();
            appointmentRequests.set(patientId, stream);
            return stream;
        })
    };
    let component: InvoiceCreateComponent;
    const treatment = { _id: 'test', name: 'Example' };

    beforeEach(() => {
        vi.clearAllMocks();
        appointmentRequests.clear();
        component = new InvoiceCreateComponent(api as unknown as AuthService, { navigate: vi.fn() } as unknown as Router, new MessageService());
        component.selectedPatient = { _id: 'one' };
        component.lines = [{ treatment, price: 0.1 }, { treatment, price: 0.2 }];
    });

    it('totals amounts in minor units', () => {
        expect(component.subtotal).toBe(0.3);
    });

    it.each([-10, 0, 0.001, NaN, Infinity])('rejects an invalid second line priced at %s', price => {
        component.lines[1].price = price;
        component.saveInvoice();
        expect(api.createInvoice).not.toHaveBeenCalled();
    });

    it('rejects an unselected treatment and a missing date', () => {
        component.lines[1].treatment = 'Unselected';
        component.saveInvoice();
        component.lines[1].treatment = treatment;
        component.invoiceDate = '';
        component.saveInvoice();
        expect(api.createInvoice).not.toHaveBeenCalled();
    });

    it('ignores an earlier patient response after changing the patient', () => {
        component.onPatientSelected({ _id: 'one' });
        component.onPatientSelected({ _id: 'two' });
        for (const id of ['two', 'one']) {
            appointmentRequests.get(id)!.next({ data: [{ patientId: id, date: new Date(), _id: 'visit-' + id }] });
        }
        expect(component.appointmentsForPatient.map(item => item._id)).toEqual(['visit-two']);
        component.selectedAppointment = { _id: 'visit-one' };
        component.saveInvoice();
        expect(api.createInvoice).not.toHaveBeenCalled();
    });
});
