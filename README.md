<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/somacampus/svg/lockups/somacampus_horizontal_reversed.svg">
    <img src="public/brand/somacampus/svg/lockups/somacampus_horizontal_color.svg" alt="SomaCampus" width="300">
  </picture>
</h1>

<p align="center"><strong>More time with children. Less time on paperwork.</strong></p>

<p align="center">
  <a href="#try-the-phone-preview">Try the phone preview</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#contribute">Contribute</a> ·
  <a href="LICENSE">MIT licence</a>
</p>

SomaCampus is an open-source school management and learning platform for schools across Africa, starting with primary schools in Uganda.

Teachers take the register once. The school office uses it for attendance reports, and families can check their child’s attendance from home. Teachers can also ask AI to analyse pupils’ work and suggest what to try next. **Educators make the decisions.**

![Three phone screens with fictional school data. Lydia sees her Year 4 Science lesson and register, records what she taught and writes a note for home. Grace sees attendance, outstanding registers and requests awaiting approval.](docs/images/somacampus-school-day.png)

*The teacher’s day, a lesson record and the headteacher’s overview, shown with fictional school data.*

## One school morning

Lydia sends the Year 4 Blue register from her phone and starts teaching. Grace, the headteacher, sees that only Year 3 Green’s register is missing. She can follow up with one teacher.

After Science, Lydia can type, photograph her notes or record a voice note. Today she speaks, checks the transcript and saves it. She adds a separate note for families.

> Ask your child which part of a bean plant takes up water.

**If the signal drops** after Lydia loads her class, she can save the register and typed lesson notes on her phone. The app shows what’s waiting and retries when it’s open and connected. If the office has also taken the register, Lydia can review both versions.

## How AI helps

A pupil writes, “Roots hold the plant in the soil.” Based on Lydia’s summary, AI might suggest checking whether the pupil also knows how the plant takes up water. Lydia heard the child explain it aloud. She can set the suggestion aside. The AI observation carries no mark.

When Lydia plans next term, **Check my plan** compares her units with the school’s Cambridge learning goals. She reviews the wording of each suggested goal and chooses which ones to link.

## Running the school

| Who | What they can do |
| --- | --- |
| Teachers | Plan lessons, print worksheets, set homework and quizzes, record marks and prepare term reports. |
| Headteachers and administrators | Enrol pupils, organise classes and streams, publish timetables and review attendance, leave and supply requests. |
| Bursars | Record cash, bank and mobile money payments in Ugandan shillings, issue receipts and follow up on balances. |
| Staff and payroll teams | Staff request leave and view payslips. Authorised administrators manage payroll. |
| Parents | See attendance, homework, reports and fee balances. Message the class teacher or school office. |
| Pupils | Find work that’s due, take quizzes and review their answers. |

We’re preparing for a pilot covering kindergarten through Year 6. The [school onboarding checklist](docs/SCHOOL-ONBOARDING-CHECKLIST.md) explains what a school needs to get started.

## Try the phone preview

1. Open the [phone prototype](docs/future-plans/phone-app/prototype.html) on GitHub and select **Download raw file**.
2. Open the downloaded HTML file in a browser.
3. Choose **Teacher → Record lesson**, or try **Head**, **Parent** or **Pupil**.

The prototype uses fictional data and simulates recording. You don’t need an account, a database or an AI key.

## Run locally

SomaCampus uses React, TypeScript and Vite. The [phone screens](phone-app/src/) and [desktop modules](src/modules/) share a Supabase backend for authentication, PostgreSQL, file storage and [server functions](supabase/functions/).

Use **Node.js 22** and npm. On a fresh checkout, the example settings are enough to run the [automated checks](.github/workflows/verify.yml) and build.

```sh
git clone https://github.com/Jffkvn/somacampus.git
cd somacampus
npm ci
cp .env.example .env
npm run verify:all
npm run build
```

### Sign in with a test account

1. Use a Supabase development project with the [database migrations](supabase/migrations/) applied, a test school and a user assigned to a school role. Use fictional records.
2. In `.env`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for that project.
3. Run `npm run dev` and open the local URL Vite prints.

Photo and voice transcription need a connection and a configured [AI teaching assistant](supabase/functions/ai-teaching-assistant/). Keep provider keys and the Supabase service role key on the server. Anything prefixed with `VITE_` is visible in the browser.

## Contribute

Schools organise terms, classes and fees differently. The MIT licence lets schools and local developers adapt SomaCampus and share improvements.

- **Educators** can [describe a task that takes too long](https://github.com/Jffkvn/somacampus/issues/new). Tell us what you wanted to do, where you got stuck and how your school handles it today.
- **Testers** can try the [phone checklist](docs/verification/phone-app-step4-phone-tests.md) on a device teachers use, especially when the signal drops.
- **Developers** can start with tests for [offline registers](phone-app/test/staff-phone.test.tsx), [AI observations](src/test/ai-evidence-no-grading.test.ts) or [teacher approval of curriculum suggestions](src/test/plan-check-panel.test.tsx).

For signed-in development checks, use [private per-account credentials](docs/DEVELOPMENT-ACCOUNTS.md).

Include a regression test for bug fixes and run the checks above before opening a pull request. For database work, read the [performance guide](docs/architecture/database-speed.md). Access changes need a [before-and-after SQL check for each role](supabase/tests/teachers_read_own_pupils.sql). Live database checks run separately.

Keep pupil records, staff details, credentials and sensitive security reports out of public issues and pull requests.

## Licence

SomaCampus is released under the [MIT License](LICENSE).
