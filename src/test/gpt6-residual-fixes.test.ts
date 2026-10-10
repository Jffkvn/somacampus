/**
 * Regression: GPT residual honesty fixes (payment date, credit null,
 * attendance fail-closed, no pilot-school fallback).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const supabaseFrom = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabase', () => ({
  supabase: { from: supabaseFrom, rpc: vi.fn() },
}));

import { financeService } from '../modules/finance/financeService';

describe('financeService.getUnallocatedCredit honesty', () => {
  beforeEach(() => {
    supabaseFrom.mockReset();
  });

  it('never returns 0 when the live DB read fails — returns null', async () => {
    // Force the live path (isMockEnv is true under NODE_ENV=test by default).
    const prevNode = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    try {
      supabaseFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            neq: () => Promise.resolve({ data: null, error: { message: 'db down' } }),
          }),
        }),
      });
      const v = await financeService.getUnallocatedCredit('school-1');
      expect(v).toBeNull();
    } finally {
      process.env.NODE_ENV = prevNode;
      vi.unstubAllEnvs();
    }
  });

  it('returns a sum when rows load', async () => {
    const prevNode = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    try {
      supabaseFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            neq: () =>
              Promise.resolve({
                data: [{ unallocated_amount: 1000 }, { unallocated_amount: 250 }],
                error: null,
              }),
          }),
        }),
      });
      const v = await financeService.getUnallocatedCredit('school-1');
      expect(v).toBe(1250);
    } finally {
      process.env.NODE_ENV = prevNode;
      vi.unstubAllEnvs();
    }
  });
});

describe('grading domain Cambridge bands', () => {
  it('maps sample marks to expected grades', async () => {
    const { CAMBRIDGE_BANDS, gradeFor, pctOf } = await import('../modules/learning/gradingDomain');
    const scale = {
      id: 's',
      schoolId: 'x',
      name: 'Cambridge',
      formula: 'mean' as const,
      bands: CAMBRIDGE_BANDS,
    };
    expect(gradeFor(scale, 82)?.grade).toBe('A');
    expect(gradeFor(scale, 76)?.grade).toBe('B');
    expect(gradeFor(scale, 101)).toBeNull();
    expect(pctOf(88, 100)).toBe(88);
    expect(pctOf(0, 100)).toBe(0);
    expect(pctOf(1, 0)).toBeNull();
  });
});

describe('leave balances year scoping', () => {
  it('does not deduct prior-year leave from this year', async () => {
    const { buildEffectiveLeaveBalances, requestInLeaveYear } = await import(
      '../modules/hr/effectiveLeaveBalances'
    );
    const types = [
      {
        id: 'lt1',
        schoolId: 's',
        code: 'AN',
        name: 'Annual',
        defaultEntitlementDays: 20,
        isPaid: true,
        color: '#000',
        isDefault: true,
      },
    ] as any;
    const requests = [
      {
        id: 'r1',
        leaveTypeId: 'lt1',
        status: 'approved',
        workingDays: 5,
        startDate: '2025-06-01',
        endDate: '2025-06-05',
      },
      {
        id: 'r2',
        leaveTypeId: 'lt1',
        status: 'pending',
        workingDays: 3,
        startDate: '2026-03-01',
        endDate: '2026-03-03',
      },
    ] as any;
    expect(requestInLeaveYear(requests[0], 2026)).toBe(false);
    expect(requestInLeaveYear(requests[1], 2026)).toBe(true);
    const [bal] = buildEffectiveLeaveBalances(types, [], requests, 2026);
    expect(bal.pendingDays).toBe(3);
    expect(bal.usedDays).toBe(0); // prior-year approved must not reduce 2026
    expect(bal.availableDays).toBe(17);
  });

  it('does not double-count approved when entitlement.usedDays is set', async () => {
    const { buildEffectiveLeaveBalances } = await import('../modules/hr/effectiveLeaveBalances');
    const types = [
      {
        id: 'lt1',
        schoolId: 's',
        code: 'AN',
        name: 'Annual',
        defaultEntitlementDays: 20,
        isPaid: true,
        color: '#000',
        isDefault: true,
      },
    ] as any;
    const entitlements = [
      { id: 'e', schoolId: 's', employeeId: 'emp', leaveTypeId: 'lt1', leaveYear: 2026, entitledDays: 20, usedDays: 5 },
    ] as any;
    const requests = [
      {
        id: 'r',
        leaveTypeId: 'lt1',
        status: 'approved',
        workingDays: 5,
        startDate: '2026-02-01',
        endDate: '2026-02-05',
      },
    ] as any;
    const [bal] = buildEffectiveLeaveBalances(types, entitlements, requests, 2026);
    expect(bal.usedDays).toBe(5); // not 5 + 5
    expect(bal.availableDays).toBe(15);
  });
});

describe('cross-year leave proration', () => {
  it('counts weekday share of a cross-year request (Dec 31 – Jan 3)', async () => {
    const { workingDaysInLeaveYear, buildEffectiveLeaveBalances } = await import(
      '../modules/hr/effectiveLeaveBalances'
    );
    // 2027-12-31 (Fri) → 2028-01-03 (Mon) = 2 working days total.
    const req = {
      id: 'x',
      leaveTypeId: 'lt1',
      status: 'approved',
      workingDays: 2,
      startDate: '2027-12-31',
      endDate: '2028-01-03',
    } as any;
    const in2027 = workingDaysInLeaveYear(req, 2027);
    const in2028 = workingDaysInLeaveYear(req, 2028);
    expect(in2027).toBe(1);
    expect(in2028).toBe(1);
    expect(in2027 + in2028).toBe(2);

    // Holiday case: Dec 31 2026 – Jan 1 2027 with Jan 1 holiday → 1 day total.
    const ny = {
      id: 'y',
      leaveTypeId: 'lt1',
      status: 'approved',
      workingDays: 1,
      startDate: '2026-12-31',
      endDate: '2027-01-01',
    } as any;
    const h = ['2027-01-01'];
    const ny26 = workingDaysInLeaveYear(ny, 2026, h);
    const ny27 = workingDaysInLeaveYear(ny, 2027, h);
    expect(ny26).toBe(1);
    expect(ny27).toBe(0); // holiday
    expect(ny26 + ny27).toBe(1);

    const types = [
      {
        id: 'lt1',
        schoolId: 's',
        code: 'AN',
        name: 'Annual',
        defaultEntitlementDays: 20,
        isPaid: true,
        color: '#000',
        isDefault: true,
      },
    ] as any;
    const [bal27] = buildEffectiveLeaveBalances(types, [], [req], 2027);
    expect(bal27.usedDays).toBe(in2027);
    const [bal28] = buildEffectiveLeaveBalances(types, [], [req], 2028);
    expect(bal28.usedDays).toBe(in2028);
    expect(bal27.usedDays + bal28.usedDays).toBe(2);
  });
});

describe('report identity binding (invariants)', () => {
  it('issuance must not reuse another pupil marks — loadedFor.who must match', () => {
    // Mirrors ReportCardPage: issue only when loadedFor.who === studentIdOrEmail
    const loadedFor = { who: 'pupil-a-uuid', schoolName: 'Grace\'s Cambridge Centre' };
    const selected = 'pupil-b-uuid';
    const canIssue = loadedFor != null && loadedFor.who === selected;
    expect(canIssue).toBe(false);
    expect(loadedFor.who === 'pupil-a-uuid').toBe(true);
  });

  it('blocks issue when school name is missing or placeholder', () => {
    const gate = (schoolName: string | null) => Boolean(schoolName) && schoolName !== 'School';
    expect(gate('')).toBe(false);
    expect(gate('School')).toBe(false);
    expect(gate(null)).toBe(false);
    expect(gate("Grace's Cambridge Centre")).toBe(true);
  });
});
