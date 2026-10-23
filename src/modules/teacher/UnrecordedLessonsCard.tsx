import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { NotebookPen } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { unrecordedLessonsService, LATE_RECORDING_DAYS, type UnrecordedLesson } from './unrecordedLessonsService';

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** Lessons from the last week that the teacher has not recorded yet; they can still be recorded (marked late). */
export const UnrecordedLessonsCard: React.FC<{ schoolId: string; teacherId: string; today: string; loaded?: UnrecordedLesson[] }> = ({ schoolId, teacherId, today, loaded }) => {
  const [rows, setRows] = useState<UnrecordedLesson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    if (loaded !== undefined) { setRows(loaded); setError(null); return; }
    let cancelled = false;
    unrecordedLessonsService.getUnrecorded(schoolId, teacherId, today)
      .then((r) => { if (!cancelled) setRows(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not check for unrecorded lessons.'); });
    return () => { cancelled = true; };
  }, [schoolId, teacherId, today, loaded]);

  if (error) return <Card><CardContent className="p-4"><p role="alert" className="text-sm text-critical-text">{error}</p></CardContent></Card>;
  if (!rows?.length) return null;
  return (
    <section aria-labelledby="unrecorded-title" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-2">
        <div>
          <h2 id="unrecorded-title" className="text-xl font-extrabold text-ink flex items-center gap-2"><NotebookPen className="w-5 h-5 text-primary" aria-hidden="true" />Lessons not recorded yet <span className="text-base font-semibold text-slate-600">({rows.length})</span></h2>
          <p className="text-sm text-slate-600 mt-1">Last {LATE_RECORDING_DAYS} days. Recorded now, they show as late. Skip any that did not happen.</p>
        </div>
        <ul className="divide-y divide-slate-100">
          {(showAll ? rows : rows.slice(0, 5)).map((r) => <li key={`${r.entryId}:${r.date}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-base text-ink"><span className="font-bold">{day(r.date)}</span> · {r.startTime} · {r.className} · {r.subjectName}</span>
            <Link className="text-sm font-semibold text-primary min-h-11 inline-flex items-center" to={`/teaching/classes/${r.classId}/lessons/${r.entryId}?date=${r.date}`}>Record now</Link>
          </li>)}
        </ul>
        {rows.length > 5 && (
          <button type="button" className="text-sm font-bold text-primary min-h-11" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer' : `Show all ${rows.length}`}
          </button>
        )}
    </section>
  );
};
