import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { LoadingState } from '../../components/ui/LoadingState';
import { Button } from '../../components/ui/Button';
import { MathText } from '../../components/ui/MathText';
import { getQuizClassSummary, handInLabel, mostMissed, type QuizClassSummary } from './quizSummary';

const fmt = (n: number | null) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1));

/** /teaching/quizzes/:quizId/results: one quiz's results for its class, question by question and pupil by pupil. */
export const QuizResultsPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const [summary, setSummary] = useState<QuizClassSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!quizId) return;
    setError(null);
    try {
      setSummary(await getQuizClassSummary(quizId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The results could not be loaded.');
    }
  }, [quizId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="space-y-3">
        <div role="alert" className="flex items-start gap-2.5 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!summary) return <LoadingState label="Loading results…" />;

  const missed = mostMissed(summary);
  const max = summary.maxScore;
  const struggling = summary.pupils.filter((p) => p.score != null && p.maxScore ? p.score / p.maxScore < 0.5 : false).length;
  const due = handInLabel(summary.dueDate, summary.dueTime);

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-in fade-in duration-300">
      <Link to="/teaching/assignments?tab=online" className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Online quizzes
      </Link>
      <div>
        <h1 className="text-3xl font-extrabold text-ink"><MathText text={summary.title} /></h1>
        {due && <p className="text-base text-slate-600 mt-1">Hand in by {due}</p>}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Handed in', value: `${summary.handedIn} / ${summary.expected}` },
          { label: 'Average', value: max ? `${fmt(summary.averageScore)} / ${fmt(max)}` : fmt(summary.averageScore) },
          { label: 'Most missed', value: missed ? `Question ${missed.number}` : 'None' },
          { label: 'Under half marks', value: String(struggling) },
        ].map((t) => (
          <div key={t.label} className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="text-sm font-semibold text-slate-600">{t.label}</div>
            <div className="text-2xl font-extrabold text-ink mt-1">{t.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-5">
        <section aria-labelledby="by-question" className="flex-[1_1_340px] min-w-0 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 id="by-question" className="text-lg font-extrabold text-ink">Question by question</h2>
          {summary.questions.length === 0 ? (
            <p className="text-sm text-slate-600">No questions.</p>
          ) : (
            summary.questions.map((q) => {
              const pct = q.answered > 0 ? Math.round((q.correct / q.answered) * 100) : 0;
              const isMissed = missed?.number === q.number;
              return (
                <div key={q.questionId} className={`flex items-center gap-3 rounded-xl ${isMissed ? 'bg-amber-50 -mx-2 px-2 py-1.5' : ''}`}>
                  <span className={`w-10 font-extrabold ${isMissed ? 'text-amber-900' : 'text-ink'}`}>Q{q.number}</span>
                  <div className="flex-1 h-3.5 rounded-full bg-slate-200" title={q.prompt} aria-hidden="true">
                    <div className={`h-3.5 rounded-full ${isMissed ? 'bg-amber-700' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className={`w-16 text-right font-bold ${isMissed ? 'text-amber-900' : 'text-ink'}`}>
                    {q.correct}/{q.answered} <span className="sr-only">right</span>
                  </span>
                </div>
              );
            })
          )}
        </section>

        <section aria-labelledby="pupils" className="flex-[1_1_460px] min-w-0 bg-white border border-slate-200 rounded-2xl p-5">
          <h2 id="pupils" className="text-lg font-extrabold text-ink mb-2">Pupils</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead>
                <tr className="text-left text-sm text-slate-600">
                  <th className="py-2 pr-3 font-semibold">Pupil</th>
                  <th className="py-2 pr-3 font-semibold">Score</th>
                  <th className="py-2 font-semibold">Handed in</th>
                </tr>
              </thead>
              <tbody>
                {summary.pupils.map((p) => {
                  const low = p.score != null && p.maxScore ? p.score / p.maxScore < 0.5 : false;
                  return (
                    <tr key={p.studentId} className={`border-t border-slate-100 ${low ? 'bg-orange-50' : ''}`}>
                      <td className="py-2.5 pr-3">
                        <Link to={`/students/${p.studentId}`} className="font-bold text-ink hover:text-primary">{p.name}</Link>
                        {p.stream && <span className="text-sm text-slate-600"> · {p.stream}</span>}
                      </td>
                      <td className={`py-2.5 pr-3 font-extrabold ${p.score == null ? 'text-rose-800' : low ? 'text-orange-800' : 'text-ink'}`}>
                        {p.score == null ? 'Not handed in' : `${fmt(p.score)}/${fmt(p.maxScore)}`}
                      </td>
                      <td className="py-2.5 text-sm text-slate-600">
                        {p.submittedAt
                          ? new Date(p.submittedAt).toLocaleString('en-GB', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
