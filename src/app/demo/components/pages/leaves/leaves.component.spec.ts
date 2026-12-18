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

  it('shows every date in a six-week month and personal leave when balances arrive first', async () => {
    startSession({ token: 'staff', user: { _id: 'st-1', role: 'Staff' } });
    await TestBed.configureTestingModule({
      imports: [LeavesModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    }).compileComponents();
    fixture = TestBed.createComponent(LeavesComponent);
    component = fixture.componentInstance;
    component.calendarMonth = new Date(2026, 7, 1);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/balances/me')).flush({ balances: { CASUAL: { total: 8, pending: 1, used: 2, remaining: 5 } } });
    http.expectOne(req => req.url.endsWith('/leaves/me') && req.params.get('page') === '1').flush({
      totalPages: 2, data: [{ _id: 'older', startDate: '2026-07-01', status: 'CANCELLED', leaveType: 'CASUAL' }]
    });
    http.expectOne(req => req.url.endsWith('/leaves/me') && req.params.get('page') === '2').flush({
      data: [{ _id: 'last', startDate: '2026-08-31', status: 'APPROVED', days: 1, leaveType: 'CASUAL' }]
    });
    http.expectOne(req => req.url.endsWith('/api/holidays')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/leave-policies')).flush({
      data: { leaveTypes: [{ code: 'CASUAL', label: 'Casual', annualAllowance: 8, allowHalfDay: false, requiresDocumentAfterDays: 1 }] }
    });
    expect(component.balances[0].allocated).toBe(8);
    expect(component.balances[0].available).toBe(5);
    expect(component.myLeaves).toHaveLength(2);
    expect(component.calendarCells.filter(cell => cell.inMonth)).toHaveLength(31);
    expect(component.calendarCells.find(cell => cell.iso === '2026-08-31')?.leaves[0]._id).toBe('last');
    expect(component.agenda.map(day => day.iso)).toEqual(['2026-08-31']);
    component.selectDay('2026-08-12');
    expect(component.agenda.map(day => day.iso)).toEqual(['2026-08-12']);
    component.selectDay('2026-08-12');
    expect(component.agenda[0].iso).toBe('2026-08-31');
    component.selectDay('2026-08-31');
    component.shiftCalendarMonth(1);
    expect(component.selectedDate).toBe('');
    expect(component.agenda).toHaveLength(0);
    component.onDurationModeChange('HALF');
    component.submitLeave();
    expect(component.submitError).toContain('duration');
    component.onDurationModeChange('MULTI');
    component.leaveForm.patchValue({ startDate: new Date(2026, 7, 24), endDate: new Date(2026, 7, 25), reason: 'Family trip' });
    component.submitLeave();
    expect(component.submitError).toContain('supporting document');
    component.selectedAttachment = new File(['example'], 'proof.pdf');
    component.submitLeave();
    const request = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/leaves'));
    expect(request.request.body.durationMode).toBe('MULTI_DAY');
    expect(request.request.body.endDate).toBe('2026-08-25');
    request.flush({ data: { _id: 'saved' } });
    const upload = http.expectOne(req => req.url.endsWith('/leaves/saved/attachments'));
    expect(upload.request.body.get('files').name).toBe('proof.pdf');
    upload.flush({}, { status: 503, statusText: 'Unavailable' });
    http.match(() => true).forEach(req => req.flush({ data: [] }));
    expect(component.saving).toBe(false);
    http.verify();
  });

  it('prevents overlapping and insufficient-balance submissions for staff', async () => {
    startSession({ token: 'staff-token', user: { _id: 'st-1', role: 'Staff' } });
    await TestBed.configureTestingModule({
      imports: [LeavesModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    }).compileComponents();

    fixture = TestBed.createComponent(LeavesComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne(req => req.url.endsWith('/api/holidays')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leave-policies')).flush({ data: null });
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
    expect(post.request.body.durationMode).toBe('HALF_DAY');
    expect(post.request.body.halfDaySession).toBe('FIRST_HALF');
    post.flush({ message: 'Cannot POST /api/leaves' }, { status: 404, statusText: 'Not Found' });
    expect(component.submitError).toContain('HTTP 404');

    component.submitLeave();
    const lost = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/api/leaves'));
    lost.error(new ProgressEvent('error'), { status: 0 });
    expect(component.historyReady).toBe(false);
    component.submitLeave();
    http.expectNone(req => req.method === 'POST');
    http.expectOne(req => req.url.endsWith('/api/holidays')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leave-policies')).flush({ data: {} });
    http.expectOne(req => req.url.endsWith('/balances/me')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/leaves/me')).flush({
      data: [{ ...lost.request.body, _id: 'saved', status: 'PENDING', billableDays: 0.5 }]
    });
    expect(component.myLeaves[0]._id).toBe('saved');
    expect(component.submitError).toBe('');
    expect(component.leaveForm.value.reason).toBe('');
    http.verify();
  });

  it('blocks self-approval and enforces mandatory rejection reason for Owner', async () => {
    startSession({ token: 'owner-token', user: { _id: 'owner-1', role: 'Owner' } });
    await TestBed.configureTestingModule({
      imports: [LeavesModule],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), MessageService]
    }).compileComponents();

    fixture = TestBed.createComponent(LeavesComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne(req => req.url.endsWith('/api/holidays')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leave-policies')).flush({ data: null });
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
    expect(component.selectedRequest?._id).toBe('lr-staff');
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
    http.expectOne(req => req.url.endsWith('/api/leaves')).flush({ data: [{ ...staffReq, status: 'REJECTED' }] });
    expect(component.selectedRequest).toBeNull();
    component.setQueueFilter('ALL');
    expect(component.selectedRequest?._id).toBe('lr-staff');
    component.setQueueFilter('PENDING');
    expect(component.selectedRequest).toBeNull();
    http.expectOne(req => req.url.endsWith('/api/holidays')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leave-policies')).flush({ data: null });
    http.expectOne(req => req.url.includes('/api/leaves/balances/me')).flush({ data: [] });
    http.expectOne(req => req.url.endsWith('/api/leaves/me')).flush({ data: [] });
    http.expectOne(req => req.url.includes('/api/leaves/reports')).flush({ data: [] });
  });
});
