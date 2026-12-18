import { canOpenClinicPage } from './session';
import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { clinicViewRole, clearSession, sessionRole, startSession } from './session';
import { TokenInterceptor } from './token.interceptor';
import { MembershipAccessService } from './membership-access.service';

describe('Clinic session', () => {
    const router = { navigateByUrl: vi.fn() };
    const interceptor = new TokenInterceptor(new MessageService(), router as unknown as Router, new MembershipAccessService());
    const clinic = { plan: 'PRO', planExpiresAt: '2099-01-01' };
    const account = { token: 'test', user: { role: 'Owner' }, clinic };
    const membership = new MembershipAccessService();
    const api = environment.apiUrl + '/api/patients';

    beforeEach(() => {
        router.navigateByUrl.mockClear();
        startSession(account);
    });
    afterEach(clearSession);

    it('distinguishes a trial from a paid Platinum renewal and clears trial state on logout', () => {
        const paid = { plan: 'PLATINUM', planExpiresAt: '2099-01-01' };
        startSession({ ...account, clinic: paid, membership: { isTrial: true } });
        expect(membership.status().trial).toBe(true);
        membership.expireTrial();
        expect(membership.hasActivePlan()).toBe(false);
        membership.savePlan(paid.plan, '2026-01-01', paid.planExpiresAt);
        expect(membership.status()).toMatchObject({ active: true, trial: false });
        clearSession();
        expect(sessionStorage.getItem('membership')).toBeNull();
    });

    it('rounds up partial days and locks at the expiry instant', () => {
        const now = Date.now();
        const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
        try {
            startSession({ ...account, membership: { isTrial: true },
                clinic: { plan: 'PLATINUM', planExpiresAt: new Date(now + 86400001).toISOString() } });
            expect(membership.status().days).toBe(2);
            clock.mockReturnValue(now + 2);
            expect(membership.status().label).toContain('Last day');
            clock.mockReturnValue(now + 86400001);
            expect(membership.status()).toMatchObject({ expiredTrial: true, days: 0, active: false });
        } finally {
            clock.mockRestore();
        }
    });

    it('keeps clinic credentials in the current tab', () => {
        expect(sessionRole()).toBe('Owner');
        expect(localStorage.getItem('token')).toBeNull();
        expect(membership.hasActivePlan()).toBe(true);
    });
    it('clears clinic membership when changing accounts', () => {
        startSession({ token: 'other', user: { role: 'INVALID' } });
        expect(sessionRole()).toBeNull();
        expect(membership.hasActivePlan()).toBe(false);
    });
    it('does not treat a display label as a privileged role', () => {
        startSession({ token: 'test', user: { profileRole: 'INVALID' } });
        expect(sessionRole()).toBeNull();
    });
    for (const [profileRole, expected] of [['Staff', 'Staff'], ['Doctor', 'Doctor'], ['Owner and Doctor', 'Owner']]) {
        it('renders the correct clinic view for ' + profileRole, () => {
            expect(clinicViewRole({ role:profileRole })).toBe(expected);
        });
    }
    it('fails closed on missing or corrupted user data', () => {
        sessionStorage.setItem('user', '{');
        expect(sessionRole()).toBeNull();
        expect(startSession({ token: 'test' })).toBe(false);
        expect(sessionStorage.getItem('token')).toBeNull();
    });
    for (const plan of [{ ...clinic, plan: 'FREE' }, { ...clinic, planExpiresAt: 'invalid' },
        { ...clinic, planExpiresAt: '2020-01-01' }]) {
        it('rejects inactive membership ' + JSON.stringify(plan), () => {
            startSession({ ...account, clinic: plan });
            expect(membership.hasActivePlan()).toBe(false);
        });
    }
    for (const url of [api, '/assets/logo.png', 'https://example.org/api/patients',
        environment.apiUrl + '/api/auth/login', environment.apiUrl + '/api/auth/reset-password/test']) {
        it('checks the authorization header for ' + url, () => {
            interceptor.intercept(new HttpRequest('GET', url), {
                handle: req => {
                    expect(req.headers.get('Authorization')).toBe(url === api ? 'Bearer test' : null);
                    return of(new HttpResponse());
                }
            }).subscribe();
        });
    }
    it('handles server expiry without logging out the owner', () => {
        interceptor.intercept(new HttpRequest('GET', api), {
            handle: () => throwError(() => new HttpErrorResponse({
                status: 403, error: { code: 'TRIAL_EXPIRED' }
            }))
        }).subscribe({ error: () => expect(sessionRole()).toBe('Owner') });
        expect(membership.status().expiredTrial).toBe(true);
        expect(router.navigateByUrl).toHaveBeenCalledWith('/pages/membership', { replaceUrl: true });
    });

    it('redirects once when concurrent API calls report trial expiry', () => {
        for (let i = 0; i < 2; i++) {
            interceptor.intercept(new HttpRequest('GET', api), {
                handle: () => throwError(() => new HttpErrorResponse({
                    status: 403, error: { code: 'TRIAL_EXPIRED' }
                }))
            }).subscribe({ error: () => undefined });
        }
        expect(router.navigateByUrl).toHaveBeenCalledOnce();
    });

    for (const stale of [false, true]) {
        it('handles a 401 from the ' + (stale ? 'previous' : 'current') + ' session', () => {
            interceptor.intercept(new HttpRequest('GET', api), {
                handle: () => {
                    if (stale) startSession({ ...account, token: 'new' });
                    return throwError(() => new HttpErrorResponse({ status: 401 }));
                }
            }).subscribe({ error: () => expect(sessionRole()).toBe(stale ? 'Owner' : null) });
            expect(router.navigateByUrl.mock.calls.length).toBe(stale ? 0 : 1);
        });
    }
});

describe('clinic rights', () => {
    afterEach(() => clearSession());
    it('uses server rights for team navigation', () => {
        startSession({token: 'test', user: {role: 'Staff', rights: {patient: {report: {scope: 'none'}}}}});
        expect(canOpenClinicPage('/pages/patient-list')).toBe(false);
        expect(canOpenClinicPage('/pages/appointment-list')).toBe(true);
    });

    it('leaves auth form outcomes to the forms but still reports other API errors', () => {
        const messages = new MessageService();
        const add = vi.spyOn(messages, 'add');
        const local = new TokenInterceptor(messages, { navigateByUrl: vi.fn() } as unknown as Router, new MembershipAccessService());
        const fail = (url: string) => local.intercept(new HttpRequest('POST', environment.apiUrl + url, {}), {
            handle: () => throwError(() => new HttpErrorResponse({ status: 401, error: { message: 'Invalid credentials' } }))
        }).subscribe({ error: () => undefined });
        const succeed = (url: string) => local.intercept(new HttpRequest('POST', environment.apiUrl + url, {}), {
            handle: () => of(new HttpResponse({ body: { message: 'Done' } }))
        }).subscribe();

        for (const url of ['/api/auth/login', '/api/founder/register', '/api/auth/forgot-password', '/api/auth/reset-password/abc']) fail(url);
        succeed('/api/auth/forgot-password');
        succeed('/api/auth/reset-password/abc');
        expect(add).not.toHaveBeenCalled();

        succeed('/api/founder/register');
        expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'success' }));
        fail('/api/patients');
        expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'error', detail: 'Invalid credentials' }));
    });
});
