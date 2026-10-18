/**
 * Native School Payroll Service — SomaCampus Phase 7
 *
 * Implements:
 * 1. Independent Payroll Calendar management (payroll_periods)
 * 2. Native Payroll Runs with 5-state lifecycle:
 *    DRAFT -> CALCULATED -> UNDER_REVIEW -> APPROVED -> FINALIZED
 * 3. Line item computation via authoritative single-writer buildPayrollItem()
 * 4. Statutory Export file generation (URA PAYE CSV, NSSF returns, Bank EFT, MTN Mobile Money)
 * 5. Self-service payslip retrieval for individual staff
 */

import { supabase } from '../../lib/supabase';
import { writeFinancialAudit } from '../../lib/financialAudit';
import {
  PayrollPeriod,
  SchoolPayrollRun,
  SchoolPayrollItem,
  EmployeePayrollProfile,
  PayrollRunStatus,
  PayrollTaxBand,
} from '../../types/domain';
import { computePayrollItem, ItemComputationContext } from './payrollItem';
import { UG_PAYE_BANDS_2026 } from './calculations';
import { payrollFixtureStore } from './fixtures/payrollFixtures';

const isMockEnv = (): boolean =>
  process.env.NODE_ENV === 'test' ||
  !import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
  import.meta.env.VITE_SUPABASE_URL.includes('mock');

// D4-review: bands origin. The compute NEVER read payroll_tax_configurations
// before this change — figures always came from the UG_PAYE_BANDS_2026 code
// constants. resolveEffectiveTaxConfig() now prefers the school's config row,
// then the national baseline (school_id IS NULL), then the constants, and the
// resolved row id + band JSON are frozen into every snapshot.
export interface EffectiveTaxConfig {
  id: string | null;
  bands: PayrollTaxBand[];
  statutoryVersion: string;
  surchargeThreshold: number;
  surchargeRate: number;
  settings: {
    paye_bands: PayrollTaxBand[];
    nssf_employee_rate: number;
    nssf_employer_rate: number;
    overtime_multiplier: number;
    standard_monthly_hours: number;
    wht_rate: number;
  };
}

const STATUTORY_FALLBACK: EffectiveTaxConfig = {
  id: null,
  bands: UG_PAYE_BANDS_2026,
  statutoryVersion: '2026.1',
  surchargeThreshold: 10000000,
  surchargeRate: 0.1,
  settings: {
    paye_bands: UG_PAYE_BANDS_2026,
    nssf_employee_rate: 5,
    nssf_employer_rate: 10,
    overtime_multiplier: 1.5,
    standard_monthly_hours: 173.33,
    wht_rate: 6,
  },
};

function toEffectiveTaxConfig(row: any): EffectiveTaxConfig {
  // DB stores decimal-scale rates (0.05/0.10/0.06); the engine consumes
  // percent-scale settings (5/10/6) — map without touching engine semantics.
  const bands = (row.paye_bands as PayrollTaxBand[]) || UG_PAYE_BANDS_2026;
  return {
    id: row.id || null,
    bands,
    statutoryVersion: '2026.1',
    surchargeThreshold: Number(row.surcharge_threshold ?? 10000000),
    surchargeRate: Number(row.surcharge_rate ?? 0.1),
    settings: {
      paye_bands: bands,
      nssf_employee_rate: Number(row.nssf_employee_rate ?? 0.05) * 100,
      nssf_employer_rate: Number(row.nssf_employer_rate ?? 0.1) * 100,
      overtime_multiplier: Number(row.overtime_multiplier ?? 1.5),
      standard_monthly_hours: Number(row.standard_monthly_hours ?? 173.33),
      wht_rate: Number(row.default_wht_rate ?? 0.06) * 100,
    },
  };
}

export async function resolveEffectiveTaxConfig(schoolId: string): Promise<EffectiveTaxConfig> {
  try {
    const { data: schoolRows, error: schoolError } = await supabase
      .from('payroll_tax_configurations')
      .select('*')
      .eq('school_id', schoolId)
      .order('effective_from', { ascending: false })
      .limit(1);
    if (!schoolError && schoolRows && schoolRows.length > 0) {
      return toEffectiveTaxConfig(schoolRows[0]);
    }
    const { data: baseRows, error: baseError } = await supabase
      .from('payroll_tax_configurations')
      .select('*')
      .is('school_id', null)
      .order('effective_from', { ascending: false })
      .limit(1);
    if (!baseError && baseRows && baseRows.length > 0) {
      return toEffectiveTaxConfig(baseRows[0]);
    }
  } catch {
    // Fall through to statutory constants — never fail a run on config read.
  }
  return STATUTORY_FALLBACK;
}

function toComputationContext(tax: EffectiveTaxConfig): ItemComputationContext {
  return {
    settings: tax.settings,
    statutoryVersion: tax.statutoryVersion,
    taxConfigurationId: tax.id,
    payeBands: tax.bands,
    surchargeThreshold: tax.surchargeThreshold,
    surchargeRate: tax.surchargeRate,
  };
}

// Mock/local path has no DB config row: compute under the statutory constants.
const MOCK_COMPUTATION_CONTEXT: ItemComputationContext = toComputationContext(STATUTORY_FALLBACK);

// M3: pick the effective-dated profile per employee from the fetched rows.
// The query already constrains effective_from <= period and orders
// most-recent first; this keeps the first row per employee whose
// effective_to is open or still covers the period. An employee whose rows
// are ALL expired keeps the latest row (pay rather than silently drop).
export function selectEffectiveProfiles(rows: any[], periodEnd: string | null): any[] {
  const byEmployee = new Map<string, any[]>();
  for (const r of rows) {
    const key = String(r.employee_id);
    if (!byEmployee.has(key)) byEmployee.set(key, []);
    byEmployee.get(key)!.push(r);
  }
  const picked: any[] = [];
  for (const group of byEmployee.values()) {
    const sorted = [...group].sort((a, b) =>
      String(b.effective_from || '').localeCompare(String(a.effective_from || ''))
    );
    const inEffect = periodEnd
      ? sorted.find((r) => !r.effective_to || String(r.effective_to) >= periodEnd)
      : sorted[0];
    picked.push(inEffect ?? sorted[0]);
  }
  return picked.filter(Boolean);
}

/**
 * Maps raw database response from school_payroll_items (joined with employee and run)
 * into a typed domain SchoolPayrollItem with authoritative employee recipient name and job title.
 */
export function mapDbPayrollItem(item: any): SchoolPayrollItem {
  const firstName = item.employee?.person?.first_name || '';
  const lastName = item.employee?.person?.last_name || '';
  const resolvedName = `${firstName} ${lastName}`.trim();
  return {
    id: item.id,
    schoolId: item.school_id,
    payrollRunId: item.payroll_run_id,
    employeeId: item.employee_id,
    employeeName: resolvedName || item.employee_name || 'Staff Member',
    jobTitle: item.employee?.role || item.job_title,
    grossSalary: Number(item.gross_salary || 0),
    overtimeHours: Number(item.overtime_hours || 0),
    overtimeAmount: Number(item.overtime_amount || 0),
    allowances: Number(item.allowances || 0),
    otherDeductions: Number(item.other_deductions || 0),
    paye: Number(item.paye || 0),
    nssfEmployee: Number(item.nssf_employee || 0),
    nssfEmployer: Number(item.nssf_employer || 0),
    whtAmount: Number(item.wht_amount || 0),
    advanceDeduction: Number(item.advance_deduction || 0),
    unpaidLeaveDeduction: Number(item.unpaid_leave_deduction || 0),
    outstandingDeductions: Number(item.outstanding_deductions || 0),
    netPay: Number(item.net_pay || 0),
    employeeType: item.employee_type,
    pctMonthWorked: Number(item.pct_month_worked || 1),
    calculationSnapshot: item.calculation_snapshot,
    createdAt: item.created_at,
    runStatus: item.run?.status,
    periodLabel: item.run?.period?.label,
    periodMonth: item.run?.period?.period_month,
  };
}

/** "First Last" for the person who prepared, approved or locked a payroll run. */
function signerName(p: any): string | null {
  const one = Array.isArray(p) ? p[0] : p;
  const name = [one?.first_name, one?.last_name].filter(Boolean).join(' ');
  return name || null;
}

export const payrollService = {
  /**
   * Fetch all payroll periods for a school
   */
  async getPayrollPeriods(schoolId: string): Promise<PayrollPeriod[]> {
    if (isMockEnv()) {
      return [...payrollFixtureStore.periods].sort((a, b) => b.periodMonth.localeCompare(a.periodMonth));
    }
    try {
      const { data, error } = await supabase
        .from('payroll_periods')
        .select('*')
        .eq('school_id', schoolId)
        .order('period_month', { ascending: false });
      if (error) throw error;
      return (data || []).map((r: any) => ({
        id: r.id,
        schoolId: r.school_id,
        periodStart: r.period_start,
        periodEnd: r.period_end,
        periodMonth: r.period_month,
        label: r.label,
        isClosed: r.is_closed,
        createdAt: r.created_at,
      }));
    } catch (err) {
      throw new Error('Failed to fetch payroll periods', { cause: err });
    }
  },

  /**
   * Create a new payroll period (e.g. '2026-10')
   */
  async createPayrollPeriod(schoolId: string, periodMonth: string, label: string): Promise<PayrollPeriod> {
    const [year, month] = periodMonth.split('-').map(Number);
    const startDate = `${periodMonth}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${periodMonth}-${String(lastDay).padStart(2, '0')}`;

    if (isMockEnv()) {
      const newPeriod: PayrollPeriod = {
        id: `period-${periodMonth}`,
        schoolId,
        periodStart: startDate,
        periodEnd: endDate,
        periodMonth,
        label,
        isClosed: false,
        createdAt: new Date().toISOString(),
      };
      payrollFixtureStore.periods.unshift(newPeriod);
      return newPeriod;
    }

    const { data, error } = await supabase
      .from('payroll_periods')
      .insert({
        school_id: schoolId,
        period_start: startDate,
        period_end: endDate,
        period_month: periodMonth,
        label,
      })
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      schoolId: data.school_id,
      periodStart: data.period_start,
      periodEnd: data.period_end,
      periodMonth: data.period_month,
      label: data.label,
      isClosed: data.is_closed,
      createdAt: data.created_at,
    };
  },

  /**
   * Fetch all payroll runs for a school or specific period
   */
  async getPayrollRuns(schoolId: string, periodId?: string): Promise<SchoolPayrollRun[]> {
    if (isMockEnv()) {
      let filtered = [...payrollFixtureStore.runs];
      if (periodId) filtered = filtered.filter((r) => r.periodId === periodId);
      return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    try {
      let query = supabase
        .from('school_payroll_runs')
        .select(`
          *,
          period:payroll_periods(label, period_month),
          creator:people!school_payroll_runs_created_by_fkey(first_name, last_name),
          approver:people!school_payroll_runs_approved_by_fkey(first_name, last_name),
          finalizer:people!school_payroll_runs_finalized_by_fkey(first_name, last_name)
        `)
        .eq('school_id', schoolId)
        .order('created_at', { ascending: false });

      if (periodId) query = query.eq('period_id', periodId);

      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map((r: any) => ({
        id: r.id,
        schoolId: r.school_id,
        periodId: r.period_id,
        periodMonth: r.period?.period_month || '',
        periodLabel: r.period?.label || '',
        runNumber: r.run_number,
        runType: r.run_type,
        status: r.status,
        calculationSettings: r.calculation_settings || {},
        totalGross: Number(r.total_gross || 0),
        totalPaye: Number(r.total_paye || 0),
        totalNssfEmployee: Number(r.total_nssf_employee || 0),
        totalNssfEmployer: Number(r.total_nssf_employer || 0),
        totalWht: Number(r.total_wht || 0),
        totalDeductions: Number(r.total_deductions || 0),
        totalNet: Number(r.total_net || 0),
        createdBy: signerName(r.creator),
        approvedBy: signerName(r.approver),
        approvedAt: r.approved_at ?? null,
        finalizedBy: signerName(r.finalizer),
        finalizedAt: r.finalized_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    } catch (err) {
      throw new Error('Failed to fetch payroll runs', { cause: err });
    }
  },

  /**
   * Fetch a single payroll run with its items
   */
  async getPayrollRunDetails(runId: string): Promise<{ run: SchoolPayrollRun; items: SchoolPayrollItem[] } | null> {
    if (isMockEnv()) {
      const run = payrollFixtureStore.runs.find((r) => r.id === runId) || payrollFixtureStore.runs[0];
      const items = payrollFixtureStore.items[run.id] || payrollFixtureStore.items['run-2026-09'] || [];
      return { run, items };
    }
    try {
      const { data: runData, error: runError } = await supabase
        .from('school_payroll_runs')
        .select(`
          *,
          period:payroll_periods(label, period_month),
          creator:people!school_payroll_runs_created_by_fkey(first_name, last_name),
          approver:people!school_payroll_runs_approved_by_fkey(first_name, last_name),
          finalizer:people!school_payroll_runs_finalized_by_fkey(first_name, last_name)
        `)
        .eq('id', runId)
        .single();
      if (runError) throw runError;

      const { data: itemsData, error: itemsError } = await supabase
        .from('school_payroll_items')
        .select(`
          *,
          employee:employees(
            role,
            person:people(first_name, last_name)
          )
        `)
        .eq('payroll_run_id', runId);
      if (itemsError) throw itemsError;

      const run: SchoolPayrollRun = {
        id: runData.id,
        schoolId: runData.school_id,
        periodId: runData.period_id,
        periodMonth: runData.period?.period_month || '',
        periodLabel: runData.period?.label || '',
        runNumber: runData.run_number,
        runType: runData.run_type,
        status: runData.status,
        calculationSettings: runData.calculation_settings || {},
        totalGross: Number(runData.total_gross || 0),
        totalPaye: Number(runData.total_paye || 0),
        totalNssfEmployee: Number(runData.total_nssf_employee || 0),
        totalNssfEmployer: Number(runData.total_nssf_employer || 0),
        totalWht: Number(runData.total_wht || 0),
        totalDeductions: Number(runData.total_deductions || 0),
        totalNet: Number(runData.total_net || 0),
        createdBy: signerName(runData.creator),
        approvedBy: signerName(runData.approver),
        approvedAt: runData.approved_at ?? null,
        finalizedBy: signerName(runData.finalizer),
        finalizedAt: runData.finalized_at,
        createdAt: runData.created_at,
        updatedAt: runData.updated_at,
      };

      const items: SchoolPayrollItem[] = (itemsData || []).map((item: any) => {
        const firstName = item.employee?.person?.first_name || '';
        const lastName = item.employee?.person?.last_name || '';
        return {
          id: item.id,
          schoolId: item.school_id,
          payrollRunId: item.payroll_run_id,
          employeeId: item.employee_id,
          employeeName: `${firstName} ${lastName}`.trim() || 'Staff Member',
          jobTitle: item.employee?.role,
          grossSalary: Number(item.gross_salary || 0),
          overtimeHours: Number(item.overtime_hours || 0),
          overtimeAmount: Number(item.overtime_amount || 0),
          allowances: Number(item.allowances || 0),
          otherDeductions: Number(item.other_deductions || 0),
          paye: Number(item.paye || 0),
          nssfEmployee: Number(item.nssf_employee || 0),
          nssfEmployer: Number(item.nssf_employer || 0),
          whtAmount: Number(item.wht_amount || 0),
          advanceDeduction: Number(item.advance_deduction || 0),
          unpaidLeaveDeduction: Number(item.unpaid_leave_deduction || 0),
          outstandingDeductions: Number(item.outstanding_deductions || 0),
          netPay: Number(item.net_pay || 0),
          employeeType: item.employee_type,
          pctMonthWorked: Number(item.pct_month_worked || 100),
          // D4: stored snapshot is authoritative at render — never re-read
          // live employee_payroll_profiles / payroll_tax_configurations here.
          calculationSnapshot: item.calculation_snapshot || null,
          createdAt: item.created_at,
        };
      });

      return { run, items };
    } catch (err: any) {
      // NO_DATA (unknown run id) resolves to null; DATABASE_ERROR must throw.
      if (err?.code === 'PGRST116') return null;
      throw new Error('Failed to fetch payroll run details', { cause: err });
    }
  },

  /**
   * Preview eligible employee profiles for a given period before creating a run.
   */
  async getEligibleProfilesPreview(
    schoolId: string,
    periodId: string,
  ): Promise<{ count: number; estimatedBaseSalary: number; employeeNames: string[] }> {
    if (isMockEnv()) {
      const count = payrollFixtureStore.profiles.length;
      const estimatedBaseSalary = payrollFixtureStore.profiles.reduce((s, p) => s + (p.baseSalary || 0), 0);
      return { count, estimatedBaseSalary, employeeNames: payrollFixtureStore.profiles.map((p) => p.employeeName || 'Staff Member') };
    }

    try {
      let periodEnd: string | null = null;
      const { data: periodRow } = await supabase
        .from('payroll_periods')
        .select('period_end')
        .eq('id', periodId)
        .maybeSingle();
      periodEnd = (periodRow as any)?.period_end ?? null;

      let query = supabase
        .from('employee_payroll_profiles')
        .select(`
          employee_id,
          base_salary,
          effective_from,
          effective_to,
          employee:employees(
            id,
            status,
            person:people(first_name, last_name)
          )
        `)
        .eq('school_id', schoolId);

      if (periodEnd) {
        query = query.lte('effective_from', periodEnd).order('effective_from', { ascending: false });
      }

      const { data, error } = await query;
      if (error) throw error;

      const activeRows = (data || []).filter((r: any) => !r.employee || r.employee.status === 'active');
      const effective = selectEffectiveProfiles(activeRows, periodEnd);
      const total = effective.reduce((s: number, p: any) => s + Number(p.base_salary || 0), 0);
      const names = effective.map((p: any) => {
        const person = p.employee?.person;
        return person ? `${person.first_name} ${person.last_name}` : 'Staff Member';
      });

      return {
        count: effective.length,
        estimatedBaseSalary: total,
        employeeNames: names,
      };
    } catch (err) {
      console.warn('Failed to fetch eligible profiles preview', err);
      return { count: 0, estimatedBaseSalary: 0, employeeNames: [] };
    }
  },

  /**
   * Create a new draft run for a period and compute items using buildPayrollItem
   */
  async createAndCalculateDraftRun(schoolId: string, periodId: string): Promise<SchoolPayrollRun> {
    if (isMockEnv()) {
      const period = payrollFixtureStore.periods.find((p) => p.id === periodId) || payrollFixtureStore.periods[1];
      const runId = `run-${period.periodMonth}-${Date.now()}`;
      
      let totalGross = 0;
      let totalPaye = 0;
      let totalNssfEmp = 0;
      let totalNssfEmpr = 0;
      let totalNet = 0;

      const items: SchoolPayrollItem[] = payrollFixtureStore.profiles.map((p) => {
        const { computed, snapshot } = computePayrollItem(
          {
            baseSalary: p.baseSalary,
            taxTreatment: p.taxTreatment,
            customWhtRate: p.customWhtRate ?? null,
            customOvertimeRate: p.customOvertimeRate ?? null,
          },
          MOCK_COMPUTATION_CONTEXT,
        );

        totalGross += computed.gross_salary;
        totalPaye += computed.paye;
        totalNssfEmp += computed.nssf_employee;
        totalNssfEmpr += computed.nssf_employer;
        totalNet += computed.net_pay;

        return {
          id: `item-${p.employeeId}-${runId}`,
          schoolId,
          payrollRunId: runId,
          employeeId: p.employeeId,
          employeeName: p.employeeName || 'Staff Member',
          jobTitle: p.jobTitle,
          grossSalary: computed.gross_salary,
          overtimeHours: computed.overtime_hours,
          overtimeAmount: computed.overtime_amount,
          allowances: computed.allowances,
          otherDeductions: computed.other_deductions,
          paye: computed.paye,
          nssfEmployee: computed.nssf_employee,
          nssfEmployer: computed.nssf_employer,
          whtAmount: computed.wht_amount,
          advanceDeduction: computed.advance_deduction,
          unpaidLeaveDeduction: computed.unpaid_leave_deduction,
          outstandingDeductions: computed.outstanding_deductions,
          netPay: computed.net_pay,
          employeeType: computed.employee_type,
          pctMonthWorked: computed.pct_month_worked,
          calculationSnapshot: snapshot,
          createdAt: new Date().toISOString(),
        };
      });

      const newRun: SchoolPayrollRun = {
        id: runId,
        schoolId,
        periodId,
        periodMonth: period.periodMonth,
        periodLabel: period.label,
        runNumber: 1,
        runType: 'regular',
        status: 'calculated',
        calculationSettings: {
          statutoryVersion: MOCK_COMPUTATION_CONTEXT.statutoryVersion,
          taxConfigurationId: MOCK_COMPUTATION_CONTEXT.taxConfigurationId,
          payeBands: MOCK_COMPUTATION_CONTEXT.payeBands,
        },
        totalGross,
        totalPaye,
        totalNssfEmployee: totalNssfEmp,
        totalNssfEmployer: totalNssfEmpr,
        totalWht: 0,
        totalDeductions: totalPaye + totalNssfEmp,
        totalNet,
        itemsCount: items.length,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      payrollFixtureStore.runs.unshift(newRun);
      payrollFixtureStore.items[runId] = items;
      return newRun;
    }

    // Live Supabase implementation: resolve the effective statutory config,
    // compute every item via the single-writer composer, then persist the run
    // row AND its item rows (figures + frozen calculation_snapshot) together.
    // D4-review: previously only the run row was inserted — items (and their
    // snapshots) were never persisted on the live path.
    const taxConfig = await resolveEffectiveTaxConfig(schoolId);
    const ctx = toComputationContext(taxConfig);

    // 0. Idempotency guard: prevent creating duplicate active draft runs for the same period
    const { data: existingRuns } = await supabase
      .from('school_payroll_runs')
      .select('id, status, run_number')
      .eq('school_id', schoolId)
      .eq('period_id', periodId);
    if (Array.isArray(existingRuns) && existingRuns.length > 0) {
      const activeExisting = existingRuns.filter((r: any) => r && r.status && r.status !== 'cancelled');
      if (activeExisting.length > 0) {
        throw new Error(`A payroll run already exists for this period (#${activeExisting[0].run_number} - ${activeExisting[0].status.toUpperCase()}). Duplicate runs for the same period are prevented.`);
      }
    }

    // M3: effective-dated profile selection. Multiple rows per employee
    // (historical + current) are expected; mapping every row would emit
    // duplicate (payroll_run_id, employee_id) item rows and violate the
    // UNIQUE(payroll_run_id, employee_id) constraint. Resolve the period end
    // first, constrain effective_from <= period with most-recent-first
    // ordering in the query, then keep the first surviving row per employee.
    let periodEnd: string | null = null;
    try {
      const { data: periodRow } = await supabase
        .from('payroll_periods')
        .select('period_end')
        .eq('id', periodId)
        .maybeSingle();
      periodEnd = (periodRow as any)?.period_end ?? null;
    } catch {
      // Best-effort only: fall through to unfiltered + latest-per-employee.
    }

    let profileQuery = supabase
      .from('employee_payroll_profiles')
      .select('*')
      .eq('school_id', schoolId);
    if (periodEnd) {
      profileQuery = profileQuery
        .lte('effective_from', periodEnd)
        .order('effective_from', { ascending: false });
    }
    const { data: profileRows, error: profilesError } = await profileQuery;
    if (profilesError) throw profilesError;

    const effectiveProfiles = selectEffectiveProfiles((profileRows || []) as any[], periodEnd);

    // Refuse 0-staff runs: an empty payroll run indicates a period/profile date mismatch
    if (effectiveProfiles.length === 0) {
      throw new Error('Cannot create payroll run: 0 eligible employee payroll profiles found for this period. Please verify that active staff have compensation profiles covering this period.');
    }

    const computed = effectiveProfiles.map((p: any) =>
      computePayrollItem(
        {
          baseSalary: Number(p.base_salary || 0),
          taxTreatment: (p.tax_treatment as SchoolPayrollItem['employeeType']) || 'local',
          customWhtRate: p.custom_wht_rate != null ? Number(p.custom_wht_rate) : null,
          customOvertimeRate: p.custom_overtime_rate != null ? Number(p.custom_overtime_rate) : null,
        },
        ctx,
      ),
    );

    let totalGross = 0;
    let totalPaye = 0;
    let totalNssfEmp = 0;
    let totalNssfEmpr = 0;
    let totalWht = 0;
    let totalNet = 0;
    for (const { computed: c } of computed) {
      totalGross += c.gross_salary + c.overtime_amount + c.allowances;
      totalPaye += c.paye;
      totalNssfEmp += c.nssf_employee;
      totalNssfEmpr += c.nssf_employer;
      totalWht += c.wht_amount;
      totalNet += c.net_pay;
    }

    const { data: runData, error: runError } = await supabase
      .from('school_payroll_runs')
      .insert({
        school_id: schoolId,
        period_id: periodId,
        tax_configuration_id: taxConfig.id,
        status: 'calculated',
        calculation_settings: {
          statutoryVersion: taxConfig.statutoryVersion,
          taxConfigurationId: taxConfig.id,
          payeBands: taxConfig.bands,
        },
        total_gross: totalGross,
        total_paye: totalPaye,
        total_nssf_employee: totalNssfEmp,
        total_nssf_employer: totalNssfEmpr,
        total_wht: totalWht,
        total_deductions: totalPaye + totalNssfEmp + totalWht,
        total_net: totalNet,
      })
      .select()
      .single();
    if (runError) throw runError;

    if (computed.length > 0) {      const itemRows = computed.map(({ computed: c, snapshot }, idx) => {
        const p: any = effectiveProfiles[idx];
        return {
          school_id: schoolId,
          payroll_run_id: runData.id,
          employee_id: p.employee_id,
          gross_salary: c.gross_salary,
          overtime_hours: c.overtime_hours,
          overtime_amount: c.overtime_amount,
          allowances: c.allowances,
          other_deductions: c.other_deductions,
          paye: c.paye,
          nssf_employee: c.nssf_employee,
          nssf_employer: c.nssf_employer,
          wht_amount: c.wht_amount,
          advance_deduction: c.advance_deduction,
          unpaid_leave_deduction: c.unpaid_leave_deduction,
          outstanding_deductions: c.outstanding_deductions,
          net_pay: c.net_pay,
          employee_type: c.employee_type,
          pct_month_worked: c.pct_month_worked,
          calculation_snapshot: snapshot,
        };
      });
      const { error: itemsError } = await supabase
        .from('school_payroll_items')
        .insert(itemRows);
      if (itemsError) throw itemsError;
    }

    await writeFinancialAudit({
      schoolId,
      entityType: 'payroll_run',
      entityId: (runData as any)?.id ?? periodId,
      action: 'create',
      reason: `createAndCalculateDraftRun ${periodId}`,
      previousData: null,
      newData: runData,
    });
    return runData;
  },

  /**
   * Advance a payroll run through its explicit lifecycle
   */
  async updateRunStatus(runId: string, nextStatus: PayrollRunStatus): Promise<boolean> {
    if (isMockEnv()) {
      const run = payrollFixtureStore.runs.find((r) => r.id === runId);
      if (!run) return false;
      if (
        (run.status === 'approved' || run.status === 'finalized') &&
        (nextStatus === 'draft' || nextStatus === 'calculated')
      ) {
        throw new Error(
          'An approved or finalized payroll run cannot be returned to draft. Historical records are immutable.'
        );
      }
      run.status = nextStatus;
      if (nextStatus === 'finalized') {
        run.finalizedAt = new Date().toISOString();
      }
      return true;
    }
    // Live: mirror DB guard guard_payroll_run_status before mutating.
    // Retain the fetched row so the audit uses the authoritative school_id
    // and previous status (never the update payload / defaults).
    let currentSchoolId: string | null = null;
    let previousStatus: string | null = null;
    try {
      const { data: current, error: fetchError } = await supabase
        .from('school_payroll_runs')
        .select('status,school_id')
        .eq('id', runId)
        .single();
      if (!fetchError && current) {
        currentSchoolId = (current as any).school_id ?? null;
        previousStatus = (current as any).status ?? null;
        const cur = (current as any).status;
        if (
          (cur === 'approved' || cur === 'finalized') &&
          (nextStatus === 'draft' || nextStatus === 'calculated')
        ) {
          throw new Error(
            'An approved or finalized payroll run cannot be returned to draft. Historical records are immutable.'
          );
        }
      }
    } catch (err: any) {
      if (err?.message?.includes('cannot be returned to draft')) throw err;
      // Best-effort pre-check only; let the DB trigger enforce on failure.
    }
    const updatePayload: any = { status: nextStatus, updated_at: new Date().toISOString() };
    if (nextStatus === 'finalized') {
      updatePayload.finalized_at = new Date().toISOString();
    }
    const { error } = await supabase
      .from('school_payroll_runs')
      .update(updatePayload)
      .eq('id', runId);
    if (error) return false;
    if (currentSchoolId) {
      await writeFinancialAudit({
        schoolId: currentSchoolId,
        entityType: 'payroll_run',
        entityId: runId,
        action: `status:${nextStatus}`,
        reason: `updateRunStatus ${runId} -> ${nextStatus}`,
        previousData: previousStatus ? { status: previousStatus } : null,
        newData: { id: runId, status: nextStatus },
      });
    }
    return true;
  },

  /**
   * Fetch one employee's payroll profile — the advance-cap base salary
   * source (M2). Returns null when no profile exists; throws on DB failure
   * so callers can apply the documented hardcoded fallback.
   */
  async getPayrollProfile(employeeId: string, schoolId?: string): Promise<EmployeePayrollProfile | null> {
    if (isMockEnv()) {
      const found = payrollFixtureStore.profiles.find(
        (p) => p.employeeId === employeeId && (!schoolId || p.schoolId === schoolId)
      );
      return found ?? null;
    }
    try {
      let query = supabase
        .from('employee_payroll_profiles')
        .select('*')
        .eq('employee_id', employeeId);
      if (schoolId) query = query.eq('school_id', schoolId);
      const { data, error } = await query
        .order('effective_from', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        schoolId: data.school_id,
        employeeId: data.employee_id,
        effectiveFrom: data.effective_from,
        effectiveTo: data.effective_to ?? null,
        payBasis: data.pay_basis,
        taxTreatment: data.tax_treatment,
        baseSalary: Number(data.base_salary || 0),
        hourlyRate: data.hourly_rate != null ? Number(data.hourly_rate) : null,
        currency: data.currency || 'UGX',
        nssfApplicable: data.nssf_applicable ?? true,
        customWhtRate: data.custom_wht_rate != null ? Number(data.custom_wht_rate) : null,
        customOvertimeRate: data.custom_overtime_rate != null ? Number(data.custom_overtime_rate) : null,
        paymentMethod: data.payment_method,
        bankName: data.bank_name ?? null,
        bankAccountNumber: data.bank_account_number ?? null,
        bankAccountName: data.bank_account_name ?? null,
        mobileMoneyNumber: data.mobile_money_number ?? null,
        mobileMoneyProvider: data.mobile_money_provider ?? null,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      };
    } catch (err) {
      throw new Error('Failed to fetch payroll profile', { cause: err });
    }
  },

  /**
   * Fetch personal payslips for a staff member.
   * D7: school-scoped identity — callers MUST pass the school context so a
   * school-A employment can never satisfy a school-B row (RLS enforces via
   * current_employee_id_for_school; the explicit filter keeps it empty first).
   */
  async getMyPayslips(employeeId: string, schoolId?: string): Promise<SchoolPayrollItem[]> {
    if (isMockEnv()) {
      const allItems: SchoolPayrollItem[] = [];
      for (const [runId, items] of Object.entries(payrollFixtureStore.items)) {
        const run = payrollFixtureStore.runs.find((r) => r.id === runId);
        const found = items.filter(
          (it) => it.employeeId === employeeId && (!schoolId || it.schoolId === schoolId)
        );
        for (const item of found) {
          allItems.push({
            ...item,
            runStatus: item.runStatus || run?.status || 'finalized',
            periodLabel: item.periodLabel || run?.periodLabel || 'September 2026',
            periodMonth: item.periodMonth || run?.periodMonth || '2026-09',
          });
        }
      }
      // D10: no fallback to another employee's slips — an unknown or
      // foreign-school employee id resolves to empty, never someone else's rows.
      return allItems;
    }
    try {
      let query = supabase
        .from('school_payroll_items')
        .select(`
          *,
          employee:employees(
            role,
            person:people(first_name, last_name)
          ),
          run:school_payroll_runs(status, school_id, period:payroll_periods(label, period_month))
        `)
        .eq('employee_id', employeeId);
      if (schoolId) query = query.eq('school_id', schoolId);
      const { data, error } = await query.in('run.status', ['approved', 'finalized']);
      if (error) throw error;
      return (data || []).map(mapDbPayrollItem);
    } catch (err) {
      throw new Error('Failed to fetch payslips', { cause: err });
    }
  },

  // ─── STATUTORY EXPORT GENERATORS ──────────────────────────────────────────

  /**
   * Generate URA PAYE monthly return CSV
   */
  generateURAPAYECSV(_run: SchoolPayrollRun, items: SchoolPayrollItem[]): string {
    const headers = ['Employee Name', 'Employee Number', 'Worker Class', 'Gross Salary (UGX)', 'Allowances (UGX)', 'Total Gross (UGX)', 'PAYE Withheld (UGX)'];
    const rows = items.map((it) => [
      `"${it.employeeName}"`,
      `"${it.employeeNumber || 'STAFF'}"`,
      it.employeeType,
      it.grossSalary,
      it.allowances,
      it.grossSalary + it.overtimeAmount + it.allowances,
      it.paye,
    ]);
    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },

  /**
   * Generate NSSF Act Cap 222 Monthly Schedule CSV
   */
  generateNSSFCSV(_run: SchoolPayrollRun, items: SchoolPayrollItem[]): string {
    const headers = ['Employee Name', 'Worker Class', 'Gross Pay (UGX)', 'Employee 5% (UGX)', 'Employer 10% (UGX)', 'Total 15% NSSF (UGX)'];
    const rows = items
      .filter((it) => it.employeeType === 'local')
      .map((it) => [
        `"${it.employeeName}"`,
        it.employeeType,
        it.grossSalary + it.overtimeAmount + it.allowances,
        it.nssfEmployee,
        it.nssfEmployer,
        it.nssfEmployee + it.nssfEmployer,
      ]);
    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },

  /**
   * Generate Bank Electronic Funds Transfer (EFT) Payment Schedule
   */
  generateBankEFTCSV(run: SchoolPayrollRun, items: SchoolPayrollItem[]): string {
    const headers = ['Beneficiary Name', 'Bank Name', 'Account Number', 'Net Pay (UGX)', 'Narration'];
    const rows = items.map((it) => [
      `"${it.employeeName}"`,
      '"Stanbic Bank Uganda"',
      '"9030018824151"',
      it.netPay,
      `"Salary ${run.periodLabel}"`,
    ]);
    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },

  /**
   * Generate MTN / Airtel Mobile Money Bulk Payment CSV
   */
  generateMobileMoneyCSV(run: SchoolPayrollRun, items: SchoolPayrollItem[]): string {
    const headers = ['Recipient Phone', 'Recipient Name', 'Amount (UGX)', 'Narration'];
    const rows = items.map((it) => [
      '"+256772123456"',
      `"${it.employeeName}"`,
      it.netPay,
      `"Salary ${run.periodLabel}"`,
    ]);
    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },
};
