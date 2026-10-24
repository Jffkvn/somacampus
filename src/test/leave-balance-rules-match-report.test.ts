/**
 * The Staff report's "annual leave left" (private.leave_balances, proof
 * supabase/tests/report_staff_leave_rules.sql) and the HR page's balance must agree. This is the
 * proof's example run through the HR page's own rules: both give 13 days.
 */
import { describe, expect, it } from 'vitest';
import { buildEffectiveLeaveBalances } from '../modules/hr/effectiveLeaveBalances';
import type { LeaveRequest, LeaveType } from '../types/domain';

const annual = { id: 'annual', code: 'annual', name: 'Annual leave', defaultEntitlementDays: 21, isPaid: true } as LeaveType;
const req = (id: string, startDate: string, endDate: string, workingDays: number, status: LeaveRequest['status']) =>
  ({ id, leaveTypeId: 'annual', startDate, endDate, workingDays, status }) as LeaveRequest;

describe('HR leave balance and the Staff report agree', () => {
  it('default entitlement, approved and pending days, and a request crossing New Year', () => {
    const [b] = buildEffectiveLeaveBalances([annual], [], [
      req('a', '2026-03-02', '2026-03-06', 5, 'approved'),
      req('b', '2026-12-30', '2027-01-05', 5, 'approved'),
      req('c', '2026-11-10', '2026-11-10', 1, 'pending'),
    ], 2026);
    expect(b).toMatchObject({ entitledDays: 21, usedDays: 7, pendingDays: 1, availableDays: 13 });
  });
});
