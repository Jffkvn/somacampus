# SomaCampus project location and document index

Updated 10 October 2026 at the product owner's request; current work updated 23 October 2026.

## One active directory

`/Users/jeffadhaya/Documents/Anti gravity Projects/School Management/SomaCampus`

This directory contains the current application, migrations, brand assets, plans, review documents and local evidence archive. [GitHub `main`](https://github.com/Jffkvn/somacampus/tree/main) is the shared source of truth for committed work. Work from this directory, including when using a feature branch. Do not create or resume another checkout unless the owner requests it.

Previous handoffs named `.config/superpowers/worktrees/somacampus/digital-learning-spine` as the active location. That instruction is superseded. Earlier references in audit logs and historical reviews describe where those sessions ran.

## What was consolidated

- Latest reviewed application release from [PR #53](https://github.com/Jffkvn/somacampus/pull/53), merge `c7a32c3`, including security fixes, quiz work and the rebrand.
- Unique local documentation commit `d0312d5`, containing the online/hybrid audit and deferred agentic AI roadmap.
- Local rebrand review documents and the Uganda school deployment, operating-cost and pricing discussion.
- Historical Codex reviews and handoffs under `docs/archive/reviews/`.
- Revised brand guide and kit under `docs/brand/`; installed runtime assets remain under `public/`.
- Originals from all 17 registered checkouts, external review deliverables and SomaCampus Downloads sources under `.local-archive/2026-10-10-consolidation/`. File copies were verified using SHA-256 checksums. A Git bundle preserves the pre-consolidation branch history.

Every old worktree's committed code was already included in GitHub `main`. The old `ui-p1-slide-toast` checkout also contained an unfinished draft affecting six UI files. Its files and patch were preserved privately rather than replacing the newer reviewed implementation.

The local archive includes credentials, raw captures and legacy live-test scripts, so it is deliberately ignored by Git. Its `manifest.json` records original paths, destination paths, checksums and checkout status. This source archive is not a database backup.

## Where to look next

**Current work (23 October):** GitHub `main` contains the teacher set-up, teacher speed work and phone app steps 1–3 ([PR #62](https://github.com/Jffkvn/somacampus/pull/62)), and the Reports menu ([PR #63](https://github.com/Jffkvn/somacampus/pull/63)). Every migration in `main` is applied to the test database. Next: phone app step 4 (teacher and head phone screens). Ideas not yet built are in [future plans](future-plans/README.md).

Earlier (14 October): the teacher-first pilot, see the [checkpoint](plans/2026-10-13-teacher-first-pilot-CHECKPOINT.md).

| Need | Location |
|---|---|
| Product and engineering rules | [AGENTS.md](../AGENTS.md) |
| What is built, in order | [Project status](PROJECT-STATUS.md) |
| Ideas agreed but not built yet | [Future plans](future-plans/README.md) |
| Reports: what was built and what was left for later | [Reports plan](plans/2026-10-23-reports-plan.md), [later additions](future-plans/reports-later.md) |
| Teacher set-up journey | [Plan](plans/2026-10-20-teacher-setup-journey.md) |
| Phone app | [Plan and status](future-plans/phone-app/README.md) |
| Database speed, measuring a slow page, and each school's database size, region and backups | [Database speed](architecture/database-speed.md) |
| Learning charter and phased status | [Charter](plans/2026-09-22-digital-learning-spine.md), [STATUS](plans/2026-09-22-digital-learning-spine-STATUS.md) |
| Security remediation record | [GPT6 remediation](verification/qa-e2e/GPT6-SECURITY-REMEDIATION.md) |
| Phase A final corrections | [Correction record](verification/preview-workflows/phase-a/phase-a-final-corrections.md) |
| Rebrand brief and review closure | [Brief](plans/2026-10-07-somacampus-rebrand-implementation.md), [Closure](plans/2026-10-08-rebrand-review-closure.md) |
| Revised brand sources | [Guide](brand/SomaCampus_brand_guide.pdf), [Kit](brand/somacampus_brand_kit.zip) |
| Full-school operating model and proposed pricing | [Operating model](plans/2026-10-10-school-production-operating-model.md) |
| Initial deployment assessment | [Cost and deployment](plans/2026-10-10-uganda-primary-school-cost-and-deployment.md), superseded for full-school budgets by the operating model |
| Original reviews and executor prompts | [Historical review index](archive/reviews/README.md) |
| Consolidation checks and checkout retirement | [Consolidation record](verification/2026-10-10-canonical-checkout.md) |

Historical audits and plans retain their original dates and conclusions. Use their final closure records and the current source before treating a finding as open. This consolidation changes the project location and documentation; it does not implement remaining product features, deploy hosting or change the live database.
