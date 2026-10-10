# SomaCampus Phase A — fourth review, 2026-10-01 (Africa/Kampala)

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

**Verdict: substantial progress, but the scoped quiz checkpoint is not closed.** No source, migrations or database records were edited. Live checks used read-only transactions with the explicitly authorized credential. The live mutation/cleanup runner was not executed by this reviewer.

## Evidence and fixes accepted

- Independently reran `verify:all`: exit 0, **985 passed / 26 skipped**, 121 passed / 5 skipped test files. Production build and `git diff --check` passed. The build still reports the existing large-bundle warning.
- Live `vhivioulpbdyaynkqpja` contains migration versions **20261001000001–04**.
- Attempt table SELECT and SELECT on score/breakdown are now **false** for authenticated; safe answer-column SELECT remains **true**. Raw grade exposure is fixed in this catalog, and the insecure service fallback is removed.
- The live release helper evaluates the underlying quiz under SECURITY DEFINER, fixing the prior guardian `NOT EXISTS` fail-open pattern.
- The NULL expiry comparison is now `IS DISTINCT FROM`; the old deadline-clearing defect is fixed.
- Archive now has a live authorized RPC and the service uses it. The old permission-denied Archive path is fixed.
- The ordinary physical authorization branch checks active official-subject appointments and dated approved allocations; the online-only branch now uses the actual online instructor model. The prior missing online-only publication check is repaired, though combined context authorization remains defective below.
- A question freeze trigger and copy-on-write for already assessed references are installed. Common locks protect start/edit/publish of the same quiz. This is real improvement; it does not cover all concurrent read/shared-reference paths below.
- Zero-row saves now throw; failed retakes keep the previous result; editor Back and Cancel use confirmation; attempt-count and stream read failures now produce visible errors.
- The original baseline quiz has **four active items restored**. This closes the empty-baseline-question defect, not the complete cleanup-impact investigation.
- The new probe uses learner start, real question IDs and an exact 2/2 MCQ assertion. The earlier `q1` / accepted 0/2 false-pass is fixed.

[Live catalog and read-only probes](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review4-Live-2026-10-01.json). [Actual service-export reproductions with a stub database](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review4-Service-Reproduction.json). [Local verification log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review4-verify.log). [Build log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review4-build.log).

## Findings requiring correction

### C1 — P1: Save Draft bypasses publication validation on an already published quiz

[Editor Save Draft](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:412) and [service draft validation](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:265) explicitly use draft mode. The [server save](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000002_teacher_quiz_hardening.sql:567) preserves published state while updating live questions and marks, and returns without invoking publication validation. The normal button is still labeled Save Draft, even for a published quiz.

Concrete teacher case: publish a valid quiz before any pupil starts; edit it, leave an MCQ choice/answer key or prompt unfinished, and click Save Draft. Draft validation permits incomplete question content; the server leaves the quiz published with those changes. Pupils can receive an incomplete assessment. The atomic Save & Update path does not protect this other write path.

**Close:** every mutation of published content must preserve a valid live version. Either validate a published update in the same transaction, or save unfinished changes into a separate draft/version. Make the button and confirmation match that behaviour. Assert that an incomplete save against a published quiz cannot expose incomplete content and that failed publication leaves the previous live content/status unchanged. Source/catalog-confirmed; no live records were mutated to demonstrate it.

### C2 — P1: combined contexts bypass authorization; existing-target authorization is still missing

The [authorization helper returns TRUE immediately after an allowed physical allocation](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000004_fix_online_offering_teacher_authz.sql:73), before inspecting a supplied online offering or teaching sequence. School ownership checks do not require all supplied contexts to be authorized and compatible.

A read-only check under the allocated teacher's actual authenticated claims returned:

| Input | Authorized |
|---|---|
| Allocated physical class + Science | true |
| Unallocated online offering only | false |
| Same allocated physical class + that unallocated online offering together | **true** |

Save, publish and archive rely on this helper, so combining fields defeats the online-only denial. Learner eligibility then accepts either context, broadening who can take the quiz.

There is a related existing-target problem: [save authorizes the proposed payload](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000002_teacher_quiz_hardening.sql:512) before loading the existing quiz. Its target check then verifies only school ownership. A teacher can supply a same-school quiz from outside their allocation and move it into their own authorized context without first being allowed to manage the original quiz. Preserved sequence/activity references also need validation against the final effective context.

**Close:** validate the complete final context, including preserved references, and reject incompatible or unauthorized combinations. Authorize both the existing target and the proposed change for teachers; retain deliberate leadership powers. Test mixed contexts and same-school outside-allocation target edits. The helper bypass above is live-reproduced; no unauthorized mutation was attempted.

### C3 — P1: repeating one correct matching pair awards full marks

The [SQL matching scorer](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000001_teacher_quiz_authoring_and_physical_access.sql:533) checks that each supplied pair exists in the key and that the supplied count equals the key count. It never requires each required pair to appear once. [The TypeScript scorer](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:84) has the same defect.

Read-only live reproduction: key contains Uganda→Kampala and Kenya→Nairobi, worth 2 marks. Supply Uganda→Kampala twice and omit Kenya→Nairobi. The live scorer returns **2/2, correct=true**. This is not a correct completed matching answer. The ordinary UI avoids duplicate left items, but pupil-controlled request JSON can still exploit the server scorer.

**Close:** require an exact valid set of pairs with unique left items and no omissions/duplicates, using the same rule in both scorers. Under the existing all-or-nothing marking model this malformed answer must not earn full marks. Test correct reordered pairs, a duplicate, a missing pair and a wrong pair, including persisted submission scoring. No quiz/attempt/result row was created by this pure-scorer check.

### C4 — P1: the application can display another attempt or the wrong score

[submitAttempt](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:697) reads the exact attempt metadata, then discards the submission's result ID and asks [getLearnerQuizAttempt](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:704) for the quiz's **latest** attempt. The live RPC orders by attempt number, rather than accepting the submitted attempt ID.

An isolated execution of the actual service export reproduced retrying attempt 1 while attempt 2 exists: the server returned result 1, but the service returned **attempt 2**. A draft retake can therefore be misrepresented as the result of an earlier submitted attempt.

Separately, [the quiz-home result query](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:569) does not select `attempt_id` or specify ordering. It maps multiple results by quiz ID and takes whichever row happens to arrive last. The same actual service export reproduced latest attempt 2 (score 2) paired with an older result's **score 0**. Database row order is not an attempt association.

**Close:** return release-safe data for the exact submitted attempt, preserving attempt/result identity. Associate quiz-home results by `attempt_id`, not arbitrary per-quiz row order. Assert attempt-1 retry after attempt 2 exists, different retake scores, and response-loss retry through the service/panel path. Preserve the new server-side score protection. These are actual service-code reproductions using stubs, not live data mutations.

### C5 — P1: content consistency still has gaps around attempt creation

[The pupil loads questions before starting the attempt](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:81). If a teacher updates an unattempted quiz between that load and the start RPC, the pupil keeps the old question pack while submission is graded against the new key. Locking the start transaction cannot protect a question read that happened before it.

For shared references, [copy-on-write checks only attempts that already exist](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000002_teacher_quiz_hardening.sql:610), while [the authoring lock covers only the destination quiz](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000002_teacher_quiz_hardening.sql:535). An edit of quiz A using an unassessed question already linked to quiz B can overlap a start on B. The question trigger checks existing attempts at update time, but B can start after that check and before A commits the changed shared content. The per-quiz locks use different keys in this case.

**Close:** obtain or verify the learner question pack against the successfully established attempt/version; coordinate shared-reference changes with all relevant starts, or copy shared questions into an independent version before editing. Add a real concurrency test for the pre-start load window and for two quizzes sharing a question. These remaining interleavings are source/catalog-confirmed gaps; a concurrent live write test was not executed during this read-only review.

### C6 — P2: ordinary in-app exits still lose work, and draft contracts disagree

Editor Back/Cancel are fixed, but they are only two buttons. The editor and pupil panel still use `beforeunload` for general protection; there is no router guard. [Pupil Back to home](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPage.tsx:53), sidebar navigation and browser history changes can unmount the component without that browser-unload event. Unsaved answers disappear. Neither panel persists them to browser storage, so “retained on this device” needs to mean only while the page remains open unless persistence is implemented.

A second interrupted-work issue: [domain draft validation](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:245) accepts a title-only draft, while the live teacher context helper returns false with no context. A teacher can pass local Save Draft validation and get “not allocated” merely because class/subject selection is unfinished. Define the supported contract and enforce it consistently with friendly wording; do not promise optional-context teacher saves that the database rejects.

The remaining unrestricted table UPDATE grant also permits draft `id` and `created_at` changes, which the trigger does not compare. The old NULL timer defect is fixed, but the report's stronger “only answers and updated_at” contract is not yet enforced. Use a minimal permitted-field contract rather than relying on an incomplete list of protected fields.

**Close:** protect actual router/history exits, demonstrate saved/reloaded work and failed save behaviour, align draft-context rules, and restrict draft identity/audit-column writes. Keep this to the existing interrupted-work and database-contract package; no offline-product redesign is required.

### C7 — P2: cleanup impact and closure evidence are still overstated

Restoring four question links is confirmed. But the [September 22 quiz report](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/docs/verification/p2-quiz-ui-report.json:36) documents historical result `90b2b6ef-9a44-4003-9ef8-a17c7b053a8f`, score 4/5. A read-only check finds that result absent and **zero attempts** on the baseline quiz. Thus rebuilding the four items did not restore its prior attempt/result history. The known record is a QA record; this does not establish loss of customer records or precisely when each historical row disappeared. Document its disposition and investigate whether anything beyond QA was affected, rather than claiming a complete forensic recovery from item restoration alone.

Current live state contains five quizzes, six items and one draft QA attempt. Four quizzes besides the baseline are probe fixtures. The [runner calls process.exit inside its try](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/scripts/verify-phase-a-quiz-e2e.mjs:164), bypassing `finally` on failure. Its [cleanup ignores every returned delete error](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/scripts/verify-phase-a-quiz-e2e.mjs:667) and prints set sizes as deleted counts. Its [baseline check merely prints a count](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/scripts/verify-phase-a-quiz-e2e.mjs:683), does not assert publication/four active items, and does not filter `is_active`. Therefore “strictly scoped and checked cleanup” and “baseline verified intact” are stronger than the runner guarantees. Scope is improved; error handling and assertions remain incomplete.

The probe now verifies one real MCQ submission and separately calls a pure MCQ/matching scorer. It still does not establish persisted four-type correctness, multiple attempts, concurrency or the application behaviours above. The phase evidence folder still contains only a Markdown report, not the requested execution/actor-ID packet or focused app evidence. The new changes have not added component/service regressions for these failures; the local total remains 985.

**Close:** record known QA losses and any unresolved impact honestly; clean only confirmed owned fixtures from failed runs; replace immediate exits with failures that still execute checked cleanup; assert expected baseline rows/status/active marks. Save real outputs and IDs and add the focused acceptance cases above. The Submissions RPC currently lists pupils with attempts, not every pupil in the class; describe it as a submission list unless the complete roster is actually implemented. Do not call the current record a 100% end-to-end closure packet.

## Bounded completion instructions

These findings remain inside the existing four-package quiz closure contract. C3 is a newly demonstrated grading defect within its existing four-type correctness requirement; it is not another product phase. Other findings are residual paths in already named publication, context authorization, exact-attempt retry, content freezing, interrupted-work and evidence requirements.

Preserve the fixes accepted above. Address C1–C6 together, using a forward migration after live version 04. Finish C7's safe evidence/cleanup accounting, then run the final gate/build/diff check once. Reconcile the original A-R1–A-R12 acceptance matrix from actual evidence; do not treat ten green API probes as proof of untested application or concurrent behaviour. No whole-app walkthrough, unrelated HR/fees work, new exam hall, commit/push or Phase B is requested by this review.
