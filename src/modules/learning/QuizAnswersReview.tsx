import React, { useEffect, useState } from 'react';
import { MathText } from '../../components/ui/MathText';
import { CheckCircle2, XCircle } from 'lucide-react';
import { quizService, type QuizReview } from './quizService';

const fmtDate = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** After a pupil finishes: each question, their answer, the right answer and why. */
export const QuizAnswersReview: React.FC<{ attemptId: string }> = ({ attemptId }) => {
  const [review, setReview] = useState<QuizReview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    quizService.getMyQuizReview(attemptId)
      .then((r) => { if (active) setReview(r); })
      .catch((e) => { if (active) setError(e?.message ?? 'The answers could not be loaded.'); });
    return () => { active = false; };
  }, [attemptId]);

  if (error) return <p className="text-sm text-rose-700">{error}</p>;
  if (!review) return <p className="text-sm text-slate-500">Loading the answers…</p>;
  if (!review.available) {
    const text = review.reason === 'after_due' && review.from ? `You will see the right answers after ${fmtDate(review.from)}.`
      : review.reason === 'results_later' && review.from ? `You will see the right answers from ${fmtDate(review.from)}.`
      : review.reason === 'tries_left' ? 'You can try again. You will see the right answers when you have no tries left.'
      : '';
    return text ? <p className="text-sm text-slate-600">{text}</p> : null;
  }

  return (
    <div className="text-left space-y-3">
      <h3 className="text-base font-bold text-slate-900">Your answers</h3>
      {review.items.map((it, i) => {
        const opts = Array.isArray(it.options) ? (it.options as Array<{ id: string; text: string }>) : [];
        const mine = it.questionType === 'mcq'
          ? opts.find((o) => o.id === (it.myAnswer?.option_id ?? it.myAnswer?.optionId))?.text
          : typeof it.myAnswer?.value === 'boolean' ? (it.myAnswer.value ? 'True' : 'False') : undefined;
        const right = it.questionType === 'mcq'
          ? opts.find((o) => o.id === it.correctOptionId)?.text
          : it.correct === null ? undefined : it.correct ? 'True' : 'False';
        return (
          <div key={it.questionId} className={`p-3 rounded-xl border ${it.isCorrect ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/60'}`}>
            <p className="text-sm font-semibold text-slate-900 flex items-start gap-2">
              {it.isCorrect ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />}
              <span>{i + 1}. <MathText text={it.prompt} /></span>
            </p>
            <div className="mt-1.5 pl-6 text-sm space-y-0.5">
              <p className="text-slate-700">Your answer: <span className="font-semibold">{mine ? <MathText text={mine} /> : 'No answer'}</span></p>
              {!it.isCorrect && right && <p className="text-slate-700">Right answer: <span className="font-semibold text-emerald-800"><MathText text={right} /></span></p>}
              {it.explanation && <p className="text-slate-600"><MathText text={it.explanation} /></p>}
            </div>
          </div>
        );
      })}
    </div>
  );
};
