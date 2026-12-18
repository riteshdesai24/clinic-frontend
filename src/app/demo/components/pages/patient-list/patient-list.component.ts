import { sessionRole } from 'src/app/core/session';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { EMPTY, Subscription, expand, firstValueFrom, of, reduce, switchMap, timer } from 'rxjs';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Popover } from 'primeng/popover';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-patient-list',
  templateUrl: './patient-list.component.html',
  styleUrls: ['./patient-list.component.scss']
})
export class PatientListComponent implements OnInit, OnDestroy {
  readonly mayManage = ['Owner','Owner and Doctor'].includes(sessionRole() || '');

  @ViewChild('filterPanel') filterPanel!: Popover;

  patientList: any[] = [];
  totalRecords = 0;
  conditions: string[] = [];
  exportingCsv = false;

  loading = false;
  searchTerm = '';
  statusFilter = 'AL';
  selectedGenders: string[] = [];
  selectedConditions: string[] = [];
  selectedDoctors: string[] = [];
  minAge = 0;
  maxAge = 100;
  readonly ageBounds = 100;
  doctors: { id: string; name: string }[] = [];
  page = 1;
  readonly pageSize = 10;
  private patientLoad?: Subscription;
  private conditionsLoaded = false;

  changePage(page: number): void {
    this.loadPatients(page);
  }

  constructor(
    private router: Router,
    private confirm: ConfirmationService,
    private msg: MessageService,
    private api: AuthService
  ) {}

  ngOnInit(): void {
    this.loadPatients();
    this.loadDoctors();
  }

  ngOnDestroy(): void {
    this.patientLoad?.unsubscribe();
  }

  private loadDoctors(): void {
    this.api.getDoctorList(undefined, 100).subscribe({
      next: (res: any) => {
        const records = Array.isArray(res?.data) ? res.data : res?.data?.doctors || res?.doctors || [];
        this.doctors = records.map((doctor: any) => ({
          id: String(doctor._id || doctor.id || ''),
          name: doctor.staffname || doctor.name || [doctor.firstName, doctor.lastName].filter(Boolean).join(' ') || 'Doctor'
        })).filter((doctor: any) => doctor.id);
      },
      error: () => { this.doctors = []; }
    });
  }

  // ====================
  // LOAD
  // ====================
  loadPatients(page = this.page, delay = 0): void {
    this.patientLoad?.unsubscribe();
    this.loading = true;
    const filters = this.patientFilters();
    this.patientLoad = (delay ? timer(delay) : of(0)).pipe(
      switchMap(() => this.api.getPatientList(page, this.pageSize, {
        ...filters,
        ...(!this.conditionsLoaded && { includeConditions: '1' }),
      })),
    ).subscribe({
      next: response => {
        if (!Array.isArray(response?.data)) {
          this.patientList = [];
          this.totalRecords = 0;
          this.loading = false;
          this.msg.add({ severity: 'error', summary: 'Patients unavailable', detail: 'Could not load patient records. Please retry.' });
          return;
        }
        const lastPage = Math.max(1, response.totalPages ?? 1);
        if (page > lastPage) {
          this.loadPatients(lastPage);
          return;
        }
        this.page = page;
        this.patientList = response.data ?? [];
        this.totalRecords = response.count ?? this.patientList.length;
        if (Array.isArray(response.conditions)) {
          this.conditions = response.conditions;
          this.conditionsLoaded = true;
        }
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.msg.add({ severity: 'error', summary: 'Error', detail: 'Failed to load patients' });
      },
    });
  }

  refreshPatients(): void {
    this.conditionsLoaded = false;
    this.loadPatients();
  }

  onSearch(event: Event): void {
    this.searchTerm = (event.target as HTMLInputElement).value.trim();
    this.loadPatients(1, 250);
  }

  private patientFilters(): Record<string, string | number | string[]> {
    const doctorNames = this.doctors.filter(doctor => this.selectedDoctors.includes(doctor.id)).map(doctor => doctor.name);
    return {
      status: this.statusFilter,
      ...(this.searchTerm && { search: this.searchTerm }),
      ...(this.selectedGenders.length && { gender: this.selectedGenders }),
      ...(this.selectedConditions.length && { condition: this.selectedConditions }),
      ...(this.selectedDoctors.length && { doctorId: this.selectedDoctors, doctorName: doctorNames }),
      ...(this.minAge > 0 && { minAge: this.minAge }),
      ...(this.maxAge < this.ageBounds && { maxAge: this.maxAge }),
    };
  }

  patientConditions(patient: any): string[] {
    const values = [patient.medicalConditions, patient.dentalConditions, patient.chronicConditions, patient.condition];
    return values.flatMap(value => Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;\n]/) : [])
      .map(value => typeof value === 'object' ? value?.name || value?.label || '' : String(value))
      .map(value => value.trim()).filter(Boolean);
  }

  patientAge(patient: any): number | null {
    if (patient.age !== undefined && patient.age !== null && patient.age !== '') return Number(patient.age);
    const dob = patient.dateOfBirth || patient.dob;
    if (!dob) return null;
    const date = new Date(dob);
    if (Number.isNaN(date.getTime())) return null;
    const now = new Date();
    return now.getFullYear() - date.getFullYear() - (now < new Date(now.getFullYear(), date.getMonth(), date.getDate()) ? 1 : 0);
  }

  displayName(value: any): string {
    if (typeof value === 'string') return value;
    return value?.name || [value?.firstName, value?.lastName].filter(Boolean).join(' ');
  }

  toggleValue(values: string[], value: string, checked: boolean): void {
    const index = values.indexOf(value);
    if (checked && index < 0) values.push(value);
    if (!checked && index >= 0) values.splice(index, 1);
    this.applyFilters();
  }

  resetFilters(): void {
    this.statusFilter = 'AL';
    this.selectedGenders = [];
    this.selectedConditions = [];
    this.selectedDoctors = [];
    this.minAge = 0;
    this.maxAge = this.ageBounds;
    this.applyFilters();
  }

  applyFilters(): void {
    this.loadPatients(1);
  }

  async exportPatients(): Promise<void> {
    this.exportingCsv = true;
    const filters = this.patientFilters();
    try {
      const records = await firstValueFrom(this.api.getPatientList(1, 100, filters).pipe(
        expand(response => response.page < response.totalPages
          ? this.api.getPatientList(response.page + 1, 100, filters)
          : EMPTY),
        reduce((patients: any[], response) => {
          patients.push(...(response.data ?? []));
          return patients;
        }, []),
      ));
      const columns = ['Name', 'Age', 'Gender', 'Status', 'Last Visit', 'Condition', 'Doctor'];
      const rows = records.map(p => [
        `${p.firstName || ''} ${p.lastName || ''}`.trim(), this.patientAge(p) ?? '', p.gender || '',
        p.status || (p.isActive === false ? 'Inactive' : 'Active'), p.lastVisit || p.lastVisitDate || '',
        this.patientConditions(p).join('; '), this.displayName(p.doctor || p.primaryDoctor || p.generalPractitioner || p.doctorName)
      ]);
      const csv = [columns, ...rows].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'patients.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      this.msg.add({ severity: 'error', summary: 'Export failed', detail: 'Could not export patients.' });
    } finally {
      this.exportingCsv = false;
    }
  }

  // ====================
  // NAV
  // ====================
  createPatient(): void {

    this.router.navigate(['/pages/patient']);
  }

  editPatient(p: any): void {

    this.router.navigate(['/pages/patient'], {
      queryParams: { edit: true, id: p._id }
    });
  }

  viewPatient(p: any): void {

    this.router.navigate(['/pages/patient'], {
      queryParams: { view: true, id: p._id }
    });
  }

  // ====================
  // DELETE
  // ====================
  deletePatient(p: any): void {

    this.confirm.confirm({

      message: `Delete ${p.firstName} ${p.lastName}?`,
      header: 'Confirm Delete',
      icon: 'pi pi-exclamation-triangle',

      accept: () => {

        this.api.deletePatient(p._id)
          .subscribe({

            next: () => {

              this.msg.add({
                severity: 'success',
                summary: 'Deleted',
                detail: 'Patient deleted'
              });

              this.refreshPatients();
            },

            error: () => {

              this.msg.add({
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
