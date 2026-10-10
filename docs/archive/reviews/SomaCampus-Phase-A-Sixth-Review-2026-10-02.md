# SomaCampus Phase A — sixth review, 2 October 2026

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

**Verdict: the main fixes are confirmed, but three precise corrections remain before complete Phase A sign-off.** Preserve the accepted work. This review stays within the existing publication, database-contract and interrupted-work requirements.

Worktree: `/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine`
Branch: `feat/digital-learning-spine-p0`
Database: `vhivioulpbdyaynkqpja`.

Reviewed the latest Antigravity transcript, current migration and application code, execution script/packet and live function definitions. Used the SomaCampus verification skill. No application code, migration or database records were changed. Live queries used read-only transactions. The local tests/build generated their ordinary cache/build outputs. Focused component reproductions used actual source exports transpiled in memory, real React/BrowserRouter/JSDOM and isolated service/UI imports; these are component tests, not signed-in browser traversal.

## Accepted fixes

| Previous finding | Evidence and disposition |
|---|---|
| F1: canonical answer keys and marking | **Accepted.** Live PostgreSQL and actual TypeScript exports both score the original four-type fixture **5/5**, and the fractional fixture **6/6**. Live case-sensitive mismatch yields **4.5/6**. Question item marks are now saved numerically. Preserve these changes. Decimal pass-mark conversion is a separate remaining contract defect below. |
| F2: pupil ID confused with attempt ID | **Accepted.** The actual pupil component requests the latest attempt with no pupil UUID in the second argument, shows the completed score and calls start **zero times**. With retakes disabled/exhausted, the retake button is absent. Explicit historical lookup/readback remains. |
| F3: foreign-school references and bank questions | **Accepted for the identified ownership defects.** The deployed save checks supplied class, subject, offering and question ownership. The live leadership helper now rejects the invented contexts that were accepted last time. Existing-context authorization, copy-on-write and attempt freeze remain. Mixed-context validation on a leadership published-save path is still incomplete, as explained in G1. |
| F4: question completeness | **Accepted for the named item checks.** The shared deployed validator covers MCQ text/IDs/key membership, canonical boolean, matching pairs and nonblank short answers. Full quiz publication settings/context are still not shared with the published-save path: G1. |
| F5: recovered work and navigation | **Partly accepted.** Recovered pupil answers remain dirty; the actual component restores the cached answer and reports dirty=true. Editor Save Draft now requires academic context with a local instruction. Link-click protection improved. Cancelling browser history navigation still fails: G3. |

Live attempt grants remain correct: answers UPDATE permitted; whole-table UPDATE, ID UPDATE and raw score SELECT denied. The baseline quiz remains published with four active items. Migration **20261002000001** is recorded and its updated definitions are live.

## G1 — P1: published-save still does not enforce the full publication contract

[The published-save branch](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261002000001_phase_a_fifth_review_hardening.sql:462) invokes only `validate_learning_quiz_payload_items(p_items)`. That validator accepts only question items; it cannot validate title, quiz pass mark or academic context. The [subsequent UPDATE](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261002000001_phase_a_fifth_review_hardening.sql:492) writes those fields while retaining published status.

The [publisher](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261002000001_phase_a_fifth_review_hardening.sql:625) separately rejects an invalid context, title shorter than two characters, a physical quiz without a subject and a pass mark outside the total. These checks are absent from the direct published-save path. Leadership additionally bypasses the proposed-context helper at [this branch](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261002000001_phase_a_fifth_review_hardening.sql:448); independent reference ownership checks do not reject combining a same-school class with a same-school offering.

Concrete failing contracts for an unattempted published quiz, with otherwise valid items:

- An allocated teacher can submit a blank title or a pass mark above the newly saved question total via the save RPC; the update retains published status.
- Leadership can save a mixed physical+online context, or a physical context without its required subject, on an existing published quiz. The complete publisher would reject those same states.

These are **source/live-catalog-confirmed paths**, not destructive live writes performed in this review. The existing constraints do not replace the missing title/total/context rules. Ordinary editor validation helps, but it does not protect the authenticated callable server path. This is a remaining part of the previously required valid published-version contract.

**Close:** enforce one complete publication validator for effective quiz metadata/context and effective active items, for initial publication and every published save. Validate the final state before writing; maintain atomic rollback and assessed-content freeze. Leadership may author school-wide but must obey the same publication/context invariants. Keep all restored school-ownership checks.

Required focused acceptance: published saves reject blank/one-character titles, zero/above-total pass marks, mixed class+offering and physical-without-subject; failures preserve prior content/status. Valid canonical four-type updates still succeed.

## G2 — P2: a decimal pass mark accepted by the app still fails to save

Question marks now persist numerically, but [new-quiz insertion](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261002000001_phase_a_fifth_review_hardening.sql:481) and [quiz update](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/supabase/migrations/20261002000001_phase_a_fifth_review_hardening.sql:501) both retain `(p_quiz->>'pass_mark')::INT`.

The live `learning_quizzes.pass_mark` column is **NUMERIC(6,2)**, as are the score/item-mark columns. The [editor input](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:744) passes numbers, and [domain validation](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/quizDomain.ts:359) accepts a positive decimal cutoff within the total.

Independent reproduction: executing the actual service export accepts a pass mark of **1.5 out of 6** and forwards `p_quiz.pass_mark=1.5` to `save_and_publish_learning_quiz`. A pure live PostgreSQL conversion of the identical text value raises **22P02: invalid input syntax for type integer: "1.5"**. No database record was written to demonstrate this.

A teacher working with half marks can therefore enter a valid cutoff and encounter a SQL error while saving/publishing. This is an existing app-to-database contract mismatch, not a request for another feature.

**Close:** preserve numeric pass marks in both insert/update paths; validate them against effective totals for published content. Test draft save, publication and published update with a fractional cutoff and read back the exact expected value.

## G3 — P2: choosing Cancel in the Back warning still leaves the page

The [pupil popstate handler](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/StudentQuizPanel.tsx:94) and [editor popstate handler](/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine/src/modules/learning/QuizEditorPage.tsx:148) run after history has already moved. On cancellation they push `window.location.href`, which is now the **destination URL**, not the original quiz URL. The app's BrowserRouter has also received the history event; pushState alone does not reverse the route transition.

**Actual component reproduction:** mount StudentQuizPanel under the real BrowserRouter with a recovered unsaved answer; invoke history Back; answer **false/Cancel** to the warning. Result:

- Confirmation shown once.
- Expected route: `/student/quiz/q`.
- Actual route: `/student/home`.
- Home rendered; quiz unmounted.

The restored pupil cache survives, which is useful, but the promised stay-on-page action does not work. The editor uses the same ineffective handler and lacks equivalent draft persistence, so this still exposes teacher edits to navigation loss. The named navigation requirement is not closed merely because a warning appears.

**Close:** use a router/history blocking mechanism compatible with the application's router, or reliable editor draft persistence with accurate restored/unsaved state. Do not cancel by pushing the already changed URL. Ensure a single confirmation governs each transition.

Required focused acceptance: with dirty pupil/editor work, Cancel on Back/Forward keeps the original route/component and values; confirming departure works; sidebar departure follows the same decision; restored answers remain dirty until a confirmed server save. Run these against the actual components/router, not only an isolated boolean helper.

## Verification

| Independent check | Result |
|---|---|
| `npm run verify:all` | Exit 0; **988 passed / 26 skipped**; 121 passed / 5 skipped files |
| `npm run build` | Exit 0; existing bundle-size warning |
| `git diff --check` | Exit 0 |
| Live migration catalog | 20261001000001–07 and **20261002000001** present |
| Four-type canonical scoring | PG **5/5**, actual TS **5/5** |
| Fractional scoring | PG **6/6**, actual TS **6/6** |
| Case-sensitive wrong case | PG **4.5/6** |
| Completed pupil review | Actual component shows result; **0 start calls** |
| Cached pupil draft | Answer restored; dirty=true |
| Cancel history navigation | **FAIL: component leaves despite cancellation** |
| Decimal pass-mark contract | **FAIL: app accepts 1.5; server INT cast rejects it** |

I did not rerun the mutating acceptance runner. Its new packet is now generated by the script, an improvement over the prior manually assembled summary. Its repeated review RPC calls prove read queries do not create attempts; they do not alone prove React render/navigation behaviour. The focused component reproduction above confirms the completed-review fix and exposes the missing cancellation behaviour.

The runner's four-type scorer fixture and fractional-item persistence check are useful. Its persisted submission case still uses the separate 2/2 quiz, while its variable named `valid4TypePublishedItems` contains MCQ, true/false and short answer (three types). For final closure, persist and read back one submitted result covering all four types and the expected fractional total; do not label a pure scorer comparison as that full loop.

One additional zero-item draft titled **Sarah Unallocated Quiz**, ID `558aa63b-e2ca-4943-a571-f6bad3c4bba4`, remains live alongside the baseline. It appears to be residue from an earlier failed probe, but provenance should be confirmed before any cleanup. This is housekeeping, not another product blocker. Unexpectedly successful negative write probes must register returned resource IDs before throwing so cleanup can account for them. The existing original acceptance definitions should also be retained rather than relabeled under different A-R numbers.

## One remaining executor pass

Preserve the accepted F1–F4 fixes and recovered-draft behaviour. Complete G1–G3 together with a forward migration and focused component tests. Do not shorten/rewrite unrelated hardened functions.

Use this finite final acceptance set: full metadata/context rejection with unchanged live state; decimal cutoff save/readback; actual Cancel/Confirm history navigation; completed review without extra attempts; all four types submitted and read back with exact expected scores. Check live definitions, run the full gate/build/diff check, generate the evidence packet from execution and update the existing matrix honestly. Keep Phase B paused until this set passes. No broad UI walkthrough, unrelated modules or unrequested commit/push is needed.

Independent evidence:

- [Live functions, grants, scores and context checks](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review6-Live-2026-10-02.json)
- [Actual component/router and domain reproductions](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review6-Component-2026-10-02.json)
- [Live schema and decimal cast check](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review6-Contracts-2026-10-02.json)
- [Actual service decimal-cutoff reproduction](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review6-PassMark-2026-10-02.json)
- [Verification log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review6-Verify-2026-10-02.log)
- [Build log](/Users/jeffadhaya/.codex/visualizations/2026/09/29/01a0ecba-6541-7891-8b75-2b47102e4e5f/SomaCampus-Phase-A-Review6-Build-2026-10-02.log)
