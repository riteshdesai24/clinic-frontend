import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { AuthService } from 'src/app/demo/service/auth.service';

const passwordSize: ValidatorFn = control =>
  new TextEncoder().encode(control.value ?? '').length > 72 ? { tooLong: true } : null;

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-reset-password',
  standalone: false,
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss'
})
export class ResetPasswordComponent implements OnInit {

  form!: FormGroup;
  token: string = '';
  loading = false;
  message = '';
  error = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private fb: FormBuilder,
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.syncTokenFromRoute();

    this.route.paramMap?.subscribe?.(() => this.syncTokenFromRoute());
    this.route.queryParamMap?.subscribe?.(() => this.syncTokenFromRoute());

    this.form = this.fb.group({
      password: ['', [Validators.required, passwordSize, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/)]],
      confirmPassword: ['', Validators.required]
    });
  }

  private resolveToken(): string {
    const paramToken = this.route.snapshot?.paramMap?.get('token') || this.route.snapshot?.paramMap?.get('id') || '';
    const queryToken = this.route.snapshot?.queryParamMap?.get('token') || this.route.snapshot?.queryParamMap?.get('resetToken') || '';
    let searchToken = '';
    if (typeof window !== 'undefined' && window.location.search) {
      const searchParams = new URLSearchParams(window.location.search);
      searchToken = searchParams.get('token') || searchParams.get('resetToken') || '';
    }
    return String(paramToken || queryToken || searchToken).trim();
  }

  private syncTokenFromRoute(): void {
    const resolved = this.resolveToken();
    if (resolved === this.token && this.token) return;
    this.token = resolved;
    this.message = '';
    this.error = resolved ? '' : 'This link is incomplete. Request a new password reset email.';
    this.form?.reset();
  }

  requestLink(): void {
    this.router.navigate(['/auth/login'], { queryParams: { forgot: 1 }, replaceUrl: true });
  }

  goToLogin(): void {
    this.router.navigate(['/auth/login']);
  }

  onSubmit(): void {
    if (this.message || this.loading || !this.token) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { password, confirmPassword } = this.form.value;
    if (password !== confirmPassword) {
      this.error = 'Passwords do not match';
      return;
    }

    this.loading = true;
    this.error = '';
    const token = this.token;
    this.authService.resetPassword(token, password).subscribe({
      next: res => {
        this.loading = false;
        if (token !== this.token) return;
        this.form.reset();
        this.message = res?.message || 'Password reset successful';
      },
      error: err => {
        this.loading = false;
        if (token !== this.token) return;
        if (err.status === 400 && /token|expired/i.test(err.error?.message || '')) {
          this.token = '';
          this.form.reset();
          this.error = 'This link is invalid or expired. Request a new one to continue.';
        } else {
          this.error = err.error?.message || 'Could not update your password. Please try again.';
        }
      }
    });
  }
}
