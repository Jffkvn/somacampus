# Canonical checkout consolidation — 10 October 2026

## Result

Active project: `/Users/jeffadhaya/Documents/Anti gravity Projects/School Management/SomaCampus`, branch `main`.

The current application, assets, migrations, maintained scripts and dependency lock match the reviewed GitHub release at `c7a32c3` exactly. No application behavior or live database records were changed for this consolidation.

The Documents checkout's unique local commit `d0312d5` was preserved by merging the latest `origin/main`; its historical audit and AI roadmap remain available. New local review/planning documents, external historical reviews and revised brand sources were collected into `docs/`. README, AGENTS and current handoff location instructions now point to the canonical checkout.

## Preservation

Before integration, 17 registered checkouts were inventoried. All 16 external worktree heads were already ancestors of the reviewed GitHub `main`. An older uncommitted UI draft, earlier document versions, local credentials, legacy test helpers, raw screenshots, reports, external review artifacts and original Downloads sources were copied to `.local-archive/2026-10-10-consolidation/`.

- 445 file copies verified by SHA-256; approximately 46 MB of original material.
- Pre-consolidation branch history saved in `repository-before.bundle`; `git bundle verify` succeeded.
- `.env` keys and values match the previously active implementation checkout.
- Supabase CLI project references match. Ignored cache versions differ; original cache files are preserved without changing the live project.
- Archive permissions restrict access to the local owner. The archive is ignored by Git and is not a database backup.

Generated dependency/build outputs remain regenerable from the reviewed lockfile and source. Original maintained code is preserved by Git history, rather than copying each redundant tracked tree into the archive.

## Verification from the canonical directory

- `npm ci --no-audit --no-fund`: exact dependencies installed successfully.
- `npm run verify:all`: trust, contracts, service columns, migrations and typecheck passed; **1,033 tests passed, 26 skipped**. Live-database tests remain opt-in.
- `npm run build`: succeeded; Vite retains its existing large-chunk warning.
- Release delta checked against `origin/main`; no changes under `src/`, `public/`, `scripts/`, `supabase/`, `package.json` or `package-lock.json`.
- `git diff --cached --check origin/main`: clean for the consolidation delta. PDF and ZIP sources are marked binary in `.gitattributes`, preserving their original bytes.
- No repeated browser walkthrough or live database writes were needed for moving the same reviewed release into this checkout.

Raw verification logs are in the ignored local archive. GitHub synchronization is recorded by the commit containing this document.

## Historical worktrees

The 16 old external worktrees remain registered and on disk as historical copies. Automatic approval review rejected their bulk force-removal because the owner's consolidation request did not explicitly authorize deleting entire directories and because ignored local state might be lost.

Future development uses the canonical directory. Do not resume work in those old checkouts. Their removal requires explicit owner approval; preserved originals and the Git bundle remain available before any cleanup.
