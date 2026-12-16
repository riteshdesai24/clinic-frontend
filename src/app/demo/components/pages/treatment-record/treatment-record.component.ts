import { validateFields } from 'src/app/shared/validation';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, expand, reduce } from 'rxjs';
import { AuthService, TreatmentCategory } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-treatment-record',
  templateUrl: './treatment-record.component.html',
  styleUrls: ['./treatment-record.component.scss']
})
export class TreatmentRecordComponent implements OnInit {
  form!: FormGroup;
  appointments: any[] = [];
  loading = false;
  appointmentError = '';
  categoryError = '';
  saving = false;
  savingInvoice = false;
  treatmentSaved = false;
  treatmentCategoriesLoading = true;
  treatmentCategories: TreatmentCategory[] = [];
  private readonly destroyRef = inject(DestroyRef);
  private readonly treatmentsByCategory = new Map<string, any[]>();
  private readonly emptyTreatmentOptions: any[] = [];
  readonly loadingCategories = new Set<string>();
  readonly failedCategories = new Set<string>();
  readonly treatmentDurations = [
    ...[5, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360].map(minutes => {
      const hours = Math.floor(minutes / 60);
      const remainder = minutes % 60;
      const label = [hours ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '', remainder ? `${remainder} min` : ''].filter(Boolean).join(' ');
      return { label, code: String(minutes) };
    }),
    { label: 'Custom Duration', code: 'CU' }
  ];
  invoiceError = '';
  private savedAppointmentId = '';

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private api: AuthService,
    private messages: MessageService
  ) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      appointmentId: ['', Validators.required],
      treatments: this.fb.array([this.createTreatmentCard()]),
      diagnosis: ['', Validators.required],
      notes: [''],
      followUpDate: ['']
    });
    validateFields(this.form);
    this.loadAppointments();
    this.loadTreatmentCategories();
  }

  get treatments(): FormArray { return this.form.get('treatments') as FormArray; }

  private createTreatmentCard(): FormGroup {
    const validAmount = [Validators.min(0), Validators.pattern(/^\d+(?:\.\d{1,2})?$/)];
    return this.fb.group({
      treatmentCategoryId: ['', Validators.required],
      treatmentMasterId: ['', Validators.required],
      duration: [''],
      customDurationMinutes: [null],
      description: [''],
      cost: [null, [Validators.required, ...validAmount]],
      discount: [null, validAmount],
    }, {
      validators: [group => {
        if (group.get('duration')?.value !== 'CU') return null;
        const minutes = group.get('customDurationMinutes')?.value;
        return Number.isSafeInteger(minutes) && minutes > 0 ? null : { invalidCustomDuration: true };
      }, group => Number(group.get('discount')?.value ?? 0) > Number(group.get('cost')?.value ?? 0)
        ? { discountExceedsCost: true }
        : null],
    });
  }

  addTreatment(): void { this.treatments.push(this.createTreatmentCard()); }
  removeTreatment(index: number): void {
    if (this.treatments.length > 1) this.treatments.removeAt(index);
  }

  treatmentFor(index: number): any {
    const id = this.treatments.at(index)?.get('treatmentMasterId')?.value;
    return this.treatmentOptions(this.treatments.at(index).get('treatmentCategoryId')?.value).find(treatment => treatment.value === id);
  }

  onTreatmentSelected(index: number): void {
    const treatment = this.treatmentFor(index);
    const card = this.treatments.at(index);
    if (!treatment || !card) return;
    card.patchValue({ cost: treatment.price, discount: null });
    if (treatment.description) card.patchValue({ description: treatment.description }, { emitEvent: false });
    const minutes = treatment.durationHours != null
      ? Number(String(treatment.durationHours).replace(/\s*hour(?:s|\(s\))?$/i, '')) * 60
      : Number(treatment.estimatedDuration ?? treatment.duration);
    if (Number.isSafeInteger(minutes) && minutes > 0) {
      const preset = this.treatmentDurations.some(option => option.code === String(minutes));
      card.patchValue({ duration: preset ? String(minutes) : 'CU', customDurationMinutes: preset ? null : minutes });
    } else {
      card.patchValue({ duration: '', customDurationMinutes: null });
    }
  }

  treatmentComponents(index: number): any[] {
    const value = this.treatmentFor(index)?.components;
    return Array.isArray(value) ? value : [];
  }

  componentsSummary(index: number): string {
    return this.treatmentComponents(index).map(component => component?.name || component).join(', ');
  }

  save(): void {
    if (this.saving || this.treatmentSaved) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const treatments = (value.treatments || []).filter((item: any) => item.treatmentMasterId);
    const treatmentMasterIds: string[] = treatments.map((item: any) => item.treatmentMasterId);
    if (!treatmentMasterIds.length || this.treatments.invalid) {
      this.treatments.markAllAsTouched();
      return;
    }
    const payload = {
      appointmentId: value.appointmentId?.value || value.appointmentId,
      treatmentMasterIds,
      treatments: treatments.map((item: any) => ({
        treatmentMasterId: item.treatmentMasterId,
        durationMinutes: item.duration === 'CU' ? item.customDurationMinutes : item.duration ? Number(item.duration) : undefined,
        description: item.description,
        treatmentPrice: item.cost,
        discountAmount: item.discount ?? 0
      })),
      diagnosis: value.diagnosis,
      notes: value.notes,
      followUpDate: value.followUpDate || undefined
    };
    this.saving = true;
    this.api.createTreatmentRecord(payload).subscribe({
      next: () => {
        this.saving = false;
        this.treatmentSaved = true;
        this.savedAppointmentId = payload.appointmentId;
        this.form.disable();
        this.issueInvoice();
      },
      error: (error: any) => {
        this.saving = false;
        this.messages.add({ severity: 'error', summary: 'Could not save treatment', detail: error?.error?.message || 'Please check the appointment and try again.' });
      }
    });
  }

  issueInvoice(): void {
    if (!this.savedAppointmentId || this.savingInvoice) return;
    this.savingInvoice = true;
    this.invoiceError = '';
    this.api.createInvoice({ appointmentId: this.savedAppointmentId, gstRate: 0 }).subscribe({
      next: (response: any) => this.finishInvoice(response?.data),
      error: (error: any) => {
        const existing = error?.error?.data;
        if (error?.status === 409 && existing?.invoiceNumber) {
          this.finishInvoice(existing);
          return;
        }
        this.savingInvoice = false;
        this.invoiceError = error?.error?.message || 'Treatment was saved, but the invoice could not be issued. Retry to continue.';
        this.messages.add({ severity: 'warn', summary: 'Treatment saved', detail: this.invoiceError });
      }
    });
  }

  private finishInvoice(invoice: any): void {
    this.savingInvoice = false;
    this.messages.add({
      severity: 'success',
      summary: 'Treatment and invoice saved',
      detail: `${invoice?.invoiceNumber || 'Invoice'} · ${Number(invoice?.totalAmount || 0).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}`
    });
    this.router.navigate(['/pages/invoice-list']);
  }

  cancel(): void { this.router.navigate(['/pages/appointment-list']); }

  private loadAppointments(): void {
    this.loading = true;
    const appointmentId = this.route.snapshot.queryParamMap.get('appointmentId');
    const request = appointmentId
      ? this.api.getAppointmentDetails(appointmentId)
      : this.api.getAppointmentList({ page: 1, limit: 100 });

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const data = response?.data;
        const single = data?.appointment || data;
        const records = appointmentId ? (single ? [single] : []) : (Array.isArray(data) ? data : []);
        this.appointments = records.filter(item => !item.treatmentId && item.status !== 'CANCELLED').map(item => {
          const patient = item.patientId && typeof item.patientId === 'object' ? item.patientId : {};
          const name = item.patientName || patient.name || [patient.firstName, patient.lastName].filter(Boolean).join(' ') || 'Patient';
          return { label: `${name} · ${new Date(item.date).toLocaleDateString()} ${item.time || ''}`, value: item._id || item.id };
        });
        if (appointmentId) {
          if (this.appointments.length) this.form.patchValue({ appointmentId: this.appointments[0].value });
          else this.appointmentError = 'This appointment has been cancelled or already has a treatment record.';
        }
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.appointmentError = error?.error?.message || 'Unable to load appointments.';
      }
    });
  }

  treatmentOptions(categoryId: string): any[] {
    return this.treatmentsByCategory.get(categoryId) ?? this.emptyTreatmentOptions;
  }

  onCategorySelected(index: number, categoryId: string): void {
    this.treatments.at(index).patchValue({ treatmentMasterId: '', duration: '', customDurationMinutes: null, description: '', cost: null, discount: null });
    this.loadCategoryTreatments(categoryId);
  }

  loadCategoryTreatments(categoryId: string): void {
    if (!categoryId || this.treatmentsByCategory.has(categoryId) || this.loadingCategories.has(categoryId)) return;
    this.loadingCategories.add(categoryId);
    this.failedCategories.delete(categoryId);
    const fetchPage = (page: number) => this.api.getTreatmentList({ status: 'AC', treatmentCategoryId: categoryId, limit: 100, page });
    fetchPage(1).pipe(
      expand(response => response.page < response.totalPages ? fetchPage(response.page + 1) : EMPTY),
      reduce((records: any[], response) => records.concat(response.data ?? []), []),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: records => {
        const options = records.filter(treatment =>
          typeof treatment.price === 'number' && Number.isFinite(treatment.price) && treatment.price >= 0
        ).map(treatment => ({
          ...treatment,
          label: `${treatment.name} · ${treatment.price.toLocaleString('en-IN', { style: 'currency', currency: 'INR' })}`,
          value: treatment._id
        }));
        this.treatmentsByCategory.set(categoryId, options);
        this.loadingCategories.delete(categoryId);
      },
      error: () => {
        this.loadingCategories.delete(categoryId);
        this.failedCategories.add(categoryId);
      }
    });
  }

  private loadTreatmentCategories(): void {
    this.api.getTreatmentCategories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        this.treatmentCategories = Array.isArray(data) ? data : [];
        this.treatmentCategoriesLoading = false;
      },
      error: () => {
        this.treatmentCategoriesLoading = false;
        this.categoryError = 'Could not load treatment categories.';
      },
    });
  }
}
