import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '../../components/ui/Card';
import { unrecordedLessonsService, LATE_RECORDING_DAYS, type UnrecordedLesson } from './unrecordedLessonsService';

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** Lessons from the last week that the teacher has not recorded yet; they can still be recorded (marked late). */
export const UnrecordedLessonsCard: React.FC<{ schoolId: string; teacherId: string; today: string; loaded?: UnrecordedLesson[] }> = ({ schoolId, teacherId, today, loaded }) => {
  const [rows, setRows] = useState<UnrecordedLesson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <h2 className="font-semibold text-ink">Lessons not recorded yet ({rows.length})</h2>
          <p className="text-sm text-text-muted">From the last {LATE_RECORDING_DAYS} days. You can still record them; they will be marked as recorded late. If a lesson did not happen (holiday or trip), ignore it.</p>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((r) => <li key={`${r.entryId}:${r.date}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-ink">{day(r.date)} · {r.startTime} · {r.className} · {r.subjectName}</span>
            <Link className="text-sm font-semibold text-primary min-h-11 inline-flex items-center" to={`/teaching/classes/${r.classId}/lessons/${r.entryId}?date=${r.date}`}>Record now</Link>
          </li>)}
        </ul>
      </CardContent>
    </Card>
  );
};
