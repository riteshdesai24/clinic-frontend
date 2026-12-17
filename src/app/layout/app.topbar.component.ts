import { clearSession } from '../core/session';
import { ChangeDetectionStrategy, Component, Input, ElementRef, HostListener, OnInit, ViewChild, inject } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { LayoutService } from "./service/app.layout.service";
import { Router } from '@angular/router';
import { AttendanceLeaveService, ClinicNotificationItem } from '../demo/service/attendance-leave.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-topbar',
    templateUrl: './app.topbar.component.html',
    styles: [`
        :host ::ng-deep .layout-topbar {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            z-index: 1000;
            padding: 0 1rem !important;
            margin: 0 !important;
        }
        :host ::ng-deep .layout-topbar-logo img.clinic-nav-logo {
            display: block;
            width: auto;
            max-width: 160px;
            height: 2.5rem;
            object-fit: contain;
        }
        .notif-trigger { position: relative; }
        .notif-count {
            position: absolute;
            top: 4px;
            right: 4px;
            min-width: 1.05rem;
            height: 1.05rem;
            padding: 0 .25rem;
            border-radius: 999px;
            background: var(--pastel-primary-600);
            color: #fff;
            font-size: .65rem;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            justify-content: center;
        }
        .notif-panel { width: 20rem; max-width: calc(100vw - 2rem); display: grid; gap: .6rem; }
        .notif-head { display: flex; justify-content: space-between; align-items: center; padding-bottom: .45rem; border-bottom: 1px solid var(--pastel-border); }
        .notif-head button { border: 0; background: none; color: var(--pastel-primary-700); font-size: .78rem; font-weight: 600; cursor: pointer; }
        .notif-empty { margin: 0; padding: 1rem 0; text-align: center; color: var(--pastel-ink-muted); font-size: .84rem; }
        .notif-list { display: grid; gap: .45rem; max-height: 18rem; overflow-y: auto; }
        .notif-item { text-align: left; padding: .6rem .7rem; border: 1px solid var(--pastel-border); border-radius: 8px; background: var(--pastel-surface-subtle); cursor: pointer; display: grid; gap: .2rem; }
        .notif-item.unread { border-color: var(--pastel-primary-300); background: var(--pastel-primary-50); }
        .notif-item strong { font-size: .82rem; color: var(--pastel-ink-strong); }
        .notif-item span { font-size: .78rem; color: var(--pastel-ink-muted); }
    `]
})
export class AppTopBarComponent implements OnInit {
    private readonly leaveApi = inject(AttendanceLeaveService, { optional: true });
    @Input() membershipLabel = '';

    items!: MenuItem[];
    clinicName: string = '';
    clinicLogo = '';
    menuItems: MenuItem[] = [];
    userData: any = {};
    clinicData: any = {};
    notifications: ClinicNotificationItem[] = [];
    unreadNotifications = 0;

    @ViewChild('menubutton') menuButton!: ElementRef;

    @ViewChild('topbarmenubutton') topbarMenuButton!: ElementRef;

    @ViewChild('topbarmenu') menu!: ElementRef;

    constructor(public layoutService: LayoutService, private router: Router) {
        // this.clinicName = localStorage.getItem('clinicname') || sessionStorage.getItem('clinicname') || 'My Clinic';
    }

    ngOnInit() {
        this.loadClinicBranding();
        this.loadNotifications();
        this.menuItems = [
            {
                label: 'Profile', icon: 'pi pi-fw pi-user', command: () => this.router.navigate(['/pages/profile'])
            },
            {
                separator: true
            },
            {
                label: 'LogOut', icon: 'pi pi-fw pi-home', command: () => this.logout()
            },
        ];
    }

    @HostListener('window:clinic-profile-updated')
    loadClinicBranding() {
        this.userData = this.readStoredObject('user');
        this.clinicData = this.readStoredObject('clinic');
        this.clinicName = this.clinicData.clinicName || this.userData.clinicName || 'My Clinic';
        this.clinicLogo = this.clinicData.clinicLogo || this.clinicData.logoUrl || this.clinicData.logo
            || this.userData.clinicLogo || this.userData.logoUrl || this.userData.logo || '';
    }

    private readStoredObject(key: string): any {
        try {
            return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || '{}') || {};
        } catch {
            return {};
        }
    }

    logout() {
        // Clear storage (important)
        clearSession();

        // Navigate to login page
        this.router.navigate(['/auth/login']);
    }

    loadNotifications(): void {
        if (!this.leaveApi || !(localStorage.getItem('token') || sessionStorage.getItem('token'))) return;
        this.leaveApi.getNotifications().subscribe({
            next: (res: any) => {
                const rows = Array.isArray(res?.data) ? res.data : [];
                this.notifications = rows;
                this.unreadNotifications = rows.filter((n: ClinicNotificationItem) => !n.read).length;
            },
            error: () => {
                this.notifications = [];
                this.unreadNotifications = 0;
            }
        });
    }

    openNotification(item: ClinicNotificationItem, panel: any): void {
        if (!item.read && this.leaveApi) {
            item.read = true;
            this.unreadNotifications = this.notifications.filter(n => !n.read).length;
            this.leaveApi.markNotificationRead(item._id).subscribe({ error: () => {} });
        }
        panel?.hide();
        this.router.navigate([item.route || (item.category === 'ATTENDANCE' ? '/pages/attendance' : '/pages/leaves')]);
    }

    markAllRead(): void {
        if (!this.leaveApi) return;
        this.notifications.forEach(n => n.read = true);
        this.unreadNotifications = 0;
        this.leaveApi.markAllNotificationsRead().subscribe({ error: () => {} });
    }
}
