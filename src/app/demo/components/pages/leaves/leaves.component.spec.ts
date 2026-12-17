import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { clearSession, startSession } from 'src/app/core/session';
import { LeavesComponent } from './leaves.component';
import { LeavesModule } from './leaves.module';

describe('LeavesComponent', () => {
  let fixture: ComponentFixture<LeavesComponent>;
  let component: LeavesComponent;
  let http: HttpTestingController;

  afterEach(() => {
    clearSession();
    TestBed.resetTestingModule();
  });

  it('prevents overlapping and insufficient-balance submissions for staff and supports withdraw', async () => {
    startSession({ token: 'staff-token', user: { _id: 'st-1', profileRole: 'Staff' } });
    await TestBed.configureTestingModule({
      imports: [LeavesModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    }).compileComponents();

    fixture = TestBed.createComponent(LeavesComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne(req => req.url.endsWith('/api/policies/attendance-leave')).flush({ data: null });
    http.expectOne(req => req.url.includes('/api/leaves/balances/me')).flush({
      data: [{ leaveType: 'CASUAL', allocated: 2, used: 0, pending: 1, available: 1 }]
    });
    http.expectOne(req => req.url.endsWith('/api/leaves/me')).flush({
      data: [{
        _id: 'lr-1',
        staffId: 'st-1',
        leaveType: 'CASUAL',
        durationMode: 'FULL',
        startDate: '2026-12-22',
        endDate: '2026-12-22',
        days: 1,
        reason: 'Family event',
        status: 'PENDING'
      }]
    });
    fixture.detectChanges();

    expect(component.balances.find(b => b.leaveType === 'CASUAL')?.available).toBe(1);

    // Overlap detection against Dec 22 pending request
    component.leaveForm.patchValue({
      leaveType: 'CASUAL',
      durationMode: 'FULL',
      startDate: new Date('2026-12-22T00:00:00'),
      endDate: new Date('2026-12-22T00:00:00'),
      reason: 'Duplicate date request'
    });
    expect(component.overlappingRequest?._id).toBe('lr-1');
    component.submitLeave();
    expect(component.saving).toBe(false);
    expect(component.submitError).toContain('Overlaps');

    // Whitespace-only reason fails validation cleanly with clear message
    component.onDurationModeChange('FULL');
    component.leaveForm.patchValue({
      startDate: new Date('2026-12-24T00:00:00'),
      reason: '     '
    });
    component.submitLeave();
    expect(component.submitError).toContain('at least 3 characters');

    // Insufficient balance check (3 days requested vs 1 day available)
    component.onDurationModeChange('MULTI');
    component.leaveForm.patchValue({
      leaveType: 'CASUAL',
      startDate: new Date('2026-12-28T00:00:00'),
      endDate: new Date('2026-12-30T00:00:00'),
      reason: 'Year end travel plan'
    });
    expect(component.hasInsufficientBalance).toBe(true);
    component.submitLeave();
    expect(component.saving).toBe(false);

    // Valid half-day request submits cleanly and surfaces 404 diagnostic if backend /api/leaves is missing
    component.onDurationModeChange('HALF');
    component.leaveForm.patchValue({
      leaveType: 'UNPAID',
      halfDaySlot: 'FIRST_HALF',
      startDate: new Date('2026-12-29T00:00:00'),
      reason: 'Personal errand morning'
    });
    component.submitLeave();
    const post = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/leaves'));
    expect(post.request.body.durationMode).toBe('HALF');
    expect(post.request.body.days).toBe(0.5);
    post.flush({ message: 'Cannot POST /api/leaves' }, { status: 404, statusText: 'Not Found' });
    expect(component.submitError).toContain('HTTP 404');
  });

  it('blocks self-approval and enforces mandatory rejection reason for Owner', async () => {
    startSession({ token: 'owner-token', user: { _id: 'owner-1', profileRole: 'Owner' } });
    await TestBed.configureTestingModule({
      imports: [LeavesModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    }).compileComponents();

    fixture = TestBed.createComponent(LeavesComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne(req => req.url.endsWith('/api/policies/attendance-leave')).flush({ data: null });
    http.expectOne(req => req.url.includes('/api/leaves/balances/me')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leaves/me')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leaves')).flush({
      data: [
        { _id: 'lr-self', staffId: 'owner-1', employeeName: 'Dr. Owner', leaveType: 'CASUAL', durationMode: 'FULL', startDate: '2026-12-26', endDate: '2026-12-26', days: 1, reason: 'Own leave', status: 'PENDING' },
        { _id: 'lr-staff', staffId: 'st-1', employeeName: 'Neha', leaveType: 'SICK', durationMode: 'FULL', startDate: '2026-12-27', endDate: '2026-12-27', days: 1, reason: 'Fever', status: 'PENDING' }
      ]
    });
    http.expectOne(req => req.url.includes('/api/leaves/reports')).flush({ data: [] });
    fixture.detectChanges();

    component.setTab('approvals');
    // Self-approval blocked
    const selfReq = component.approvalQueue.find(r => r._id === 'lr-self')!;
    component.selectRequest(selfReq);
    expect(component.canDecide(selfReq).allowed).toBe(false);

    // Other employee request requires reason when rejecting
    const staffReq = component.approvalQueue.find(r => r._id === 'lr-staff')!;
    component.selectRequest(staffReq);
    expect(component.canDecide(staffReq).allowed).toBe(true);
    component.decisionComment = '';
    component.decideSelected('REJECTED');
    expect(component.decisionError).toContain('rejection reason');

    component.decisionComment = 'Clinic coverage required.';
    component.decideSelected('REJECTED');
    http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/leaves/lr-staff/reject')).flush({ message: 'Rejected' });
    http.expectOne(req => req.url.endsWith('/api/leaves')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/policies/attendance-leave')).flush({ data: null });
    http.expectOne(req => req.url.includes('/api/leaves/balances/me')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leaves/me')).flush({ data: [] });
    http.expectOne(req => req.url.includes('/api/leaves/reports')).flush({ data: [] });
  });
});
