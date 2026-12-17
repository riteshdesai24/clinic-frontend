import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, Renderer2, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { LayoutService } from "./service/app.layout.service";
import { AppSidebarComponent } from "./app.sidebar.component";
import { AppTopBarComponent } from './app.topbar.component';
import { MembershipAccessService } from 'src/app/core/membership-access.service';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false,
    selector: 'app-layout',
    templateUrl: './app.layout.component.html',
    styles: [`
        :host ::ng-deep .layout-topbar {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            z-index: 1000;
            height: 60px;
        }
        :host ::ng-deep .layout-sidebar {
            margin-top: 0;
        }
        :host ::ng-deep .layout-main-container {
            margin-top: 0;
        }
        :host ::ng-deep .layout-wrapper.membership-only .layout-sidebar {
            display: none;
        }
        :host ::ng-deep .layout-wrapper.membership-only .layout-main-container {
            margin-left: 0 !important;
            padding-left: 2rem;
            padding-right: 2rem;
        }
        :host ::ng-deep .layout-wrapper.membership-only .layout-menu-button {
            display: none;
        }
        :host ::ng-deep .layout-wrapper.membership-only app-config {
            display: none;
        }
        @media (max-width: 991px) {
            :host ::ng-deep .layout-sidebar {
                margin-top: 0;
            }
        }
    `]
})
export class AppLayoutComponent implements OnDestroy {

    hasActiveMembership = false;
    membershipLabel = '';
    private membershipTimer?: number;

    overlayMenuOpenSubscription: Subscription;

    menuOutsideClickListener: any;

    profileMenuOutsideClickListener: any;

    @ViewChild(AppSidebarComponent) appSidebar!: AppSidebarComponent;

    @ViewChild(AppTopBarComponent) appTopbar!: AppTopBarComponent;

    constructor(public layoutService: LayoutService, public renderer: Renderer2, public router: Router,
        private membershipAccess: MembershipAccessService) {
        this.refreshMembershipState();
        this.overlayMenuOpenSubscription = this.layoutService.overlayOpen$.subscribe(() => {
            if (!this.menuOutsideClickListener) {
                this.menuOutsideClickListener = this.renderer.listen('document', 'click', event => {
                    const isOutsideClicked = !(this.appSidebar.el.nativeElement.isSameNode(event.target) || this.appSidebar.el.nativeElement.contains(event.target) 
                        || this.appTopbar.menuButton.nativeElement.isSameNode(event.target) || this.appTopbar.menuButton.nativeElement.contains(event.target));
                    
                    if (isOutsideClicked) {
                        this.hideMenu();
                    }
                });
            }

            if (!this.profileMenuOutsideClickListener) {
                this.profileMenuOutsideClickListener = this.renderer.listen('document', 'click', event => {
                    const isOutsideClicked = !(this.appTopbar.menu.nativeElement.isSameNode(event.target) || this.appTopbar.menu.nativeElement.contains(event.target)
                        || this.appTopbar.topbarMenuButton.nativeElement.isSameNode(event.target) || this.appTopbar.topbarMenuButton.nativeElement.contains(event.target));

                    if (isOutsideClicked) {
                        this.hideProfileMenu();
                    }
                });
            }

            if (this.layoutService.state.staticMenuMobileActive) {
                this.blockBodyScroll();
            }
        });

        this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed())
            .subscribe(() => {
                this.refreshMembershipState();
                this.hideMenu();
                this.hideProfileMenu();
            });
    }

    @HostListener('window:focus')
    @HostListener('document:visibilitychange')
    @HostListener('window:clinic-membership-updated')
    refreshMembershipState(): void {
        window.clearTimeout(this.membershipTimer);
        const status = this.membershipAccess.status();
        const wasActive = this.hasActiveMembership;
        this.hasActiveMembership = status.active;
        this.membershipLabel = status.label;
        if (status.active) {
            const nextDay = status.remaining - (status.days - 1) * 86400000;
            this.membershipTimer = window.setTimeout(() => this.refreshMembershipState(), nextDay + 10);
        } else if (wasActive && status.remaining <= 0 && !this.router.url.startsWith('/pages/membership')) {
            void this.router.navigateByUrl('/pages/membership', { replaceUrl: true });
        }
    }

    @HostListener('document:keydown.escape')
    closeNavigation(): void {
        if (this.layoutService.state.staticMenuMobileActive || this.layoutService.state.overlayMenuActive) {
            this.hideMenu();
            this.appTopbar.menuButton.nativeElement.focus();
        }
        if (this.layoutService.state.profileSidebarVisible) this.hideProfileMenu();
    }

    hideMenu() {
        this.layoutService.state.overlayMenuActive = false;
        this.layoutService.state.staticMenuMobileActive = false;
        this.layoutService.state.menuHoverActive = false;
        if (this.menuOutsideClickListener) {
            this.menuOutsideClickListener();
            this.menuOutsideClickListener = null;
        }
        this.unblockBodyScroll();
    }

    hideProfileMenu() {
        this.layoutService.state.profileSidebarVisible = false;
        if (this.profileMenuOutsideClickListener) {
            this.profileMenuOutsideClickListener();
            this.profileMenuOutsideClickListener = null;
        }
    }

    blockBodyScroll(): void {
        if (document.body.classList) {
            document.body.classList.add('blocked-scroll');
        }
        else {
            document.body.className += ' blocked-scroll';
        }
    }

    unblockBodyScroll(): void {
        if (document.body.classList) {
            document.body.classList.remove('blocked-scroll');
        }
        else {
            document.body.className = document.body.className.replace(new RegExp('(^|\\b)' +
                'blocked-scroll'.split(' ').join('|') + '(\\b|$)', 'gi'), ' ');
        }
    }

    get containerClass() {
        return {
            'layout-theme-light': this.layoutService.config().colorScheme === 'light',
            'layout-theme-dark': this.layoutService.config().colorScheme === 'dark',
            'layout-overlay': this.layoutService.config().menuMode === 'overlay',
            'layout-static': this.layoutService.config().menuMode === 'static',
            'layout-static-inactive': this.layoutService.state.staticMenuDesktopInactive && this.layoutService.config().menuMode === 'static',
            'layout-overlay-active': this.layoutService.state.overlayMenuActive,
            'layout-mobile-active': this.layoutService.state.staticMenuMobileActive,
            'p-input-filled': this.layoutService.config().inputStyle === 'filled',
            'p-ripple-disabled': !this.layoutService.config().ripple
        }
    }

    ngOnDestroy(): void {
        window.clearTimeout(this.membershipTimer);
        this.overlayMenuOpenSubscription.unsubscribe();
        this.hideMenu();
        this.hideProfileMenu();
    }
}
