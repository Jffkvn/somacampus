import React from 'react';
import { SchoolPayrollItem } from '../../types/domain';
import { formatUGX } from './calculations';
import { Printer, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';

export interface VerifiedSchool {
  id: string;
  name: string;
  code?: string | null;
}

interface PayslipDocumentProps {
  item: SchoolPayrollItem;
  periodLabel?: string;
  schoolName?: string | null;
  schoolCode?: string | null;
  verifiedSchool?: VerifiedSchool | null;
  schoolIdentityStatus?: 'loading' | 'verified' | 'unavailable';
  runStatus?: string;
  runSchoolId?: string;
  onClose?: () => void;
}

export const PayslipDocument: React.FC<PayslipDocumentProps> = ({
  item,
  periodLabel: propPeriodLabel,
  schoolName: _schoolName,
  schoolCode: _schoolCode,
  verifiedSchool,
  schoolIdentityStatus,
  runStatus: propRunStatus,
  runSchoolId: propRunSchoolId,
  onClose,
}) => {
  const periodLabel = propPeriodLabel ?? item.periodLabel ?? 'Pay Period';
  const runStatus = propRunStatus ?? item.runStatus;
  const runSchoolId = propRunSchoolId ?? item.schoolId;

  const totalEarnings = item.grossSalary + item.overtimeAmount + item.allowances;
  const totalDeductions =
    item.paye +
    item.nssfEmployee +
    item.whtAmount +
    item.otherDeductions +
    item.advanceDeduction +
    item.unpaidLeaveDeduction;

  const isFinalized = runStatus === 'finalized';

  // Printing strictly requires verified identity matching this item's schoolId and run context.
  // Plain schoolName fallback is removed to eliminate unverified printing authority.
  const isVerifiedForDocument =
    schoolIdentityStatus === 'verified' &&
    verifiedSchool != null &&
    verifiedSchool.id === item.schoolId &&
    (!runSchoolId || verifiedSchool.id === runSchoolId) &&
    Boolean(verifiedSchool.name && verifiedSchool.name.trim().length > 0);

  const effectiveSchoolName = isVerifiedForDocument
    ? verifiedSchool?.name
    : null;
  const effectiveSchoolCode = isVerifiedForDocument
    ? (verifiedSchool?.code ?? null)
    : null;

  const handlePrint = () => {
    if (!isVerifiedForDocument) return;
    window.print();
  };

  return (
    <div className="bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-w-3xl mx-auto my-4 print:shadow-none print:border-none print:max-w-none print:m-0 print:p-0 print:overflow-visible">
      {/* Top action bar (hidden on print) */}
      <div className="print:hidden bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Statutory Payslip • {periodLabel}</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handlePrint}
            disabled={!isVerifiedForDocument}
            title={
              !isVerifiedForDocument
                ? 'School identity unverified or mismatched — printing blocked'
                : 'Print / Save PDF'
            }
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium px-2 py-1"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Payslip Document Body */}
      <div className="p-8 space-y-6 print:p-0">
        {/* Missing / unverified school identity warning */}
        {!isVerifiedForDocument && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Official School Identity Unverified</p>
              <p className="text-xs text-amber-700 mt-0.5">
                {schoolIdentityStatus === 'loading'
                  ? 'Verifying institutional school identity… Official document printing is disabled while loading.'
                  : schoolIdentityStatus === 'unavailable'
                  ? 'Official payslips cannot be issued or printed without verified school authority. Please sign in with an authorized school account.'
                  : verifiedSchool && (verifiedSchool.id !== item.schoolId || (runSchoolId && verifiedSchool.id !== runSchoolId))
                  ? 'School context mismatch: This payslip does not match the active verified school identity.'
                  : 'Official payslips cannot be issued or printed without verified school authority. Please sign in with an authorized school account.'}
              </p>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="border-b border-slate-200 pb-6 flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-lg bg-primary text-white font-bold flex items-center justify-center text-sm shadow-sm print:border print:border-slate-800 print:text-slate-900"
                aria-hidden="true"
              >
                {effectiveSchoolCode ??
                  (effectiveSchoolName
                    ? effectiveSchoolName.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase()
                    : 'SCH')}
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                {effectiveSchoolName ?? 'School Identity Unavailable / Unverified'}
              </h1>
            </div>
            <p className="text-xs font-semibold text-primary tracking-wide uppercase mt-2">
              Official Staff Salary Payslip
            </p>
          </div>
          <div className="text-right">
            {isFinalized ? (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Finalized
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs font-semibold">
                <AlertCircle className="w-3.5 h-3.5" /> {runStatus ? runStatus.toUpperCase() : 'PREVIEW'}
              </div>
            )}
            <p className="text-xs text-slate-500 mt-2">
              Pay Period: <span className="font-semibold text-slate-800">{periodLabel}</span>
            </p>
          </div>
        </div>

        {/* Employee Metadata */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-100 text-xs">
          <div>
            <span className="text-slate-400 block font-medium">Employee Name</span>
            <span className="font-bold text-slate-900">{item.employeeName}</span>
          </div>
          <div>
            <span className="text-slate-400 block font-medium">Job Designation</span>
            <span className="font-semibold text-slate-800">{item.jobTitle || 'Academic Staff'}</span>
          </div>
          <div>
            <span className="text-slate-400 block font-medium">Tax Treatment</span>
            <span className="font-semibold uppercase text-slate-800">{item.employeeType}</span>
          </div>
          <div>
            <span className="text-slate-400 block font-medium">Currency</span>
            <span className="font-semibold text-slate-800">UGX (Uganda Shillings)</span>
          </div>
        </div>

        {/* Earnings and Deductions Two-Column Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Earnings */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-primary border-b border-slate-100 pb-2">
              Gross Earnings (Money In)
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1">
                <span className="text-slate-600">Basic Monthly Salary</span>
                <span className="font-semibold tabular-nums">{formatUGX(item.grossSalary)}</span>
              </div>
              {item.overtimeAmount > 0 && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">
                    Overtime ({item.overtimeHours} hrs)
                  </span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    +{formatUGX(item.overtimeAmount)}
                  </span>
                </div>
              )}
              {item.allowances > 0 && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Allowances &amp; Additions</span>
                  <span className="font-semibold tabular-nums text-emerald-700">
                    +{formatUGX(item.allowances)}
                  </span>
                </div>
              )}
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between text-xs font-bold text-slate-900">
              <span>Total Gross Earnings</span>
              <span className="tabular-nums">{formatUGX(totalEarnings)}</span>
            </div>
          </div>

          {/* Deductions */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-rose-800 border-b border-slate-100 pb-2">
              Statutory &amp; Post-Tax Deductions
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1">
                <span className="text-slate-600">PAYE (Uganda Income Tax)</span>
                <span className="font-semibold tabular-nums text-rose-700">
                  {formatUGX(item.paye)}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-600">NSSF Employee 5% (Cap 222)</span>
                <span className="font-semibold tabular-nums text-rose-700">
                  {formatUGX(item.nssfEmployee)}
                </span>
              </div>
              {item.whtAmount > 0 && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Withholding Tax (WHT)</span>
                  <span className="font-semibold tabular-nums text-rose-700">
                    {formatUGX(item.whtAmount)}
                  </span>
                </div>
              )}
              {item.advanceDeduction > 0 && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Salary Advance Recovery</span>
                  <span className="font-semibold tabular-nums text-rose-700">
                    {formatUGX(item.advanceDeduction)}
                  </span>
                </div>
              )}
              {item.unpaidLeaveDeduction > 0 && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Unpaid Leave Deduction</span>
                  <span className="font-semibold tabular-nums text-rose-700">
                    {formatUGX(item.unpaidLeaveDeduction)}
                  </span>
                </div>
              )}
              {item.otherDeductions > 0 && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Other Deductions</span>
                  <span className="font-semibold tabular-nums text-rose-700">
                    {formatUGX(item.otherDeductions)}
                  </span>
                </div>
              )}
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between text-xs font-bold text-slate-900">
              <span>Total Deductions</span>
              <span className="tabular-nums text-rose-800">-{formatUGX(totalDeductions)}</span>
            </div>
          </div>
        </div>

        {/* Net Salary Highlight Box */}
        <div className="payslip-net-box bg-primary text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:bg-white print:text-slate-900 print:border-2 print:border-slate-900 print:p-4">
          <div>
            <span className="payslip-net-label text-xs text-mint uppercase tracking-wider font-semibold block print:text-slate-700">
              Net Take-Home Salary
            </span>
            <span className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums print:text-slate-900">
              {formatUGX(item.netPay)}
            </span>
          </div>
          <div className="sm:text-right text-xs text-mint/90 border-t sm:border-t-0 sm:border-l border-primary-hover pt-2 sm:pt-0 sm:pl-6 print:text-slate-700 print:border-slate-300">
            <span className="block font-medium print:text-slate-800">Employer Contributions:</span>
            <span className="tabular-nums print:text-slate-900">NSSF Employer 10%: {formatUGX(item.nssfEmployer)}</span>
            <span className="block text-[10px] text-mint/70 mt-1 print:text-slate-500">
              (Statutory remit by school, not deducted from employee)
            </span>
          </div>
        </div>

        {/* Legal & Attribution Footer */}
        <div className="border-t border-slate-200 pt-4 text-[11px] text-slate-500 flex flex-col sm:flex-row justify-between items-center gap-3">
          <span>This is a computer-generated payslip under SomaCampus Native Payroll Engine. Compliant with Uganda Income Tax Act &amp; NSSF Act Cap 222.</span>
          <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
            <img
              src="/brand/somacampus/svg/badge/somacampus_badge_mono_teal.svg"
              alt=""
              aria-hidden="true"
              className="w-4 h-4 object-contain"
            />
            <span className="font-medium text-slate-500">Powered by SomaCampus</span>
          </div>
        </div>
      </div>
    </div>
  );
};
