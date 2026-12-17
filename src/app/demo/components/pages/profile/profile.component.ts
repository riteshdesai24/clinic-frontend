import { clinicViewRole } from 'src/app/core/session';
import { validateFields } from 'src/app/shared/validation';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService } from 'src/app/demo/service/auth.service';
import { SuperAdminApiService } from 'src/app/superadmin/superadmin-api.service';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss']
})
export class ProfileComponent implements OnInit {
  profileForm!: FormGroup;
  clinicForm!: FormGroup;
  passwordForm!: FormGroup;
  profile: any;
  fields: string[] = [];
  loading = true;
  saving = false;
  savingPassword = false;
  editingProfile = false;
  editingDoctor = false;
  editingClinic = false;
  loadingClinicDetails = false;
  editingPassword = false;
  clinicLogo = '';
  logoError = '';
  profilePhoto = '';
  photoError = '';
  private profilePicFile: File | null = null;
  private profilePicChanged = false;
  private clinicLogoFile: File | null = null;
  private clinicLogoChanged = false;
  profileDocuments: any[] = [];
  documentsLoading = false;
  documentsError = '';
  countries: any[] = [];
  filteredCountries: any[] = [];
  filteredStates: any[] = [];
  filteredCities: any[] = [];
  private stateRecords: any[] = [];
  private cityRecords: any[] = [];
  private availableStates: any[] = [];
  private availableCities: any[] = [];
  private profileFormNameFallback: Record<string, string> = {};
  readonly latestBirthDate = new Date();
  readonly profileRoles = ['Owner', 'Owner and Doctor', 'Doctor', 'Staff'];
  readonly profileGroups = [
    { tab: 'Basic info', title: 'Profile information', fields: [
      { key: 'firstName', label: 'First name' },
      { key: 'profileRole', label: 'Role', options: this.profileRoles },
      { key: 'lastName', label: 'Last name' },
      { key: 'center', label: 'Center' }, { key: 'title', label: 'Title', options: ['Dr', 'Mr', 'Ms', 'Mrs', 'Mx'] },
      { key: 'middleNames', label: 'Middle names' },
      { key: 'gender', label: 'Gender', options: ['Male', 'Female', 'Transgender', 'Other', 'Prefer not to say'] },
      { key: 'dateOfBirth', label: 'Date of birth', type: 'date' }
    ] },
    { tab: 'Contact', title: 'Contact information', fields: [
      { key: 'email', label: 'Personal email (sign-in)', type: 'email' },
      { key: 'whatsapp', label: 'WhatsApp' }, { key: 'website', label: 'Website' },
      { key: 'workEmail', label: 'Work email', type: 'email' },
      { key: 'phoneCountryCode', label: 'Mobile calling code', type: 'tel' },
      { key: 'phone', label: 'Mobile', type: 'tel' },
      { key: 'phone2CountryCode', label: 'Second mobile calling code', type: 'tel' },
      { key: 'phone2', label: 'Second mobile / clinic contact', type: 'tel' },
    ] },
    { tab: 'Professional', title: 'Professional details', fields: [
      { key: 'registrationNumber', label: 'Registration / clinic identification number' },
      { key: 'registrationAuthority', label: 'Registration authority' }, { key: 'qualifications', label: 'Qualification' },
      { key: 'specialization', label: 'Specialty' }, { key: 'yearsExperience', label: 'Years of experience', type: 'number' },
    ] },
    { tab: 'Professional', title: 'About the user', fields: [
      { key: 'professionalBio', label: 'Biographical information', type: 'textarea' }
    ] }
  ];
  readonly accessFields = [
    { key: 'isConsultant', label: 'Consultant' }, { key: 'isOrthodontist', label: 'Orthodontist' },
    { key: 'isTeleCaller', label: 'Tele-caller' }, { key: 'isMarketing', label: 'Marketing' },
    { key: 'isAccountant', label: 'Accountant' }, { key: 'loginEnabled', label: 'Enable login' },
    { key: 'mobileAppAccessEnabled', label: 'Enable mobile app access' }
  ];
  readonly profileTabs = ['Basic info', 'Contact', 'Professional', 'Access', 'Working hours'];
  profileTab = 'Basic info';
  readonly days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  readonly timeFields = [
    { key: 'openingTime', label: 'Opening time' }, { key: 'breakStart', label: 'Break start' },
    { key: 'breakEnd', label: 'Break end' }, { key: 'closingTime', label: 'Closing time' }
  ];
  readonly scheduleFields = ['workingHours', 'specialWorkingHours1', 'specialWorkingHours2'];
  private readonly adminProfileFields = [
    ...this.profileGroups.flatMap(group => group.fields.map(field => field.key)),
    ...this.accessFields.map(field => field.key),
    'accessMatrix', ...this.scheduleFields, 'specialWorkingHours1Enabled', 'specialWorkingHours2Enabled'
  ];

  private adminFieldValue(field: string, data: Record<string, any>): any {
    if (this.scheduleFields.includes(field)) {
      return this.days.map(day => ({
        working: false, openingTime: '', breakStart: '', breakEnd: '', closingTime: '',
        ...(field === 'workingHours' ? data[field] : data[field]?.workingHours)?.[day.toLowerCase()]
      }));
    }
    if (field === 'loginEnabled' || field === 'mobileAppAccessEnabled') return data[field] ?? true;
    if (field.startsWith('specialWorkingHours') && field.endsWith('Enabled')) {
      return data[field.slice(0, -'Enabled'.length)]?.enabled ?? false;
    }
    if (this.accessFields.some(item => item.key === field)) return data[field] ?? false;
    if (field === 'accessMatrix') return data[field] ?? null;
    if (field === 'dateOfBirth') {
      return String(data[field] ?? '').slice(0, 10).split('-').reverse().join('/');
    }
    if (field === 'profileRole') return data[field] || (data['role'] === 'ADMIN_DOCTOR' ? 'Owner and Doctor' : 'Owner');
    return data[field] ?? this.profileFormNameFallback[field] ?? '';
  }

  updateWorkingHour(schedule: string, index: number, field: string, value: string | boolean): void {
    const control = this.profileForm.get(schedule);
    control?.setValue(control.value.map((row: any, rowIndex: number) =>
      rowIndex === index ? { ...row, [field]: value } : row));
  }

  trackWorkingDay(index: number): number {
    return index;
  }

  applyWorkingHours(schedule: string, index: number): void {
    const control = this.profileForm.get(schedule);
    const rows = control?.value;
    if (!rows) return;
    const { openingTime, breakStart, breakEnd, closingTime } = rows[index];
    control.setValue(rows.map((row: any) => row.working ? { ...row, openingTime, breakStart, breakEnd, closingTime } : row));
  }

  private readonly clinicFields = ['clinicName', 'address', 'pincode'];

  private readonly editableFields: Record<string, string[]> = {
    ADMIN: this.adminProfileFields,
    ADMIN_DOCTOR: this.adminProfileFields,
    STAFF: ['staffname', 'phone', 'email', 'address1', 'address2', 'address3', 'country', 'state', 'city', 'pincode'],
    DOCTOR: ['staffname', 'phone', 'email', 'specialization', 'address1', 'address2', 'address3', 'country', 'state', 'city', 'pincode']
  };

  constructor(
    private fb: FormBuilder,
    private api: AuthService,
    private msg: MessageService,
    private router: Router,
    private masterApi: SuperAdminApiService
  ) {}

  ngOnInit(): void {
    const strongPassword = Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/);
    this.passwordForm = this.fb.group({
      oldPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, strongPassword]],
      confirmPassword: ['', Validators.required]
    });
    this.loadLocationMasters();
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading = true;
    const storedUser = this.readStoredObject('user');
    const storedRole = clinicViewRole(storedUser) || String(storedUser?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
    const adminProfileRequest = ['ADMIN', 'ADMIN_DOCTOR'].includes(storedRole) || !!storedUser?.adminId;
    const profileRequest = adminProfileRequest ? this.api.getCurrentAdminProfile() : this.api.getCurrentProfile();
    profileRequest.subscribe({
      next: (response: any) => {
        this.profile = { ...storedUser, ...this.unwrapEntity(response, adminProfileRequest ? 'admin' : 'profile') };
        if (!this.profile.role && adminProfileRequest) this.profile.role = storedRole;
        this.clinicLogo = this.profile.clinicLogo || this.profile.logoUrl || this.profile.logo || this.readClinicLogo();
        this.profilePhoto = this.profile.profilePic || this.profile.profilePhoto || this.profile.photoUrl || this.profile.avatar || '';
        this.profilePicChanged = false;
        this.clinicLogoChanged = false;
        const role = clinicViewRole(this.profile) || String(this.profile.role || '').toUpperCase().replace(/[\s-]+/g, '_');
        this.fields = [...(this.editableFields[role] || [])];
        if (this.isAdminDoctor()) {
          const existingName = this.profile.fullName || this.profile.name || this.profile.staffname || '';
          const nameParts = String(existingName).trim().split(/\s+/).filter(Boolean);
          this.profileFormNameFallback = {
            firstName: nameParts[0] || '',
            lastName: nameParts.slice(1).join(' ')
          };
        }
        const controls: Record<string, any> = {};
        this.fields.forEach(field => {
          const fallbackValue = this.isAdminDoctor() && (field === 'firstName' || field === 'lastName')
            ? this.profile[field] || this.profileFormNameFallback[field]
            : this.profile[field];
          const validators = ['firstName', 'lastName'].includes(field)
            ? [Validators.required]
            : [];
          if (['email', 'workEmail'].includes(field)) validators.push(Validators.email);
          if (field === 'yearsExperience') validators.push(Validators.min(0));
          controls[field] = [this.isAdminDoctor()
            ? this.adminFieldValue(field, { ...this.profile, [field]: fallbackValue })
            : fallbackValue || '', validators];
        });
        this.profileForm = this.fb.group(controls);
        validateFields(this.profileForm);
        if (this.isAdminDoctor()) {
          const clinicControls: Record<string, any> = {};
          this.clinicFields.forEach(field => {
            const value = field === 'address'
              ? this.profile.address || [this.profile.address1, this.profile.address2, this.profile.address3].filter(Boolean).join(', ')
              : this.profile[field];
            clinicControls[field] = [value || '', field === 'clinicName' ? Validators.required : []];
          });
          this.clinicForm = this.fb.group(clinicControls);
          validateFields(this.clinicForm);
          this.editingDoctor = true;
        }
        this.normalizeLocationValues();
        this.updateLocationOptions(this.profileForm.get('country')?.value || '');
        this.loading = false;
        this.loadProfileDocuments();
      },
      error: (error: any) => {
        this.loading = false;
        this.msg.add({ severity: 'error', summary: 'Profile unavailable', detail: error?.error?.message || 'Unable to load your profile.' });
      }
    });
  }

  save(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const formValue = this.profileForm.getRawValue();
    const changes = {
      ...formValue,
      country: this.masterId(formValue.country, this.countries),
      state: this.masterId(formValue.state, this.stateRecords),
      city: this.masterId(formValue.city, this.cityRecords),
      clinicLogo: this.clinicLogo,
      profilePhoto: this.profilePhoto
    };
    this.api.updateCurrentProfile(changes).subscribe({
      next: (response: any) => {
        this.profile = { ...this.profile, ...changes, ...(response?.data || {}) };
        this.persistProfile();
        this.saving = false;
        this.editingProfile = false;
        this.msg.add({ severity: 'success', summary: 'Saved', detail: 'Your profile has been updated.' });
      },
      error: (error: any) => {
        this.saving = false;
        this.msg.add({ severity: 'error', summary: 'Could not save', detail: error?.error?.message || 'Unable to update your profile.' });
      }
    });
  }

  saveDoctorProfile(): void {
    if (this.profileForm.invalid) {
      const invalidGroup = this.profileGroups.find(group =>
        group.fields.some(field => this.profileForm.get(field.key)?.invalid));
      this.profileTab = invalidGroup?.tab ?? 'Working hours';
      this.profileForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const values = this.profileForm.getRawValue();
    const changes: Record<string, unknown> = {};
    for (const field of this.fields) {
      if (this.scheduleFields.includes(field) || /^specialWorkingHours[12]Enabled$/.test(field)) continue;
      if (field === 'accessMatrix' && !this.profileForm.get(field)?.dirty) continue;
      const value = values[field] ?? '';
      if (value === this.adminFieldValue(field, this.profile)) continue;
      changes[field] = field === 'dateOfBirth' ? value.split('/').reverse().join('-') : value;
    }
    for (const field of this.scheduleFields) {
      const enabledField = field + 'Enabled';
      const rows = values[field];
      const hoursChanged = JSON.stringify(rows) !== JSON.stringify(this.adminFieldValue(field, this.profile));
      const weekly = field === 'workingHours';
      const enabledChanged = !weekly && values[enabledField] !== this.adminFieldValue(enabledField, this.profile);
      if (!hoursChanged && !enabledChanged) continue;
      const workingHours = Object.fromEntries(this.days.map((day, index) => [day.toLowerCase(), rows[index]]));
      changes[field] = weekly ? workingHours : {
        enabled: values[enabledField],
        ...(hoursChanged && { workingHours })
      };
    }
    const photoChanged = this.profilePicChanged;
    const id = this.currentAdminId();
    if (!id) {
      this.saving = false;
      this.msg.add({ severity: 'error', summary: 'Admin ID unavailable', detail: 'Could not find this Admin record.' });
      return;
    }
    if (!Object.keys(changes).length && !photoChanged) {
      this.saving = false;
      return;
    }
    const payload = this.toAdminFormData(changes, 'profilePic', this.profilePicFile, this.profilePicChanged);
    this.api.updateAdminProfile(id, payload).subscribe({
      next: (response: any) => {
        const updated = this.unwrapEntity(response, 'admin');
        this.profile = { ...this.profile, ...changes, ...updated };
        if (updated.profilePic !== undefined) this.profilePhoto = updated.profilePic;
        else if (photoChanged && !this.profilePicFile) this.profilePhoto = '';
        this.profilePicFile = null;
        this.profilePicChanged = false;
        this.persistProfile();
        this.saving = false;
        this.resetDoctorForm();
        this.msg.add({ severity: 'success', summary: 'Profile saved', detail: 'Your profile has been updated.' });
      },
      error: (error: any) => {
        this.saving = false;
        this.msg.add({ severity: 'error', summary: 'Could not save doctor details', detail: error?.error?.message || 'Unable to update doctor details.' });
      }
    });
  }

  saveClinicDetails(): void {
    if (this.clinicForm.invalid) {
      this.clinicForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const changes = this.clinicForm.getRawValue();
    const id = this.currentAdminId();
    if (!id) {
      this.saving = false;
      this.msg.add({ severity: 'error', summary: 'Admin ID unavailable', detail: 'Could not find this Admin record.' });
      return;
    }
    const payload = this.toAdminFormData(changes, 'clinicLogo', this.clinicLogoFile, this.clinicLogoChanged);
    this.api.updateAdminProfile(id, payload).subscribe({
      next: (response: any) => {
        const updated = this.unwrapEntity(response, 'admin');
        this.profile = { ...this.profile, ...changes, ...updated };
        if (updated.clinicLogo !== undefined) this.clinicLogo = updated.clinicLogo;
        this.clinicLogoFile = null;
        this.clinicLogoChanged = false;
        this.persistProfile();
        this.saving = false;
        this.editingClinic = false;
        this.msg.add({ severity: 'success', summary: 'Clinic details saved', detail: 'Clinic details have been updated.' });
      },
      error: (error: any) => {
        this.saving = false;
        this.msg.add({ severity: 'error', summary: 'Could not save clinic details', detail: error?.error?.message || 'Unable to update clinic details.' });
      }
    });
  }

  resetDoctorForm(): void {
    this.profileForm.reset(Object.fromEntries(this.fields.map(field => [field, this.adminFieldValue(field, this.profile)])));
    this.profilePhoto = this.profile?.profilePic === undefined
      ? this.profile?.profilePhoto || this.profile?.photoUrl || this.profile?.avatar || ''
      : this.profile.profilePic || '';
    this.profilePicFile = null;
    this.profilePicChanged = false;
    this.photoError = '';
  }

  startClinicEdit(): void {
    const id = this.currentAdminId();
    if (!id) {
      this.msg.add({ severity: 'error', summary: 'Admin ID unavailable', detail: 'Could not find this Admin record.' });
      return;
    }
    this.loadingClinicDetails = true;
    this.api.getAdminProfile(id).subscribe({
      next: response => {
        const admin = this.unwrapEntity(response, 'admin');
        this.profile = { ...this.profile, ...admin };
        this.clinicFields.forEach(field => {
          this.clinicForm.get(field)?.setValue(admin[field] || '');
        });
        this.clinicLogo = admin.clinicLogo ?? this.clinicLogo;
        this.clinicLogoFile = null;
        this.clinicLogoChanged = false;
        this.loadingClinicDetails = false;
        this.editingClinic = true;
      },
      error: error => {
        this.loadingClinicDetails = false;
        this.msg.add({ severity: 'error', summary: 'Could not load clinic details', detail: error?.error?.message || 'Unable to load the Admin profile.' });
      }
    });
  }

  cancelClinicEdit(): void {
    this.clinicForm.reset();
    this.clinicFields.forEach(field => this.clinicForm.get(field)?.setValue(this.profile?.[field] || ''));
    this.clinicLogo = this.profile?.clinicLogo || this.readClinicLogo();
    this.clinicLogoFile = null;
    this.clinicLogoChanged = false;
    this.logoError = '';
    this.editingClinic = false;
  }

  onClinicLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.logoError = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type) || file.size > 10 * 1024 * 1024) {
      this.logoError = 'Choose an SVG, PNG, JPEG, GIF, or WebP image under 10 MB.';
      return;
    }
    this.clinicLogoFile = file;
    this.clinicLogoChanged = true;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, 600 / image.width, 300 / image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) { this.logoError = 'Could not prepare this image. Please try another file.'; return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        this.clinicLogo = canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.86);
      };
      image.onerror = () => { this.logoError = 'Could not read this image. Please try another file.'; };
      image.src = String(reader.result || '');
    };
    reader.onerror = () => { this.clinicLogoFile = null; this.clinicLogoChanged = false; this.logoError = 'Could not read this image. Please try another file.'; };
    reader.readAsDataURL(file);
  }

  removeClinicLogo(): void {
    this.clinicLogo = '';
    this.logoError = '';
    this.clinicLogoFile = null;
    if (this.editingClinic) this.clinicLogoChanged = true;
  }

  onProfilePhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.photoError = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
      this.photoError = 'Choose a PNG, JPEG, or WebP image under 8 MB.';
      return;
    }
    this.profilePicFile = file;
    this.profilePicChanged = true;
    const reader = new FileReader();
    reader.onload = () => {
      this.profilePhoto = String(reader.result || '');
    };
    reader.onerror = () => { this.profilePicFile = null; this.profilePicChanged = false; this.photoError = 'Could not read this image. Please try another file.'; };
    reader.readAsDataURL(file);
  }

  removeProfilePhoto(): void {
    this.profilePhoto = '';
    this.photoError = '';
    this.profilePicFile = null;
    this.profilePicChanged = true;
  }

  loadProfileDocuments(): void {
    const role = clinicViewRole(this.profile) || String(this.profile?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
    if (['ADMIN', 'ADMIN_DOCTOR'].includes(role)) {
      this.profileDocuments = Array.isArray(this.profile?.documents) ? this.profile.documents : [];
      this.documentsLoading = false;
      this.documentsError = '';
      return;
    }
    const id = this.profile?._id || this.profile?.id || this.profile?.userId || this.profile?.staffId || this.profile?.doctorId;
    if (!id || !['STAFF', 'DOCTOR', 'DR', 'ST'].includes(role)) {
      this.profileDocuments = [];
      this.documentsError = '';
      this.documentsLoading = false;
      return;
    }
    this.documentsLoading = true;
    this.documentsError = '';
    const request = role === 'STAFF' || role === 'ST'
      ? this.api.getStaffAttachments(String(id))
      : this.api.getDoctorAttachments(String(id));
    request.subscribe({
      next: (response: any) => {
        const list = response?.data?.attachments ?? response?.data?.documents ?? response?.data?.files ??
          response?.attachments ?? response?.documents ?? response?.files ?? response?.data ?? [];
        this.profileDocuments = Array.isArray(list) ? list : [];
        this.documentsLoading = false;
      },
      error: () => {
        this.profileDocuments = [];
        this.documentsLoading = false;
        this.documentsError = 'Could not load documents.';
      }
    });
  }

  documentName(file: any): string {
    if (typeof file === 'string') {
      const name = file.split(/[/?#]/).filter(Boolean).pop();
      return name ? decodeURIComponent(name) : 'Document';
    }
    return file?.originalName || file?.originalname || file?.originalFilename || file?.fileName || file?.filename || file?.name || 'Document';
  }

  formatFileSize(bytes: number): string {
    if (!bytes) return '—';
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  downloadProfileDocument(file: any): void {
    const role = clinicViewRole(this.profile);
    const adminDocumentUrl = typeof file === 'string' ? file : file?.url;
    const isSafeUrl = typeof adminDocumentUrl === 'string'
      && /^(https?:\/\/|\/(?!\/))/i.test(adminDocumentUrl.trim());
    if (['ADMIN', 'ADMIN_DOCTOR'].includes(role) && isSafeUrl) {
      const link = document.createElement('a');
      link.href = adminDocumentUrl.trim();
      link.target = '_blank';
      link.rel = 'noopener';
      link.download = this.documentName(file);
      link.click();
      return;
    }
    const id = this.profile?._id || this.profile?.id || this.profile?.userId || this.profile?.staffId || this.profile?.doctorId;
    const attachmentId = file?._id || file?.id || file?.attachmentId;
    if (!id || !attachmentId) return;
    const request = role === 'STAFF' || role === 'ST'
      ? this.api.downloadStaffAttachment(String(id), String(attachmentId))
      : this.api.downloadDoctorAttachment(String(id), String(attachmentId));
    request.subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = this.documentName(file);
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.documentsError = 'Could not download this document.'
    });
  }

  clinicAddress(): string {
    return this.profile?.address || '—';
  }

  clinicPhoneLabel(): string {
    return this.profile?.phone2 || '—';
  }

  private currentAdminId(): string {
    const user = this.readStoredObject('user');
    const id = this.profile?.adminId || user?.adminId || this.profile?._id || this.profile?.id || user?._id || user?.id;
    return id ? String(id) : '';
  }

  private toAdminFormData(values: Record<string, unknown>, mediaField: string, file: File | null, changed: boolean): FormData {
    const data = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== null) data.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    });
    if (file) data.append(mediaField, file);
    else if (changed) data.append(mediaField, '');
    return data;
  }

  private unwrapEntity(response: any, key: string): any {
    let payload = response?.data ?? response;
    payload = payload?.data ?? payload;
    return payload?.[key] ?? payload?.record ?? payload ?? {};
  }

  private readStoredObject(key: string): any {
    try {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key) || '{}';
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  private readClinicLogo(): string {
    try {
      const clinic = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}');
      return clinic.clinicLogo || clinic.logoUrl || clinic.logo || '';
    } catch { return ''; }
  }

  cancel(): void {
    this.router.navigate(['/']);
  }

  fullName(): string {
    const formName = [this.profileForm?.get('firstName')?.value, this.profileForm?.get('middleName')?.value, this.profileForm?.get('lastName')?.value].filter(Boolean).join(' ');
    return formName || this.profileForm?.get('staffname')?.value || this.profileForm?.get('name')?.value || this.profileForm?.get('fullName')?.value ||
      this.profile?.fullName || this.profile?.name ||
      [this.profile?.firstName, this.profile?.middleName, this.profile?.lastName].filter(Boolean).join(' ') ||
      this.profile?.staffname || this.profile?.clinicName || 'Account';
  }

  initials(): string {
    return this.fullName().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
  }

  roleLabel(): string {
    const role = clinicViewRole(this.profile) || String(this.profile?.role || 'User').toUpperCase();
    return role === 'ADMIN' || role === 'ADMIN_DOCTOR' ? 'Admin Doctor' : role === 'DOCTOR' || role === 'DR' ? 'Doctor' : role === 'STAFF' || role === 'ST' ? 'Staff Member' : role;
  }

  roleBadgeLabel(): string {
    const role = clinicViewRole(this.profile) || String(this.profile?.role || 'User').toUpperCase();
    return role === 'ADMIN' || role === 'ADMIN_DOCTOR' ? 'Admin' : role === 'DOCTOR' || role === 'DR' ? 'Doctor' : role === 'STAFF' || role === 'ST' ? 'Staff' : role;
  }

  isAdminDoctor(): boolean {
    const role = clinicViewRole(this.profile) || String(this.profile?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
    return ['ADMIN', 'ADMIN_DOCTOR'].includes(role);
  }

  displayValue(value: any): string {
    if (!value) return '';
    return typeof value === 'object' ? value.name || value.label || '' : String(value);
  }

  locationLabel(): string {
    const city = this.masterName(this.profile?.city ?? this.profile?.cityId, this.cityRecords);
    const state = this.masterName(this.profile?.state ?? this.profile?.stateId, this.stateRecords);
    const country = this.masterName(this.profile?.country ?? this.profile?.countryId, this.countries);
    const parts = [city, state, country].filter(Boolean);
    if (parts.length) return parts.join(', ');
    const location = this.displayValue(this.profile?.location);
    return location && !/^[a-f\d]{24}$/i.test(location) ? location : '—';
  }

  private masterName(value: any, records: any[]): string {
    if (!value) return '';
    if (typeof value === 'object') return this.displayValue(value);
    const key = String(value).toLowerCase();
    const match = records.find(record => [record?._id, record?.id, record?.name].some(item => String(item ?? '').toLowerCase() === key));
    if (match?.name) return String(match.name);
    return /^[a-f\d]{24}$/i.test(key) ? '' : String(value);
  }

  departmentLabel(): string {
    return this.displayValue(this.profile?.department) || this.displayValue(this.profile?.specialization) || '—';
  }

  startProfileEdit(): void { this.editingProfile = true; }

  cancelProfileEdit(): void {
    this.editingProfile = false;
    this.profileForm.reset();
    this.fields.forEach(field => {
      const fallback = field === 'phone2' ? this.profile?.phoneNumber2 || this.profile?.secondaryPhone
        : field === 'uniqueId' ? this.profile?.uniqueID || this.profile?.userId
        : field === 'clinicPhone' ? this.profile?.clinic?.phone
        : ['firstName', 'lastName'].includes(field) ? this.profileFormNameFallback[field]
        : '';
      this.profileForm.get(field)?.setValue(this.profile?.[field] || fallback || '');
    });
    this.profilePhoto = this.profile?.profilePhoto || this.profile?.photoUrl || this.profile?.avatar || '';
    this.photoError = '';
    this.normalizeLocationValues();
    this.updateLocationOptions(this.profileForm.get('country')?.value || '');
  }

  startPasswordEdit(): void { this.editingPassword = true; }

  cancelPasswordEdit(): void {
    this.passwordForm.reset();
    this.editingPassword = false;
  }

  downloadData(): void {
    const payload = JSON.stringify(this.profile || {}, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'profile-data.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  changePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { oldPassword, newPassword, confirmPassword } = this.passwordForm.getRawValue();
    if (newPassword !== confirmPassword) {
      this.passwordForm.get('confirmPassword')?.setErrors({ mismatch: true });
      return;
    }
    this.savingPassword = true;
    this.api.changePassword(oldPassword, newPassword).subscribe({
      next: () => {
        this.savingPassword = false;
        this.passwordForm.reset();
        this.editingPassword = false;
        this.msg.add({ severity: 'success', summary: 'Password updated', detail: 'Your password has been changed.' });
      },
      error: (error: any) => {
        this.savingPassword = false;
        this.msg.add({ severity: 'error', summary: 'Could not update password', detail: error?.error?.message || 'Unable to change your password.' });
      }
    });
  }

  label(field: string): string {
    const addressLine = /^address([123])$/.exec(field);
    if (addressLine) return `Address Line ${addressLine[1]}`;
    if (field === 'staffname') return 'Name';
    if (field === 'name' || field === 'fullName' || field === 'firstName' || field === 'middleName' || field === 'lastName') return field === 'firstName' ? 'First Name' : field === 'middleName' ? 'Middle Name' : field === 'lastName' ? 'Last Name' : 'Name';
    if (field === 'phone2') return 'Phone 2';
    if (field === 'uniqueId') return 'Unique ID';
    if (field === 'pincode') return 'Pincode';
    return field.replace(/([A-Z])/g, ' $1').replace(/^./, value => value.toUpperCase());
  }

  get addressFields(): string[] {
    return ['address1', 'address2', 'address3', 'country', 'state', 'city', 'pincode']
      .filter(field => !!this.profileForm?.get(field));
  }

  get detailsFields(): string[] {
    return this.fields.filter(field => !this.addressFields.includes(field));
  }

  searchCountries(event: { query: string }): void {
    const query = (event.query || '').toLowerCase();
    this.filteredCountries = this.countries.filter(country => country.name.toLowerCase().includes(query));
  }

  onCountryChange(country: any, clinic = false): void {
    const form = clinic ? this.clinicForm : this.profileForm;
    this.updateLocationOptions(country, form);
    form.get('state')?.setValue('');
    form.get('city')?.setValue('');
    this.availableCities = [];
    this.filteredCities = [];
  }

  onStateChange(state: any, clinic = false): void {
    const stateRecord = this.findRecord(this.stateRecords, state);
    this.availableCities = this.cityRecords
      .filter(city => this.sameReference(city.state ?? city.stateId, stateRecord))
      .filter(city => !!city.name);
    this.filteredCities = [...this.availableCities];
    (clinic ? this.clinicForm : this.profileForm).get('city')?.setValue('');
  }

  searchStates(event: { query: string }): void {
    this.filteredStates = this.availableStates.filter(value => String(value.name || '').toLowerCase().includes((event.query || '').toLowerCase()));
  }

  searchCities(event: { query: string }): void {
    this.filteredCities = this.availableCities.filter(value => String(value.name || '').toLowerCase().includes((event.query || '').toLowerCase()));
  }

  private updateLocationOptions(country: any, form: FormGroup = this.profileForm): void {
    const countryRecord = this.findRecord(this.countries, country);
    this.availableStates = this.stateRecords
      .filter(state => this.sameReference(state.country ?? state.countryId, countryRecord))
      .filter(state => !!state.name);
    this.filteredStates = [...this.availableStates];
    const currentState = form?.get('state')?.value;
    const stateRecord = currentState ? this.findRecord(this.stateRecords, currentState) : null;
    this.availableCities = stateRecord
      ? this.cityRecords.filter(city => this.sameReference(city.state ?? city.stateId, stateRecord) && !!city.name)
      : [];
    this.filteredCities = [...this.availableCities];
  }

  private loadLocationMasters(): void {
    forkJoin({
      countries: this.masterApi.list('countries').pipe(catchError(() => of([]))),
      states: this.masterApi.list('states').pipe(catchError(() => of([]))),
      cities: this.masterApi.list('cities').pipe(catchError(() => of([])))
    }).subscribe(({ countries, states, cities }) => {
      this.countries = this.unwrapMasterList(countries);
      this.stateRecords = this.unwrapMasterList(states);
      this.cityRecords = this.unwrapMasterList(cities);
      this.filteredCountries = [...this.countries];
      if (this.profileForm) {
        this.normalizeLocationValues();
        this.updateLocationOptions(this.profileForm.get('country')?.value || '');
      }
      if (this.clinicForm) {
        this.normalizeLocationValues(this.clinicForm);
        this.updateLocationOptions(this.clinicForm.get('country')?.value || '', this.clinicForm);
      }
    });
  }

  private unwrapMasterList(response: any): any[] {
    const data = response?.data ?? response?.items ?? response;
    return Array.isArray(data) ? data.filter(record => record?.isActive !== false) : [];
  }

  private findRecord(records: any[], value: any): any {
    const candidate = value && typeof value === 'object' ? value : null;
    const key = String(candidate?._id ?? candidate?.id ?? candidate?.name ?? value ?? '').toLowerCase();
    return records.find(record => [record?._id, record?.id, record?.name].some(item => String(item ?? '').toLowerCase() === key)) || candidate;
  }

  private sameReference(reference: any, target: any): boolean {
    if (!reference || !target) return false;
    const referenceKey = String(typeof reference === 'object' ? reference._id ?? reference.id ?? reference.name : reference).toLowerCase();
    return [target._id, target.id, target.name].some(item => String(item ?? '').toLowerCase() === referenceKey);
  }

  private masterId(value: any, records: any[]): any {
    if (!value) return value;
    const record = this.findRecord(records, value);
    return record ? (record._id ?? record.id ?? value) : value;
  }

  private normalizeLocationValues(form: FormGroup = this.profileForm): void {
    for (const [field, records] of [['country', this.countries], ['state', this.stateRecords], ['city', this.cityRecords]] as [string, any[]][]) {
      const control = form?.get(field);
      const value = control?.value;
      if (value) control?.setValue(this.findRecord(records, value) || value, { emitEvent: false });
    }
  }

  private persistProfile(): void {
    const storage = localStorage.getItem('user') ? localStorage : sessionStorage;
    try {
      const user = JSON.parse(storage.getItem('user') || '{}');
      storage.setItem('user', JSON.stringify({ ...user, ...this.profile }));
      const clinicStorage = localStorage.getItem('clinic') ? localStorage : sessionStorage;
      const clinic = JSON.parse(clinicStorage.getItem('clinic') || '{}');
      const role = String(this.profile.role || '').toUpperCase().replace(/[\s-]+/g, '_');
      const clinicDetails = ['ADMIN', 'ADMIN_DOCTOR'].includes(role) ? {
        clinicName: this.profile.clinicName,
        phone2: this.profile.phone2,
        address: this.profile.address,
        pincode: this.profile.pincode
      } : {};
      clinicStorage.setItem('clinic', JSON.stringify({
        ...clinic,
        ...clinicDetails,
        clinicLogo: this.clinicLogo
      }));
      window.dispatchEvent(new Event('clinic-profile-updated'));
    } catch {
      // The server profile remains authoritative if old browser storage is malformed.
    }
  }
}
