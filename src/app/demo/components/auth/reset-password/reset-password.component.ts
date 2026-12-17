import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from 'src/app/demo/service/auth.service';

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
    this.token = this.resolveToken();
    if (!this.token) this.error = 'This link is incomplete. Request a new password reset email.';

    this.route.paramMap?.subscribe?.(() => this.syncTokenFromRoute());
    this.route.queryParamMap?.subscribe?.(() => this.syncTokenFromRoute());

    this.form = this.fb.group({
      password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/)]],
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
    if (resolved) {
      this.token = resolved;
      if (this.error === 'This link is incomplete. Request a new password reset email.') {
        this.error = '';
      }
    }
  }

  goToLogin(): void {
    this.router.navigate(['/auth/login']);
  }

  // ✅ Submit
  onSubmit(): void {
  if (this.message || this.loading || !this.token) return;
  if (this.form.invalid) {
    this.form.markAllAsTouched();
    return;
  }

  const { password, confirmPassword } = this.form.value;

  // ✅ Validate match
  if (password !== confirmPassword) {
    this.error = 'Passwords do not match';
    return;
  }

  this.loading = true;
  this.error = '';
  this.message = '';

  this.authService.resetPassword(this.token, password).subscribe({
    next: (res: any) => {
      this.message = res.message || 'Password reset successful';
      this.loading = false;
    },
    error: (err) => {
      this.error = err?.error?.message || 'Something went wrong';
      this.loading = false;
    }
  });
}
}
