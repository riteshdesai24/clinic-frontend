import { AfterViewInit, Directive, DoCheck, ElementRef, inject, OnDestroy, Renderer2 } from '@angular/core';
import { NgControl, Validators } from '@angular/forms';

let nextId = 0;

@Directive({ selector: '[formControlName]' })
export class FieldFeedbackDirective implements AfterViewInit, DoCheck, OnDestroy {
    private readonly control = inject(NgControl, { self: true });
    private readonly host: HTMLElement = inject(ElementRef).nativeElement;
    private readonly renderer = inject(Renderer2);
    private readonly id = 'clinic-field-' + ++nextId;
    private input?: HTMLElement;
    private hint?: HTMLElement;
    private originalDescription = '';
    private previous = '';

    ngAfterViewInit(): void {
        const selector = 'input:not([type=hidden]),select,textarea,[role=combobox]';
        const input = this.host.matches(selector) ? this.host : this.host.querySelector<HTMLElement>(selector);
        if (!input) return;
        this.input = input;
        this.originalDescription = input.getAttribute('aria-describedby') || '';
        const label = this.host.closest('label') ?? this.host.closest('.pf-field, .field')?.querySelector('label');
        if (label && !label.htmlFor && !label.contains(input)) {
            if (!input.id) this.renderer.setAttribute(input, 'id', this.id);
            this.renderer.setAttribute(label, 'for', input.id);
        }
        if (this.control.control?.hasValidator(Validators.required)) this.renderer.setAttribute(input, 'aria-required', 'true');
        this.ngDoCheck();
    }

    ngDoCheck(): void {
        if (!this.input) return;
        const errors = this.control.touched && this.control.errors;
        const message = !errors ? '' :
            errors['required'] && ['insuranceCompany', 'diagnosis', 'doctorId', 'patientName'].includes(String(this.control.name)) ?
                'This field is required.' :
            errors['phone'] ? 'Enter a phone number with 7–15 digits, up to 15 characters in total.' :
            errors['email'] ? 'Enter a valid email address.' :
            errors['birthDate'] ? 'Enter a date of birth no later than today.' :
            errors['amount'] ? 'Use a non-negative amount with up to two decimal places.' :
            errors['min'] ? 'Minimum value is ' + errors['min'].min + '.' :
            errors['max'] ? 'Maximum value is ' + errors['max'].max + '.' :
            errors['maxlength'] ? 'Use at most ' + errors['maxlength'].requiredLength + ' characters.' :
            errors['patientSelection'] ? 'Select a patient from the results.' :
            errors['doctorSelection'] ? 'Select a doctor from the results.' :
            errors['pattern'] && ['duration', 'durationMonths', 'yearsExperience'].includes(String(this.control.name)) ?
                'Enter a whole number.' : '';
        if (message === this.previous) return;
        this.previous = message;
        if (!this.hint) {
            const hint: HTMLElement = this.renderer.createElement('small');
            hint.id = this.id + '-error';
            hint.className = 'clinic-field-error';
            hint.setAttribute('role', 'alert');
            this.renderer.insertBefore(this.host.parentNode, hint, this.host.nextSibling);
            this.hint = hint;
        }
        this.renderer.setProperty(this.hint, 'textContent', message);
        this.renderer.setProperty(this.hint, 'hidden', !message);
        this.renderer.setAttribute(this.input, 'aria-describedby', [this.originalDescription, message && this.hint.id].filter(Boolean).join(' '));
    }

    ngOnDestroy(): void {
        if (this.hint?.parentNode) this.renderer.removeChild(this.hint.parentNode, this.hint);
    }
}
