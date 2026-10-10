import React, { useState, useEffect } from 'react';
import { PayrollVariancePanel } from './PayrollVariancePanel';
import { payrollService } from './payrollService';
import {
  PayrollPeriod,
  SchoolPayrollRun,
  SchoolPayrollItem,
  PayrollRunStatus,
} from '../../types/domain';
import { formatUGX } from './calculations';
import { StatCard } from '../../components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { LoadingState } from '../../components/ui/LoadingState';
import { PayslipDocument } from './PayslipDocument';
import { useAuth } from '../../lib/authContext';
import { useSchoolIdentity } from '../../lib/useSchoolIdentity';
import { useToast } from '../../components/ui/Toast';
import { SlideToConfirm } from '../../components/ui/SlideToConfirm';
import {
  DollarSign,
  Calendar,
  CheckCircle2,
  Lock,
  Download,
  PlusCircle,
  ArrowRight,
  ShieldCheck,
  Eye,
  Building2,
  Smartphone,
  Users,
  AlertCircle,
} from 'lucide-react';

const PILOT_SCHOOL_ID = '22222222-2222-2222-2222-222222222222';

export const PayrollDashboardPage: React.FC = () => {
  const { schoolId } = useAuth();
  const toast = useToast();
  const effectiveSchoolId = schoolId ?? PILOT_SCHOOL_ID;

  // Institution school identity with sequence-tracking and honest fail-closed query contract
  const schoolIdentity = useSchoolIdentity(schoolId);

  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [activeRun, setActiveRun] = useState<SchoolPayrollRun | null>(null);
  const [items, setItems] = useState<SchoolPayrollItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPayslipItem, setSelectedPayslipItem] = useState<SchoolPayrollItem | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [eligiblePreview, setEligiblePreview] = useState<{
    count: number;
    estimatedBaseSalary: number;
    employeeNames: string[];
  } | null>(null);

  // Invalidate selected payslip immediately whenever school or period changes
  useEffect(() => {
    setSelectedPayslipItem(null);
  }, [effectiveSchoolId, selectedPeriodId]);

  async function loadData() {
    try {
      setIsLoading(true);
      const prds = await payrollService.getPayrollPeriods(effectiveSchoolId);
      setPeriods(prds);

      // Default to current calendar month (e.g. '2026-09') if present, else first open period, else prds[0]
      const currentMonth = new Date().toISOString().slice(0, 7);
      const matchingCurrent = prds.find((p) => p.periodMonth === currentMonth);
      const firstOpen = prds.find((p) => !p.isClosed);
      const defaultPeriod = matchingCurrent || firstOpen || prds[0];

      const periodId = (selectedPeriodId && prds.some((p) => p.id === selectedPeriodId))
        ? selectedPeriodId
        : (defaultPeriod?.id || '');

      if (periodId !== selectedPeriodId && periodId) {
        setSelectedPeriodId(periodId);
      }

      if (periodId) {
        const allRuns = await payrollService.getPayrollRuns(effectiveSchoolId, periodId);

        if (allRuns.length > 0) {
          const details = await payrollService.getPayrollRunDetails(allRuns[0].id);
          if (details) {
            setActiveRun(details.run);
            setItems(details.items);
            setEligiblePreview(null);
          }
        } else {
          setActiveRun(null);
          setItems([]);
          // Fetch preview of eligible profiles for this period
          const preview = await payrollService.getEligibleProfilesPreview(effectiveSchoolId, periodId);
          setEligiblePreview(preview);
        }
      } else {
        setActiveRun(null);
        setItems([]);
        setEligiblePreview(null);
      }
    } catch (err) {
      console.error('Failed to load payroll data', err);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [selectedPeriodId, effectiveSchoolId]);

  const handleCreateDraftRun = async () => {
    const periodToRun = selectedPeriodId || periods[0]?.id;
    if (!periodToRun) {
      alert('No payroll period available to run');
      return;
    }
    try {
      setIsProcessing(true);
      await payrollService.createAndCalculateDraftRun(effectiveSchoolId, periodToRun);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Failed to create run');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAdvanceStatus = async (nextStatus: PayrollRunStatus) => {
    if (!activeRun) return;
    try {
      setIsProcessing(true);
      const ok = await payrollService.updateRunStatus(activeRun.id, nextStatus);
      if (ok) {
        await loadData();
        toast.success(
          nextStatus === 'finalized' ? 'Payroll locked' : `Run ${nextStatus.replace('_', ' ')}`,
          `Status is now ${nextStatus.replace('_', ' ')}.`
        );
      } else {
        toast.error(
          'Status update rejected',
          `Server refused '${nextStatus}'. Run status unchanged.`
        );
      }
    } catch (err: any) {
      toast.error('Failed to update run status', err?.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadFile = (filename: string, content: string, type = 'text/csv;charset=utf-8;') => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportURA = () => {
    if (!activeRun) return;
    const csv = payrollService.generateURAPAYECSV(activeRun, items);
    downloadFile(`URA_PAYE_Return_${activeRun.periodMonth}.csv`, csv);
  };

  const handleExportNSSF = () => {
    if (!activeRun) return;
    const csv = payrollService.generateNSSFCSV(activeRun, items);
    downloadFile(`NSSF_Cap222_Schedule_${activeRun.periodMonth}.csv`, csv);
  };

  const handleExportBankEFT = () => {
    if (!activeRun) return;
    const csv = payrollService.generateBankEFTCSV(activeRun, items);
    downloadFile(`Stanbic_Bank_EFT_Transfers_${activeRun.periodMonth}.csv`, csv);
  };

  const handleExportMoMo = () => {
    if (!activeRun) return;
    const csv = payrollService.generateMobileMoneyCSV(activeRun, items);
    downloadFile(`MTN_Mobile_Money_BulkPay_${activeRun.periodMonth}.csv`, csv);
  };

  if (isLoading && !activeRun) {
    return <LoadingState label="Loading Native School Payroll Engine..." />;
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className={`space-y-8 ${selectedPayslipItem ? 'print:hidden' : ''}`}>
        {/* AI-1: rule variance vs last two months — before bursar approve */}
        {activeRun && (
          <PayrollVariancePanel schoolId={effectiveSchoolId} runId={activeRun.id} />
        )}
        {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Native Payroll Engine
            </span>
            <span className="text-xs text-slate-500 font-medium">Independent Employment Calendar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
            Staff Payroll & Statutory Remittances
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Uganda Income Tax (Amendment) Act 2026, NSSF Act Cap 222 & Deterministic Single-Writer Composition
          </p>
        </div>

        {/* Period Selector & New Run */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <select
              value={selectedPeriodId}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="pl-9 pr-8 py-2 text-sm font-semibold border border-slate-200 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label.includes(p.periodMonth) ? p.label : `${p.label} (${p.periodMonth})`}
                </option>
              ))}
            </select>
          </div>

          {!activeRun && (
            <Button
              variant="primary"
              leftIcon={<PlusCircle className="w-4 h-4" />}
              onClick={handleCreateDraftRun}
              isLoading={isProcessing}
            >
              Create Payroll Run
            </Button>
          )}
        </div>
      </div>

      {activeRun ? (
        <>
          {/* Active Run Lifecycle Status Banner — sealed when finalized (P2) */}
          <div
            className={`bg-white rounded-2xl p-5 space-y-4 transition-colors ${
              activeRun.status === 'finalized'
                ? 'border-2 border-emerald-600/40 shadow-[var(--elev-2)]'
                : 'border border-slate-200 shadow-sm'
            }`}
          >
            {activeRun.status === 'finalized' && (
              <div className="flex items-center gap-2 -mt-1 mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800">
                <Lock className="w-3.5 h-3.5" />
                Sealed — immutable calculation snapshot
              </div>
            )}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-bold text-slate-900">
                    {activeRun.periodLabel} Regular Run #{activeRun.runNumber}
                  </h2>
                  <span
                    className={`text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-full border ${
                      activeRun.status === 'finalized'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : activeRun.status === 'approved'
                        ? 'bg-blue-50 text-blue-800 border-blue-300'
                        : activeRun.status === 'under_review'
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    {activeRun.status.toUpperCase()}
                  </span>
                  {activeRun.status === 'finalized' && (
                    <span className="flex items-center gap-1 text-xs text-slate-500 font-medium">
                      <Lock className="w-3.5 h-3.5 text-slate-400" /> Database Locked (Immutable)
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Calculation snapshot frozen under Statutory Rules 2026.1 • {items.length} staff members included
                </p>
              </div>

              {/* State Machine Action Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {activeRun.status === 'calculated' && (
                  <Button
                    variant="secondary"
                    onClick={() => handleAdvanceStatus('under_review')}
                    isLoading={isProcessing}
                  >
                    Submit for Review <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                )}
                {activeRun.status === 'under_review' && (
                  <SlideToConfirm
                    label="Approve Payroll Run"
                    isLoading={isProcessing}
                    onConfirm={() => handleAdvanceStatus('approved')}
                  />
                )}
                {activeRun.status === 'approved' && (
                  <SlideToConfirm
                    label="Finalize & Lock Run"
                    isLoading={isProcessing}
                    onConfirm={() => handleAdvanceStatus('finalized')}
                    className="bg-emerald-700"
                  />
                )}
              </div>
            </div>

            {/* 5-State Progress Bar */}
            <div className="grid grid-cols-5 gap-2 pt-2 text-center text-xs font-semibold">
              {['draft', 'calculated', 'under_review', 'approved', 'finalized'].map((st, idx) => {
                const order = ['draft', 'calculated', 'under_review', 'approved', 'finalized'];
                const currentIdx = order.indexOf(activeRun.status);
                const isPassed = currentIdx >= idx;
                const isCurrent = currentIdx === idx;
                return (
                  <div key={st} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        isPassed
                          ? isCurrent
                            ? 'bg-emerald-600'
                            : 'bg-emerald-400'
                          : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`capitalize block ${
                        isCurrent
                          ? 'text-emerald-800 font-bold'
                          : isPassed
                          ? 'text-slate-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

            {/* 4 Headline Metrics for Active Run */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard
              label="Total Gross Earnings"
              value={formatUGX(activeRun.totalGross)}
              subValue="Base salaries + overtime + allowances"
              icon={DollarSign}
            />
            <StatCard
              label="PAYE Withholding"
              value={formatUGX(activeRun.totalPaye)}
              subValue="Income Tax Act 2026 brackets"
              icon={ShieldCheck}
              iconColor="text-blue-600"
            />
            <StatCard
              label="NSSF 15% Total"
              value={formatUGX(activeRun.totalNssfEmployee + activeRun.totalNssfEmployer)}
              subValue={`Employee: ${formatUGX(activeRun.totalNssfEmployee)} • Employer: ${formatUGX(activeRun.totalNssfEmployer)}`}
              icon={Building2}
              iconColor="text-indigo-600"
            />
            <StatCard
              label="Net Pay Disbursable"
              value={formatUGX(activeRun.totalNet)}
              subValue="Net take-home to employees"
              icon={CheckCircle2}
              iconColor="text-emerald-600"
            />
          </div>

          {/* Statutory Exports & Line Items Table */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle>Authoritative Payroll Items ({items.length})</CardTitle>
                <CardDescription>
                  Single-writer composer (buildPayrollItem): gross minus statutory and advance deductions equals net pay
                </CardDescription>
              </div>

              {/* Export Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleExportURA}
                >
                  URA PAYE CSV
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleExportNSSF}
                >
                  NSSF Schedule
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Building2 className="w-3.5 h-3.5" />}
                  onClick={handleExportBankEFT}
                >
                  Bank EFT
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Smartphone className="w-3.5 h-3.5" />}
                  onClick={handleExportMoMo}
                >
                  MTN MoMo Bulk
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-y border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Worker Class</th>
                      <th className="py-3 px-4 text-right">Gross Salary</th>
                      <th className="py-3 px-4 text-right">PAYE</th>
                      <th className="py-3 px-4 text-right">NSSF (5%)</th>
                      <th className="py-3 px-4 text-right">Advance Recovery</th>
                      <th className="py-3 px-4 text-right">Net Pay</th>
                      <th className="py-3 px-4 text-center">Payslip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-slate-900 block">
                            {item.employeeName}
                          </span>
                          <span className="text-xs text-slate-500">
                            {item.jobTitle || 'Staff'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold uppercase bg-slate-100 text-slate-700">
                            {item.employeeType}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium text-slate-700">
                          {formatUGX(item.grossSalary)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium text-rose-700">
                          {formatUGX(item.paye)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium text-rose-700">
                          {formatUGX(item.nssfEmployee)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-medium text-rose-700">
                          {item.advanceDeduction > 0 ? formatUGX(item.advanceDeduction) : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-emerald-800">
                          {formatUGX(item.netPay)}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <button
                            onClick={() => setSelectedPayslipItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-emerald-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="text-center py-12">
          <CardContent className="space-y-4">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">No Payroll Run for this Period</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Create a draft payroll run to pull active staff salary profiles, pending advance deductions, and calculate statutory PAYE and NSSF.
              </p>
            </div>

            {/* Pre-Run Eligible Staff Preview */}
            {eligiblePreview && (
              eligiblePreview.count > 0 ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 max-w-md mx-auto text-left animate-in fade-in">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold text-xs">
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span>{eligiblePreview.count} Eligible Staff Members Ready for Payroll</span>
                  </div>
                  <p className="text-xs text-emerald-700 font-medium mt-1">
                    Estimated Gross: {formatUGX(eligiblePreview.estimatedBaseSalary)}
                  </p>
                  <p className="text-[11px] text-emerald-600 mt-0.5 truncate">
                    Staff: {eligiblePreview.employeeNames.slice(0, 4).join(', ')}
                    {eligiblePreview.employeeNames.length > 4 ? ` +${eligiblePreview.employeeNames.length - 4} more` : ''}
                  </p>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 max-w-md mx-auto text-left animate-in fade-in">
                  <div className="flex items-center gap-2 text-amber-800 font-semibold text-xs">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span>0 Eligible Staff Profiles for this Period</span>
                  </div>
                  <p className="text-xs text-amber-700 mt-1">
                    No active staff compensation profiles cover this period. Switch to an active period or add salary profiles in Staff Dossier.
                  </p>
                </div>
              )
            )}

            <Button
              variant="primary"
              leftIcon={<PlusCircle className="w-4 h-4" />}
              onClick={handleCreateDraftRun}
              isLoading={isProcessing}
              disabled={isProcessing || eligiblePreview?.count === 0}
            >
              Generate Draft Run
            </Button>
          </CardContent>
        </Card>
      )}
      </div>

      {/* Payslip Modal View */}
      {selectedPayslipItem && (
        <div className="payslip-modal-container fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in print:static print:inset-auto print:z-auto print:bg-transparent print:p-0 print:m-0 print:overflow-visible print:block">
          <div className="payslip-modal-content w-full max-w-3xl my-8 print:my-0 print:max-w-none print:w-full">
            <PayslipDocument
              item={selectedPayslipItem}
              periodLabel={activeRun?.periodLabel}
              schoolName={schoolIdentity.name}
              schoolCode={schoolIdentity.code}
              verifiedSchool={
                schoolIdentity.status === 'verified' && schoolIdentity.schoolId && schoolIdentity.name
                  ? {
                      id: schoolIdentity.schoolId,
                      name: schoolIdentity.name,
                      code: schoolIdentity.code,
                    }
                  : null
              }
              schoolIdentityStatus={schoolIdentity.status}
              runStatus={activeRun?.status}
              runSchoolId={activeRun?.schoolId}
              onClose={() => setSelectedPayslipItem(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
