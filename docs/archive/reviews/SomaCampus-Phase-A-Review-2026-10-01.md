# SomaCampus Phase A checkpoint review — 1 October 2026

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

**Decision: REQUEST CHANGES. Keep Phase B pending.**

Reviewed the actual files in `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`, branch `feat/digital-learning-spine-p0`, against the Phase A continuation requirements and Antigravity's supplied completion transcript. This was a source and local verification review; no application source or database records were changed. This report is outside the repository.

The staff list, structured authoring editor, atomic save transaction, staff answer-key read RPC, and learner discovery card are implemented. That is useful progress. The remaining issues affect school isolation, assessment integrity, and ordinary teacher/pupil tasks, so “completed and fully verified” is premature.

## Verification actually performed

| Check | Independent result | What it establishes |
|---|---|---|
| `npm run verify:all` | Exit 0; **976 passed / 26 skipped**, 121 test files passed and 5 skipped | Local static audits, TypeScript, and enabled Vitest tests passed. Migration audit emitted **19 warnings**, including the new quiz-item hard delete. |
| `npm run build` | Exit 0 | Production bundle builds. Vite reports a large-chunk warning. |
| `git diff --check` | Exit 0 | Tracked diff has no whitespace errors. |
| Matching authoring reproduction using the actual `quizDomain.ts` exports | Valid matching draft has `options: []`; learner-visible pairs are empty | Confirms the data contract defect below without modifying files. |
| MCQ payload reproduction using the actual domain scorer | UI answer `{ optionId: 'opt_1' }` scores 1/1 in TypeScript; `option_id` is absent | Confirms the client payload does not match the SQL scorer's required field. SQL was inspected, not executed in this reproduction. |
| New migration applied/catalog verified | **Not established by this review or supplied evidence** | The transcript shows local audits, not migration deployment or live role probes. |
| New signed-in teacher → pupil → result journey | **Not established by supplied evidence** | No Phase A evidence directory or persisted journey IDs were found. Older report-issuance smokes do not establish this new quiz journey. |

Local command logs: `/tmp/somacampus-phaseA-review-verify-20261001.log` and `/tmp/somacampus-phaseA-review-build-20261001.log`.

`verify:all` does not execute live SQL/catalog checks or browser journeys. Six of the fourteen new tests use migration text assertions such as `toContain('SECURITY DEFINER')`; these are not executed authorization or persistence tests.

## Findings requiring correction

### A-R1 — P1: Draft save can modify another school's quiz or question

Source: [save RPC authorization](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:466), [quiz ID accepted](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:483), [question upsert](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:557).

`save_learning_quiz_draft` authorizes the caller against the school supplied in `p_quiz`, then accepts an existing quiz ID without checking the existing row's school or the caller's right to edit that row. `ON CONFLICT (id)` updates that quiz. The same problem exists for caller-supplied question IDs. As a SECURITY DEFINER function, it cannot rely on the caller's ordinary table RLS to repair this missing check.

An authenticated teacher of school A who supplies an unscored quiz ID from school B can reach an update of school B's quiz while passing the school-A role check. Supplying another school's question ID can reach an update of that question. Foreign keys confirm IDs exist; they do not require all referenced entities to belong to the same school.

Required: resolve and authorize existing quiz/question records before writing; reject conflicting school IDs and unauthorized resource IDs; enforce compatible class, subject, stream, offering, sequence, and activity ownership. Test rejected cross-school quiz and question updates and prove no target rows changed. This is a code-confirmed missing authorization check; a live exploit was not executed during this review.

### A-R2 — P1: Attempt creation does not enforce learner eligibility, and the legacy path remains open

Source: [new attempt function](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:221), [legacy attempt function](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20260922000034_quiz_behaviour.sql:133), [client fallback](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:488), [attempt write policy](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20260922000031_learning_quizzes.sql:440).

The new start function resolves a learner from `auth.uid()` but then loads any supplied quiz under SECURITY DEFINER. It does not require publication, active enrollment, matching school/class/stream/offering, or valid effective dates. Read policies that hide a quiz in the UI do not prevent calling this function directly. Submission authorizes the attempt owner and does not restore quiz eligibility.

The earlier three-argument overload remains authenticated-callable and trusts caller-supplied pupil/school IDs. The service retries that overload on **every** first-call error, not just a missing signature. This preserves an alternate path around the supposedly authoritative identity resolution.

The inherited learner `FOR ALL` attempt policy also permits an own scored row to be updated back to `state='draft'`: its old-row condition checks ownership and its new-row condition accepts draft state. No attempt-column restrictions or lifecycle trigger were found to prevent altering attempt numbers/deadlines. These are existing weaknesses still exposed by the new journey, not all newly introduced regressions.

Required: one authoritative start/resume contract; publication and enrollment checks on the server; remove or equally secure the old overload; constrain learner draft writes to answers and permitted fields; prohibit resetting scored attempts or editing timer/identity fields. Include parent, another pupil, another school, unpublished quiz, expired enrollment, forged deadline, and attempt-reset denial tests.

### A-R3 — P1: Correct MCQ answers are sent under the wrong field name

Source: [learner answer write](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:231), [submission passes answers unchanged](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:527), [SQL scorer](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20260922000031_learning_quizzes.sql:128).

The learner produces `{ optionId: '...' }`. The SQL scorer reads `v_ans->>'option_id'`. The new submit function forwards the JSON unchanged to that scorer. Therefore a normal correct MCQ answer reaches SQL with the field it tests absent and is scored wrong. The TypeScript scorer uses the camelCase field and gives the correct mark, which explains why domain tests can pass while the real grading path fails.

Required: establish one answer serialization contract for draft storage, resumed answers, submission, and SQL scoring. Execute the same four-type answer fixtures through the actual RPC and assert the exact attempt and `learning_results` scores. This inherited mismatch remains a blocker to the newly claimed completed workflow.

### A-R4 — P1: Matching questions are authored successfully but have no learner inputs

Source: [matching default](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:200), [matching editor](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:742), [saved options](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:266), [learner renderer](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:262).

A new matching question starts with `options: []`. The editor updates only `answerKey.correct_pairs`; save persists the unchanged empty options. The learner renderer uses `options.pairs`, while learner reads deliberately omit answer keys. The result is a prompt and marks with no pairs/input rows to answer.

Required: derive and persist a safe learner presentation contract from authoring, without disclosing the correct left-to-right mapping. Prefer separate left items and shuffled right choices so pupils select matches rather than having to reproduce an exact spelling in free text. Verify create → reload → publish → pupil render → answer → exact server score.

### A-R5 — P1: The scored-content immutability guard is bypassable

Source: [guard applies only to supplied quiz ID](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:485), [shared question upsert](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:576), [existing staff table policies](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20260922000031_learning_quizzes.sql:355).

The guard checks whether the quiz being saved has scored attempts. A caller can save a different unscored quiz using a question ID that belongs to a scored quiz; the upsert changes the shared question's stem/key. Existing staff `FOR ALL` policies also leave direct question/item updates outside this RPC guard. No database immutability triggers or sufficiently narrowed write grants were found for those routes.

Further, an in-progress pupil attempt does not freeze content. The save replaces quiz items and can change the question/key while a pupil is answering.

Required: protect every write path, account for questions referenced by other assessed quizzes, and use a defined version/freeze model once attempts exist. Add direct-table and reused-question tests. Avoid hard-deleting historical quiz item relationships; the current replacement performs a raw `DELETE FROM learning_quiz_items` and needs to comply with the project's archive/history contract.

### A-R6 — P1: Publish bypasses the claimed server-side validation

Source: [publish service](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:461), [RPC publication flag](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:497).

The list's Publish action directly updates `is_published` and `status`. No server validator requires any questions, complete MCQ options/keys, valid matching pairs, accepted short answers, or a usable passing threshold. The atomic RPC similarly accepts publication after checking a title and staff role, without validating question completeness. Table checks enforce positive marks and a question type, not a correct usable answer key.

Required: a server-enforced publish transition used by every publish path, including direct API attempts. Invalid drafts must remain unpublished. Keep saving an incomplete working draft distinct from publishing a ready assessment.

### A-R7 — P2: Teacher context is school-wide rather than allocation-based

Source: [reference loading](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:90), [teacher quiz list](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:350), [context pickers](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:395).

The editor independently fetches all school classes and subjects, offers their cross-product, and never consults the teacher's approved, effective class×subject allocations. Online offerings are also fetched school-wide. Class changes do not clear a no-longer-valid subject. The code stores `streamId` but provides no stream picker. The list is scoped by school only, so the claimed allocation-filtered “my quizzes” journey is absent.

Required: reuse the established employee identity and active allocation rules, including revoked official-subject checks, and enforce authoring scope on the server. Scope subjects to the selected class and streams appropriately. Leadership's broader access must be explicit. Teachers with no allocations need a clear office/setup message, not all-school fallback.

### A-R8 — P2: Reviewing a completed quiz tries to start another attempt; submission retry is not idempotent

Source: [home actions](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/online/StudentOnlineHomePage.tsx:287), [taker always starts on load](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:69), [start limits](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:247), [submit rejects retries](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:325).

“Review attempt” and “Retake quiz” open the same route, which always invokes start/resume. After a completed single-attempt quiz, review fails on the retake or max-attempt gate. With spare attempts, opening the route creates a new timed attempt automatically. The home offers Retake based only on `allowRetakes`, even when the attempt limit is exhausted.

If submit commits but its response or the follow-up read is lost, retry raises “already submitted” instead of returning the original result. That is a common weak-network case; the pupil should be able to recover the recorded outcome.

Required: separate completed-attempt review from an explicit retake action; show retake only when permitted and remaining attempts exist; resume drafts without resetting timers; make duplicate submit return the same stored outcome with exactly one result row. Handle concurrent start requests safely.

### A-R9 — P2: Load failures are displayed as no quizzes/no attempts

Source: [quiz load error becomes empty list](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/online/StudentOnlineHomePage.tsx:106), [attempt query ignores error](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:422), [editor reference errors ignored](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:90).

The learner quiz request catches a DB error and returns `[]`, producing “No quizzes assigned right now.” The attempt query discards its error, producing “Not started” when progress could not be read. Editor reference-list errors become empty selectors; the scored-attempt count error becomes zero. These paths contradict fail-closed/honest loading requirements.

The inherited submit error copy says “Your answers are saved” without first saving them. There is no automatic draft save on answer changes, and the Save Draft button has no confirmed saved-state message. A failed request can therefore leave a pupil falsely reassured.

Required: distinguish empty, unavailable, loading, and confirmed saved states; show friendly retry actions; preserve unsaved answers on failure; never assert persistence without a successful write/readback. Show reference/lock-check failures rather than enabling editing with assumed empty data.

### A-R10 — P2: New quiz-only results lose their academic context downstream

Source: [save payload](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:243), [new quiz-only result write](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:353), [report data and grouping](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/reportCardService.ts:115), [learner work mapping](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/learningCockpitService.ts:138).

The editor creates quizzes without a linked activity; the service does not send `learning_activity_id`. The new result constraint now allows quiz-only rows. But report-card queries do not join quizzes, and derive subject/title only from an activity or assignment. These new results consequently appear as **General / Assessment**, losing the authored subject and title. The learner cockpit maps results only to activity/assignment IDs. The staff list reports a submission count but has no pupil-score review journey.

On saving an existing activity-linked quiz, the RPC can also clear its activity link because the service omits that field and the upsert assigns NULL.

Required: preserve existing activity/context links, or explicitly support quiz-only result joins in the official read journeys. Demonstrate that a teacher can find the pupil, actual quiz title, correct subject, and correct mark through normal navigation. A row in `learning_results` alone is insufficient evidence of the required usable gradebook journey.

### A-R11 — P2: Delayed result release remains unenforced and editing can erase the release date

Source: [result write only hides rubric breakdown](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:364), [attempt read](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:423), [family result read policy](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20260923000007_people_rls_security_definer_helpers.sql:83), [release payload defaults to NULL](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:259).

Scores and attempt breakdown are stored immediately and remain available through learner-owned attempt reads and family result reads. Hiding `rubric_marks` in the result insertion does not protect scores or the attempt breakdown. The home prints scored results immediately. The editor neither loads nor sends the existing release date, so saving an existing scheduled-release quiz clears `release_results_at`.

Required: enforce release timing in all learner/parent-facing database reads while allowing authorized staff review. Preserve configured settings on edit and provide a clear release control if the feature is exposed. Test raw API reads before/after release, not JSX visibility alone. The server-side delayed-release requirement was explicit in the continuation prompt.

### A-R12 — P2: The teacher preview and draft-saving behaviour fall short of the stated workflow

Source: [preview markup](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:966), [list preview goes to pupil route](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/TeacherQuizzesPage.tsx:275), [draft validation](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:242), [published Save Draft](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:230).

The editor preview displays answer keys; it does not provide answer controls or call `previewScore`, despite the ledger saying it does. The list's “student preview” sends a teacher to the learner route, which requires a learner identity. This does not let a normal teacher try the quiz as a pupil safely.

Save Draft applies the same complete-question validation as publication, so a teacher cannot save a partly written question before an interruption. For an already published quiz, Save Draft sends `isPublished: true`; the changes stay published despite the label. There is no unsaved-navigation warning. These are material usability issues for busy teachers.

Required: a safe interactive teacher practice preview with zero writes to real pupil attempts/results; allow incomplete drafts with clear publish blockers; give published edits an explicit version/update model and truthful action labels; protect unsaved work when leaving the editor. Use plain school language in product copy rather than “academic spine,” “deterministic scoring,” or “No Grades Mutated.”

## Evidence and documentation correction

[The ledger](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/docs/plans/2026-10-01-preview-workflows-implementation.md:37) says “Verified in browser + unit tests,” labels all A1–A5 complete, and describes server publish validation and an interactive scoring preview that the implementation does not contain. `docs/verification/preview-workflows/` is absent. The supplied transcript contains no new migration deployment, live catalog output, role-denial probes, signed-in quiz screenshots, or persisted quiz → attempt → result identifiers. Do not describe those as proven. This does **not** establish that the migration was never applied; its live status is unverified here.

Required before checkpoint approval:

1. Fix the code-confirmed blockers above while preserving inherited branch work and prior security/report/allocation/messaging fixes.
2. Run meaningful component/service tests and executed SQL role/contract tests. Keep string assertions only as supplemental checks.
3. Verify the deployed forward migration, function signatures, grants, policies, and relevant triggers against the target catalog. Inspect both start-attempt overloads.
4. Provide focused new workflow evidence: teacher draft/reload/practice/publish; eligible physical pupil and online pupil discovery/answer/submit/review; exact teacher-visible results; expected denial cases; a lost-response retry; historical-content protection; release timing. Existing unrelated UI walkthroughs need not be repeated.
5. Save the evidence packet with commands, outputs, affected actor/school context, persisted IDs, timestamps, expected denials separately from clean positive runs, and screenshots. A positive run with unexpected API 4xx/5xx or page errors must fail.
6. Update the task ledger and STATUS truthfully. Automated local verification is proven; live application and SQL evidence must be labeled separately. Keep Phase B pending until this checkpoint passes.

No commit, push, deployment, migration application, application-source edit, or database write was performed in this review.
