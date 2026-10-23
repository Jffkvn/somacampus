/**
 * Institutional Money Movement Service: the school cockpit's "Money this term" card.
 *
 * Reads the same database figures as the Money report (report_money), so the two always agree:
 * fees received, collection rate and still owed from the term's fee accounts; staff pay from
 * approved or finalised payroll in the term's dates; expenses recorded for the term.
 * Fails closed: a database error is thrown, never turned into zeros.
 *
 * Deliberately framed as operational cash flow, not general ledger accounting net profit.
 */

import { InstitutionalMoneyPicture } from '../../types/domain';
import { schoolReportsService } from '../schoolReports/schoolReportsService';

export const moneyMovementService = {
  async getInstitutionalMoneyPicture(schoolId: string): Promise<InstitutionalMoneyPicture | null> {
    const m = await schoolReportsService.getMoney(schoolId);
    if (!m.term) return null;
    const totalExpenditure = m.spending.payroll + m.spending.expenses;
    return {
      termName: m.term.name,
      moneyIn: { totalCollected: m.received },
      moneyOut: {
        staffPayroll: m.spending.payroll,
        schoolOperations: m.spending.expenses,
        totalExpenditure,
      },
      netOperationalMovement: m.received - totalExpenditure,
      totalAssessedCharges: m.expected,
      outstandingStudentCharges: m.owed,
      collectionRatePercentage: m.rate ?? 0,
    };
  },
};
