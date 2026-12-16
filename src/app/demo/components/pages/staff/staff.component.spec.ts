import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { StaffComponent } from './staff.component';
import { StaffModule } from './staff.module';

describe('StaffComponent', () => {
    let fixture: ComponentFixture<StaffComponent>;
    let component: StaffComponent;
    let http: HttpTestingController;

    const setup = async (query: Record<string, string>) => {
        await TestBed.configureTestingModule({
            imports: [StaffModule],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { queryParamMap: { get: (key: string) => query[key] ?? null } } }
                }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(StaffComponent);
        component = fixture.componentInstance;
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
    };

    afterEach(() => {
        TestBed.resetTestingModule();
    });

    it('hydrates employment and access fields when editing an existing staff member', async () => {
        await setup({ isUser: 'Staff', id: 'st-1' });
        http.expectOne(req => req.url.endsWith('/api/staff/st-1')).flush({
            data: {
                _id: 'st-1',
                firstName: 'Neha',
                lastName: 'Kulkarni',
                email: 'neha@clinic.test',
                phone: '9876543210',
                department: 'Front Desk',
                position: 'Coordinator',
                employeeId: 'EMP-42',
                employmentType: 'PT',
                employmentStatus: 'OL',
                username: 'neha.k',
                accountStatus: 'PE'
            }
        });
        http.expectOne(req => req.url.endsWith('/api/staff/st-1/attachments')).flush({ data: [] });

        expect(component.staffForm.get('employeeId')?.value).toBe('EMP-42');
        expect(component.staffForm.get('department')?.value).toBe('Front Desk');
        expect(component.staffForm.get('employmentType')?.value).toBe('PT');
        expect(component.staffForm.get('employmentStatus')?.value).toBe('OL');
        expect(component.staffForm.get('username')?.value).toBe('neha.k');
        expect(component.staffForm.get('accountStatus')?.value).toBe('PE');
    });

    it('switches to edit mode after creating a doctor so retrying failed document upload does not create a duplicate', async () => {
        await setup({ isUser: 'Doctor' });
        component.staffForm.patchValue({
            firstName: 'Arjun',
            lastName: 'Verma',
            email: 'arjun@clinic.test',
            phone: '9876543210',
            specialization: 'Orthodontics',
            registrationNumber: 'REG-901'
        });
        component.selectedDocuments = [{ file: new File(['pdf'], 'license.pdf'), fileName: 'license.pdf' }];

        component.onSubmit();
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/doctors'))
            .flush({ data: { _id: 'doc-99' } });
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/doctors/doc-99/attachments'))
            .flush({ message: 'Upload error' }, { status: 503, statusText: 'Unavailable' });

        expect(component.isEdit).toBe(true);
        expect(component.userId).toBe('doc-99');

        component.onSubmit();
        http.expectNone(req => req.method === 'POST' && req.url.endsWith('/api/doctors'));
        http.expectOne(req => req.method === 'PUT' && req.url.endsWith('/api/doctors/doc-99')).flush({ data: {} });
        http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/doctors/doc-99/attachments')).flush({ data: [] });
        http.expectOne(req => req.method === 'GET' && req.url.endsWith('/api/doctors/doc-99/attachments')).flush({ data: [] });
        expect(component.selectedDocuments.length).toBe(0);
    });

    it('accepts a staff profile photo upload on tab 1 with OT default document type before tab 3 type selection', async () => {
        await setup({ isUser: 'Staff' });
        const photo = new File(['png'], 'avatar.png', { type: 'image/png' });
        const input = { files: [photo], value: 'avatar.png' } as unknown as HTMLInputElement;

        component.onDocumentsSelected({ target: input } as unknown as Event, 'OT');

        expect(component.documentsError).toBe('');
        expect(component.selectedDocuments.length).toBe(1);
        expect(component.selectedDocuments[0].documentType).toBe('OT');
    });
});
