import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, TemplateRef, ViewChild } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom } from 'rxjs';
import { AuthService } from 'src/app/demo/service/auth.service';

type RecordKind = 'patients' | 'doctors';
type ExcelRecord = Record<string, unknown>;

const columns = {
  patients: ['firstName', 'lastName', 'phone', 'email', 'gender', 'dob', 'age', 'address1', 'address2', 'city', 'state', 'country', 'pincode'],
  doctors: ['firstName', 'lastName', 'staffname', 'email', 'phone', 'specialization', 'registrationNumber', 'qualifications', 'yearsExperience', 'consultationFee', 'available']
};

const required = {
  patients: ['firstName', 'lastName', 'phone'],
  doctors: ['email', 'registrationNumber']
};

const headerKey = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-list-excel',
  standalone: true,
  imports: [CommonModule, ButtonModule, TooltipModule],
  template: `
    <div class="excel-actions" [class.excel-actions-compact]="compact">
      <input #fileInput type="file" accept=".xlsx,.xls" hidden (change)="prepareImport(fileInput)">
      <button *ngIf="!templateOnly" pButton type="button" class="p-button-outlined"
        aria-label="Upload Excel" [pTooltip]="compact ? 'Upload Excel' : ''"
        [disabled]="busy" (click)="fileInput.click()"><i pButtonIcon class="pi pi-upload" aria-hidden="true"></i><span *ngIf="!compact" pButtonLabel>Upload Excel</span></button>
      <button *ngIf="!templateOnly" pButton type="button" class="p-button-outlined"
        aria-label="Download Excel" [pTooltip]="compact ? 'Download Excel' : ''"
        [disabled]="busy" (click)="download()"><i pButtonIcon class="pi pi-download" aria-hidden="true"></i><span *ngIf="!compact" pButtonLabel>Download Excel</span></button>
      <button pButton type="button" [class.p-button-outlined]="compact" [class.p-button-text]="!compact"

        [pTooltip]="compact ? 'Download Excel template' : ''"
        [attr.aria-label]="'Download Excel template for ' + kind" [disabled]="busy" (click)="download(true)"><i pButtonIcon *ngIf="compact" class="pi pi-file-excel" aria-hidden="true"></i><span *ngIf="!compact" pButtonLabel>Template</span></button>
    </div>
    <ng-container *ngIf="!compact" [ngTemplateOutlet]="feedback"></ng-container>
    <ng-template #feedback>
      <div *ngIf="pending.length || sourceWorkbook" class="excel-review">
        <span>{{ fileName }} · {{ sourceWorkbook ? sourceReady : pending.length }} {{ kind }} ready to import.</span>
        <span *ngIf="kind === 'doctors'">New doctors receive the usual welcome email.</span>
        <button class="primary-action" pButton type="button" [disabled]="busy" (click)="importRows()"><span pButtonLabel>Import rows</span></button>
        <button pButton type="button" class="p-button-text" [disabled]="busy" (click)="clearPending()"><span pButtonLabel>Cancel</span></button>
      </div>
      <div aria-live="polite">
        <div *ngIf="message || issues.length" class="excel-feedback" [class.excel-feedback-error]="failed">
          <i [class]="failed ? 'pi pi-exclamation-circle' : 'pi pi-info-circle'" aria-hidden="true"></i>
          <div class="excel-feedback-content">
            <p *ngIf="message">{{ message }}</p>
            <details *ngIf="issues.length" class="excel-issues">
              <summary>{{ issues.length }} {{ issues.length === 1 ? 'row needs' : 'rows need' }} attention</summary>
              <ul><li *ngFor="let issue of issues">{{ issue }}</li></ul>
            </details>
          </div>
          <button *ngIf="!busy" pButton type="button" class="p-button-text excel-dismiss"
            aria-label="Dismiss Excel message" (click)="message = ''; issues = []; failed = false"><i pButtonIcon class="pi pi-times" aria-hidden="true"></i></button>
        </div>
      </div>
    </ng-template>
  `,
  styles: [`
    :host { display: block; margin: .75rem 0; }
    .excel-actions, .excel-review { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
    :host(.compact-excel) { margin: 0; }
    .excel-actions-compact { flex-wrap: nowrap; gap: .35rem; }
    .excel-actions-compact button { display: inline-flex; align-items: center; justify-content: center; gap: 0; width: var(--excel-icon-size, 2.5rem); min-width: var(--excel-icon-size, 2.5rem); height: var(--excel-icon-size, 2.5rem); min-height: var(--excel-icon-size, 2.5rem); padding: 0; border-radius: var(--pastel-radius-sm, 8px); }
    .excel-actions-compact button .p-button-icon { margin: 0; }
    .excel-review { margin-bottom: .75rem; font-size: .9rem; }
    .excel-feedback { display: flex; align-items: flex-start; gap: .6rem; margin-bottom: 1rem;
      padding: .7rem .85rem; border: 1px solid var(--surface-border); border-radius: 8px;
      background: var(--surface-ground); font-size: .9rem; }
    .excel-feedback > i { margin-top: .15rem; }
    .excel-feedback-error { color: var(--pastel-peach-800); background: var(--pastel-peach-100); border-color: var(--pastel-peach-200); }
    .excel-feedback-content { flex: 1; min-width: 0; }
    .excel-feedback p { margin: 0; overflow-wrap: anywhere; }
    .excel-feedback p + .excel-issues { margin-top: .4rem; }
    .excel-issues summary { cursor: pointer; }
    .excel-issues ul { margin-bottom: 0; }
    .excel-dismiss { width: 1.75rem; height: 1.75rem; padding: 0; }
  `]
})
export class ListExcelComponent {
  @Input({ required: true }) kind!: RecordKind;
  @Input() compact = false;
  @Input() templateOnly = false;
  @ViewChild('feedback', { static: true }) feedback!: TemplateRef<unknown>;
  @Output() recordsImported = new EventEmitter<void>();

  busy = false;
  message = '';
  failed = false;
  issues: string[] = [];
  fileName = '';
  pending: { row: number; data: ExcelRecord }[] = [];

  sourceWorkbook: File | null = null;
  sourceReady = 0;

  clearPending(): void {
    this.pending = [];
    this.sourceWorkbook = null;
    this.sourceReady = 0;
  }

  private saveWorkbook(blob: Blob, name: string): void {
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  constructor(private api: AuthService) {}

  async download(template = false): Promise<void> {
    this.busy = true;
    this.failed = false;
    this.message = template ? 'Preparing Excel template…' : 'Preparing Excel download…';
    try {
      if (!template) {
        const blob = await firstValueFrom(this.api.exportListingExcel(this.kind));
        this.saveWorkbook(blob, this.kind + '.xlsx');
        this.message = 'Excel downloaded.';
        return;
      }
      if (this.kind === 'patients') {
        const blob = await firstValueFrom(this.api.downloadPatientImportTemplate());
        this.saveWorkbook(blob, 'patient-import-template.xlsx');
        this.message = 'Template downloaded.';
        return;
      }
      const spreadsheet = await import('xlsx');
      const fields = columns[this.kind];
      const sheet = spreadsheet.utils.aoa_to_sheet([fields]);
      sheet['!cols'] = fields.map(field => ({ wch: Math.max(18, field.length + 3) }));
      const workbook = spreadsheet.utils.book_new();
      spreadsheet.utils.book_append_sheet(workbook, sheet, this.kind);
      spreadsheet.writeFile(workbook, this.kind + (template ? '-template' : '') + '.xlsx');
      this.message = 'Template downloaded.';
    } catch {
      this.failed = true;
      this.message = 'Could not download the Excel file.';
    } finally {
      this.busy = false;
    }
  }

  async prepareImport(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.busy = true;
    this.failed = false;
    this.clearPending();
    this.issues = [];
    this.fileName = file.name;
    this.message = 'Reading Excel file…';

    try {
      if (!/\.xlsx?$/i.test(file.name)) throw new Error('Choose an .xlsx or .xls Excel file.');
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose an Excel file up to 2 MB.');
      const spreadsheet = await import('xlsx');
      const workbook = spreadsheet.read(await file.arrayBuffer(), { type: 'array', sheets: 0 });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet?.['!ref']) throw new Error('The workbook is empty.');
      const rows = spreadsheet.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '', blankrows: true, dateNF: 'yyyy-mm-dd' });
      if (rows.length > 501) throw new Error('Import up to 500 rows at a time.');
      const keys = (rows.shift() ?? []).map(headerKey);
      if (this.kind === 'patients' && keys.includes('name') && keys.includes('mobile')) {
        const result = await firstValueFrom(this.api.previewPatientWorkbook(file));
        this.issues = result.errors.map(issue => `Row ${issue.row}: ${issue.message}`);
        this.sourceReady = result.ready;
        this.sourceWorkbook = result.ready ? file : null;
        this.failed = !result.ready;
        this.message = result.ready ? '' : 'No valid rows to import.';
        return;
      }
      const fields = columns[this.kind];
      const indexes = fields.map(field => keys.indexOf(headerKey(field)));
      const missing = required[this.kind].filter(field => !keys.includes(headerKey(field)));
      if (this.kind === 'doctors' && !keys.includes('staffname') &&
          (!keys.includes('firstname') || !keys.includes('lastname'))) missing.push('staffname or firstName and lastName');
      if (missing.length) {
        throw new Error(`Required columns are missing: ${missing.join(', ')}. Use the Excel template for the correct headers.`);
      }

      const firstDataRow = spreadsheet.utils.decode_range(sheet['!ref']).s.r + 2;
      rows.forEach((cells, index) => {
        if (!cells.some(cell => String(cell).trim())) return;
        const row = firstDataRow + index;
        const data: ExcelRecord = Object.fromEntries(fields.flatMap((field, i) => {
          const value = String(cells[indexes[i]] ?? '').trim();
          return value ? [[field, value]] : [];
        }));
        const missingValues = required[this.kind].filter(field => !data[field]);
        if (this.kind === 'doctors') {
          data['staffname'] ||= [data['firstName'], data['lastName']].filter(Boolean).join(' ');
          if (!data['staffname']) missingValues.push('staffname');
          const available = String(data['available'] ?? '').toLowerCase();
          if (available) {
            if (!['true', 'false', 'yes', 'no', '1', '0'].includes(available)) {
              this.issues.push(`Row ${row}: available must be TRUE or FALSE.`);
              return;
            }
            data['available'] = ['true', 'yes', '1'].includes(available);
          }
        }
        if (missingValues.length) this.issues.push(`Row ${row}: missing ${missingValues.join(', ')}.`);
        else this.pending.push({ row, data });
      });
      this.failed = !this.pending.length;
      this.message = this.failed ? 'No valid rows to import.' : '';
    } catch (error) {
      this.failed = true;
      this.message = (error as { error?: { message?: string } })?.error?.message ||
        (error instanceof Error ? error.message : 'Could not read the Excel file.');
    } finally {
      this.busy = false;
    }
  }

  async importRows(): Promise<void> {
    if (this.busy || (!this.pending.length && !this.sourceWorkbook)) return;
    this.busy = true;
    this.failed = false;
    const rows = this.pending;
    this.message = 'Importing Excel rows…';
    try {
      if (this.sourceWorkbook) {
        const result = await firstValueFrom(this.api.importListingExcel('patients', this.sourceWorkbook));
        this.clearPending();
        this.issues = result.errors.map(issue => `Row ${issue.row}: ${issue.message}`);
        this.message = `Imported ${result.created} patients. ${result.skipped} duplicates skipped.`;
        if (result.created) this.recordsImported.emit();
        return;
      }
      const spreadsheet = await import('xlsx');
      const fields = columns[this.kind];
      const workbook = spreadsheet.utils.book_new();
      const cells = rows.map(({ data }) => fields.map(field => data[field] ?? ''));
      spreadsheet.utils.book_append_sheet(workbook, spreadsheet.utils.aoa_to_sheet([fields, ...cells]), this.kind);
      const bytes = spreadsheet.write(workbook, { type: 'array', bookType: 'xlsx' });
      const file = new File([bytes], this.kind + '.xlsx');
      const result = await firstValueFrom(this.api.importListingExcel(this.kind, file));
      this.pending = [];
      for (const issue of result.errors) {
        this.issues.push(`Row ${rows[issue.row - 2]?.row ?? issue.row}: ${issue.message}`);
      }
      this.message = `Imported ${result.created} of ${rows.length} submitted rows. ${result.skipped} duplicates skipped.`;
      if (result.created) this.recordsImported.emit();
    } catch (error: any) {
      this.failed = true;
      this.message = error?.error?.message || 'Could not import the Excel file.';
    } finally {
      this.busy = false;
    }
  }
}
