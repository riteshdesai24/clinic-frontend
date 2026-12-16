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
    const interceptor = new TokenInterceptor(new MessageService(), router as unknown as Router);
    const clinic = { plan: 'PRO', planExpiresAt: '2099-01-01' };
    const account = { token: 'test', user: { profileRole: 'Owner' }, clinic };
    const membership = new MembershipAccessService();
    const api = environment.apiUrl + '/api/patients';

    beforeEach(() => {
        router.navigateByUrl.mockClear();
        startSession(account);
    });
    afterEach(clearSession);

    it('keeps clinic credentials in the current tab', () => {
        expect(sessionRole()).toBe('CLINIC');
        expect(localStorage.getItem('token')).toBeNull();
        expect(membership.hasActivePlan()).toBe(true);
    });
    it('clears clinic membership when changing accounts', () => {
        startSession({ token: 'other', user: { role: 'SUPER_ADMIN' } });
        expect(sessionRole()).toBe('SUPER_ADMIN');
        expect(membership.hasActivePlan()).toBe(false);
    });
    it('does not treat a display label as an administrator role', () => {
        startSession({ token: 'test', user: { profileRole: 'SUPER_ADMIN' } });
        expect(sessionRole()).toBeNull();
    });
    for (const [profileRole, expected] of [['Staff', 'STAFF'], ['Doctor', 'DOCTOR'], ['Owner and Doctor', 'ADMIN']]) {
        it('renders the correct clinic view for ' + profileRole, () => {
            expect(clinicViewRole({ profileRole })).toBe(expected);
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
    for (const stale of [false, true]) {
        it('handles a 401 from the ' + (stale ? 'previous' : 'current') + ' session', () => {
            interceptor.intercept(new HttpRequest('GET', api), {
                handle: () => {
                    if (stale) startSession({ ...account, token: 'new' });
                    return throwError(() => new HttpErrorResponse({ status: 401 }));
                }
            }).subscribe({ error: () => expect(sessionRole()).toBe(stale ? 'CLINIC' : null) });
            expect(router.navigateByUrl.mock.calls.length).toBe(stale ? 0 : 1);
        });
    }
});
