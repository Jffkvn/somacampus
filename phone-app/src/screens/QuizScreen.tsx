import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Clock, Star, X } from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { MathText } from '@/components/ui/MathText';
import { quizService, type QuizReview } from '@/modules/learning/quizService';
import { formatClock } from '@/modules/learning/quizDomain';
import { useQuizAttempt } from '@/modules/learning/useQuizAttempt';
import { useChildren, useMyPupil } from '../family';
import { ErrorNote, Panel, firstName } from '../ui';
import { Owl } from '../Owl';

/**
 * A quiz on the phone: one big question at a time, large answers, the owl alongside. Marking is
 * done by the server when the quiz is handed in (answers are never on the phone beforehand), so
 * the owl reacts to the result and the review shows each answer with the reason.
 */
export const QuizScreen: React.FC<{ forChild?: boolean }> = ({ forChild = false }) => {
  const { quizId = '', studentId: childId = '' } = useParams<{ quizId: string; studentId: string }>();
  const { schoolId, user } = useAuth();
  const me = useMyPupil(forChild ? null : user?.id ?? null);
  const kids = useChildren(forChild ? schoolId : null);
  const studentId = forChild ? childId : me.data?.studentId;
  const name = forChild ? firstName(kids.data?.find((k) => k.studentId === childId)?.name ?? '') : me.data?.firstName ?? '';

  if (!forChild && me.error) return <ErrorNote>{me.error}</ErrorNote>;
  if (!schoolId || !studentId) return <QuizSkeleton />;
  return <QuizRunner key={`${studentId}:${quizId}`} schoolId={schoolId} studentId={studentId} quizId={quizId} forChild={forChild} name={name} />;
};

const QuizSkeleton: React.FC = () => (
  <div className="space-y-4" aria-label="Loading the quiz">
    <div className="h-2.5 rounded-full bg-white/80 animate-pulse" />
    <div className="h-5 w-40 rounded-lg bg-white/80 animate-pulse" />
    <div className="h-20 rounded-2xl bg-white/80 animate-pulse" />
    {[0, 1, 2].map((i) => (
      <div key={i} className="h-16 rounded-[20px] bg-white/80 animate-pulse" />
    ))}
  </div>
);

const LETTERS = 'ABCDEFGH';

const QuizRunner: React.FC<{ schoolId: string; studentId: string; quizId: string; forChild: boolean; name: string }> = ({
  schoolId,
  studentId,
  quizId,
  forChild,
  name,
}) => {
  const quiz = useQuizAttempt({ schoolId, studentId, quizId, forChild });
  const { pack, attempt, answers, error, isLoading, isSaving, result, clockLeft, displayItems, current, setCurrent, isAnswered, setAnswer, saveDraft, submit, handleRetake } = quiz;
  const [missing, setMissing] = useState<number[] | null>(null);
  const home = forChild ? '/parent/home' : '/student/today';

  if (isLoading) return <QuizSkeleton />;
  if (!pack) {
    return (
      <div className="space-y-4 phone-rise">
        <ErrorNote>{error ?? 'This quiz is not available.'}</ErrorNote>
        <Link to={home} className="phone-press inline-flex min-h-12 items-center rounded-2xl bg-primary px-5 font-bold text-white">
          Back to home
        </Link>
      </div>
    );
  }

  if (result) {
    return <QuizDone result={result} attemptId={attempt?.id ?? null} title={pack.quiz.title} name={name} forChild={forChild} home={home} canRetake={Boolean(pack.quiz.allowRetakes !== false && attempt && attempt.attemptNo < (pack.quiz.maxAttempts || 1))} retake={() => void handleRetake()} isSaving={isSaving} />;
  }

  const index = Math.min(current, displayItems.length - 1);
  const item = displayItems[index];
  const q = item?.question;
  const a = q ? answers[q.id] ?? {} : {};
  const last = index === displayItems.length - 1;
  const answered = q ? isAnswered(q.id) : false;

  const handIn = () =>
    void submit((m) => {
      if (m.length === 0) return true;
      setMissing(m);
      return false;
    });

  return (
    <div className="space-y-4 pb-28">
      {forChild && name && (
        <span className="inline-flex rounded-full bg-surface-tint px-3 py-1.5 text-sm font-bold text-primary">{name} is doing this quiz</span>
      )}
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1.5" aria-label={`Question ${index + 1} of ${displayItems.length}`}>
          {displayItems.map((it, i) => (
            <button
              key={it.question.id}
              type="button"
              onClick={() => setCurrent(i)}
              aria-label={`Question ${i + 1}${isAnswered(it.question.id) ? ', answered' : ''}`}
              className={`h-2.5 flex-1 rounded-full transition-colors ${i === index ? 'bg-primary' : isAnswered(it.question.id) ? 'bg-primary/40' : 'bg-[#E3EBEA]'}`}
            />
          ))}
        </div>
        {clockLeft != null && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold ${clockLeft < 60 ? 'bg-warning-tint text-warning-text' : 'bg-white text-ink'}`}>
            <Clock className="w-4 h-4" aria-hidden="true" /> {formatClock(clockLeft)}
          </span>
        )}
      </div>

      <p className="text-sm font-semibold text-text-muted">
        {pack.quiz.title} · question {index + 1} of {displayItems.length}
      </p>

      {error && <ErrorNote>{error}</ErrorNote>}

      {q && (
        <div key={q.id} className="space-y-4 phone-rise">
          <h1 className="text-[26px] font-extrabold leading-snug tracking-tight text-ink text-balance">
            <MathText text={q.prompt} />
          </h1>

          {q.questionType === 'mcq' && (
            <div className="space-y-3" role="radiogroup" aria-label="Answers">
              {(Array.isArray(q.options) ? (q.options as Array<{ id: string; text: string }>) : []).map((o, i) => {
                const on = a.optionId === o.id || a.option_id === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setAnswer(q.id, { optionId: o.id, option_id: o.id })}
                    className={`phone-press w-full flex items-center gap-3.5 rounded-[20px] border-2 bg-white p-3.5 text-left text-lg font-bold shadow-[0_1px_2px_rgba(20,50,59,.05),0_10px_30px_rgba(20,50,59,.07)] ${on ? 'border-primary bg-surface-tint text-primary' : 'border-transparent text-ink'}`}
                  >
                    <span className={`w-10 h-10 rounded-xl grid place-items-center text-[15px] shrink-0 ${on ? 'bg-primary text-white' : 'bg-[#E3EBEA] text-text-muted'}`}>{LETTERS[i]}</span>
                    <span className="flex-1"><MathText text={o.text} /></span>
                    {on && <Check className="w-6 h-6" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}

          {q.questionType === 'true_false' && (
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Answers">
              {[true, false].map((v) => {
                const on = a.value === v;
                return (
                  <button
                    key={String(v)}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setAnswer(q.id, { value: v })}
                    className={`phone-press min-h-20 rounded-[20px] border-2 bg-white text-xl font-extrabold ${on ? 'border-primary bg-surface-tint text-primary' : 'border-transparent text-ink shadow-[0_10px_30px_rgba(20,50,59,.07)]'}`}
                  >
                    {v ? 'True' : 'False'}
                  </button>
                );
              })}
            </div>
          )}

          {q.questionType === 'short_answer' && (
            <input
              className="w-full rounded-[18px] border-2 border-line bg-white px-4 py-4 text-lg font-semibold text-ink focus:border-primary focus:outline-none"
              value={a.text ?? ''}
              onChange={(e) => setAnswer(q.id, { text: e.target.value })}
              placeholder="Type your answer"
              aria-label="Your answer"
            />
          )}

          {q.questionType === 'matching' && <Matching options={q.options} pairs={a.pairs ?? []} onChange={(pairs) => setAnswer(q.id, { pairs })} />}

          <div className="flex items-end gap-2 pt-1">
            <Owl size={60} mood={answered ? 'happy' : 'normal'} />
            <p className="mb-3 rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[15px] font-bold text-ink shadow-[0_10px_30px_rgba(20,50,59,.07)]">
              {answered ? (last ? 'All set? Hand it in when you are ready.' : 'Good. Tap Next.') : 'Take your time. Tap an answer.'}
            </p>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 phone-glass border-t border-line/60 px-4 pt-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setCurrent(Math.max(0, index - 1))}
            className="phone-press min-h-14 flex-1 rounded-2xl bg-[#E3EBEA] font-bold text-ink disabled:opacity-40"
          >
            Back
          </button>
          {last ? (
            <button type="button" disabled={isSaving || attempt?.state !== 'draft'} onClick={handIn} className="phone-press min-h-14 flex-[2] rounded-2xl bg-primary font-bold text-white disabled:opacity-60">
              {isSaving ? 'Handing in…' : 'Hand in'}
            </button>
          ) : (
            <button type="button" onClick={() => setCurrent(Math.min(displayItems.length - 1, index + 1))} className="phone-press min-h-14 flex-[2] rounded-2xl bg-primary font-bold text-white">
              Next
            </button>
          )}
        </div>
        <button type="button" disabled={isSaving} onClick={() => void saveDraft()} className="mt-1 w-full py-2 text-sm font-semibold text-text-muted">
          Save and finish later
        </button>
      </div>

      {missing && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={() => setMissing(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="w-full rounded-t-[28px] bg-white p-5 phone-rise"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xl font-extrabold text-ink">
              Question{missing.length === 1 ? '' : 's'} {missing.join(', ')} {missing.length === 1 ? 'has' : 'have'} no answer
            </p>
            <p className="mt-1 text-[15px] text-text-muted">You can go back and answer, or hand in now.</p>
            <div className="mt-4 grid gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCurrent(missing[0] - 1);
                  setMissing(null);
                }}
                className="phone-press min-h-14 rounded-2xl bg-primary font-bold text-white"
              >
                Go to question {missing[0]}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMissing(null);
                  void submit(() => true);
                }}
                className="phone-press min-h-14 rounded-2xl bg-[#E3EBEA] font-bold text-ink"
              >
                Hand in anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Matching: React.FC<{ options: unknown; pairs: Array<{ left: string; right: string }>; onChange: (p: Array<{ left: string; right: string }>) => void }> = ({ options, pairs, onChange }) => {
  const m = (options && typeof options === 'object' ? options : {}) as { left?: string[]; right?: string[]; pairs?: Array<{ left: string; right: string }> };
  const left = m.left ?? m.pairs?.map((p) => p.left) ?? [];
  const right = m.right ?? m.pairs?.map((p) => p.right) ?? [];
  return (
    <div className="space-y-3">
      {left.map((term) => (
        <Panel key={term} className="space-y-2">
          <p className="font-bold text-ink"><MathText text={term} /></p>
          <select
            className="w-full rounded-xl border-2 border-line bg-white px-3 py-3 font-semibold text-ink"
            value={pairs.find((p) => p.left === term)?.right ?? ''}
            onChange={(e) => onChange([...pairs.filter((p) => p.left !== term), ...(e.target.value ? [{ left: term, right: e.target.value }] : [])])}
            aria-label={`Match for ${term}`}
          >
            <option value="">Choose…</option>
            {right.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </Panel>
      ))}
    </div>
  );
};

const QuizDone: React.FC<{
  result: { score: number; maxScore: number; isPendingRelease?: boolean; releaseDate?: string | null };
  attemptId: string | null;
  title: string;
  name: string;
  forChild: boolean;
  home: string;
  canRetake: boolean;
  retake: () => void;
  isSaving: boolean;
}> = ({ result, attemptId, title, name, forChild, home, canRetake, retake, isSaving }) => {
  const share = !result.isPendingRelease && result.maxScore > 0 ? result.score / result.maxScore : null;
  const stars = share == null ? 0 : share >= 0.9 ? 3 : share >= 0.7 ? 2 : 1;
  return (
    <div className="space-y-5 phone-rise text-center">
      <Owl size={130} mood={share == null || share >= 0.5 ? 'happy' : 'normal'} className="mx-auto phone-bob" />
      {result.isPendingRelease ? (
        <div>
          <p className="text-2xl font-extrabold text-ink">Handed in</p>
          <p className="mt-1 text-[15px] text-text-muted">
            {result.releaseDate ? `The mark comes on ${new Date(result.releaseDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}.` : 'The teacher will share the mark.'}
          </p>
        </div>
      ) : (
        <div>
          <div className="flex justify-center gap-2 text-[#E0A400]" aria-label={`${stars} of 3 stars`}>
            {[0, 1, 2].map((i) => (
              <Star key={i} className="w-11 h-11" fill={i < stars ? 'currentColor' : 'none'} style={{ opacity: i < stars ? 1 : 0.3 }} aria-hidden="true" />
            ))}
          </div>
          <p className="mt-2 text-[34px] font-extrabold tracking-tight text-ink">
            {result.score} out of {result.maxScore}
          </p>
          <p className="text-lg font-bold text-ink">{share != null && share >= 0.7 ? `Well done${name ? `, ${name}` : ''}!` : `Good try${name ? `, ${name}` : ''}!`}</p>
          <p className="mt-1 text-[15px] text-text-muted">
            {forChild && name ? `Saved as ${name}'s quiz. ` : ''}Your teacher can see your answers.
          </p>
        </div>
      )}
      {attemptId && !result.isPendingRelease && <AnswersReview attemptId={attemptId} />}
      <div className="grid gap-2.5 pt-1">
        {canRetake && (
          <button type="button" disabled={isSaving} onClick={retake} className="phone-press min-h-14 rounded-2xl bg-[#E3EBEA] font-bold text-ink">
            {isSaving ? 'Starting…' : 'Try again'}
          </button>
        )}
        <Link to={home} className="phone-press min-h-14 grid place-items-center rounded-2xl bg-primary font-bold text-white">
          Done
        </Link>
      </div>
      <p className="sr-only">{title}</p>
    </div>
  );
};

/** After handing in: each question, the child's answer, the right one and why. */
const AnswersReview: React.FC<{ attemptId: string }> = ({ attemptId }) => {
  const [review, setReview] = useState<QuizReview | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    quizService
      .getMyQuizReview(attemptId)
      .then((r) => active && setReview(r))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attemptId]);

  if (failed) return <ErrorNote>The answers could not be loaded. Check your signal.</ErrorNote>;
  if (!review) return <div className="h-24 rounded-[22px] bg-white/70 animate-pulse" />;
  if (!review.available) {
    const text =
      review.reason === 'tries_left'
        ? 'You can try again. The right answers show when you have no tries left.'
        : review.from
          ? `The right answers show from ${new Date(review.from).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`
          : '';
    return text ? <p className="text-[15px] text-text-muted">{text}</p> : null;
  }
  return (
    <div className="space-y-3 text-left">
      <h2 className="text-lg font-extrabold text-ink">Your answers</h2>
      {review.items.map((it, i) => {
        const opts = Array.isArray(it.options) ? (it.options as Array<{ id: string; text: string }>) : [];
        const mine = it.questionType === 'mcq' ? opts.find((o) => o.id === (it.myAnswer?.option_id ?? it.myAnswer?.optionId))?.text : typeof it.myAnswer?.value === 'boolean' ? (it.myAnswer.value ? 'True' : 'False') : undefined;
        const right = it.questionType === 'mcq' ? opts.find((o) => o.id === it.correctOptionId)?.text : it.correct === null ? undefined : it.correct ? 'True' : 'False';
        return (
          <div key={it.questionId} className={`rounded-[20px] p-4 ${it.isCorrect ? 'bg-success-tint' : 'bg-warning-tint'}`}>
            <p className="flex items-start gap-2 font-bold text-ink">
              <span className={`mt-0.5 w-6 h-6 rounded-full grid place-items-center shrink-0 text-white ${it.isCorrect ? 'bg-success' : 'bg-warning'}`}>
                {it.isCorrect ? <Check className="w-4 h-4" aria-label="Right" /> : <X className="w-4 h-4" aria-label="Not quite" />}
              </span>
              <span>
                {i + 1}. <MathText text={it.prompt} />
              </span>
            </p>
            <div className="mt-2 pl-8 text-[15px] space-y-0.5 text-ink">
              <p>
                Your answer: <b>{mine ? <MathText text={mine} /> : 'No answer'}</b>
              </p>
              {!it.isCorrect && right && (
                <p>
                  Right answer: <b className="text-success-text"><MathText text={right} /></b>
                </p>
              )}
              {it.explanation && <p className="text-text-muted"><MathText text={it.explanation} /></p>}
            </div>
          </div>
        );
      })}
    </div>
  );
};
