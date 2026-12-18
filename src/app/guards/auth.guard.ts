import { canOpenClinicPage, sessionRole } from '../core/session';
import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, CanActivateChild, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { MembershipAccessService } from '../core/membership-access.service';

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate, CanActivateChild {

  constructor(private router: Router, private membershipAccess: MembershipAccessService) {}

  private checkAuth(url: string): boolean | UrlTree {
    const role = sessionRole();
    if (!role) return this.router.parseUrl('/landing');
    if(role==='Doctor'||role==='Staff'){
      if(!this.membershipAccess.hasActivePlan())return this.router.parseUrl('/auth/access');
      if(url==='/')return this.router.parseUrl(role==='Doctor'?'/pages/appointment-list':'/pages/patient-list');
      return canOpenClinicPage(url)||this.router.parseUrl('/auth/access');
    }
    if (url.split('?')[0].replace(/\/$/, '') === '/pages/membership') return true;
    if (!this.membershipAccess.hasActivePlan()) return this.router.parseUrl('/pages/membership');

    return canOpenClinicPage(url) || this.router.parseUrl('/auth/access');
  }

  canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    return this.checkAuth(state.url);
  }

  canActivateChild(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    return this.checkAuth(state.url);
  }
}
