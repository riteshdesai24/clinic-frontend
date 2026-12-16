import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { clearSession, startSession } from '../core/session';
import { AuthGuard } from './auth.guard';

describe('AuthGuard', () => {
    let guard: AuthGuard;
    let router: Router;
    const dummyRoute = {} as ActivatedRouteSnapshot;

    const urlOf = (result: boolean | UrlTree): string | boolean =>
        typeof result === 'boolean' ? result : router.serializeUrl(result);

    beforeEach(() => {
        clearSession();
        TestBed.configureTestingModule({
            providers: [provideRouter([])]
        });
        guard = TestBed.inject(AuthGuard);
        router = TestBed.inject(Router);
    });

    afterEach(clearSession);

    it('redirects unauthenticated guests to /landing', () => {
        expect(urlOf(guard.canActivate(dummyRoute, { url: '/pages/patient-list' } as RouterStateSnapshot))).toBe('/landing');
    });

    it('redirects SUPER_ADMIN accounts away from clinic routes to /superadmin/clinics', () => {
        startSession({ token: 'admin', user: { role: 'SUPER_ADMIN' } });
        expect(urlOf(guard.canActivateChild(dummyRoute, { url: '/' } as RouterStateSnapshot))).toBe('/superadmin/clinics');
    });

    it('redirects clinic users without an active plan to /pages/membership', () => {
        startSession({ token: 'clinic', user: { profileRole: 'Owner' }, clinic: { plan: 'FREE', planExpiresAt: '2020-01-01' } });
        expect(urlOf(guard.canActivate(dummyRoute, { url: '/pages/patient-list' } as RouterStateSnapshot))).toBe('/pages/membership');
    });

    it('allows clinic users without an active plan to open /pages/membership', () => {
        startSession({ token: 'clinic', user: { profileRole: 'Owner' }, clinic: { plan: 'FREE' } });
        expect(guard.canActivate(dummyRoute, { url: '/pages/membership?plan=pro' } as RouterStateSnapshot)).toBe(true);
    });

    it('allows clinic users with an active plan onto protected routes', () => {
        startSession({ token: 'clinic', user: { profileRole: 'Doctor' }, clinic: { plan: 'PRO', planExpiresAt: '2099-01-01' } });
        expect(guard.canActivateChild(dummyRoute, { url: '/pages/appointment-list' } as RouterStateSnapshot)).toBe(true);
    });
});
