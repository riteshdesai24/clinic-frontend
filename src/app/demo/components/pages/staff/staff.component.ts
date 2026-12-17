import { validateFields } from 'src/app/shared/validation';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { HttpEventType } from '@angular/common/http';
import { LayoutService } from 'src/app/layout/service/app.layout.service';
import { AuthService } from 'src/app/demo/service/auth.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
  selector: 'app-staff',
  templateUrl: './staff.component.html',
  styleUrls: ['./staff.component.scss']
})
export class StaffComponent implements OnInit, OnDestroy {

  staffForm!: FormGroup;

  loading = false;
  error: string | null = null;
  success: string | null = null;

  clinicname = '';
  clinicId = '';

  isUser: string | null = null;
  isEdit = false;
  isview = false;

  userId: string | null = null;
  selectedDocuments: { file: File; fileName: string; documentType?: string }[] = [];
  staffDocumentType = '';
  readonly staffDocumentTypes = [
    { label: 'Aadhar Card', code: 'AA' },
    { label: 'Pan Card', code: 'PN' },
    { label: 'Driving License', code: 'DL' },
    { label: 'Passport', code: 'PP' },
    { label: 'Other', code: 'OT' }
  ];
  documentsUploading = false;
  documentUploadProgress = 0;
  documentsDragOver = false;
  documentsError = '';
  uploadedDocuments: any[] = [];
  previewVisible = false;
  previewLoading = false;
  previewError = '';
  previewUrl: SafeResourceUrl | null = null;
  previewImageUrl: string | null = null;
  previewKind: 'image' | 'pdf' | 'other' = 'other';
  previewingDocument: any = null;
  previewBlob: Blob | null = null;
  private previewObjectUrl: string | null = null;
  private afterSaveTimer?: ReturnType<typeof setTimeout>;
  documentsLoading = false;
  documentsListError = '';
  credentialsDialogVisible = false;
  createdCredentials: { email: string; username: string; temporaryPassword: string; emailSent: boolean; message: string } | null = null;
  sendingResetEmail = false;
  activeDoctorTab: 'details' | 'documents' = 'details';
  activeFormTab: 'personal' | 'professional' | 'employment' | 'access' = 'personal';
  readonly genderOptions = [
    { label: 'Female', code: 'FE' },
    { label: 'Male', code: 'MA' },
    { label: 'Non-binary', code: 'NB' },
    { label: 'Prefer not to say', code: 'NS' }
  ];
  readonly countryOptions = [
    { label: 'India', code: 'IN' },
    { label: 'United States', code: 'US' },
    { label: 'United Kingdom', code: 'GB' },
    { label: 'Canada', code: 'CA' },
    { label: 'Australia', code: 'AU' },
    { label: 'Other', code: 'OT' }
  ];
  readonly employmentTypeOptions = [
    { label: 'Full Time', code: 'FT' },
    { label: 'Part Time', code: 'PT' },
    { label: 'Contract', code: 'CT' },
    { label: 'Temporary', code: 'TM' }
  ];
  readonly employmentStatusOptions = [
    { label: 'Active', code: 'AC' },
    { label: 'On Leave', code: 'OL' },
    { label: 'Inactive', code: 'IN' }
  ];
  readonly accountStatusOptions = [
    { label: 'Active', code: 'AC' },
    { label: 'Pending', code: 'PE' },
    { label: 'Inactive', code: 'IN' }
  ];
  readonly profileRoleOptions = ['Owner', 'Owner and Doctor', 'Doctor', 'Staff'];
  clinic: any = {};

  constructor(
    public layoutService: LayoutService,
    private fb: FormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private authService: AuthService,
    private messageService: MessageService,
    private sanitizer: DomSanitizer
  ) {}

  documentTypeLabel(code: string | undefined): string {
    return this.staffDocumentTypes.find(type => type.code === code)?.label || code || 'Document';
  }

  private optionCode(value: string | undefined, options: { label: string; code: string }[]): string {
    if (!value) return '';
    const legacyCodes: Record<string, string> = {
      FEMALE: 'FE', MALE: 'MA', NON_BINARY: 'NB', PREFER_NOT_TO_SAY: 'NS', UK: 'GB'
    };
    return options.find(option => option.code === value || option.label.toLowerCase() === value.toLowerCase())?.code || legacyCodes[value] || value;
  }

  ngOnDestroy(): void {
    this.revokePreviewUrl();
    if (this.afterSaveTimer) clearTimeout(this.afterSaveTimer);
  }

  ngOnInit(): void {
    this.userId = this.route.snapshot.queryParamMap.get('id');
    this.isUser = this.route.snapshot.queryParamMap.get('isUser');

    if (this.userId) this.isEdit = true;

    const viewMode = this.route.snapshot.queryParamMap.get('view');
    if (viewMode === 'true') this.isview = true;

    try {
      this.clinic = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}') || {};
    } catch {
      this.clinic = {};
    }
    this.clinicname = this.clinic.clinicName || '';
    this.clinicId   = this.clinic._id || '';

    this.staffForm = this.fb.group({
      clinicName:     [{ value: this.clinicname, disabled: true }],
      staffname:      [''],
      firstName:      ['', [Validators.required, Validators.minLength(2)]],
      lastName:       ['', [Validators.required, Validators.minLength(2)]],
      dateOfBirth:    [''],
      gender:         [''],
      email:          ['', [Validators.required, Validators.email]],
      phone:          ['', Validators.required],
      address:        [''],
      city:           [''],
      state:          [''],
      postalCode:     [''],
      country:        [''],
      emergencyContactName: [''],
      emergencyContactPhone: [''],
      emergencyRelationship: [''],
      specialization: [''],
      registrationNumber: ['', this.isUser === 'Doctor' ? [Validators.required, Validators.pattern(/\S/)] : []],
      secondarySpecialization: [''],
      licenseExpiryDate: [''],
      qualifications: [''],
      yearsExperience: [''],
      education: [''],
      certifications: [''],
      profession: [''],
      department: [''],
      position: [''],
      consultationFee: [''],
      professionalBio: [''],
      employmentType: ['FT'],
      joiningDate: [''],
      employeeId: [''],
      employmentStatus: ['AC'],
      username: [''],
      password: ['', Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/)],
      accessMatrix: [null],
      profileRole: [this.isUser === 'Doctor' ? 'Doctor' : 'Staff', Validators.required],
      accountStatus: ['AC'],
      sendInvite: [true]
    });

    if (this.isUser === 'Doctor') {
      this.staffForm.get('specialization')?.setValidators([Validators.required]);
      this.staffForm.get('specialization')?.updateValueAndValidity();
    }

    validateFields(this.staffForm);

    if (this.isEdit && this.userId) {
      if (this.isUser === 'Doctor') {
        this.loadDoctorDetails(this.userId);
      } else {
        this.loadStaffDetails(this.userId);
      }
    }

    if (this.isview) {
      this.staffForm.disable();
    }
  }

  get f() {
    return this.staffForm.controls;
  }

  onSubmit(): void {
    if (this.loading || this.isview) return;
    if (this.staffForm.invalid) {
      this.staffForm.markAllAsTouched();
      const personalInvalid = ['firstName', 'lastName', 'email', 'phone', 'emergencyContactPhone', 'dateOfBirth'].some(name => this.staffForm.get(name)?.invalid);
      this.activeFormTab = personalInvalid ? 'personal'
        : ['specialization', 'registrationNumber', 'yearsExperience', 'consultationFee'].some(name => this.staffForm.get(name)?.invalid) ? 'professional'
        : 'access';
      return;
    }
    this.isEdit ? this.updateUser() : this.createUser();
  }

  get canManageAccess(): boolean {
    try {
      const user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
      return ['ADMIN', 'ADMIN_DOCTOR'].includes(String(user?.role).toUpperCase());
    } catch {
      return false;
    }
  }

  createUser(): void {
    this.loading = true;
    const formData = this.staffForm.getRawValue();
    const fullName = [formData.firstName, formData.lastName].filter(Boolean).join(' ').trim();
    const data: any = {
      ...formData,
      staffname: fullName || formData.staffname,
      email:     formData.email,
      phone:     formData.phone,
    };

    if (!this.staffForm.get('accessMatrix')?.dirty) delete data.accessMatrix;
    const suppliedPassword = String(formData.password || '').trim();
    if (!suppliedPassword) delete data.password;
    else data.password = suppliedPassword;

    // Server auto-generates password if omitted
    const api$ = this.isUser === 'Doctor'
      ? this.authService.createDoctor(data)
      : this.authService.createStaff(data);

    api$.subscribe({
      next: (res: any) => {
        const doctorId = res?.data?.doctor?._id || res?.data?._id || res?.doctor?._id || res?._id;
        const creds = this.extractCreatedCredentials(res, data.email, data.username, suppliedPassword);
        if (this.selectedDocuments.length && doctorId) {
          this.userId = doctorId;
          this.isEdit = true;
          this.isUser === 'Doctor'
            ? this.uploadDoctorDocuments(doctorId, () => this.showCreated(creds))
            : this.uploadStaffDocuments(doctorId, () => this.showCreated(creds));
          return;
        }
        if (this.selectedDocuments.length && !doctorId) {
          this.loading = false;
          this.error = 'Profile saved, but the server did not return an ID for document upload.';
          return;
        }
        this.showCreated(creds);
      },
      error: err => this.handleError(err)
    });
  }

  updateUser(): void {
    if (!this.userId) return;
    this.loading = true;
    const data = this.staffForm.getRawValue();
    data.staffname = [data.firstName, data.lastName].filter(Boolean).join(' ').trim() || data.staffname;
    if (!data.password) delete data.password;
    if (!this.staffForm.get('accessMatrix')?.dirty) delete data.accessMatrix;

    const api$ = this.isUser === 'Doctor'
      ? this.authService.updateDoctor(this.userId, data)
      : this.authService.updateStaff(this.userId, data);

    api$.subscribe({
      next: () => {
        if (this.selectedDocuments.length) {
          this.isUser === 'Doctor'
            ? this.uploadDoctorDocuments(this.userId!, () => this.showUpdated())
            : this.uploadStaffDocuments(this.userId!, () => this.showUpdated());
          return;
        }
        this.messageService.add({
          key: 'tst', severity: 'success',
          summary: 'Updated',
          detail: 'Updated successfully'
        });
        this.afterSave();
      },
      error: err => this.handleError(err)
    });
  }

  deleteUser(): void {
    if (!this.userId) return;
    if (!confirm('Are you sure you want to delete this user?')) return;
    this.loading = true;

    const api$ = this.isUser === 'Doctor'
      ? this.authService.deleteDoctor(this.userId)
      : this.authService.deleteStaff(this.userId);

    api$.subscribe({
      next: () => {
        this.messageService.add({
          key: 'tst', severity: 'success',
          summary: 'Deleted',
          detail: 'Deleted successfully'
        });
        this.navigateBack();
      },
      error: err => this.handleError(err)
    });
  }

  loadStaffDetails(id: string): void {
    this.loading = true;
    this.authService.getStaffDetails(id).subscribe({
      next: res => {
        const s = this.unwrapRecord(res);
        this.staffForm.patchValue({
          accessMatrix: s.accessMatrix ?? null,
          profileRole: s.profileRole || 'Staff',
          staffname: s.staffname ?? s.name ?? s.fullName ?? '',
          firstName: s.firstName ?? String(s.staffname ?? s.name ?? s.fullName ?? '').trim().split(/\s+/)[0] ?? '',
          lastName: s.lastName ?? String(s.staffname ?? s.name ?? s.fullName ?? '').trim().split(/\s+/).slice(1).join(' ') ?? '',
          dateOfBirth: s.dateOfBirth || s.dob ? new Date(s.dateOfBirth || s.dob) : null,
          gender: this.optionCode(s.gender, this.genderOptions),
          email:     s.email ?? '',
          phone:     s.phone ?? s.mobile ?? '',
          address: s.address ?? '', city: s.city ?? '', state: s.state ?? '', postalCode: s.postalCode ?? s.pincode ?? '', country: this.optionCode(s.country, this.countryOptions),
          emergencyContactName: s.emergencyContactName ?? '', emergencyContactPhone: s.emergencyContactPhone ?? '', emergencyRelationship: s.emergencyRelationship ?? '',
          profession: s.profession ?? '', qualifications: s.qualifications ?? '', yearsExperience: s.yearsExperience ?? '',
          education: s.education ?? '', certifications: s.certifications ?? '', department: s.department ?? '',
          position: s.position ?? '', professionalBio: s.professionalBio ?? '',
          employmentType: this.optionCode(s.employmentType, this.employmentTypeOptions) || 'FT',
          joiningDate: s.joiningDate ? new Date(s.joiningDate) : null,
          employeeId: s.employeeId ?? '',
          employmentStatus: this.optionCode(s.employmentStatus, this.employmentStatusOptions) || 'AC',
          username: s.username ?? '',
          accountStatus: this.optionCode(s.accountStatus, this.accountStatusOptions) || 'AC'
        });
        this.loadStaffDocuments(id);
            this.loading = false;
      },
      error: err => this.handleError(err)
    });
  }

  loadDoctorDetails(id: string): void {
    this.loading = true;
    this.authService.getDoctorDetails(id).subscribe({
      next: res => {
        const d = this.unwrapRecord(res);
        this.staffForm.patchValue({
          accessMatrix: d.accessMatrix ?? null,
          profileRole: d.profileRole || 'Doctor',
          staffname:      d.staffname ?? d.name ?? d.fullName ?? '',
          firstName: d.firstName ?? String(d.staffname ?? d.name ?? d.fullName ?? '').trim().split(/\s+/)[0] ?? '',
          lastName: d.lastName ?? String(d.staffname ?? d.name ?? d.fullName ?? '').trim().split(/\s+/).slice(1).join(' ') ?? '',
          dateOfBirth: d.dateOfBirth || d.dob ? new Date(d.dateOfBirth || d.dob) : null,
          gender: this.optionCode(d.gender, this.genderOptions),
          email:          d.email ?? '',
          phone:          d.phone ?? d.mobile ?? '',
          specialization: d.specialization ?? d.speciality ?? '',
          registrationNumber: d.registrationNumber ?? d.registrationNo ?? d.medicalRegistrationNumber ?? '',
          secondarySpecialization: d.secondarySpecialization ?? '',
          licenseExpiryDate: d.licenseExpiryDate ? new Date(d.licenseExpiryDate) : null,
          qualifications: d.qualifications ?? '', yearsExperience: d.yearsExperience ?? '', education: d.education ?? '', certifications: d.certifications ?? '',
          profession: d.profession ?? '', department: d.department ?? '', position: d.position ?? '', consultationFee: d.consultationFee ?? '', professionalBio: d.professionalBio ?? '',
          address: d.address ?? '', city: d.city ?? '', state: d.state ?? '', postalCode: d.postalCode ?? d.pincode ?? '', country: this.optionCode(d.country, this.countryOptions),
          emergencyContactName: d.emergencyContactName ?? '', emergencyContactPhone: d.emergencyContactPhone ?? '', emergencyRelationship: d.emergencyRelationship ?? '',
          username: d.username ?? '',
          accountStatus: this.optionCode(d.accountStatus, this.accountStatusOptions) || 'AC'
        });
        this.loadDoctorDocuments(id);
            this.loading = false;
      },
      error: err => this.handleError(err)
    });
  }

  onDocumentsSelected(event: Event, defaultType?: string): void {
    const input = event.target as HTMLInputElement;
    this.addDocuments(Array.from(input.files || []), defaultType);
    input.value = '';
  }

  onDocumentsDropped(event: DragEvent): void {
    event.preventDefault();
    this.documentsDragOver = false;
    this.addDocuments(Array.from(event.dataTransfer?.files || []));
  }

  private addDocuments(files: File[], defaultType?: string): void {
    const allowed = /\.(jpe?g|png|pdf|svg|docx?)$/i;
    const maxBytes = 24 * 1024 * 1024;
    const rejected = files.filter(file => !allowed.test(file.name) || file.size > maxBytes);
    this.documentsError = rejected.length ? 'Use JPG, PNG, PDF, SVG, DOC or DOCX files up to 24 MB.' : '';
    const resolvedType = this.staffDocumentType || defaultType || '';
    if (this.isUser !== 'Doctor' && files.length && !resolvedType) {
      this.documentsError = 'Select a document type before choosing files.';
      return;
    }
    this.selectedDocuments = [...this.selectedDocuments, ...files
      .filter(file => allowed.test(file.name) && file.size <= maxBytes)
      .map(file => ({ file, fileName: file.name, documentType: this.isUser === 'Doctor' ? undefined : resolvedType }))];
  }

  updateDocumentFileName(index: number, fileName: string): void {
    const document = this.selectedDocuments[index];
    if (document) document.fileName = fileName;
  }

  removeSelectedDocument(index: number): void {
    this.selectedDocuments = this.selectedDocuments.filter((_, i) => i !== index);
  }

  private uploadDoctorDocuments(doctorId: string, done: () => void): void {
    this.documentsUploading = true;
    this.documentUploadProgress = 0;
    this.authService.uploadDoctorAttachments(doctorId, this.selectedDocuments).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.documentUploadProgress = Math.round(event.loaded / event.total * 100);
        }
        if (event.type === HttpEventType.Response) {
          this.documentsUploading = false;
          this.selectedDocuments = [];
          this.loadDoctorDocuments(doctorId);
          done();
        }
      },
      error: err => {
        this.documentsUploading = false;
        this.handleError(err);
      }
    });
  }

  private uploadStaffDocuments(staffId: string, done: () => void): void {
    this.documentsUploading = true;
    this.documentUploadProgress = 0;
    this.authService.uploadStaffAttachments(staffId, this.selectedDocuments).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.documentUploadProgress = Math.round(event.loaded / event.total * 100);
        }
        if (event.type === HttpEventType.Response) {
          this.documentsUploading = false;
          this.selectedDocuments = [];
          this.loadStaffDocuments(staffId);
          done();
        }
      },
      error: err => { this.documentsUploading = false; this.handleError(err); }
    });
  }

  loadStaffDocuments(staffId = this.userId): void {
    if (!staffId) return;
    this.documentsLoading = true;
    this.documentsListError = '';
    this.authService.getStaffAttachments(staffId).subscribe({
      next: response => {
        const list = response?.data?.attachments ?? response?.data?.documents ?? response?.data?.files ??
          response?.attachments ?? response?.documents ?? response?.files ?? response?.data ?? [];
        this.uploadedDocuments = Array.isArray(list) ? list : [];
        this.documentsLoading = false;
      },
      error: () => { this.uploadedDocuments = []; this.documentsLoading = false; this.documentsListError = 'Could not load staff documents.'; }
    });
  }

  downloadStaffDocument(file: any): void {
    const id = file?._id || file?.id || file?.attachmentId;
    if (!this.userId || !id) return;
    this.authService.downloadStaffAttachment(this.userId, id).subscribe({
      next: blob => this.saveDownloadedDocument(blob, this.documentName(file)),
      error: () => this.documentsListError = 'Could not download this document.'
    });
  }

  loadDoctorDocuments(doctorId = this.userId): void {
    if (!doctorId) return;
    this.documentsLoading = true;
    this.documentsListError = '';
    this.authService.getDoctorAttachments(doctorId).subscribe({
      next: response => {
        const list = response?.data?.attachments ?? response?.data?.documents ?? response?.data?.files ??
          response?.attachments ?? response?.documents ?? response?.files ?? response?.data ?? [];
        this.uploadedDocuments = Array.isArray(list) ? list : [];
        this.documentsLoading = false;
      },
      error: () => {
        this.uploadedDocuments = [];
        this.documentsLoading = false;
        this.documentsListError = 'Could not load uploaded documents.';
      }
    });
  }

  downloadDoctorDocument(file: any): void {
    const id = file?._id || file?.id || file?.attachmentId;
    if (!this.userId || !id) return;
    this.authService.downloadDoctorAttachment(this.userId, id).subscribe({
      next: blob => this.saveDownloadedDocument(blob, this.documentName(file)),
      error: () => this.documentsListError = 'Could not download this document.'
    });
  }

  previewDoctorDocument(file: any): void {
    const id = file?._id || file?.id || file?.attachmentId;
    if (!this.userId || !id) return;
    this.previewingDocument = file; this.previewVisible = true; this.previewLoading = true; this.previewError = '';
    this.authService.downloadDoctorAttachment(this.userId, id).subscribe({
      next: blob => {
        this.previewBlob = blob; this.previewKind = this.documentPreviewKind(file, blob.type); this.revokePreviewUrl();
        // Never let an attachment filename alone authorize an iframe document.
        if (this.previewKind === 'pdf' && blob.type.split(';')[0] !== 'application/pdf') {
          this.previewKind = 'other';
        }
        this.previewObjectUrl = URL.createObjectURL(blob); this.previewImageUrl = this.previewObjectUrl;
        if (this.previewKind === 'pdf') {
          this.previewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.previewObjectUrl);
        }
        this.previewLoading = false;
      },
      error: () => { this.previewLoading = false; this.previewError = 'Could not open this document. Try downloading it instead.'; }
    });
  }

  closeDocumentPreview(): void {
    this.previewVisible = false; this.previewingDocument = null; this.previewBlob = null;
    this.previewUrl = null; this.previewImageUrl = null; this.previewError = ''; this.revokePreviewUrl();
  }

  downloadPreviewDocument(): void {
    if (this.previewBlob && this.previewingDocument) this.saveDownloadedDocument(this.previewBlob, this.documentName(this.previewingDocument));
  }

  documentPreviewKind(file: any, mimeType = ''): 'image' | 'pdf' | 'other' {
    const mime = String(file?.mimeType || file?.mimetype || mimeType).toLowerCase();
    const name = this.documentName(file).toLowerCase();
    if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(name)) return 'image';
    if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
    return 'other';
  }

  private revokePreviewUrl(): void {
    if (this.previewObjectUrl) URL.revokeObjectURL(this.previewObjectUrl);
    this.previewObjectUrl = null;
  }

  documentName(file: any): string {
    return file?.originalName || file?.originalname || file?.originalFilename ||
      file?.fileName || file?.filename || file?.name || 'Document';
  }

  private saveDownloadedDocument(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  documentIcon(file: any): string {
    const extension = this.documentName(file).split('.').pop()?.toLowerCase();
    return extension === 'pdf' ? 'pi pi-file-pdf' : ['doc', 'docx'].includes(extension || '') ? 'pi pi-file-word' : 'pi pi-image';
  }

  formatFileSize(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private extractCreatedCredentials(res: any, email: string, username: string, suppliedPassword: string): {
    email: string; username: string; temporaryPassword: string; emailSent: boolean; message: string;
  } {
    const tempPass = String(
      res?.temporaryPassword || res?.tempPassword || res?.generatedPassword || res?.password ||
      res?.data?.temporaryPassword || res?.data?.tempPassword || res?.data?.generatedPassword || res?.data?.password ||
      res?.credentials?.password || res?.data?.credentials?.password || suppliedPassword || ''
    );
    const emailFlag = res?.emailSent ?? res?.data?.emailSent;
    const emailSent = emailFlag !== false;
    const message = String(res?.message || res?.mailError || res?.data?.mailError || '');
    return { email: email || '', username: username || email || '', temporaryPassword: tempPass, emailSent, message };
  }

  private showCreated(creds?: { email: string; username: string; temporaryPassword: string; emailSent: boolean; message: string }): void {
    this.loading = false;
    if (creds && (creds.temporaryPassword || !creds.emailSent)) {
      this.createdCredentials = creds;
      this.credentialsDialogVisible = true;
      this.messageService.add({
        key: 'tst',
        severity: creds.emailSent ? 'success' : 'warn',
        summary: creds.emailSent ? 'Account Created' : 'Account Created (Email Not Sent)',
        detail: creds.temporaryPassword
          ? 'Login credentials are ready to copy below.'
          : (creds.message || 'Account created, but password email delivery failed. Use Forgot Password or set an initial password.')
      });
      return;
    }
    this.messageService.add({ key: 'tst', severity: 'success', summary: 'Success', detail: 'Created successfully. Login credentials sent via email and SMS.' });
    this.afterSave();
  }

  copyCredentials(): void {
    if (!this.createdCredentials || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const text = `Login Email: ${this.createdCredentials.email}\nPassword: ${this.createdCredentials.temporaryPassword}`;
    navigator.clipboard.writeText(text).then(() => {
      this.messageService.add({ key: 'tst', severity: 'success', summary: 'Copied', detail: 'Credentials copied to clipboard.' });
    }).catch(() => {});
  }

  closeCredentialsDialog(): void {
    this.credentialsDialogVisible = false;
    this.navigateBack();
  }

  sendPasswordResetLink(): void {
    const email = String(this.staffForm.get('email')?.value || '').trim();
    if (!email || this.sendingResetEmail) return;
    this.sendingResetEmail = true;
    this.authService.forgotPassword(email).subscribe({
      next: (res: any) => {
        this.sendingResetEmail = false;
        this.messageService.add({ key: 'tst', severity: 'success', summary: 'Reset Email Sent', detail: res?.message || `Password reset instructions sent to ${email}.` });
      },
      error: (err: any) => {
        this.sendingResetEmail = false;
        this.messageService.add({ key: 'tst', severity: 'error', summary: 'Could not send email', detail: err?.error?.message || 'Unable to send password reset email.' });
      }
    });
  }

  private showUpdated(): void {
    this.messageService.add({ key: 'tst', severity: 'success', summary: 'Updated', detail: 'Updated successfully' });
    this.afterSave();
  }

  private unwrapRecord(response: any): any {
    let record = response;
    // APIs may wrap a record as data, doctor, staff, or user. Unwrap those
    // containers while preserving the actual document fields.
    for (let depth = 0; depth < 4; depth++) {
      if (!record || typeof record !== 'object' || Array.isArray(record)) break;
      const nested = record.data ?? record.doctor ?? record.staff ?? record.user;
      if (!nested || nested === record) break;
      record = nested;
    }
    return Array.isArray(record) ? (record[0] || {}) : (record || {});
  }

  afterSave(): void {
    this.loading = false;
    if (this.afterSaveTimer) clearTimeout(this.afterSaveTimer);
    this.afterSaveTimer = setTimeout(() => this.navigateBack(), 1000);
  }

  navigateBack(): void {
    this.router.navigate([
      this.isUser === 'Doctor' ? '/pages/doctor-list' : '/pages/staff-list'
    ]);
  }

  handleError(err: any): void {
    this.loading = false;
    this.error = err?.error?.message || err?.message || 'Operation failed';
    this.messageService.add({
      key: 'tst', severity: 'error',
      summary: 'Error',
      detail: this.error ?? 'Something went wrong'
    });
  }

  onCancel(): void {
    this.navigateBack();
  }
}
