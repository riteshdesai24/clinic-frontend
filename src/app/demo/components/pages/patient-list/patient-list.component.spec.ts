import { PatientListModule } from './patient-list.module';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PatientListComponent } from './patient-list.component';

describe('PatientListComponent', () => {
  let component: PatientListComponent;
  let fixture: ComponentFixture<PatientListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatientListModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(PatientListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the latest search result after a pending request is cancelled', () => {
    const http = TestBed.inject(HttpTestingController);
    const first = http.expectOne(req => req.url.endsWith('/api/patients'));
    component.loadPatients(2);
    expect(first.cancelled).toBe(true);
    http.expectOne(req => req.url.endsWith('/api/patients') && req.params.get('page') === '2')
        .flush({ data: [{ firstName: 'Example', lastName: 'Patient' }], count: 11, totalPages: 2 });
    fixture.detectChanges();
    expect(component.totalRecords).toBe(11);
    expect(component.loading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Example');
  });
});
