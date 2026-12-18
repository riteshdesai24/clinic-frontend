import { loginIdentifier } from 'src/app/shared/validation';
import { startSession } from 'src/app/core/session';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { LayoutService } from 'src/app/layout/service/app.layout.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/demo/service/auth.service';
import { MembershipAccessService } from 'src/app/core/membership-access.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-login',
    styleUrls: ['./login.component.scss'],
    templateUrl: './login.component.html'
})
export class LoginComponent implements OnInit {

    loginForm!: FormGroup;
    forgotForm!: FormGroup;

    showForgot = false;
    loading = false;
    error: string | null = null;
    resetMessage: string | null = null;

    constructor(
        public layoutService: LayoutService,
        private fb: FormBuilder,
        private router: Router,
        private authService: AuthService,
        private membershipAccess: MembershipAccessService
    ) {}

    ngOnInit() {
        this.initForms();
        this.showForgot = this.router.parseUrl(this.router.url).queryParams['forgot'] === '1';
    }

    // ✅ Initialize Forms
    private initForms() {
        this.loginForm = this.fb.group({
            email: ['', [Validators.required, loginIdentifier]],
            password: ['', [Validators.required, Validators.minLength(6)]]
        });

        this.forgotForm = this.fb.group({
            email: ['', [Validators.required, Validators.email]]
        });
    }

    // ✅ Toggle Forgot/Login
    toggleForgot() {
        this.showForgot = !this.showForgot;

        this.error = null;
        this.resetMessage = null;

        if (this.showForgot) {
            const email = String(this.loginForm.value.email || '').trim();
            this.forgotForm.reset({ email: email.includes('@') ? email : '' });
            this.loginForm.controls['password'].reset();
        } else if (this.forgotForm.valid) {
            this.loginForm.controls['email'].setValue(this.forgotForm.value.email);
        }
    }

    // ✅ LOGIN
    onSubmit() {
        if (this.loading) return;
        if (this.loginForm.invalid) {
            this.loginForm.markAllAsTouched();
            return;
        }

        this.loading = true;
        this.error = null;

        const { email, password } = this.loginForm.value;

        this.authService.login(email, password).subscribe({
            next: (res) => {
                if (!startSession(res)) {
                    this.error = 'Unable to start a session. Please sign in again.';
                    return;
                }
                const returnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
                const isSafeReturnUrl = typeof returnUrl === 'string'
                    && returnUrl.startsWith('/')
                    && !returnUrl.startsWith('//')
                    && !returnUrl.startsWith('/\\')
                    && !/^\/internal(\/|$)/i.test(returnUrl);
                const destination = isSafeReturnUrl
                    ? returnUrl
                    : this.membershipAccess.hasActivePlan() ? '/' : '/pages/membership';
                this.router.navigateByUrl(destination);
            },

            error: (err) => {
                this.error = err?.error?.message || 'Invalid email, phone, or password';
                this.loading = false;
            },

            complete: () => {
                this.loading = false;
            }
        });
    }

    // ✅ FORGOT PASSWORD
    onForgotSubmit() {
        if (this.loading) return;
        if (this.forgotForm.invalid) {
            this.forgotForm.markAllAsTouched();
            return;
        }

        this.loading = true;
        this.error = null;
        this.resetMessage = null;

        const email = this.forgotForm.value.email.trim().toLowerCase();

        this.authService.forgotPassword(email).subscribe({
            next: () => {
                this.resetMessage = 'If this email belongs to an active account, check your inbox and spam folder. The link expires in 15 minutes.';
            },

            error: (err) => {
                this.error = err?.status === 429 ? 'Too many requests. Wait before requesting another link.'
                    : 'Could not request a reset link. Check your connection and try again.';
                this.loading = false;
            },

            complete: () => {
                this.loading = false;
            }
        });
    }

    // ✅ Helpers (for UI validation)
    isInvalid(controlName: string, form: FormGroup) {
        const control = form.get(controlName);
        return control?.invalid && (control?.touched || control?.dirty);
    }
}
