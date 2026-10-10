# SomaCampus preview workflows — Antigravity continuation prompt

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

**Owner:** Jeff. **Planner and reviewer:** GPT/Codex. **Executor:** Antigravity using Gemini.

**Goal:** Finish the four agreed preview workflows, in this order: teacher quiz authoring, worksheet creation, payment statement imports, and the audit browser. Deliver complete, understandable school journeys while preserving the existing security and integrity work.

**Architecture:** Extend SomaCampus's existing React/TypeScript application and Supabase academic and operational core. Reuse the existing gradebook, resources, payment engine, authentication, and design system. A new page is complete only when its authorised user can perform the task, persist the result, reload it, and see the intended downstream outcome.

**Execution method:** If available, use the repository's executing-plans and verification skills. This handoff is a continuation of your existing SomaCampus work. You already know the project; reconcile the latest worktree before editing. Do not recreate previously completed phases.

---

## 1. The owner's instruction

I own this product. UI and end-user usability are central to its value. A teacher, headteacher, parent, or bursar who is not technically confident must be able to complete an ordinary task without knowing database IDs, route parameters, internal entity names, or which table a feature uses.

Support physical school learning, online learning, and hybrid learners through the existing academic core. Respect actual school responsibilities and existing role restrictions. Make common actions obvious, preserve work when errors occur, and make success messages describe what actually persisted.

Work on the four preview workflows first. P4 digital examination infrastructure remains customer-funded and outside this instruction. AI HR/comms polish, SchoolPay integration, provider webhooks, and a broad visual redesign are separate work. Do not expand this assignment into those projects.

Use the established design system and branding. Consistency and understandable behaviour matter more than adding dashboards or decorative panels.

## 2. Correct checkout and current state

Execute in:

```text
/Users/jeffadhaya/.config/superpowers/worktrees/somacampus/digital-learning-spine
```

Expected branch:

```text
feat/digital-learning-spine-p0
```

Base repository, for reference:

```text
/Users/jeffadhaya/Documents/Anti gravity Projects/School Management/SomaCampus
```

The active worktree contains substantial uncommitted implementation, migrations, tests, and verification artifacts. HEAD was `fc8b512` when this prompt was prepared. Discover the current HEAD and working state rather than assuming that everything after HEAD is your new work.

Preserve existing changes. Do not reset, clean, restore files wholesale, regenerate the project, overwrite a directory from the base checkout, or remove tests and evidence to make the tree look tidy. Do not stage, commit, push, or open a PR until Jeff explicitly requests that release action. Keep a baseline file inventory so your review packet distinguishes inherited changes from your new changes.

The latest known suite is 962 passed / 26 skipped. Re-run the baseline rather than copying those figures into a new completion report. Skipped tests are not passing tests.

At preparation, there were 127 local SQL migration files. The attached Antigravity audit's statement that all 112 migrations are live-verified is not a current authoritative count. The local migration scanner is not a live PostgreSQL catalog check. Do not repeat that claim without fresh evidence.

P0–P3 academic infrastructure and much pilot polish already exist. The four routes below are still explicitly labelled preview. This assignment finishes those staff journeys; it does not restart P0–P3.

### Read these files before editing

All following paths are relative to the active worktree:

1. `AGENTS.md`
2. `.agents/rules/production-trust-gate.md`
3. `.agents/skills/somacampus-verify/SKILL.md`
4. `docs/plans/2026-09-22-digital-learning-spine.md`
5. `docs/plans/2026-09-22-digital-learning-spine-STATUS.md`
6. `docs/plans/2026-09-22-digital-learning-spine-P2.md`
7. `docs/plans/2026-09-22-digital-learning-spine-P3.md`
8. `docs/plans/2026-09-22-p3-hardening-checklist.md`
9. `docs/plans/2026-09-23-cross-audit-p0-p1-fixes.md`
10. `docs/plans/2026-09-23-p2-pilot-polish.md`
11. `docs/verification/qa-e2e/GPT6-SECURITY-REMEDIATION.md`
12. `docs/plans/2026-09-22-ai-gateway-plan.md`, if you touch an existing AI path.
13. `docs/plans/2026-10-schoolpay-integration-roadmap.md`, for boundaries only; statement import does not authorise activating SchoolPay.
14. The actual latest migrations, including `20260923000005`–`08`, `20260929000001`–`06`, and `20260930000001`–`03`.

STATUS contains duplicated and contradictory AI tracker sections and old dates. Compare docs against actual code, latest migrations, and evidence. Reconcile the current status without erasing historical evidence. If a statement says both done and not started, record the actual supported state; do not choose whichever is convenient.

## 3. Existing contracts that must remain intact

- One academic core, one gradebook: authoritative results belong in `learning_results`.
- AI never authors grades or marks. Deterministic answer keys and school formulas compute results; humans approve consequential decisions.
- Existing academic origin rules distinguish physical classes, online offerings, and optional session provenance. Never invent a physical class for an online-only learner.
- Preserve protected answer keys, family/self data access, school tenancy, and staff-only result writes.
- Database errors must surface honestly. No live fixture records, fake successful attendance, swallowed errors followed by a valid-looking total, or fabricated receipt/reference values.
- No hard deletion of operational history. Use archive states, validity intervals, supersession, or immutable new versions as appropriate.
- Issued reports remain immutable. An edit to the live gradebook never alters an issued report.
- Superseded allocation projections cannot grant current access. Reapproval must remain idempotent; interval replacement must remain valid.
- Development personas remain DEV-only, least-privilege by default, and cleared on sign-out.
- Secret keys and service-role credentials stay server-side. Never print credentials or copy real personal data into evidence.

### Parent messaging is an agreed product decision

Keep the implemented two-door model:

1. Parent selects their child when necessary.
2. **Class Teacher** handles everyday learning, attendance, and wellbeing.
3. **School Office** handles fees, documents, and administration.
4. Admin/principal oversight covers the appropriate school conversations.
5. Missing class-teacher responsibility falls back to the office with clear wording.
6. Reassignment changes current access/participants while retaining message history.

Do not reintroduce a school-wide teacher directory, fan messages out to every subject teacher, or replace the model with a ticketing system. The recent two-door code and migrations are inherited work to preserve and verify if touched. A report calling that code complete is not a substitute for testing any changed boundary.

## 4. Operating discipline for Gemini

Maintain a small task ledger with: ID, requirement, files, acceptance test, current evidence, and unresolved issue. Keep it in `docs/plans/2026-10-01-preview-workflows-implementation.md` in the active worktree. Update it as you finish tasks so a context reset can resume accurately.

For each task:

1. Read the full relevant function, schema, constraints, RLS, grants, and callers.
2. State the intended behaviour and the minimum change needed.
3. Add a regression test for a real behavioural or security risk where appropriate; confirm it catches the previous failure before implementing.
4. Implement the full connected slice.
5. Run focused checks, then the required phase gate.
6. Inspect your own diff for regressions and accidental changes.
7. Update the task ledger and evidence.

Do not use copied local conditions as tests of production behaviour. A test that defines its own `canIssue` or validation function proves that local expression, not the component or RPC. Exercise the actual exported domain function, rendered component, service payload, or database function.

Do not change requirements or expected values merely to make a test pass. Do not add ignored `error` fields to Supabase responses. Check read errors, write errors, missing rows, and zero rows affected wherever success depends on persistence.

If a patch reports `String to replace not found`, the edit failed. Re-read the current file, apply a bounded patch to the actual code, and inspect the result. Never report the attempted edit as delivered.

When replacing a SQL function, preserve all unrelated protections and side effects: caller identity, school checks, status transitions, projection synchronization, audit, return shape, and grants. Compare the complete old and new bodies. Previous regressions came from replacing an entire function to add one guard while dropping existing behaviour.

Applied migrations are immutable history. Add a forward migration with an unused timestamp greater than the current latest migration. Never edit, rename, or replace an already-applied migration to change live behaviour.

A live migration needs catalog evidence for the changed columns/functions/policies/grants and appropriate actor probes. Migration history alone is insufficient. CLI access previously returned 403; an authorised direct psql connection was used later. Use the available authorised connection without exposing secrets. If access is blocked, finish independent local work and label the live part BLOCKED with the actual error. Do not claim live completion or weaken access controls to work around it.

Do not execute old seed/security/smoke scripts blindly: inspect them for writes and cleanup first. Use isolated test data and transactions rolled back for SQL probes where practical. For persistent browser evidence, use an explicitly identified test learner/school and preserve operational audit history.

## 5. Phase 0 — baseline and scope reconciliation

Run from the active worktree:

```bash
git branch --show-current
git status --short
git log -n 5 --oneline
git diff --stat
npm run verify:all
```

Record the baseline without claiming that uncommitted files were created by this phase. Determine which new files are inherited and which current routes are placeholders.

Create the task ledger and a compact capability map for each of the four workflows: existing tables/RPCs, service methods, routes, permissions, working UI, missing UI, and verification evidence. Read only the dependencies relevant to these slices; do not redo the previous whole-repository audit.

Preserve these route/role boundaries unless Jeff expressly changes them:

| Workflow | Existing staff route | Roles shown in current route policy |
|---|---|---|
| Quiz authoring | `/teaching/quizzes` | teacher, admin, principal |
| Worksheets | `/teaching/worksheets` | teacher, admin, principal |
| Payment imports | `/fees/import` | bursar, admin |
| Audit browser | `/administration/audit` | admin |

Check server permissions as well as navigation. Do not silently widen principal access to payment imports or the audit route. An ordinary teacher should receive their allocated academic contexts, with explicitly labelled leadership choices where supported.

After baseline, proceed with Phase A. If the baseline fails, identify whether the failure is inherited or introduced, resolve blockers relevant to the current slice, and report unrelated failures accurately.

## 6. Phase A — complete teacher quiz authoring

### Existing code to inspect and reuse

- `src/modules/learning/quizService.ts`
- `src/modules/learning/quizDomain.ts`
- `src/modules/learning/StudentQuizPanel.tsx`
- `src/modules/learning/StudentQuizPage.tsx`
- `src/modules/learning/learningActivityService.ts`
- `src/modules/learning/learningCockpitService.ts`
- `src/modules/learning/StudentLearningCockpit.tsx`
- `src/modules/teaching/AssignmentCreatePage.tsx`, for allocation selection patterns.
- `src/modules/learning/gradebookService.ts`
- `supabase/migrations/20260922000031_learning_quizzes.sql` through the quiz behaviour migrations and later security replacements.
- `src/test/learning-quiz.test.ts`
- `src/App.tsx`, `src/config/navigation.ts`, `src/lib/teacherPrivacy.ts`, `src/config/permissions.ts`.

Suggested new files, after checking for existing equivalents: `src/modules/learning/TeacherQuizzesPage.tsx`, `QuizEditorPage.tsx`, and focused component/service/SQL tests. Use existing UI components.

### Required journey

Teacher opens Quizzes from normal navigation → sees their quiz list → creates a draft → selects a valid physical academic context or online offering → adds questions → saves → reloads → previews → publishes → eligible learner finds the quiz from normal learning navigation → completes it → teacher sees its result in the existing gradebook.

Do not require a teacher to supply a quiz UUID, `learningActivityId`, or manually constructed deep link. Resolve and validate context server-side. A published quiz that only works through a developer's seeded URL is not complete.

### Tasks

**A1. List and context selection.** Show title, context, draft/published/archived state, question count, total marks, and useful actions. Distinguish loading, genuine empty, and failed load. Filter teacher context by employee identity and current allocations, retaining class/subject pairs and stream where necessary. Support online-only context without creating fake class rows.

**A2. Draft editor.** Implement the four existing question types: multiple choice, true/false, matching, and short answer with accepted keys. Use understandable inputs; no JSON editor. Support question order, marks, removal from an unpublished draft, instructions, and existing optional behaviour settings. Avoid a giant configuration screen: expose common settings first. Validate empty prompts, missing correct options, invalid matching pairs, empty answer lists, invalid marks, attempts, timers, and pass thresholds using the actual SQL/domain contract. Show units clearly, especially whether a pass threshold is marks or percent.

**A3. Reliable persistence and safe keys.** Reuse and repair existing services where needed. Current `quizService` includes `select('*')` paths, while migration 032 restricts client selection of `answer_key` and provides a staff RPC. Do not weaken column grants. Provide staff-authorised reads/writes through the proper server contract, including unpublished question-bank editing where the existing per-quiz RPC is insufficient. Learner/parent responses must contain no keys. Draft quiz + item persistence must not leave a partially published or unusable quiz; use an atomic RPC or an equivalent safe persisted draft/publish transaction.

**A4. Review and publish.** Start as a draft. The existing service's default publication behaviour must not publish work before the teacher reviews it. Server-side publication checks the complete quiz, question tenancy, context, authorised audience, and marks. Editing a question after scored attempts must not retroactively alter historical results; use versions/immutable content or block consequential edits with a clear new-version action. Archive with history retained.

**A5. Learner delivery and result integrity.** Wire published quizzes into the actual learner entry point. Verify the existing physical-class and online-offering read/attempt policies support the chosen audience; do not assume that an online-only policy automatically covers a physical class. Keep answer saving/resume honest under interruption. A failed save does not justify saying answers were saved. Prevent duplicate submission/results on retry, enforce timer/retake rules on the server, and enforce delayed release through the data response rather than JSX alone. Deterministic scoring stays in the existing result pipeline. Teacher test-preview must not create a real pupil grade.

### Acceptance evidence

1. A signed-in teacher creates, saves, reloads, and publishes without seed-only navigation or UUID inputs.
2. An eligible physical learner and an eligible online learner can discover the appropriate quiz through normal navigation. If either needs additional audience wiring, finish it before declaring that mode supported.
3. Known answers for all four supported types produce the expected server score and a traceable `learning_results` row.
4. Invalid keys/marks and cross-school items are rejected server-side.
5. Learner and parent direct API attempts cannot read keys, edit questions, publish quizzes, or write another learner's results.
6. A failed multi-part create/publish does not produce a visible partial quiz.
7. Refresh/resume retains acknowledged answers; repeated submit does not duplicate results; unreleased results remain unavailable to the learner.
8. Teacher settings and published content survive reload. Historical attempts retain their original interpretation after later editing/archiving.

Remove the Quizzes preview label only when the scoped journey passes. Do not advertise unsupported question types.

## 7. Phase B — complete worksheet creation and use

### Existing code to inspect and reuse

- `src/modules/teaching/resourceLibraryService.ts`
- `src/modules/teaching/academicResources.ts`
- Existing resource library UI, assignment creation/review, submission UI, curriculum selectors.
- `src/modules/learning/ExamPaperBuilderPage.tsx` and document components, for proven edit/print patterns.
- `src/lib/aiGateway.ts` and the existing AI function only if optional assistance is added.
- Existing `school_resources` migrations, constraints, ownership and storage policies.
- `src/test/resource-library-tenant.test.tsx`.

Suggested new files after checking existing equivalents: `src/modules/teaching/WorksheetsPage.tsx`, `WorksheetEditorPage.tsx`, `WorksheetDocument.tsx`, and focused tests.

### Required journey

Teacher opens Worksheets → selects class/subject or online context and curriculum objective → reuses a relevant existing resource or creates a worksheet manually → edits → saves a draft → reloads → approves/publishes under their permitted workflow → prints a pupil copy or attaches it to an assignment/resource → pupil accesses only the intended content → pupil work goes through the existing submission and human-marking path when required.

### Tasks

**B1. Reuse before creating.** Search the existing resource library by curriculum context; provide a clear Create worksheet action when needed. `school_resources` already supports type `worksheet`; do not create a competing resource catalogue.

**B2. Manual creation first.** Allow title, instructions, organised questions/tasks, answer space, and curriculum context. No mandatory AI call. Editing and saving must preserve complete content, not only preview text. Inspect the existing mapper: content/file fields in a create payload do not guarantee that the read model returns them for editing.

**B3. Approval and history.** Save drafts distinctly from approved materials; verify current defaults do not automatically certify a new resource. Preserve published versions used by existing assignments. Revision must not silently replace a worksheet already sent to pupils. Keep source authorship and school context correct.

**B4. Practical printed output.** Produce readable A4 print/PDF output through the established document workflow: school name, worksheet title, pupil name/class spaces where useful, instructions, appropriate spacing, page breaks, and no app controls. Provide an accessible text-based pupil version. If a staff answer guide exists, keep it out of pupil printouts, learner payloads and accessible pupil content; protect it server-side, including storage.

**B5. Attach and use.** Reuse existing resource/assignment links rather than introducing a new authoritative grading table or an unsupported core activity type. Support physical printing and online access. Check access to draft resources and private files using actual learner/parent actors. Optional AI drafting uses the one gateway and produces an editable draft; failure leaves manual creation available.

### Acceptance evidence

1. A teacher completes the whole manual journey without AI configuration.
2. Save → refresh → reopen returns the full content and correct context.
3. A pupil printout renders correctly, with no clipped questions, hidden answers, or app navigation.
4. A learner can access an assigned published version through normal navigation; unauthorised users cannot access drafts or staff answers.
5. Physical and online uses share the existing resource/submission core.
6. A network failure preserves unsaved input and never produces a false Saved/Published message.
7. Revision/archiving preserves materials already referenced by a completed assignment.

Do not remove the Worksheets preview label for an editor that cannot persist, reload, print, and deliver its resource.

## 8. Phase C — payment statement import and reconciliation

### Existing code to inspect and reuse

- `src/modules/fees/FeesPage.tsx`, fee account and statement UI.
- `src/modules/finance/financeService.ts`, especially its live `record_fee_payment` RPC path.
- `supabase/migrations/20260922000003_record_fee_payment_no_delete.sql` and every later relevant payment contract.
- `src/lib/financialAudit.ts`, while distinguishing best-effort client logs from transactional server audit.
- `src/test/fee-payment-rpc.test.ts`, `finance-allocation.test.ts`, `finance-failure-modes.test.ts`.
- SchoolPay roadmap for compatibility boundaries only.

Suggested new files after checking for equivalents: `src/modules/finance/paymentImportDomain.ts`, `paymentImportService.ts`, `src/modules/fees/PaymentImportPage.tsx`, plus forward migrations and tests as required.

### Required journey

Bursar/admin uploads a supported statement → chooses sheet/column mapping when necessary → reviews transaction rows, totals and pupil matches → resolves or excludes exceptions → confirms explicitly selected valid rows → receives persisted per-row outcomes and receipts → can refresh/resume/re-upload without duplicate collection → pupil account and audit reflect the payment accurately.

### Tasks

**C1. Real file intake.** Support CSV and ordinary XLSX statements in separate small tasks. Use a maintained parser and read its official documentation before adding a dependency. Validate file type, size, sheet/header shape, dates, money, currency and references. Handle quoted CSV fields, commas in amounts, blank rows, Excel date representations and leading zeroes in pupil identifiers. Do not execute macros, evaluate spreadsheet formulas, or guess ambiguous dates. Show the chosen date format and require correction where ambiguous. CSV-only completion must be explicitly labelled CSV-only until XLSX is delivered.

**C2. Durable preview without ledger writes.** Parse and persist an import batch/staging state with original filename, source identity, row number, raw values, normalised values, operator and school. Preview/matching must not create payments. Detect debit/refund/reversal rows and unsupported currencies; do not post them as ordinary receipts. Provide clear Ready, Needs review, Duplicate, Excluded, Recorded, and Failed row states with precise explanations.

**C3. Reliable pupil matching.** Prefer exact, school-scoped admission/payment identifiers. Never auto-post based on fuzzy names, a similar admission number, row position, or first pupil. Preserve identifiers as strings. Unmatched/ambiguous rows need deliberate selection from permitted school pupils or exclusion with a reason. Cross-school matching must be impossible on the server.

**C4. Review and confirmation.** Show source transaction date, actual provider/slip reference, amount, identified pupil, and batch ready/excluded/exception totals before confirmation. Totals must reconcile visibly. Keep provider reference distinct from SomaCampus receipt number. Use decimal-safe accounting calculations and PostgreSQL NUMERIC contracts; no random or synthetic bank/MoMo reference. No silent default date or default pupil.

**C5. Atomic per-transaction posting and idempotency.** Reuse the existing allocation/payment engine inside the server transaction. Do not independently recreate its allocation logic. Add a durable, server-enforced source/idempotency identity and conflict check that survives file renaming, refresh, double click, timeout-after-commit, re-upload, and concurrent users. A browser flag or filename hash alone is insufficient. Reused source identity with conflicting amount/date/pupil is an exception for review, not a second payment or silent overwrite. Check duplicates against previously recorded/manual receipts as appropriate to the real source contract. The transaction must record the payment, allocations, retained credit, import outcome and audit together.

**C6. Honest partial completion and recovery.** Use explicit per-row outcomes if a batch is processed as individual atomic payments. On a partial failure, show exact recorded/failed/unprocessed counts and totals. Resume only unprocessed rows, reconcile ambiguous timeouts against persisted server state, and provide per-row retry. Keep committed receipts immutable and use the existing adjustment/reversal workflow for corrections. Cancelling a staging batch archives its history; it does not delete posted payments.

### Acceptance evidence

1. Both supported file types produce an accurate preview and the documented amount/date/identifier cases work.
2. Preview writes no `fee_payments` or allocations.
3. One confirmed valid row creates exactly one receipt and correct pupil allocation/credit.
4. Duplicate rows in a file, re-upload, renamed files, retry after commit, double click and concurrent submission do not collect twice.
5. An unmatched or cross-school pupil, invalid amount/date/reference, debit/reversal, or unsupported currency does not post.
6. Partial failure and refresh/resume preserve real row outcomes and accurate totals.
7. Bursar/admin access works; unrelated staff, parents and pupils cannot stage, match or post school payments.
8. The pupil statement, school collection totals and server audit agree with posted transactions.

Do not enable SchoolPay, bank credentials, scheduled provider pulls, or external financial integrations in this phase. Do not seed or alter real balances merely to demonstrate the import.

## 9. Phase D — usable and honest audit browser

### Existing sources to inspect

- `financial_audit_logs`
- `student_attendance_audit_logs`
- `academic_assessment_audit_logs`
- `intervention_audit_logs`
- `ai_gateway_audit`
- Existing revision/history on learning results, reports, allocations and messages.
- `src/lib/financialAudit.ts` and server audit writes/triggers.
- `src/App.tsx`, route policy and navigation.

Suggested new files after checking for equivalents: `src/modules/admin/AuditLogPage.tsx`, an audit read service/domain module, and focused RLS/component/service tests.

### Required journey

An authorised admin opens Audit Log → filters by date range, area, action and actor → sees a readable event → opens details → understands who changed what, when, and why → follows a permitted record link where possible → can distinguish missing audit coverage from genuinely no recorded events.

### Tasks

**D1. Inventory actual coverage.** For each source, record available fields, school ownership, actor identity, current writer, append-only protections and read permissions. Some logs have legacy broad reads or missing tenancy fields; some client audit writes are best-effort. Do not describe every school action as audited until the data source proves it. Identify which scoped writes need transactional audit before advertising their history.

**D2. Safe server reads.** Use a school-scoped read model/RPC with per-source permissions and redacted fields. Enforce tenant restrictions at PostgreSQL, including direct requests, source tables and any exposed views. A school picker in React is not sufficient. Do not expose salary details, personal contact data, raw messages, answer keys, secrets, AI prompts or sensitive snapshots through a generic JSON viewer. Preserve the current admin-only route; propose any wider leadership access separately.

**D3. Readable event model.** Reuse existing logs with a normalised read shape such as source, source ID, event time, school, actor, area, action, entity reference and permitted summary/diff. Preserve original event identity; do not backfill fictional history. Human actor should derive from authoritative authentication for new audited writes, not an arbitrary client-supplied person ID. Distinguish automation/system actors explicitly.

**D4. Practical browser.** Include bounded date filters, search over permitted labels, deterministic ordering and pagination. Avoid loading the entire school's history. Use local school date/time presentation, actor display names when safely available, readable actions and precise reason text. Unknown actor is labelled Unknown; do not invent a name. Archived records remain understandable even when a live link is unavailable. No edit/delete action for audit rows.

**D5. Coverage and failure honesty.** State which areas are covered. Empty history means no recorded events in the selected scope. If a source fails, surface unavailable coverage; do not report a complete zero-event result. An inaccessible field should remain protected rather than prompting blanket access to all staff data. Export is optional and must use the same redaction/permissions if provided.

### Acceptance evidence

1. A known payment/import action and an existing academic/attendance action appear from authoritative persisted logs with correct actor/time/context.
2. Filters and pagination return a stable, correctly scoped result.
3. A normal admin can understand an event without reading table names or raw SQL.
4. Teacher, parent, learner, and another school's admin cannot read unauthorised logs or sensitive snapshots through direct API calls.
5. Audit edits/deletes are denied where immutability is claimed.
6. A failing source produces an explicit incomplete/unavailable message, not a false empty history.
7. UI coverage claims match actual audited sources. No historical events are fabricated to fill the browser.

Only remove the Audit Log preview label when the delivered coverage is useful, secure and accurately described. A limited browser may be released with an explicit coverage statement; it must not claim a complete all-actions audit trail.

## 10. Usability requirements for every phase

- Use normal navigation, not copied URLs or developer-seeded identifiers.
- Use school language: pupil, class, subject, draft, publish, receipt, needs review. Internal data model explanations belong in developer docs.
- Resolve single obvious context automatically where safe. Multiple children/classes/offerings require a clear choice. Payment pupil identity is always deliberate.
- Distinguish loading, empty, unavailable, permission denied and failed save. Each relevant failure offers a practical retry or next step.
- Preserve entered work on errors; clear payment intake only after confirmed posting. Warn appropriately before leaving an unsaved editor.
- Prevent accidental double submissions and reflect actual server outcome after timeouts.
- Keep controls keyboard accessible, labelled, usable on small screens and comfortably tappable. Use the existing responsive components.
- Show the child/class/subject/transaction context prominently enough to prevent work against the wrong record.
- For small-screen tables, use readable layouts and scrolling where needed; do not hide critical identity, amounts or outcomes.
- Printed outputs serve real classroom use: legible A4, sensible page breaks, correct branding, no navigation controls, no staff-only answers.
- New feature work must not turn missing school configuration into a demo fallback.
- Show previews and optional settings honestly. A badge disappearing is not the definition of a completed feature.

## 11. Verification and evidence contract

At the end of each implemented phase, run:

```bash
npm run verify:all
npm run build
git diff --check
```

Run focused domain/component/service/SQL tests before those commands. Run the complete gate once after the phase's final edits; rerun relevant checks if subsequent edits change the result. Do not repeatedly run a broad suite without a new change or unresolved concern.

`verify:all` currently covers trust, contracts, columns, migration scanning, typecheck and Vitest. It does not automatically run Playwright, apply migrations, inspect the live catalog, or prove RLS. Typecheck is also the current `lint` script; do not describe that as an ESLint run.

Perform focused signed-in tests for the new/changed journeys only. Jeff has already done broad UI walkthroughs; do not spend this phase retesting every untouched page. Cover every role the new journey touches, with persistence/reload and the relevant negative boundaries.

Positive UI runs must fail on application API 4xx/5xx, PostgREST errors, console errors, uncaught exceptions, or failed assertions. Register monitoring on every browser context, including parent and learner contexts. Assert specific expected content and persisted IDs/values; a generic word, a number anywhere on the page, or the existence of a heading is not enough.

Intentional security-denial probes are separately labelled and assert the expected denial and lack of side effects. Do not mix those responses into a supposedly error-free positive UI run. Treat navigation-only checks as SMOKE_ONLY. Screenshot existence alone is not a passing assertion.

Prefer deterministic waiting for the expected data or request result over fixed sleeps. Verify the test uses the real signed-in role, not a development persona override. Do not bypass tool, approval or access restrictions to obtain browser evidence.

For money/results/security changes, use meaningful server tests and role-specific live probes. A service-role-only success does not prove a teacher/parent/bursar can use the app. A SQL function returning true does not prove the intended UI can reach and consume it.

Record each requirement as one of:

- **LOCAL_VERIFIED:** actual local tests/typecheck/build evidence.
- **LIVE_VERIFIED:** live catalog/actor/persistence evidence for the stated behaviour.
- **SMOKE_ONLY:** navigation/render evidence without persistence verification.
- **BLOCKED:** unfinished verification with the actual reason.
- **DEFERRED:** explicitly agreed work outside this phase.

Store reports and focused screenshots under `docs/verification/preview-workflows/<phase>/`. Record timestamps, branch/HEAD plus a digest or file inventory of uncommitted changes, roles, commands, actual counts, expected values, failures and exact scope. Exclude credentials and unnecessary private data. Update STATUS and the task ledger with current results and limitations.

## 12. Review checkpoints and completion report

Implement one phase at a time. Complete Phase 0 and Phase A first, including relevant migrations and evidence. Return the Phase A review packet to Jeff for GPT/Codex review before starting Phase B. Do not execute all four phases as one uncontrolled rewrite. The later phases in this handoff preserve the intended direction for subsequent approved work.

Routine implementation decisions within the current phase do not require repeated approval. Ask only when a real product/data decision changes the agreed scope or cannot be inferred, and continue independent work while waiting. Missing external credentials are a verification limitation, not a reason to invent success or abandon local implementation.

For each review packet provide:

1. **Outcome:** the exact user journey now delivered.
2. **Changed files:** separate new executor work from inherited branch changes.
3. **Contract changes:** migrations, RPCs, constraints, grants/RLS, versions, audit and downstream consumers affected.
4. **Requirement matrix:** each task ID, implementation location, test/evidence, and actual status.
5. **Verification:** commands and exit codes, current passed/skipped counts, build result, signed-in journeys, SQL/actor probes and migration catalog evidence.
6. **Limitations:** specific unsupported or blocked behaviour, rather than a blanket production-ready claim.
7. **Preservation:** any relevant regression checks for existing security, assignments, payment intake, attendance, reports, allocations and two-door messaging.
8. **Next phase:** prepared files/tasks after review; no automatic commit/PR.

If GPT/Codex finds a defect, inspect the actual code and scenario, fix its root cause, add a meaningful regression check, and verify connected consumers. Do not mechanically agree with feedback or claim it fixed because a patch was attempted. Explain any disagreement using concrete code or live evidence.

### Your first response and next action

Confirm the active worktree/branch, list the existing dirty changes you will preserve, identify the current quiz contracts and missing journey, and execute Phase 0 followed by Phase A. Finish the quiz workflow through teacher authoring, learner discovery/submission and gradebook persistence. Then provide the review packet and stop at the Phase A checkpoint.

Do not respond only with a proposal or an offer to begin. The current instruction authorises the Phase 0/Phase A implementation within the stated boundaries.
