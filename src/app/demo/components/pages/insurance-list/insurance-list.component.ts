import { Subscription } from 'rxjs';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-insurance-list',
  templateUrl: './insurance-list.component.html',
  styleUrls: ['./insurance-list.component.scss']
})
export class InsuranceListComponent implements OnInit, OnDestroy {

  insuranceList: any[] = [];
  filteredInsuranceList: any[] = [];
  loading = false;
  page = 1;
  totalRecords = 0;
  private searchTerm = '';
  readonly pageSize = 10;

  get visibleInsuranceList(): any[] {
    return this.filteredInsuranceList;
  }

  changePage(page: number): void { this.loadInsurances(page); }

  constructor(
    private router: Router,
    private confirm: ConfirmationService,
    private msg: MessageService,
    private api: AuthService
  ) {}

  private listRequest?: Subscription;

  ngOnDestroy(): void {
    this.listRequest?.unsubscribe();
  }

  ngOnInit(): void {
    this.loadInsurances();
  }

  loadInsurances(page = this.page): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    const params = { page, limit: this.pageSize, search: this.searchTerm };
    this.listRequest = this.api.getInsuranceList(params).subscribe({
      next: res => {
        const lastPage = Math.max(1, res.totalPages ?? 1);
        if (page > lastPage) { this.loadInsurances(lastPage); return; }
        const data = res.data?.insurances ?? res.data ?? [];
        this.insuranceList = this.filteredInsuranceList = data.map((item: any) => this.toInsuranceListItem(item));
        this.totalRecords = res.count ?? data.length;
        this.page = page;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.msg.add({ severity: 'error', summary: 'Error', detail: 'Failed to load insurances' });
      }
    });
  }

  onSearch(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value.trim();
    this.loadInsurances(1);
  }

  private toInsuranceListItem(insurance: any): any {
    return {
      ...insurance,
      insurerName: insurance.insuranceCompany || insurance.insurerName || '',
      company: insurance.companyName || insurance.company || '',
      policyType: insurance.coverageType || insurance.policyType || '',
      contactNumber: insurance.contactPhone || insurance.contactNumber || '',
      email: insurance.contactEmail || insurance.email || ''
    };
  }

  createInsurance(): void {
    this.router.navigate(['/pages/insurance']);
  }

  editInsurance(item: any): void {
    this.router.navigate(['/pages/insurance'], {
      queryParams: { edit: true, id: item._id }
    });
  }

  viewInsurance(item: any): void {
    this.router.navigate(['/pages/insurance'], {
      queryParams: { view: true, id: item._id }
    });
  }

  deleteInsurance(item: any): void {
    this.confirm.confirm({
      message: `Delete policy ${item.policyNumber}?`,
      header: 'Confirm Delete',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.api.deleteInsurance(item._id).subscribe({
          next: () => {
            this.msg.add({ severity: 'success', summary: 'Deleted', detail: 'Insurance deleted' });
            this.loadInsurances();
          },
          error: () => {
            this.msg.add({ severity: 'error', summary: 'Error', detail: 'Delete failed' });
          }
        });
      }
    });
  }

  onInsuranceFileSelect(event: any): void {
    const file = event.files?.[0];
    if (!file) {
      return;
    }

    this.loading = true;
    this.api.importInsurances(file).subscribe({
      next: (response: any) => {
        this.loading = false;
        const results = response?.data || {};
        this.msg.add({
          severity: results.errors?.length ? 'warn' : 'success',
          summary: results.errors?.length ? 'Import completed with issues' : 'Imported',
          detail: `${results.created || 0} created, ${results.updated || 0} updated, ${results.skipped || 0} skipped.`
        });
        this.loadInsurances();
      },
      error: (error: any) => {
        this.loading = false;
        this.msg.add({ severity: 'error', summary: 'Import failed', detail: error?.error?.message || 'Unable to import this file.' });
      }
    });
  }
}
