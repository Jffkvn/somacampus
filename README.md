# SomaCampus

School management and learning software for teachers, school leaders, office staff, parents and pupils. Everyday usability for people who are not technically confident is a core product requirement.

## Project location

The active project is `/Users/jeffadhaya/Documents/Anti gravity Projects/School Management/SomaCampus`. Keep application code, migrations, assets, plans and review documents in this directory. Verified changes are committed and pushed to [GitHub main](https://github.com/Jffkvn/somacampus/tree/main).

Read [the project and document index](docs/PROJECT-SOURCE-OF-TRUTH.md) and [agent instructions](AGENTS.md) before continuing an older handoff. Older external worktrees are historical. GitHub publication does not deploy the app; a production hosting environment has not yet been set up.

## Run locally

1. Install Node.js and npm, then run `npm ci` in this directory.
2. On a fresh checkout, copy `.env.example` to `.env` and configure the intended Supabase project. Keep existing local environment files when updating this checkout. Never put server credentials in `VITE_*` variables.
3. Run `npm run dev` and open the URL Vite prints.

Before committing changes, run `npm run verify:all`. Run `npm run build` to check the production bundle. Some live-database tests are intentionally opt-in; the ordinary gate does not prove every live school workflow.

## Files and documents

- `src/`: application source and tests.
- `public/`: application assets, including the installed SomaCampus brand.
- `supabase/`: migrations, functions, configuration and database tests.
- `scripts/`: maintained verification and operational helpers.
- `docs/`: plans, reviewed evidence, brand sources and historical reviews.
- `.local-archive/`: ignored local originals, QA captures and recovery copies from consolidation. Credentials and raw private records are kept out of GitHub.
