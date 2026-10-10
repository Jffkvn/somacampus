# GPT 6 Sol security remediation — 2026-09-29

Live probe first (`scripts/security-probe-live.mjs`, `security-probe-write.mjs`), then fixes.

## Confirmed live (before)

| Check | Result |
|---|---|
| parent/student `SELECT people` (emails/phones) | **LEAK** school-wide (20 rows) |
| parent/student `rpc/record_learning_result` with assignment_id | **WROTE** gradebook rows |
| parent/student `SELECT learning_results` | saw all scores |

## Fixes applied (migrations live on `vhivioulpbdyaynkqpja`)

| Migration | Change |
|---|---|
| `20260923000005` | `assert_school_staff` + staff-only `record_learning_result` / `revise_learning_result` / `record_exam_mark`; learner-or-staff `submit_learning_work`; quiz attempt ownership; first people RLS |
| `20260923000006` | Drop overloaded `record_learning_result`; non-recursive people policies |
| `20260923000007` | `my_person_id` / `my_family_person_ids` / `my_student_ids` SECURITY DEFINER helpers; family-scoped people; scoped learning_results |
| `20260923000008` | Drop **all** `record_learning_result` overloads; recreate single staff-guarded function |

### App fail-closed (Trust Gate #1)

- `teacherService.clockIn` — throws on DB error / unknown employee; school_id from employee row (not hardcoded)
- `teacherService.getClassStudents` — empty/error stays empty/error; no `INITIAL_STUDENT_ROSTER` in live

## After (live)

| Check | Result |
|---|---|
| parent/student `record_learning_result` | **DENIED** `staff role required for this school` |
| parent `SELECT people` | 3 rows (self + family) — scoped OK |
| student `SELECT people` | 2 rows (self + parent) — scoped OK |
| teacher `SELECT people` | school roster — expected staff access |
| parent/student `SELECT learning_results` | **1 student id** only (of 11 rows total) |

`npm run typecheck` clean · `npm test` **954 passed**.

## Still open (from GPT list)

- Payment form sample defaults (FeesPage amount/payer/phone)
- Attendance date loads today's roster not selected date
- Mark-entry per-row save reload
- Nav placeholder honesty (quizzes/worksheets routes)
- verify:all should include verify:trust
- Live policy check of remaining tables (`employees`, `user_roles` still `USING (true)` from 20260903)

## Follow-on (GPT leftovers) — 2026-09-29

| Item | Fix |
|---|---|
| Payment form sample defaults | Cleared amount/payer/phone/notes — empty, operator-filled |
| Attendance date vs roster | `getClassDetails(..., attendanceDate)`; register reloads on date change |
| Mark-entry save reload | Optimistic row patch — no full reload mid-edit |
| Nav placeholder honesty | Quizzes/Worksheets/Payment Imports labeled **(preview)** + honest placeholder copy |
| `employees` / `user_roles` `USING (true)` | Migration `20260929000001`: employees self-or-school-staff; user_roles self-only |
| `verify:all` missing mock scan | Now runs `verify:trust` first |

### Live RLS probe

| Role | employees | user_roles |
|---|---|---|
| parent | 0 | 1 (self) |
| student | 0 | 1 (self) |
| teacher | 8 (school staff) | 1 (self) |

`npm run typecheck` clean · `verify:all` PASS (trust + contracts + columns + migrations + typecheck + **954 tests**).

## Residual defects pass (GPT follow-up) — 2026-09-29

| Item | Status | Notes |
|---|---|---|
| Payment transaction date | **Fixed** | Explicit required date; no forced today |
| Payment pupil selection | **Fixed** | Required empty option — no auto-first pupil |
| Payment field reuse | **Fixed** | Form clears after each successful record |
| Unallocated credit honesty | **Fixed** | Returns `number \| null`; UI shows Unknown; cash total not summed from failed read |
| Attendance supporting-query errors | **Fixed** | Attendance/enrolment errors throw — no default-present register |
| Backdated roster | **Fixed** | Enrolments filtered `start_date`/`end_date` as-of selected date |
| Pilot-school fallback | **Fixed** | Removed `PILOT_SCHOOL_ID`; missing school blocks the register |
| Audit Log nav | **Fixed** | Labeled **(preview)** + honest placeholder copy |
| Create Assignment without URL | **Fixed** | In-page class + subject pickers |
| Leave type / date defaults | **Fixed** | Empty required fields (no `lt-annual` / sample dates) |
| Official report issuance | **Fixed** | **Issue term report (immutable)** on report card; Preview vs Issued labeled |
| Announcement hard delete | **Fixed** | Principal delete now expires (Archive-Never-Delete) |
| Calendar event delete | **Left** | Documented operational hard-delete (comment in `calendarService`) |

### Verification

- `npm run typecheck` clean
- `npm run verify:all` **957 passed / 26 skipped** (Trust included)
- `npm run build` success
- `git diff --check` clean
- Regression: `src/test/gpt6-residual-fixes.test.ts` (credit null-on-error, Cambridge grades)

### Intentional preview scope (not defects)

Quizzes authoring · Worksheets studio · Payment Imports · full Audit Log browser · P4 exam hall · Meet/Zoom webhook

## Release-unit residual pass — 2026-09-29 (follow-up)

| Finding | Fix |
|---|---|
| Report issue from nav uses teacher email | Staff **pupil picker** when `?who` absent; `resolveStudentId` → UUID before `issue` |
| Hard-coded school name in report | Loads `schools.name` from authenticated school |
| Invented `averagePct ?? 0` marks | **Blocks issuance** if no scored subjects or any missing average |
| Preview prints “Official academic report” | `ReportPackDocument isPreview` banner + PREVIEW footer |
| Payment auto-selects first pupil | Never auto-pick; blank until operator chooses |
| Synthetic `REF-${Date.now()}` | Removed; bank/MoMo **require** slip/tx reference (cash may omit) |
| Attendance omits withdrawn pupils | Enrolments **not** limited to `status=active`; date window filter |
| Assignment pickers vanish | Always visible/editable; allocation-first lists + load error |
| Leave counts all years / double-count | `requestInLeaveYear` + `max(usedDays, approvedDays)` |
| Announcement “permanent delete” copy | “Remove from feeds… history retained” |
| Official subjects hard-delete | `revoked_at` column (migration `20260929000002`); soft-revoke |
| Calendar hard-delete conflict | `cancelled_at`; list hides cancelled; history kept |

### Gate results

- `npm run verify:all` — **960 passed / 26 skipped**
- `npm run build` — success
- `git diff --check` — clean
- Live migrations: `20260923000005`–`08`, `20260929000001`–`02` in remote list
- Signed-in: report **pupil picker**, assignment **pickers**, 0 page errors

### Regression tests (`gpt6-residual-fixes.test.ts`)

Credit null-on-error · Cambridge grades · leave year scope · no leave double-count · evidence gate (no null→0)

### Remaining limitations

- Quiz authoring / worksheets / payment imports / audit-log browser remain **preview**
- Live end-to-end issue → parent issued view needs a scored pupil + scale in the pilot school
- subject_teachers historical query still school-wide (leadership); teacher allocation scoping is best-effort
- `verify:all` does not run Playwright UI suites (separate scripts)

### Preview scope (unchanged)

Quizzes · Worksheets · Payment Imports · Audit Log browser · P4 exam hall · provider webhooks

## Identity & lifecycle pass — 2026-09-29 (GPT five)

| Finding | Fix |
|---|---|
| P1 wrong-pupil issue on switch | Clear card/comment/issuedId on identity change · `loadSeq` discards stale responses · issue requires `loadedFor.who === studentIdOrEmail` |
| P1 revoked still authorised | Migration `20260929000003`: `is_active_official_subject` (revoked_at IS NULL) in eligibility trigger, `is_authorised_assignment_creator`, `approve_teaching_allocations_atomic` · `appoint_teacher_subject` **clears revoked_at** on reappoint · staff summary filters revoked |
| P2 school-wide assignment pairs | `teaching_allocations` **class×subject pairs** for teacher; subject options scoped to class · stream/lesson **cleared** on context change · leadership fallback labeled · empty alloc **error** for teachers |
| P2 cross-year leave double-count | `workingDaysInLeaveYear` prorates request workingDays to the in-year calendar span |
| P2 school name race | Blocks report build/issue until `schools.name` loads; **no** `"School"` substitute |

### Gate

- `npm run verify:all` — **962 passed / 26 skipped**
- `npm run build` — success
- `git diff --check` — clean
- Live: migration `20260929000003` in remote list

### Regression (`gpt6-residual-fixes.test.ts`)

Credit null-on-error · Cambridge grades · leave year scope · leave no-double-count · **Dec–Jan proration** · **loadedFor identity** · **school-name gate**

### Still not claimed

End-to-end **issue → parent issued view** with a scored pilot pupil (needs live marks + scale). Quiz/worksheets/imports/audit browser remain preview.

## GPT four-defect pass — 2026-09-29

| Finding | Fix |
|---|---|
| P1 approve dropped `subject_teachers` sync | Migration `20260929000004` restores stream/class inserts + replace delete; keeps `is_active_official_subject` |
| P2 assignments not “mine” | `teacher_id` + effective date window · exclude draft · empty alloc **error kept** (no clear-after-set) |
| P2 leave calendar proration | Mon–Fri weekday counts (31 Dec Fri + 3 Jan Mon = 1+1, not 3) |
| P2 smoke false pass | Fail on missing REPORT_ID, PAGEERR, HTTP 4xx/5xx, missing learner/marks/issued wording |

### Gate

- `verify:all` **962 passed** · build · `git diff --check` clean
- Migration `20260929000004` applied live
- Hardened smoke **SMOKE_PASS** (`fb11a707-…` teacher issue → parent issued view)

### Still out of scope

Quiz/worksheets/imports/audit browser preview · snapshot immutability *mutation* test (no API to mutate issued rows by design) · ReportCardPage component tests (guards covered by live smoke + domain tests).

## Final three-item pass — 2026-09-29

| Finding | Fix |
|---|---|
| P1 unsafe `subject_teachers` sync | Migration `20260929000005`: close overlaps by `effective_to` (no DELETE) · same teacher+range is **no-op** · revocation guard kept |
| P2 leave holidays | `workingDaysInLeaveYear` skips weekends **and** `public_holidays` · cross-year = exact in-year count (Dec 31 + Jan 1 holiday → 1 + 0) |
| P2 smoke parent HTTP | Parent `response` 4xx/5xx logged as **FAIL** |

### Gate

- `verify:all` **962 passed** · build · `git diff --check` clean
- Migration **05** live
- Smoke **SMOKE_PASS** (`30f30ef8-…`)

### Release hold

GPT asked to hold approval until these three close — they are closed in code/migration/smoke. Ready for re-review or **commit**.

## Interval-safety + holiday fail-closed — 2026-09-29

| Finding | Fix |
|---|---|
| P1 same-date replacement `effective_to < effective_from` | Migration `20260929000006` (**written; apply blocked 403**): `superseded_at` + exclusion only on live rows · earlier-start close at `from-1` · same/later-start **supersede** (valid 1-day end) · no DELETE |
| P2 holiday read `.catch(() => [])` | Removed — `getSchoolHolidays` failure now **throws** out of `getEffectiveBalances` |

### Local gate

- `verify:all` **962 passed** · build · `git diff --check` clean

### Live migration status (honest)

| Migration | Status |
|---|---|
| 05 subject_teachers idempotent | Applied earlier |
| **06 supersede intervals** | **Not applied** — `supabase db push` 403; CLI projects list does not include `vhivioulpbdyaynkqpja` |

**Ops:** `npx supabase login` (account with access to `vhivioulpbdyaynkqpja`) then `npx supabase --yes db push`, or paste `20260929000006_subject_teachers_supersede_intervals.sql` in the SQL editor.

Allocation lifecycle **not** live-verified until 06 is applied (same-date replace + reapprove).

## Live apply + allocation lifecycle — 2026-09-29 (complete)

Migration **06** applied to `vhivioulpbdyaynkqpja` via psql (`SUPABASE_DB_PASSWORD`; CLI login-role still 403).

**Catalog:** `subject_teachers.superseded_at` present · `approve_teaching_allocations_atomic` present · exclusion `WHERE stream_id IS NOT NULL AND superseded_at IS NULL`.

**Lifecycle check (transaction, rolled back):**

| Case | Result |
|---|---|
| Same-date replace teacher | `success: true` · **0 invalid intervals** |
| History | old row `effective_to = effective_from`, `superseded=true` · new row live |
| Repeated approval | `success: true` · **0 invalid** · **1 live row** (idempotent) |

Holiday load is fail-closed in `hrService.getEffectiveBalances`.

### Gate

`verify:all` **962 passed** · typecheck clean.

### Release hold

GPT’s two blockers are **code-fixed and live-verified**. Ready for re-review or **commit**.

## Messaging supersession contract — 2026-09-30

| Finding | Fix |
|---|---|
| P1 superseded rows still grant family messaging | Migration `20260930000001` (live): `is_authorised_parent_teacher_contact` leg 2 requires `st.superseded_at IS NULL` |
| Contact lists ignore supersession/dates | `communicationService` both `subject_teachers` reads filter `superseded_at IS NULL` + effective window |

### Live proof (transaction, rolled back — isolated family, no class_teachers)

| Phase | former teacher (t1) | replacement (t2) |
|---|---|---|
| BEFORE replace | **true** | false |
| AFTER same-date replace | **false** | **true** |

History: t1 row `superseded` + valid 1-day interval · t2 live.

Note: Amari’s original teacher can still message via a **different** live `class_teachers` assignment — that is intentional, not this bug.

### Gate

`verify:all` **962 passed** · typecheck clean · migration `20260930000001` applied.

## Parent two-door messaging — 2026-09-30

**Product:** parent talks to **Class Teacher** (everyday learning) or **School Office** (fees/docs/admin). Admin/principal **oversight** of both (DB RLS).

### Server (not labels)

| Piece | Implementation |
|---|---|
| Thread doors | `communication_threads.door` = `class_teacher` \| `school_office` + `student_id` |
| Office accountability | `parent_door_office_person_ids` → people with `user_roles` admin/principal |
| Class teacher | `parent_door_class_teacher_person_ids` → live `class_teachers` for the learner |
| Open/reuse | `open_parent_door_thread` (guardian check; `NO_CLASS_TEACHER` / `NO_OFFICE_STAFF`) |
| Reassignment | `sync_class_teacher_thread_participants` — add new teacher, **drop** former, **keep messages** |
| UI | Parent Messages: child + two doors (no free teacher picker) |

### Live journeys (`verify-parent-door-rls.mjs`, real JWTs)

| Journey | Result |
|---|---|
| Parent → Class Teacher | Thread with parent + class teacher (Sarah) |
| Parent → School Office | Thread with parent + admin (Grace) + principal (Edward) |
| Admin/principal oversight | See **both** threads |
| Unrelated teacher | **0** threads, **0** messages |
| Reassignment | Former teacher **off** thread · new teacher **on** · history rows kept |

### Gate

`verify:all` **962 passed** · migrations `20260930000002`–`03` applied.
