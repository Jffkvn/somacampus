import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import { scoreQuiz } from '../src/modules/learning/quizDomain.ts';

const env = { ...Object.fromEntries(
  (fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
), ...process.env };

const loginPassword = env.TEST_LOGIN_PASSWORD;
if (!loginPassword) throw new Error('TEST_LOGIN_PASSWORD is required; credentials must not be embedded in this script.');

const db = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

async function asUser(email, password = loginPassword) {
  const c = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await c.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.session) throw new Error(`login ${email}: ${error?.message}`);
  return c;
}

console.log('======================================================================');
console.log('  SomaCampus Phase A Live PostgreSQL E2E Verification & Closure Suite ');
console.log('======================================================================');

// Authenticated actors for role-boundary tests
const adminClient = await asUser('admin@somacampus.ug');
const davidClient = await asUser('david.m@graceschool.ac.ug'); // Allocated teacher for Stage 5 Science
const sarahClient = await asUser('teacher@somacampus.ug'); // Unallocated teacher
const studentClient = await asUser('student@somacampus.ug'); // Student Amari (Stage 5)
const parentClient = await asUser('parent@somacampus.ug'); // Guardian Florence

// Live fixtures
const schoolId = '22222222-2222-2222-2222-222222222222';
const classId = '55555555-5555-5555-5555-555555555551'; // Stage 5
const scienceSubjectId = '77777777-7777-7777-7777-777777777773'; // Science
const gpSubjectId = '23075fd7-626e-450b-9cbd-8da069452e8e'; // Global Perspectives
const onlineOfferingId = '773672ae-5d38-4dfe-8bc3-baea98ab2c82'; // P5 Maths 1-to-1

console.log(`✓ Active School: Grace's Cambridge Centre (${schoolId})`);
console.log(`✓ Actors: Admin=Grace, David=Allocated Science Teacher, Sarah=Unallocated Teacher, Student=Amari, Parent=Florence\n`);

// Track created probe resources for strictly scoped cleanup
const cleanupResourceIds = {
  quizzes: new Set(),
  questions: new Set(),
  attempts: new Set(),
  results: new Set(),
  otherClasses: new Set(),
  otherSubjects: new Set(),
  otherSchools: new Set(),
};

let suiteError = null;
const probeSummary = [];

try {
  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 1: Deterministic Scorer RPC (4-Type Parity, Canonical Keys, Case Sensitivity & Numeric Marks [F1])
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('[Probe 1] Testing score_quiz_answers RPC with 4-type parity, canonical keys, case-sensitivity and numeric marks [F1]...');
  const testItems = [
    {
      question_id: 'q-mcq-1',
      question_type: 'mcq',
      marks: 1.5,
      answer_key: { correct_option_id: 'opt_correct' },
    },
    {
      question_id: 'q-tf-1',
      question_type: 'true_false',
      marks: 1.0,
      answer_key: { correct: true }, // Canonical key
    },
    {
      question_id: 'q-short-1',
      question_type: 'short_answer',
      marks: 1.5,
      answer_key: { accepted: ['Kampala', 'KLA'], case_sensitive: true }, // Canonical keys
    },
    {
      question_id: 'q-matching-1',
      question_type: 'matching',
      marks: 2.0,
      answer_key: {
        correct_pairs: [
          { left: 'Uganda', right: 'Kampala' },
          { left: 'Kenya', right: 'Nairobi' },
        ],
      },
    },
  ];

  const tsQuestions = testItems.map((item) => ({
    id: item.question_id,
    schoolId,
    questionType: item.question_type,
    prompt: `Test ${item.question_type}`,
    options: item.question_type === 'mcq' ? [{ id: 'opt_correct', text: 'Correct' }, { id: 'opt_wrong', text: 'Wrong' }] : undefined,
    answerKey: item.answer_key,
    defaultMarks: item.marks,
  }));
  const tsItems = testItems.map((item) => ({
    quizId: 'probe-quiz-1',
    questionId: item.question_id,
    marks: item.marks,
    sortOrder: 1,
    isActive: true,
  }));

  // 1a. Test all 4 correct with camelCase answers (UI shape)
  const answersCamel = {
    'q-mcq-1': { optionId: 'opt_correct' },
    'q-tf-1': { value: true },
    'q-short-1': { text: 'Kampala' },
    'q-matching-1': {
      pairs: [
        { left: 'Kenya', right: 'Nairobi' },
        { left: 'Uganda', right: 'Kampala' },
      ],
    },
  };
  const { data: scoreResCamel, error: scoreErrCamel } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersCamel,
  });
  const tsScoreCamel = scoreQuiz(tsQuestions, tsItems, answersCamel);
  if (scoreErrCamel || Number(scoreResCamel?.score) !== 6.0 || Number(scoreResCamel?.max_score) !== 6.0) {
    throw new Error(`score_quiz_answers (camelCase 4-type) failed: ${scoreErrCamel?.message || JSON.stringify(scoreResCamel)}`);
  }
  if (tsScoreCamel.score !== 6.0 || tsScoreCamel.maxScore !== 6.0) {
    throw new Error(`TypeScript domain scoreQuiz failed: ${JSON.stringify(tsScoreCamel)}`);
  }
  console.log('✓ Scorer awarded 6/6 across all 4 question types in PostgreSQL & TypeScript (Scoring Parity Verified [F1]).');

  // 1b. Test with snake_case option_id
  const answersSnake = {
    'q-mcq-1': { option_id: 'opt_correct' },
    'q-tf-1': { value: true },
    'q-short-1': { text: 'Kampala' },
    'q-matching-1': {
      pairs: [
        { left: 'Uganda', right: 'Kampala' },
        { left: 'Kenya', right: 'Nairobi' },
      ],
    },
  };
  const { data: scoreResSnake, error: scoreErrSnake } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersSnake,
  });
  const tsScoreSnake = scoreQuiz(tsQuestions, tsItems, answersSnake);
  if (scoreErrSnake || Number(scoreResSnake?.score) !== 6.0 || tsScoreSnake.score !== 6.0) {
    throw new Error(`score_quiz_answers (snake_case) failed: ${scoreErrSnake?.message || JSON.stringify(scoreResSnake)}`);
  }
  console.log('✓ Scorer awarded 6/6 with snake_case option_id in PostgreSQL & TypeScript.');

  // 1c. Short answer case-sensitivity test (case_sensitive: true, lowercase given -> 0 marks for short answer)
  const answersWrongCase = {
    'q-mcq-1': { optionId: 'opt_correct' },
    'q-tf-1': { value: true },
    'q-short-1': { text: 'kampala' }, // Wrong case!
    'q-matching-1': {
      pairs: [
        { left: 'Uganda', right: 'Kampala' },
        { left: 'Kenya', right: 'Nairobi' },
      ],
    },
  };
  const { data: scoreResWrongCase, error: scoreErrWrongCase } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersWrongCase,
  });
  const tsScoreWrongCase = scoreQuiz(tsQuestions, tsItems, answersWrongCase);
  if (scoreErrWrongCase || Number(scoreResWrongCase?.score) !== 4.5 || tsScoreWrongCase.score !== 4.5) {
    throw new Error(`Case-sensitivity enforcement failed: PG=${scoreResWrongCase?.score}, TS=${tsScoreWrongCase.score}`);
  }
  console.log('✓ Case-sensitivity verified: "kampala" received 0 marks when case_sensitive=true (4.5/6 awarded in PG & TS).');

  // 1d. Short answer case-insensitivity test (case_sensitive: false -> trimmed case-insensitive match)
  const caseInsensitiveItems = [
    {
      question_id: 'q-short-ci',
      question_type: 'short_answer',
      marks: 1.5,
      answer_key: { accepted: ['Kampala'], case_sensitive: false },
    },
  ];
  const tsCiQuestions = [{
    id: 'q-short-ci',
    schoolId,
    questionType: 'short_answer',
    prompt: 'Capital of Uganda',
    answerKey: { accepted: ['Kampala'], case_sensitive: false },
    defaultMarks: 1.5,
  }];
  const tsCiItems = [{ quizId: 'probe-quiz-ci', questionId: 'q-short-ci', marks: 1.5, sortOrder: 1, isActive: true }];
  const answersCI = { 'q-short-ci': { text: '   kaMPaLa   ' } };
  const { data: scoreResCI } = await db.rpc('score_quiz_answers', {
    p_items: caseInsensitiveItems,
    p_answers: answersCI,
  });
  const tsScoreCI = scoreQuiz(tsCiQuestions, tsCiItems, answersCI);
  if (Number(scoreResCI?.score) !== 1.5 || tsScoreCI.score !== 1.5) {
    throw new Error(`Case-insensitive match failed: PG=${scoreResCI?.score}, TS=${tsScoreCI.score}`);
  }
  console.log('✓ Case-insensitivity verified: "  kaMPaLa  " awarded full marks in PG & TS.');

  // 1e. True/False incorrect answer -> 0 marks
  const answersWrongTF = {
    'q-mcq-1': { optionId: 'opt_correct' },
    'q-tf-1': { value: false }, // Incorrect
    'q-short-1': { text: 'Kampala' },
    'q-matching-1': {
      pairs: [
        { left: 'Uganda', right: 'Kampala' },
        { left: 'Kenya', right: 'Nairobi' },
      ],
    },
  };
  const { data: scoreResWrongTF } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersWrongTF,
  });
  const tsScoreWrongTF = scoreQuiz(tsQuestions, tsItems, answersWrongTF);
  if (Number(scoreResWrongTF?.score) !== 5.0 || tsScoreWrongTF.score !== 5.0) {
    throw new Error(`True/false incorrect test failed: PG=${scoreResWrongTF?.score}, TS=${tsScoreWrongTF.score}`);
  }
  console.log('✓ True/False incorrect answer scored 0 marks (5.0/6.0 in PG & TS).');

  // 1f. MCQ incorrect answer -> 0 marks
  const answersWrongMCQ = {
    'q-mcq-1': { optionId: 'opt_wrong' }, // Incorrect
    'q-tf-1': { value: true },
    'q-short-1': { text: 'Kampala' },
    'q-matching-1': {
      pairs: [
        { left: 'Uganda', right: 'Kampala' },
        { left: 'Kenya', right: 'Nairobi' },
      ],
    },
  };
  const { data: scoreResWrongMCQ } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersWrongMCQ,
  });
  const tsScoreWrongMCQ = scoreQuiz(tsQuestions, tsItems, answersWrongMCQ);
  if (Number(scoreResWrongMCQ?.score) !== 4.5 || tsScoreWrongMCQ.score !== 4.5) {
    throw new Error(`MCQ incorrect test failed: PG=${scoreResWrongMCQ?.score}, TS=${tsScoreWrongMCQ.score}`);
  }
  console.log('✓ MCQ incorrect answer scored 0 marks (4.5/6.0 in PG & TS).');

  // 1g. Matching Bijection Test: duplicate left item rejected (0 marks for matching)
  const answersDupLeft = {
    'q-mcq-1': { optionId: 'opt_correct' },
    'q-tf-1': { value: true },
    'q-short-1': { text: 'Kampala' },
    'q-matching-1': {
      pairs: [
        { left: 'Uganda', right: 'Kampala' },
        { left: 'Uganda', right: 'Kampala' },
      ],
    },
  };
  const { data: scoreResDup } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersDupLeft,
  });
  const tsScoreDup = scoreQuiz(tsQuestions, tsItems, answersDupLeft);
  if (Number(scoreResDup?.score) !== 4.0 || tsScoreDup.score !== 4.0) {
    throw new Error(`Bijection violation: duplicate left items awarded marks: PG=${scoreResDup?.score}, TS=${tsScoreDup.score}`);
  }
  console.log('✓ Bijection guard verified: duplicate left items awarded 0 marks for matching (4.0/6.0 in PG & TS).');

  // 1h. Matching Incomplete / Wrong pairs rejected
  const answersMissing = {
    'q-mcq-1': { optionId: 'opt_correct' },
    'q-tf-1': { value: true },
    'q-short-1': { text: 'Kampala' },
    'q-matching-1': {
      pairs: [{ left: 'Uganda', right: 'Kampala' }],
    },
  };
  const { data: scoreResMissing } = await db.rpc('score_quiz_answers', {
    p_items: testItems,
    p_answers: answersMissing,
  });
  if (Number(scoreResMissing?.score) !== 4.0) {
    throw new Error(`Matching incomplete pairs test failed: ${JSON.stringify(scoreResMissing)}`);
  }
  console.log('✓ Matching incomplete pairs rejected (0 marks for matching).');

  // 1i. Fractional Marks Persistence Check in PostgreSQL
  const { data: createdFracQuizId, error: fracSaveErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Fractional Marks Persistence Verification Quiz',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [
      {
        question_type: 'mcq',
        prompt: 'Fractional marks test question',
        marks: 1.5,
        options: [{ id: 'opt_1', text: 'One' }, { id: 'opt_2', text: 'Two' }],
        answer_key: { correct_option_id: 'opt_1' },
        sort_order: 1,
      },
    ],
  });
  if (fracSaveErr || !createdFracQuizId) {
    throw new Error(`Failed to save quiz with fractional marks: ${fracSaveErr?.message}`);
  }
  cleanupResourceIds.quizzes.add(createdFracQuizId);

  const { data: fracItemRow, error: fracItemErr } = await db
    .from('learning_quiz_items')
    .select('question_id, marks')
    .eq('quiz_id', createdFracQuizId)
    .single();
  if (fracItemErr || Number(fracItemRow?.marks) !== 1.5) {
    throw new Error(`Fractional marks persistence failed: expected 1.5, got ${fracItemRow?.marks}`);
  }
  cleanupResourceIds.questions.add(fracItemRow.question_id);
  console.log(`✓ Fractional marks persisted accurately in PostgreSQL: marks=${fracItemRow.marks} (no INT truncation) [F1].`);

  probeSummary.push({
    probe: 1,
    name: 'Deterministic Scorer RPC & 4-Type Parity [F1]',
    status: 'PASS',
    findings: [
      '4-type scoring parity verified across PostgreSQL and TypeScript (6.0/6.0 awarded)',
      'MCQ awarded full marks with camelCase optionId and snake_case option_id',
      'True/False canonical answer_key.correct supported and scored',
      'Short Answer canonical answer_key.accepted with case_sensitive=true enforced',
      'Short Answer case-insensitive match verified with whitespace trimming',
      'Matching rejected duplicate left terms (bijection guard)',
      'Fractional marks (1.50) persisted accurately in learning_quiz_items without INT truncation',
    ],
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 2: Multi-Tenant Cross-School Isolation & Incompatible Context [C2]
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 2] Testing cross-school isolation and mixed-context rejection [C2]...');
  const otherSchoolId = '00000000-0000-0000-0000-000000000002';
  const otherClassId = '00000000-0000-0000-0000-000000000003';
  const crossQuizId = crypto.randomUUID();

  // Ensure other school, class and subject exist in catalog
  await db.from('schools').upsert({
    id: otherSchoolId,
    code: 'ISO-TEST',
    name: 'Isolated Test School',
  });
  cleanupResourceIds.otherSchools.add(otherSchoolId);

  await db.from('classes').upsert({
    id: otherClassId,
    school_id: otherSchoolId,
    name: 'Isolated Class',
    stage_level: 1,
  });
  cleanupResourceIds.otherClasses.add(otherClassId);

  const otherSubjectId = '00000000-0000-0000-0000-000000000004';
  await db.from('subjects').upsert({
    id: otherSubjectId,
    school_id: otherSchoolId,
    name: 'Isolated Subject',
    code: 'ISO-SUBJ',
  });
  cleanupResourceIds.otherSubjects.add(otherSubjectId);

  await db.from('learning_quizzes').insert({
    id: crossQuizId,
    school_id: otherSchoolId,
    class_id: otherClassId,
    title: 'Other School Quiz',
    is_published: false,
  });
  cleanupResourceIds.quizzes.add(crossQuizId);

  // 2a. Try to hijack or modify other school's quiz while logged in as admin of school 1
  const { error: spoofErr } = await adminClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      id: crossQuizId,
      school_id: schoolId,
      class_id: classId,
      title: 'Hacked Quiz Title',
    },
    p_items: [],
  });
  if (!spoofErr || !spoofErr.message.includes('cross-school quiz modification prohibited')) {
    throw new Error(`Cross-school quiz modification was not blocked: ${spoofErr?.message}`);
  }
  console.log('✓ Cross-school quiz modification rejected with:', spoofErr.message);

  // 2b. Incompatible mixed context: physical class+subject AND online offering together
  const { data: mixedAuthz, error: mixedAuthzErr } = await db.rpc('is_teacher_authorized_for_quiz_context', {
    p_school_id: schoolId,
    p_class_id: classId,
    p_subject_id: scienceSubjectId,
    p_stream_id: null,
    p_online_offering_id: onlineOfferingId,
    p_teaching_sequence_id: null,
  });
  if (mixedAuthzErr || mixedAuthz !== false) {
    throw new Error(`is_teacher_authorized_for_quiz_context permitted mixed physical+online context: ${mixedAuthz}`);
  }
  console.log('✓ Incompatible mixed physical+online context correctly evaluated as unauthorized (returns false).');

  const { error: mixedSaveErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Invalid Mixed Context Quiz',
      class_id: classId,
      subject_id: scienceSubjectId,
      online_offering_id: onlineOfferingId,
    },
    p_items: [],
  });
  if (!mixedSaveErr || !mixedSaveErr.message.includes('teacher is not allocated to teach this class and subject')) {
    throw new Error(`Mixed context quiz save was not blocked: ${mixedSaveErr?.message}`);
  }
  console.log('✓ Teacher draft save with incompatible mixed context rejected:', mixedSaveErr.message);

  // 2c. [F3 Verification] Admin attempting to author with a class from another school -> Blocked!
  const { error: adminForeignClassErr } = await adminClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Admin Foreign Class Quiz',
      class_id: otherClassId,
      subject_id: scienceSubjectId,
    },
    p_items: [],
  });
  if (!adminForeignClassErr || !adminForeignClassErr.message.includes('class does not belong to specified school')) {
    throw new Error(`Admin foreign class draft save was not blocked: ${adminForeignClassErr?.message}`);
  }
  console.log('✓ Admin draft save with foreign class rejected [F3]:', adminForeignClassErr.message);

  // 2d. [F3 Verification] Admin attempting to author with a subject from another school -> Blocked!
  const { error: adminForeignSubjErr } = await adminClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Admin Foreign Subject Quiz',
      class_id: classId,
      subject_id: otherSubjectId,
    },
    p_items: [],
  });
  if (!adminForeignSubjErr || !adminForeignSubjErr.message.includes('subject does not belong to specified school')) {
    throw new Error(`Admin foreign subject draft save was not blocked: ${adminForeignSubjErr?.message}`);
  }
  console.log('✓ Admin draft save with foreign subject rejected [F3]:', adminForeignSubjErr.message);

  // 2e. [F3 Verification] Admin attempting to author with a non-existent or foreign online offering -> Blocked!
  const fakeOfferingId = '00000000-0000-0000-0000-000000000099';
  const { error: adminForeignOfferingErr } = await adminClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Admin Foreign Offering Quiz',
      online_offering_id: fakeOfferingId,
    },
    p_items: [],
  });
  if (!adminForeignOfferingErr || !adminForeignOfferingErr.message.includes('online offering does not belong to specified school')) {
    throw new Error(`Admin foreign online offering draft save was not blocked: ${adminForeignOfferingErr?.message}`);
  }
  console.log('✓ Admin draft save with foreign online offering rejected [F3]:', adminForeignOfferingErr.message);

  // 2f. [F3 Verification] Question Bank Protection: Cannot overwrite or hijack foreign school question
  const foreignQId = crypto.randomUUID();
  await db.from('learning_quiz_questions').insert({
    id: foreignQId,
    school_id: otherSchoolId,
    question_type: 'mcq',
    prompt: 'Protected Foreign School Question',
    options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }],
    answer_key: { correct_option_id: 'o1' },
    default_marks: 1,
  });
  cleanupResourceIds.questions.add(foreignQId);

  const { error: foreignQHijackErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Hijack Attempt on Foreign Question',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [
      {
        id: foreignQId,
        question_type: 'mcq',
        prompt: 'Attempted Hijack Prompt',
        marks: 1,
        options: [{ id: 'o1', text: 'A' }, { id: 'o2', text: 'B' }],
        answer_key: { correct_option_id: 'o1' },
        sort_order: 1,
      },
    ],
  });
  if (!foreignQHijackErr || !foreignQHijackErr.message.includes('question belongs to another school')) {
    throw new Error(`Foreign question hijack was not blocked: ${foreignQHijackErr?.message}`);
  }
  console.log('✓ Foreign question hijack rejected with [F3]:', foreignQHijackErr.message);

  probeSummary.push({
    probe: 2,
    name: 'Cross-School, Context Isolation & Bank Protection [F3]',
    status: 'PASS',
    findings: [
      'Cross-school quiz modification prohibited',
      'Incompatible mixed physical+online context rejected (returns false)',
      'Teacher draft save with incompatible mixed context rejected',
      'Admin draft save with foreign class rejected (school boundary check enforced for leadership)',
      'Admin draft save with foreign subject rejected (school boundary check enforced for leadership)',
      'Admin draft save with foreign online offering rejected (school boundary check enforced for leadership)',
      'Foreign school question bank protected from hijack/overwrite',
    ],
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 3: Direct Table Mutation Restriction (PostgreSQL REVOKE [C6])
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 3] Testing direct table write restriction (REVOKE from authenticated) [C6]...');
  const { error: directInsertErr } = await davidClient.from('learning_quizzes').insert({
    school_id: schoolId,
    class_id: classId,
    title: 'Direct Table Write Bypass',
  });
  if (!directInsertErr || directInsertErr.code !== '42501') {
    throw new Error(`Direct table insert was not rejected with 42501: ${directInsertErr?.code} ${directInsertErr?.message}`);
  }
  console.log('✓ Direct table insert blocked by PostgreSQL permissions (code 42501 - permission denied).');

  const { error: directUpdateErr } = await davidClient
    .from('learning_quizzes')
    .update({ title: 'Direct Title Mutate' })
    .eq('school_id', schoolId);
  if (!directUpdateErr || directUpdateErr.code !== '42501') {
    throw new Error(`Direct table update was not rejected with 42501: ${directUpdateErr?.code} ${directUpdateErr?.message}`);
  }
  console.log('✓ Direct table update blocked by PostgreSQL permissions (code 42501 - permission denied).');

  // 3c. Direct UPDATE on learning_quiz_attempts protected columns (e.g. expires_at or score)
  const { error: directAttemptUpdateErr } = await studentClient
    .from('learning_quiz_attempts')
    .update({ score: 100 })
    .eq('student_id', '22222222-0000-0000-0000-000000000009');
  if (!directAttemptUpdateErr || directAttemptUpdateErr.code !== '42501') {
    throw new Error(`Direct attempt score update was not rejected with 42501: ${directAttemptUpdateErr?.code} ${directAttemptUpdateErr?.message}`);
  }
  console.log('✓ Direct UPDATE on attempt score rejected by column privileges (code 42501 - permission denied).');
  probeSummary.push({ probe: 3, name: 'Direct Table Write Restriction (REVOKE)', status: 'PASS' });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 4: Teacher Physical Context & Allocation Authorization [C2]
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 4] Testing teacher physical allocation & official subject authorization [C2]...');
  // 4a. Sarah (unallocated teacher) attempts to author for Class 5 Science -> Denied
  const { error: unallocErr } = await sarahClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Sarah Unallocated Quiz',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [],
  });
  if (!unallocErr || !unallocErr.message.includes('teacher is not allocated to teach this class and subject')) {
    throw new Error(`Unallocated teacher quiz save was not blocked: ${unallocErr?.message}`);
  }
  console.log('✓ Unallocated teacher denied saving draft:', unallocErr.message);

  // 4b. David attempts to author for Global Perspectives (Not allocated to GP) -> Denied
  const { error: gpErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'David Unallocated GP Quiz',
      class_id: classId,
      subject_id: gpSubjectId,
    },
    p_items: [],
  });
  if (!gpErr || !gpErr.message.includes('teacher is not allocated to teach this class and subject')) {
    throw new Error(`Teacher unallocated subject quiz save was not blocked: ${gpErr?.message}`);
  }
  console.log('✓ Teacher denied for unallocated subject:', gpErr.message);

  // 4c. David attempts to author for Online Offering (David is not the instructor) -> Denied
  const { error: onlineErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'David Online Quiz Attempt',
      online_offering_id: onlineOfferingId,
    },
    p_items: [],
  });
  if (!onlineErr || !onlineErr.message.includes('teacher is not allocated to teach this class and subject')) {
    throw new Error(`Non-instructor teacher online quiz save was not blocked: ${onlineErr?.message}`);
  }
  console.log('✓ Non-instructor teacher denied authoring online quiz:', onlineErr.message);

  // 4d. Teacher modifying an existing quiz authored for another context -> Denied
  // Create an admin quiz for GP
  const { data: adminGpQuizId, error: adminGpErr } = await adminClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Admin GP Quiz',
      class_id: classId,
      subject_id: gpSubjectId,
    },
    p_items: [],
  });
  if (adminGpErr || !adminGpQuizId) {
    throw new Error(`Admin GP quiz setup failed: ${adminGpErr?.message}`);
  }
  cleanupResourceIds.quizzes.add(adminGpQuizId);

  // David tries to update Admin's GP quiz
  const { error: davidHijackErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      id: adminGpQuizId,
      school_id: schoolId,
      title: 'David Hijacked GP Quiz',
      class_id: classId,
      subject_id: scienceSubjectId, // Trying to move it into his science context
    },
    p_items: [],
  });
  if (!davidHijackErr || !davidHijackErr.message.includes('not authorized to modify this existing quiz')) {
    throw new Error(`Teacher editing existing quiz from unallocated context was not blocked: ${davidHijackErr?.message}`);
  }
  console.log('✓ Teacher editing existing quiz outside their allocation blocked:', davidHijackErr.message);

  // 4e. David authors for Stage 5 Science (Allocated & Appointed) -> Success
  const { data: davidQuizId, error: allocErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'David Allocated Science Quiz',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [],
  });
  if (allocErr || !davidQuizId) {
    throw new Error(`Allocated teacher quiz save failed: ${allocErr?.message}`);
  }
  cleanupResourceIds.quizzes.add(davidQuizId);
  console.log('✓ Allocated teacher draft saved successfully:', davidQuizId);
  probeSummary.push({ probe: 4, name: 'Teacher Physical Allocation & Authz', status: 'PASS' });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 5: Atomic Save and Publish RPC & Usability Validation [C1]
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 5] Testing atomic save_and_publish & published quiz draft validation [C1]...');
  // 5a. Incomplete MCQ without correct option must fail atomically
  const incompleteItems = [
    {
      question_type: 'mcq',
      prompt: 'Incomplete Question without correct choice',
      marks: 2,
      options: [
        { id: 'opt_1', text: 'Option A' },
        { id: 'opt_2', text: 'Option B' },
      ],
      answer_key: {}, // Missing correct_option_id
      sort_order: 1,
    },
  ];
  const { data: failPubId, error: failPubErr } = await davidClient.rpc('save_and_publish_learning_quiz', {
    p_quiz: {
      school_id: schoolId,
      title: 'Invalid Incomplete Quiz',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: incompleteItems,
  });
  if (failPubId) cleanupResourceIds.quizzes.add(failPubId);
  if (!failPubErr || !failPubErr.message.includes('multiple choice questions require a correct option selected')) {
    throw new Error(`Expected publish validation error for incomplete MCQ, got: ${failPubErr?.message}`);
  }
  console.log('✓ Incomplete MCQ rejected by atomic publish:', failPubErr.message);

  // 5b. Valid complete quiz passes atomic save & publish
  const validItems = [
    {
      question_type: 'mcq',
      prompt: 'What is the chemical symbol for Water?',
      marks: 2,
      options: [
        { id: 'opt_h2o', text: 'H2O' },
        { id: 'opt_co2', text: 'CO2' },
      ],
      answer_key: { correct_option_id: 'opt_h2o' },
      sort_order: 1,
    },
  ];
  const { data: pubQuizId, error: pubQuizErr } = await davidClient.rpc('save_and_publish_learning_quiz', {
    p_quiz: {
      school_id: schoolId,
      title: 'Photosynthesis & Water Chemistry Assessment',
      class_id: classId,
      subject_id: scienceSubjectId,
      pass_mark: 2,
      max_attempts: 2,
      time_limit_seconds: 600,
    },
    p_items: validItems,
  });
  if (pubQuizErr || !pubQuizId) {
    throw new Error(`Atomic save and publish failed: ${pubQuizErr?.message}`);
  }
  cleanupResourceIds.quizzes.add(pubQuizId);

  const { data: pubQuizRow } = await db.from('learning_quizzes').select('*').eq('id', pubQuizId).single();
  if (!pubQuizRow?.is_published || pubQuizRow?.status !== 'published') {
    throw new Error(`Quiz not marked published after atomic RPC: ${JSON.stringify(pubQuizRow)}`);
  }
  console.log('✓ Atomic save_and_publish_learning_quiz succeeded and marked quiz published:', pubQuizId);

  // 5c. [F4 Verification] Saving incomplete question draft against ALREADY PUBLISHED quiz must be rejected
  // Check empty prompt
  const { error: pubPromptErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: { id: pubQuizId, school_id: schoolId, title: 'Published Quiz Test', class_id: classId, subject_id: scienceSubjectId },
    p_items: [{ question_type: 'mcq', prompt: '   ', marks: 1, options: [{ id: '1', text: 'A' }, { id: '2', text: 'B' }], answer_key: { correct_option_id: '1' }, sort_order: 1 }],
  });
  if (!pubPromptErr || !pubPromptErr.message.includes('question prompt cannot be empty')) {
    throw new Error(`Published empty prompt check failed: ${pubPromptErr?.message}`);
  }

  // Check zero marks
  const { error: pubZeroMarksErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: { id: pubQuizId, school_id: schoolId, title: 'Published Quiz Test', class_id: classId, subject_id: scienceSubjectId },
    p_items: [{ question_type: 'mcq', prompt: 'Valid Prompt', marks: 0, options: [{ id: '1', text: 'A' }, { id: '2', text: 'B' }], answer_key: { correct_option_id: '1' }, sort_order: 1 }],
  });
  if (!pubZeroMarksErr || !pubZeroMarksErr.message.includes('question marks must be positive')) {
    throw new Error(`Published zero marks check failed: ${pubZeroMarksErr?.message}`);
  }

  // Check True/False invalid boolean
  const { error: pubTfErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: { id: pubQuizId, school_id: schoolId, title: 'Published Quiz Test', class_id: classId, subject_id: scienceSubjectId },
    p_items: [{ question_type: 'true_false', prompt: 'Valid Prompt', marks: 1, answer_key: {}, sort_order: 1 }],
  });
  if (!pubTfErr || !pubTfErr.message.includes('true/false questions require a boolean correct answer')) {
    throw new Error(`Published TF boolean check failed: ${pubTfErr?.message}`);
  }

  // Check Matching duplicate left terms
  const { error: pubMatchDupErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: { id: pubQuizId, school_id: schoolId, title: 'Published Quiz Test', class_id: classId, subject_id: scienceSubjectId },
    p_items: [{
      question_type: 'matching',
      prompt: 'Valid Prompt',
      marks: 2,
      answer_key: { correct_pairs: [{ left: 'A', right: '1' }, { left: 'A', right: '2' }] },
      sort_order: 1,
    }],
  });
  if (!pubMatchDupErr || !pubMatchDupErr.message.includes('matching pairs must have unique left items')) {
    throw new Error(`Published matching duplicate check failed: ${pubMatchDupErr?.message}`);
  }

  // Check Short Answer with only blank entry
  const { error: pubSaNoAnswerErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: { id: pubQuizId, school_id: schoolId, title: 'Published Quiz Test', class_id: classId, subject_id: scienceSubjectId },
    p_items: [{
      question_type: 'short_answer',
      prompt: 'Valid Prompt',
      marks: 1,
      answer_key: { accepted: ['   '] },
      sort_order: 1,
    }],
  });
  if (!pubSaNoAnswerErr || !pubSaNoAnswerErr.message.includes('short answer questions require at least one non-blank accepted answer')) {
    throw new Error(`Published short answer no-answer check failed: ${pubSaNoAnswerErr?.message}`);
  }

  // Check Short Answer with blank entry in list
  const { error: pubSaBlankErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: { id: pubQuizId, school_id: schoolId, title: 'Published Quiz Test', class_id: classId, subject_id: scienceSubjectId },
    p_items: [{
      question_type: 'short_answer',
      prompt: 'Valid Prompt',
      marks: 1,
      answer_key: { accepted: ['Valid', '   '] },
      sort_order: 1,
    }],
  });
  if (!pubSaBlankErr || !pubSaBlankErr.message.includes('short answer accepted list cannot contain blank entries')) {
    throw new Error(`Published short answer blank check failed: ${pubSaBlankErr?.message}`);
  }
  console.log('✓ Complete published validation rules verified across prompt, marks, TF, matching, and short answer [F4].');

  // 5d. [F1 & F4 Verification] Valid Save & Update of a published quiz with canonical True/False and Short Answer keys succeeds!
  const valid4TypePublishedItems = [
    {
      question_type: 'mcq',
      prompt: 'What is the chemical symbol for Water?',
      marks: 2.0,
      options: [{ id: 'opt_h2o', text: 'H2O' }, { id: 'opt_co2', text: 'CO2' }],
      answer_key: { correct_option_id: 'opt_h2o' },
      sort_order: 1,
    },
    {
      question_type: 'true_false',
      prompt: 'Water boils at 100 degrees Celsius at sea level.',
      marks: 1.0,
      answer_key: { correct: true }, // Canonical key
      sort_order: 2,
    },
    {
      question_type: 'short_answer',
      prompt: 'What state of matter is water vapor?',
      marks: 1.5,
      answer_key: { accepted: ['gas', 'vapor'], case_sensitive: false }, // Canonical key
      sort_order: 3,
    },
  ];
  const { data: pub4TypeQuizId, error: pub4TypeErr } = await davidClient.rpc('save_and_publish_learning_quiz', {
    p_quiz: {
      school_id: schoolId,
      title: 'Four-Type Validation and Canonical Keys Published Quiz',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: valid4TypePublishedItems,
  });
  if (pub4TypeErr || !pub4TypeQuizId) {
    throw new Error(`Atomic publish of 4-type quiz failed: ${pub4TypeErr?.message}`);
  }
  cleanupResourceIds.quizzes.add(pub4TypeQuizId);

  // Now test Save & Update on this published quiz with updated title and canonical keys
  const { error: validPubUpdateErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      id: pub4TypeQuizId,
      school_id: schoolId,
      title: 'Four-Type Validation and Canonical Keys Published Quiz (Updated)',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: valid4TypePublishedItems,
  });
  if (validPubUpdateErr) {
    throw new Error(`Valid published update with canonical True/False & Short Answer keys failed: ${validPubUpdateErr.message}`);
  }
  console.log('✓ Valid Save & Update on published quiz succeeded with canonical answer_key.correct and answer_key.accepted [F1, F4].');

  // Retrieve saved question ID for pubQuizId (for subsequent probes)
  const { data: savedItems } = await db
    .from('learning_quiz_items')
    .select('question_id, marks')
    .eq('quiz_id', pubQuizId);
  const originalQuestionId = savedItems[0].question_id;
  cleanupResourceIds.questions.add(originalQuestionId);
  probeSummary.push({ probe: 5, name: 'Atomic Publish & Published Draft Protection', status: 'PASS' });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 6: Assessed Quiz Immutability Freeze & Shared Question Copy-on-Write [C5]
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 6] Testing assessed quiz freeze & Copy-on-Write for shared questions [C5]...');
  // 6a. Student starts attempt via RPC (authoritative start)
  const { data: attemptId, error: startErr } = await studentClient.rpc('start_learning_quiz_attempt', {
    p_quiz_id: pubQuizId,
  });
  if (startErr || !attemptId) {
    throw new Error(`Student start_learning_quiz_attempt failed: ${startErr?.message}`);
  }
  cleanupResourceIds.attempts.add(attemptId);
  console.log('✓ Learner started attempt #1 via authoritative start_learning_quiz_attempt RPC:', attemptId);

  // 6b. Teacher attempts in-place mutation of quiz while attempt exists -> Blocked
  const { error: freezeErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      id: pubQuizId,
      school_id: schoolId,
      title: 'Mutated After Attempt',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: validItems,
  });
  if (!freezeErr || !freezeErr.message.includes('CANNOT_MUTATE_ASSESSED_QUIZ')) {
    throw new Error(`Assessed quiz mutation was not blocked: ${freezeErr?.message}`);
  }
  console.log('✓ In-place mutation on assessed quiz blocked:', freezeErr.message);

  // 6c. Copy-on-Write: Teacher creates a new draft referencing the assessed question ID
  const { data: cowQuizId, error: cowErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'New Quiz Reusing Assessed Question',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [
      {
        id: originalQuestionId,
        question_type: 'mcq',
        prompt: 'What is the chemical symbol for Water? (Updated for Quiz 2)',
        marks: 2,
        options: [
          { id: 'opt_h2o', text: 'H2O (Water)' },
          { id: 'opt_co2', text: 'CO2 (Carbon Dioxide)' },
        ],
        answer_key: { correct_option_id: 'opt_h2o' },
        sort_order: 1,
      },
    ],
  });
  if (cowErr || !cowQuizId) {
    throw new Error(`Copy-on-Write draft creation failed: ${cowErr?.message}`);
  }
  cleanupResourceIds.quizzes.add(cowQuizId);

  // Verify the new quiz received a newly generated question UUID, leaving original intact
  const { data: cowItems } = await db
    .from('learning_quiz_items')
    .select('question_id')
    .eq('quiz_id', cowQuizId);
  const forkedQuestionId = cowItems[0].question_id;
  cleanupResourceIds.questions.add(forkedQuestionId);

  if (forkedQuestionId === originalQuestionId) {
    throw new Error('Question was mutated in-place instead of forking via Copy-on-Write!');
  }

  const { data: originalQRow } = await db
    .from('learning_quiz_questions')
    .select('prompt')
    .eq('id', originalQuestionId)
    .single();
  if (originalQRow.prompt !== 'What is the chemical symbol for Water?') {
    throw new Error(`Original assessed question prompt was overwritten: ${JSON.stringify(originalQRow)}`);
  }
  console.log('✓ Shared assessed question successfully forked via Copy-on-Write (Original intact, Forked UUID created).');

  // 6d. [C5 Verification] Shared question copy-on-write across UNASSESSED quizzes
  // Create Unassessed Quiz Alpha with a new question
  const alphaQId = crypto.randomUUID();
  const { data: quizAlphaId, error: alphaErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Unassessed Quiz Alpha',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [
      {
        id: alphaQId,
        question_type: 'mcq',
        prompt: 'Original Alpha Question Prompt',
        marks: 1,
        options: [{ id: 'opt_1', text: 'A' }, { id: 'opt_2', text: 'B' }],
        answer_key: { correct_option_id: 'opt_1' },
        sort_order: 1,
      },
    ],
  });
  if (alphaErr || !quizAlphaId) throw new Error(`Quiz Alpha setup failed: ${alphaErr?.message}`);
  cleanupResourceIds.quizzes.add(quizAlphaId);
  cleanupResourceIds.questions.add(alphaQId);

  // Create Unassessed Quiz Beta also referencing alphaQId
  const { data: quizBetaId, error: betaErr } = await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      school_id: schoolId,
      title: 'Unassessed Quiz Beta',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [
      {
        id: alphaQId,
        question_type: 'mcq',
        prompt: 'Shared Alpha Question in Beta',
        marks: 1,
        options: [{ id: 'opt_1', text: 'A' }, { id: 'opt_2', text: 'B' }],
        answer_key: { correct_option_id: 'opt_1' },
        sort_order: 1,
      },
    ],
  });
  if (betaErr || !quizBetaId) throw new Error(`Quiz Beta setup failed: ${betaErr?.message}`);
  cleanupResourceIds.quizzes.add(quizBetaId);

  // Now mutate Quiz Beta with updated prompt. Because alphaQId is shared by Quiz Alpha, it MUST fork!
  await davidClient.rpc('save_learning_quiz_draft', {
    p_quiz: {
      id: quizBetaId,
      school_id: schoolId,
      title: 'Unassessed Quiz Beta (Updated)',
      class_id: classId,
      subject_id: scienceSubjectId,
    },
    p_items: [
      {
        id: alphaQId,
        question_type: 'mcq',
        prompt: 'Mutated Question In Beta',
        marks: 1,
        options: [{ id: 'opt_1', text: 'A' }, { id: 'opt_2', text: 'B' }],
        answer_key: { correct_option_id: 'opt_1' },
        sort_order: 1,
      },
    ],
  });

  // Verify Quiz Alpha's question prompt remains 'Original Alpha Question Prompt'
  const { data: alphaItemRow } = await db.from('learning_quiz_items').select('question_id').eq('quiz_id', quizAlphaId).eq('is_active', true).single();
  const { data: alphaQData } = await db.from('learning_quiz_questions').select('prompt').eq('id', alphaItemRow.question_id).single();
  if (alphaQData.prompt !== 'Original Alpha Question Prompt') {
    throw new Error(`Cross-quiz question mutation leaked: Alpha prompt changed to "${alphaQData.prompt}"`);
  }
  const { data: betaItemRow } = await db.from('learning_quiz_items').select('question_id').eq('quiz_id', quizBetaId).eq('is_active', true).single();
  cleanupResourceIds.questions.add(betaItemRow.question_id);
  if (betaItemRow.question_id === alphaItemRow.question_id) {
    throw new Error('Shared unassessed question did not fork to new UUID upon mutation!');
  }
  console.log('✓ Shared question across unassessed quizzes forked cleanly upon edit [C5].');
  probeSummary.push({ probe: 6, name: 'Assessed Immutability & Copy-on-Write', status: 'PASS' });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 7: Attempt State Protection, Submission Idempotency & Attempt Tracking [C4]
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 7] Testing attempt state protection, submission idempotency & multi-attempt queries [C4]...');
  // 7a. Student attempts direct tampering with expires_at (blocked by column permissions)
  const { error: tamperErr } = await studentClient
    .from('learning_quiz_attempts')
    .update({ expires_at: null })
    .eq('id', attemptId);
  if (!tamperErr || (tamperErr.code !== '42501' && !tamperErr.message.includes('CANNOT_MUTATE_ATTEMPT_EXPIRY'))) {
    throw new Error(`Attempt expiry tampering was not blocked: ${tamperErr?.code} ${tamperErr?.message}`);
  }
  console.log('✓ Learner direct attempt expiry tampering blocked by column privileges / trigger:', tamperErr.message);

  // Service role / privileged attempt at deadline tampering verified against trigger
  const { error: trigExpiryErr } = await db
    .from('learning_quiz_attempts')
    .update({ expires_at: new Date(Date.now() + 100000).toISOString() })
    .eq('id', attemptId);
  if (!trigExpiryErr || !trigExpiryErr.message.includes('CANNOT_MUTATE_ATTEMPT_EXPIRY')) {
    throw new Error(`Trigger failed to block attempt expiry mutation: ${trigExpiryErr?.message}`);
  }
  console.log('✓ Trigger blocked attempt expiry modification:', trigExpiryErr.message);

  // 7b. Student attempts direct state transition to 'scored' (blocked by column privileges)
  const { error: stateTamperErr } = await studentClient
    .from('learning_quiz_attempts')
    .update({ state: 'scored' })
    .eq('id', attemptId);
  if (!stateTamperErr || (stateTamperErr.code !== '42501' && !stateTamperErr.message.includes('CANNOT_MUTATE_ATTEMPT_STATE'))) {
    throw new Error(`Direct attempt state mutation was not blocked: ${stateTamperErr?.code} ${stateTamperErr?.message}`);
  }
  console.log('✓ Learner direct attempt state manipulation blocked by column privileges / trigger:', stateTamperErr.message);

  // Service role attempt at direct state transition verified against trigger
  const { error: trigStateErr } = await db
    .from('learning_quiz_attempts')
    .update({ state: 'scored' })
    .eq('id', attemptId);
  if (!trigStateErr || !trigStateErr.message.includes('CANNOT_MUTATE_ATTEMPT_STATE')) {
    throw new Error(`Trigger failed to block direct attempt state transition: ${trigStateErr?.message}`);
  }
  console.log('✓ Trigger blocked direct attempt state manipulation:', trigStateErr.message);

  // 7c. Submit attempt referencing real saved question UUID
  const answers = {
    [originalQuestionId]: { optionId: 'opt_h2o' },
  };
  const { data: submitResultId, error: submitErr } = await studentClient.rpc('submit_learning_quiz_attempt', {
    p_attempt_id: attemptId,
    p_answers: answers,
  });
  if (submitErr || !submitResultId) {
    throw new Error(`Learner submission failed: ${submitErr?.message}`);
  }
  cleanupResourceIds.results.add(submitResultId);
  console.log('✓ Submitted attempt scored with result ID:', submitResultId);

  // Verify calculated score against answer key (2/2)
  const { data: resultRow } = await db
    .from('learning_results')
    .select('score, max_score')
    .eq('id', submitResultId)
    .single();
  if (resultRow.score !== 2 || resultRow.max_score !== 2) {
    throw new Error(`Calculated score mismatch: ${JSON.stringify(resultRow)}`);
  }
  console.log(`✓ Result scored accurately from answer key: ${resultRow.score}/${resultRow.max_score}`);

  // 7d. Resubmitting scored attempt must return EXACT same result ID idempotently
  const { data: retryResultId, error: retryErr } = await studentClient.rpc('submit_learning_quiz_attempt', {
    p_attempt_id: attemptId,
  });
  if (retryErr || retryResultId !== submitResultId) {
    throw new Error(`Submission retry failed or returned different result ID: retry=${retryResultId}, submit=${submitResultId}`);
  }
  console.log('✓ Submission retry is idempotent and returns exact same result ID.');

  // 7e. Attempt trigger prevents regression from scored -> draft
  const { error: regErr } = await db
    .from('learning_quiz_attempts')
    .update({ state: 'draft' })
    .eq('id', attemptId);
  if (!regErr || !regErr.message.includes('CANNOT_MUTATE_SCORED_ATTEMPT')) {
    throw new Error(`Scored attempt regression was not blocked: ${regErr?.message}`);
  }
  console.log('✓ Scored attempt regression blocked by trigger:', regErr.message);

  // 7f. [F2 Verification] Student queries attempt with NULL vs specific attempt_id
  // Calling get_learner_quiz_attempt with p_attempt_id: NULL returns latest active/scored attempt
  const { data: latestAtt, error: latestAttErr } = await studentClient.rpc('get_learner_quiz_attempt', {
    p_quiz_id: pubQuizId,
    p_attempt_id: null,
  });
  if (latestAttErr || latestAtt?.id !== attemptId || latestAtt?.attempt_no !== 1) {
    throw new Error(`get_learner_quiz_attempt(p_attempt_id: null) failed: ${latestAttErr?.message || JSON.stringify(latestAtt)}`);
  }
  console.log('✓ get_learner_quiz_attempt(p_attempt_id: null) correctly resolved latest attempt (#1) [F2].');

  // Verify that calling get_learner_quiz_attempt did not create any new attempt rows (Re-render safety)
  const { count: attemptCountBefore, error: cntErr1 } = await db
    .from('learning_quiz_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('quiz_id', pubQuizId)
    .eq('student_id', '22222222-0000-0000-0000-000000000009');
  if (cntErr1 || attemptCountBefore !== 1) {
    throw new Error(`Expected exactly 1 attempt before retake, found ${attemptCountBefore}`);
  }

  // Re-fetch 3 times to simulate rapid UI re-renders or opening/closing completed screen
  await studentClient.rpc('get_learner_quiz_attempt', { p_quiz_id: pubQuizId, p_attempt_id: null });
  await studentClient.rpc('get_learner_quiz_attempt', { p_quiz_id: pubQuizId, p_attempt_id: attemptId });
  await studentClient.rpc('get_learner_quiz_attempt', { p_quiz_id: pubQuizId, p_attempt_id: null });

  const { count: attemptCountAfter, error: cntErr2 } = await db
    .from('learning_quiz_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('quiz_id', pubQuizId)
    .eq('student_id', '22222222-0000-0000-0000-000000000009');
  if (cntErr2 || attemptCountAfter !== 1) {
    throw new Error(`Attempt count leaked on re-render / review: expected 1, found ${attemptCountAfter} [F2]`);
  }
  console.log('✓ Re-render resilience verified: viewing completed review did not create additional attempts (count remains 1) [F2].');

  // 7g. [F2 Verification] Student starts Attempt #2, queries attempt 1 by attempt_id
  const { data: attempt2Id, error: start2Err } = await studentClient.rpc('start_learning_quiz_attempt', {
    p_quiz_id: pubQuizId,
  });
  if (start2Err || !attempt2Id) {
    throw new Error(`Attempt #2 start failed: ${start2Err?.message}`);
  }
  cleanupResourceIds.attempts.add(attempt2Id);
  console.log('✓ Learner started attempt #2:', attempt2Id);

  // Specific attempt lookup returns attempt 1 data
  const { data: att1Review, error: att1ReviewErr } = await studentClient.rpc('get_learner_quiz_attempt', {
    p_quiz_id: pubQuizId,
    p_attempt_id: attemptId,
  });
  if (att1ReviewErr || att1Review?.attempt_no !== 1 || att1Review?.id !== attemptId) {
    throw new Error(`Specific attempt review lookup failed: ${JSON.stringify(att1Review)}, err: ${att1ReviewErr?.message}`);
  }
  console.log('✓ Specific attempt review lookup returned attempt #1 data despite attempt #2 existence [F2].');

  // Null attempt lookup returns attempt 2 (latest)
  const { data: att2Review, error: att2ReviewErr } = await studentClient.rpc('get_learner_quiz_attempt', {
    p_quiz_id: pubQuizId,
    p_attempt_id: null,
  });
  if (att2ReviewErr || att2Review?.attempt_no !== 2 || att2Review?.id !== attempt2Id) {
    throw new Error(`Latest attempt lookup failed: ${JSON.stringify(att2Review)}`);
  }
  console.log('✓ Latest attempt review lookup returned attempt #2 data [F2].');

  // Verify staff submissions list returns student submissions
  const { data: staffSubmissions, error: staffSubErr } = await davidClient.rpc('get_staff_quiz_submissions', {
    p_quiz_id: pubQuizId,
  });
  if (staffSubErr || !Array.isArray(staffSubmissions) || staffSubmissions.length < 1) {
    throw new Error(`get_staff_quiz_submissions failed: ${staffSubErr?.message}, data: ${JSON.stringify(staffSubmissions)}`);
  }
  console.log(`✓ get_staff_quiz_submissions correctly returned ${staffSubmissions.length} student submission record(s).`);
  probeSummary.push({
    probe: 7,
    name: 'Attempt Protection & Multi-Attempt Review [F2]',
    status: 'PASS',
    findings: [
      'Learner direct attempt expiry tampering blocked by column privileges (42501) and trigger',
      'Learner direct attempt state manipulation blocked by column privileges (42501) and trigger',
      'Submitted attempt scored accurately from answer key (2/2)',
      'Submission retry is idempotent and returns exact same result ID',
      'Scored attempt regression blocked by trigger (CANNOT_MUTATE_SCORED_ATTEMPT)',
      'get_learner_quiz_attempt with p_attempt_id: null returns latest attempt',
      'Re-render resilience verified: viewing completed review does not create additional attempts',
      'Learner started attempt #2',
      'Specific attempt review lookup returned attempt #1 data despite attempt #2 existence [F2]',
      'Latest attempt review lookup returned attempt #2 data [F2]',
      'get_staff_quiz_submissions correctly returned student submission records',
    ],
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 8: Column-Level Protection & Delayed Release Gating
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 8] Testing column-level protection & delayed release gating...');
  // 8a. Raw attempt SELECT on score / auto_score_breakdown must be blocked by PostgreSQL permissions
  const { data: rawScoreData, error: rawScoreErr } = await studentClient
    .from('learning_quiz_attempts')
    .select('score, auto_score_breakdown')
    .eq('id', attemptId);
  if (!rawScoreErr || rawScoreErr.code !== '42501') {
    throw new Error(`Direct SELECT on attempt score was not rejected with 42501: ${rawScoreErr?.code} ${JSON.stringify(rawScoreData)}`);
  }
  console.log('✓ Direct SELECT on attempt score rejected by PostgreSQL permissions (code 42501).');

  // 8b. Safe attempt SELECT succeeds
  const { data: safeAttemptData, error: safeAttemptErr } = await studentClient
    .from('learning_quiz_attempts')
    .select('id, attempt_no, state, answers, expires_at, started_at, max_score')
    .eq('id', attemptId)
    .single();
  if (safeAttemptErr || !safeAttemptData) {
    throw new Error(`Safe attempt SELECT failed: ${safeAttemptErr?.message}`);
  }
  console.log('✓ Safe attempt SELECT succeeded for learner.');

  // 8c. Set release_results_at to future date (delayed release active)
  const futureDate = new Date(Date.now() + 86400000).toISOString();
  await db.from('learning_quizzes').update({ release_results_at: futureDate }).eq('id', pubQuizId);

  // Learner review RPC masks score
  const { data: maskedAttempt, error: maskErr } = await studentClient.rpc('get_learner_quiz_attempt', {
    p_quiz_id: pubQuizId,
    p_attempt_id: attemptId,
  });
  if (maskErr) throw new Error(`get_learner_quiz_attempt failed: ${maskErr?.message}`);
  if (maskedAttempt.score !== null || maskedAttempt.results_released !== false) {
    throw new Error(`Score was not masked when release_results_at is future: ${JSON.stringify(maskedAttempt)}`);
  }
  console.log('✓ Learner review score masked (score = null, results_released = false) before release date.');

  // Direct student read on learning_results returns 0 rows (RLS)
  const { data: studentRlsResults } = await studentClient
    .from('learning_results')
    .select('id, score')
    .eq('quiz_id', pubQuizId);
  if (studentRlsResults?.length !== 0) {
    throw new Error(`Student direct read on unreleased learning_results leaked data: ${JSON.stringify(studentRlsResults)}`);
  }
  console.log('✓ Student direct read on unreleased learning_results returned 0 rows (RLS enforced).');

  // Direct guardian read on learning_results returns 0 rows (RLS)
  const { data: parentRlsResults } = await parentClient
    .from('learning_results')
    .select('id, score')
    .eq('quiz_id', pubQuizId);
  if (parentRlsResults?.length !== 0) {
    throw new Error(`Guardian direct read on unreleased learning_results leaked data: ${JSON.stringify(parentRlsResults)}`);
  }
  console.log('✓ Guardian direct read on unreleased learning_results returned 0 rows (RLS enforced).');

  // 8d. Set release_results_at to past date (released)
  const pastDate = new Date(Date.now() - 3600000).toISOString();
  await db.from('learning_quizzes').update({ release_results_at: pastDate }).eq('id', pubQuizId);

  // Learner review unmasked
  const { data: unmaskedAttempt } = await studentClient.rpc('get_learner_quiz_attempt', {
    p_quiz_id: pubQuizId,
    p_attempt_id: attemptId,
  });
  if (unmaskedAttempt.score !== 2 || unmaskedAttempt.results_released !== true) {
    throw new Error(`Score not unmasked after release date: ${JSON.stringify(unmaskedAttempt)}`);
  }
  console.log('✓ Learner review returns unmasked score (2/2, results_released = true) after release date.');

  // Direct student read returns released score
  const { data: releasedStudentResults } = await studentClient
    .from('learning_results')
    .select('id, score')
    .eq('quiz_id', pubQuizId);
  if (releasedStudentResults?.length !== 1 || releasedStudentResults[0].score !== 2) {
    throw new Error(`Student direct read failed after release date: ${JSON.stringify(releasedStudentResults)}`);
  }
  console.log('✓ Student direct read returns released score (2) via RLS.');

  // Direct guardian read returns released score
  const { data: releasedParentResults } = await parentClient
    .from('learning_results')
    .select('id, score')
    .eq('quiz_id', pubQuizId);
  if (releasedParentResults?.length !== 1 || releasedParentResults[0].score !== 2) {
    throw new Error(`Guardian direct read failed after release date: ${JSON.stringify(releasedParentResults)}`);
  }
  console.log('✓ Guardian direct read returns released score (2) via RLS.');
  probeSummary.push({ probe: 8, name: 'Column Protection & Delayed Release', status: 'PASS' });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 9: Quiz Archival Lifecycle
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 9] Testing quiz archival lifecycle (archive_learning_quiz)...');
  // 9a. Sarah (unallocated) attempts to archive -> Denied
  const { error: unallocArchiveErr } = await sarahClient.rpc('archive_learning_quiz', {
    p_quiz_id: pubQuizId,
  });
  if (!unallocArchiveErr) {
    throw new Error('Unallocated teacher was able to archive quiz!');
  }
  console.log('✓ Unallocated teacher denied archiving quiz:', unallocArchiveErr.message);

  // 9b. David (allocated teacher) archives quiz -> Success
  const { error: archiveErr } = await davidClient.rpc('archive_learning_quiz', {
    p_quiz_id: pubQuizId,
  });
  if (archiveErr) throw new Error(`Allocated teacher archive failed: ${archiveErr?.message}`);

  const { data: archivedQuizRow } = await db.from('learning_quizzes').select('*').eq('id', pubQuizId).single();
  if (archivedQuizRow.is_published !== false || archivedQuizRow.status !== 'archived') {
    throw new Error(`Quiz not marked archived: ${JSON.stringify(archivedQuizRow)}`);
  }
  console.log('✓ Allocated teacher archived quiz successfully (is_published = false, status = "archived").');

  // 9c. Student and parent can still read already released historical results
  const { data: postArchiveStudentRes } = await studentClient
    .from('learning_results')
    .select('id, score')
    .eq('quiz_id', pubQuizId);
  if (postArchiveStudentRes?.length !== 1) {
    throw new Error(`Student could not read released result for archived quiz: ${JSON.stringify(postArchiveStudentRes)}`);
  }
  console.log('✓ Student retains access to released historical results after quiz archival.');
  probeSummary.push({ probe: 9, name: 'Quiz Archival Lifecycle', status: 'PASS' });

  // ─────────────────────────────────────────────────────────────────────────────
  // PROBE 10: Downstream Report Card Join (Title & Subject Integration)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('\n[Probe 10] Testing downstream report card join for quiz & subject...');
  const { data: joinedReport, error: joinErr } = await db
    .from('learning_results')
    .select('id, score, max_score, feedback, quiz:learning_quizzes!learning_results_quiz_id_fkey(id, title, subjects(name))')
    .eq('id', submitResultId)
    .single();

  if (joinErr || !joinedReport?.quiz) {
    throw new Error(`Could not join quiz and subject on learning_results: ${joinErr?.message}`);
  }
  console.log('✓ Downstream report card join verified:');
  console.log('   - Quiz Title:', joinedReport.quiz.title);
  console.log('   - Subject Name:', joinedReport.quiz.subjects?.name);
  console.log('   - Score:', `${joinedReport.score} / ${joinedReport.max_score}`);
  probeSummary.push({ probe: 10, name: 'Downstream Report Card Integration', status: 'PASS' });

} catch (err) {
  console.error('\n❌ PROBE SUITE ENCOUNTERED EXCEPTION:', err);
  suiteError = err;
} finally {
  console.log('\n--- Scoped and Audited Cleanup of Test Resources ---');
  let cleanupFailure = false;

  // 1. Clean results
  for (const rId of cleanupResourceIds.results) {
    const { error: delErr } = await db.from('learning_results').delete().eq('id', rId);
    if (delErr) {
      console.error(`Error deleting test result ${rId}:`, delErr);
      cleanupFailure = true;
    }
  }

  // 2. Clean attempts
  for (const aId of cleanupResourceIds.attempts) {
    const { error: delErr } = await db.from('learning_quiz_attempts').delete().eq('id', aId);
    if (delErr) {
      console.error(`Error deleting test attempt ${aId}:`, delErr);
      cleanupFailure = true;
    }
  }

  // 3. Clean quiz items and quizzes
  for (const qId of cleanupResourceIds.quizzes) {
    const { error: itemErr } = await db.from('learning_quiz_items').delete().eq('quiz_id', qId);
    if (itemErr) {
      console.error(`Error deleting items for quiz ${qId}:`, itemErr);
      cleanupFailure = true;
    }
    const { error: quizErr } = await db.from('learning_quizzes').delete().eq('id', qId);
    if (quizErr) {
      console.error(`Error deleting test quiz ${qId}:`, quizErr);
      cleanupFailure = true;
    }
  }

  // 4. Clean questions
  for (const qstId of cleanupResourceIds.questions) {
    const { error: qstErr } = await db.from('learning_quiz_questions').delete().eq('id', qstId);
    if (qstErr) {
      console.error(`Error deleting test question ${qstId}:`, qstErr);
      cleanupFailure = true;
    }
  }

  // 5. Clean test subjects, classes and schools
  for (const sbId of cleanupResourceIds.otherSubjects) {
    const { error: sbErr } = await db.from('subjects').delete().eq('id', sbId);
    if (sbErr) {
      console.error(`Error deleting test subject ${sbId}:`, sbErr);
      cleanupFailure = true;
    }
  }
  for (const cId of cleanupResourceIds.otherClasses) {
    const { error: clsErr } = await db.from('classes').delete().eq('id', cId);
    if (clsErr) {
      console.error(`Error deleting test class ${cId}:`, clsErr);
      cleanupFailure = true;
    }
  }
  for (const sId of cleanupResourceIds.otherSchools) {
    const { error: schErr } = await db.from('schools').delete().eq('id', sId);
    if (schErr) {
      console.error(`Error deleting test school ${sId}:`, schErr);
      cleanupFailure = true;
    }
  }

  console.log(`✓ Cleaned up ${cleanupResourceIds.results.size} result(s), ${cleanupResourceIds.attempts.size} attempt(s), ${cleanupResourceIds.quizzes.size} quiz(zes), ${cleanupResourceIds.questions.size} question(s).`);

  // Verify baseline quiz P2A-1 Deterministic Quiz is 100% intact and assert
  console.log('\n--- Authoritative Baseline Integrity Assertion ---');
  const { data: baseQuiz, error: baseErr } = await db
    .from('learning_quizzes')
    .select('id, title, status, is_published')
    .eq('id', '3f39c5a0-3df4-4aba-a63e-6b55673cc8b2')
    .single();

  if (baseErr || !baseQuiz) {
    console.error('FATAL: Could not read baseline quiz 3f39c5a0-3df4-4aba-a63e-6b55673cc8b2:', baseErr);
    cleanupFailure = true;
  } else if (!baseQuiz.is_published || baseQuiz.status !== 'published') {
    console.error(`FATAL: Baseline quiz integrity check failed! is_published=${baseQuiz.is_published}, status=${baseQuiz.status}`);
    cleanupFailure = true;
  } else {
    console.log(`✓ Baseline Quiz Verified: ID=${baseQuiz.id} | Title="${baseQuiz.title}" | Status=${baseQuiz.status} | is_published=${baseQuiz.is_published}`);
  }

  const { data: baseItems, count: baseItemCount, error: baseItemErr } = await db
    .from('learning_quiz_items')
    .select('question_id, is_active', { count: 'exact' })
    .eq('quiz_id', '3f39c5a0-3df4-4aba-a63e-6b55673cc8b2')
    .eq('is_active', true);

  if (baseItemErr || baseItemCount !== 4) {
    console.error(`FATAL: Baseline quiz items count mismatch: expected 4, got ${baseItemCount}`, baseItemErr);
    cleanupFailure = true;
  } else {
    console.log(`✓ Baseline Quiz Items Verified: Exactly 4 active items intact (${baseItems.map(i => i.question_id.slice(0, 8)).join(', ')})`);
  }

  if (cleanupFailure) {
    console.error('FATAL: Cleanup or baseline integrity assertion failed!');
    if (!suiteError) {
      suiteError = new Error('Cleanup or baseline integrity assertion failed');
    }
  }

  // Write machine-readable closure packet
  const closurePacket = {
    timestamp: new Date().toISOString(),
    environment: {
      worktree: '/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine',
      branch: 'feat/digital-learning-spine-p0',
      remoteDatabase: 'vhivioulpbdyaynkqpja',
      host: 'aws-1-eu-west-1.pooler.supabase.com:5432/postgres',
      schoolId: '22222222-2222-2222-2222-222222222222',
      schoolName: "Grace's Cambridge Centre",
    },
    actors: {
      admin: { email: 'admin@somacampus.ug', role: 'admin' },
      allocatedTeacher: {
        email: 'david.m@graceschool.ac.ug',
        name: 'David M',
        role: 'teacher',
        allocatedContext: {
          classId: '55555555-5555-5555-5555-555555555551',
          className: 'Stage 5',
          subjectId: '77777777-7777-7777-7777-777777777773',
          subjectName: 'Science',
        },
      },
      unallocatedTeacher: { email: 'teacher@somacampus.ug', name: 'Sarah Teacher', role: 'teacher' },
      learner: { email: 'student@somacampus.ug', name: 'Amari Student', studentId: '22222222-0000-0000-0000-000000000009' },
      guardian: { email: 'parent@somacampus.ug', name: 'Florence Parent' },
    },
    migrationsApplied: [
      '20261001000001_teacher_quiz_authoring_and_physical_access.sql',
      '20261001000002_teacher_quiz_hardening.sql',
      '20261001000003_secure_attempt_column_grants.sql',
      '20261001000004_fix_online_offering_teacher_authz.sql',
      '20261001000005_phase_a_closure_hardening.sql',
      '20261001000006_fix_quiz_item_column.sql',
      '20261001000007_score_quiz_answers_numeric_marks.sql',
      '20261002000001_phase_a_fifth_review_hardening.sql',
    ],
    probes: probeSummary,
    baselineIntegrity: {
      quizId: '3f39c5a0-3df4-4aba-a63e-6b55673cc8b2',
      title: 'P2A-1 Deterministic Quiz',
      status: baseQuiz?.status,
      isPublished: baseQuiz?.is_published,
      activeItemCount: baseItemCount,
      activeQuestionIds: baseItems ? baseItems.map((i) => i.question_id) : [],
    },
    cleanupAudit: {
      scope: 'Strictly limited to ephemeral probe resources tracked in cleanupResourceIds',
      deletedResults: cleanupResourceIds.results.size,
      deletedAttempts: cleanupResourceIds.attempts.size,
      deletedQuizzes: cleanupResourceIds.quizzes.size,
      deletedQuestions: cleanupResourceIds.questions.size,
      deletedSubjects: cleanupResourceIds.otherSubjects.size,
      deletedClasses: cleanupResourceIds.otherClasses.size,
      deletedSchools: cleanupResourceIds.otherSchools.size,
      cleanupFailure,
    },
  };

  const packetPath = 'docs/verification/preview-workflows/phase-a/phase-a-closure-packet.json';
  fs.writeFileSync(packetPath, JSON.stringify(closurePacket, null, 2), 'utf8');
  console.log(`✓ Machine-readable closure packet saved to ${packetPath}`);
}

if (suiteError) {
  console.error('\n======================================================================');
  console.error('❌ PHASE A E2E SUITE FAILED WITH ERRORS');
  console.error('======================================================================');
  process.exit(1);
}

console.log('\n======================================================================');
console.log('🎉 ALL 10 LIVE PHASE A E2E PROBES PASSED WITH ZERO TOLERANCE DEFECTS! ');
console.log('======================================================================');
console.log(JSON.stringify({ passedProbes: probeSummary, timestamp: new Date().toISOString() }, null, 2));
