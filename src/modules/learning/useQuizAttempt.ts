import { loadedLearnerQuiz } from './learnerQuizCache';
/**
 * Doing one quiz: load the attempt and questions, keep answers (also on the phone if the page
 * reloads), save and finish later, hand in, try again. Shared by the computer quiz panel and the
 * phone app's quiz screen, so both behave the same.
 */
import { useEffect, useMemo, useState } from 'react';
import { useUnsavedChangesGuard } from '../../lib/useUnsavedChangesGuard';
import { quizService, type LearningQuiz, type QuizAttempt } from './quizService';
import { isPassing, remainingSeconds, shuffleOrder, type QuizAnswers, type QuizQuestion } from './quizDomain';

export interface QuizPack {
  quiz: LearningQuiz;
  items: Array<{ question: QuizQuestion; marks: number; sortOrder: number }>;
}

export interface QuizResult {
  score: number;
  maxScore: number;
  passed: boolean;
  isPendingRelease?: boolean;
  releaseDate?: string | null;
}

export interface UseQuizAttemptInput {
  schoolId: string;
  studentId: string;
  quizId: string;
  attemptId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  forChild?: boolean;
}

const askHandInAnyway = (missing: number[]) =>
  window.confirm(`You have not answered question${missing.length === 1 ? '' : 's'} ${missing.join(', ')}. Hand in anyway?`);

export function useQuizAttempt({ schoolId, studentId, quizId, attemptId, onDirtyChange, forChild = false }: UseQuizAttemptInput) {
  const [pack, setPack] = useState<QuizPack | null>(null);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [clockLeft, setClockLeft] = useState<number | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useUnsavedChangesGuard(isDirty && !result, 'You have unsaved answers. Discard and leave?');

  useEffect(() => {
    if (!attempt?.expiresAt || result) return;
    const tick = () => setClockLeft(remainingSeconds(attempt.expiresAt));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [attempt?.expiresAt, result]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setIsLoading(true);
        setError(null);

        // The attempt and the questions load at the same time (one wait instead of two on a phone).
        const [existing, p] = await Promise.all([
          (async () => {
            // Requested attempt, or the latest one; start attempt #1 when there is none yet.
            const found = await quizService.getLearnerQuizAttempt(quizId, attemptId, forChild ? studentId : undefined);
            if (!active) return null;
            return found ?? (await quizService.startOrResumeAttempt({ schoolId, quizId, studentId, forChild }));
          })(),
          quizService.getQuizWithQuestions(quizId, (() => {
            const cachedQuiz = loadedLearnerQuiz(schoolId, studentId, quizId);
            return cachedQuiz ? { schoolId, cachedQuiz } : undefined;
          })()),
        ]);
        if (!active || !existing) return;
        setAttempt(existing);
        if (!p) {
          setError('This quiz is not available.');
          return;
        }
        setPack(p);

        // 3. Restore answers: check sessionStorage for draft attempts, then fallback to attempt.answers
        let initialAnswers = existing.answers ?? {};
        let hasRestoredCached = false;
        if (existing.state === 'draft') {
          try {
            const cached = sessionStorage.getItem(`quiz_draft_${existing.id}`);
            if (cached) {
              const parsed = JSON.parse(cached);
              if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
                initialAnswers = { ...initialAnswers, ...parsed };
                hasRestoredCached = true;
              }
            }
          } catch {
            // ignore parsing error
          }
        }
        setAnswers(initialAnswers);
        if (hasRestoredCached) {
          setIsDirty(true);
          onDirtyChange?.(true);
        }

        if (existing.state === 'scored') {
          const isReleased =
            existing.score != null &&
            (!p.quiz.releaseResultsAt || new Date(p.quiz.releaseResultsAt).getTime() <= Date.now());
          setResult({
            score: isReleased ? (existing.score ?? 0) : -1,
            maxScore: isReleased ? (existing.maxScore ?? 0) : 0,
            passed: isReleased ? isPassing(existing.score ?? 0, p.quiz.passMark) : false,
            isPendingRelease: !isReleased,
            releaseDate: p.quiz.releaseResultsAt,
          });
        }
      } catch (err: any) {
        if (!active) return;
        console.error('Quiz load failed:', err);
        setError(err?.message ?? 'We could not load this quiz. Please try again later.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [schoolId, studentId, quizId, attemptId, forChild]);

  const handleRetake = async () => {
    if (!pack || !attempt) return;
    const allowRetakes = pack.quiz.allowRetakes !== false;
    const maxAttempts = pack.quiz.maxAttempts || 1;
    if (!allowRetakes || attempt.attemptNo >= maxAttempts) {
      setError('Retakes are not permitted or attempts have been exhausted for this quiz.');
      return;
    }
    try {
      setIsSaving(true);
      setError(null);
      if (attempt?.id) {
        try {
          sessionStorage.removeItem(`quiz_draft_${attempt.id}`);
        } catch {
          // ignore
        }
      }
      const newAttempt = await quizService.startOrResumeAttempt({ schoolId, quizId, studentId, forChild });
      setAttempt(newAttempt);
      setAnswers({});
      setIsDirty(false);
      onDirtyChange?.(false);
      setResult(null);
    } catch (err: any) {
      console.error('Quiz retake failed:', err);
      setError(err?.message ?? 'Could not start new attempt.');
    } finally {
      setIsSaving(false);
    }
  };

  const displayItems = useMemo(() => {
    if (!pack) return [];
    const seed = (attempt?.id ?? pack.quiz.id)
      .split('')
      .reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    let items = pack.items;
    if (pack.quiz.shuffleQuestions) items = shuffleOrder(items, seed);
    return items.map((item) => {
      if (!pack.quiz.shuffleOptions || !Array.isArray(item.question.options)) return item;
      const opts = shuffleOrder(item.question.options as any[], seed + item.question.id.length);
      return { ...item, question: { ...item.question, options: opts } };
    });
  }, [pack, attempt?.id]);

  // One question at a time, with Back and Next: easier for a child on a phone.
  const [current, setCurrent] = useState(0);
  useEffect(() => { setCurrent(0); }, [attempt?.id]);
  const isAnswered = (questionId: string) => {
    const a = answers[questionId];
    if (!a) return false;
    return Boolean(a.optionId || a.option_id || typeof a.value === 'boolean' || (a.text ?? '').trim() || (a.pairs ?? []).length);
  };

  const setAnswer = (questionId: string, patch: QuizAnswers[string]) => {
    setIsDirty(true);
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: { ...prev[questionId], ...patch } };
      if (attempt?.id) {
        try {
          sessionStorage.setItem(`quiz_draft_${attempt.id}`, JSON.stringify(next));
        } catch {
          // ignore storage error
        }
      }
      return next;
    });
  };

  const saveDraft = async () => {
    if (!attempt) return;
    setIsSaving(true);
    setError(null);
    try {
      await quizService.saveDraft(attempt.id, answers);
      setIsDirty(false);
      try {
        sessionStorage.removeItem(`quiz_draft_${attempt.id}`);
      } catch {
        // ignore storage error
      }
    } catch (err: any) {
      console.error('Quiz save draft failed:', err);
      setError(err?.message ?? 'Could not save draft. Your answers remain unsaved on the server.');
    } finally {
      setIsSaving(false);
    }
  };

  const submit = async (confirmMissing: (missing: number[]) => boolean = askHandInAnyway) => {
    if (!attempt || !pack) return;
    const missing = displayItems.map((item, i) => (isAnswered(item.question.id) ? null : i + 1)).filter((n): n is number => n !== null);
    if (missing.length && !confirmMissing(missing)) {
      setCurrent(missing[0] - 1);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const scored = await quizService.submitAttempt(attempt.id, answers, forChild ? studentId : undefined);
      setAttempt(scored);
      setIsDirty(false);
      try {
        sessionStorage.removeItem(`quiz_draft_${attempt.id}`);
      } catch {
        // ignore storage error
      }
      const isReleased =
        scored.score != null &&
        (!pack.quiz.releaseResultsAt || new Date(pack.quiz.releaseResultsAt).getTime() <= Date.now());
      setResult({
        score: isReleased ? (scored.score ?? 0) : -1,
        maxScore: isReleased ? (scored.maxScore ?? 0) : 0,
        passed: isReleased ? isPassing(scored.score ?? 0, pack.quiz.passMark) : false,
        isPendingRelease: !isReleased,
        releaseDate: pack.quiz.releaseResultsAt,
      });
    } catch (err: any) {
      console.error('Quiz submit failed:', err);
      const raw = String(err?.message ?? '');
      setError(
        /already submitted|max_attempts|permission/i.test(raw)
          ? raw
          : 'Submission failed. Your answers are retained on this device. Please check your connection and retry.',
      );
    } finally {
      setIsSaving(false);
    }
  };


  return {
    pack, attempt, answers, error, isLoading, isSaving, result, clockLeft,
    displayItems, current, setCurrent, isAnswered, setAnswer, saveDraft, submit, handleRetake,
  };
}
