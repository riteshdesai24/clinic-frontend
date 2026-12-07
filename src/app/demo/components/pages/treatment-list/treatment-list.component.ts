import { Subscription } from 'rxjs';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, TreatmentCategory } from 'src/app/demo/service/auth.service';

@Component({
  selector: 'app-treatment-list',
  templateUrl: './treatment-list.component.html',
  styleUrls: ['./treatment-list.component.scss']
})
export class TreatmentListComponent implements OnInit, OnDestroy {
  treatments: any[] = [];
  categories: TreatmentCategory[] = [];
  searchTerm = '';
  status = 'AC';
  categoryId = '';
  error = '';
  sortBy: 'name' | 'category' | '' = '';
  sortDirection: 'asc' | 'desc' = 'asc';
  private appliedFilters: Record<string, string> = { status: 'AC' };
  loading = false;
  page = 1;
  totalRecords = 0;
  readonly pageSize = 10;
  changePage(page: number): void { this.loadTreatments(page); }

  constructor(private api: AuthService, private router: Router) {}

  private listRequest?: Subscription;

  ngOnDestroy(): void {
    this.listRequest?.unsubscribe();
  }

  ngOnInit(): void {
    this.loadTreatments();
    this.api.getTreatmentCategories().subscribe({
      next: ({ data }) => this.categories = data,
      error: () => { this.categories = []; },
    });
  }

  loadTreatments(page = this.page): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    this.error = '';
    const params = {
      page, limit: this.pageSize, ...this.appliedFilters,
      ...(this.sortBy && { sortBy: this.sortBy, sortDirection: this.sortDirection })
    };
    this.listRequest = this.api.getTreatmentList(params).subscribe({
      next: res => {
        const lastPage = Math.max(1, res.totalPages);
        if (page > lastPage) { this.loadTreatments(lastPage); return; }
        const data = res.data?.treatments ?? res.data ?? [];
        this.treatments = data;
        this.totalRecords = res.count;
        this.page = page;
        this.loading = false;
      },
      error: () => {
        this.error = 'Could not load treatments.';
        this.loading = false;
      }
    });
  }

  applyFilters(): void {
    this.appliedFilters = {
      ...(this.status && { status: this.status }),
      ...(this.categoryId && { treatmentCategoryId: this.categoryId }),
      ...(this.searchTerm.trim() && { search: this.searchTerm.trim() })
    };
    this.loadTreatments(1);
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.status = 'AC';
    this.categoryId = '';
    this.sortBy = '';
    this.applyFilters();
  }

  sort(field: 'name' | 'category'): void {
    this.sortDirection = this.sortBy === field && this.sortDirection === 'asc' ? 'desc' : 'asc';
    this.sortBy = field;
    this.loadTreatments(1);
  }

  categoryName(treatment: any): string {
    const category = treatment.treatmentCategoryId;
    return category?.name || this.categories.find(item => item._id === category)?.name || '—';
  }

  totalCharge(treatment: any): number | null {
    return treatment.price == null ? null : treatment.price * (1 + (treatment.taxRate ?? 0) / 100);
  }

  addTreatment(): void { this.router.navigate(['/pages/treatment']); }
  editTreatment(treatment: any): void { this.router.navigate(['/pages/treatment'], { queryParams: { id: treatment._id || treatment.id } }); }

  deleteTreatment(treatment: any): void {
    const id = treatment._id || treatment.id;
    if (!id || !confirm(`Delete ${treatment.name || treatment.treatmentName || 'this treatment'}?`)) return;
    this.api.deleteTreatment(id).subscribe({ next: () => this.loadTreatments() });
  }
}
