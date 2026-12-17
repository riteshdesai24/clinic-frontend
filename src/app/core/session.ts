export function clearSession(): void {
    for (const storage of [localStorage, sessionStorage]) {
        for (const key of ['token', 'user', 'clinic', 'membership']) storage.removeItem(key);
    }
}

export function startSession(response: { token?: string; user?: unknown; clinic?: unknown; membership?: unknown } | null): boolean {
    clearSession();
    if (typeof response?.token !== 'string' || !response.token.trim() || !response.user) return false;
    sessionStorage.setItem('user', JSON.stringify(response.user));
    if (response.membership) sessionStorage.setItem('membership', JSON.stringify(response.membership));
    if (response.clinic) sessionStorage.setItem('clinic', JSON.stringify(response.clinic));
    sessionStorage.setItem('token', response.token.trim());
    if (sessionRole()) return true;
    clearSession();
    return false;
}

// Navigation hints only. The API must authorize every protected operation.
export function sessionRole(): string | null {
    if (!sessionStorage.getItem('token')) return null;
    try {
        const user = JSON.parse(sessionStorage.getItem('user') || 'null');
        if (user?.role === 'SUPER_ADMIN') return 'SUPER_ADMIN';
        return clinicViewRole(user) ? 'CLINIC' : null;
    } catch {
        return null;
    }
}

// The clinic API returns display labels. Older deployments send role codes.
export function clinicViewRole(user: { role?: string; profileRole?: string } | null): string {
    switch (String(user?.role || user?.profileRole || '').trim().toUpperCase()) {
        case 'ADMIN':
        case 'ADMIN_DOCTOR':
        case 'OWNER':
        case 'OWNER AND DOCTOR':
            return 'ADMIN';
        case 'DR':
        case 'DOCTOR':
            return 'DOCTOR';
        case 'ST':
        case 'STAFF':
            return 'STAFF';
        default:
            return '';
    }
}
