/**
 * The cockpit's "Money this term" card reads the same figures as the Money report (report_money),
 * with no invented splits, and fails closed on a database error.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabase', () => ({ supabase: { rpc } }));

import { moneyMovementService } from '../modules/finance/moneyMovementService';

const money = {
  term: { id: 't1', name: 'Term 1', start: '2026-09-01', end: '2026-12-18' },
  terms: [], pupils: 25, expected: 25_550_000, received: 3_600_000, owed: 21_950_000, pupilsOwing: 22,
  rate: 14.1, previousRate: null, notMatched: 1_650_000, byClass: [], owing: [],
  spending: { payroll: 10_670_000, expenses: 380_000, receivedMinusSpent: -7_450_000 },
};

describe('Institutional Money Movement', () => {
  beforeEach(() => rpc.mockReset());

  it('uses the Money report figures for the current term', async () => {
    rpc.mockResolvedValue({ data: money, error: null });
    const picture = await moneyMovementService.getInstitutionalMoneyPicture('school-1');
    expect(rpc).toHaveBeenCalledWith('report_money', { p_school_id: 'school-1', p_term_id: null });
    expect(picture).toEqual({
      termName: 'Term 1',
      moneyIn: { totalCollected: 3_600_000 },
      moneyOut: { staffPayroll: 10_670_000, schoolOperations: 380_000, totalExpenditure: 11_050_000 },
      netOperationalMovement: -7_450_000,
      totalAssessedCharges: 25_550_000,
      outstandingStudentCharges: 21_950_000,
      collectionRatePercentage: 14.1,
    });
  });

  it('gives nothing when the school has no terms', async () => {
    rpc.mockResolvedValue({ data: { term: null, terms: [] }, error: null });
    expect(await moneyMovementService.getInstitutionalMoneyPicture('school-1')).toBeNull();
  });

  it('throws on a database error instead of showing zeros', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Only the principal, the school office or the bursar can see the money report.' } });
    await expect(moneyMovementService.getInstitutionalMoneyPicture('school-1')).rejects.toThrow('Only the principal');
  });
});
