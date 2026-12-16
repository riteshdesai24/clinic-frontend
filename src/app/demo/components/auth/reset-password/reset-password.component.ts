import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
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
    private fb: FormBuilder,
    private authService: AuthService
  ) {}

  ngOnInit() {
    // ✅ Get token from URL
    this.token = this.route.snapshot.paramMap.get('token') || this.route.snapshot.queryParamMap.get('token') || '';

    if (!this.token) this.error = 'This link is incomplete. Request a new password reset email.';
    this.form = this.fb.group({
      password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/)]],
      confirmPassword: ['', Validators.required]
    });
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
