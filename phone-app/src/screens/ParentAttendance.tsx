import React from 'react';
import { useAuth } from '@/lib/authContext';
import { useChildOverview, useChildren, useSelectedChild } from '../family';
import { ChildSwitcher, ErrorNote, LoadingCards, PageTitle, Panel, Ring, Section, dayLabel, firstName } from '../ui';

const STATUS: Record<string, { label: string; cls: string }> = {
  present: { label: 'Present', cls: 'bg-success-tint text-success-text' },
  late: { label: 'Late', cls: 'bg-warning-tint text-warning-text' },
  absent: { label: 'Absent', cls: 'bg-critical-tint text-critical-text' },
  excused: { label: 'Excused', cls: 'bg-[#E3EBEA] text-text-muted' },
};

export const ParentAttendance: React.FC = () => {
  const { schoolId } = useAuth();
  const kids = useChildren(schoolId);
  const child = useSelectedChild(kids.data);
  const overview = useChildOverview(schoolId, child?.studentId ?? null);
  const a = overview.data?.attendance;

  return (
    <div className="space-y-5 phone-rise">
      <PageTitle>Attendance</PageTitle>
      {kids.error && <ErrorNote>{kids.error}</ErrorNote>}
      {kids.data && <ChildSwitcher kids={kids.data} selectedId={child?.studentId ?? null} />}
      {overview.error && <ErrorNote>{overview.error}</ErrorNote>}
      {child && !overview.data && !overview.error && <LoadingCards count={2} />}
      {a && (
        <>
          <Panel className="flex items-center gap-4">
            <Ring percent={a.percentage} size={92} stroke={10} color="#2E9D6A" track="#E3EBEA">
              <span>
                <span className="block text-xl font-extrabold text-ink">{Math.round(a.percentage)}%</span>
                <span className="block text-[10px] font-semibold text-text-muted">this term</span>
              </span>
            </Ring>
            <div className="flex-1 grid gap-2">
              {[
                ['Present', a.present, STATUS.present.cls],
                ['Late', a.late, STATUS.late.cls],
                ['Absent', a.absent, STATUS.absent.cls],
              ].map(([label, n, cls]) => (
                <div key={String(label)} className="flex items-center justify-between">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{label}</span>
                  <b className="tabular-nums text-ink">
                    {n} day{n === 1 ? '' : 's'}
                  </b>
                </div>
              ))}
            </div>
          </Panel>
          <Section title="Recent days">
            <Panel className="divide-y divide-line/60 py-1">
              {a.recentRecords.map((r) => {
                const s = STATUS[r.status] ?? { label: r.status, cls: 'bg-[#E3EBEA] text-text-muted' };
                return (
                  <div key={`${r.date}-${r.status}`} className="flex items-center gap-3 py-3">
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-ink">{dayLabel(r.date)}</span>
                      {r.remarks && <span className="block text-xs text-text-muted">{r.remarks}</span>}
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${s.cls}`}>{s.label}</span>
                  </div>
                );
              })}
              {a.recentRecords.length === 0 && <p className="py-3 text-sm text-text-muted">No registers recorded yet this term.</p>}
            </Panel>
          </Section>
          <p className="text-sm text-text-muted">If {child ? firstName(child.name) : 'your child'} will be away, tell the class teacher in Messages.</p>
        </>
      )}
    </div>
  );
};
