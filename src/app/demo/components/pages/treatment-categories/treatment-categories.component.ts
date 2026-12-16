import { FieldFeedbackDirective } from 'src/app/shared/field-feedback.directive';
import { TableModule } from 'primeng/table';
import { TreatmentExcelUploadComponent } from 'src/app/shared/treatment-excel-upload.component';
import { ListPaginationComponent } from '../../../../shared/list-pagination.component';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { AuthService, TreatmentCategory } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-treatment-categories',
  standalone: true,
  imports: [FieldFeedbackDirective,CommonModule, TableModule, ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, ListPaginationComponent, TreatmentExcelUploadComponent],
  templateUrl: './treatment-categories.component.html',
  styleUrls: ['./treatment-categories.component.scss']
})
export class TreatmentCategoriesComponent implements OnInit {
  private readonly api = inject(AuthService);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
    codeType: ['HS' as TreatmentCategory['codeType'], Validators.required],
    code: [''],
    color: ['#4a89dc'],
    setAppointmentDuration: [false],
    durationMinutes: [null as number | null, [Validators.min(1), Validators.pattern(/^\d+$/)]],
  });

  categories: TreatmentCategory[] = [];
  loading = true;
  saving = false;
  visible = false;
  listError = '';
  error = '';
  editingId?: string;

  page = 1;
  readonly pageSize = 10;
  totalRecords = 0;

  ngOnInit(): void { this.loadCategories(); }

  loadCategories(page = this.page): void {
    this.loading = true;
    this.listError = '';
    this.api.getTreatmentCategories({ page, limit: this.pageSize }).subscribe({
      next: response => {
        if (!Array.isArray(response?.data)) {
          this.loading = false;
          this.listError = 'Could not load treatment categories.';
          return;
        }
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) { this.loadCategories(lastPage); return; }
        this.page = page;
        this.categories = response.data;
        this.totalRecords = response.count ?? response.data.length;
        this.loading = false;
      },
      error: () => { this.listError = 'Could not load treatment categories.'; this.loading = false; },
    });
  }

  open(category?: TreatmentCategory): void {
    this.editingId = category?._id;
    this.form.reset(category);
    this.error = '';
    this.visible = true;
  }

  save(): void {
    if (this.saving) return;
    const fields = this.form.getRawValue();
    if (this.form.controls.name.invalid || (fields.setAppointmentDuration &&
        (this.form.controls.durationMinutes.invalid || fields.durationMinutes === null))) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    this.error = '';
    this.api.saveTreatmentCategory({
      ...fields,
      durationMinutes: fields.setAppointmentDuration ? fields.durationMinutes : null,
    }, this.editingId).subscribe({
      next: () => {
        this.loadCategories(this.editingId ? this.page : 1);
        this.saving = false;
        this.visible = false;
      },
      error: error => {
        this.error = error?.error?.message || 'Could not save the treatment category.';
        this.saving = false;
      }
    });
  }
}
