import { startSession } from '../core/session';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { SuperAdminApiService } from './superadmin-api.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false, selector: 'app-superadmin-login', templateUrl: './superadmin-login.component.html', styleUrls: ['./superadmin.scss'] })
export class SuperAdminLoginComponent {
  form: any;
  loading = false;
  error = '';
  registered = false;

  constructor(fb: FormBuilder, private api: SuperAdminApiService, private router: Router, route: ActivatedRoute) {
    this.registered = route.snapshot.queryParamMap.get('registered') === '1';
    this.form = fb.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  }

  submit(): void {
    if (this.loading) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.loading = true;
    this.error = '';
    const payload = { ...this.form.value, email: String(this.form.value?.email || '').trim() };
    this.api.login(payload).subscribe({
      next: (response) => {
        if (response?.user?.role !== 'SUPER_ADMIN' || !startSession(response)) {
          this.error = 'Unable to start an administrator session.';
          return;
        }
        this.router.navigate(['/superadmin/clinics']);
      },
      error: (err) => { this.error = err?.error?.message || 'Login failed.'; this.loading = false; },
      complete: () => this.loading = false
    });
  }
}
