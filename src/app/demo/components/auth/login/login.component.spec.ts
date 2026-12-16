import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { clearSession } from 'src/app/core/session';
import { MembershipAccessService } from 'src/app/core/membership-access.service';
import { AuthService } from 'src/app/demo/service/auth.service';
import { LoginComponent } from './login.component';
import { LoginModule } from './login.module';

describe('LoginComponent', () => {
    let fixture: ComponentFixture<LoginComponent>;
    let component: LoginComponent;
    let router: Router;
    let authService: { login: ReturnType<typeof vi.fn>; forgotPassword: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        clearSession();
        authService = {
            login: vi.fn().mockReturnValue(of({
                token: 'clinic-jwt',
                user: { _id: 'u-1', profileRole: 'Owner' },
                clinic: { _id: 'c-1', plan: 'PRO', planExpiresAt: '2099-01-01' }
            })),
            forgotPassword: vi.fn().mockReturnValue(of({ message: 'Reset sent' }))
        };

        await TestBed.configureTestingModule({
            imports: [LoginModule],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: ActivatedRoute, useValue: { queryParams: of({}), snapshot: { queryParams: {} } } },
                { provide: AuthService, useValue: authService },
                { provide: MembershipAccessService, useValue: { hasActivePlan: () => true } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(LoginComponent);
        component = fixture.componentInstance;
        router = TestBed.inject(Router);
        fixture.detectChanges();
    });

    afterEach(() => {
        clearSession();
        TestBed.resetTestingModule();
    });

    it('rejects whitespace-only or invalid identifiers without calling login API', () => {
        component.loginForm.patchValue({ email: '   ', password: 'Password@1' });
        component.onSubmit();

        expect(component.loginForm.invalid).toBe(true);
        expect(authService.login).not.toHaveBeenCalled();
    });

    it('blocks open-redirect returnUrl targets like //evil.com, /\\evil.com, and /superadmin', () => {
        const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

        for (const unsafeUrl of ['//evil.example/phish', '/\\evil.example/phish', '/superadmin/clinics']) {
            navigateSpy.mockClear();
            vi.spyOn(router, 'url', 'get').mockReturnValue(`/auth/login?returnUrl=${encodeURIComponent(unsafeUrl)}`);
            component.loading = false;
            component.loginForm.patchValue({ email: 'owner@clinic.test', password: 'Password@1' });
            component.onSubmit();

            expect(navigateSpy).toHaveBeenCalledWith('/');
        }
    });

    it('honors safe internal clinic returnUrl paths after login', () => {
        const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
        vi.spyOn(router, 'url', 'get').mockReturnValue('/auth/login?returnUrl=%2Fpages%2Fpatient-list');

        component.loginForm.patchValue({ email: 'owner@clinic.test', password: 'Password@1' });
        component.onSubmit();

        expect(navigateSpy).toHaveBeenCalledWith('/pages/patient-list');
    });
});
