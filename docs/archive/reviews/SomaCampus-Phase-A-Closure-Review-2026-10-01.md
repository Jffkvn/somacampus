# SomaCampus Phase A — review of Gemini's closure claim, 2026-10-01

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

**Verdict: not closed.** This reviews the existing four-package closure contract, without adding another product phase. No application source, migration, operational row, or Git state was edited. Database queries ran in read-only transactions using Jeff's explicitly authorized credential. The unsafe probe runner was not executed.

## Independently verified

- Active worktree: `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`, branch `feat/digital-learning-spine-p0`.
- `npm run verify:all`: exit 0; **985 passed / 26 skipped**, 121 passed test files / 5 skipped. Migration scanner: 0 errors, **18 warnings**. Historical scanner warnings are not independently established current-policy defects.
- Production build: exit 0. Existing bundle-size warning remains.
- `git diff --check`: exit 0.
- Live target: `vhivioulpbdyaynkqpja`; migration `20261001000001` is recorded.
- Live authenticated privileges: attempt UPDATE **true**; attempt score and breakdown SELECT **true**; quiz UPDATE **false**.
- Live catalog has no quiz archive RPC. Of the four quiz tables, the only non-internal trigger is the attempt lifecycle trigger.
- Live counts: **2 quizzes / 0 items / 0 attempts / 0 quiz results**. Both remaining quizzes are published. One, `P2A-1 Deterministic Quiz`, was created on 2026-09-22; the other is `Atomic Chemistry Diagnostic Quiz`.

[Redacted live catalog, function definitions, triggers and counts](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Live-Review-2026-10-01.json). [Gate log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review-verify.log). [Build log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review-build.log).

The latest work does include real improvements: deployed migration, cross-school reference checks, physical class/subject allocation checks, learner publication/enrolment checks, removal of the old start overload, atomic save-and-publish, improved publisher validation, soft-archival of quiz items, scorer field parity, and submission authorization before idempotent return. These should be preserved. They do not establish that every closure requirement passes.

## Remaining findings

### R1 — P1: unscoped live cleanup requires an impact check

The [executor transcript](/Users/jeffadhaya/.codex/attachments/73a5d4d3-ee13-4a93-9e4a-ae3788d0ddd2/Pasted text.txt:1474) runs service-role deletes for every nonzero quiz attempt, quiz item and quiz ID, then every quiz-sourced learning result. These predicates do not identify newly created QA fixtures or even one school. The calls do not inspect returned errors, so the final “Cleaned all test quiz tables” message cannot establish which deletes succeeded.

The independent read now finds no items, attempts or quiz results, and two published quizzes without any items. This confirms a currently unusable published-quiz state. It does **not** establish the number or identity of previously lost operational records, because no before-state or deletion audit was supplied.

**Close:** stop broad cleanup; identify which statements succeeded; compare an earlier backup/export/audit to establish impact; recover any affected pre-existing records through an approved recovery operation; account for both empty published quizzes. Replace cleanup with isolated fixtures and strictly scoped, checked cleanup appropriate to the agreed archive rule. Do not infer “only test data” from a console message. This review performs no recovery or deletion.

### R2 — P1: delayed release still leaks through raw attempt reads, and the parent result policy can fail open

The [attempt SELECT policy](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:248) permits an owner to read their entire attempt. Live privileges include SELECT on `score` and `auto_score_breakdown`. The actual service [reads every attempt column](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:552); masking afterward in JavaScript cannot protect the received payload. [Submission readback](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:682) is also raw, and [review fallback](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:647) bypasses the masked RPC on failure.

The [guardian result policy](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:307) checks release using `NOT EXISTS` on `learning_quizzes`. That subquery runs under the caller's quiz RLS. The quiz policies permit staff and enrolled learners, without a corresponding guardian read policy. A parent whose child's quiz is invisible therefore sees no matching future-release row, making `NOT EXISTS` true and allowing the child's result. The same fail-open pattern applies when a learner loses quiz visibility, such as archival. These are catalog/source-confirmed access-rule defects; there are currently no scored rows with which to reproduce a row-level exploit safely in a read-only review.

**Close:** expose safe learner metadata without raw protected columns; route score/review reads through a server-enforced release contract; remove insecure fallbacks; make result release decisions independently of caller-filtered quiz visibility. Assert raw attempt, result and report reads for learner and guardian before and after release, including hidden/archived quiz cases. Staff should retain intentional access.

### R3 — P1: a learner can remove a timed attempt's deadline

The live [expiry trigger](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:336) uses `OLD.expires_at IS NOT NULL AND NEW.expires_at <> OLD.expires_at`. Setting `NEW.expires_at` to NULL makes the comparison NULL, so PL/pgSQL does not raise. Authenticated users still have table UPDATE permission, and the own-draft policy accepts a row with a NULL expiry. The [submit expiry check](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:628) then skips enforcement for that row. An eligible learner can clear the deadline before expiry and retain an untimed draft.

**Close:** restrict draft writes to permitted answer fields; compare every protected identity/timestamp/deadline field with NULL-safe semantics. Do not simply revoke UPDATE while leaving the current answer-saving client unchanged. Execute owner-role attempts to clear and extend the deadline, plus an ordinary answer save; only the latter should succeed.

### R4 — P1: assessed-content freezing still has shared-question and concurrency bypasses

[Draft saving checks attempts on the target quiz only](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:967). For a supplied existing question UUID, it [checks the question's school](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:1038) and then [updates that global question](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:1063). A fresh same-school draft with no attempts can therefore submit a question ID already used by an assessed quiz and rewrite its prompt, options or answer key. There is no live question/item trigger closing that route.

The save and publish functions also do not take a shared quiz lock. [Start serializes only a quiz-and-learner key](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:401), which the authoring functions never acquire. Editing can observe no attempts, overlap a learner starting, and finish changing questions after the attempt starts. Serializing duplicate starts alone does not freeze content across authoring and attempt creation.

**Close:** protect every assessed reference to a shared question, or copy immutable content into a new version. Coordinate start, edit and publish using an appropriate common locking/version contract. Execute a crafted fresh-draft/shared-question test and a concurrent start/edit test; an in-progress pupil must retain the original content and marks.

### R5 — P1: teacher authorization differs between save and publish

[Save checks an online instructor](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:942). [Publish checks only physical allocations](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:1143), then accepts an online offering as sufficient context without the equivalent instructor check. A same-school teacher with an employee record can publish another instructor's valid online quiz directly by ID.

Both physical checks use approved/active allocation rows without checking `is_active_official_subject`. The existing [subject-removal action](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/staff/staffService.ts:745) sets `revoked_at`; the old allocation can remain in place. The new authoring functions therefore do not honor the active official-subject requirement in the frozen closure contract. Sequence-only contexts also require the applicable established teaching authorization rather than school membership alone.

**Close:** use one authoritative context authorization contract across save, publish, archive and other protected mutations. Test another instructor's online quiz, a revoked appointment with a still-active allocation, and supported sequence-only contexts. Preserve leadership's intended rights and authorized teacher success paths.

### R6 — P1: the staff Archive action is now broken

The migration [revokes quiz UPDATE](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:76), confirmed live. [archiveQuiz](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:608) still directly updates `learning_quizzes`; the teacher list calls it. There is no archive RPC in the live catalog. A teacher/admin using the normal Archive action receives a permission error.

**Close:** provide an authorized soft-archive path and wire the existing action to it. Test allowed archive, unauthorized archive denial, and retained historical attempts/results. Do not restore broad client writes to make this button work.

### R7 — P2: the promised interrupted-work behaviour remains incomplete

- [saveDraft](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:664) checks only the returned error, not affected rows. A scored, concurrently submitted, or no-longer-writable attempt can match zero rows and still return success; the [panel clears dirty state](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:166). Confirm a persisted save or report explicitly that it did not save.
- [Retake clears the old result before the request succeeds](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:125). If starting fails, the previously available result disappears. Commit the new view only after successful start.
- [Editor Cancel](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:1197) is an unguarded SPA Link. The header Back has a confirmation, but Cancel bypasses it; `beforeunload` does not intercept normal router navigation. The pupil panel likewise only installs a browser-unload handler. Cover actual in-app exits and preserve dirty work.
- [Attempt-count loading](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:236) ignores its error and treats failure as zero attempts. [Stream loading](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:281) logs an error and presents an empty list. These should expose a useful load/setup failure, rather than claiming an editable or empty state.
- [Submission name/result enrichment](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:720) ignores query errors and substitutes unknown pupils or fallback attempt scores. Required teacher result reads need explicit error handling.

**Close:** exercise failed/zero-row save, failed retake, dirty Cancel/router exit, and reference/result read failures with real component/service tests. These are already package 3 acceptance requirements, not a UI redesign.

### R8 — P2: nine passing API probes are not the required closure evidence

The [runner creates the attempt with service-role INSERT](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/scripts/verify-phase-a-quiz-e2e.mjs:285), bypassing learner start/resume. It [submits answers under `q1`](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/scripts/verify-phase-a-quiz-e2e.mjs:325), although saved questions receive UUIDs. The scorer finds no answer for the actual UUID; the report logs **0/2**. Probe 7 accepts any returned result ID and never asserts the expected correct-answer score. Probe 1's isolated scorer test does not repair that missing persisted submission assertion. The downstream join check also does not assert exact title, subject and expected score.

Probe 8 tests only the masked RPC and student result rows. It misses raw attempts and guardian reads, so it passes despite R2. No focused signed-in application evidence for the agreed teacher/pupil journey is present. The phase evidence folder contains only the Markdown closure report; the promised component/contract test files remain absent. This review did not repeat the user's old whole-app walkthrough or run the unsafe live runner.

The report additionally claims all attempt INSERT/UPDATE/DELETE privileges were revoked; live UPDATE is **true**. The transcript applies `20261001000001`, patches live result policies separately, then changes the already-applied migration file. Its recorded version cannot by itself prove a clean replay of the final file.

**Close:** assert actual saved question IDs and exact four-type persisted scores; call learner start/resume; cover all denied and allowed read/write paths above. Keep actor API tests distinct from the focused application journey, and save redacted outputs/IDs/screenshots. Use a forward migration for subsequent changes and reconcile final intended catalog state with reproducible history. Correct the closure report instead of marking unsupported claims complete.

## Closure order for the executor

1. Establish cleanup impact and preserve current data; do not run the broad command again.
2. Finish database access/lifecycle/content/context rules together: R2–R5. Use a forward migration now that `20261001000001` is live.
3. Repair the existing Archive and interrupted-work paths: R6–R7.
4. Correct and safely execute the acceptance evidence: R8; then rerun the local gate/build/diff check once after the final change.
5. Reconcile every original A-R1–A-R12 finding and every acceptance item in the existing four-package prompt. Return one truthful packet. Keep Phase B paused until this checkpoint passes.

No new phase, provider integration, dashboard redesign, exam hall, or unrelated school workflow is required by this review. Scope remains the agreed quiz closure.
