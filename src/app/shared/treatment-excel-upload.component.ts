import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, TemplateRef, ViewChild, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
  selector: 'app-treatment-excel-upload',
  standalone: true,
  imports: [CommonModule, ButtonModule, TooltipModule],
  template: `
    <div class="excel-toolbar" role="group" aria-label="Excel actions">
      <input #picker type="file" accept=".xlsx" hidden (change)="selectFile(picker)" />
      <button pButton type="button" icon="pi pi-upload" class="p-button-outlined"
        aria-label="Upload Excel" pTooltip="Upload Excel" [disabled]="busy" (click)="picker.click()"></button>
      <button *ngIf="categories" pButton type="button" icon="pi pi-download" class="p-button-outlined"
        aria-label="Download Excel" pTooltip="Download Excel" [disabled]="busy" (click)="download(true)"></button>
      <button pButton type="button" icon="pi pi-file-excel" class="p-button-outlined"
        aria-label="Download Excel template" pTooltip="Download Excel template" [disabled]="busy" (click)="download()"></button>
    </div>
    <ng-template #feedback>
      <div *ngIf="file || message || errors.length" class="excel-feedback">
        <div *ngIf="file" class="excel-review">
          <span>{{ file.name }}</span>
          <button pButton type="button" label="Import" class="primary-action" [disabled]="busy" (click)="upload()"></button>
          <button pButton type="button" label="Cancel" class="p-button-text" [disabled]="busy" (click)="file = null"></button>
        </div>
        <p *ngIf="message" role="status">{{ message }}</p>
        <details *ngIf="errors.length">
          <summary>Excel row results</summary>
          <ul><li *ngFor="let error of errors">Row {{ error.row }}: {{ error.message }}</li></ul>
        </details>
      </div>
    </ng-template>
  `,
  styles: [`
    .excel-toolbar, .excel-review { display: flex; align-items: center; gap: .35rem; flex-wrap: wrap; }
    .excel-toolbar button { width: 40px; height: 40px; padding: 0; }
    .excel-feedback { margin-bottom: 1rem; padding: .75rem; border: 1px solid var(--surface-border); border-radius: 8px; background: var(--surface-ground); }
    .excel-feedback p { margin: .35rem 0; }
  `]
})
export class TreatmentExcelUploadComponent {
  private readonly api = inject(AuthService);
  @Input() categories = false;
  @ViewChild('feedback', { static: true }) feedback!: TemplateRef<unknown>;
  @Output() imported = new EventEmitter<void>();
  file: File | null = null;
  busy = false;
  message = '';
  errors: { row: number; message: string }[] = [];

  selectFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.file = null;
    this.errors = [];
    if (!/\.xlsx$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
      this.message = 'Choose an .xlsx file of up to 2 MB.';
      return;
    }
    this.message = '';
    this.file = file;
  }

  upload(): void {
    if (!this.file || this.busy) return;
    this.busy = true;
    this.message = 'Importing rows…';
    this.api.importTreatmentWorkbook(this.categories, this.file).subscribe({
      next: result => {
        this.busy = false;
        this.file = null;
        this.errors = result.errors;
        this.message = `${result.created} added, ${result.skipped} duplicates skipped, ${result.errors.length - result.skipped} failed.`;
        if (result.created) this.imported.emit();
      },
      error: error => {
        this.busy = false;
        this.message = error.error?.message || 'Could not import the workbook.';
      }
    });
  }

  download(exportData = false): void {
    this.busy = true;
    this.api.downloadTreatmentImportTemplate(this.categories, exportData).subscribe({
      next: workbook => {
        this.busy = false;
        const link = document.createElement('a');
        const url = URL.createObjectURL(workbook);
        link.href = url;
        const name = this.categories ? 'treatment-categories' : 'treatment-masters';
        link.download = name + (exportData ? '.xlsx' : '-template.xlsx');
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => {
        this.busy = false;
        this.message = 'Could not download the workbook.';
      }
    });
  }
}
