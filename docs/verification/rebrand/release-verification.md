# Rebrand release evidence

The reviewed rebrand corrections were closed on 8 October 2026. The independent closure recorded `verify:all` exit 0 (1,029 passed / 26 skipped), build exit 0 and clean `git diff --check`.

The reviewed changes include verified school identity before official print, context/race guards, employee payslip recipient/role mapping, print isolation, one-page background-disabled sample PDFs, semantic status utilities and failure-aware capture handling. The capture error collector deliberately excludes favicon and the optional AI helper; its pass is scoped to the document journey.

Raw captures and detailed local closure artifacts remain on the owner's machine and are intentionally not published in this public repository. A populated live employee self-service payslip capture and the native OS spooler were not proven by that closure; the populated payslip sample used the admin journey. This distinction remains unchanged.

Fresh release verification and remaining product limits are recorded in [the release note](../../releases/2026-10-10-reviewed-release.md).

Maintained capture helper: `scripts/capture-print-artifacts.mjs`. It requires `TEST_LOGIN_PASSWORD` supplied locally; optional `TEST_APP_URL`, `CHROME_EXECUTABLE_PATH` and `PRINT_ARTIFACTS_DIR` configure the local environment. Never commit these credential values. The helper writes potentially identifying PDFs/screenshots to the ignored local screenshot folder.
