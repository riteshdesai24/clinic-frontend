import { clearSession } from '../core/session';
import { ChangeDetectionStrategy, Component, Input, ElementRef, HostListener, OnInit, ViewChild } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { LayoutService } from "./service/app.layout.service";
import { Router } from '@angular/router';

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
    `]
})
export class AppTopBarComponent implements OnInit {
    @Input() membershipLabel = '';

    items!: MenuItem[];
    clinicName: string = '';
    clinicLogo = '';
    menuItems: MenuItem[] = [];
    userData: any = {};
    clinicData: any = {};

    @ViewChild('menubutton') menuButton!: ElementRef;

    @ViewChild('topbarmenubutton') topbarMenuButton!: ElementRef;

    @ViewChild('topbarmenu') menu!: ElementRef;

    constructor(public layoutService: LayoutService, private router: Router) {
        // this.clinicName = localStorage.getItem('clinicname') || sessionStorage.getItem('clinicname') || 'My Clinic';
    }

    ngOnInit() {
        this.loadClinicBranding();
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
}
