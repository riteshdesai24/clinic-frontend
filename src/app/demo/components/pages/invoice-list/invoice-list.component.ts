import { clinicViewRole } from 'src/app/core/session';
import { validAmount } from 'src/app/shared/validation';
import { readAllListPages } from 'src/app/shared/read-all-list-pages';
import { Subscription } from 'rxjs';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/demo/service/auth.service';

interface InvoicePaymentDraft {
  amount: number;
  method: string;
  reference: string;
}

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-invoice-list',
  templateUrl: './invoice-list.component.html',
  styleUrls: ['./invoice-list.component.scss']
})
export class InvoiceListComponent implements OnInit, OnDestroy {
  invoices: any[] = [];
  totalRecords = 0;
  private listRequest?: Subscription;
  filteredInvoices: any[] = [];
  invoicePage = 1;
  readonly invoicePageSize = 10;
  selectedStatus: 'ALL' | 'UNPAID' | 'PAID' | 'PARTIALLY_PAID' = 'ALL';
  readonly invoiceTabs = [
    { label: 'All Invoices', code: 'ALL' },
    { label: 'Unpaid', code: 'UNPAID' },
    { label: 'Paid', code: 'PAID' },
    { label: 'Partially Paid', code: 'PARTIALLY_PAID' }
  ] as const;
  searchQuery = '';
  showFilters = false;
  sortOrder: 'NEWEST' | 'OLDEST' = 'NEWEST';
  loading = false;
  savingPayment = false;
  error = '';
  selectedInvoiceId = '';
  readonly paymentMethods = [
    { label: 'Cash', code: 'CA' },
    { label: 'Card', code: 'CD' },
    { label: 'UPI', code: 'UI' },
    { label: 'Bank Transfer', code: 'BT' },
    { label: 'Online', code: 'ON' },
    { label: 'Other', code: 'OT' }
  ];
  paymentDraft: InvoicePaymentDraft = { amount: 0, method: 'CA', reference: '' };
  pdfLoadingId = '';
  pdfError = '';
  pdfUrl = '';
  safePdfUrl: SafeResourceUrl | null = null;
  pdfInvoiceNumber = '';
  previewInvoice: any = null;
  isAdmin = false;
  isDoctor = false;
  doctorOptions: { label: string; code: string; value: string }[] = [];
  selectedDoctorId = '';
  private currentUser: any = {};
  private currentDoctorIds = new Set<string>();
  private patientById = new Map<string, any>();

  constructor(private api: AuthService, private messages: MessageService, private sanitizer: DomSanitizer, private router: Router) {}

  ngOnInit(): void {
    try {
      this.currentUser = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
      const role = clinicViewRole(this.currentUser);
      this.isAdmin = role === 'ADMIN';
      this.isDoctor = role === 'DOCTOR' || role === 'DR';
      [this.currentUser.doctorId, this.currentUser.staffId, this.currentUser._id, this.currentUser.id, this.currentUser.userId]
        .forEach(id => { const value = this.idOf(id); if (value) this.currentDoctorIds.add(value); });
    } catch {
      this.isAdmin = false;
      this.isDoctor = false;
    }
    if (this.isAdmin || this.isDoctor) this.loadDoctors();
    this.loadPatientNames();
    this.loadInvoices();
  }

  private loadPatientNames(): void {
    this.api.getPatientList().subscribe({
      next: (response: any) => {
        const patients = Array.isArray(response?.data) ? response.data : response?.data?.patients || [];
        patients.forEach((patient: any) => {
          const id = this.idOf(patient);
          if (id) this.patientById.set(id, patient);
        });
        this.invoices = this.invoices.map(invoice => this.toListItem(invoice));
      }
    });
  }

  private loadDoctors(): void {
    this.api.getDoctorList(undefined, 100).subscribe({
      next: (res: any) => {
        const records = Array.isArray(res?.data) ? res.data : res?.data?.doctors || res?.doctors || [];
        this.doctorOptions = records.map((doctor: any) => ({
          label: doctor.staffname || doctor.name || [doctor.firstName, doctor.lastName].filter(Boolean).join(' ') || 'Doctor',
          code: 'DR',
          value: this.idOf(doctor)
        })).filter((doctor: any) => doctor.value);
        if (this.isDoctor) {
          const email = String(this.currentUser.email || '').toLowerCase();
          const name = this.userDoctorName().toLowerCase();
          const own = records.find((doctor: any) =>
            (email && String(doctor.email || '').toLowerCase() === email) ||
            (name && String(doctor.staffname || doctor.name || '').toLowerCase() === name)
          );
          const ownId = this.idOf(own);
          if (ownId) this.currentDoctorIds.add(ownId);
        }
      },
      error: () => { /* The authenticated invoice response remains available. */ }
    });
  }

  onDoctorFilterChange(event: Event): void {
    this.selectedDoctorId = (event.target as HTMLSelectElement).value;
    this.applyDoctorFilter();
  }

  selectStatus(status: typeof this.selectedStatus): void {
    this.selectedStatus = status;
    this.applyDoctorFilter();
  }

  onInvoiceSearch(event: Event): void {
    this.searchQuery = (event.target as HTMLInputElement).value.trim().toLowerCase();
    this.applyDoctorFilter();
  }

  onSortChange(event: Event): void {
    this.sortOrder = (event.target as HTMLSelectElement).value as typeof this.sortOrder;
    this.applyDoctorFilter();
  }

  patientReference(invoice: any): string {
    const patient = this.asRecord(invoice.patientId) || this.asRecord(invoice.patient) || {};
    return invoice.patientDisplayId || patient.patientNumber || patient.patientCode || patient.mrn || invoice.patientNumber || invoice.patientCode || invoice.patientDisplayPhone || 'Patient record';
  }

  invoiceDate(invoice: any): any {
    return invoice.issuedAt || invoice.createdAt || invoice.date || null;
  }

  invoiceDueDate(invoice: any): any {
    return invoice.dueDate || invoice.paymentDueDate || invoice.dueAt || null;
  }

  invoiceStatusLabel(invoice: any): string {
    const status = String(invoice.status || '').toUpperCase();
    if (status === 'VOID') return 'Void';
    if (status === 'PAID' || (Number(invoice.totalAmount || 0) > 0 && this.balance(invoice) <= 0)) return 'Paid';
    return Number(invoice.amountPaid || 0) > 0 || status === 'PARTIALLY_PAID' ? 'Partially Paid' : 'Unpaid';
  }

  invoiceStatusClass(invoice: any): string {
    return this.invoiceStatusLabel(invoice).toLowerCase().replace(/\s+/g, '-');
  }

  insuranceClaimStatus(invoice: any): string {
    const status = invoice.insuranceClaimStatus || invoice.claimStatus || invoice.insuranceClaim?.status;
    return typeof status === 'string' && status ? status : 'Not Submitted';
  }

  insuranceClaimClass(invoice: any): string {
    return String(this.insuranceClaimStatus(invoice)).toLowerCase().replace(/\s+/g, '-');
  }

  async exportInvoices(): Promise<void> {
    try {
      const filters = this.listParams(1, 100);
      const records = await readAllListPages<any>(page => this.api.getInvoices({ ...filters, page }));
      const columns = ['Invoice', 'Patient', 'Doctor', 'Issued', 'Status', 'Total', 'Paid', 'Balance'];
      const rows = records.map(record => this.toListItem(record)).map(invoice => [
        invoice.invoiceNumber || invoice._id,
        invoice.patientDisplayName,
        invoice.doctorDisplayName,
        this.invoiceDate(invoice) || '',
        this.invoiceStatusLabel(invoice),
        invoice.totalAmount,
        invoice.amountPaid,
        this.balance(invoice)
      ]);
      const csv = [columns, ...rows].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'invoices.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      this.messages.add({ severity: 'error', summary: 'Export failed', detail: 'Could not download invoices.' });
    }
  }

  openInsuranceClaims(): void {
    this.router.navigate(['/pages/insurance-list']);
  }

  resetInvoiceFilters(): void {
    this.selectedStatus = 'ALL';
    this.selectedDoctorId = '';
    this.applyDoctorFilter();
  }

  onInvoicePageChange(page: number): void {
    this.loadInvoices(page);
  }

  ngOnDestroy(): void {
    this.listRequest?.unsubscribe();
    this.releasePdfUrl();
  }

  viewPdf(invoice: any): void {
    if (!invoice) return;
    this.previewInvoice = invoice;
  }

  startInvoiceCreation(): void {
    this.router.navigate(['/pages/invoice-create']);
  }

  closeInvoicePreview(): void { this.previewInvoice = null; }

  printInvoice(): void { window.print(); }

  invoiceLineItems(invoice: any): any[] {
    const items = invoice?.items || invoice?.lineItems || invoice?.services || invoice?.treatments;
    if (Array.isArray(items) && items.length) return items;
    return [{ description: invoice?.treatmentName || invoice?.description || 'Clinic services', quantity: 1, unitPrice: Number(invoice?.subtotal ?? invoice?.subTotal ?? invoice?.totalAmount ?? 0), total: Number(invoice?.subtotal ?? invoice?.subTotal ?? invoice?.totalAmount ?? 0) }];
  }

  invoiceSubtotal(invoice: any): number {
    return Number(invoice?.subtotal ?? invoice?.subTotal ?? invoice?.taxableAmount ?? invoice?.totalAmount ?? 0);
  }

  invoiceDiscount(invoice: any): number { return Number(invoice?.discountAmount ?? invoice?.discount ?? 0); }

  clinicName(): string {
    try {
      const clinic = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}');
      return clinic.clinicName || clinic.name || 'Clinic';
    } catch { return 'Clinic'; }
  }

  clinicLogo(): string {
    try {
      const clinic = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}');
      const user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
      return clinic.clinicLogo || clinic.logoUrl || clinic.logo || user.clinicLogo || user.logoUrl || '';
    } catch { return ''; }
  }

  clinicAddress(): string {
    try {
      const clinic = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}');
      return [clinic.address, clinic.city, clinic.state, clinic.pincode].filter(Boolean).join(', ');
    } catch { return ''; }
  }

  closePdf(): void {
    this.releasePdfUrl();
    this.pdfInvoiceNumber = '';
  }

  private releasePdfUrl(): void {
    if (this.pdfUrl) URL.revokeObjectURL(this.pdfUrl);
    this.pdfUrl = '';
    this.safePdfUrl = null;
  }

  loadInvoices(page = this.invoicePage): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    this.error = '';
    const params = this.listParams(page, this.invoicePageSize);
    this.listRequest = this.api.getInvoices(params).subscribe({
      next: response => {
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) { this.loadInvoices(lastPage); return; }
        const records = Array.isArray(response.data) ? response.data : response.data?.invoices || [];
        this.invoices = this.filteredInvoices = records.map((invoice: any) => this.toListItem(invoice));
        this.totalRecords = response.count ?? records.length;
        this.invoicePage = page;
        this.loading = false;
      },
      error: error => {
        this.error = error?.error?.message || 'Could not load invoices.';
        this.loading = false;
      }
    });
  }

  private listParams(page: number, limit: number): Record<string, string | number> {
    const params: Record<string, string | number> = {
      page, limit, sort: this.sortOrder, search: this.searchQuery
    };
    if (this.selectedStatus !== 'ALL') params['paymentState'] = this.selectedStatus;
    if (this.isAdmin && this.selectedDoctorId) params['doctorId'] = this.selectedDoctorId;
    return params;
  }

  private toListItem(invoice: any, appointmentFallback?: any): any {
    const appointment = this.asRecord(invoice.appointmentId) || this.asRecord(invoice.appointment) || appointmentFallback || {};
    const patient = this.asRecord(invoice.patientId) || this.asRecord(invoice.patient) ||
      this.asRecord(appointment.patientId) || this.asRecord(appointment.patient) || {};
    const savedPatient = this.patientById.get(this.idOf(invoice.patientId || invoice.patient || appointment.patientId || appointment.patient)) || {};
    const doctor = this.asRecord(invoice.doctorId) || this.asRecord(invoice.doctor) ||
      this.asRecord(appointment.doctorId) || this.asRecord(appointment.doctor) || {};
    return {
      ...invoice,
      patientDisplayName: patient.name || patient.patientName || [patient.firstName, patient.middleName, patient.lastName].filter(Boolean).join(' ') ||
        savedPatient.name || savedPatient.patientName || [savedPatient.firstName, savedPatient.middleName, savedPatient.lastName].filter(Boolean).join(' ') ||
        patient.patientName || invoice.patientName || appointment.patientName || 'Patient',
      patientDisplayPhone: patient.phone || savedPatient.phone || invoice.patientPhone || appointment.patientPhone || '',
      patientDisplayPhoto: patient.profilePhoto || patient.photo || patient.avatar || savedPatient.profilePhoto || savedPatient.photo || savedPatient.avatar || '',
      patientDisplayId: patient.patientNumber || patient.patientCode || patient.mrn || savedPatient.patientNumber || savedPatient.patientCode || savedPatient.mrn || invoice.patientNumber || invoice.patientCode || '',
      doctorDisplayName: doctor.staffname || doctor.name || [doctor.firstName, doctor.lastName].filter(Boolean).join(' ') ||
        invoice.doctorName || appointment.doctorName || 'Doctor',
      doctorIdValue: this.idOf(invoice.doctorId || invoice.doctor || appointment.doctorId || appointment.doctor)
    };
  }

  private applyDoctorFilter(): void { this.loadInvoices(1); }

  get visibleInvoices(): any[] { return this.filteredInvoices; }

  private belongsToCurrentDoctor(invoice: any): boolean {
    const doctor = this.asRecord(invoice.doctorId) || this.asRecord(invoice.doctor) || {};
    const ownName = this.userDoctorName().toLowerCase();
    const ownEmail = String(this.currentUser.email || '').toLowerCase();
    return (this.currentDoctorIds.has(invoice.doctorIdValue)) ||
      (!!ownName && invoice.doctorDisplayName.toLowerCase() === ownName) ||
      (!!ownEmail && String(doctor.email || '').toLowerCase() === ownEmail);
  }

  private userDoctorName(): string {
    return this.currentUser.staffname || this.currentUser.name ||
      [this.currentUser.firstName, this.currentUser.lastName].filter(Boolean).join(' ');
  }

  private asRecord(value: any): any {
    return value && typeof value === 'object' ? value : null;
  }

  private idOf(value: any): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return String(value._id || value.id || value.doctorId || '');
  }

  startPayment(invoice: any): void {
    this.selectedInvoiceId = invoice._id;
    this.paymentDraft = {
      amount: this.balance(invoice),
      method: 'CA',
      reference: ''
    };
  }

  cancelPayment(): void {
    this.selectedInvoiceId = '';
  }

  savePayment(invoice?: any): void {
    const amount = Number(this.paymentDraft.amount);
    const remaining = invoice ? this.balance(invoice) : amount;
    if (this.savingPayment || !this.selectedInvoiceId) return;
    if (!validAmount(amount) || amount <= 0) {
      this.messages.add({ severity: 'warn', summary: 'Invalid amount', detail: 'Enter a positive payment amount with up to two decimal places.' });
      return;
    }
    if (Math.round(amount * 100) > Math.round(remaining * 100)) {
      this.messages.add({ severity: 'warn', summary: 'Amount exceeds balance', detail: 'Payment cannot exceed the remaining invoice balance.' });
      return;
    }
    const reference = this.paymentDraft.reference.trim();
    this.savingPayment = true;
    this.api.recordInvoicePayment(this.selectedInvoiceId, {
      amount,
      method: this.paymentDraft.method,
      ...(reference ? { reference } : {})
    }).subscribe({
      next: () => {
        this.savingPayment = false;
        this.selectedInvoiceId = '';
        this.messages.add({ severity: 'success', summary: 'Payment recorded', detail: 'Invoice balance has been updated.' });
        this.loadInvoices();
      },
      error: (error: any) => {
        this.savingPayment = false;
        this.messages.add({ severity: 'error', summary: 'Payment not recorded', detail: error?.error?.message || 'Please reload the invoice and try again.' });
      }
    });
  }

  balance(invoice: any): number {
    return Math.max(0, Number(invoice.totalAmount || 0) - Number(invoice.amountPaid || 0));
  }
}
