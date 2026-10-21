import React from 'react';
import { Check, Lock } from 'lucide-react';
import type { SubjectYearTick, TeachingYear } from '../../types/domain';

export const tickKey = (subjectId: string, classId: string) => `${subjectId}:${classId}`;

export const ticksToSet = (ticks: SubjectYearTick[]) => new Set(ticks.map((t) => tickKey(t.subjectId, t.classId)));

export const setToTicks = (set: Set<string>): SubjectYearTick[] =>
  Array.from(set).map((key) => {
    const [subjectId, classId] = key.split(':');
    return { subjectId, classId };
  });

/** "Mathematics: Year 1, Year 2" lines for a summary, in the grid's order. */
export function tickSummary(
  subjects: Array<{ id: string; name: string }>,
  years: TeachingYear[],
  ticks: Set<string>,
): Array<{ subject: string; years: string[] }> {
  return subjects
    .map((s) => ({ subject: s.name, years: years.filter((y) => ticks.has(tickKey(s.id, y.id))).map((y) => y.name) }))
    .filter((row) => row.years.length > 0);
}

interface SubjectYearGridProps {
  subjects: Array<{ id: string; name: string }>;
  years: TeachingYear[];
  ticks: Set<string>;
  /** Ticks the teacher is assigned to teach now, with where ("Year 5 Blue"); they cannot be unticked here. */
  taught?: Map<string, string>;
  editable?: boolean;
  onChange?: (next: Set<string>) => void;
  /** Who the grid is about, for screen readers ("Sarah Namukasa"). */
  teacherName?: string;
}

/**
 * A teacher's subjects, ticked year by year: subjects down the side, years across the top.
 * Read-only on the profile until the office taps Change; the same grid is used when hiring.
 */
export const SubjectYearGrid: React.FC<SubjectYearGridProps> = ({
  subjects,
  years,
  ticks,
  taught,
  editable = false,
  onChange,
  teacherName,
}) => {
  const rows = editable ? subjects : subjects.filter((s) => years.some((y) => ticks.has(tickKey(s.id, y.id))));

  const toggle = (key: string) => {
    if (!onChange || taught?.has(key)) return;
    const next = new Set(ticks);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };

  const toggleRow = (subjectId: string) => {
    if (!onChange) return;
    const keys = years.map((y) => tickKey(subjectId, y.id));
    const allOn = keys.every((k) => ticks.has(k));
    const next = new Set(ticks);
    for (const k of keys) {
      if (allOn && !taught?.has(k)) next.delete(k);
      else next.add(k);
    }
    onChange(next);
  };

  if (years.length === 0) {
    return <p className="text-sm text-slate-500 py-4">This school has no classes yet. Add the classes first, then tick the years here.</p>;
  }
  if (subjects.length === 0) {
    return <p className="text-sm text-slate-500 py-4">This school has no subjects yet. Add the subjects first, then tick the years here.</p>;
  }
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500 py-4">No subjects and years ticked yet.</p>;
  }

  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full text-sm border-separate border-spacing-0" aria-label={teacherName ? `Subjects and years for ${teacherName}` : 'Subjects and years'}>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-white text-left text-xs font-semibold text-slate-500 pb-2 pr-3 min-w-[9rem]">
              Subject
            </th>
            {years.map((y) => (
              <th key={y.id} scope="col" className="text-xs font-semibold text-slate-600 pb-2 px-1 text-center whitespace-nowrap">
                {y.name}
              </th>
            ))}
            {editable && <th scope="col" className="pb-2"><span className="sr-only">Whole row</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <th scope="row" className="sticky left-0 z-10 bg-white text-left font-semibold text-slate-900 py-1.5 pr-3 border-t border-slate-100 whitespace-nowrap">
                {s.name}
              </th>
              {years.map((y) => {
                const key = tickKey(s.id, y.id);
                const on = ticks.has(key);
                const where = taught?.get(key);
                const label = `${s.name}, ${y.name}`;
                return (
                  <td key={y.id} className="text-center px-1 py-1.5 border-t border-slate-100">
                    {editable ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        aria-label={where ? `${label}: teaches ${where} now` : label}
                        title={where ? `Teaches ${where} now. Give that class another teacher before removing this.` : undefined}
                        onClick={() => toggle(key)}
                        className={`w-10 h-10 rounded-xl border inline-grid place-items-center transition-colors ${
                          on ? 'bg-primary border-primary text-white' : 'bg-white border-slate-200 text-transparent hover:border-primary/50'
                        } ${where ? 'cursor-not-allowed' : ''}`}
                      >
                        {where ? <Lock className="w-4 h-4" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    ) : on ? (
                      <span className="inline-grid place-items-center w-7 h-7 rounded-lg bg-primary/10 text-primary" title={where ? `Teaches ${where} now` : undefined}>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span className="sr-only">{label}</span>
                      </span>
                    ) : (
                      <span className="text-slate-300" aria-hidden="true">·</span>
                    )}
                  </td>
                );
              })}
              {editable && (
                <td className="pl-2 py-1.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => toggleRow(s.id)}
                    className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                    aria-label={`All years for ${s.name}`}
                  >
                    All years
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
