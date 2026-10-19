/**
 * Bursar pre-approval variance panel (AI-1, rules only).
 * Flags vs last two months BEFORE approve. AI never posts payroll.
 */
import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { AlertCircle, ShieldAlert } from 'lucide-react';
import { payrollVarianceService } from './payrollVarianceService';
import { summarizeVariance, type VarianceReport } from './payrollVarianceDomain';
import { payrollRunBrief } from '../../lib/aiGateway';

export interface PayrollVariancePanelProps {
  schoolId: string;
  runId: string;
}

const FLAG_LABEL: Record<string, string> = {
  new_joiner: 'New on the payroll',
  left_payroll: 'No longer on the payroll',
  gross_jump: 'Pay went up',
  gross_drop: 'Pay went down',
  overtime_spike: 'Much more overtime',
  allowance_add: 'New allowance',
  allowance_drop: 'Allowance stopped',
  deduction_spike: 'Much bigger deductions',
  part_month: 'Paid for part of the month',
};

export const PayrollVariancePanel: React.FC<PayrollVariancePanelProps> = ({ schoolId, runId }) => {
  const [report, setReport] = useState<VarianceReport | null>(null);
  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setIsLoading(true);
        setError(null);
        setAiBrief(null);
        const r = await payrollVarianceService.varianceForRun(schoolId, runId);
        setReport(r);
        if (r && r.baselineLabels.length > 0 && r.totals.flagCount > 0) {
          // AI-2: narrate flags only (timeout → rule brief fallback).
          const flags = r.rows.flatMap((row) =>
            row.flags.map((f) => ({
              code: f.code,
              employeeId: f.employeeId,
              employeeName: f.employeeName,
              detail: f.detail,
            })),
          );
          payrollRunBrief(flags)
            .then((res) => setAiBrief(res.brief))
            .catch(() => setAiBrief(null));
        }
      } catch (err: any) {
        setError(err?.message ?? 'Could not run payroll variance compare');
      } finally {
        setIsLoading(false);
      }
    })();
  }, [schoolId, runId]);

  const firstPayroll = !!report && report.baselineLabels.length === 0;

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-4 text-sm text-slate-400">Comparing with the last two months…</CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" /> Changes since last month
            </span>
          </CardTitle>
          <CardDescription>
            Checked against the last two months before you approve. You still decide.
          </CardDescription>
        </div>
        <StatusPill
          status={report && report.totals.flagCount > 0 ? 'warning' : 'success'}
          label={!report ? '—' : firstPayroll ? 'First payroll' : `${report.totals.flagCount} to check`}
        />
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {report && (
          <>
            {firstPayroll ? (
              <p className="text-sm text-slate-600">
                This is the first payroll on SomaCampus, so there is nothing to compare yet. From next month, new staff and
                changes in anyone's pay will show here before you approve.
              </p>
            ) : (
              <p className="text-sm text-slate-600">{summarizeVariance(report)}</p>
            )}
            {aiBrief && (
              <p className="text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                <span className="text-[10px] uppercase tracking-wide text-slate-400 block mb-1">AI brief (suggest only)</span>
                {aiBrief}
              </p>
            )}
            {firstPayroll ? null : report.rows.filter((r) => r.flags.length > 0).length === 0 ? (
              <p className="text-sm text-slate-400">Nothing unusual compared with the last two months.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {report.rows
                  .filter((r) => r.flags.length > 0)
                  .map((row) => (
                    <li key={row.employeeId} className="py-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {row.employeeName ?? row.employeeId}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {row.flags.map((f, i) => (
                          <li key={`${f.code}-${i}`} className="text-xs text-slate-500">
                            <span className="font-semibold text-amber-700">{FLAG_LABEL[f.code] ?? f.code.replace(/_/g, ' ')}</span>
                            {' — '}
                            {f.detail}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
