import { MembershipAccessService } from '../core/membership-access.service';
import { attendanceCapabilities, clinicViewRole } from 'src/app/core/session';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LayoutService } from './service/app.layout.service';
import { AuthService } from '../demo/service/auth.service';
import { AttendanceLeaveService } from '../demo/service/attendance-leave.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-menu',
    templateUrl: './app.menu.component.html',
})
export class AppMenuComponent implements OnInit {
    private readonly membership = inject(MembershipAccessService);
    private readonly leaveApi = inject(AttendanceLeaveService, { optional: true });
    model: any[] = [];
    canManageStaff = false;
    clinicPlan = '';
    user: any = {};
    pendingLeaveCount = 0;

    private readonly destroyRef = inject(DestroyRef);

    constructor(
        public layoutService: LayoutService,
        private authService: AuthService
    ) {}

    ngOnInit() {
        this.leaveApi?.pendingLeaveCount$
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(count => {
                this.pendingLeaveCount = count;
                this.buildMenu();
            });
        this.refreshUserAndPlan();
    }

    @HostListener('window:clinic-membership-updated')
    refreshUserAndPlan() {
        try {
            this.user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
        } catch {
            this.user = {};
        }
        let clinic: any = {};
        try {
            clinic = JSON.parse(localStorage.getItem('clinic') || sessionStorage.getItem('clinic') || '{}');
        } catch {
            clinic = {};
        }
        this.user.role = clinicViewRole(this.user);
        this.clinicPlan = clinic.plan || this.user.plan || '';
        const status = this.membership.status();
        this.canManageStaff = status.active && status.trial && this.user.role === 'ADMIN';
        this.buildMenu();
        const caps = attendanceCapabilities(this.user);
        if (caps.canApproveLeave && this.leaveApi && (localStorage.getItem('token') || sessionStorage.getItem('token'))) {
            this.leaveApi.getLeaveRequests({ status: 'PENDING', limit: 1 })
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe({ error: () => {} });
        }
        if (this.canManageStaff) return;
        if (String(this.user.role || '').toUpperCase() === 'ADMIN' && this.clinicPlan) {
            this.authService.getPlans().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
                next: (response: any) => {
                    const plans = Array.isArray(response?.data) ? response.data : Array.isArray(response) ? response : [];
                    const assignedPlan = String(this.clinicPlan).toLowerCase();
                    const membership = plans.find((plan: any) =>
                        String(plan?.name || '').toLowerCase() === assignedPlan || String(plan?._id || plan?.id || '').toLowerCase() === assignedPlan
                    );
                    this.canManageStaff = membership?.staffAllowed === true;
                    this.buildMenu();
                },
                error: () => { this.canManageStaff = false; this.buildMenu(); }
            });
        }
    }

    buildMenu() {
        const role = String(this.user.role || '').toUpperCase();
        if (role === 'DOCTOR' || role === 'DR') {
            this.model = [
                {
                    label: 'Workspace',
                    items: [
                        {
                            label: 'Dashboard',
                            icon: 'pi pi-fw pi-home',
                            routerLink: ['/'],
                        },
                        {
                            label: 'Membership',
                            icon: 'pi pi-fw pi-star',
                            routerLink: ['/pages/membership'],
                        },
                        {
                            label: 'Calendar',
                            icon: 'pi pi-fw pi-calendar',
                            routerLink: ['/pages/appointment-calendar'],
                        },
                        {
                            label: 'Appointment',
                            icon: 'pi pi-fw pi-calendar',
                            routerLink: ['/pages/appointment-list'],
                        },
                        {
                            label: 'Attendance',
                            icon: 'pi pi-fw pi-clock',
                            routerLink: ['/pages/attendance'],
                        },
                        {
                            label: 'Leave Management',
                            icon: 'pi pi-fw pi-calendar-plus',
                            routerLink: ['/pages/leaves'],
                            ...(this.pendingLeaveCount > 0 ? { badge: String(this.pendingLeaveCount) } : {}),
                        },
                    ],
                },
            ];
            return;
        }

        if (role === 'STAFF' || role === 'ST') {
            this.model = [
                {
                    label: 'Workspace',
                    items: [
                        {
                            label: 'Dashboard',
                            icon: 'pi pi-fw pi-home',
                            routerLink: ['/'],
                        },
                        {
                            label: 'Membership',
                            icon: 'pi pi-fw pi-star',
                            routerLink: ['/pages/membership'],
                        },
                        {
                            label: 'Patients',
                            icon: 'pi pi-fw pi-user',
                            routerLink: ['/patient-list'],
                        },
                        {
                            label: 'Calendar',
                            icon: 'pi pi-fw pi-calendar',
                            routerLink: ['/pages/appointment-calendar'],
                        },
                        {
                            label: 'Appointment',
                            icon: 'pi pi-fw pi-calendar',
                            routerLink: ['/pages/appointment-list'],
                        },
                        {
                            label: 'Attendance',
                            icon: 'pi pi-fw pi-clock',
                            routerLink: ['/pages/attendance'],
                        },
                        {
                            label: 'Leave Management',
                            icon: 'pi pi-fw pi-calendar-plus',
                            routerLink: ['/pages/leaves'],
                        },
                    ],
                },
            ];
            return;
        }

        this.model = [
            {
                label: 'Workspace',
                items: [
                    {
                        label: 'Dashboard',
                        icon: 'pi pi-fw pi-home',
                        routerLink: ['/'],
                    },
                    {
                        label: 'Membership',
                        icon: 'pi pi-fw pi-star',
                        routerLink: ['/pages/membership'],
                    },
                    ...(this.canManageStaff
                        ? [
                              {
                                  label: 'Staff',
                                  icon: 'pi pi-fw pi-users',
                                  routerLink: ['/pages/staff-list'],
                              },
                          ]
                        : []),
                    {
                        label: 'Doctor',
                        icon: 'pi pi-fw pi-user',
                        routerLink: ['/pages/doctor-list'],
                    },
                    {
                        label: 'Patients',
                        icon: 'pi pi-fw pi-user',
                        routerLink: ['/patient-list'],
                    },
                    {
                        label: 'Calendar',
                        icon: 'pi pi-fw pi-calendar',
                        routerLink: ['/pages/appointment-calendar'],
                    },
                    {
                        label: 'Appointment',
                        icon: 'pi pi-fw pi-calendar',
                        routerLink: ['/pages/appointment-list'],
                    },
                    {
                        label: 'Invoice',
                        icon: 'pi pi-fw pi-file-pdf',
                        routerLink: ['/pages/invoice-list'],
                    },
                    ...(this.user.role === 'ADMIN' ||
                    this.user.role === 'STAFF' || this.user.role === 'ST' ||
                    this.user.role === 'DOCTOR' || this.user.role === 'DR'
                        ? [
                              {
                                  label: 'Attendance',
                                  icon: 'pi pi-fw pi-clock',
                                  routerLink: ['/pages/attendance'],
                              },
                              {
                                  label: 'Leave Management',
                                  icon: 'pi pi-fw pi-calendar-plus',
                                  routerLink: ['/pages/leaves'],
                                  ...(this.pendingLeaveCount > 0 ? { badge: String(this.pendingLeaveCount) } : {}),
                              },
                          ]
                        : []),
                    {
                        label: 'Masters',
                        icon: 'pi pi-fw pi-briefcase',
                        items: [
                            {
                                label: 'Insurance',
                                icon: 'pi pi-fw pi-shield',
                                routerLink: ['/pages/insurance-list'],
                            },
                            {
                                label: 'Treatments',
                                icon: 'pi pi-fw pi-times-circle',
                                routerLink: ['/pages/treatment-list'],
                            },
                            {
                                label: 'Treatment Categories',
                                icon: 'pi pi-fw pi-tags',
                                routerLink: ['/pages/treatment-categories'],
                            },
                        ],
                    },
                ],
            },
            /* {
                label: 'UI Components',
                items: [
                    { label: 'Form Layout', icon: 'pi pi-fw pi-id-card', routerLink: ['/uikit/formlayout'] },
                    { label: 'Input', icon: 'pi pi-fw pi-check-square', routerLink: ['/uikit/input'] },
                    { label: 'Float Label', icon: 'pi pi-fw pi-bookmark', routerLink: ['/uikit/floatlabel'] },
                    { label: 'Invalid State', icon: 'pi pi-fw pi-exclamation-circle', routerLink: ['/uikit/invalidstate'] },
                    { label: 'Button', icon: 'pi pi-fw pi-box', routerLink: ['/uikit/button'] },
                    { label: 'Table', icon: 'pi pi-fw pi-table', routerLink: ['/uikit/table'] },
                    { label: 'List', icon: 'pi pi-fw pi-list', routerLink: ['/uikit/list'] },
                    { label: 'Tree', icon: 'pi pi-fw pi-share-alt', routerLink: ['/uikit/tree'] },
                    { label: 'Panel', icon: 'pi pi-fw pi-tablet', routerLink: ['/uikit/panel'] },
                    { label: 'Overlay', icon: 'pi pi-fw pi-clone', routerLink: ['/uikit/overlay'] },
                    { label: 'Media', icon: 'pi pi-fw pi-image', routerLink: ['/uikit/media'] },
                    { label: 'Menu', icon: 'pi pi-fw pi-bars', routerLink: ['/uikit/menu'], routerLinkActiveOptions: { paths: 'subset', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'ignored' } },
                    { label: 'Message', icon: 'pi pi-fw pi-comment', routerLink: ['/uikit/message'] },
                    { label: 'File', icon: 'pi pi-fw pi-file', routerLink: ['/uikit/file'] },
                    { label: 'Chart', icon: 'pi pi-fw pi-chart-bar', routerLink: ['/uikit/charts'] },
                    { label: 'Misc', icon: 'pi pi-fw pi-circle', routerLink: ['/uikit/misc'] }
                ]
            },
            {
                label: 'Prime Blocks',
                items: [
                    { label: 'Free Blocks', icon: 'pi pi-fw pi-eye', routerLink: ['/blocks'], badge: 'NEW' },
                    { label: 'All Blocks', icon: 'pi pi-fw pi-globe', url: ['https://www.primefaces.org/primeblocks-ng'], target: '_blank' },
                ]
            },
            {
                label: 'Utilities',
                items: [
                    { label: 'PrimeIcons', icon: 'pi pi-fw pi-prime', routerLink: ['/utilities/icons'] },
                    { label: 'PrimeFlex', icon: 'pi pi-fw pi-desktop', url: ['https://www.primefaces.org/primeflex/'], target: '_blank' },
                ]
            },
            {
                label: 'Pages',
                icon: 'pi pi-fw pi-briefcase',
                items: [
                    {
                        label: 'Landing',
                        icon: 'pi pi-fw pi-globe',
                        routerLink: ['/landing']
                    },
                    {
                        label: 'Auth',
                        icon: 'pi pi-fw pi-user',
                        items: [
                            {
                                label: 'Login',
                                icon: 'pi pi-fw pi-sign-in',
                                routerLink: ['/auth/login']
                            },
                            {
                                label: 'Error',
                                icon: 'pi pi-fw pi-times-circle',
                                routerLink: ['/auth/error']
                            },
                            {
                                label: 'Access Denied',
                                icon: 'pi pi-fw pi-lock',
                                routerLink: ['/auth/access']
                            }
                        ]
                    },
                    {
                        label: 'Crud',
                        icon: 'pi pi-fw pi-pencil',
                        routerLink: ['/pages/crud']
                    },
                    {
                        label: 'Timeline',
                        icon: 'pi pi-fw pi-calendar',
                        routerLink: ['/pages/timeline']
                    },
                    {
                        label: 'Not Found',
                        icon: 'pi pi-fw pi-exclamation-circle',
                        routerLink: ['/notfound']
                    },
                    {
                        label: 'Empty',
                        icon: 'pi pi-fw pi-circle-off',
                        routerLink: ['/pages/empty']
                    },
                ]
            },
            {
                label: 'Hierarchy',
                items: [
                    {
                        label: 'Submenu 1', icon: 'pi pi-fw pi-bookmark',
                        items: [
                            {
                                label: 'Submenu 1.1', icon: 'pi pi-fw pi-bookmark',
                                items: [
                                    { label: 'Submenu 1.1.1', icon: 'pi pi-fw pi-bookmark' },
                                    { label: 'Submenu 1.1.2', icon: 'pi pi-fw pi-bookmark' },
                                    { label: 'Submenu 1.1.3', icon: 'pi pi-fw pi-bookmark' },
                                ]
                            },
                            {
                                label: 'Submenu 1.2', icon: 'pi pi-fw pi-bookmark',
                                items: [
                                    { label: 'Submenu 1.2.1', icon: 'pi pi-fw pi-bookmark' }
                                ]
                            },
                        ]
                    },
                    {
                        label: 'Submenu 2', icon: 'pi pi-fw pi-bookmark',
                        items: [
                            {
                                label: 'Submenu 2.1', icon: 'pi pi-fw pi-bookmark',
                                items: [
                                    { label: 'Submenu 2.1.1', icon: 'pi pi-fw pi-bookmark' },
                                    { label: 'Submenu 2.1.2', icon: 'pi pi-fw pi-bookmark' },
                                ]
                            },
                            {
                                label: 'Submenu 2.2', icon: 'pi pi-fw pi-bookmark',
                                items: [
                                    { label: 'Submenu 2.2.1', icon: 'pi pi-fw pi-bookmark' },
                                ]
                            },
                        ]
                    }
                ]
            },
            {
                label: 'Get Started',
                items: [
                    {
                        label: 'Documentation', icon: 'pi pi-fw pi-question', routerLink: ['/documentation']
                    },
                    {
                        label: 'View Source', icon: 'pi pi-fw pi-search', url: ['https://github.com/primefaces/sakai-ng'], target: '_blank'
                    }
                ]
            }
            */
        ];
    }
}
