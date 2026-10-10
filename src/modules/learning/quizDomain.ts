/**
 * P2A-1 deterministic quiz scoring (pure). AI never writes scores.
 * Score = sum of marks for items where the learner's answer matches the key.
 */

export type QuizQuestionType = 'mcq' | 'true_false' | 'matching' | 'short_answer';

export interface QuizQuestion {
  id: string;
  questionType: QuizQuestionType;
  prompt: string;
  options: unknown;
  answerKey: Record<string, unknown>;
  defaultMarks: number;
}

export interface QuizItem {
  questionId: string;
  marks: number;
}

export interface QuizAnswer {
  /** mcq */
  optionId?: string;
  option_id?: string;
  /** true_false */
  value?: boolean;
  /** short_answer */
  text?: string;
  /** matching: [{left, right}] */
  pairs?: Array<{ left: string; right: string }>;
}

export type QuizAnswers = Record<string, QuizAnswer>;

export interface ItemScore {
  questionId: string;
  points: number;
  maxPoints: number;
  correct: boolean;
}

export interface QuizScore {
  score: number;
  maxScore: number;
  breakdown: Record<string, ItemScore>;
}

function normalizeShort(text: string | undefined, caseSensitive: boolean): string {
  const t = (text ?? '').trim();
  return caseSensitive ? t : t.toLowerCase();
}

export function scoreQuiz(
  questions: QuizQuestion[],
  items: QuizItem[],
  answers: QuizAnswers,
): QuizScore {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const breakdown: Record<string, ItemScore> = {};
  let score = 0;
  let maxScore = 0;

  for (const item of items) {
    const q = byId.get(item.questionId);
    const marks = Number(item.marks) || q?.defaultMarks || 0;
    maxScore += marks;
    const answer = answers[item.questionId];
    let correct = false;

    if (q && answer) {
      const key = q.answerKey ?? {};
      if (q.questionType === 'mcq') {
        const sel = answer.optionId ?? answer.option_id;
        const expected = key.correct_option_id ?? key.correctOptionId;
        correct = Boolean(sel) && sel === expected;
      } else if (q.questionType === 'true_false') {
        const expectedBool = key.correct ?? key.correct_value;
        correct =
          typeof answer.value === 'boolean' && answer.value === Boolean(expectedBool);
      } else if (q.questionType === 'short_answer') {
        let accepted = Array.isArray(key.accepted) ? (key.accepted as string[]) : [];
        if (accepted.length === 0 && key.expected_text) {
          accepted = [String(key.expected_text)];
        }
        if (accepted.length === 0 && Array.isArray(key.acceptable_variants)) {
          accepted = key.acceptable_variants as string[];
        }
        const caseSensitive = Boolean(key.case_sensitive);
        const given = normalizeShort(answer.text, caseSensitive);
        correct = accepted.some((a) => normalizeShort(a, caseSensitive) === given && given.length > 0);
      } else if (q.questionType === 'matching') {
        const correctPairs = Array.isArray(key.correct_pairs)
          ? (key.correct_pairs as Array<{ left: string; right: string }>)
          : [];
        const givenPairs = answer.pairs ?? [];
        const uniqueGivenLefts = new Set(givenPairs.map((p) => p.left));
        const match = (l: string, r: string) =>
          correctPairs.some((cp) => cp.left === l && cp.right === r);
        correct =
          correctPairs.length > 0 &&
          givenPairs.length === correctPairs.length &&
          uniqueGivenLefts.size === correctPairs.length &&
          givenPairs.every((p) => match(p.left, p.right));
      }
    }

    const points = correct ? marks : 0;
    score += points;
    breakdown[item.questionId] = {
      questionId: item.questionId,
      points,
      maxPoints: marks,
      correct,
    };
  }

  return { score, maxScore, breakdown };
}

export function isPassing(score: number, passMark: number | null | undefined): boolean {
  if (passMark == null) return true;
  return score >= Number(passMark);
}

/** Deterministic shuffle for display order (seeded; does not change scoring). */
export function shuffleOrder<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = (seed || 1) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function remainingSeconds(expiresAt: string | null | undefined, nowMs = Date.now()): number | null {
  if (!expiresAt) return null;
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.floor((end - nowMs) / 1000));
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function validateQuestionKey(q: {
  questionType: QuizQuestionType;
  prompt: string;
  answerKey: Record<string, unknown>;
}): void {
  if (!q.prompt?.trim()) throw new Error('quiz: prompt is required');
  const key = q.answerKey ?? {};
  if (q.questionType === 'mcq' && !key.correct_option_id) {
    throw new Error('quiz: mcq requires answerKey.correct_option_id');
  }
  if (q.questionType === 'true_false' && typeof key.correct !== 'boolean') {
    throw new Error('quiz: true_false requires answerKey.correct boolean');
  }
  if (q.questionType === 'short_answer' && !(key.accepted as unknown[] | undefined)?.length) {
    throw new Error('quiz: short_answer requires answerKey.accepted[]');
  }
  if (q.questionType === 'matching' && !(key.correct_pairs as unknown[] | undefined)?.length) {
    throw new Error('quiz: matching requires answerKey.correct_pairs[]');
  }
}

export interface MCQOption {
  id: string;
  text: string;
}

export interface MatchingPair {
  left: string;
  right: string;
}

export interface QuizQuestionDraft {
  id?: string;
  questionType: QuizQuestionType;
  prompt: string;
  options: unknown;
  answerKey: Record<string, unknown>;
  marks: number;
}

export function createDefaultQuestion(type: QuizQuestionType): QuizQuestionDraft {
  switch (type) {
    case 'mcq':
      return {
        questionType: 'mcq',
        prompt: '',
        options: [
          { id: 'opt_1', text: '' },
          { id: 'opt_2', text: '' },
        ],
        answerKey: { correct_option_id: 'opt_1' },
        marks: 1,
      };
    case 'true_false':
      return {
        questionType: 'true_false',
        prompt: '',
        options: [],
        answerKey: { correct: true },
        marks: 1,
      };
    case 'matching':
      return {
        questionType: 'matching',
        prompt: '',
        options: {
          left: ['', ''],
          right: ['', ''],
        },
        answerKey: {
          correct_pairs: [
            { left: '', right: '' },
            { left: '', right: '' },
          ],
        },
        marks: 2,
      };
    case 'short_answer':
      return {
        questionType: 'short_answer',
        prompt: '',
        options: [],
        answerKey: { accepted: [''], case_sensitive: false },
        marks: 1,
      };
  }
}

export function validateQuizDraft(
  quiz: {
    title: string;
    questions: QuizQuestionDraft[];
    classId?: string | null;
    subjectId?: string | null;
    onlineOfferingId?: string | null;
    teachingSequenceId?: string | null;
    passMark?: number | null;
    timeLimitMinutes?: number | null;
    requireContext?: boolean;
  },
  mode: 'draft' | 'publish' = 'publish',
): string | null {
  if (!quiz.title.trim()) return 'Quiz title is required.';
  if (quiz.title.trim().length < 2) return 'Quiz title must be at least 2 characters.';

  if (mode === 'publish' || quiz.requireContext) {
    if (!quiz.classId && !quiz.onlineOfferingId && !quiz.teachingSequenceId) {
      return 'Select an academic class or online offering context.';
    }
    if (quiz.classId && !quiz.subjectId) {
      return 'Select a subject for the physical class context.';
    }
  }

  if (mode === 'draft') {
    if (quiz.classId && !quiz.subjectId) {
      return 'Please select a Subject for your chosen Class.';
    }
    for (let i = 0; i < quiz.questions.length; i++) {
      const q = quiz.questions[i];
      if (q.marks !== undefined && q.marks < 0) {
        return `Question ${i + 1}: Marks cannot be negative.`;
      }
    }
    return null;
  }

  if (!quiz.classId && !quiz.onlineOfferingId && !quiz.teachingSequenceId) {
    return 'Select an academic class or online offering context.';
  }
  if (quiz.classId && !quiz.subjectId) {
    return 'Select a subject for the physical class context.';
  }
  if (quiz.questions.length === 0) {
    return 'Add at least one question before publishing.';
  }

  let totalMarks = 0;

  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    const n = i + 1;
    if (!q.prompt.trim()) {
      return `Question ${n}: Prompt text is required.`;
    }
    if (!q.marks || q.marks <= 0) {
      return `Question ${n}: Marks must be greater than 0.`;
    }
    totalMarks += Number(q.marks);

    if (q.questionType === 'mcq') {
      const opts = (Array.isArray(q.options) ? q.options : []) as MCQOption[];
      if (opts.length < 2) {
        return `Question ${n} (MCQ): Provide at least 2 choices.`;
      }
      const optIds = new Set<string>();
      for (const o of opts) {
        if (!o.id || !o.id.trim()) {
          return `Question ${n} (MCQ): Each option must have a valid identifier.`;
        }
        if (optIds.has(o.id.trim())) {
          return `Question ${n} (MCQ): Option identifiers must be unique.`;
        }
        optIds.add(o.id.trim());
        if (!o.text || !o.text.trim()) {
          return `Question ${n} (MCQ): Fill in text for all options.`;
        }
      }
      const correctId = q.answerKey.correct_option_id as string | undefined;
      if (!correctId || !optIds.has(correctId)) {
        return `Question ${n} (MCQ): Select which option is the correct answer.`;
      }
    } else if (q.questionType === 'true_false') {
      if (typeof q.answerKey.correct !== 'boolean') {
        return `Question ${n} (True/False): Select whether True or False is correct.`;
      }
    } else if (q.questionType === 'matching') {
      const pairs = (q.answerKey.correct_pairs ?? []) as MatchingPair[];
      if (pairs.length < 2) {
        return `Question ${n} (Matching): Provide at least 2 pairs to match.`;
      }
      const leftSet = new Set<string>();
      for (const p of pairs) {
        if (!p.left || !p.left.trim() || !p.right || !p.right.trim()) {
          return `Question ${n} (Matching): Fill in both left and right terms for all pairs.`;
        }
        const normLeft = p.left.trim().toLowerCase();
        if (leftSet.has(normLeft)) {
          return `Question ${n} (Matching): Left-hand items must be unique to avoid ambiguous matching.`;
        }
        leftSet.add(normLeft);
      }
    } else if (q.questionType === 'short_answer') {
      const accepted = (q.answerKey.accepted ?? []) as string[];
      if (!Array.isArray(accepted) || accepted.length === 0) {
        return `Question ${n} (Short Answer): Provide at least one accepted answer.`;
      }
      const validAccepted = accepted.filter((a) => a && a.trim().length > 0);
      if (validAccepted.length === 0) {
        return `Question ${n} (Short Answer): Provide at least one accepted answer.`;
      }
      if (accepted.some((a) => !a || !a.trim())) {
        return `Question ${n} (Short Answer): Accepted answers list cannot contain blank entries.`;
      }
    }
  }

  if (quiz.passMark != null) {
    if (quiz.passMark <= 0 || quiz.passMark > totalMarks) {
      return `Pass mark must be greater than 0 and not exceed total quiz marks (${totalMarks}).`;
    }
  }

  if (quiz.timeLimitMinutes != null && quiz.timeLimitMinutes <= 0) {
    return 'Time limit must be greater than 0 minutes.';
  }

  return null;
}
