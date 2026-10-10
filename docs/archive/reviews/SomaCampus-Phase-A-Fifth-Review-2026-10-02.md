# SomaCampus Phase A — fifth review, 2 October 2026

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

**Verdict: changes required. Phase A is not fully closed.** These findings concern the existing quiz acceptance contract; they do not add another product phase. Preserve the accepted fixes and correct the regressions together before starting worksheets.

Reviewed worktree: `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`
Branch: `feat/digital-learning-spine-p0`
Live target: `vhivioulpbdyaynkqpja`.

I reviewed the supplied transcript, current implementation, closure documents, live function definitions, grants, constraints and triggers. I independently ran `verify:all`, build and diff check. All database queries used read-only transactions. I did not deploy migrations, change application code or database records, or rerun the mutating live acceptance runner. Component consequences below are identified from source and, where indicated, execution of actual service exports with an isolated fake transport; they are not presented as newly executed signed-in browser tests.

## F1 — P1: correct true/false and short answers receive zero marks

The editor, domain validator and preview scorer use `answer_key.correct` for true/false and `answer_key.accepted` plus `case_sensitive` for short answers. The latest deployed scorer instead reads `correct_value`, `expected_text` and `acceptable_variants`. The service persists the editor's keys unchanged.

References: [SQL scorer](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000007_score_quiz_answers_numeric_marks.sql:58), [actual preview scorer](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:76), [published-save validator](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000006_fix_quiz_item_column.sql:160).

**Independent reproduction:** the same four-type fixture, with every answer correct, scores **5/5** through the actual TypeScript domain export but **3/5** through the live PostgreSQL scorer. MCQ earns 1, matching earns 2, true/false and short answer both earn 0. This directly disproves the reported scoring parity. The SQL implementation also discards the editor's short-answer case-sensitivity contract.

The new published-save validator additionally requires `correct_value`, so an ordinary published true/false quiz with the canonical `correct` key cannot be saved unchanged through Save & Update. Initial publication still uses the canonical key.

The same save rewrite also casts item marks to `INT` at line 265, replacing the earlier numeric save. Fractional marks accepted by the domain cannot pass that text-to-integer cast, despite the closure packet's explicit numeric-marks claim. Preserve numeric marks through persistence as well as scoring.

**Close:** use one canonical answer-key contract across editor, validation, save, publisher and both scorers. Preserve the existing schema or implement deliberate compatible conversion. Cover all four types using editor-produced payloads, correct and incorrect answers, short-answer case sensitivity, fractional-mark persistence, and editing a published true/false quiz. Exercise authoritative submission, not only an independently constructed scorer fixture.

## F2 — P1: opening a completed quiz can start another attempt

[StudentQuizPanel](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:89) still calls `getLearnerQuizAttempt(quizId, studentId)`, but [the service](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizService.ts:671) now interprets the second parameter as **attempt ID**. The [live RPC](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000005_phase_a_closure_hardening.sql:625) looks up that UUID in the attempts table and returns null when it is not an attempt owned by the learner. The panel then calls `startOrResumeAttempt`.

Executing the actual service export with an isolated fake transport confirms that the pupil UUID is sent as `p_attempt_id`. The loading branch is visible in the actual component. For a pupil with a scored attempt and no draft, opening their quiz can therefore start a new retake. If retakes are disabled or exhausted, opening the result instead produces a start-attempt error. Neither behaviour is acceptable for a pupil clicking View result.

The exact-attempt readback in `submitAttempt` is improved; keep it. The application caller was not migrated with the service signature.

**Close:** update every caller; distinguish latest lookup, explicit historical review and an explicit retake action. Opening a completed result must not create an attempt or spend an attempt allowance. Add a component/service integration test covering completed review, exhausted/disabled retakes and an intentional permitted retake.

## F3 — P1: the save rewrite removed school ownership protection

The earlier save implementation separately validated the school of class, subject and online offering, and rejected foreign-school question IDs. The deployed replacement omits those checks.

[Leadership bypass](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000006_fix_quiz_item_column.sql:94) skips context authorization entirely for school leadership; its remaining independent checks cover stream, sequence and activity, but not class, subject or offering. The [leadership helper branch](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000005_phase_a_closure_hardening.sql:49) also returns true without checking those references.

**Read-only live check:** with the existing school admin identity, the helper returns true for both an invented/nonexistent class+subject context and an invented/nonexistent online offering. Ordinary foreign keys would reject nonexistent IDs, but valid IDs from another school satisfy those single-ID foreign keys. The live constraints have no composite school-ownership protection to replace the removed checks.

For questions, [the supplied-ID upsert](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000006_fix_quiz_item_column.sql:217) checks shared quiz references but never checks the question's school. A foreign-school bank question that is not attached to a quiz reaches `ON CONFLICT DO UPDATE` under SECURITY DEFINER and can have its prompt/options/key overwritten. The live question trigger only protects questions associated with attempts; it does not protect this case. This is a catalog-confirmed authorization path, not a live destructive exploit performed during review.

**Close:** restore school ownership checks for every supplied academic reference and question ID, independently of role authorization. Leadership's rights stop at its school. Reject foreign questions before copying or updating them. Keep the new existing-context authorization and copy-on-write behaviour. Test leadership and allocated-teacher paths, including a foreign unattached bank question; assert that denied requests leave it unchanged.

## F4 — P1: published content still bypasses complete validation

[The published-save validator](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261001000006_fix_quiz_item_column.sql:137) checks prompt, positive marks, MCQ option count and a nonempty correct-option ID. It does not ensure option text is usable, option IDs are unique or the selected correct ID exists among the choices. It has no short-answer validation branch. Matching accepts one pair and does not reject blank or ambiguous terms, whereas the domain requires at least two usable pairs with distinct left terms.

A direct authenticated save on a published, unattempted quiz can therefore preserve published status while storing an MCQ with two blank choices or an answer key naming a nonexistent choice. A short-answer item can be stored without an accepted answer. The subsequent full publisher is not invoked on this save path. The improved ordinary editor validation does not close a callable server path. Live constraints do not validate these JSON contents.

**Close:** share a complete server publication validator between initial publication and every mutation of published content. Test crafted published-save payloads for each supported question type and assert unchanged live contents/status after rejection. Keep the UI's honest Save & Update wording.

## F5 — P2: interrupted-work and draft-context usability remain incomplete

The fourth review's original C6 included navigation loss and draft-contract disagreement, as well as column permissions. The new report relabels C6 as only the permissions finding, leaving the other two requirements unaccounted for.

[Editor protection](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:119) covers browser unload and explicit Back/Cancel, not the app's sidebar navigation or browser history within the SPA. A teacher can still lose edits through those exits. [Pupil Back guard](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPage.tsx:30) covers one link only. Pupil sessionStorage recovery is a useful improvement, but [restoration](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:103) does not restore dirty state; recovered answers that have never reached the server are treated as clean.

[Domain draft validation](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:248) still accepts a title-only teacher draft. The live context helper rejects a teacher without a class or offering context, so Save Draft can pass local validation and then misleadingly report an allocation error. This is the same named contract issue from the prior review.

**Close:** protect actual in-app/history navigation using the app's navigation mechanism, or reliably persist and restore editor work with accurate saved/unsaved status. Keep recovered pupil answers dirty until a confirmed server save. Align teacher draft context requirements in UI/domain/database and show a plain instruction to select class/subject if they are required. Demonstrate failure recovery without claiming server persistence on failed saves.

## Fixes to preserve

- Duplicate-left matching is rejected in the current TypeScript and SQL implementations; reordered valid matching succeeds.
- Submission readback now requests the submitted attempt explicitly.
- Questions already shared with other quizzes fork; assessed-quiz freeze and common quiz locking remain.
- Live grants confirm no whole-table attempt UPDATE, answers UPDATE allowed, ID UPDATE denied, raw score SELECT denied.
- The runner now captures failures before cleanup and checks cleanup errors and baseline assertions.
- The current live baseline remains published with exactly four active items, and only that quiz remains in the current catalog query.

These are meaningful improvements. They do not establish the stronger complete-closure claim.

## Verification and evidence limits

| Independently checked | Result |
|---|---|
| `npm run verify:all` | Exit 0; **985 passed, 26 skipped**; 121 passed files, 5 skipped |
| `npm run build` | Exit 0; existing large-bundle warning |
| `git diff --check` | Exit 0 |
| Live migration catalog | Versions 20261001000001 through 20261001000007 present |
| Four-type scoring parity | **FAIL: TypeScript 5/5, PostgreSQL 3/5** |
| Attempt lookup caller | **FAIL: pupil ID forwarded as attempt ID** |
| Leadership context ownership helper | **FAIL: returns true for invented references** |
| Attempt field grants / baseline quiz | Confirmed as described above |

The ten-probe runner exercises MCQ and matching scoring, but not the editor-produced true/false and short-answer keys. Its direct exact-attempt RPC probe does not execute the pupil component's incorrect caller. The new closure packet therefore gives green results for a narrower set than the agreed acceptance contract.

The Markdown report includes purported execution text and some fixture IDs. The JSON packet is a manually assembled summary rather than the runner's emitted structured trace; it lacks corresponding execution IDs/results for its PASS statements. Preserve the original A-R1–A-R12 definitions and reconcile each from actual evidence instead of replacing them with different requirements under the same labels.

Classifying the identified September 22 result as synthetic QA is a reasonable disposition for that specific known row. It does not, by itself, prove that the earlier broad cleanup affected no other operational data. State the bounded evidence and any remaining uncertainty; do not reconstruct grades without authoritative source data.

## Single bounded executor handoff

Fix F1–F5 together on the existing branch with forward migrations. Do not replace previously hardened functions with shortened rewrites that discard authorization or canonical schema checks. Preserve the accepted security, matching, copy-on-write, locking and cleanup fixes.

Before reporting closure, verify the final deployed definitions, run the relevant role-denial and four-type submission cases, and execute focused application tests for completed review/retakes, teacher draft context and interrupted work. Keep live probes scoped with checked cleanup. Generate evidence from execution, including exact fixture/attempt/result IDs and expected-versus-actual scores, without credentials. Then run the full gate/build/diff check and update the existing acceptance matrix honestly. No whole-app walkthrough, unrelated HR/fees changes, commit/push or Phase B is requested here.

Supporting independent artifacts:

- [Live definitions, grants and scorer output](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review5-Live-2026-10-02.json)
- [Live constraints and triggers](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review5-Constraints-2026-10-02.json)
- [Actual domain/service export reproductions](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review5-Reproductions-2026-10-02.json)
- [Live context helper check](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review5-Context-2026-10-02.json)
- [Verification log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review5-Verify-2026-10-02.log)
- [Build log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review5-Build-2026-10-02.log)
