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

export type ClinicGranularRole = 'OWNER' | 'OWNER_DOCTOR' | 'DOCTOR' | 'STAFF' | '';

export interface AttendanceLeaveCapabilities {
    granularRole: ClinicGranularRole;
    userId: string;
    canPunchSelf: boolean;
    canViewTeamAttendance: boolean;
    canCorrectAttendance: boolean;
    canApproveLeave: boolean;
    canConfigurePolicies: boolean;
    canExportReports: boolean;
}

export function clinicGranularRole(user: { role?: string; profileRole?: string } | null): ClinicGranularRole {
    const profileRole = String(user?.profileRole || '').trim().toUpperCase();
    const role = String(user?.role || '').trim().toUpperCase();
    if (profileRole === 'OWNER AND DOCTOR' || role === 'ADMIN_DOCTOR' || role === 'OWNER_DOCTOR') return 'OWNER_DOCTOR';
    if (profileRole === 'OWNER' || role === 'OWNER' || role === 'ADMIN') return 'OWNER';
    if (profileRole === 'DOCTOR' || role === 'DOCTOR' || role === 'DR') return 'DOCTOR';
    if (profileRole === 'STAFF' || role === 'STAFF' || role === 'ST') return 'STAFF';
    return '';
}

export function currentUserId(user: Record<string, any> | null): string {
    if (!user || typeof user !== 'object') return '';
    return String(user['_id'] || user['id'] || user['userId'] || user['staffId']?._id || user['staffId'] || user['doctorId'] || '');
}

export function attendanceCapabilities(user: Record<string, any> | null): AttendanceLeaveCapabilities {
    const granularRole = clinicGranularRole(user);
    const matrix = (user?.['accessMatrix'] || {}) as Record<string, Record<string, { scope?: string }>>;
    const attScope = matrix?.['attendance'];
    const leaveScope = matrix?.['leaveManagement'];
    const hasScope = (entry?: { scope?: string }) => !!entry?.scope && !['none', 'inherit'].includes(entry.scope);
    const isOwnerGroup = granularRole === 'OWNER' || granularRole === 'OWNER_DOCTOR';
    const isDoctor = granularRole === 'DOCTOR';

    return {
        granularRole,
        userId: currentUserId(user),
        canPunchSelf: granularRole === 'DOCTOR' || granularRole === 'STAFF',
        canViewTeamAttendance: isOwnerGroup || (isDoctor && hasScope(attScope?.['report'])),
        canCorrectAttendance: isOwnerGroup || (isDoctor && hasScope(attScope?.['edit'])),
        canApproveLeave: isOwnerGroup || (isDoctor && (hasScope(leaveScope?.['edit']) || user?.['canApproveLeave'] === true)),
        canConfigurePolicies: isOwnerGroup,
        canExportReports: isOwnerGroup || (isDoctor && hasScope(attScope?.['report']))
    };
}
