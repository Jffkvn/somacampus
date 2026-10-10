# Antigravity — finish the existing SomaCampus Phase A remediation

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

You are continuing your existing work. Preserve it. Jeff wants this phase closed with a working, verified teacher/pupil journey, and wants to avoid another cycle of isolated fixes followed by unsupported completion claims. Codex remains planner/reviewer; you are executor.

Work only in `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`, branch `feat/digital-learning-spine-p0`. Preserve all inherited dirty changes. Read the applicable AGENTS.md, production trust rules, verification skill, existing continuation plan and the previous review before editing. Do not reset, commit, push, or start Phase B as part of this closure task.

The new local gate is independently confirmed: **984 tests passed, 26 skipped; build and diff check passed**. Several fixes are present: MCQ field parity, matching learner options, existing-attempt review, the interactive editor practice modal, explicit learner-load errors, cross-school quiz/question checks, and quiz title/subject joins in report cards. Preserve these. Local verification is not live verification. Your latest report explicitly says the new migration has not been deployed.

Finish these **four bounded work packages together**. They are remaining parts of A-R1–A-R12, not new product phases. Use their acceptance tests to check the whole result before reporting completion.

## 1. Make database rules authoritative across all access paths

Inspect the final catalog implied by the migration chain, not only the new RPCs. Existing staff `FOR ALL` quiz/question/item policies and learner `FOR ALL` attempt policies still exist. The new migration does not narrow those policies or table write permissions. Adding a safe RPC leaves bypasses if clients can still write directly.

Required outcomes:

- A normal teacher can author and manage only contexts permitted by their current approved allocations and active official-subject authorization. Reuse established employee identity, effective-date and revocation helpers. Leadership retains intentional school-wide access. Enforce this in write RPCs, not just dropdowns. Check online authoring against the existing online teaching authorization model too.
- Validate school ownership of every supplied academic reference, including `teaching_sequence_id` and `learning_activity_id`. Validate that a stream belongs to the selected class, and that the context combination is compatible. The current function checks stream school only and does not check sequence/activity ownership.
- Restrict teacher direct quiz/question/item mutations so they cannot bypass publication validation, ownership or historical-content rules. Decide the minimum required direct grants from actual callers; route protected writes through authorized RPCs. Do not break existing legitimate callers silently.
- Learners may update only their own permitted draft-answer data. They must not directly insert attempts, delete attempts, change `school_id`, `quiz_id`, `student_id`, attempt numbering, score/breakdown, timestamps, deadlines, or lifecycle state. The current update trigger omits `expires_at` and `school_id`, and does not cover INSERT or DELETE. Protect those operations through grants/policies/triggers appropriate to the existing API.
- Freeze assessed question content and marks once an attempt exists, including a draft already in progress. Use a new draft/version for changes. Protect both direct writes and shared-question references. Keep historical items and attempts auditable; reconcile the remaining raw item DELETE with the archive rule rather than merely ignoring its warning.
- Enforce delayed release in PostgreSQL for all learner and parent read paths. Current masking is in JavaScript; raw attempt reads still return scores/breakdown, and family `learning_results` reads remain unrestricted by release time. A pending pupil must still be able to read safe attempt metadata and resume/review the submitted state without receiving protected grades. Preserve staff access. Update the actual service/read contracts accordingly.
- In `submit_learning_quiz_attempt`, authorize the caller **before** returning an idempotent result. The current scored-state return precedes owner/staff authorization. Associate a result with the exact attempt and return that same result on retries, including retrying attempt 1 after attempt 2 exists. Do not query the latest result for the pupil/quiz and do not substitute an attempt UUID for a missing result UUID. Missing expected result data must be an explicit integrity failure.
- Serialize concurrent start/resume and publication/edit operations so repeated requests cannot create duplicate active attempts or change content during a submission. Preserve the original timer when resuming.

Executed database acceptance cases: own authorized save succeeds; wrong-school quiz/question/sequence/activity denied; wrong-class stream denied; unallocated/revoked teacher denied; ineligible/unpublished learner start denied; direct forged attempt insert/deadline edit/delete/reset denied; direct invalid publish and assessed question/item edits denied; parent/student raw score reads hidden before release while staff reads work; authorized retry returns the original per-attempt result ID, unauthorized retry denied, and result counts stay correct.

These are role tests. Using a service-role client to read everything does not prove learner/teacher boundaries. Use authenticated actors or properly configured transaction-local PostgreSQL roles/claims. Keep expected denials separate from clean positive workflow tests.

## 2. Make draft/save/publish one consistent state contract

Current inconsistencies are concrete:

- `validateQuizDraft(..., 'draft')` accepts a title-only draft with no context, but the database parent CHECK still requires class/sequence/offering. The UI therefore promises a save which PostgreSQL rejects.
- `save_learning_quiz_draft` accepts `is_published:true`, bypassing `publish_learning_quiz`.
- The publisher checks counts and non-null keys, not usable values. A saved draft with a prompt, two blank MCQ choices and the default correct-option ID can be published from the list. Blank matching pairs and an accepted short answer of `''` also satisfy the current count checks.
- Editor Publish first commits a draft save, then separately invokes publication. Editing a live quiz can silently unpublish it, and a failed publication leaves it unpublished.

Required outcomes:

- Define and enforce draft versus published constraints consistently in domain code and PostgreSQL. A teacher can save incomplete question content. If context is optional for drafts, reflect that safely in the schema; if context must be selected first, state it clearly and require it in the draft UI/domain. Do not accept a payload locally that is known to violate the database contract.
- Publication uses one server-enforced transition on every path. Validate trimmed prompts, positive finite marks, nonempty unique options/IDs, a correct option that actually exists, a boolean true/false key, usable and unambiguous matching items, nonblank accepted short answers, compatible academic context and a passing threshold within total marks.
- Saving/publishing an update must not expose partial state or withdraw the previously live version on failure. Use an atomic transaction for the operation or a separate draft version whose failed publication leaves the live version intact. Do not rely on two independently committed client requests.
- Make Save Draft truthful for already published/attempted quizzes. Clearly expose the supported “new version” or read-only state; do not silently unpublish an assessment that pupils are using.
- Preserve existing context links and settings unless the user explicitly changes them. Distinguish omitted release time from explicit clearing; current `COALESCE` prevents clearing it. Convert release timestamps correctly between the stored UTC instant and local `datetime-local` input. Current `.slice(0,16)` followed by `new Date(localValue)` moves a saved UTC time by the local offset.

Acceptance: incomplete draft saves/reloads; title-only/context behaviour matches the stated contract; list Publish rejects blank choices/invalid keys; crafted `is_published:true` cannot bypass validation; failed live update leaves the prior published content/status unchanged; an in-progress pupil sees stable content; a Kampala release time round-trips to the same UTC instant, and clearing it behaves as requested.

## 3. Finish the existing everyday teacher/pupil journey

Keep this small. No dashboard redesign or extra assessment features.

- Remove the editor's employee/allocation-error fallback to all school classes/subjects. It currently catches scope errors and widens access. Show a friendly setup/read error and retry instead. Handle errors from offerings, leadership references, streams and assessed-attempt counts rather than assuming empty lists or zero attempts. A stale stream request must not replace options for the newly selected class.
- Make the teacher quiz list follow the agreed allocation scope; `listTeacherQuizzes` is currently school-only. Remove or replace its preview action that still navigates a teacher to `/student/quiz/:id`. Open the working teacher practice experience instead, with no real pupil writes.
- Keep completed review separate from starting a retake. The home currently labels any scored quiz with `allowRetakes` as Retake even when attempts are exhausted. Prefer a consistent “View result” link, with explicit eligible retake and remaining-attempt information inside the view. A failed retake must preserve the previous result instead of clearing it before the request succeeds.
- Before release, show “Submitted — results available [time]”, not `Completed: 0/total`. Current service masking sets score to null and the home converts it to zero. After database-safe masking, make pending-release review work even when the returned score is null; the current panel creates a result state only when `existing.score != null`.
- Do not tell a pupil “Your answers are saved” on a failed submit unless the draft save was confirmed. Keep the current answers visible and state whether they remain only on this device. Confirm successful save/readback, detect zero affected rows, and expose a useful saved state. Protect unsaved progress on navigation using the app's existing pattern.
- Apply editor dirty tracking to title and instructions too; those inputs currently do not mark the form dirty. `beforeunload` alone does not protect the SPA's Back/Cancel links. Use the existing router/navigation pattern to prevent silently losing edits.
- Ensure there is a normal, authorized teacher path to see pupil names, quiz title/subject and exact recorded scores. Reuse existing report/gradebook screens where sufficient and link them from this workflow; a submission count alone is not the promised result-review journey. Preserve existing report issuance and snapshot behaviour.

Acceptance: signed-in teacher with an allocation sees valid context pairs and can practise; scope/reference failures remain visible; teacher can find real pupil results; pupil can save/reload, submit/review, see exhausted-retake state, recover a failed retake, and see a pending result without a fake zero. No stale selection data or lost answers. Use plain school language.

## 4. Deploy safely and supply one real closure packet

After packages 1–3 pass locally, verify the exact linked target is `vhivioulpbdyaynkqpja` before applying migrations. If `20261001000001` has never been applied, finish that pending migration. If any version was already applied, leave its history immutable and use a forward migration. Do not infer live state from filenames or counts.

Use an authorized working database connection or Dashboard SQL Editor. Read credentials through environment/secure tooling; never guess a password or put it in a command/report. If CLI privileges are unavailable, that is not a feature test. If deployment is blocked by missing access, finish local work and provide the exact missing access/manual step with status **LOCAL_VERIFIED / DEPLOYMENT_BLOCKED**, not “complete”. Do not run unrelated exam or messaging mutation scripts as proof of quizzes.

Verification packet must include:

1. Real component/service regression tests for these behaviours and executed SQL role/contract tests. Migration substring assertions are supplemental only. Two files named in the latest report, `learning-quiz-ui.test.tsx` and `learning-quiz-contracts.test.ts`, are not present in this worktree. Create meaningful tests where needed and cite only files/commands that actually exist. `learning-report-card.test.ts` currently tests the domain, not the changed report service join.
2. One final `npm run verify:all`, production build and `git diff --check` after the last change, with exact counts and warnings. The independent latest count is 121 passed test files plus 5 skipped, not 126 passed files.
3. Live catalog proof for deployed functions/signatures, removal of the legacy overload, effective policies/grants and lifecycle triggers. Prove actual execution, not just successful SQL creation.
4. Focused signed-in evidence for teacher draft/reload/practice/publish; an eligible physical pupil and an eligible online pupil; all four question types with exact expected scores; confirmed save/reload; submit-response-loss retry; completed review; permitted and exhausted retakes; pending/released score reads; teacher result view and report subject/title. Do not repeat the old whole-app UI walkthrough.
5. Test the actual application path. Positive runs fail on unexpected application API 4xx/5xx, page errors, incorrect scores, missing IDs or missing persisted rows. Deliberate negative authorization cases assert denials explicitly. Use isolated QA records; preserve operational history and avoid polluting unrelated live records.
6. Save evidence under `docs/verification/preview-workflows/phase-a/`: executed SQL/runner, command logs, JSON results with actor/context and quiz/attempt/result IDs, focused screenshots, migration/catalog output and a concise closure table. Redact secrets.
7. Update the implementation ledger and STATUS from actual evidence. Mark each original finding **CLOSED**, **OPEN**, or **BLOCKED**, with source/test/evidence links. Keep browser, local automated and live SQL evidence distinct. Do not write “all fixed” while a required part is still client-only or undeployed.

### Completion rule

Work through all four packages without asking Jeff to approve each routine fix. Before returning, re-audit the entire existing A-R1–A-R12 list and the packages above against the final code and catalog. Return one packet showing what passed and any exact remaining blocker. No new unrelated scope, no unrequested commit/push, and no Phase B until Phase A meets this closure contract.

Once these requirements pass, the checkpoint can close for the scoped quiz workflow. Optional design polish and unrelated product gaps do not block it. If a genuinely new issue appears, classify whether it violates this existing contract or belongs in the later backlog; do not expand this phase casually.
