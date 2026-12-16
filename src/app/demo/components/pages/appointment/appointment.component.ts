import { clinicViewRole } from 'src/app/core/session';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import {
    AbstractControl,
    FormBuilder,
    FormGroup,
    ValidationErrors,
    ValidatorFn,
    Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService, TreatmentCategory } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-appointment',
    templateUrl: './appointment.component.html',
    styleUrls: ['./appointment.component.scss'],
})
export class AppointmentComponent implements OnInit {
    @Input() patientId?: string;
    @Input() patientName?: string;
    @Input() dialogMode = false;
    @Input() defaultDate?: Date | string | null;
    @Output() close = new EventEmitter<void>();

    appointmentForm!: FormGroup;
    loading = false;
    error: string | null = null;
    success: string | null = null;
    appointmentId: string | null = null;
    isEdit = false;
    isView = false;
    isDoctor = false;
    minAppointmentDate = this.todayAtMidnight();
    private originalAppointmentDate: number | null = null;
    private returnUrl = '/pages/appointment-list';

    private readonly appointmentDateValidator: ValidatorFn = (
        control: AbstractControl,
    ): ValidationErrors | null => {
        const date = this.toCalendarDate(control.value);
        if (!control.value) return null;
        if (!date) return { invalidDate: true };
        const day = this.dateAtMidnight(date).getTime();
        return day < this.minAppointmentDate.getTime() && day !== this.originalAppointmentDate
            ? { pastDate: true }
            : null;
    };

    private readonly clinicHoursValidator: ValidatorFn = (
        control: AbstractControl,
    ): ValidationErrors | null => {
        const value = control.value;
        if (!value) return null;
        const time = value instanceof Date ? value : this.parseTime(String(value));
        if (!time || Number.isNaN(time.getTime())) return { invalidTime: true };
        return this.isWithinClinicHours(time) ? null : { outsideClinicHours: true };
    };

    timePickerOpen = false;
    keyboardTimeEntry = false;
    clockMode: 'hour' | 'minute' = 'hour';
    draftTime: Date | null = null;
    readonly clockMarks = Array.from({ length: 12 }, (_, index) => {
        const angle = index * Math.PI / 6;
        return { index, left: 50 + 38 * Math.sin(angle), top: 50 - 38 * Math.cos(angle) };
    });

    openTimePicker(): void {
        const selected = this.appointmentForm.get('time')?.value;
        this.draftTime = selected instanceof Date ? new Date(selected.getTime()) : this.currentTime();
        this.clockMode = 'hour';
        this.keyboardTimeEntry = false;
        this.timePickerOpen = true;
    }

    get draftHour(): number {
        return (this.draftTime?.getHours() ?? 0) % 12 || 12;
    }

    get draftMinute(): number {
        return this.draftTime?.getMinutes() ?? 0;
    }

    get draftPeriod(): 'AM' | 'PM' {
        return (this.draftTime?.getHours() ?? 0) < 12 ? 'AM' : 'PM';
    }

    get clockAngle(): number {
        return this.clockMode === 'hour' ? this.draftHour * 30 : this.draftMinute * 6;
    }

    get keyboardTime(): string {
        return this.formatTime(this.draftTime);
    }

    get draftTimeAllowed(): boolean {
        return !!this.draftTime && this.isWithinClinicHours(this.draftTime);
    }

    timeLabel(value: Date | null): string {
        if (!(value instanceof Date) || Number.isNaN(value.getTime())) return 'Select time';
        const hours = value.getHours();
        return (hours % 12 || 12) + ':' + this.twoDigits(value.getMinutes()) + (hours < 12 ? ' AM' : ' PM');
    }

    twoDigits(value: number): string {
        return String(value).padStart(2, '0');
    }

    chooseClockMark(index: number): void {
        const date = this.draftTime ?? this.currentTime();
        if (this.clockMode === 'hour') {
            date.setHours(index + (this.draftPeriod === 'PM' ? 12 : 0));
            this.clockMode = 'minute';
        } else {
            date.setMinutes(index * 5);
        }
        this.draftTime = date;
    }

    choosePeriod(period: 'AM' | 'PM'): void {
        const date = this.draftTime ?? this.currentTime();
        date.setHours(date.getHours() % 12 + (period === 'PM' ? 12 : 0));
        this.draftTime = date;
    }

    enterTime(value: string): void {
        this.draftTime = this.parseTime(value);
    }

    confirmTime(): void {
        if (!this.draftTimeAllowed) return;
        const time = this.appointmentForm.get('time');
        time?.setValue(this.draftTime);
        time?.markAsDirty();
        time?.markAsTouched();
        this.timePickerOpen = false;
    }

    private isWithinClinicHours(date: Date): boolean {
        const minutes = date.getHours() * 60 + date.getMinutes();
        return minutes >= 9 * 60 && minutes <= 20 * 60 + 30;
    }

    private readonly destroyRef = inject(DestroyRef);
    private readonly doctorQueries = new Subject<string>();
    filteredDoctors: { label: string; value: string }[] = [];
    doctorSearchMessage = 'No doctors found.';
    patients: any[] = [];
    filteredPatients: any[] = [];
    statuses = [
        { label: 'Confirmed', code: 'CF' },
        { label: 'Pending', code: 'PE' },
    ];
    appointmentTypes = [
        { label: 'Consultation', code: 'CO' },
        { label: 'Check-up', code: 'CH' },
        { label: 'Follow-up', code: 'FU' },
        { label: 'Procedure', code: 'PR' },
        { label: 'Vaccination', code: 'VA' },
        { label: 'Other', code: 'OT' },
    ];
    treatmentCategories: TreatmentCategory[] = [];
    treatmentCategoriesError = '';
    appointmentDurations = [15, 20, 30, 45, 60, 90].map(minutes => ({ label: `${minutes} minutes`, code: minutes }));

    constructor(
        private fb: FormBuilder,
        private router: Router,
        private route: ActivatedRoute,
        private api: AuthService,
        private msg: MessageService,
    ) {}

    ngOnInit(): void {
        try {
            const user = JSON.parse(
                localStorage.getItem('user') ||
                    sessionStorage.getItem('user') ||
                    '{}',
            );
            const role = clinicViewRole(user);
            this.isDoctor = role === 'DOCTOR' || role === 'DR';
        } catch {
            this.isDoctor = false;
        }
        this.defaultDate =
            this.route.snapshot.queryParamMap.get('date') || this.defaultDate;
        const requestedReturnUrl =
            this.route.snapshot.queryParamMap.get('returnUrl');
        if (requestedReturnUrl === '/' || requestedReturnUrl?.startsWith('/pages/')) {
            this.returnUrl = requestedReturnUrl;
        }
        this.appointmentId = this.route.snapshot.queryParamMap.get('id');
        this.isView =
            this.isDoctor ||
            this.route.snapshot.queryParamMap.get('view') === 'true';
        if (this.isDoctor && !this.appointmentId) {
            this.router.navigate(['/pages/appointment-list']);
            return;
        }

        const requestedDate = this.toCalendarDate(this.defaultDate);
        const initialDate = requestedDate && requestedDate >= this.minAppointmentDate
            ? requestedDate
            : this.isPastClinicClosingTime() ? this.tomorrowAtMidnight() : null;

        this.appointmentForm = this.fb.group({
            patientName: [
                { value: null, disabled: !!this.patientName },
                [Validators.required, (control: AbstractControl) =>
                    control.value && !this.selectedOptionId(control.value) ? { patientSelection: true } : null],
            ],
            patientId: [this.patientId || ''],
            doctorId: [null, [Validators.required, (control: AbstractControl) =>
                control.value && !this.selectedOptionId(control.value) ? { doctorSelection: true } : null]],
            appointmentType: ['CO'],
            treatmentCategoryId: [null],
            durationMinutes: [30],
            reason: [''],
            date: [initialDate, [Validators.required, this.appointmentDateValidator]],
            time: [this.currentTime(), [Validators.required, this.clinicHoursValidator]],
            notes: [''],
            status: ['PE', Validators.required],
        });

        this.api.getTreatmentCategories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: ({ data }) => this.treatmentCategories = data,
            error: () => this.treatmentCategoriesError = 'Could not load treatment categories.',
        });

        this.doctorQueries.pipe(
            switchMap((query) => {
                this.doctorSearchMessage = 'No doctors found.';
                return this.api.getDoctorAutocomplete(query).pipe(
                    map((response) => response.data ?? []),
                    catchError(() => {
                        this.doctorSearchMessage = 'Could not load doctors. Try searching again.';
                        return of([]);
                    }),
                );
            }),
            takeUntilDestroyed(this.destroyRef),
        ).subscribe((doctors) => this.filteredDoctors = doctors);

        this.loadPatients(() => {
            if (this.patientId && this.patientName) {
                const preselected = {
                    label: this.patientName,
                    value: this.patientId,
                };
                this.appointmentForm.patchValue({ patientName: preselected });
            }

            if (this.appointmentId) {
                this.isEdit = !this.isView;
                this.loadAppointment();
            }
        });
    }

    applyCategoryDuration(categoryId: string | null): void {
        const category = this.treatmentCategories.find(item => item._id === categoryId);
        if (category?.setAppointmentDuration && category.durationMinutes) {
            this.includeDurationOption(category.durationMinutes);
            this.appointmentForm.controls['durationMinutes'].setValue(category.durationMinutes);
        }
    }

    private includeDurationOption(minutes: number): void {
        if (!this.appointmentDurations.some(option => option.code === minutes)) {
            this.appointmentDurations = [...this.appointmentDurations, { label: `${minutes} minutes`, code: minutes }]
                .sort((left, right) => left.code - right.code);
        }
    }

    get f() {
        return this.appointmentForm.controls;
    }

    searchDoctors(event: { query: string }): void {
        this.doctorQueries.next(event.query.trim());
    }

    searchPatients(event: any): void {
        const query = (event.query || '').toLowerCase();
        this.filteredPatients = this.patients.filter(
            (p) =>
                p.label.toLowerCase().includes(query) ||
                p.phone.includes(query),
        );
    }

    private formatTime(d: Date | null): string {
        if (!d) return '';
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }

    private currentTime(): Date {
        const now = new Date();
        if (this.isPastClinicClosingTime(now)) {
            now.setHours(9, 0, 0, 0);
            return now;
        }
        const minutes = now.getMinutes();
        const roundedMinutes = Math.ceil((now.getHours() * 60 + minutes + 1) / 30) * 30;
        const nextSlot = Math.max(9 * 60, Math.min(20 * 60 + 30, roundedMinutes));
        now.setHours(Math.floor(nextSlot / 60), nextSlot % 60, 0, 0);
        return now;
    }

    private isPastClinicClosingTime(date = new Date()): boolean {
        return date.getHours() * 60 + date.getMinutes() > 20 * 60 + 30;
    }

    private tomorrowAtMidnight(): Date {
        const tomorrow = this.todayAtMidnight();
        tomorrow.setDate(tomorrow.getDate() + 1);
        return tomorrow;
    }

    private todayAtMidnight(): Date {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return today;
    }

    private dateAtMidnight(date: Date): Date {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }

    private toCalendarDate(value: any): Date | null {
        if (!value) return null;
        if (value instanceof Date) {
            return Number.isNaN(value.getTime()) ? null : value;
        }
        if (typeof value === 'string') {
            const dateOnly = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (dateOnly) {
                return new Date(
                    Number(dateOnly[1]),
                    Number(dateOnly[2]) - 1,
                    Number(dateOnly[3]),
                );
            }
        }
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    private parseTime(t: string): Date | null {
        if (!t) return null;
        const [hh, mm] = t.split(':').map(Number);
        if (isNaN(hh) || isNaN(mm)) return null;
        const d = new Date();
        d.setHours(hh, mm, 0, 0);
        return d;
    }

    refreshAppointmentDateLimit(): void {
        const today = this.todayAtMidnight();
        if (today.getTime() === this.minAppointmentDate.getTime()) return;
        this.minAppointmentDate = today;
        this.appointmentForm
            .get('date')
            ?.updateValueAndValidity({ emitEvent: false });
    }

    onSubmit(): void {
        if (this.isDoctor || this.loading) return;
        this.refreshAppointmentDateLimit();
        if (this.appointmentForm.invalid) {
            this.appointmentForm.markAllAsTouched();
            return;
        }
        this.isEdit ? this.updateAppointment() : this.createAppointment();
    }

    registerNewPatient(): void {
        this.router.navigate(['/pages/patient']);
    }

    createAppointment(): void {
        if (this.isDoctor) return;
        this.loading = true;

        const raw = this.appointmentForm.getRawValue();
        const data: any = {
            doctorId: this.selectedOptionId(raw.doctorId),
            patientId:
                this.patientId || this.selectedOptionId(raw.patientName) || raw.patientId,
            date: raw.date,
            time: this.formatTime(raw.time),
            status: raw.status === 'WL' ? 'PE' : raw.status,
            waitlist: raw.status === 'WL',
            type: raw.appointmentType,
            treatmentCategoryId: raw.treatmentCategoryId,
            durationMinutes: raw.durationMinutes,
            reason: raw.reason,
            notes: raw.notes,
        };

        this.api.createAppointment(data).subscribe({
            next: () => {
                this.success = 'Appointment booked successfully';
                this.msg.add({
                    severity: 'success',
                    summary: 'Success',
                    detail: this.success,
                });
                this.afterSave();
            },
            error: (err) => this.handleError(err),
        });
    }

    updateAppointment(): void {
        if (this.isDoctor) return;
        if (!this.appointmentId) {
            return;
        }

        this.loading = true;

        const raw = this.appointmentForm.getRawValue();
        const data: any = {
            doctorId: this.selectedOptionId(raw.doctorId),
            patientId: this.selectedOptionId(raw.patientName) || raw.patientId,
            date: raw.date,
            time: this.formatTime(raw.time),
            status: raw.status === 'WL' ? 'PE' : raw.status,
            waitlist: raw.status === 'WL',
            type: raw.appointmentType,
            treatmentCategoryId: raw.treatmentCategoryId,
            durationMinutes: raw.durationMinutes,
            reason: raw.reason,
            notes: raw.notes,
        };

        this.api.updateAppointment(this.appointmentId, data).subscribe({
            next: () => {
                this.success = 'Appointment updated successfully';
                this.msg.add({
                    severity: 'success',
                    summary: 'Updated',
                    detail: this.success,
                });
                this.afterSave();
            },
            error: (err) => this.handleError(err),
        });
    }

    loadAppointment(): void {
        if (!this.appointmentId) {
            return;
        }

        this.loading = true;

        this.api.getAppointmentDetails(this.appointmentId).subscribe({
            next: (res: any) => {
                const appt = res.data?.appointment || res.data;
                if (appt) {
                    this.statuses = [
                        { label: 'Confirmed', code: 'CF' },
                        { label: 'Completed', code: 'CO' },
                        { label: 'Pending', code: 'PE' },
                    ];
                    const doctorIdValue =
                        appt.doctorId?._id ||
                        appt.doctorId ||
                        appt.doctor ||
                        '';
                    const patientIdValue =
                        appt.patientId?._id ||
                        appt.patientId ||
                        appt.patient ||
                        '';
                    const patient =
                        appt.patientId && typeof appt.patientId === 'object'
                            ? appt.patientId
                            : null;
                    const patientName =
                        patient?.name ||
                        [patient?.firstName, patient?.lastName]
                            .filter(Boolean)
                            .join(' ') ||
                        appt.patientName;

                    const savedDate = this.toCalendarDate(appt.date);
                    this.originalAppointmentDate = savedDate ? this.dateAtMidnight(savedDate).getTime() : null;

                    const durationMinutes = Number(appt.durationMinutes || appt.duration || 30);
                    this.includeDurationOption(durationMinutes);
                    this.appointmentForm.patchValue({
                        patientName:
                            this.patients.find(
                                (p) => p.value === patientIdValue,
                            ) ||
                            (patientName
                                ? { label: patientName, value: patientIdValue }
                                : null),
                        patientId: patientIdValue,
                        doctorId: doctorIdValue ? {
                            label: appt.doctorId?.staffname || appt.doctorName || 'Doctor',
                            value: doctorIdValue,
                        } : null,
                        date: savedDate,
                        time: this.parseTime(
                            appt.time || appt.appointmentTime || '',
                        ),
                        notes: appt.notes || appt.reason || '',
                        appointmentType: ({
                            CONSULTATION: 'CO', CHECK_UP: 'CH', FOLLOW_UP: 'FU',
                            PROCEDURE: 'PR', VACCINATION: 'VA', OTHER: 'OT'
                        } as Record<string, string>)[appt.type || appt.appointmentType] || appt.type || appt.appointmentType || 'CO',
                        treatmentCategoryId: appt.treatmentCategoryId?._id || appt.treatmentCategoryId || null,
                        durationMinutes,
                        reason: appt.reason || '',
                        status: appt.waitlist ? 'WL' : ({ CONFIRMED: 'CF', PENDING: 'PE', COMPLETED: 'CO' } as Record<string, string>)[appt.status] || appt.status || '',
                    });
                }
                if (this.isView) this.appointmentForm.disable();
                this.loading = false;
            },
            error: (err) => this.handleError(err),
        });
    }

    afterSave(): void {
        this.loading = false;
        if (this.dialogMode) {
            this.close.emit();
            return;
        }
        this.returnToSource();
    }

    loadPatients(onLoaded?: () => void): void {
        this.api.getPatientList(1, 1000).subscribe({
            next: (res: any) => {
                const patients = res.data || res || [];
                this.patients = patients.map((p: any) => ({
                    label: [
                        `${p.firstName || p.name || ''} ${p.lastName || ''}`.trim() ||
                            'Patient',
                        p.phone,
                    ]
                        .filter(Boolean)
                        .join(' - '),
                    phone: String(p.phone || ''),
                    value: p._id || p.id || p.patientId || p.value || '',
                }));
                this.filteredPatients = [...this.patients];
                onLoaded?.();
            },
            error: () => {
                onLoaded?.();
            },
        });
    }

    handleError(err: any): void {
        this.loading = false;
        this.error = err?.error?.message || err?.message || 'Operation failed';
        this.msg.add({
            severity: 'error',
            summary: 'Error',
            detail: this.error,
        });
    }

    onCancel(): void {
        if (this.dialogMode) {
            this.close.emit();
            return;
        }
        this.returnToSource();
    }

    private selectedOptionId(value: any): string {
        if (typeof value === 'string') return value.trim();
        if (value && typeof value === 'object') return String(value.value ?? value._id ?? value.id ?? '').trim();
        return '';
    }

    private returnToSource(): void {
        this.router.navigateByUrl(this.returnUrl);
    }
}
