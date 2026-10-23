import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { finishQuizFollowUp, listMyQuizSummaryReviews, type QuizSummaryReview } from '../learning/quizSummary';

/** To do: pupils the teacher chose to follow up after closing a quiz's hand-in summary. */
export const QuizFollowUpsTodo: React.FC<{ refreshKey?: number }> = ({ refreshKey = 0 }) => {
  const [items, setItems] = useState<QuizSummaryReview[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listMyQuizSummaryReviews()
      .then((rows) => { if (active) setItems(rows.filter((r) => r.followUpCount > 0 && !r.followUpDone)); })
      .catch(() => { if (active) setItems([]); });
    return () => { active = false; };
  }, [refreshKey]);

  const finish = async (quizId: string) => {
    setError(null);
    try {
      await finishQuizFollowUp(quizId);
      setItems((list) => list.filter((i) => i.quizId !== quizId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not saved. Try again.');
    }
  };

  return (
    <>
      {items.map((i) => (
        <div key={i.quizId} className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-amber-50 min-h-11">
          <Link to={`/teaching/quizzes/${i.quizId}/results`} className="flex-1 min-w-0 font-bold text-ink hover:text-primary no-underline py-1.5">
            Follow up: {i.followUpCount} didn't hand in <span className="font-semibold text-slate-700">{i.quizTitle}</span>
          </Link>
          <button type="button" onClick={() => void finish(i.quizId)} aria-label={`Follow-up done: ${i.quizTitle}`} title="Done" className="w-11 h-11 shrink-0 rounded-xl grid place-items-center text-primary hover:bg-white">
            <Check className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      ))}
      {error && <p role="alert" className="text-sm font-semibold text-rose-800">{error}</p>}
    </>
  );
};
