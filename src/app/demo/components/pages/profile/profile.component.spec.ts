import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { clearSession, startSession } from 'src/app/core/session';
import { AuthService } from 'src/app/demo/service/auth.service';
import { SuperAdminApiService } from 'src/app/superadmin/superadmin-api.service';
import { ProfileComponent } from './profile.component';
import { ProfileModule } from './profile.module';

describe('ProfileComponent', () => {
    let fixture: ComponentFixture<ProfileComponent>;
    let component: ProfileComponent;

    beforeEach(async () => {
        clearSession();
        startSession({
            token: 'owner-jwt',
            user: { _id: 'owner-1', profileRole: 'Owner', firstName: 'Riya', lastName: 'Shah', email: 'riya@clinic.test' },
            clinic: { _id: 'c-1', clinicName: 'Smile Care', plan: 'PRO' }
        });

        await TestBed.configureTestingModule({
            imports: [ProfileModule],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                MessageService,
                {
                    provide: AuthService,
                    useValue: {
                        getCurrentAdminProfile: vi.fn().mockReturnValue(of({
                            data: { _id: 'owner-1', profileRole: 'Owner', firstName: 'Riya', lastName: 'Shah', email: 'riya@clinic.test', clinicId: 'c-1', clinicName: 'Smile Care' }
                        })),
                        getCurrentProfile: vi.fn().mockReturnValue(of({ data: {} })),
                        getPlans: vi.fn().mockReturnValue(of({ data: [] })),
                        getImage: vi.fn()
                    }
                },
                {
                    provide: SuperAdminApiService,
                    useValue: { list: vi.fn().mockReturnValue(of({ data: [] })) }
                }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(ProfileComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach(() => {
        clearSession();
        TestBed.resetTestingModule();
    });

    it('detects Owner profileRole as Owner/Admin rather than downgrading to Staff', () => {
        expect(component.roleLabel()).toBe('Admin Doctor');
        expect(component.roleBadgeLabel()).toBe('Admin');
        expect(component.isAdminDoctor()).toBe(true);
    });

    it('blocks unsafe javascript: and data: document URLs during profile document download', () => {
        const createElementSpy = vi.spyOn(document, 'createElement');

        component.downloadProfileDocument({ name: 'bad.pdf', url: 'javascript:alert(1)' });
        component.downloadProfileDocument({ name: 'bad2.pdf', url: 'data:text/html,<script>alert(1)</script>' });
        expect(createElementSpy).not.toHaveBeenCalled();

        const clickSpy = vi.fn();
        const anchor = { href: '', target: '', rel: '', download: '', click: clickSpy } as unknown as HTMLAnchorElement;
        createElementSpy.mockReturnValue(anchor);
        component.downloadProfileDocument({ name: 'license.pdf', url: 'https://cdn.clinic.test/license.pdf' });

        expect(createElementSpy).toHaveBeenCalledWith('a');
        expect(anchor.href).toBe('https://cdn.clinic.test/license.pdf');
        expect(anchor.rel).toBe('noopener');
        expect(clickSpy).toHaveBeenCalled();
    });
});
