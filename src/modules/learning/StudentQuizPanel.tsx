/**
 * P2A-1 student quiz taker — deterministic keys only (never AI scores).
 * Draft autosave → submit → score from submit_learning_quiz_attempt.
 */
import React from 'react';
import { MathText } from '../../components/ui/MathText';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { AlertCircle, CheckCircle2, ListChecks } from 'lucide-react';
import { useQuizAttempt } from './useQuizAttempt';
import { QuizAnswersReview } from './QuizAnswersReview';
import { formatClock } from './quizDomain';

export interface StudentQuizPanelProps {
  schoolId: string;
  studentId: string;
  /** One published quiz id (from activity / assignment link). */
  quizId: string;
  /** Optional attempt ID for historical attempt review. If omitted, loads latest attempt. */
  attemptId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  /** A parent doing the quiz on their phone as their child; the attempt is the child's. */
  forChild?: boolean;
}

const inputClass =
  'w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50';

export const StudentQuizPanel: React.FC<StudentQuizPanelProps> = ({
  schoolId,
  studentId,
  quizId,
  attemptId,
  onDirtyChange,
  forChild = false,
}) => {
  const {
    pack, attempt, answers, error, isLoading, isSaving, result, clockLeft,
    displayItems, current, setCurrent, isAnswered, setAnswer, saveDraft, submit, handleRetake,
  } = useQuizAttempt({ schoolId, studentId, quizId, attemptId, onDirtyChange, forChild });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-4 text-sm text-slate-400">Loading quiz…</CardContent>
      </Card>
    );
  }

  if (!pack) {
    return (
      <Card>
        <CardContent className="py-4 text-sm text-rose-700">{error ?? 'Quiz unavailable'}</CardContent>
      </Card>
    );
  }

  const canRetake = Boolean(
    pack.quiz.allowRetakes !== false && attempt && attempt.attemptNo < (pack.quiz.maxAttempts || 1),
  );

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>
            <span className="inline-flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-primary" /> {pack.quiz.title}
            </span>
          </CardTitle>
          <CardDescription>
            {pack.quiz.instructions || 'Answer every question.'}
            {pack.quiz.passMark != null ? ` · Pass ${pack.quiz.passMark}` : ''}
            {pack.quiz.maxAttempts > 1 ? ` · Try ${attempt?.attemptNo ?? 1} of ${pack.quiz.maxAttempts}` : ''}{pack.quiz.dueDate ? ` · Hand in by ${new Date(`${pack.quiz.dueDate}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}
          </CardDescription>
        </div>
        {result ? (
          result.isPendingRelease ? (
            <StatusPill status="info" label="Handed in" />
          ) : (
            <StatusPill status={result.passed ? 'success' : 'critical'} label={pack.quiz.passMark == null ? 'Finished' : result.passed ? 'Passed' : 'Not passed yet'} />
          )
        ) : clockLeft != null ? (
          <StatusPill
            status={clockLeft < 60 ? 'warning' : 'info'}
            label={`⏱ ${formatClock(clockLeft)}`}
          />
        ) : (
          <StatusPill status="pending" label="Not finished" />
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div className="text-center py-6 space-y-4">
            <CheckCircle2
              className={`w-12 h-12 mx-auto ${
                result.isPendingRelease
                  ? 'text-sky-600'
                  : result.passed
                    ? 'text-emerald-600'
                    : 'text-amber-600'
              }`}
            />
            {result.isPendingRelease ? (
              <div className="space-y-1">
                <p className="text-lg font-bold text-slate-900">Handed in</p>
                <p className="text-sm text-slate-600">
                  Your answers are saved.
                  {result.releaseDate && (
                    <> You will see your mark on{' '}
                      <span className="font-semibold text-slate-800">
                        {new Date(result.releaseDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                      </span>.
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-2xl font-bold text-slate-900">
                  {result.score} / {result.maxScore}
                </p>
                <p className="text-sm text-slate-500">Your mark</p>
              </div>
            )}
            {!result.isPendingRelease && attempt?.id && <QuizAnswersReview attemptId={attempt.id} />}

            {canRetake ? (
              <div className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSaving}
                  onClick={() => void handleRetake()}
                  className="mx-auto"
                >
                  {isSaving ? 'Starting…' : `Try again (${(attempt?.attemptNo ?? 1) + 1} of ${pack.quiz.maxAttempts})`}
                </Button>
              </div>
            ) : attempt && attempt.attemptNo >= pack.quiz.maxAttempts ? (
              <p className="text-xs text-slate-500 font-medium pt-2">
                {pack.quiz.maxAttempts > 1 ? `You have used all ${pack.quiz.maxAttempts} tries.` : ''}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            {displayItems.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm font-semibold text-slate-600">
                  <span>Question {Math.min(current, displayItems.length - 1) + 1} of {displayItems.length}</span>
                  <span>{displayItems.filter((i) => isAnswered(i.question.id)).length} answered</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-primary transition-all" style={{ width: `${((Math.min(current, displayItems.length - 1) + 1) / displayItems.length) * 100}%` }} />
                </div>
                <div className="flex flex-wrap gap-1.5" aria-label="Go to a question">
                  {displayItems.map((item, i) => (
                    <button key={item.question.id} type="button" onClick={() => setCurrent(i)}
                      aria-label={`Question ${i + 1}${isAnswered(item.question.id) ? ', answered' : ''}`}
                      aria-current={i === current ? 'step' : undefined}
                      className={`w-9 h-9 rounded-full text-sm font-bold border-2 ${i === current ? 'border-primary text-primary bg-white' : isAnswered(item.question.id) ? 'border-primary bg-primary text-white' : 'border-slate-200 text-slate-500 bg-white'}`}>
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {displayItems.map((item, idx) => {
              if (idx !== Math.min(current, displayItems.length - 1)) return null;
              const q = item.question;
              const a = answers[q.id] ?? {};
              return (
                <div key={q.id} className="py-4 space-y-3">
                  <p className="text-lg font-bold text-slate-900 leading-snug">
                    <MathText text={q.prompt} />
                    <span className="ml-2 text-xs font-normal text-slate-400 whitespace-nowrap">{item.marks} {Number(item.marks) === 1 ? 'mark' : 'marks'}</span>
                  </p>

                  {q.questionType === 'mcq' &&
                    (Array.isArray(q.options) ? q.options : []).map((o: any) => (
                      <label key={o.id} className={`flex items-center gap-3 text-base text-slate-800 min-h-14 px-4 py-3 mb-2 rounded-2xl border-2 cursor-pointer transition-colors ${a.optionId === o.id || a.option_id === o.id ? 'border-primary bg-surface-tint' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                        <input
                          type="radio"
                          className="w-5 h-5"
                          name={q.id}
                          checked={a.optionId === o.id || a.option_id === o.id}
                          onChange={() => setAnswer(q.id, { optionId: o.id, option_id: o.id })}
                        />
                        <MathText text={o.text} />
                      </label>
                    ))}

                  {q.questionType === 'true_false' && (
                    <div className="grid grid-cols-2 gap-3">
                      {[true, false].map((v) => (
                        <label key={String(v)} className={`flex items-center justify-center gap-3 text-base font-semibold min-h-14 rounded-2xl border-2 cursor-pointer ${a.value === v ? 'border-primary bg-surface-tint' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                          <input
                            type="radio"
                            className="w-5 h-5"
                            name={q.id}
                            checked={a.value === v}
                            onChange={() => setAnswer(q.id, { value: v })}
                          />
                          {v ? 'True' : 'False'}
                        </label>
                      ))}
                    </div>
                  )}

                  {q.questionType === 'short_answer' && (
                    <input
                      className={inputClass}
                      value={a.text ?? ''}
                      onChange={(e) => setAnswer(q.id, { text: e.target.value })}
                      placeholder="Your answer"
                    />
                  )}

                  {q.questionType === 'matching' && (() => {
                    const matchOptions =
                      q.options && typeof q.options === 'object' ? (q.options as any) : {};
                    const leftItems: string[] = Array.isArray(matchOptions.left)
                      ? matchOptions.left
                      : Array.isArray(matchOptions.pairs)
                        ? matchOptions.pairs.map((p: any) => p.left)
                        : [];
                    const rightOptions: string[] = Array.isArray(matchOptions.right)
                      ? matchOptions.right
                      : Array.isArray(matchOptions.pairs)
                        ? matchOptions.pairs.map((p: any) => p.right)
                        : [];

                    return (
                      <div className="space-y-3">
                        {leftItems.map((leftTerm: string, lIdx: number) => {
                          const currentMatch =
                            (a.pairs ?? []).find((x) => x.left === leftTerm)?.right ?? '';
                          return (
                            <div
                              key={lIdx}
                              className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm bg-slate-50 p-2.5 rounded-xl border border-slate-200"
                            >
                              <span className="font-semibold text-slate-800 sm:w-1/2">
                                <MathText text={leftTerm} />
                              </span>
                              <div className="flex-1">
                                <select
                                  className={inputClass}
                                  value={currentMatch}
                                  onChange={(e) => {
                                    const right = e.target.value;
                                    const pairs = [
                                      ...(a.pairs ?? []).filter((x) => x.left !== leftTerm),
                                    ];
                                    if (right) pairs.push({ left: leftTerm, right });
                                    setAnswer(q.id, { pairs });
                                  }}
                                >
                                  <option value="">— Select matching term —</option>
                                  {rightOptions.map((rOpt: string, rIdx: number) => (
                                    <option key={rIdx} value={rOpt}>
                                      {rOpt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <Button type="button" variant="outline" size="lg" disabled={current === 0} onClick={() => setCurrent((c) => Math.max(0, c - 1))}>
                Back
              </Button>
              {current < displayItems.length - 1 ? (
                <Button type="button" variant="primary" size="lg" onClick={() => setCurrent((c) => Math.min(displayItems.length - 1, c + 1))}>
                  Next
                </Button>
              ) : (
                <Button type="button" variant="primary" size="lg" disabled={isSaving || attempt?.state !== 'draft'} onClick={() => void submit()}>
                  Hand in
                </Button>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" disabled={isSaving} onClick={() => void saveDraft()}>
                {isSaving ? 'Saving…' : 'Save and finish later'}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};
