import { sessionRole } from 'src/app/core/session';
import { Subscription } from 'rxjs';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-doctor-list',
  templateUrl: './doctor-list.component.html',
  styleUrls: ['./doctor-list.component.scss']
})
export class DoctorListComponent implements OnInit, OnDestroy {
  readonly mayManage = ['Owner','Owner and Doctor'].includes(sessionRole() || '');

  doctorList: any[] = [];
  filteredDoctorList: any[] = [];

  loading = false;

  count = 0;
  page = 1;
  readonly listPageSize = 10;

  private searchTerm = '';

  get visibleDoctorList(): any[] { return this.filteredDoctorList; }

  changePage(page: number): void { this.loadDoctorList(page); }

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
    this.loadDoctorList();
  }

  // ======================
  // LOAD LIST
  // ======================
  loadDoctorList(page = this.page): void {
    this.listRequest?.unsubscribe();
    this.loading = true;
    this.listRequest = this.authService.getTeamPage('doctors', page, this.listPageSize, this.searchTerm).subscribe({
      next: response => {
        if (!Array.isArray(response?.data)) {
          this.loading = false;
          this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Could not load the list. Please retry.' });
          return;
        }
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) { this.loadDoctorList(lastPage); return; }
        this.page = page;
        this.doctorList = response.data;
        this.filteredDoctorList = response.data;
        this.count = response.count ?? response.data.length;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Failed to load doctor list' });
      }
    });
  }

  onDoctorSearch(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value.trim();
    this.loadDoctorList(1);
  }

  // ======================
  // NAVIGATION
  // ======================
  createNewDoctor(): void {
    this.router.navigate(['/pages/staff'], {
      queryParams: { isUser: 'Doctor' }
    });
  }

  editDoctor(doctor: any): void {
    this.router.navigate(['/pages/staff'], {
      queryParams: {
        isUser: 'Doctor',
        id: doctor._id
      }
    });
    this.messageService.add({
      severity: 'info',
      summary: 'Edit',
      detail: `Editing ${doctor.staffname}`
    });
  }

  viewDoctor(doctor: any): void {
    this.router.navigate(['/pages/staff'], {
      queryParams: {
        isUser: 'Doctor',
        view: true,
        id: doctor._id
      }
    });
    this.messageService.add({
      severity: 'info',
      summary: 'View',
      detail: `Viewing ${doctor.staffname}`
    });
  }

  // ======================
  // DELETE
  // ======================
  deleteDoctor(doctor: any): void {
    this.confirmationService.confirm({
      message: `Delete ${doctor.staffname}?`,
      header: 'Confirm Delete',
      icon: 'pi pi-exclamation-triangle',
      accept: () => {
        this.authService.deleteDoctor(doctor._id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Deleted',
              detail: `${doctor.staffname} deleted`
            });
            this.loadDoctorList();
          },
          error: () => {
            this.messageService.add({
              severity: 'error',
              summary: 'Error',
              detail: 'Delete failed'
            });
          }
        });
      }
    });
  }
}
