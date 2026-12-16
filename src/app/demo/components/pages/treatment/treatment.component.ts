import { validateFields } from 'src/app/shared/validation';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, TreatmentCategory } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-treatment',
  templateUrl: './treatment.component.html',
  styleUrls: ['./treatment.component.scss']
})
export class TreatmentComponent implements OnInit {
  form!: FormGroup;
  loading = false;
  error = '';
  treatmentId: string | null = null;
  isEdit = false;
  clinicData: any = {};
  categories: TreatmentCategory[] = [];
  categoryError = '';
  readonly codeTypes = [{ label: 'HSN', code: 'HS' }, { label: 'SAC', code: 'SA' }];
  statuses = [
    { label: 'Active', code: 'AC' },
    { label: 'Inactive', code: 'IN' }
  ];

  constructor(private fb: FormBuilder, private route: ActivatedRoute, private router: Router, private api: AuthService) {}

  ngOnInit(): void {
    try {
      this.clinicData = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}') || {};
    } catch {
      this.clinicData = {};
    }
    this.treatmentId = this.route.snapshot.queryParamMap.get('id');
    this.isEdit = !!this.treatmentId;
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.pattern(/\S/)]],
      treatmentCategoryId: [null, Validators.required],
      codeType: ['HS', Validators.required],
      code: [''],
      taxRate: [null, [Validators.min(0), Validators.max(100)]],
      perUnit: [true],
      usualSittings: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
      treatmentCode: [''],
      smsEnabled: [false],
      whatsappEnabled: [false],
      labTaskApplicable: [false],
      description: [''],
      duration: [null, [Validators.min(0)]],
      price: [null, [Validators.min(0)]],
      status: ['AC', Validators.required]
    });
    validateFields(this.form);
    this.api.getTreatmentCategories().subscribe({
      next: response => {
        this.categories = Array.isArray(response?.data) ? response.data : [];
        if (!Array.isArray(response?.data)) this.categoryError = 'Could not load treatment categories.';
      },
      error: () => this.categoryError = 'Could not load treatment categories.',
    });
    if (this.treatmentId) this.loadTreatment();
  }

  get f() { return this.form.controls; }

  selectCategory(id: string): void {
    const category = this.categories.find(item => item._id === id);
    if (category) this.form.patchValue({ codeType: category.codeType, code: category.code });
  }

  get totalCharges(): number | null {
    const { price, taxRate } = this.form.value;
    return price == null ? null : price * (1 + (taxRate ?? 0) / 100);
  }

  save(): void {
    if (this.loading) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.error = '';
    const payload = this.form.value;
    const request = this.isEdit && this.treatmentId
      ? this.api.updateTreatment(this.treatmentId, payload)
      : this.api.createTreatment(payload);
    request.subscribe({
      next: () => this.router.navigate(['/pages/treatment-list']),
      error: (err) => { this.loading = false; this.error = err?.error?.message || 'Unable to save treatment.'; }
    });
  }

  private loadTreatment(): void {
    this.loading = true;
    this.api.getTreatmentDetails(this.treatmentId!).subscribe({
      next: (res: any) => {
        const record = res?.data?.treatment || res?.data?.data?.treatment || res?.data?.data || res?.data || res;
        this.form.patchValue({
          name: record?.name ?? record?.treatmentName ?? '',
          treatmentCategoryId: record?.treatmentCategoryId?._id ?? record?.treatmentCategoryId ?? null,
          codeType: record?.codeType ?? 'HS',
          code: record?.code ?? '',
          taxRate: record?.taxRate ?? null,
          perUnit: record?.perUnit ?? true,
          usualSittings: record?.usualSittings ?? 1,
          treatmentCode: record?.treatmentCode ?? '',
          smsEnabled: record?.smsEnabled ?? false,
          whatsappEnabled: record?.whatsappEnabled ?? false,
          labTaskApplicable: record?.labTaskApplicable ?? false,
          description: record?.description ?? '',
          duration: record?.duration ?? null,
          price: record?.price ?? null,
          status: record?.status === 'ACTIVE' ? 'AC' : record?.status === 'INACTIVE' ? 'IN' : record?.status ?? 'AC'
        });
        this.loading = false;
      },
      error: (err) => { this.error = err?.error?.message || 'Unable to load treatment.'; this.loading = false; }
    });
  }

  cancel(): void { this.router.navigate(['/pages/treatment-list']); }
}
