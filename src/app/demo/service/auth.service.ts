import { encodeProfileRequest } from './profile-request-codes';
import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface TreatmentCategory {
  _id: string;
  name: string;
  codeType: 'HS' | 'SA';
  code: string;
  color: string;
  setAppointmentDuration: boolean;
  durationMinutes: number | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {

  constructor(private http: HttpClient) {}

  // ================= AUTH =================

  login(identifier: string, password: string): Observable<any> {
    const loginId = identifier.trim();
    const credential = loginId.includes('@') ? { email: loginId } : { phone: loginId };
    return this.http.post(
      `${environment.apiUrl}/api/auth/login`,
      { ...credential, password }
    );
  }

  registerAdmin(data: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    clinicName: string;
    password: string;
    confirmPassword: string;
  }): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/admin/register`, data);
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post(
      `${environment.apiUrl}/api/auth/forgot-password`,
      { email }
    );
  }

  resetPassword(token: string, newPassword: string): Observable<any> {
    return this.http.put(
      `${environment.apiUrl}/api/auth/reset-password/${encodeURIComponent(token)}`,
      { newPassword }
    );
  }

  changePassword(oldPassword: string, newPassword: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/auth/change-password`, { oldPassword, newPassword });
  }

  getCurrentProfile(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/profile`);
  }

  getCurrentAdminProfile(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/admin/profile`);
  }

  getAdminProfile(adminId: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/admin/${encodeURIComponent(adminId)}`);
  }

  updateAdminProfile(adminId: string, data: Record<string, unknown> | FormData): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/admin/${encodeURIComponent(adminId)}`, encodeProfileRequest(data));
  }

  updateCurrentProfile(data: Record<string, string>): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/profile`, data);
  }

  // ================= USERS =================

  getUsers(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/users`, { params });
  }

  getUser(id: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/users/${encodeURIComponent(id)}`);
  }

  getCurrentUser(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/users/me`);
  }

  createUser(data: Record<string, unknown>): Observable<any> {
    // clinicLogo can be included in the payload when creating a clinic account.
    return this.http.post(`${environment.apiUrl}/api/users`, data);
  }

  updateUser(id: string, data: Record<string, unknown>): Observable<any> {
    // Keep this JSON based so logo data URLs and other profile fields are saved together.
    return this.http.put(`${environment.apiUrl}/api/users/${encodeURIComponent(id)}`, data);
  }

  deleteUser(id: string): Observable<any> {
    return this.http.delete(`${environment.apiUrl}/api/users/${encodeURIComponent(id)}`);
  }

  // ================= STAFF =================

  createStaff(data: any): Observable<any> {
    return this.http.post(
      `${environment.apiUrl}/api/staff`,
      encodeProfileRequest(data)
    );
  }

  getStaffList(cursor?: string, limit?: number): Observable<any> {
    let params = new HttpParams().set('role', 'STAFF');
    if (cursor) params = params.set('cursor', cursor);
    if (limit) params = params.set('limit', String(limit));
    return this.http.get(
      `${environment.apiUrl}/api/staff`, { params }
    );
  }

  getStaffAutocomplete(query = ''): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/staff/autocomplete`, { params: { search: query } });
  }

  getStaffDetails(id: string): Observable<any> {
    return this.http.get(
      `${environment.apiUrl}/api/staff/${id}`
    );
  }

  updateStaff(id: string, data: any): Observable<any> {
    return this.http.put(
      `${environment.apiUrl}/api/staff/${id}`,
      encodeProfileRequest(data)
    );
  }

  deleteStaff(id: string): Observable<any> {
    return this.http.delete(
      `${environment.apiUrl}/api/staff/${id}`
    );
  }

  // ================= DOCTOR =================

  createDoctor(data: any): Observable<any> {
    return this.http.post(
      `${environment.apiUrl}/api/doctors`,
      encodeProfileRequest(data)
    );
  }

  downloadPatientImportTemplate() {
    return this.http.get(`${environment.apiUrl}/api/patients/import/template`, { responseType: 'blob' });
  }

  previewPatientWorkbook(file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<{ ready: number; errors: { row: number; message: string }[] }>(
      `${environment.apiUrl}/api/patients/import/preview`, data
    );
  }

  exportListingExcel(resource: 'patients' | 'doctors') {
    return this.http.get(`${environment.apiUrl}/api/${resource}/export`, { responseType: 'blob' });
  }

  importListingExcel(resource: 'patients' | 'doctors', file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<{ created: number; skipped: number; errors: { row: number; message: string }[] }>(
      `${environment.apiUrl}/api/${resource}/import`, data
    );
  }

  getTeamPage(resource: 'staff' | 'doctors', page: number, limit: number, search: string) {
    const params = { page, limit, search, ...(resource === 'staff' && { role: 'STAFF' }) };
    return this.http.get<{ data: any[]; count: number; totalPages: number }>(
      `${environment.apiUrl}/api/${resource}`, { params }
    );
  }

  getDoctorList(cursor?: string, limit?: number): Observable<any> {
    let params = new HttpParams().set('limit', String(limit || 10));
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get(
      `${environment.apiUrl}/api/doctors`,
      { params }
    );
  }

  getDoctorAutocomplete(query = ''): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/doctors/autocomplete`, { params: { search: query } });
  }

  downloadTreatmentImportTemplate(categories: boolean, exportData = false) {
    const resource = categories ? 'treatmentmaster/categories' : 'treatmentmaster';
    const path = exportData ? 'export' : 'import/template';
    return this.http.get(`${environment.apiUrl}/api/${resource}/${path}`, { responseType: 'blob' });
  }

  importTreatmentWorkbook(categories: boolean, file: File) {
    const resource = categories ? 'treatmentmaster/categories' : 'treatmentmaster';
    const data = new FormData();
    data.append('file', file);
    return this.http.post<{ created: number; skipped: number; errors: { row: number; message: string }[] }>(
      `${environment.apiUrl}/api/${resource}/import`, data
    );
  }

  getTreatmentCategories(params: Record<string, number> = {}) {
    return this.http.get<{ data: TreatmentCategory[]; count?: number; totalPages?: number }>(
      `${environment.apiUrl}/api/treatmentmaster/categories`, { params }
    );
  }

  saveTreatmentCategory(fields: Omit<TreatmentCategory, '_id'>, id?: string): Observable<{ data: TreatmentCategory }> {
    const url = `${environment.apiUrl}/api/treatmentmaster/categories`;
    return id
      ? this.http.put<{ data: TreatmentCategory }>(`${url}/${encodeURIComponent(id)}`, fields)
      : this.http.post<{ data: TreatmentCategory }>(url, fields);
  }

  getTreatmentList(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/treatmentmaster`, { params });
  }

  createTreatment(data: any): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/treatmentmaster`, data);
  }

  getTreatmentDetails(id: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/treatmentmaster/${id}`);
  }

  updateTreatment(id: string, data: any): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/treatmentmaster/${id}`, data);
  }

  deleteTreatment(id: string): Observable<any> {
    return this.http.delete(`${environment.apiUrl}/api/treatmentmaster/${id}`);
  }

  getDoctorDetails(id: string): Observable<any> {
    return this.http.get(
      `${environment.apiUrl}/api/doctors/${id}`
    );
  }

  updateDoctor(id: string, data: any): Observable<any> {
    return this.http.put(
      `${environment.apiUrl}/api/doctors/${id}`,
      encodeProfileRequest(data)
    );
  }

  deleteDoctor(id: string): Observable<any> {
    return this.http.delete(
      `${environment.apiUrl}/api/doctors/${id}`
    );
  }

  // ================= PATIENT =================

  createPatient(data: any): Observable<any> {
    return this.http.post(
      `${environment.apiUrl}/api/patients`,
      data
    );
  }

  getPatientList(page?: number, limit = 10, filters: Record<string, string | number | string[]> = {}): Observable<any> {
    return this.http.get(
      `${environment.apiUrl}/api/patients`,
      page === undefined ? {} : { params: { ...filters, page, limit } }
    );
  }

  getPatientAutocomplete(query = ''): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/patients/autocomplete`, { params: { search: query } });
  }

  getPatientDetails(id: string): Observable<any> {
    return this.http.get(
      `${environment.apiUrl}/api/patients/${id}`
    );
  }

  updatePatient(id: string, data: any): Observable<any> {
    return this.http.put(
      `${environment.apiUrl}/api/patients/${id}`,
      data
    );
  }

  deletePatient(id: string): Observable<any> {
    return this.http.delete(
      `${environment.apiUrl}/api/patients/${id}`
    );
  }

  // ================= APPOINTMENT =================

  createAppointment(data: any): Observable<any> {
    return this.http.post(
      `${environment.apiUrl}/api/appointments`,
      data
    );
  }

  getAppointmentList(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/appointments`, { params });
  }

  getAppointmentCalendar(params: Record<string, string | number>): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/appointments/calendar`, { params });
  }

  getDashboardAppointmentCounts(period: 'today' | 'week' | 'month' | 'all', doctorId?: string): Observable<any> {
    const params: Record<string, string> = { period };
    if (doctorId) params['doctorId'] = doctorId;
    return this.http.get(`${environment.apiUrl}/api/dashboard/appointments`, { params });
  }

  getDashboardInvoiceSummary(period: 'week' | 'month', doctorId?: string): Observable<any> {
    const params: Record<string, string> = { period };
    if (doctorId) params['doctorId'] = doctorId;
    return this.http.get(`${environment.apiUrl}/api/invoices/dashboard/summary`, { params });
  }

  createInvoice(data: Record<string, unknown>): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/invoices`, data);
  }

  getInvoices(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/invoices`, { params });
  }

  getInvoicePdf(invoiceId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/invoices/${encodeURIComponent(invoiceId)}/pdf`, { responseType: 'blob' });
  }

  recordInvoicePayment(invoiceId: string, data: { amount: number; method: string; reference?: string }): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/invoices/${invoiceId}/payments`, data);
  }

  getAppointmentDetails(id: string): Observable<any> {
    return this.http.get(
      `${environment.apiUrl}/api/appointments/${id}`
    );
  }

  updateAppointment(id: string, data: any): Observable<any> {
    return this.http.put(
      `${environment.apiUrl}/api/appointments/${id}`,
      data
    );
  }

  deleteAppointment(id: string, reason: string): Observable<any> {
    return this.http.delete(
      `${environment.apiUrl}/api/appointments/${id}`,
      { body: { reason } }
    );
  }

  uploadAppointmentAttachments(appointmentId: string, files: { file: File; fileName: string }[]): Observable<any> {
    const body = new FormData();
    files.forEach(({ file, fileName }) => { body.append('files', file); body.append('fileName', fileName.trim() || file.name); });
    return this.http.post(`${environment.apiUrl}/api/appointments/${appointmentId}/attachments`, body);
  }
  getAppointmentAttachments(appointmentId: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/appointments/${appointmentId}/attachments`);
  }
  downloadAppointmentAttachment(appointmentId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/appointments/${appointmentId}/attachments/${attachmentId}`, { responseType: 'blob' });
  }
  deleteAppointmentAttachment(appointmentId: string, attachmentId: string): Observable<any> {
    return this.http.delete(`${environment.apiUrl}/api/appointments/${appointmentId}/attachments/${attachmentId}`);
  }

  // ================= ATTENDANCE =================

  clockIn(): Observable<any> { return this.http.post(`${environment.apiUrl}/api/attendance/clock-in`, {}); }
  clockOut(): Observable<any> { return this.http.post(`${environment.apiUrl}/api/attendance/clock-out`, {}); }
  getTodayAttendance(): Observable<any> { return this.http.get(`${environment.apiUrl}/api/attendance/me/today`); }
  getMyAttendance(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance/me`, { params });
  }
  getAttendanceList(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance`, { params });
  }
  getAttendanceSummary(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/attendance/summary`, { params });
  }
  markAttendance(data: Record<string, unknown>): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/attendance/mark`, data);
  }
  deleteAttendance(id: string): Observable<any> { return this.http.delete(`${environment.apiUrl}/api/attendance/${id}`); }

  // ================= TREATMENT RECORDS =================

  createTreatmentRecord(data: Record<string, unknown>): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/treatments`, data);
  }
  getTreatmentRecords(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/treatments`, { params });
  }
  getTreatmentRecord(id: string): Observable<any> { return this.http.get(`${environment.apiUrl}/api/treatments/${id}`); }
  updateTreatmentRecord(id: string, data: Record<string, unknown>): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/treatments/${id}`, data);
  }
  deleteTreatmentRecord(id: string): Observable<any> { return this.http.delete(`${environment.apiUrl}/api/treatments/${id}`); }
  uploadTreatmentAttachments(treatmentId: string, files: { file: File; fileName: string }[]): Observable<any> {
    const body = new FormData();
    files.forEach(({ file, fileName }) => { body.append('files', file); body.append('fileName', fileName.trim() || file.name); });
    return this.http.post(`${environment.apiUrl}/api/treatments/${treatmentId}/attachments`, body);
  }
  getTreatmentAttachments(treatmentId: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/treatments/${treatmentId}/attachments`);
  }
  downloadTreatmentAttachment(treatmentId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/treatments/${treatmentId}/attachments/${attachmentId}`, { responseType: 'blob' });
  }
  deleteTreatmentAttachment(treatmentId: string, attachmentId: string): Observable<any> {
    return this.http.delete(`${environment.apiUrl}/api/treatments/${treatmentId}/attachments/${attachmentId}`);
  }

  uploadPatientAttachments(patientId: string, files: { file: File; fileName: string }[]): Observable<HttpEvent<any>> {
    const body = new FormData();
    files.forEach(({ file, fileName }) => { body.append('files', file); body.append('fileName', fileName.trim() || file.name); });
    return this.http.post(`${environment.apiUrl}/api/patients/${patientId}/attachments`, body, { reportProgress: true, observe: 'events' });
  }
  getPatientAttachments(patientId: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/patients/${patientId}/attachments`);
  }
  downloadPatientAttachment(patientId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/patients/${patientId}/attachments/${attachmentId}`, { responseType: 'blob' });
  }

  uploadDoctorAttachments(doctorId: string, files: { file: File; fileName: string }[]): Observable<HttpEvent<any>> {
    const body = new FormData();
    files.forEach(({ file, fileName }) => {
      body.append('files', file);
      body.append('fileName', fileName.trim() || file.name);
    });
    return this.http.post(`${environment.apiUrl}/api/doctors/${doctorId}/attachments`, body, { reportProgress: true, observe: 'events' });
  }
  getDoctorAttachments(doctorId: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/doctors/${doctorId}/attachments`);
  }
  downloadDoctorAttachment(doctorId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/doctors/${doctorId}/attachments/${attachmentId}`, { responseType: 'blob' });
  }

  uploadStaffAttachments(staffId: string, files: { file: File; fileName: string; documentType?: string }[]): Observable<HttpEvent<any>> {
    const body = new FormData();
    files.forEach(({ file, fileName, documentType }) => {
      body.append('files', file);
      body.append('fileName', fileName.trim() || file.name);
      body.append('documentType', documentType || 'Other');
    });
    return this.http.post(`${environment.apiUrl}/api/staff/${staffId}/attachments`, body, { reportProgress: true, observe: 'events' });
  }
  getStaffAttachments(staffId: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/staff/${staffId}/attachments`);
  }
  downloadStaffAttachment(staffId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/api/staff/${staffId}/attachments/${attachmentId}`, { responseType: 'blob' });
  }

  // ================= PLANS AND PAYMENTS =================

  getPlans(): Observable<any> { return this.http.get(`${environment.apiUrl}/api/plans`); }
  getPlan(id: string): Observable<any> { return this.http.get(`${environment.apiUrl}/api/plans/${id}`); }
  createPlan(data: Record<string, unknown>): Observable<any> { return this.http.post(`${environment.apiUrl}/api/plans`, data); }
  updatePlan(id: string, data: Record<string, unknown>): Observable<any> {
    return this.http.put(`${environment.apiUrl}/api/plans/${id}`, data);
  }
  deletePlan(id: string): Observable<any> { return this.http.delete(`${environment.apiUrl}/api/plans/${id}`); }
  createPaymentOrder(amount: number, plan: string): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/payments/create-order`, { amount, plan });
  }
  verifyPayment(data: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    plan?: string;
    planActivatedAt?: string;
    planExpiresAt?: string;
  }): Observable<any> {
    return this.http.post(`${environment.apiUrl}/api/payments/verify`, data);
  }
  getPaymentHistory(): Observable<any> { return this.http.get(`${environment.apiUrl}/api/payments/history`); }

  // ================= INSURANCE =================

  createInsurance(data: any): Observable<any> {
    return this.http.post(
      `${environment.apiUrl}/api/insurances`,
      data
    );
  }

  getInsuranceList(params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/insurances`, { params });
  }

  importInsurances(file: File): Observable<any> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post(`${environment.apiUrl}/api/insurances/import`, body);
  }

  getInsuranceDetails(id: string): Observable<any> {
    return this.http.get(
      `${environment.apiUrl}/api/insurances/${id}`
    );
  }

  updateInsurance(id: string, data: any): Observable<any> {
    return this.http.put(
      `${environment.apiUrl}/api/insurances/${id}`,
      data
    );
  }

  deleteInsurance(id: string): Observable<any> {
    return this.http.delete(
      `${environment.apiUrl}/api/insurances/${id}`
    );
  }

  // ================= CONDITIONS =================

  getConditionList(type?: 'MEDICAL' | 'DENTAL', params: Record<string, string | number> = {}): Observable<any> {
    return this.http.get(`${environment.apiUrl}/api/conditions`, { params: { ...params, ...(type && { type }) } });
  }

}
