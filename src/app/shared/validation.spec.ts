import { FormControl, FormGroup, Validators } from '@angular/forms';
import { dateOrder, loginIdentifier, pastOrToday, phoneNumber, validAmount, validateFields } from './validation';

describe('Clinic fields', () => {
    it('rejects whitespace in required names and preserves optional contact fields', () => {
        const form = new FormGroup({
            firstName: new FormControl('   ', Validators.required),
            phone: new FormControl(''),
            workEmail: new FormControl(''),
            height: new FormControl<number | null>(null)
        });
        validateFields(form);
        expect(form.controls.firstName.hasError('required')).toBe(true);
        form.controls.firstName.setValue('李');
        expect(form.valid).toBe(true);
        form.patchValue({ workEmail: 'invalid@', height: -1 });
        expect(form.controls.workEmail.hasError('email')).toBe(true);
        expect(form.controls.height.hasError('min')).toBe(true);
    });

    it.each(['123', 'abcdefghi', '12345+678', '-------', '1234567890123456'])('rejects phone %s', value => {
        expect(phoneNumber(new FormControl(value))).toEqual({ phone: true });
    });

    it.each(['+919876543210', '0123 456 789', 'user@example.org'])('accepts login %s', value => {
        expect(loginIdentifier(new FormControl(value))).toBeNull();
    });

    it('rejects a future date of birth and permits today', () => {
        expect(pastOrToday(new FormControl(new Date()))).toBeNull();
        expect(pastOrToday(new FormControl(new Date(Date.now() + 86400000)))).toEqual({ birthDate: true });
    });

    it('checks date order when both insurance dates are present', () => {
        const form = new FormGroup({ startDate: new FormControl('2026-02-10'), endDate: new FormControl('') }, dateOrder);
        expect(form.valid).toBe(true);
        form.controls.endDate.setValue('2026-02-09');
        expect(form.hasError('dateOrder')).toBe(true);
        form.controls.endDate.setValue('2026-02-10');
        expect(form.valid).toBe(true);
    });

    it.each([NaN, Infinity, -1, 2.555, '1e2', '', null, '10abc'])('rejects invalid currency %s', value => {
        expect(validAmount(value)).toBe(false);
    });
    it.each([0, 0.01, 100.9, '100.00'])('accepts currency %s', value => expect(validAmount(value)).toBe(true));
});
