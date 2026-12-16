import { AbstractControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';

export const nonBlank: ValidatorFn = ({ value }) =>
    typeof value === 'string' && !value.trim() ? { required: true } : null;

export const phoneNumber: ValidatorFn = ({ value }) => {
    if (value == null || value === '') return null;
    const text = String(value).trim();
    return /^\+?[0-9() -]+$/.test(text) && text.length <= 15 && text.replace(/\D/g, '').length >= 7
        ? null : { phone: true };
};

export const loginIdentifier: ValidatorFn = control =>
    String(control.value || '').includes('@') ? Validators.email(control) : phoneNumber(control);

export const pastOrToday: ValidatorFn = ({ value }) => {
    if (!value) return null;
    const date = new Date(value);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    return Number.isFinite(date.getTime()) && date <= today ? null : { birthDate: true };
};

export const dateOrder: ValidatorFn = group => {
    const start = group.get('startDate')?.value;
    const end = group.get('endDate')?.value;
    return start && end && !(new Date(start) <= new Date(end)) ? { dateOrder: true } : null;
};

export function validAmount(value: unknown): boolean {
    return /^\d+(?:\.\d{1,2})?$/.test(String(value)) && Number.isSafeInteger(Math.round(Number(value) * 100));
}

const amount: ValidatorFn = ({ value }) =>
    value == null || value === '' || validAmount(value) ? null : { amount: true };

const rules: Record<string, ValidatorFn[]> = {
    dob: [pastOrToday], dateOfBirth: [pastOrToday],
    height: [Validators.min(0.01)], weight: [Validators.min(0.01)],
    yearsExperience: [Validators.min(0), Validators.pattern(/^\d+$/)],
    durationMonths: [Validators.min(1), Validators.pattern(/^\d+$/)],
    duration: [Validators.min(0), Validators.pattern(/^\d+$/)],
    taxRate: [Validators.min(0), Validators.max(100)],
    firstName: [Validators.maxLength(100)], lastName: [Validators.maxLength(100)],
    clinicName: [Validators.maxLength(200)]
};
for (const field of ['email', 'emergencyContactEmail', 'workEmail']) rules[field] = [Validators.email];
for (const field of ['phone', 'phone2', 'alternatePhone', 'whatsappNumber', 'otherMobile', 'landlineNumber',
    'emergencyContactPhone', 'emergencyContactNumber', 'spouseContactNumber', 'insurancePhone', 'contactNumber']) {
    rules[field] = [phoneNumber];
}
for (const field of ['price', 'premiumAmount', 'coverageAmount', 'consultationFee', 'cost']) rules[field] = [amount];

// Preserve each form's required fields. Optional contact fields may be empty.
export function validateFields(form: FormGroup): void {
    for (const [field, control] of Object.entries<AbstractControl>(form.controls)) {
        const validators = [...(rules[field] ?? [])];
        if (control.hasValidator(Validators.required) && !/password/i.test(field)) validators.push(nonBlank);
        if (!validators.length) continue;
        control.addValidators(validators);
        control.updateValueAndValidity({ onlySelf: true, emitEvent: false });
    }
    form.updateValueAndValidity({ emitEvent: false });
}
