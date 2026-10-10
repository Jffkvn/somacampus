/**
 * Unit & integration tests for Phase A: Teacher Quiz Authoring & Physical Access.
 * Tests domain question creation, draft validation rules, migration schema contracts,
 * and service RPC integrations.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createDefaultQuestion,
  validateQuizDraft,
  scoreQuiz,
} from '../modules/learning/quizDomain';

const { mockRpc, mockFrom } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: mockRpc,
    from: mockFrom,
  },
}));

import { quizService } from '../modules/learning/quizService';

const REAL_URL = 'https://prod-real-db.supabase.co';
const origNodeEnv = process.env.NODE_ENV;
const origViteUrl = (import.meta.env as any).VITE_SUPABASE_URL;

function forceProductionEnv() {
  process.env.NODE_ENV = 'production';
  (import.meta.env as any).VITE_SUPABASE_URL = REAL_URL;
}

function restoreEnv() {
  process.env.NODE_ENV = origNodeEnv;
  (import.meta.env as any).VITE_SUPABASE_URL = origViteUrl;
}

const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');
function getMigration(filename: string): string {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf8');
}

describe('Phase A — Quiz Domain & Validation', () => {
  it('creates valid default question structures for each question type', () => {
    const mcq = createDefaultQuestion('mcq');
    expect(mcq.questionType).toBe('mcq');
    expect(Array.isArray(mcq.options)).toBe(true);
    expect((mcq.options as any[]).length).toBe(2);
    expect(mcq.answerKey.correct_option_id).toBe('opt_1');
    expect(mcq.marks).toBe(1);

    const tf = createDefaultQuestion('true_false');
    expect(tf.questionType).toBe('true_false');
    expect(tf.answerKey.correct).toBe(true);
    expect(tf.marks).toBe(1);

    const matching = createDefaultQuestion('matching');
    expect(matching.questionType).toBe('matching');
    expect((matching.answerKey.correct_pairs as any[]).length).toBe(2);
    expect(matching.marks).toBe(2);

    const short = createDefaultQuestion('short_answer');
    expect(short.questionType).toBe('short_answer');
    expect((short.answerKey.accepted as string[]).length).toBe(1);
    expect(short.marks).toBe(1);
  });

  it('validates quiz draft title and parent context requirements', () => {
    const validQ = createDefaultQuestion('mcq');
    validQ.prompt = 'What is 2 + 2?';
    validQ.options = [
      { id: 'opt_1', text: '4' },
      { id: 'opt_2', text: '5' },
    ];
    validQ.answerKey = { correct_option_id: 'opt_1' };

    // Empty title
    expect(
      validateQuizDraft({
        title: '   ',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [validQ],
      }),
    ).toBe('Quiz title is required.');

    // Missing class or subject when neither online offering nor sequence provided
    expect(
      validateQuizDraft({
        title: 'Math Quiz',
        questions: [validQ],
      }),
    ).toBe('Select an academic class or online offering context.');

    // Class provided but subject missing
    expect(
      validateQuizDraft({
        title: 'Math Quiz',
        classId: 'class-1',
        questions: [validQ],
      }),
    ).toBe('Select a subject for the physical class context.');

    // Online offering satisfies parent context
    expect(
      validateQuizDraft({
        title: 'Online Offering Quiz',
        onlineOfferingId: 'offering-1',
        questions: [validQ],
      }),
    ).toBeNull();
  });

  it('validates question count and per-question prompts', () => {
    // 0 questions
    expect(
      validateQuizDraft({
        title: 'Math Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [],
      }),
    ).toBe('Add at least one question before publishing.');

    // Draft mode allows 0 questions
    expect(
      validateQuizDraft(
        {
          title: 'Math Quiz',
          classId: 'class-1',
          subjectId: 'sub-1',
          questions: [],
        },
        'draft',
      ),
    ).toBeNull();

    // Blank prompt
    const blankPromptQ = createDefaultQuestion('mcq');
    blankPromptQ.prompt = '   ';
    expect(
      validateQuizDraft({
        title: 'Math Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [blankPromptQ],
      }),
    ).toBe('Question 1: Prompt text is required.');
  });

  it('validates MCQ specific constraints', () => {
    const q = createDefaultQuestion('mcq');
    q.prompt = 'Choose one:';

    // Less than 2 options
    q.options = [{ id: 'opt_1', text: 'Single option' }];
    expect(
      validateQuizDraft({
        title: 'MCQ Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [q],
      }),
    ).toBe('Question 1 (MCQ): Provide at least 2 choices.');

    // Blank option text
    q.options = [
      { id: 'opt_1', text: 'Option A' },
      { id: 'opt_2', text: '   ' },
    ];
    expect(
      validateQuizDraft({
        title: 'MCQ Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [q],
      }),
    ).toBe('Question 1 (MCQ): Fill in text for all options.');

    // Invalid correct_option_id
    q.options = [
      { id: 'opt_1', text: 'Option A' },
      { id: 'opt_2', text: 'Option B' },
    ];
    q.answerKey = { correct_option_id: 'opt_999' };
    expect(
      validateQuizDraft({
        title: 'MCQ Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [q],
      }),
    ).toBe('Question 1 (MCQ): Select which option is the correct answer.');
  });

  it('validates Matching and Short Answer specific constraints', () => {
    // Matching with fewer than 2 pairs
    const matchQ = createDefaultQuestion('matching');
    matchQ.prompt = 'Match terms:';
    matchQ.answerKey = { correct_pairs: [{ left: 'A', right: '1' }] };
    expect(
      validateQuizDraft({
        title: 'Match Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [matchQ],
      }),
    ).toBe('Question 1 (Matching): Provide at least 2 pairs to match.');

    // Matching with empty item in pair
    matchQ.answerKey = {
      correct_pairs: [
        { left: 'A', right: '1' },
        { left: '   ', right: '2' },
      ],
    };
    expect(
      validateQuizDraft({
        title: 'Match Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [matchQ],
      }),
    ).toBe('Question 1 (Matching): Fill in both left and right terms for all pairs.');

    // Short answer with empty accepted keys
    const shortQ = createDefaultQuestion('short_answer');
    shortQ.prompt = 'Enter capital of Uganda:';
    shortQ.answerKey = { accepted: ['   '] };
    expect(
      validateQuizDraft({
        title: 'Short Answer Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [shortQ],
      }),
    ).toBe('Question 1 (Short Answer): Provide at least one accepted answer.');

    // Negative or zero marks
    shortQ.answerKey = { accepted: ['Kampala'] };
    shortQ.marks = 0;
    expect(
      validateQuizDraft({
        title: 'Short Answer Quiz',
        classId: 'class-1',
        subjectId: 'sub-1',
        questions: [shortQ],
      }),
    ).toBe('Question 1: Marks must be greater than 0.');
  });
});

describe('Phase A — Migration Schema & Security Contracts', () => {
  const sql = getMigration('20261001000001_teacher_quiz_authoring_and_physical_access.sql');

  it('relaxes learning_quiz_parent_present to support physical class_id', () => {
    expect(sql).toContain('ALTER TABLE public.learning_quizzes');
    expect(sql).toContain('DROP CONSTRAINT IF EXISTS learning_quiz_parent_present');
    expect(sql).toContain('class_id, teaching_sequence_id, online_offering_id');
  });

  it('adds physical association columns and status column to learning_quizzes', () => {
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.classes(id)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES public.subjects(id)');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS stream_id UUID REFERENCES public.streams(id)');
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft'");
    expect(sql).toContain("status IN ('draft', 'published', 'archived')");
  });

  it('relaxes learning_results_target_present for deterministic quiz scoring', () => {
    expect(sql).toContain('ALTER TABLE public.learning_results');
    expect(sql).toContain('DROP CONSTRAINT IF EXISTS learning_results_target_present');
    expect(sql).toContain("result_source = 'quiz' AND quiz_id IS NOT NULL");
  });

  it('implements get_staff_quiz_details RPC with strict staff-only gate', () => {
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_staff_quiz_details(p_quiz_id UUID)');
    expect(sql).toContain('SECURITY DEFINER');
    expect(sql).toContain("is_school_staff_role(v_quiz.school_id, 'admin', 'principal', 'teacher')");
    expect(sql).toContain('answer_key');
  });

  it('implements save_learning_quiz_draft RPC with immutability on assessed quizzes', () => {
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.save_learning_quiz_draft(');
    expect(sql).toContain('CANNOT_MUTATE_ASSESSED_QUIZ');
  });

  it('enforces multi-tenant school isolation on draft saves', () => {
    expect(sql).toContain('cross-school quiz modification prohibited');
    expect(sql).toContain('cross-school question modification prohibited');
    expect(sql).toContain('class does not belong to caller school');
    expect(sql).toContain('subject does not belong to caller school');
  });

  it('implements server-side publish RPC with completeness checks', () => {
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.publish_learning_quiz(p_quiz_id UUID)');
    expect(sql).toContain('publish_learning_quiz: quiz must contain at least one question');
    expect(sql).toContain('publish_learning_quiz: multiple choice questions require at least 2 options');
    expect(sql).toContain('publish_learning_quiz: matching questions require at least 2 pairs');
  });

  it('implements attempt update trigger preventing state regressions', () => {
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.check_learning_quiz_attempt_update()');
    expect(sql).toContain('CANNOT_MUTATE_SCORED_ATTEMPT');
    expect(sql).toContain('CANNOT_RESET_SUBMITTED_ATTEMPT');
    expect(sql).toContain('CANNOT_MUTATE_ATTEMPT_IDENTITY');
  });

  it('grants learner read access for physically enrolled students', () => {
    expect(sql).toContain('CREATE POLICY learning_quizzes_learner_read');
    expect(sql).toContain('student_enrolments se');
    expect(sql).toContain("se.status = 'active'");
    expect(sql).toContain('SELECT se.class_id FROM public.student_enrolments se');
  });
});

describe('Phase A — Service RPC Integration', () => {
  beforeEach(() => {
    forceProductionEnv();
    vi.clearAllMocks();
  });

  afterEach(() => {
    restoreEnv();
  });

  it('saveQuizDraft passes validated draft to save_learning_quiz_draft RPC', async () => {
    const q = createDefaultQuestion('mcq');
    q.prompt = 'What is the speed of light?';
    q.options = [
      { id: 'opt_1', text: '300,000 km/s' },
      { id: 'opt_2', text: '150,000 km/s' },
    ];
    q.answerKey = { correct_option_id: 'opt_1' };
    q.marks = 2;

    mockRpc.mockResolvedValueOnce({
      data: 'new-quiz-uuid-123',
      error: null,
    });

    const quizId = await quizService.saveQuizDraft({
      schoolId: 'school-1',
      title: 'Physics Diagnostic',
      classId: 'class-1',
      subjectId: 'subject-1',
      passMark: 50,
      timeLimitSeconds: 1200,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowRetakes: false,
      questions: [q],
    });

    expect(quizId).toBe('new-quiz-uuid-123');
    expect(mockRpc).toHaveBeenCalledWith(
      'save_learning_quiz_draft',
      expect.objectContaining({
        p_quiz: expect.objectContaining({
          school_id: 'school-1',
          title: 'Physics Diagnostic',
          class_id: 'class-1',
          subject_id: 'subject-1',
          pass_mark: 50,
          time_limit_seconds: 1200,
          shuffle_questions: true,
          shuffle_options: true,
          allow_retakes: false,
        }),
        p_items: expect.arrayContaining([
          expect.objectContaining({
            question_type: 'mcq',
            prompt: 'What is the speed of light?',
            marks: 2,
            sort_order: 1,
          }),
        ]),
      }),
    );
  });

  it('saveAndPublishQuiz invokes save_and_publish_learning_quiz RPC atomically', async () => {
    const q = createDefaultQuestion('mcq');
    q.prompt = 'What is the speed of light?';
    q.options = [
      { id: 'opt_1', text: '300,000 km/s' },
      { id: 'opt_2', text: '150,000 km/s' },
    ];
    q.answerKey = { correct_option_id: 'opt_1' };
    q.marks = 2;

    mockRpc.mockResolvedValueOnce({
      data: 'published-quiz-uuid-456',
      error: null,
    });

    const quizId = await quizService.saveAndPublishQuiz({
      schoolId: 'school-1',
      title: 'Physics Diagnostic Published',
      classId: 'class-1',
      subjectId: 'subject-1',
      questions: [q],
    });

    expect(quizId).toBe('published-quiz-uuid-456');
    expect(mockRpc).toHaveBeenCalledWith(
      'save_and_publish_learning_quiz',
      expect.objectContaining({
        p_quiz: expect.objectContaining({
          school_id: 'school-1',
          title: 'Physics Diagnostic Published',
        }),
      }),
    );
  });

  it('saveQuizDraft correctly populates matching question learner options', async () => {
    const matchQ = createDefaultQuestion('matching');
    matchQ.prompt = 'Match countries and capitals:';
    matchQ.answerKey = {
      correct_pairs: [
        { left: 'Uganda', right: 'Kampala' },
        { left: 'Kenya', right: 'Nairobi' },
      ],
    };
    matchQ.marks = 4;

    mockRpc.mockResolvedValueOnce({
      data: 'matching-quiz-uuid',
      error: null,
    });

    await quizService.saveQuizDraft({
      schoolId: 'school-1',
      title: 'Geography Quiz',
      classId: 'class-1',
      subjectId: 'subject-1',
      questions: [matchQ],
    });

    expect(mockRpc).toHaveBeenCalledWith(
      'save_learning_quiz_draft',
      expect.objectContaining({
        p_items: [
          expect.objectContaining({
            question_type: 'matching',
            options: expect.objectContaining({
              left: ['Uganda', 'Kenya'],
              right: expect.arrayContaining(['Kampala', 'Nairobi']),
            }),
          }),
        ],
      }),
    );
  });

  it('saveQuizDraft allows partial/incomplete drafts in draft mode', async () => {
    mockRpc.mockResolvedValueOnce({
      data: 'draft-quiz-uuid',
      error: null,
    });

    // An incomplete question (no prompt, no class set) saves fine in draft mode
    const incompleteQ = createDefaultQuestion('mcq');
    incompleteQ.prompt = '';

    const savedId = await quizService.saveQuizDraft({
      schoolId: 'school-1',
      title: 'Incomplete Draft',
      isPublished: false,
      questions: [incompleteQ],
    });

    expect(savedId).toBe('draft-quiz-uuid');
    expect(mockRpc).toHaveBeenCalledWith('save_learning_quiz_draft', expect.anything());
  });

  it('saveQuizDraft fails locally before RPC if draft violates title requirement', async () => {
    await expect(
      quizService.saveQuizDraft({
        schoolId: 'school-1',
        title: '',
        classId: 'class-1',
        subjectId: 'subject-1',
        questions: [],
      }),
    ).rejects.toThrow('Quiz title is required.');

    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('publishQuiz calls publish_learning_quiz RPC', async () => {
    mockRpc.mockResolvedValueOnce({ error: null });

    await quizService.publishQuiz('quiz-abc');

    expect(mockRpc).toHaveBeenCalledWith('publish_learning_quiz', {
      p_quiz_id: 'quiz-abc',
    });
  });

  it('startOrResumeAttempt calls start_learning_quiz_attempt without insecure fallback', async () => {
    mockRpc.mockResolvedValueOnce({ data: 'attempt-uuid-456', error: null });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: 'attempt-uuid-456',
              quiz_id: 'quiz-1',
              student_id: 'student-1',
              attempt_no: 1,
              state: 'draft',
              answers: {},
            },
            error: null,
          }),
        }),
      }),
    });

    const attempt = await quizService.startOrResumeAttempt({
      schoolId: 'school-1',
      quizId: 'quiz-1',
      studentId: 'student-1',
    });

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('start_learning_quiz_attempt', {
      p_quiz_id: 'quiz-1',
    });
    expect(attempt.id).toBe('attempt-uuid-456');
  });

  it('scoreQuiz awards marks deterministically with optionId or option_id', () => {
    const questions = [
      {
        id: 'q1',
        questionType: 'mcq' as const,
        prompt: 'MCQ question',
        options: [{ id: 'opt_1', text: 'Option 1' }],
        answerKey: { correct_option_id: 'opt_1' },
        defaultMarks: 2,
      },
    ];
    const items = [{ questionId: 'q1', marks: 2 }];

    // camelCase optionId
    const resCamel = scoreQuiz(questions, items, { q1: { optionId: 'opt_1' } });
    expect(resCamel.score).toBe(2);
    expect(resCamel.breakdown.q1.correct).toBe(true);

    // snake_case option_id
    const resSnake = scoreQuiz(questions, items, { q1: { option_id: 'opt_1' } });
    expect(resSnake.score).toBe(2);
    expect(resSnake.breakdown.q1.correct).toBe(true);

    // incorrect
    const resWrong = scoreQuiz(questions, items, { q1: { option_id: 'opt_wrong' } });
    expect(resWrong.score).toBe(0);
    expect(resWrong.breakdown.q1.correct).toBe(false);
  });

  it('scoreQuiz awards marks deterministically across all 4 types with case-sensitivity and fractional marks [F1]', () => {
    const questions = [
      {
        id: 'q1',
        questionType: 'mcq' as const,
        prompt: 'MCQ question',
        options: [{ id: 'opt_1', text: 'Option 1' }],
        answerKey: { correct_option_id: 'opt_1' },
        defaultMarks: 1.5,
      },
      {
        id: 'q2',
        questionType: 'true_false' as const,
        prompt: 'True or False',
        options: [],
        answerKey: { correct: true },
        defaultMarks: 1.0,
      },
      {
        id: 'q3',
        questionType: 'short_answer' as const,
        prompt: 'Capital of Uganda?',
        options: [],
        answerKey: { accepted: ['Kampala'], case_sensitive: true },
        defaultMarks: 1.5,
      },
      {
        id: 'q4',
        questionType: 'matching' as const,
        prompt: 'Match countries to capitals',
        options: { left: ['Uganda', 'Kenya'], right: ['Kampala', 'Nairobi'] },
        answerKey: { correct_pairs: [{ left: 'Uganda', right: 'Kampala' }, { left: 'Kenya', right: 'Nairobi' }] },
        defaultMarks: 2.0,
      },
    ];
    const items = [
      { questionId: 'q1', marks: 1.5 },
      { questionId: 'q2', marks: 1.0 },
      { questionId: 'q3', marks: 1.5 },
      { questionId: 'q4', marks: 2.0 },
    ];

    // Perfect submission
    const resPerfect = scoreQuiz(questions, items, {
      q1: { optionId: 'opt_1' },
      q2: { value: true },
      q3: { text: 'Kampala' },
      q4: { pairs: [{ left: 'Uganda', right: 'Kampala' }, { left: 'Kenya', right: 'Nairobi' }] },
    });
    expect(resPerfect.score).toBe(6.0);
    expect(resPerfect.maxScore).toBe(6.0);
    expect(resPerfect.breakdown.q1.correct).toBe(true);
    expect(resPerfect.breakdown.q2.correct).toBe(true);
    expect(resPerfect.breakdown.q3.correct).toBe(true);
    expect(resPerfect.breakdown.q4.correct).toBe(true);

    // Short answer case sensitivity test (case_sensitive: true, lowercase given -> 0)
    const resWrongCase = scoreQuiz(questions, items, {
      q1: { optionId: 'opt_1' },
      q2: { value: true },
      q3: { text: 'kampala' },
      q4: { pairs: [{ left: 'Uganda', right: 'Kampala' }, { left: 'Kenya', right: 'Nairobi' }] },
    });
    expect(resWrongCase.score).toBe(4.5);
    expect(resWrongCase.breakdown.q3.correct).toBe(false);

    // Matching duplicate left test (bijection failure -> 0)
    const resDupLeft = scoreQuiz(questions, items, {
      q1: { optionId: 'opt_1' },
      q2: { value: true },
      q3: { text: 'Kampala' },
      q4: { pairs: [{ left: 'Uganda', right: 'Kampala' }, { left: 'Uganda', right: 'Kampala' }] },
    });
    expect(resDupLeft.score).toBe(4.0);
    expect(resDupLeft.breakdown.q4.correct).toBe(false);
  });

  it('getLearnerQuizAttempt distinguishes latest attempt vs explicit attempt ID [F2]', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        id: 'attempt-101',
        quiz_id: 'quiz-1',
        student_id: 'student-1',
        attempt_no: 1,
        state: 'scored',
        score: 5,
        max_score: 5,
        answers: {},
      },
      error: null,
    });

    // 1. Fetch latest attempt without attemptId
    const latest = await quizService.getLearnerQuizAttempt('quiz-1');
    expect(mockRpc).toHaveBeenCalledWith('get_learner_quiz_attempt', {
      p_quiz_id: 'quiz-1',
      p_attempt_id: null,
    });
    expect(latest?.id).toBe('attempt-101');
    expect(latest?.state).toBe('scored');

    // 2. Fetch specific attempt with attemptId
    mockRpc.mockResolvedValueOnce({
      data: {
        id: 'attempt-explicit-999',
        quiz_id: 'quiz-1',
        student_id: 'student-1',
        attempt_no: 2,
        state: 'draft',
        answers: {},
      },
      error: null,
    });

    const specific = await quizService.getLearnerQuizAttempt('quiz-1', 'attempt-explicit-999');
    expect(mockRpc).toHaveBeenCalledWith('get_learner_quiz_attempt', {
      p_quiz_id: 'quiz-1',
      p_attempt_id: 'attempt-explicit-999',
    });
    expect(specific?.id).toBe('attempt-explicit-999');
  });

  it('migration 20261002000001 enforces school ownership on all academic references & foreign questions [F3, F4]', () => {
    const migration = getMigration('20261002000001_phase_a_fifth_review_hardening.sql');

    // F3: Academic references school ownership
    expect(migration).toContain('save_learning_quiz_draft: class does not belong to specified school');
    expect(migration).toContain('save_learning_quiz_draft: subject does not belong to specified school');
    expect(migration).toContain('save_learning_quiz_draft: online offering does not belong to specified school');
    expect(migration).toContain('save_learning_quiz_draft: stream does not belong to specified class');
    expect(migration).toContain('save_learning_quiz_draft: question belongs to another school');

    // F4: Shared complete publication validator
    expect(migration).toContain('validate_learning_quiz_payload_items');
    expect(migration).toContain('validate_learning_quiz: multiple choice option text cannot be blank');
    expect(migration).toContain('validate_learning_quiz: matching pairs must have unique left items');
    expect(migration).toContain('validate_learning_quiz: short answer accepted list cannot contain blank entries');

    // F1: Numeric marks persistence (NUMERIC(6,2), no ::INT cast on item marks)
    expect(migration).toContain('COALESCE((v_item->>\'marks\')::NUMERIC(6,2), 1.00)');
    expect(migration).not.toContain('(v_item->>\'marks\')::INT');
  });

  it('getStaffQuizDetails retrieves questions including answer keys via RPC', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        quiz: {
          id: 'quiz-abc',
          school_id: 'school-1',
          title: 'Staff Quiz View',
          is_published: true,
          status: 'published',
          pass_mark: 70,
        },
        items: [
          {
            marks: 3,
            sort_order: 1,
            question: {
              id: 'q-1',
              question_type: 'mcq',
              prompt: 'Sample Question',
              options: [{ id: 'opt_1', text: 'Answer' }],
              answer_key: { correct_option_id: 'opt_1' },
              default_marks: 3,
            },
          },
        ],
      },
      error: null,
    });

    const result = await quizService.getStaffQuizDetails('quiz-abc');
    expect(result).not.toBeNull();
    expect(result?.quiz.title).toBe('Staff Quiz View');
    expect(result?.items.length).toBe(1);
    expect(result?.items[0].question.answerKey).toEqual({ correct_option_id: 'opt_1' });
    expect(result?.items[0].marks).toBe(3);
    expect(mockRpc).toHaveBeenCalledWith('get_staff_quiz_details', { p_quiz_id: 'quiz-abc' });
  });
});
