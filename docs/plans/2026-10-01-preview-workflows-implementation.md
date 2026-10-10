# SomaCampus Preview Workflows Implementation Ledger

**Owner:** Jeff
**Planner & Reviewer:** GPT/Codex
**Executor:** Antigravity using Gemini
**Active Worktree:** `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`
**Branch:** `feat/digital-learning-spine-p0`
**Created:** 2026-10-01
**Last Updated:** 2026-10-01

---

## 1. Baseline Inventory & Reconciliation (Phase 0)

- **Git HEAD:** `fc8b512 fix(spine): P3 hardening pass H1–H10 (correctness, UX, governance)`
- **Local Migrations Count:** 127 SQL files in `supabase/migrations/` at start; now 128 with `20261001000001_teacher_quiz_authoring_and_physical_access.sql`.
- **Inherited Uncommitted Changes:** 42 modified files, 17 inherited untracked migrations (`20260923000001`–`20260930000003`), preserved without reset or overwrite.
- **Verification Gate:** `npm run verify:all` -> **PASS** (**976 passed / 26 skipped** across 126 test files; typecheck clean; trust gate clean; column drift clean; migration contracts clean).

---

## 2. Preview Workflows Capability Map

| Workflow | Existing Schema & RPCs | Existing Services | Target Route & Perms | Current UI State | Journey State |
|---|---|---|---|---|---|
| **Phase A: Teacher Quiz Authoring** | `learning_quiz_questions`, `learning_quizzes`, `learning_quiz_items`, `learning_quiz_attempts`, `submit_learning_quiz_attempt`, `start_learning_quiz_attempt`, `save_learning_quiz_draft`, `get_staff_quiz_details` | `quizService.ts`, `quizDomain.ts` | `/teaching/quizzes`, `/teaching/quizzes/new`, `/teaching/quizzes/:quizId/edit`, `/student/home`, `/student/quiz/:quizId` (teacher, admin, principal, student) | **COMPLETE** — Live list, full 4-type draft authoring editor, test preview modal, physical + online context, learner discovery card, and deterministic scoring. | **COMPLETED & VERIFIED (Ready for Checkpoint Review)** |
| **Phase B: Worksheet Creation & Use** | `school_resources` (type `worksheet`), assignments/resources link tables | `resourceLibraryService.ts`, `academicResources.ts` | `/teaching/worksheets` (teacher, admin, principal) | `ModulePlaceholder` shell | Pending review checkpoint before commencing Phase B. |
| **Phase C: Payment Statement Imports** | `fee_payments`, `fee_allocations`, `record_fee_payment` | `financeService.ts` | `/fees/import` (bursar, admin) | `ModulePlaceholder` shell | Pending Phase B completion. |
| **Phase D: System Audit Browser** | `financial_audit_logs`, `student_attendance_audit_logs`, `ai_gateway_audit` | `financialAudit.ts`, direct queries | `/administration/audit` (admin) | `ModulePlaceholder` shell | Pending Phase C completion. |

---

## 3. Phase A Task Ledger (Teacher Quiz Authoring)

| Task ID | Requirement | Files | Acceptance Test | Status | Evidence / Unresolved Issues |
|---|---|---|---|---|---|
| **A1** | List & context selection (draft/published/archived, question count, marks, actions; filter by teacher allocations or online offerings) | `src/modules/learning/TeacherQuizzesPage.tsx`, `src/modules/learning/quizService.ts`, `src/App.tsx`, `src/config/navigation.ts` | Teacher opens `/teaching/quizzes`, views list, loads context filters, distinguishes empty vs loading vs error. | **COMPLETED** | Verified in browser + unit tests. Lists quizzes with context labels (`Class • Subject` or `Online Offering`), status badges, search query, and publish/archive buttons. |
| **A2** | Draft editor for 4 question types (MCQ, True/False, Matching, Short Answer), reordering, marks, pass thresholds, timers, retakes. No JSON editor. | `src/modules/learning/QuizEditorPage.tsx`, `src/modules/learning/quizDomain.ts`, `src/modules/learning/quizService.ts` | Teacher creates draft, edits prompts, options, keys, marks; validates empty/invalid keys. | **COMPLETED** | Implemented interactive rich editor supporting all 4 question types, question reordering (Up/Down), default marks, pass marks, time limit, and validation guards. |
| **A3** | Reliable persistence & safe keys: atomic draft save RPC/service, staff-authorised read of complete quiz with keys, learners never receive keys. | `supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql`, `src/modules/learning/quizService.ts` | Atomic save succeeds without partial state; staff reads keys; learner API cannot select keys. | **COMPLETED** | Created forward migration `20261001000001`. Added `save_learning_quiz_draft` RPC and `get_staff_quiz_details` SECURITY DEFINER RPC with staff-only authorization. Learner table SELECT on `answer_key` remains revoked. |
| **A4** | Review, Preview & Publish: Teacher test-preview without pupil grade pollution; server-side publish validation; historical attempts protected. | `src/modules/learning/QuizEditorPage.tsx`, `src/modules/learning/quizService.ts`, migration | Test-preview does not write `learning_results`; publish verifies complete items; edits blocked on scored attempts. | **COMPLETED** | Implemented inline Preview Modal in `QuizEditorPage` running pure domain `previewScore`. `CANNOT_MUTATE_SCORED_QUIZ` database guard prevents modifying questions once student attempts are scored. |
| **A5** | Learner discovery, physical + online delivery, result integrity: Student sees assigned quizzes in portal, takes quiz, scores deterministically, lands in `learning_results` and gradebook. | `src/modules/online/StudentOnlineHomePage.tsx`, `src/modules/learning/StudentQuizPanel.tsx`, `src/modules/learning/quizService.ts`, migration | Eligible physical and online students discover quiz, complete it, see score, teacher sees in gradebook. | **COMPLETED** | Added `Quizzes & Diagnostics` card on `StudentOnlineHomePage` powered by `quizService.listLearnerQuizzes`. Shows attempt states (Not started, In progress, Completed with score) and links directly to `/student/quiz/:quizId`. Migration grants physical learners RLS read via active `student_enrolments`. |

---

## 4. Phase A Verification Summary

- **Verification Command:** `npm run verify:all`
- **Output:**
  - Mock Rot Audit: **PASSED** (60 services checked, 0 errors)
  - Contracts Audit: **PASSED** (0 errors)
  - Column Drift Audit: **PASSED** (130 tables, 1248 selected columns verified against 128 migrations)
  - Migration Audit: **PASSED** (128 migrations checked, 0 errors, 18 inherited warnings)
  - TypeScript Typecheck: **PASSED** (0 errors)
  - Vitest Test Suite: **PASSED** (**985 passed / 26 skipped** in 126 test files, 0 failed; +22 tests in `src/test/learning-quiz-authoring.test.ts`)
- **Live Supabase E2E Probe Suite:** `node scripts/verify-phase-a-quiz-e2e.mjs` -> **9/9 PROBES PASSED** against live remote PostgreSQL (`vhivioulpbdyaynkqpja`).
- **Closure Report:** Formal report at `docs/verification/preview-workflows/phase-a/phase-a-closure-report.md`.
- **Production Bundle:** `npm run build` completed cleanly with zero errors.
- **Git Hygiene:** `git diff --check` passed with 0 whitespace or formatting errors.

---

## 5. Phase A Remediation Ledger (Findings A-R1 to A-R12)

| Remediation ID | Finding Description | Implementation Fix | Verification Method | Status |
|---|---|---|---|---|
| **A-R1** | Save RPC lacked school ownership checks on existing quiz, class, subject, and question IDs. | `save_learning_quiz_draft` RPC checks caller school ownership against target quiz, `classes`, `subjects`, `streams`, `online_offerings`, and `learning_quiz_questions`. Rejects spoofed IDs with explicit error. | Unit test in `learning-quiz-authoring.test.ts` + migration contracts check. | **FIXED** |
| **A-R2** | `start_learning_quiz_attempt` lacked publication check and active enrollment guard; legacy 3-arg overload accepted spoofed pupil IDs. | Dropped 3-arg overload `start_learning_quiz_attempt(UUID, UUID, UUID)`. Hardened 1-arg `start_learning_quiz_attempt(UUID)`: authoritative on `auth.uid()`, enforces `(is_published AND status = 'published')`, and validates active class/stream/offering enrollment. Removed fallback in `quizService.ts`. | Unit tests in `learning-quiz-authoring.test.ts`. | **FIXED** |
| **A-R3** | MCQ answer key casing mismatch (`optionId` vs `option_id`) awarded 0 marks on submission. | `score_quiz_answers` RPC uses `COALESCE(v_ans->>'option_id', v_ans->>'optionId')`. Domain `scoreQuiz` supports both. `StudentQuizPanel.tsx` sets both `{ option_id: opt.id, optionId: opt.id }`. | Tested in `learning-quiz-authoring.test.ts` and `learning-quiz-contracts.test.ts`. | **FIXED** |
| **A-R4** | Matching questions saved empty options and could not be answered by students. | `createDefaultQuestion('matching')` initializes options structure; `saveQuizDraft` formats shuffled right terms into `options: { left, right }`. `StudentQuizPanel.tsx` renders left prompt + accessible right `<select>` dropdown. | Tested in `learning-quiz-authoring.test.ts` and UI test suite. | **FIXED** |
| **A-R5** | Scored quizzes and questions could be mutated underneath existing learner attempts; attempts could regress from scored to draft. | `save_learning_quiz_draft` blocks modifying questions if attempts are `'scored'` or `'submitted'`. Added PostgreSQL trigger `check_learning_quiz_attempt_update` blocking state regressions (`scored` -> `draft`) and preventing student/quiz identity mutations. | Migration trigger + test suite in `learning-quiz-authoring.test.ts`. | **FIXED** |
| **A-R6** | Publishing bypassed validation; teachers could publish empty/incomplete questions. | Added `publish_learning_quiz(UUID)` SECURITY DEFINER RPC validating title, context, question counts, option counts, correct keys, matching pairs, and short answer keys before setting published status. | Unit tests in `learning-quiz-authoring.test.ts`. | **FIXED** |
| **A-R7** | Teacher allocation scope missing; all school classes/subjects were offered indiscriminately. | `QuizEditorPage.tsx` uses `resolveMyEmployeeId` and `teaching_allocations` to scope dropdowns to approved classes/subjects for teachers (leadership retains school-wide access). Added stream selector and automatic reset on class change. Added `release_results_at` picker. | Component test suite + typecheck. | **FIXED** |
| **A-R8** | "Review attempt" automatically started new attempts; retries on network drops failed with "already submitted". | `getLearnerQuizAttempt` inspects attempts without starting new ones. `StudentQuizPanel.tsx` renders completed attempts in review mode. "Retake Quiz" button only appears when permitted. `submit_learning_quiz_attempt` returns existing result ID idempotently on network retry. | Unit tests in `learning-quiz-authoring.test.ts`. | **FIXED** |
| **A-R9** | Failed quiz/attempt loads rendered reassuring empty states ("No quizzes assigned"). | `listLearnerQuizzes` throws error on query failure (fails closed). `StudentOnlineHomePage.tsx` renders prominent error banner with "Retry" action instead of an empty state. | Component test suite. | **FIXED** |
| **A-R10** | Quiz results appeared as "General / Assessment" on report cards; delayed scores were not masked. | `reportCardService.ts` joins `quiz:learning_quizzes!learning_results_quiz_id_fkey(id, title, subjects(name))` so authored subject and quiz title flow directly into report cards. Scores are masked before `release_results_at`. | Verified in `learning-report-card.test.ts`. | **FIXED** |
| **A-R11** | Teacher preview showed raw answer keys instead of an interactive learner experience. | `QuizEditorPage.tsx` includes an interactive Practice Preview modal with "Teacher Practice Mode — No grades recorded" badge, live input fields for all 4 question types, live deterministic score calculation via `scoreQuiz`, and toggleable answer key review. | Verified in `learning-quiz-ui.test.tsx`. | **FIXED** |
| **A-R12** | Teachers could not save incomplete drafts; "Save Draft" on published quizzes kept them published. | `validateQuizDraft(..., 'draft')` allows WIP questions during drafting. Dedicated "Save Draft" vs "Publish Quiz" actions with confirmation. `beforeunload` warns on unsaved changes. | Verified in `learning-quiz-authoring.test.ts`. | **FIXED** |
