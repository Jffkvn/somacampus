# SomaCampus: full-school operating model, AI, storage and recovery

Prepared 10 October 2026 for a Ugandan P1–P7 school: 28 streams, 40 pupils per stream, 1,120 pupils. This replaces the earlier light-usage technical budget. It is a planning model, not a measured production bill or an availability guarantee. No application code, subscriptions or database settings were changed.

**Recommendation**

Keep managed Supabase for school records, Auth and existing PostgreSQL permissions. Use paid inference with a low-cost model for routine teacher drafts and a higher-capability model for complex work. Start with Supabase's private file storage; consider Cloudflare R2 for heavily downloaded resources/media when measured traffic justifies integration. Add independent backup automation, error collection and external availability checks before onboarding the school.

Reserve **US$200/month** for the defined regular-use scenario below. With fine-grained Supabase database recovery, reserve **US$300/month**. Representative peak testing might justify Medium compute, adding approximately $45/month. Software engineering, on-call support, onboarding, devices, school connectivity, taxes and payment-provider charges are outside these infrastructure totals.

**Operating assumptions**

| Driver | Planning assumption |
|---|---|
| Pupils / streams | 1,120 / 28 |
| Staff | 28–56 teaching users; 70 total employees used for account scenarios |
| Guardians | 1–2 accounts per pupil; shared guardians reduce actual account count |
| Accounts if all pupils also log in | Approximately 2,310–3,430, including 70 staff |
| Activity | Parents view homework, fees and reports, upload work and message school staff |
| Teacher AI | 2,000 / 4,000 / 6,000 provider calls monthly: ordinary / broader staff use / assessment peak |
| Tokens per AI call | 4,000 input + 3,000 total billable output, including charged reasoning; not measured |
| Initial stored files | Approximately 50 GB including pupil/staff documents and a 20 GB shared library |
| File capacity used for mature-school budget | 500 GB stored |
| Supabase egress scenario | 500 GB/month total uncached traffic, including files, API responses and backup exports |
| Teaching days | 220 annually for file/attendance illustrations; replace with actual school calendar |

For 28 teachers, ten generation/edit actions weekly × four weeks × 1.5 attempts gives 1,680 calls. Rounding to 2,000 includes management activity. Doubling teaching users suggests 4,000. Longer assessments or more frequent edits can reach 6,000. One content set used by 40 pupils is generated once. Ordinary parent access and messages do not invoke an LLM automatically.

**Teacher AI economics**

| Hosted model | 2,000 calls/month | 4,000 | 6,000 |
|---|---:|---:|---:|
| Groq GPT-OSS 20B | $2.40 | $4.80 | $7.20 |
| Groq GPT-OSS 120B | $4.80 | $9.60 | $14.40 |
| Gemini 3.5 Flash-Lite | $17.40 | $34.80 | $52.20 |
| Gemini 3.8 Flash, through December 2026 | $28.50 | $57.00 | $85.50 |
| Gemini 3.8 Flash, from January 2027 | $57.00 | $114.00 | $171.00 |

Rates are current published per-token prices applied to the assumptions above. Quality equivalence is not claimed. Validate Uganda curriculum alignment, answer correctness and structured quiz output on real teacher tasks before choosing a default. Text-only hosted models need a separate vision/OCR route for photographs. Images, larger contexts, paid search and longer reasoning change costs. [Groq production models and prices](https://console.groq.com/docs/models), [Google API prices](https://ai.google.dev/gemini-api/docs/pricing)

For management analysis, 200 additional calls with 20,000 input and 5,000 billable output tokens each would cost approximately $6.75 on Gemini 3.8 at the current rates, or $13.50 from January. This helps explain the proposed **$50 normal monthly AI reserve**, using a cheaper teacher default. In busy assessment months, plan an authorised top-up or a $75–100 AI reserve. A reserve becomes a real spending limit only after server-side usage enforcement is implemented.

Pupil tutoring or automatic work analysis needs a separate allowance. At 20 calls per pupil/month there are 22,400 calls: under the table's token assumptions, Flash-Lite would cost approximately $194.88; Gemini 3.8 approximately $319.20 now or $638.40 from January. The regular-use budget does not include that scale of pupil AI.

Use role-based budgets, but also route by task. Principal/director analyses can use a stronger model; a complex teacher assessment may also need one. Teacher approval of questions and answer keys remains part of the workflow. Keep school figures such as fee balances, marks and payroll calculations deterministic.

**Open models and rented compute**

Gemma 4 and Qwen3.8-27B are available open-weight models with Apache 2.0 licences. Downloading weights avoids a model licence subscription, while inference still consumes compute. Gemma and Gemini are different model families. [Gemma licensing](https://ai.google.dev/gemma/apache_2), [Qwen's official model card](https://huggingface.co/Qwen/Qwen3.8-27B)

| Dedicated RunPod GPU example | Hourly rate | 730 running hours/month |
|---|---:|---:|
| RTX A5000, 24 GB | $0.27 | $197.10 |
| A40, 48 GB | $0.59 | $430.70 |
| RTX 4090, 24 GB | $0.89 | $649.70 |

Storage, endpoint operation, model updates, monitoring and a fallback are additional. Serverless 24 GB workers list approximately $0.69 per running hour; 40 billable hours would be $27.60, but startup/runtime/idle time must be measured for the chosen model. School-hours scheduling can reduce dedicated runtime, but staff may generate content in evenings and weekends. [RunPod rates](https://www.runpod.io/pricing), [serverless billing](https://docs.runpod.io/serverless/pricing)

Quantized Gemma 4 12B has an approximate loading footprint of 6.7 GB; 31B approximately 17.5 GB. Context caches and simultaneous requests add memory. Small-model CPU inference is possible, but its response time for several teachers must be benchmarked. Keep inference separate from the school database server. An already-owned GPU is useful for evaluation; purchasing a physical server adds power, UPS, Internet availability, maintenance and replacement costs. A local machine also needs a dependable secure route for cloud users to reach it. [Official Gemma memory guidance](https://ai.google.dev/gemma/docs/core)

At this one-school workload, a paid hosted open model is a practical middle option. Consider your own GPU once measured multi-school volume or privacy/latency requirements make it worthwhile. Hardware fit does not prove educational quality or acceptable concurrency.

**File storage growth and backend choices**

Ten 1 MB documents plus a 1 MB portrait per pupil total 12.32 GB. A 20 GB shared library and staff files make a 50 GB initial allowance plausible. One daily hand-in averaging 1 MB adds 246.4 GB across 220 teaching days; averaging 4 MB instead adds 985.6 GB. Multiple photos can reach these sizes quickly. Store one approved worksheet for its audience rather than duplicating its bytes for every child, resize photographs and set useful upload limits. Keep video on a separately costed video service.

Supabase's included database disk and file allowance are different things. 100 GB file storage is an included allowance, not a maximum. Data volume and peak queries need measurement; this school is not inherently too large for the platform. [Supabase pricing](https://supabase.com/pricing)

| Backend / file option | Illustrative monthly infrastructure | Consequence |
|---|---:|---|
| Supabase Small, own private files | $54.63 at 200 GB files; $61.02 at 500 GB, each with 500 GB total uncached egress | Existing storage integration; managed backend |
| Supabase Small + R2 files | $32.85 at 200 GB; $37.35 at 500 GB | DB/API egress stays within allowance; file operations within free tier; requires integration |
| Self-hosted Supabase, Hetzner 8 GB VM + R2 | Approximately $20–30 at 500 GB files | Hardware/storage estimate; availability must be checked; administration and independent backup extra |
| Self-hosted Supabase, DigitalOcean 8 GB VM + daily VM backup + R2 | Approximately $70 at 500 GB files | Full stack maintenance and independent backup still extra |

The first row includes $30 Small backend, $0.0213/GB storage beyond 100 GB and $0.09/GB uncached egress beyond 250 GB. Cached traffic has a separate allowance and lower price; treating all traffic as uncached is conservative. Switching Small to Medium adds approximately $45. A second Micro test project adds approximately $10. [Supabase compute](https://supabase.com/docs/guides/platform/manage-your-usage/compute), [egress billing](https://supabase.com/docs/guides/platform/manage-your-usage/egress)

R2 Standard costs $0.015/GB-month after 10 GB free, with free Internet egress and included operation allowances. It saves download costs more than initial storage costs. Preserve private access with a server-side school/family permission check before issuing short-lived upload/download URLs. Direct browser-to-R2 transfers avoid carrying file bytes through Supabase. Metadata, CORS, file verification, backups and migration all require implementation. Gateway costs, excess operations and optional transformations are outside the table. [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

The listed Hetzner CX33 VM price is $9.99/month, plus IPv4, server backup and files; public availability is currently limited. DigitalOcean's 8 GB VM is $48 and daily VM backup adds 30%, before R2. Supabase recommends at least 8 GB RAM/4 cores for the full self-hosted stack. One server remains a failure point. [Hetzner current prices](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/), [DigitalOcean VMs](https://www.digitalocean.com/pricing/droplets), [VM backup prices](https://docs.digitalocean.com/products/backups/details/pricing/), [Supabase self-hosting requirements](https://supabase.com/docs/guides/self-hosting/docker)

A standalone managed PostgreSQL provider also requires Auth/API/function services to replace Supabase. For example, DigitalOcean's 2 GB database is $30.45 before those services or files; the replacement does not consist of changing one connection string. PostgreSQL RLS, identities, RPCs and storage permissions must continue to work. The operating workload and migration effort can exceed the subscription saving. [Managed PostgreSQL prices](https://www.digitalocean.com/pricing/managed-databases)

**Monitoring that supports real school operations**

The current source does not contain an established production error-monitoring/uptime/backup system. Browser console output and a page error message do not reliably notify the product operator. Leadership's teaching-monitoring feature is a different capability.

| Check | Purpose / response |
|---|---|
| External frontend and DB-backed availability | Detect an outage even when the app cannot send logs |
| Auth and protected file reads | Detect login failure, broken redirects and document permission/delivery problems |
| Payment, attendance, upload and report save errors | Alert operator with workflow, release and request ID; show user honest save status |
| Data reconciliation | Check full pupil coverage and fee totals; flag discrepancies for the office |
| Registers and allocations | Daily actionable exceptions for headteacher; respect the actual school calendar |
| Backup heartbeat, age and object manifest | Alarm if a job fails, is skipped or copies cannot be verified |
| AI usage/errors/queue | Alert at 50/80/100% of budget and isolate provider problems |
| CPU, response time, database/file growth and egress | Upgrade or optimise before limits disrupt users |

Use Sentry or equivalent for redacted application errors, plus UptimeRobot or equivalent outside the application provider. Free Sentry is limited to one member and event quotas; monitor ingestion limits too. UptimeRobot Free provides 50 monitors at five-minute intervals and permits commercial use; Solo is €10/month on monthly billing for one-minute checks. Reserve approximately $40/month for paid monitoring if needed, and obtain current plan quotes when configuring it. Phone/SMS escalation may have additional costs. [Sentry free plan scope](https://www.sentry.help/en/articles/13965074-what-happens-if-i-cancel-my-plan), [UptimeRobot prices](https://uptimerobot.com/pricing/), [free commercial use](https://help.uptimerobot.com/en/articles/11604710-who-should-use-uptimerobot-s-free-plan)

Capture operation/error codes and anonymised identifiers; exclude document contents, student names, payroll amounts, tokens and signed URLs. Keep session replay off initially. Expected access denials and individual bad passwords should not generate urgent alerts. Send urgent service/save failures to the technical operator, a daily exception report to the office and a weekly capacity/cost report to the product owner. Name a backup technical contact and a school office contact. A status page should remain accessible outside the failing application.

**Backup, restoration and continuity**

1. Retain Supabase's included daily DB backups. For authoritative fees/payroll/marks, assess seven-day point-in-time recovery at approximately $100/month extra. It provides finer restoration within Supabase, but still involves a restore and downtime. [Supabase backups and PITR](https://supabase.com/docs/guides/platform/backups)
2. Run a daily encrypted, compressed, consistent logical database export from an independent runner to a different provider. Preserve the relevant data/roles/schema/Auth identities and policies, not only migrations. Maintain a secure recovery inventory for application releases, functions, secrets, Auth settings, bucket configuration and DNS. [Official backup/restore procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
3. Copy actual file bytes independently. Supabase DB backups exclude uploaded objects. Use incremental hourly copying of new/changed files, retained versions and verified manifests/checksums. A sync that immediately mirrors deletion cannot recover older files. Ensure normal backup credentials cannot erase retained recovery copies.
4. Use independent storage such as Backblaze B2. Published storage is $6.95/TB/month, with the first 10 GB free; 500 GB is approximately $3.41 for one retained copy, before versions and accumulated DB dumps. Reserve $10/month initially for runner/storage together, and measure retention growth. Source-provider transfer also costs money. [B2 pricing](https://www.backblaze.com/cloud-storage/pricing)
5. Monitor backup success externally. Test a restore into an isolated target monthly, including login, parent access, fee totals, attendance, immutable issued reports and actual documents. Record elapsed recovery time and any missing dependencies.
6. Start with explicit recovery targets: daily off-provider DB copies can lose up to 24 hours of updates; hourly file copies target up to one hour. With PITR, set and verify a substantially smaller DB loss window for supported incidents. Target a four-hour recovery exercise initially. These are planned targets, not demonstrated guarantees.
7. Retain a previous frontend deployment for fast app rollback. A prolonged Supabase outage needs a complete restored stack or a prepared independent standby; a spare Postgres database alone does not provide Auth, files or functions. Automatic failover requires its own design, budget and drills.
8. Keep usable emergency school lists and a controlled temporary attendance/fee-receipt process. Reconcile records after restoration. Clearly distinguish an AI outage from a school-records outage, and never show a save as successful if the database rejected it. Full offline synchronisation is not established in the current app.

Avoid hourly full DB exports as a cheap substitute for incremental recovery: at 8 GB actually transferred each time, they generate approximately 5.76 TB/month before compression. Even daily full exports at that size are 240 GB/month. Include backup transport in the same egress budget as parent use.

**Consolidated regular-use budget**

| Component | US$/month |
|---|---:|
| Small Supabase, 500 GB files, 500 GB total uncached egress | Approximately 61 |
| Separate Micro test project | 10 |
| Routine teacher + management AI reserve | 50 |
| Resend Pro Auth email | 20 |
| Independent backup runner and retained storage reserve | 10 |
| Monitoring | 0–40 planning reserve |
| Domain | 2 planning allowance |
| Static frontend hosting | 0 |
| **Estimated regular-use total** | **153–193** |
| Optional seven-day PITR | **+100** |
| Optional Medium compute, if measured peaks require it | **+45** |

Reserve $200/month normally or $300 with PITR. At an assumed planning exchange rate of UGX4,000/US$, those are UGX800,000 or UGX1.2 million monthly, and UGX9.6 or UGX14.4 million annually. This is not a live FX quote. The annual budget is conservative because fixed services continue all year while school content generation/upload rates may decline during holidays. [Auth email pricing](https://resend.com/pricing), [static hosting pricing](https://developers.cloudflare.com/pages/functions/pricing/)

Using R2 for all 500 GB of primary files could reduce the backend line to approximately $37 and the regular-use total to $129–169, with the table's traffic assumptions. That saving must justify the integration and operating effort. Unrestricted student AI, video hosting, SMS, payment gateway fees, premium support and unusually high traffic need separate costing.

**Implementation needed before making these promises**

- AI provider adapters and a working response contract; server-enforced school/teacher budgets, model permissions, token accounting, output/context limits, bounded retries/timeouts and cost alerts. These controls are not established in the current AI edge transport.
- Private resource-file lifecycle. The current library stores metadata/content and an optional file URL; that does not establish a complete protected file-upload, versioning and backup workflow for the planned resource collection.
- Error telemetry, external checks, operational exception jobs, backup automation and a tested recovery runbook.
- The previously identified school-size pagination/aggregate issue and Uganda curriculum/grade configuration.
- Usable staff/parent provisioning and recovery, validated school data import, deployment configuration and a bounded peak-load check.

Relevant source: [AI transport](../../supabase/functions/ai-teaching-assistant/index.ts), [resource metadata creation](../../src/modules/teaching/resourceLibraryService.ts), [photo upload sizing](../../src/modules/learning/photoUpload.ts).

**Commercial subscription structure**

For the school-facing product, a school subscription with parent access included, a clear AI allowance and fair storage limits is easier to use than individual parent subscriptions or raw-token bills. Express teacher allowances as understandable content-generation activities backed by measured token accounting. Include an exam-period top-up route and alerts before the school allowance is exhausted. Price the subscription to cover infrastructure, support, training and ongoing engineering; this operating estimate is not the sales price.

**Proposed school quote and onboarding estimate**

Use paid Gemini API inference through Supabase's server-side functions, with Cloudflare Pages hosting the frontend. DigitalOcean or another VPS is not required for the app or AI. Independent backup automation needs a hosted scheduled job; it does not require a dedicated model server. The school supplies its existing Internet and devices.

Allow approximately ten person-days for configuration, clean-data onboarding, verification, three group-training days and follow-ups. An explicitly assumed delivery labour rate of UGX350,000/day gives UGX3.5 million labour before travel/other overhead. This is a planning assumption, not a surveyed Uganda market rate. Quote **UGX5 million once** to cover delivery and contingency:

| School-facing onboarding charge | UGX |
|---|---:|
| School configuration, accounts and technical deployment | 1,500,000 |
| Import and reconcile clean pupil/staff/fee spreadsheets | 1,500,000 |
| Three group-training days for office, teachers and leadership | 1,500,000 |
| First-month go-live follow-up | 500,000 |
| **Total proposed one-time charge** | **5,000,000** |

This assumes school staff supply usable digital records and attend scheduled sessions. Paper scanning, significant record correction, distant travel and further onsite sessions require a separate quote. Product engineering still needed for Uganda curriculum, AI budgets, monitoring and backup automation is a separate product investment; it should not be represented as routine school configuration already completed.

My proposed first-school premium subscription is **UGX8,000 per active enrolled pupil per term**, invoiced against an agreed start-of-term count. At 1,120 pupils this is **UGX8.96 million/term**, **UGX26.88 million/year** across three terms, and **UGX31.88 million in the first year including onboarding**. Include parent/staff access, the scoped ready workflows, a defined teacher AI allowance, 500 GB file allowance, backups/monitoring and routine remote support through nominated school contacts. Additional AI, storage, SMS and new onsite training need agreed charges. Do not promise unfinished preview workflows or unrestricted AI.

For internal planning, UGX9.6–14.4 million annual infrastructure plus UGX4.8 million support/operator allowance leaves approximately UGX7.68–12.48 million yearly contribution at this price. This is before development, sales, administration and taxes; it is not net profit. Support is an assumed budget, not an unlimited support promise.

Local advertised alternatives are substantially cheaper: SwiftPlus lists UGX500–1,000/pupil/term and UGX500,000 setup; School Pilot lists UGX750,000/term for 1,001–1,300 pupils, including advertised onboarding/training. Their actual delivery quality, AI allowances and service levels have not been independently tested here. Therefore UGX8,000 is a premium cost-based proposal requiring buyer validation, not an established competitive market rate. If the school rejects that premium, measure actual usage and redesign shared costs/service scope before lowering the price. [SwiftPlus advertised prices](https://swiftplus.app/pricing), [School Pilot advertised prices](https://schoolpilot.org/pricing.php)

Payment processing charges arise from a bank, mobile-money operator or gateway moving funds. Recording an existing cash payment or bank deposit in SomaCampus does not itself create a gateway transaction fee. Integrating in-app collection would need separate provider terms, integration work and an explicit agreement about who pays those charges.
