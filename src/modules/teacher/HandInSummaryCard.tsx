import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { quizService } from '../learning/quizService';
import { getQuizClassSummary, handInClosesAt, handInLabel, mostMissed, type QuizClassSummary } from '../learning/quizSummary';
import { MathText } from '../../components/ui/MathText';

const WINDOW_DAYS = 7;

/**
 * Today: one summary per quiz whose hand-in time passed in the last week (newest first, at most two),
 * instead of a notice per pupil. Shows nothing while loading, when there is nothing, or if it fails
 * (the rest of Today does not depend on it; the results page shows the same data with errors).
 */
export const HandInSummaryCard: React.FC<{ schoolId: string; teacherId: string }> = ({ schoolId, teacherId }) => {
  const [summaries, setSummaries] = useState<Array<{ s: QuizClassSummary; place: string }>>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const now = Date.now();
      const quizzes = await quizService.listTeacherQuizzes(schoolId, teacherId);
      const closed = quizzes
        .filter((q) => q.isPublished && q.status !== 'archived' && q.classId)
        .map((q) => ({ q, at: handInClosesAt(q.dueDate, q.dueTime ?? null) }))
        .filter((x): x is { q: typeof x.q; at: Date } => Boolean(x.at) && x.at!.getTime() <= now && now - x.at!.getTime() <= WINDOW_DAYS * 86_400_000)
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, 2);
      const loaded = await Promise.all(closed.map(async ({ q }) => ({ s: await getQuizClassSummary(q.id), place: q.contextLabel ?? '' })));
      if (active) setSummaries(loaded);
    })().catch(() => {
      if (active) setSummaries([]);
    });
    return () => {
      active = false;
    };
  }, [schoolId, teacherId]);

  if (summaries.length === 0) return null;

  return (
    <>
      {summaries.map(({ s, place }) => {
        const missed = mostMissed(s);
        const missing = s.pupils.filter((p) => p.score == null);
        const closed = handInLabel(s.dueDate, s.dueTime);
        return (
          <section key={s.quizId} aria-label={`Results ready: ${s.title}`} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-extrabold text-ink">
                <MathText text={s.title} /> {place && <span className="font-semibold text-slate-600">· {place}</span>}
              </h2>
              {closed && <span className="text-sm font-bold text-primary bg-surface-tint px-3 py-1.5 rounded-full">Hand-in closed {closed}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-50 rounded-2xl p-4">
                <div className="text-sm font-semibold text-slate-600">Handed in</div>
                <div className="text-4xl font-extrabold text-ink leading-tight">{s.handedIn} <span className="text-xl text-slate-600">of {s.expected}</span></div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
                <div className="text-sm font-semibold text-slate-600">Class average</div>
                <div className="text-4xl font-extrabold text-ink leading-tight">
                  {s.averageScore == null ? '—' : s.averageScore} {s.maxScore != null && <span className="text-xl text-slate-600">/ {s.maxScore}</span>}
                </div>
              </div>
              <div className="bg-amber-50 rounded-2xl p-4">
                <div className="text-sm font-semibold text-amber-900">Most missed</div>
                <div className="text-2xl font-extrabold text-amber-950 leading-snug">{missed ? `Question ${missed.number}` : 'None'}</div>
                {missed && <div className="text-sm text-amber-900">{missed.wrong} of {missed.answered} got it wrong</div>}
              </div>
            </div>
            {missing.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-ink">Not handed in:</span>
                {missing.map((p) => (
                  <Link key={p.studentId} to={`/students/${p.studentId}`} className="text-sm font-semibold px-3 py-2 rounded-xl bg-rose-50 text-rose-800 hover:bg-rose-100">
                    {p.name}
                  </Link>
                ))}
              </div>
            )}
            <Link to={`/teaching/quizzes/${s.quizId}/results`} className="inline-flex items-center min-h-11 px-5 rounded-xl bg-primary text-white font-bold hover:opacity-90">
              See each pupil
            </Link>
          </section>
        );
      })}
    </>
  );
};
