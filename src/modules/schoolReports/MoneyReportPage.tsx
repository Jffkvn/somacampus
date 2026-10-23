import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { formatUGX } from '../payroll/calculations';
import { changeWords, moneyShort, schoolReportsService, type MoneyClassRow, type MoneyReport } from './schoolReportsService';
import { Banknote, CheckCircle2, HandCoins, PiggyBank, Receipt, School, TrendingUp, Users, Wallet } from 'lucide-react';
import { Bar, BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv, pct } from './ReportParts';

const SHOW_CLASSES = 12;
const keyOf = (c: { classId: string | null; streamId: string | null }) => `${c.classId ?? ''}:${c.streamId ?? ''}`;
const ugx = (n: number) => `UGX ${moneyShort(n)}`;

export const MoneyReportPage: React.FC = () => {
  const { schoolId } = useAuth();
  const [termId, setTermId] = useState<string | undefined>();
  const [report, setReport] = useState<MoneyReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getMoney(schoolId, termId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the money report.');
    }
  }, [schoolId, termId]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Money" icon={Wallet}><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading the money report..." />;
  if (!report.term) {
    return <ReportFrame title="Money" icon={Wallet}><p className="text-slate-600">No terms are set up yet, so there are no fees to report.</p></ReportFrame>;
  }

  // Default to the class that owes the most.
  const mostOwed = report.byClass.reduce<MoneyClassRow | null>((best, c) => (c.owed > (best?.owed ?? 0) ? c : best), null);
  const chosen = report.byClass.find((c) => keyOf(c) === picked) ?? mostOwed;
  const owingHere = chosen ? report.owing.filter((o) => keyOf(o) === keyOf(chosen)) : [];
  const shown = showAll ? report.byClass : report.byClass.slice(0, SHOW_CLASSES);
  const change = changeWords(report.rate, report.previousRate);

  const download = () => downloadCsv(`money-${report.term!.name.replace(/\s+/g, '-').toLowerCase()}.csv`,
    ['Section', 'Class', 'Pupil', 'Pupils', 'Expected (UGX)', 'Received (UGX)', 'Still owed (UGX)', 'Collected %'],
    [
      ['Whole school', '', '', report.pupils, report.expected, report.received, report.owed, report.rate],
      ...report.byClass.map((c) => ['By class', c.label, '', c.pupils, c.expected, c.received, c.owed, c.rate] as Array<string | number | null>),
      ...report.owing.map((o) => ['Still owes', o.class, o.name, '', '', '', o.owed, ''] as Array<string | number | null>),
      ['Spending', 'Staff pay', '', '', '', '', report.spending.payroll, ''],
      ['Spending', 'Expenses', '', '', '', '', report.spending.expenses, ''],
    ]);

  return (
    <ReportFrame title={`Money · ${report.term.name}`}
      subtitle="For the principal, the school office and the bursar. SomaCampus records what the school received; it never holds money."
      icon={Wallet} onDownload={download}>
      {report.terms.length > 1 && (
        <label className="flex flex-col text-sm font-bold text-ink w-full sm:w-80 bg-white border border-slate-200 rounded-2xl px-5 py-4 shadow-sm print:hidden">Term
          <select value={report.term.id} onChange={(e) => { setPicked(null); setTermId(e.target.value); }}
            className="mt-1 min-h-11 px-3 rounded-xl border border-slate-300 bg-white font-normal">
            {report.terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BigNumber label="Fees expected" value={ugx(report.expected)} icon={Receipt} accent="sky" note={{ text: `${report.pupils} pupil${report.pupils === 1 ? '' : 's'}`, tone: 'plain' }} />
        <BigNumber label="Received" value={ugx(report.received)} icon={Banknote} accent="emerald"
          note={report.notMatched > 0 ? { text: `matched to fees; plus ${ugx(report.notMatched)} paid in advance`, tone: 'plain' } : null} />
        <BigNumber label="Still owed" value={ugx(report.owed)} icon={HandCoins} accent="rose" attention={report.owed > 0}
          note={{ text: `by ${report.pupilsOwing} pupil${report.pupilsOwing === 1 ? '' : 's'}`, tone: 'plain' }} />
        <BigNumber label="Collected" value={pct(report.rate)} icon={TrendingUp} accent="violet"
          note={change ? { ...change, text: change.tone === 'same' ? 'same as last term' : `${change.text} on last term` } : { text: 'No earlier term to compare', tone: 'plain' }} />
      </div>

      <ReportSection id="byclass" title="By class" icon={School} accent="teal"
        aside={<span className="text-sm text-slate-600 print:hidden">Choose a class to see who owes</span>}>
        {report.byClass.length === 0 ? (
          <p className="text-slate-600">No fee accounts for this term yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[640px]">
              <thead>
                <tr className="text-sm text-slate-600 border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Class</th>
                  <th className="py-2 px-3 font-semibold text-right">Pupils</th>
                  <th className="py-2 px-3 font-semibold text-right">Expected</th>
                  <th className="py-2 px-3 font-semibold text-right">Received</th>
                  <th className="py-2 px-3 font-semibold text-right">Still owed</th>
                  <th className="py-2 pl-3 font-semibold w-56">Collected</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const on = chosen && keyOf(c) === keyOf(chosen);
                  return (
                    <tr key={keyOf(c)} className={`border-b border-slate-100 ${on ? 'bg-teal-50' : 'hover:bg-slate-50'}`}>
                      <td className="py-3 pr-3">
                        <button type="button" onClick={() => setPicked(keyOf(c))} aria-pressed={!!on} className="font-bold text-primary text-left">{c.label}</button>
                        {mostOwed && keyOf(c) === keyOf(mostOwed) && c.owed > 0 && <span className="ml-2 inline-block whitespace-nowrap text-xs font-bold text-amber-900 bg-amber-100 rounded-full px-2 py-0.5">most owed</span>}
                      </td>
                      <td className="py-3 px-3 text-right">{c.pupils}</td>
                      <td className="py-3 px-3 text-right">{moneyShort(c.expected)}</td>
                      <td className="py-3 px-3 text-right">{moneyShort(c.received)}</td>
                      <td className="py-3 px-3 text-right font-bold">{moneyShort(c.owed)}</td>
                      <td className="py-3 pl-3">
                        <div className="flex items-center gap-2">
                          <Bar value={c.rate} low={(c.rate ?? 0) < 50} accent="emerald" />
                          <span className="w-12 text-right font-extrabold">{pct(c.rate)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {report.byClass.length > SHOW_CLASSES && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-bold text-primary print:hidden">
            {showAll ? 'Show fewer' : `Show all ${report.byClass.length} classes`}
          </button>
        )}
        {report.byClass.length > 0 && <p className="text-sm text-slate-600 mt-2">Most received first. Amounts in UGX.</p>}
      </ReportSection>

      <div className="flex flex-wrap gap-5">
        <ReportSection id="who" title={`Who owes${chosen ? ` · ${chosen.label}` : ''}`} icon={Users} accent="rose" className="flex-[1_1_480px]">
          {owingHere.length === 0 && (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-emerald-900 font-semibold">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" /> {chosen ? 'Nobody in this class owes fees for this term.' : 'Nobody owes fees for this term.'}
            </div>
          )}
          <div className="space-y-2">
            {owingHere.map((o) => (
              <div key={o.studentId} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 shrink-0 rounded-full bg-rose-100 text-rose-800 text-sm font-extrabold flex items-center justify-center" aria-hidden="true">
                    {o.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
                  </span>
                  <Link to={`/fees/${o.studentId}`} className="font-bold text-primary truncate">{o.name}</Link>
                </span>
                <span className="font-extrabold whitespace-nowrap">{formatUGX(o.owed)}</span>
              </div>
            ))}
          </div>
        </ReportSection>

        <ReportSection id="spend" title="Spending this term" icon={PiggyBank} accent="violet" className="flex-[1_1_380px]">
          <div className="flex justify-between gap-3 py-3 border-b border-slate-100"><span className="font-bold">Staff pay (with the school’s NSSF)</span><span className="font-extrabold">{ugx(report.spending.payroll)}</span></div>
          <div className="flex justify-between gap-3 py-3 border-b border-slate-100"><span className="font-bold">Expenses</span><span className="font-extrabold">{ugx(report.spending.expenses)}</span></div>
          <div className={`flex justify-between gap-3 mt-2 px-4 py-3 rounded-2xl ${report.spending.receivedMinusSpent < 0 ? 'bg-red-50' : 'bg-emerald-50'}`}>
            <span className="font-bold">Received minus spent</span>
            <span className={`font-extrabold ${report.spending.receivedMinusSpent < 0 ? 'text-red-800' : 'text-emerald-800'}`}>{ugx(report.spending.receivedMinusSpent)}</span>
          </div>
          <p className="text-sm text-slate-600 mt-2">Staff pay counts approved and finished payroll only.</p>
          <Link to="/expenses" className="inline-block mt-2 font-bold text-primary print:hidden">See expenses</Link>
        </ReportSection>
      </div>
    </ReportFrame>
  );
};
