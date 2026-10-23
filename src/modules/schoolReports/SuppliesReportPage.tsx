import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Hourglass, Package, PackageOpen, Receipt, TrendingDown } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../lib/authContext';
import { moneyShort, schoolReportsService, type SuppliesReport } from './schoolReportsService';
import { BigNumber, ReportError, ReportFrame, ReportSection, downloadCsv } from './ReportParts';

function niceDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "lasts about 1 week", "runs out this week", or nothing when there is no recent use. */
export function lastsWords(weeksLeft: number | null): string | null {
  if (weeksLeft == null) return null;
  if (weeksLeft < 1) return 'runs out this week';
  const w = Math.round(weeksLeft);
  return `lasts about ${w} week${w === 1 ? '' : 's'}`;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Waiting', cls: 'bg-amber-100 text-amber-900' },
  approved: { label: 'Approved', cls: 'bg-sky-100 text-sky-900' },
  fulfilled: { label: 'Given', cls: 'bg-success-tint text-success-text' },
  rejected: { label: 'Turned down', cls: 'bg-slate-100 text-slate-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-700' },
};

export const SuppliesReportPage: React.FC = () => {
  const { schoolId } = useAuth();
  const [report, setReport] = useState<SuppliesReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    setError(null);
    try {
      setReport(await schoolReportsService.getSupplies(schoolId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the supplies report.');
    }
  }, [schoolId]);

  useEffect(() => { void load(); }, [load]);

  if (error) return <ReportFrame title="Supplies" icon={Package}><ReportError message={error} onRetry={load} /></ReportFrame>;
  if (!report) return <LoadingState label="Loading the supplies report..." />;

  const download = () => downloadCsv(`supplies-${report.from}-to-${report.to}.csv`,
    ['Section', 'Item or teacher', 'Detail', 'Quantity', 'Status'],
    [
      ...report.lowStock.map((s) => ['Running low', s.name, lastsWords(s.weeksLeft) ?? '', s.left, `reorder at ${s.reorderLevel}`] as Array<string | number | null>),
      ...report.mostUsed.map((m) => ['Most used', m.name, m.unit, m.qty, ''] as Array<string | number | null>),
      ...report.requests.map((r) => ['Request', r.requester, r.items ?? '', '', STATUS[r.status]?.label ?? r.status] as Array<string | number | null>),
    ]);

  return (
    <ReportFrame title="Supplies" subtitle={`The store · ${niceDate(report.from)} to ${niceDate(report.to)}`} icon={Package} onDownload={download}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <BigNumber label="Running low" value={String(report.lowStock.length)} icon={TrendingDown} accent="rose" attention={report.lowStock.length > 0}
          note={{ text: `of ${report.itemsTracked} item${report.itemsTracked === 1 ? '' : 's'} in the store`, tone: 'plain' }} />
        <BigNumber label="Requests waiting" value={String(report.requestsWaiting)} icon={Hourglass} accent="amber"
          note={{ text: report.oldestWaitingDays != null ? `oldest ${report.oldestWaitingDays} day${report.oldestWaitingDays === 1 ? '' : 's'}` : 'nothing waiting', tone: 'plain' }} />
        <BigNumber label="Given out" value={String(report.givenOut)} icon={PackageOpen} accent="teal"
          note={{ text: report.givenOutTo > 0 ? `items to ${report.givenOutTo} staff` : 'nothing given out yet', tone: 'plain' }} />
        <BigNumber label="Deliveries cost" value={`UGX ${moneyShort(report.deliveriesCost)}`} icon={Receipt} accent="violet"
          note={{ text: 'from stock received', tone: 'plain' }} />
      </div>

      <div className="flex flex-wrap gap-5">
        <ReportSection id="low" title="Running low" icon={TrendingDown} accent="rose" className="flex-[1_1_480px]">
          {report.lowStock.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-emerald-900 font-semibold">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" /> Everything is above its reorder level.
            </div>
          ) : (
            <div className="space-y-2">
              {report.lowStock.map((s) => {
                const lasts = lastsWords(s.weeksLeft);
                const soon = s.weeksLeft != null && s.weeksLeft < 2;
                return (
                  <div key={s.consumableId} className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 ${soon || s.left === 0 ? 'bg-red-50' : 'bg-slate-50'}`}>
                    <span className="min-w-0">
                      <span className="font-bold block">{s.name}</span>
                      <span className="text-sm text-slate-600">reorder at {s.reorderLevel}</span>
                    </span>
                    <span className="text-right">
                      <span className={`block font-extrabold ${s.left === 0 || soon ? 'text-red-800' : ''}`}>{s.left === 0 ? 'None left' : `${s.left} ${s.unit} left`}</span>
                      {lasts && <span className="text-sm text-slate-600">{lasts}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-sm text-slate-600 mt-3">How long it lasts is from what was given out in the last four weeks.</p>
        </ReportSection>

        <ReportSection id="requests" title="Requests" icon={ClipboardList} accent="amber" className="flex-[1_1_380px]">
          {report.requests.length === 0 ? (
            <p className="text-slate-600">No supply requests in these dates.</p>
          ) : (
            <div className="space-y-2">
              {report.requests.map((r) => {
                const st = STATUS[r.status] ?? { label: r.status, cls: 'bg-slate-100 text-slate-700' };
                return (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                    <span className="min-w-0">
                      <span className="font-bold block">{r.requester}</span>
                      {r.items && <span className="text-sm text-slate-600 block truncate">{r.items}</span>}
                    </span>
                    <span className={`shrink-0 inline-block rounded-full px-2.5 py-0.5 text-sm font-bold ${st.cls}`}>
                      {st.label}{r.daysWaiting != null ? ` · ${r.daysWaiting} day${r.daysWaiting === 1 ? '' : 's'}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <Link to="/administration/inventory" className="inline-block mt-3 font-bold text-primary print:hidden">Open the store</Link>
        </ReportSection>
      </div>

      {report.mostUsed.length > 0 && (
        <ReportSection id="used" title="Most given out" icon={PackageOpen} accent="teal">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {report.mostUsed.map((m) => (
              <div key={m.name} className="rounded-2xl bg-slate-50 px-4 py-3">
                <div className="font-bold">{m.name}</div>
                <div className="text-2xl font-extrabold">{m.qty} <span className="text-sm font-semibold text-slate-600">{m.unit}</span></div>
              </div>
            ))}
          </div>
        </ReportSection>
      )}
    </ReportFrame>
  );
};
