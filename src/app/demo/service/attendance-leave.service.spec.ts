import {
  calculateWorkingLeaveDays,
  canDecideLeaveRequest,
  formatElapsedSeconds,
  formatMinutesToDuration,
  leavesOverlap,
  toIsoDate
} from './attendance-leave.service';
import { attendanceCapabilities, clinicGranularRole } from 'src/app/core/session';

describe('AttendanceLeaveService domain helpers & RBAC capabilities', () => {
  it('resolves the 4 clinic roles only: Owner, Owner and Doctor, Doctor, and Staff', () => {
    expect(clinicGranularRole({ role: 'Owner' })).toBe('Owner');
    expect(clinicGranularRole({ role: 'Owner and Doctor' })).toBe('Owner and Doctor');
    expect(clinicGranularRole({ role: 'Owner and Doctor' })).toBe('Owner and Doctor');
    expect(clinicGranularRole({ role: 'Doctor' })).toBe('Doctor');
    expect(clinicGranularRole({ role: 'Staff' })).toBe('Staff');
  });

  it('denies Check-In/Out for Doctor and Staff, and Leave Policy only for Owner and Owner and Doctor', () => {
    const ownerCaps = attendanceCapabilities({ _id: 'own-1', role: 'Owner' });
    expect(ownerCaps.canPunchSelf).toBe(false);
    expect(ownerCaps.canConfigurePolicies).toBe(true);
    expect(ownerCaps.canApproveLeave).toBe(true);

    const ownerDocCaps = attendanceCapabilities({ _id: 'od-1', role: 'Owner and Doctor' });
    expect(ownerDocCaps.canPunchSelf).toBe(false);
    expect(ownerDocCaps.canConfigurePolicies).toBe(true);
    expect(ownerDocCaps.canApproveLeave).toBe(true);

    const staffCaps = attendanceCapabilities({ _id: 'st-1', role: 'Staff' });
    expect(staffCaps.canPunchSelf).toBe(false);
    expect(staffCaps.canApproveLeave).toBe(false);
    expect(staffCaps.canCorrectAttendance).toBe(false);
    expect(staffCaps.canConfigurePolicies).toBe(false);

    const basicDoctor = attendanceCapabilities({ _id: 'doc-1', role: 'Doctor' });
    expect(basicDoctor.canPunchSelf).toBe(false);
    expect(basicDoctor.canApproveLeave).toBe(false);
    expect(basicDoctor.canViewTeamAttendance).toBe(false);
    expect(basicDoctor.canConfigurePolicies).toBe(false);

    const delegatedDoctor = attendanceCapabilities({
      _id: 'doc-2',
      role: 'Doctor',
      accessMatrix: {
        attendance: { report: { scope: 'anyDay' }, edit: { scope: 'sameDay' } },
        leaveManagement: { edit: { scope: 'anyDay' } }
      }
    });
    expect(delegatedDoctor.canPunchSelf).toBe(false);
    expect(delegatedDoctor.canViewTeamAttendance).toBe(false);
    expect(delegatedDoctor.canCorrectAttendance).toBe(false);
    expect(delegatedDoctor.canApproveLeave).toBe(false);
    expect(delegatedDoctor.canConfigurePolicies).toBe(false);
  });

  it('blocks self-approval regardless of Owner or Founder role', () => {
    const owner = { _id: 'owner-1', role: 'Owner' };
    const selfReq = { staffId: 'owner-1', status: 'PENDING' };
    expect(canDecideLeaveRequest(selfReq, owner)).toEqual({
      allowed: false,
      reason: 'Self-approval is not permitted. Another authorized Founder or Owner must review this request.'
    });

    const otherStaffReq = { staffId: { _id: 'st-1' }, status: 'PENDING' };
    expect(canDecideLeaveRequest(otherStaffReq, owner)).toEqual({ allowed: true });
    expect(canDecideLeaveRequest({ staffId: 'st-1', status: 'APPROVED' }, owner).allowed).toBe(false);
  });

  it('calculates working leave days excluding configured weekends and holidays', () => {
    const holidays = [
      { date: '2026-12-25', name: 'Christmas' },
      { date: '2026-12-24', name: 'Christmas Eve', isHalfDay: true }
    ];
    // Mon Dec 21 to Fri Dec 25 -> 3 full + 0.5 (Dec 24) + 0 (Dec 25) = 3.5
    expect(calculateWorkingLeaveDays('2026-12-21', '2026-12-25', 'MULTI', ['Sun'], holidays)).toBe(3.5);
    // Sunday half-day -> 0
    expect(calculateWorkingLeaveDays('2026-12-20', '2026-12-20', 'HALF', ['Sun'], holidays)).toBe(0);
    // Working weekday half-day -> 0.5
    expect(calculateWorkingLeaveDays('2026-12-21', '2026-12-21', 'HALF', ['Sun'], holidays)).toBe(0.5);
    expect(calculateWorkingLeaveDays('2026-12-25', '2026-12-21', 'MULTI', ['Sun'], holidays)).toBe(0);
  });

  it('detects overlapping leaves while allowing non-overlapping half-day slots on the same date', () => {
    expect(leavesOverlap(
      { startDate: '2026-12-22', endDate: '2026-12-24', durationMode: 'MULTI' },
      { startDate: '2026-12-23', endDate: '2026-12-23', durationMode: 'FULL' }
    )).toBe(true);

    expect(leavesOverlap(
      { startDate: '2026-12-22', endDate: '2026-12-22', durationMode: 'HALF', halfDaySlot: 'FIRST_HALF' },
      { startDate: '2026-12-22', endDate: '2026-12-22', durationMode: 'HALF', halfDaySlot: 'SECOND_HALF' }
    )).toBe(false);

    expect(leavesOverlap(
      { startDate: '2026-12-22', endDate: '2026-12-22', durationMode: 'HALF', halfDaySlot: 'FIRST_HALF' },
      { startDate: '2026-12-22', endDate: '2026-12-22', durationMode: 'HALF', halfDaySlot: 'FIRST_HALF' }
    )).toBe(true);
  });

  it('formats durations and dates cleanly', () => {
    expect(toIsoDate('2026-12-17T08:00:00Z')).toBe('2026-12-17');
    expect(formatMinutesToDuration(505)).toBe('8h 25m');
    expect(formatMinutesToDuration(null)).toBe('—');
    expect(formatElapsedSeconds(3665)).toBe('01:01:05');
  });
});
