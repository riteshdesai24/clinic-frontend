import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class MembershipAccessService {
    hasActivePlan(): boolean {
        return this.status().active;
    }

    status() {
        const clinic = this.readStoredObject('clinic');
        const user = this.readStoredObject('user');
        const nestedClinic = user?.clinic || {};
        const plan = String(clinic?.plan || user?.plan || nestedClinic.plan || '').toUpperCase();
        const expiresAt = clinic?.planExpiresAt || user?.planExpiresAt || nestedClinic.planExpiresAt;
        const expiryTime = expiresAt ? new Date(expiresAt).getTime() : NaN;

        const membership = this.readStoredObject('membership');
        const remaining = expiryTime - Date.now();
        const active = !!plan && plan !== 'FREE' && Number.isFinite(remaining) && remaining > 0
            && membership?.status !== 'EXPIRED';
        const trial = membership?.isTrial === true;
        const expiredTrial = !active && (trial || (membership?.trialUsed === true && plan === 'FREE'));
        const days = active ? Math.ceil(remaining / 86400000) : 0;
        const label = active ? (trial ? 'Trial · ' + (days === 1 ? 'Last day' : days + ' days') : plan)
            : expiredTrial ? 'Trial ended' : 'Membership';
        return { active, trial, expiredTrial, days, label, expiresAt, remaining };
    }

    expireTrial(): void {
        sessionStorage.setItem('membership', JSON.stringify({ status: 'EXPIRED', isTrial: true }));
        window.dispatchEvent(new Event('clinic-membership-updated'));
    }

    savePlan(plan: string, activatedAt: string, expiresAt: string, clinicResponse?: any): void {
        sessionStorage.removeItem('membership');
        const clinic = { ...(clinicResponse || this.readStoredObject('clinic') || {}) };
        clinic.plan = plan;
        clinic.planActivatedAt = activatedAt;
        clinic.planExpiresAt = expiresAt;
        this.writeStoredObject('clinic', clinic);

        const user = { ...(this.readStoredObject('user') || {}) };
        user.plan = plan;
        user.planActivatedAt = activatedAt;
        user.planExpiresAt = expiresAt;
        this.writeStoredObject('user', user);

        window.dispatchEvent(new CustomEvent('clinic-membership-updated'));
    }

    private readStoredObject(key: string): any {
        const value = sessionStorage.getItem(key);
        if (!value) return null;
        try {
            return JSON.parse(value);
        } catch {
            return null;
        }
    }

    private writeStoredObject(key: string, value: any): void {
        const serialized = JSON.stringify(value);
        if (sessionStorage.getItem('token')) sessionStorage.setItem(key, serialized);
    }
}
