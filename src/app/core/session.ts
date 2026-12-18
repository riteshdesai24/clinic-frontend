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
        return clinicGranularRole(user) || null;
    } catch { return null; }
}

export type ClinicGranularRole = 'Owner' | 'Owner and Doctor' | 'Doctor' | 'Staff' | '';
export function clinicGranularRole(user: {role?:string;profileRole?:string}|null):ClinicGranularRole {
    const role=user?.role;
    return role==='Owner'||role==='Owner and Doctor'||role==='Doctor'||role==='Staff'?role:'';
}
export function clinicViewRole(user: {role?:string;profileRole?:string}|null):string {
    const role=clinicGranularRole(user);
    return role==='Owner and Doctor'?'Owner':role;
}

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

export function currentUserId(user: Record<string, any> | null): string {
    if (!user || typeof user !== 'object') return '';
    return String(user['_id'] || user['id'] || user['userId'] || user['staffId']?._id || user['staffId'] || user['doctorId'] || '');
}

export function attendanceCapabilities(user: Record<string, any> | null): AttendanceLeaveCapabilities {
    const granularRole = clinicGranularRole(user);
    const owner=granularRole==='Owner'||granularRole==='Owner and Doctor';
    return { granularRole,userId:currentUserId(user),canPunchSelf:false,canViewTeamAttendance:owner,
        canCorrectAttendance:owner,canApproveLeave:owner,canConfigurePolicies:owner,canExportReports:owner };
}

export function canOpenClinicPage(url:string):boolean {
    const role=sessionRole();
    if(role==='Owner'||role==='Owner and Doctor')return true;
    const path=url.split(/[?#]/)[0];
    if(!role)return false;
    const page=path.replace(/^\/pages\//,'');
    if(!path.startsWith('/pages/'))return false;
    if(page==='appointment'&&/[?&]view=true(&|$)/.test(url)&&/[?&]id=[a-f0-9]{24}(&|$)/i.test(url))return true;
    if(role==='Doctor'&&!['appointment-list','appointment-calendar'].includes(page))return false;
    const creating=['appointment','patient','staff'].includes(page);
    if(creating&&/[?&]id=/i.test(url))return false;
    if(page==='staff'&&!/[?&]isUser=Doctor(&|$)/.test(url))return false;
    const modules:Record<string,string>={appointment:'appointment','appointment-list':'appointment','appointment-calendar':'appointment',patient:'patient','patient-list':'patient','doctor-list':'doctor',staff:'doctor'};
    if(!Object.hasOwn(modules,page))return false;
    const user=JSON.parse(sessionStorage.getItem('user')||'null');
    const scope=(user.rights||user.accessMatrix)?.[modules[page]]?.[creating?'entry':'report']?.scope;
    return scope!=='none'&&(creating||scope!=='sameDay');
}
