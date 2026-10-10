# SomaCampus: technical budget and deployment basis for a Ugandan primary school

> Superseded for full-school operating budgets by [the production operating model](./2026-10-10-school-production-operating-model.md). The $60 core estimate below assumed light AI, file traffic and monitoring. Use the newer scenarios for active teachers/parents, digital homework, resource files and independent recovery.

Prepared 10 October 2026. Scope: one school, P1–P7, four streams per class, 40 pupils per stream. This is a planning estimate based on the released application source and current official supplier prices. Actual Supabase billing, production dashboard settings, school documents, concurrency and file usage have not been measured for this school.

**Recommended budget:** allow approximately **US$60/month for core school operations**, or **US$80–100/month with a separate test project and modest teacher AI usage**. Curriculum adaptation, data onboarding, training and support need separate implementation and operating budgets.

**School size and capacity assumptions**

| Item | Calculation / assumption |
|---|---|
| Classes | 7: P1–P7 |
| Streams | 7 × 4 = 28 |
| Pupils | 28 × 40 = 1,120 |
| Staff used for estimates | 70; replace with the actual staff register |
| Teaching days used for estimates | 220 annually; a planning assumption |
| Attendance volume | 1,120 × 220 = 246,400 pupil-day entries/year for one daily register |
| Term reports | 1,120 × 3 = 3,360/year, assuming three terms |
| Fee receipts | 6,720/year if each pupil pays twice per term |
| Payroll records | 70 × 12 = 840/year |

Enrolment records are not paid user seats. With 70 staff, one guardian per pupil and every pupil also signing in, there would be about 2,310 accounts; siblings and shared guardians reduce this. Monthly active users are the accounts that actually use the application during the billing month. Supabase Pro includes 100,000 MAU, comfortably above this account scenario. [Supabase pricing](https://supabase.com/pricing)

These record counts suggest an ordinary small PostgreSQL workload. That is an engineering estimate, not a performance result. Peak register saving, fee processing and report access need a bounded test with representative school data before confirming the chosen compute size.

**Monthly technical budget**

| Component | US$/month | Basis |
|---|---:|---|
| Supabase Pro, one Small production project | 30 | $25 plan + approximately $15 compute − $10 organisation compute credit |
| Cloudflare Pages static frontend | 0 | Static asset hosting; application data/functions remain on Supabase |
| Transactional email: Resend Pro | 20 | Account invitations/recovery; 50,000 emails/month |
| Application domain | 2 | $24/year planning allowance; actual registrar/TLD quote required |
| Independent backup storage | 5 | Planning reserve, not a priced or configured backup solution |
| Initial monitoring | 0 | Assume free/basic monitoring, with someone responsible for alerts |
| **Core estimate** | **57** | **Round to $60/month** |
| Optional separate Micro test project | +10 | Additional compute; credit is shared across the organisation |
| Optional teacher AI allowance | +20 | Usage reserve; requires application usage controls |
| **Core + test project + AI reserve** | **87** | **Reserve $80–100/month** |

Micro production would reduce the Supabase line to approximately $25. Small provides 2 GB RAM for approximately $5 more overall and is my proposed starting point, subject to a representative performance check. Existing paid projects consume compute too: keeping the current pilot as a Micro test project alongside a Small production project makes the Supabase portion approximately $40/month. [Supabase compute](https://supabase.com/docs/guides/platform/compute-and-disk)

Cloudflare's static requests are free; this does not make the application's Supabase data traffic free. Resend also has a free option with 3,000 emails/month and a 100/day limit. That can suit a staff pilot, but not a same-day invitation batch to 1,120 guardians. Check Supabase Auth's sending limits separately when scheduling invitations. [Cloudflare Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/), [Resend pricing](https://resend.com/pricing), [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

For a UGX budget, using **UGX4,000/US$ as an explicit planning assumption**, $60 is UGX240,000/month and $100 is UGX400,000/month. Annual totals are $720–1,200, or UGX2.88–4.8 million at that assumed rate. This is not a current exchange-rate quotation. At $60/month, infrastructure works out to approximately UGX2,571/pupil/year; it is not a proposed selling price.

**Files and optional features drive the variable costs**

The included 8 GB database disk, 100 GB file storage and separate 250 GB allowances for cached and uncached egress are an initial capacity envelope. Inspect measured usage as history accumulates; these allowances are not all allocated independently to every school. [Supabase pricing](https://supabase.com/pricing)

For illustration, three 1 MB documents per pupil total 3.36 GB. A budget of 5–10 GB initially would allow room for photos and staff documents. Two homework submissions per pupil per month, each with two 0.5 MB photos, add approximately 2.24 GB/month, or 20.16 GB across nine teaching months. Actual image sizes vary; the client compressor can fall back to the original image. Frequent photo work and video change the estimate substantially.

Ordinary attendance, fee recording, payroll and report printing do not require an LLM subscription or a separate PDF server. Remote teaching/video, automatic payment collection, SMS and WhatsApp require their own providers or integration work. The current notification delivery is in-app; selecting an email/SMS preference does not establish an implemented outbound delivery service. Auth email is a separate capability.

If teacher AI is enabled, an illustration of 1,000 requests/month at 2,000 input tokens and 1,000 total billable output tokens/request costs approximately **$5.25** on Gemini 3.8 Flash Standard through 31 December 2026, then **$10.50** at the published January 2027 rates. Output includes thinking tokens. If every pupil made 20 such requests monthly, those figures become $117.60 and $235.20 respectively. Images, longer context, retries and optional search can add cost. The $20 allowance assumes modest teacher usage, not unrestricted pupil access. Antigravity executor credits do not pay the deployed application's API bill. [Google Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

Add per-school AI limits, output limits and usage recording before offering an inclusive AI allowance. Supabase's spend cap is not a cap on Google API bills or every Supabase charge. The example configuration references an old Gemini model; deploy an active supported model rather than copying it blindly. [Supabase cost controls](https://supabase.com/docs/guides/platform/cost-control), [Google model deprecations](https://ai.google.dev/gemini-api/docs/deprecations)

**Two school-specific implementation requirements surfaced by this review**

1. **Make whole-school reads safe above 1,000 rows.** The checked-in API configuration has `max_rows = 1000`. Student directory, fee accounts and class enrolment counts currently include unpaginated queries. If the hosted API uses that cap, a 1,120-pupil school could omit 120 pupils/accounts and understate school totals. Confirm the hosted setting, paginate list reads and use complete server aggregates for financial/count totals. Validate exactly 1,120 distinct active pupils and reconciled school totals. A compute upgrade does not fix a row-limit problem. This is confirmed source behavior and a configuration-dependent launch risk, not a live reproduction on this school.
2. **Adapt the curriculum-specific teaching paths to Uganda.** The supplied pack is a Cambridge Primary demonstration fixture for stages 1–6. Assignment AI offers Stage 5 mathematics objectives, and the edge prompts explicitly use Cambridge. Generic framework support exists, but importing Uganda content alone will not change these hardcoded paths. Obtain school-approved NCDC-aligned content, map P1–P7 subjects/learning areas and change curriculum selection, objective lookup and AI context. Separately configure and validate the school's grading/report rules with the headteacher. Core records, attendance, finance and HR can be launched in a staff pilot while the curriculum-specific teaching tools are adapted and clearly unavailable for that pilot.

Source evidence from the active released worktree:

- [API row cap](../../supabase/config.toml)
- [Student directory query](../../src/modules/students/studentService.ts)
- [Fee account query and subsequent totals](../../src/modules/fees/feesService.ts)
- [Class enrolment query](../../src/modules/classes/classesService.ts)
- [Cambridge pack](../../src/curriculum/packs/cambridge_primary/manifest.json)
- [Fixed assignment objective selection](../../src/modules/teaching/AssignmentCreatePage.tsx)
- [Cambridge AI prompt](../../supabase/functions/ai-teaching-assistant/index.ts)

**Deployment sequence**

1. **Choose the production Supabase target.** Decide whether to promote the existing pilot or provision a clean production project and retain the pilot for testing. For a new project, apply the released migrations and verify the live schema, RPC permissions, RLS and private storage buckets. Do not import demonstration people, marks or fees as school records. The prior release check verified 137/137 local migration versions recorded in the existing pilot; that does not verify a new target or its Auth configuration.
2. **Connect GitHub to frontend hosting.** SomaCampus is a Vite/React static SPA, so no permanent Node server is required for its frontend. In Cloudflare Pages use GitHub `main`, build command `npm run build`, output `dist`, and the project's supported Node runtime. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the chosen target. Set preview builds to a test backend before people use them. Configure the application domain and verify direct links/page refresh; Pages has SPA fallback when no top-level `404.html` overrides it. [Cloudflare React deployment](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/), [SPA routing](https://developers.cloudflare.com/pages/configuration/serving-pages/)
3. **Configure identity and email.** Set Supabase Site URL and permitted redirects to the deployed app. Configure a verified SMTP sending domain. Provision staff and guardians with correct school roles and person/child links. The present application does not show a complete parent invitation/password-recovery journey, so establish a usable supported onboarding/recovery route before a parent rollout. Decide how guardians without usable email accounts will access the service; phone login is not established by the current implementation. Supabase's default mail service is intended for development and is restricted to team addresses. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
4. **Provision actual school data.** Set school identity, year/terms, seven classes and 28 streams, staff, class teachers and approved teaching allocations. Load 1,120 pupils, date-correct enrolments, guardians and relationships through a validated bulk onboarding process. Configure subjects, local grading, fees/opening balances, leave settings and payroll. Reconcile imported totals with the bursar and school registers. A reliable initial import process is necessary even though the ongoing payment-import screen remains a preview.
5. **Deploy required functions and safeguards.** Keep service-role, DB, SMTP and AI credentials server-side. Deploy/configure `ai-teaching-assistant` only when offering AI. Other provider webhooks need their matching integration and secrets before claiming those features. Verify private `student_docs`, `staff_docs` and `student-submissions` buckets and access controls on the chosen target.
6. **Establish backup and support ownership.** Pro includes seven daily database backups, but these exclude uploaded file contents. Configure independent database exports/file copies with a retention schedule and prove a restore. If losing up to a day's changes is unacceptable, assess point-in-time recovery, which starts around $100/month extra and is outside this baseline budget. Configure error/availability alerts and name who handles failed payments, account recovery and school support. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
7. **Run a bounded release check and staff pilot.** After the required adaptations, run the existing release gate once, then target the changed paths and representative scale. Check complete roster/count/fee totals, simultaneous staff work, parent access boundaries and report issuance on the deployed environment. The user's previous UI walkthroughs need not be repeated wholesale. Confirm usable performance on the school's network and ordinary phones; full offline synchronisation is not established in the current app. Start with designated office staff/class teachers, reconcile real records, then invite parents.

**Business-case boundary**

The subscription estimate excludes one-time adaptation and data migration, staff training, ongoing support, school Internet and power, computers/phones, printers, payment-provider transaction fees, SMS/WhatsApp, video services, taxes and card/FX charges. These should be costed alongside the school's actual time spent on attendance, fee reconciliation, report preparation and payroll before setting a sales price or claiming return on investment.

This document is a deployment planning review. No application code, database data, hosting settings or paid subscriptions were changed.
