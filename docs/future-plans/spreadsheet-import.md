# Future: setting up a school from spreadsheets

Status: agreed with the owner on 19 October 2026. Nothing here is built.

## Why

Setup time is the biggest thing stopping a school from switching. Schools already keep their pupils, parents and balances in Excel, or in SchoolPay. Instead of typing 300 pupils by hand, the admin uploads a spreadsheet and the school is ready the same day.

## What exists today

- Pupils are added one at a time (Admit Student, or through Admissions).
- Staff are added one at a time (Hire Staff), with sign-ins created from the staff record.
- The RAO demo was built by a script, not by anything a school could use.

## How it would work

1. **Download a template** for each kind of import, with column names in plain English and one example row.
2. **Upload the filled file** (Excel or CSV).
3. **A check before anything is saved.** Every row is checked, and problems are shown in plain English:
   - "Row 14: no class given."
   - "Row 22: Year 7 is not a class at this school."
   - "Row 30: phone number 0772 12 looks incomplete."

   Rows that are fine and rows that need fixing are counted separately. The admin can fix the file and upload again, or import only the good rows.
4. **Import.** Pupils are matched by admission number, so uploading again **updates** instead of creating duplicates.
5. **A record** of each import: who, when, how many rows added, updated and skipped.

## What can be imported

| Import | Columns |
|---|---|
| **Pupils** | First name, last name, admission number, class (and stream), date of birth, gender. Optional: SchoolPay payment code. |
| **Parents** | Pupil's admission number, parent's name, relationship, phone, email. One row per parent; siblings are linked automatically. |
| **Opening balances** | Admission number and amount still owed from before. It is recorded as one "Balance brought forward" charge, so the history starts cleanly. |
| **SchoolPay pupil list** | The file the school downloads from SchoolPay, which gives each pupil's payment code (see [schoolpay-payments.md](schoolpay-payments.md)). |
| **Staff** | Name, role, phone, email, start date, contract type, subjects. |
| **Salaries** | Staff member, monthly salary, how they are paid (bank or mobile money), NSSF yes or no. |

## Keep in mind

- **Admission numbers.** A school that already has them keeps them. A school without them can let SomaCampus give numbers in its own format.
- **Phone numbers** are cleaned up, so 0772…, +256772… and 256772… all match. They become the parent's sign-in.
- **Nothing is deleted.** A pupil missing from a later file is listed for the admin to decide, never removed automatically.
- **Imports are done by the admin or head only,** and are logged.
- **Large files** (1,000+ rows) are checked and saved in batches so the page doesn't freeze.

## Questions for later

- Should we offer to do the first import for a school as part of onboarding, perhaps included in the first term's price?
- Do schools keep marks from past terms in Excel that they would want brought in, or do they start fresh?
