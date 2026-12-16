import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SuperAdminDashboardComponent } from './superadmin-dashboard.component';
import { SuperAdminModule } from './superadmin.module';

describe('SuperAdminDashboardComponent', () => {
    let fixture: ComponentFixture<SuperAdminDashboardComponent>;
    let component: SuperAdminDashboardComponent;
    let http: HttpTestingController;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SuperAdminModule],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: ActivatedRoute, useValue: { data: of({ resource: 'clinics' }) } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(SuperAdminDashboardComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();

        http.expectOne(req => req.url.endsWith('/api/super-admin/memberships')).flush({ data: [{ name: 'PRO' }] });
        http.expectOne(req => req.url.endsWith('/api/super-admin/clinics')).flush({
            data: [{ _id: 'cl-1', clinicName: 'Smile Care', email: 'smile@clinic.test', phone: '9876543210', plan: 'PRO', isActive: true }]
        });
        fixture.detectChanges();
    });

    it('uses an in-page confirmation dialog instead of window.confirm before deleting a record', () => {
        const nativeConfirm = vi.spyOn(window, 'confirm');
        component.remove({ _id: 'cl-1', clinicName: 'Smile Care' });
        fixture.detectChanges();

        expect(nativeConfirm).not.toHaveBeenCalled();
        expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).toBeTruthy();

        component.confirmDelete();
        http.expectOne(req => req.method === 'DELETE' && req.url.endsWith('/api/super-admin/clinics/cl-1')).flush({});
        http.expectOne(req => req.url.endsWith('/api/super-admin/memberships')).flush({ data: [{ name: 'PRO' }] });
        http.expectOne(req => req.url.endsWith('/api/super-admin/clinics')).flush({ data: [] });

        expect(component.pendingDeleteRow).toBeNull();
        expect(component.notice).toBe('Clinic deleted.');
    });

    it('closes modals cleanly on Escape', () => {
        component.add();
        expect(component.showForm).toBe(true);
        component.onEscape();
        expect(component.showForm).toBe(false);
    });
});
