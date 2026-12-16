import { PatientModule } from './patient.module';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PatientComponent } from './patient.component';

describe('PatientComponent', () => {
  let component: PatientComponent;
  let fixture: ComponentFixture<PatientComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatientModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(PatientComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('marks missing patient information and returns to the first invalid tab', () => {
    component.activeTab = 2;
    component.onSubmit();
    expect(component.activeTab).toBe(0);
    expect(component.patientForm.get('firstName')?.touched).toBe(true);
    expect(component.patientForm.invalid).toBe(true);
  });

  it('ignores a second submission while saving', () => {
    const create = vi.spyOn(component, 'createPatient');
    component.patientForm.disable();
    component.loading = true;
    component.onSubmit();
    expect(create).not.toHaveBeenCalled();
  });

  it('retries a failed attachment without creating another patient', () => {
    const http = TestBed.inject(HttpTestingController);
    component.patientForm.patchValue({ firstName: 'Test', lastName: 'Patient', gender: 'F', phone: '5555555555' });
    component.selectedDocuments = [{ file: new File(['sample'], 'note.txt'), fileName: 'note.txt' }];
    component.bookAppointment();
    http.expectOne(req => req.method === 'POST' && req.url.endsWith('/patients')).flush({ data: { _id: 'test-id' } });
    http.expectOne(req => req.method === 'POST' && req.url.endsWith('/test-id/attachments'))
        .flush({}, { status: 503, statusText: 'Unavailable' });
    expect(component.isEdit).toBe(true);
    expect(component.appointmentDialogVisible).toBe(false);
    component.bookAppointment();
    http.expectNone(req => req.method === 'POST' && req.url.endsWith('/patients'));
    http.expectOne(req => req.method === 'POST' && req.url.endsWith('/test-id/attachments')).flush({});
    expect(component.appointmentDialogVisible).toBe(true);
    expect(component.selectedDocuments.length).toBe(0);
  });
});
