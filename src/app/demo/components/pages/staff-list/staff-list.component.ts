import { Subscription } from 'rxjs';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-staff-list',
  templateUrl: './staff-list.component.html',
  styleUrls: ['./staff-list.component.scss'],
  encapsulation: ViewEncapsulation.None 
})
export class StaffListComponent implements OnInit, OnDestroy {

  staffList: any[] = [];
  filteredStaffList: any[] = [];

  loading = false;

  // Pagination
  count = 0;
  page = 1;
  readonly listPageSize = 10;

  private searchTerm = '';

  get visibleStaffList(): any[] { return this.filteredStaffList; }

  changePage(page: number): void { this.loadStaffList(page); }

  constructor(
    private router: Router,
    private confirmationService: ConfirmationService,
    private messageService: MessageService,
    private authService: AuthService
  ) {}

  private listRequest?: Subscription;

  ngOnDestroy(): void {
    this.listRequest?.unsubscribe();
  }

  ngOnInit(): void {
    this.loadStaffList();
  }

  // ======================
  // LOAD STAFF
  // ======================
  loadStaffList(page = this.page): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    this.listRequest = this.authService.getTeamPage('staff', page, this.listPageSize, this.searchTerm).subscribe({
      next: response => {
        if (!Array.isArray(response?.data)) {
          this.loading = false;
          this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Could not load the list. Please retry.' });
          return;
        }
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) { this.loadStaffList(lastPage); return; }
        this.page = page;
        this.staffList = response.data;
        this.filteredStaffList = response.data;
        this.count = response.count ?? response.data.length;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Failed to load staff list' });
      }
    });
  }

  onStaffSearch(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value.trim();
    this.loadStaffList(1);
  }

  // ======================
  // CREATE
  // ======================
  createNewStaff(): void {
    this.router.navigate(
      ['/pages/staff'],
      { queryParams: { isUser: 'Staff' } }
    );
  }

  // ======================
  // EDIT
  // ======================
  editStaff(staff: any): void {
    this.router.navigate(
      ['/pages/staff'],
      { queryParams: { isUser: 'Staff', id: staff._id } }
    );
    this.messageService.add({
      severity: 'info',
      summary: 'Edit',
      detail: `Editing ${staff.staffname}`
    });
  }

  // ======================
  // VIEW
  // ======================
  viewStaff(staff: any): void {
    this.router.navigate(
      ['/pages/staff'],
      { queryParams: { isUser: 'Staff', id: staff._id, view: true } }
    );
    this.messageService.add({
      severity: 'info',
      summary: 'View',
      detail: `Viewing ${staff.staffname}`
    });
  }

  // ======================
  // DELETE
  // ======================
  deleteStaff(staff: any): void {
    this.confirmationService.confirm({
      message: `Are you sure you want to delete ${staff.staffname}?`,
      header: 'Confirm Delete',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.authService.deleteStaff(staff._id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Deleted',
              detail: `${staff.staffname} deleted`
            });
            this.loadStaffList();
          },
          error: () => {
            this.messageService.add({
              severity: 'error',
              summary: 'Error',
              detail: 'Failed to delete staff'
            });
          }
        });
      }
    });
  }

}
