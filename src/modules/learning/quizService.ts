import { learnerQuizGeneration, rememberLearnerQuizzes } from './learnerQuizCache';
/**
 * P2A-1 quiz service — bank, quizzes, attempts.
 * Submit scores via submit_learning_quiz_attempt RPC (deterministic keys).
 * AI never writes score/grade/marks.
 */
import { supabase } from '../../lib/supabase';
import {
  scoreQuiz,
  validateQuestionKey,
  validateQuizDraft,
  type QuizAnswers,
  type QuizQuestion,
  type QuizQuestionType,
  type QuizQuestionDraft,
} from './quizDomain';

export interface QuizDraftInput {
  id?: string;
  schoolId: string;
  title: string;
  instructions?: string | null;
  classId?: string | null;
  subjectId?: string | null;
  streamId?: string | null;
  onlineOfferingId?: string | null;
  teachingSequenceId?: string | null;
  passMark?: number | null;
  maxAttempts?: number;
  timeLimitSeconds?: number | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  allowRetakes?: boolean;
  releaseResultsAt?: string | null;
  isPublished?: boolean;
  questions: QuizQuestionDraft[];
}


export type QuizReview =
  | { available: false; reason: 'not_finished' | 'results_later' | 'after_due' | 'tries_left'; from: string | null }
  | { available: true; items: Array<{ questionId: string; questionType: string; prompt: string; options: unknown; correctOptionId: string | null; correct: boolean | null; explanation: string | null; myAnswer: { option_id?: string; optionId?: string; value?: boolean } | null; isCorrect: boolean }> };

export interface LearningQuiz {
  id: string;
  schoolId: string;
  classId: string | null;
  subjectId: string | null;
  streamId: string | null;
  teachingSequenceId: string | null;
  onlineOfferingId: string | null;
  learningActivityId: string | null;
  title: string;
  instructions: string | null;
  passMark: number | null;
  maxAttempts: number;
  isPublished: boolean;
  status: 'draft' | 'published' | 'archived';
  timeLimitSeconds: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowRetakes: boolean;
  releaseResultsAt: string | null;
  /** Hand-in date: online quizzes are homework. */
  dueDate: string | null;
  /** Hand-in time on the due day ("06:30"); null = end of the day. */
  dueTime?: string | null;
  /** When pupils see the right answers and explanations. */
  revealAnswers: 'after_finish' | 'after_due';
  /** Drafted with AI: a teacher must tick that they checked it before it is published. */
  aiDrafted: boolean;
  aiCheckedAt: string | null;
  totalMarks?: number;
  questionCount?: number;
  contextLabel?: string;
  submissionCount?: number;
  /** Pupils the quiz is for (active in its class, or its stream). */
  expectedCount?: number;
}


export interface QuizAttempt {
  id: string;
  quizId: string;
  studentId: string;
  attemptNo: number;
  state: 'draft' | 'submitted' | 'scored';
  answers: QuizAnswers;
  score: number | null;
  maxScore: number | null;
  expiresAt: string | null;
  startedAt: string | null;
}

const isMockEnv = (): boolean =>
  process.env.NODE_ENV === 'test' ||
  !import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.VITE_SUPABASE_URL.includes('placeholder') ||
  import.meta.env.VITE_SUPABASE_URL.includes('mock');

function mapQuestion(r: any): QuizQuestion {
  return {
    id: r.id,
    questionType: r.question_type,
    prompt: r.prompt,
    options: r.options ?? [],
    answerKey: r.answer_key ?? {},
    defaultMarks: Number(r.default_marks ?? 1),
  };
}

function mapQuiz(r: any): LearningQuiz {
  return {
    id: r.id,
    schoolId: r.school_id,
    classId: r.class_id ?? null,
    subjectId: r.subject_id ?? null,
    streamId: r.stream_id ?? null,
    teachingSequenceId: r.teaching_sequence_id ?? null,
    onlineOfferingId: r.online_offering_id ?? null,
    learningActivityId: r.learning_activity_id ?? null,
    title: r.title,
    instructions: r.instructions ?? null,
    passMark: r.pass_mark == null ? null : Number(r.pass_mark),
    maxAttempts: Number(r.max_attempts ?? 1),
    isPublished: Boolean(r.is_published),
    status: r.status ?? (r.is_published ? 'published' : 'draft'),
    timeLimitSeconds: r.time_limit_seconds == null ? null : Number(r.time_limit_seconds),
    shuffleQuestions: Boolean(r.shuffle_questions),
    shuffleOptions: Boolean(r.shuffle_options),
    allowRetakes: r.allow_retakes !== false,
    releaseResultsAt: r.release_results_at ?? null,
    dueDate: r.due_date ?? null,
    dueTime: r.due_time ? String(r.due_time).slice(0, 5) : null,
    revealAnswers: r.reveal_answers === 'after_due' ? 'after_due' : 'after_finish',
    aiDrafted: Boolean(r.ai_drafted),
    aiCheckedAt: r.ai_checked_at ?? null,
  };
}

function mapAttempt(r: any): QuizAttempt {
  return {
    id: r.id,
    quizId: r.quiz_id,
    studentId: r.student_id,
    attemptNo: Number(r.attempt_no ?? 1),
    state: r.state,
    answers: r.answers ?? {},
    score: r.score == null ? null : Number(r.score),
    maxScore: r.max_score == null ? null : Number(r.max_score),
    expiresAt: r.expires_at ?? null,
    startedAt: r.started_at ?? null,
  };
}

function formatQuizQuestionsForSave(questions: QuizQuestionDraft[]): any[] {
  return questions.map((q, idx) => {
    let options = q.options ?? [];
    if (q.questionType === 'matching') {
      const pairs = (q.answerKey?.correct_pairs ?? []) as Array<{ left: string; right: string }>;
      const lefts = pairs.map((p) => p.left).filter((s) => s && s.trim().length > 0);
      const rights = pairs.map((p) => p.right).filter((s) => s && s.trim().length > 0);
      const shuffledRights = [...rights].sort(() => 0.5 - Math.random());
      options = { left: lefts, right: shuffledRights };
    }
    return {
      id: q.id || null,
      question_type: q.questionType,
      prompt: q.prompt.trim(),
      options,
      answer_key: q.answerKey,
      marks: Number(q.marks) || 1,
      sort_order: idx + 1,
    };
  });
}

export const quizService = {
  async createQuestion(input: {
    schoolId: string;
    questionType: QuizQuestionType;
    prompt: string;
    options?: unknown;
    answerKey: Record<string, unknown>;
    defaultMarks?: number;
    createdBy?: string | null;
  }): Promise<QuizQuestion> {
    validateQuestionKey(input);
    if (isMockEnv()) throw new Error('quiz.createQuestion: unavailable without live database');
    const { data, error } = await supabase
      .from('learning_quiz_questions')
      .insert({
        school_id: input.schoolId,
        question_type: input.questionType,
        prompt: input.prompt.trim(),
        options: input.options ?? [],
        answer_key: input.answerKey,
        default_marks: input.defaultMarks ?? 1,
        created_by: input.createdBy ?? null,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(`quiz.createQuestion: ${error?.message ?? 'no row'}`);
    return mapQuestion(data);
  },

  async listQuestions(schoolId: string): Promise<QuizQuestion[]> {
    if (isMockEnv()) return [];
    const { data, error } = await supabase
      .from('learning_quiz_questions')
      .select('*')
      .eq('school_id', schoolId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`quiz.listQuestions: ${error.message}`);
    return (data ?? []).map(mapQuestion);
  },

  async createQuiz(input: {
    schoolId: string;
    title: string;
    instructions?: string | null;
    teachingSequenceId?: string | null;
    onlineOfferingId?: string | null;
    learningActivityId: string;
    passMark?: number | null;
    maxAttempts?: number;
    items: Array<{ questionId: string; marks?: number }>;
    isPublished?: boolean;
    createdBy?: string | null;
  }): Promise<LearningQuiz> {
    if (!input.title?.trim()) throw new Error('quiz.createQuiz: title is required');
    if (!input.learningActivityId) throw new Error('quiz.createQuiz: learningActivityId is required');
    if (!input.teachingSequenceId && !input.onlineOfferingId) {
      throw new Error('quiz.createQuiz: teachingSequenceId or onlineOfferingId is required');
    }
    if (!input.items?.length) throw new Error('quiz.createQuiz: at least one item is required');
    if (isMockEnv()) throw new Error('quiz.createQuiz: unavailable without live database');

    const { data, error } = await supabase
      .from('learning_quizzes')
      .insert({
        school_id: input.schoolId,
        title: input.title.trim(),
        instructions: input.instructions?.trim() || null,
        teaching_sequence_id: input.teachingSequenceId ?? null,
        online_offering_id: input.onlineOfferingId ?? null,
        learning_activity_id: input.learningActivityId,
        pass_mark: input.passMark ?? null,
        max_attempts: input.maxAttempts ?? 1,
        is_published: input.isPublished ?? false,
        created_by: input.createdBy ?? null,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(`quiz.createQuiz: ${error?.message ?? 'no row'}`);
    const quiz = mapQuiz(data);

    const itemRows = input.items.map((it, i) => ({
      quiz_id: quiz.id,
      question_id: it.questionId,
      sort_order: i,
      marks: it.marks ?? 1,
    }));
    const { error: itemErr } = await supabase.from('learning_quiz_items').insert(itemRows);
    if (itemErr) throw new Error(`quiz.createQuiz(items): ${itemErr.message}`);
    return quiz;
  },

  /**
   * Save or update a quiz draft atomically via RPC.
   * Enforces server validation, immutability on scored quizzes, and atomic item persistence.
   */
  async saveQuizDraft(input: QuizDraftInput): Promise<string> {
    const validationError = validateQuizDraft(
      {
        title: input.title,
        questions: input.questions,
        classId: input.classId,
        subjectId: input.subjectId,
        onlineOfferingId: input.onlineOfferingId,
        teachingSequenceId: input.teachingSequenceId,
        passMark: input.passMark,
        timeLimitMinutes: input.timeLimitSeconds ? Math.round(input.timeLimitSeconds / 60) : null,
      },
      'draft',
    );
    if (validationError) throw new Error(validationError);
    if (isMockEnv()) throw new Error('quiz.saveQuizDraft: unavailable without live database');

    const quizPayload: Record<string, any> = {
      id: input.id || null,
      school_id: input.schoolId,
      title: input.title.trim(),
      instructions: input.instructions?.trim() || null,
      class_id: input.classId || null,
      subject_id: input.subjectId || null,
      stream_id: input.streamId || null,
      online_offering_id: input.onlineOfferingId || null,
      teaching_sequence_id: input.teachingSequenceId || null,
      pass_mark: input.passMark != null ? Number(input.passMark) : null,
      max_attempts: input.maxAttempts != null ? Number(input.maxAttempts) : 1,
      time_limit_seconds: input.timeLimitSeconds != null ? Number(input.timeLimitSeconds) : null,
      shuffle_questions: Boolean(input.shuffleQuestions),
      shuffle_options: Boolean(input.shuffleOptions),
      allow_retakes: input.allowRetakes !== false,
    };

    if (input.releaseResultsAt !== undefined) {
      quizPayload.release_results_at = input.releaseResultsAt
        ? new Date(input.releaseResultsAt).toISOString()
        : null;
    }

    const { data: quizId, error } = await supabase.rpc('save_learning_quiz_draft', {
      p_quiz: quizPayload,
      p_items: formatQuizQuestionsForSave(input.questions),
    });

    if (error || !quizId) {
      throw new Error(`quiz.saveQuizDraft: ${error?.message ?? 'could not save quiz'}`);
    }
    return String(quizId);
  },

  /**
   * Save and publish a quiz atomically in a single database transaction.
   * If any publication rule fails, the entire transaction rolls back, leaving any live version intact.
   */
  async saveAndPublishQuiz(input: QuizDraftInput): Promise<string> {
    const validationError = validateQuizDraft(
      {
        title: input.title,
        questions: input.questions,
        classId: input.classId,
        subjectId: input.subjectId,
        onlineOfferingId: input.onlineOfferingId,
        teachingSequenceId: input.teachingSequenceId,
        passMark: input.passMark,
        timeLimitMinutes: input.timeLimitSeconds ? Math.round(input.timeLimitSeconds / 60) : null,
      },
      'publish',
    );
    if (validationError) throw new Error(validationError);
    if (isMockEnv()) throw new Error('quiz.saveAndPublishQuiz: unavailable without live database');

    const quizPayload: Record<string, any> = {
      id: input.id || null,
      school_id: input.schoolId,
      title: input.title.trim(),
      instructions: input.instructions?.trim() || null,
      class_id: input.classId || null,
      subject_id: input.subjectId || null,
      stream_id: input.streamId || null,
      online_offering_id: input.onlineOfferingId || null,
      teaching_sequence_id: input.teachingSequenceId || null,
      pass_mark: input.passMark != null ? Number(input.passMark) : null,
      max_attempts: input.maxAttempts != null ? Number(input.maxAttempts) : 1,
      time_limit_seconds: input.timeLimitSeconds != null ? Number(input.timeLimitSeconds) : null,
      shuffle_questions: Boolean(input.shuffleQuestions),
      shuffle_options: Boolean(input.shuffleOptions),
      allow_retakes: input.allowRetakes !== false,
      release_results_at: input.releaseResultsAt
        ? new Date(input.releaseResultsAt).toISOString()
        : null,
    };

    const { data: quizId, error } = await supabase.rpc('save_and_publish_learning_quiz', {
      p_quiz: quizPayload,
      p_items: formatQuizQuestionsForSave(input.questions),
    });

    if (error || !quizId) {
      throw new Error(`quiz.saveAndPublishQuiz: ${error?.message ?? 'could not publish quiz'}`);
    }
    return String(quizId);
  },


  /**
   * Load quiz + items for display. `includeAnswerKey` is teacher-only —
   * students must never receive keys (AI/learners never write or see grades).
   */
  async getQuizWithQuestions(
    quizId: string,
    opts: { includeAnswerKey?: boolean; schoolId?: string; cachedQuiz?: LearningQuiz } = {},
  ): Promise<{
    quiz: LearningQuiz;
    items: Array<{ question: QuizQuestion; marks: number; sortOrder: number }>;
  } | null> {
    if (isMockEnv()) return null;

    if (opts.includeAnswerKey) {
      return this.getStaffQuizDetails(quizId);
    }

    const knownQuiz = opts.cachedQuiz?.id === quizId && opts.schoolId && opts.cachedQuiz.schoolId === opts.schoolId ? opts.cachedQuiz : undefined;
    const [quizResult, itemResult] = await Promise.all([
      knownQuiz ? Promise.resolve({ data: knownQuiz, error: null })
        : supabase.from('learning_quizzes').select('*').eq('id', quizId).maybeSingle(),
      supabase.from('learning_quiz_items')
        .select('question_id, marks, sort_order, question:learning_quiz_questions(id, question_type, prompt, options, default_marks)')
        .eq('quiz_id', quizId).order('sort_order', { ascending: true }),
    ]);
    const { data: quizRow, error } = quizResult;
    if (error) throw new Error(`quiz.getQuiz: ${error.message}`);
    if (!quizRow) return null;
    const { data: itemRows, error: itemErr } = itemResult;
    if (itemErr) throw new Error(`quiz.getQuiz(items): ${itemErr.message}`);

    return {
      quiz: knownQuiz ?? mapQuiz(quizRow),
      items: ((itemRows ?? []) as any[])
        .filter((r) => r.question)
        .map((r) => ({
          question: mapQuestion({ ...r.question, answer_key: {} }),
          marks: Number(r.marks ?? 1),
          sortOrder: Number(r.sort_order ?? 0),
        })),
    };
  },

  /**
   * Authorized staff load of quiz details including full answer keys via RPC.
   */
  async getStaffQuizDetails(quizId: string): Promise<{
    quiz: LearningQuiz;
    items: Array<{ question: QuizQuestion; marks: number; sortOrder: number }>;
  } | null> {
    if (isMockEnv()) return null;
    const { data, error } = await supabase.rpc('get_staff_quiz_details', {
      p_quiz_id: quizId,
    });
    if (error) throw new Error(`quiz.getStaffQuizDetails: ${error.message}`);
    if (!data || !data.quiz) return null;

    return {
      quiz: mapQuiz(data.quiz),
      items: ((data.items ?? []) as any[]).map((r: any) => ({
        question: mapQuestion(r.question),
        marks: Number(r.marks ?? 1),
        sortOrder: Number(r.sort_order ?? 0),
      })),
    };
  },

  /**
   * List quizzes for staff with resolved class, subject, and question summary.
   * If employeeId is supplied (teacher role), filters to the teacher's approved allocations & offerings.
   */
  async listTeacherQuizzes(schoolId: string, employeeId?: string | null): Promise<LearningQuiz[]> {
    if (isMockEnv()) return [];

    const today = new Date().toISOString().slice(0, 10);
    // These reads need the school/employee, not each other's results. All remain
    // authenticated RLS reads; the client filter is not an authorization grant.
    const [quizResult, scope, enrolResult] = await Promise.all([
      supabase.from('learning_quizzes')
        .select(`*, classes(name), streams(name), subjects(name), online_offerings(title),
          items:learning_quiz_items(marks), attempts:learning_quiz_attempts(id, state)`)
        .eq('school_id', schoolId).order('created_at', { ascending: false }),
      employeeId ? Promise.all([
        supabase.from('teaching_allocations').select('class_id, subject_id')
          .eq('school_id', schoolId).eq('teacher_id', employeeId)
          .in('status', ['active', 'approved'])
          .or(`effective_from.is.null,effective_from.lte.${today}`)
          .or(`effective_to.is.null,effective_to.gte.${today}`),
        // online_offerings has no instructor_employee_id. Use the same two
        // relationships as is_teacher_authorized_for_quiz_context on the server.
        supabase.from('online_teaching_assignments')
          .select('offering_id, engagement:online_teacher_engagements!inner(employee_id, status)')
          .eq('school_id', schoolId).eq('engagement.employee_id', employeeId)
          .eq('status', 'active').eq('engagement.status', 'active'),
        supabase.from('online_sessions').select('offering_id')
          .eq('school_id', schoolId).eq('teacher_id', employeeId),
      ]) : null,
      // Who each quiz is for, so the list can say "17 of 20 done".
      supabase.from('student_enrolments').select('class_id, stream_id')
        .eq('school_id', schoolId).eq('status', 'active'),
    ]);
    const { data, error } = quizResult;
    if (error) throw new Error(`quiz.listTeacherQuizzes: ${error.message}`);
    for (const result of scope ?? []) {
      if (result.error) throw new Error(`quiz.listTeacherQuizzes(context): ${result.error.message}`);
    }
    if (enrolResult.error) throw new Error(`quiz.listTeacherQuizzes(pupils): ${enrolResult.error.message}`);
    const enrolments = (enrolResult.data ?? []) as Array<{ class_id: string; stream_id: string | null }>;
    const allocatedClassSubjectPairs = scope
      ? new Set((scope[0].data ?? []).map((a: any) => `${a.class_id}::${a.subject_id}`)) : null;
    const allocatedOfferingIds = scope
      ? new Set([...(scope[1].data ?? []), ...(scope[2].data ?? [])].map((o: any) => o.offering_id).filter(Boolean)) : null;

    let rows = (data ?? []) as any[];
    if (allocatedClassSubjectPairs) {
      rows = rows.filter((r: any) => {
        if (r.class_id && r.subject_id) {
          if (allocatedClassSubjectPairs!.has(`${r.class_id}::${r.subject_id}`)) return true;
        }
        if (r.online_offering_id && allocatedOfferingIds?.has(r.online_offering_id)) {
          return true;
        }
        // If draft without assigned class yet, check if uncontexted
        if (!r.class_id && !r.online_offering_id) return true;
        return false;
      });
    }

    return rows.map((r: any) => {
      const q = mapQuiz(r);
      const className = Array.isArray(r.classes) ? r.classes[0]?.name : r.classes?.name;
      const subjectName = Array.isArray(r.subjects) ? r.subjects[0]?.name : r.subjects?.name;
      const offeringName = Array.isArray(r.online_offerings) ? r.online_offerings[0]?.title : r.online_offerings?.title;
      const streamName = Array.isArray(r.streams) ? r.streams[0]?.name : r.streams?.name;
      const place = [className, streamName].filter(Boolean).join(' ');
      let contextLabel = 'General';
      if (className && subjectName) {
        contextLabel = `${place} • ${subjectName}`;
      } else if (className) {
        contextLabel = className;
      } else if (offeringName) {
        contextLabel = offeringName;
      }
      const items = (r.items ?? []) as any[];
      const totalMarks = items.reduce((acc, it) => acc + (Number(it.marks) || 0), 0);
      const questionCount = items.length;
      const attempts = (r.attempts ?? []) as any[];
      const scoredAttempts = attempts.filter((a) => a.state === 'scored').length;
      return {
        ...q,
        contextLabel,
        totalMarks,
        questionCount,
        submissionCount: scoredAttempts,
        expectedCount: r.class_id
          ? enrolments.filter((e) => e.class_id === r.class_id && (!r.stream_id || e.stream_id === r.stream_id)).length
          : undefined,
      };
    });
  },


  /**
   * List published quizzes accessible to a signed-in student with attempt status.
   */
  async listLearnerQuizzes(schoolId: string, studentId: string): Promise<Array<{
    quiz: LearningQuiz;
    contextLabel: string;
    totalMarks: number;
    questionCount: number;
    attempt?: QuizAttempt | null;
  }>> {
    if (isMockEnv()) return [];
    const version = learnerQuizGeneration();
    // The quiz list, the pupil's attempts and their released marks load at the same time
    // (one wait instead of two on a phone). Attempts and marks are the pupil's own.
    const [quizRes, atts, res] = await Promise.all([
      supabase
        .from('learning_quizzes')
        .select(`
        *,
        classes(name),
        subjects(name),
        online_offerings(title),
        items:learning_quiz_items(marks)
      `)
        .eq('school_id', schoolId)
        .eq('is_published', true)
        .order('created_at', { ascending: false }),
      // No saved answers here: lists only need each attempt's state; the quiz screen loads
      // the answers of the attempt it opens.
      supabase
        .from('learning_quiz_attempts')
        .select('id, quiz_id, student_id, attempt_no, state, expires_at, started_at, submitted_at')
        .eq('student_id', studentId)
        .order('attempt_no', { ascending: false }),
      supabase
        .from('learning_results')
        .select('id, quiz_id, attempt_id, score, max_score, created_at')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false }),
    ]);
    if (quizRes.error) throw new Error(`quiz.listLearnerQuizzes: ${quizRes.error.message}`);
    if (atts.error) throw new Error(`quiz.listLearnerQuizzes(attempts): ${atts.error.message}`);
    if (res.error) throw new Error(`quiz.listLearnerQuizzes(results): ${res.error.message}`);
    const quizzes = quizRes.data;
    const quizIdSet = new Set((quizzes ?? []).map((q: any) => q.id));
    const studentAttempts: any[] = (atts.data ?? []).filter((a: any) => quizIdSet.has(a.quiz_id));
    const releasedResults: any[] = (res.data ?? []).filter((r: any) => quizIdSet.has(r.quiz_id));
    const attemptByQuizId = new Map<string, any>();
    for (const a of studentAttempts) {
      if (!attemptByQuizId.has(a.quiz_id)) {
        attemptByQuizId.set(a.quiz_id, mapAttempt(a));
      }
    }

    const resultByAttemptId = new Map<string, any>();
    const resultByQuizId = new Map<string, any>();
    for (const r of releasedResults) {
      if (r.attempt_id && !resultByAttemptId.has(r.attempt_id)) {
        resultByAttemptId.set(r.attempt_id, r);
      }
      if (r.quiz_id && !resultByQuizId.has(r.quiz_id)) {
        resultByQuizId.set(r.quiz_id, r);
      }
    }

    const list = (quizzes ?? []).map((r: any) => {
      const q = mapQuiz(r);
      const className = Array.isArray(r.classes) ? r.classes[0]?.name : r.classes?.name;
      const subjectName = Array.isArray(r.subjects) ? r.subjects[0]?.name : r.subjects?.name;
      const offeringName = Array.isArray(r.online_offerings) ? r.online_offerings[0]?.title : r.online_offerings?.title;
      let contextLabel = 'General';
      if (className && subjectName) {
        contextLabel = `${className} • ${subjectName}`;
      } else if (offeringName) {
        contextLabel = offeringName;
      }
      const items = (r.items ?? []) as any[];
      const totalMarks = items.reduce((acc, it) => acc + (Number(it.marks) || 0), 0);
      let rawAttempt = attemptByQuizId.get(q.id) ?? null;
      if (rawAttempt) {
        const released = resultByAttemptId.get(rawAttempt.id) ?? resultByQuizId.get(q.id);
        if (rawAttempt.state === 'scored' && released) {
          rawAttempt = {
            ...rawAttempt,
            score: released.score != null ? Number(released.score) : null,
            maxScore: released.max_score != null ? Number(released.max_score) : null,
          };
        } else {
          rawAttempt = {
            ...rawAttempt,
            score: null,
            maxScore: rawAttempt.maxScore ?? totalMarks,
          };
        }
      }
      return {
        quiz: q,
        contextLabel,
        totalMarks,
        questionCount: items.length,
        attempt: rawAttempt,
      };
    });
    rememberLearnerQuizzes(schoolId, studentId, list.map(item => item.quiz), version);
    return list;
  },

  /** Publish an existing quiz via server validation RPC. */
  /**
   * Hand-in date, when pupils see the answers, and the AI check (a teacher of the class and
   * subject, or leadership). An AI-drafted quiz cannot be published until aiChecked is true.
   */
  async setHomeworkSettings(quizId: string, s: { dueDate: string | null; dueTime?: string | null; revealAnswers: 'after_finish' | 'after_due'; aiDrafted: boolean; aiChecked: boolean | null }): Promise<void> {
    if (isMockEnv()) return;
    const { error } = await supabase.rpc('set_learning_quiz_homework_settings', {
      p_quiz_id: quizId, p_due_date: s.dueDate, p_reveal_answers: s.revealAnswers, p_ai_drafted: s.aiDrafted, p_ai_checked: s.aiChecked,
      p_due_time: s.dueDate && s.dueTime ? s.dueTime : null,
    });
    if (error) throw new Error(`The quiz settings could not be saved: ${error.message}`);
  },

  /** Checked, published quizzes of the same subject and year in the school, to reuse for this class. */
  async listReusableQuizzes(classId: string, subjectId: string): Promise<Array<{ quizId: string; title: string; className: string; madeBy: string | null; questionCount: number; publishedAt: string }>> {
    if (isMockEnv()) return [];
    const { data, error } = await supabase.rpc('list_reusable_quizzes', { p_class_id: classId, p_subject_id: subjectId });
    if (error) throw new Error(`Quizzes to reuse could not be loaded: ${error.message}`);
    return ((data ?? []) as any[]).map((r) => ({ quizId: r.quiz_id, title: r.title, className: r.class_name, madeBy: r.made_by ?? null, questionCount: Number(r.question_count ?? 0), publishedAt: r.published_at }));
  },

  /** The questions of a reusable quiz, as drafts for a new quiz for this class. */
  async getReusableQuizQuestions(quizId: string, classId: string, subjectId: string): Promise<{ title: string; instructions: string | null; questions: QuizQuestionDraft[] }> {
    const { data, error } = await supabase.rpc('get_reusable_quiz_questions', { p_quiz_id: quizId, p_class_id: classId, p_subject_id: subjectId });
    if (error) throw new Error(`This quiz could not be copied: ${error.message}`);
    const d = data as any;
    return {
      title: d?.title ?? '',
      instructions: d?.instructions ?? null,
      questions: ((d?.items ?? []) as any[]).map((it) => ({
        questionType: it.question_type, prompt: it.prompt, options: it.options, answerKey: it.answer_key ?? {}, marks: Number(it.marks ?? 1),
      })),
    };
  },

  /** A pupil's own finished attempt: their answers, the right answers and the explanations, when allowed. */
  async getMyQuizReview(attemptId: string): Promise<QuizReview> {
    const { data, error } = await supabase.rpc('get_my_quiz_review', { p_attempt_id: attemptId });
    if (error) throw new Error(`The answers could not be loaded: ${error.message}`);
    const d = data as any;
    if (!d?.available) return { available: false, reason: d?.reason ?? 'not_finished', from: d?.from ?? null };
    return {
      available: true,
      items: ((d.items ?? []) as any[]).map((it) => ({
        questionId: it.question_id, questionType: it.question_type, prompt: it.prompt, options: it.options,
        correctOptionId: typeof it.correct_option_id === 'string' ? it.correct_option_id : null,
        correct: typeof it.correct === 'boolean' ? it.correct : null,
        explanation: it.explanation ?? null, myAnswer: it.my_answer ?? null, isCorrect: Boolean(it.is_correct),
      })),
    };
  },

  async publishQuiz(quizId: string): Promise<void> {
    if (isMockEnv()) return;
    const { error } = await supabase.rpc('publish_learning_quiz', {
      p_quiz_id: quizId,
    });
    if (error) throw new Error(`quiz.publishQuiz: ${error.message}`);
  },

  /** Soft-archive an existing quiz via authorized server RPC. */
  async archiveQuiz(quizId: string): Promise<void> {
    if (isMockEnv()) return;
    const { error } = await supabase.rpc('archive_learning_quiz', {
      p_quiz_id: quizId,
    });
    if (error) throw new Error(`quiz.archiveQuiz: ${error.message}`);
  },

  /** Start (or resume) a draft attempt — weak-network friendly, authoritative auth.uid(). */
  async startOrResumeAttempt(input: {
    schoolId?: string;
    quizId: string;
    studentId?: string;
    /** A parent doing the quiz on their phone as their child ("Start it with Amari"). */
    forChild?: boolean;
  }): Promise<QuizAttempt> {
    if (isMockEnv()) throw new Error('quiz.startAttempt: unavailable without live database');
    const { data: attemptId, error } = await supabase.rpc('start_learning_quiz_attempt', {
      p_quiz_id: input.quizId,
      ...(input.forChild && input.studentId ? { p_student_id: input.studentId } : {}),
    });
    if (error || !attemptId) {
      throw new Error(`quiz.startAttempt: ${error?.message ?? 'could not start quiz attempt'}`);
    }

    const { data, error: readErr } = await supabase
      .from('learning_quiz_attempts')
      .select('id, quiz_id, student_id, attempt_no, state, answers, expires_at, started_at, submitted_at')
      .eq('id', attemptId)
      .maybeSingle();
    if (readErr || !data) throw new Error(`quiz.startAttempt(read): ${readErr?.message ?? 'attempt not found'}`);
    return mapAttempt(data);
  },

  /** Get latest or exact attempt for a learner without starting a new attempt. Uses secure server-side RPC to mask unreleased scores. */
  async getLearnerQuizAttempt(quizId: string, attemptId?: string, childStudentId?: string): Promise<QuizAttempt | null> {
    if (isMockEnv()) return null;
    // A parent loads their child's attempt; the pupil loads their own.
    const { data, error } = childStudentId
      ? await supabase.rpc('get_child_quiz_attempt', { p_quiz_id: quizId, p_student_id: childStudentId, p_attempt_id: attemptId ?? null })
      : await supabase.rpc('get_learner_quiz_attempt', { p_quiz_id: quizId, p_attempt_id: attemptId ?? null });
    if (error) throw new Error(`quiz.getLearnerQuizAttempt: ${error.message}`);
    if (data) {
      return mapAttempt(data);
    }
    return null;
  },

  async saveDraft(attemptId: string, answers: QuizAnswers): Promise<void> {
    if (isMockEnv()) throw new Error('quiz.saveDraft: unavailable without live database');
    const { data, error } = await supabase
      .from('learning_quiz_attempts')
      .update({ answers, updated_at: new Date().toISOString() })
      .eq('id', attemptId)
      .eq('state', 'draft')
      .select('id');
    if (error) throw new Error(`quiz.saveDraft: ${error.message}`);
    if (!data || data.length === 0) {
      throw new Error('quiz.saveDraft: attempt is no longer active or writable');
    }
  },

  /** Submit → deterministic score → learning_results (result_source = quiz). */
  async submitAttempt(attemptId: string, answers: QuizAnswers, childStudentId?: string): Promise<QuizAttempt> {
    if (isMockEnv()) throw new Error('quiz.submitAttempt: unavailable without live database');
    const { error } = await supabase.rpc('submit_learning_quiz_attempt', {
      p_attempt_id: attemptId,
      p_answers: answers,
    });
    if (error) throw new Error(`quiz.submitAttempt: ${error.message}`);

    const { data: attRow, error: readErr } = await supabase
      .from('learning_quiz_attempts')
      .select('id, quiz_id, student_id, attempt_no, state, answers, expires_at, started_at, submitted_at')
      .eq('id', attemptId)
      .maybeSingle();
    if (readErr || !attRow) throw new Error(`quiz.submitAttempt(read): ${readErr?.message ?? 'attempt not found'}`);

    const sanitized = await quizService.getLearnerQuizAttempt(attRow.quiz_id, attemptId, childStudentId);
    if (sanitized) return sanitized;

    return mapAttempt(attRow);
  },

  /**
   * List student submissions and scored results for a quiz (teacher/staff view via secure RPC).
   */
  async listQuizSubmissions(quizId: string): Promise<Array<{
    attemptId: string;
    studentId: string;
    admissionNumber: string;
    studentName: string;
    attemptNo: number;
    state: string;
    score: number | null;
    maxScore: number | null;
    percentage: number | null;
    gradeLabel: string | null;
    submittedAt: string | null;
  }>> {
    if (isMockEnv()) return [];
    const { data, error } = await supabase.rpc('get_staff_quiz_submissions', {
      p_quiz_id: quizId,
    });

    if (error) throw new Error(`quiz.listQuizSubmissions: ${error.message}`);
    if (!data || !Array.isArray(data)) return [];

    return data.map((row: any) => {
      const score = row.score !== null ? Number(row.score) : null;
      const maxScore = row.max_score !== null ? Number(row.max_score) : null;
      const percentage = (score !== null && maxScore !== null && maxScore > 0)
        ? Math.round((score / maxScore) * 100)
        : null;
      return {
        attemptId: row.attempt_id,
        studentId: row.student_id,
        admissionNumber: row.admission_number ?? '—',
        studentName: row.student_name ?? 'Student',
        attemptNo: Number(row.attempt_no ?? 1),
        state: row.state,
        score,
        maxScore,
        percentage,
        gradeLabel: percentage !== null ? `${percentage}%` : null,
        submittedAt: row.submitted_at ?? row.updated_at ?? null,
      };
    });
  },

  /** Client-side preview of the same deterministic scorer (UI feedback). */
  previewScore: scoreQuiz,
};
