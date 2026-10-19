# Future: fee payments from SchoolPay

Status: **top priority**, agreed with the owner on 19 October 2026. Nothing here is built.

## Why

The schools we are targeting already collect fees through SchoolPay: parents pay by MTN MoMo, Airtel Money, USSD or a bank, and the money goes to the school. Today the bursar then types each payment into the school's records again. SomaCampus should bring SchoolPay payments in and post them to the right pupil, so the fee pages, the parent's statement and the head's dashboard are always up to date.

We do not build our own payment system. Money never passes through SomaCampus, so we need no payment licence.

## How parents pay today (owner, 19 October 2026)

SchoolPay gives every pupil a **SchoolPay code**, and the school gives this code to the parents. A parent opens mobile money (or their bank app or banking agent) and chooses SchoolPay. They type the code, SchoolPay shows the child's name to confirm, and the parent pays. The payment appears straight away in the school's SchoolPay portal, which the bursar signs in to.

**Can SomaCampus get those payments as they happen? Yes.** SchoolPay's documentation includes a **webhook**:
- the school enters a web address (its SomaCampus address) in its own SchoolPay portal;
- SchoolPay then sends every successful payment there as it happens, signed with the school's API password.

Each message includes the child's SchoolPay code, so we match it to the pupil directly. This needs no separate approval from SchoolPay, because it is the school's own setting. It does need:
- the school to turn it on;
- the school's API password (so we can check signatures);
- an active SchoolPay subscription.

Each message is sent only once, so an hourly fetch of the day's payments catches anything missed (Route B below).

## What exists today

- Payments are recorded with `record_fee_payment`: receipt, channel, payer and allocation to charges, oldest first.
- The table `fee_payment_imports` exists for logging imported files (row count, matched, unmatched, duplicates). The **Payment Imports (preview)** page is only a placeholder.
- The head's dashboard already lists "bank payments not matched to a pupil" when an import has unmatched rows.

## What SchoolPay offers (public API page, read 19 October 2026)

Source: <https://www.schoolpay.co.ug/apidocumentation>

- **Payment lists.** Base address `https://schoolpay.co.ug/paymentapi`:
  - `GET /AndroidRS/SyncSchoolTransactions/{schoolCode}/{date}/{hash}` returns one day;
  - `GET /AndroidRS/SchoolRangeTransactions/{schoolCode}/{fromDate}/{toDate}/{hash}` returns up to 31 days;
  - dates are `YYYY-MM-DD`;
  - the hash is `MD5(schoolCode + date + apiPassword)`, uppercase in their samples (for a range, the date is `fromDate`).
- **Fields on each payment:**
  - `amount` (a string), `paymentDateAndTime` and `schoolpayReceiptNumber`;
  - `sourcePaymentChannel` ("MTN MobileMoney", "Airtel Money", bank) and `sourceChannelTransactionId`;
  - `sourceChannelTransDetail` (the payer's name) and `settlementBankCode`;
  - `studentName`, `studentPaymentCode` (10 digits) and `studentRegistrationNumber` (often empty);
  - `transactionCompletionStatus` ("Completed" is the only value shown).
- **Other fees** come in a separate list, `supplementaryFeePayments`, with `supplementaryFeeDescription`, `supplementaryFeeId` and `studentClass`.
- **Webhook.** The school turns it on in its own SchoolPay portal. SchoolPay then POSTs every successful payment as `{ signature, type: SCHOOL_FEES | OTHER_FEES, payment }`.
  - The signature is `SHA256(apiPassword + schoolpayReceiptNumber)`.
  - It is **sent once, with no retry**, and only while the school's SchoolPay subscription is active.
  - Their IP addresses are "provided upon request".
- **"Pay now" (ad hoc payments).**
  - Register: we give an amount and our own reference, and get a SchoolPay payment reference back.
  - Request: sends a mobile money prompt to a phone.
  - Check: confirms the payment, which also arrives by callback with `status: PAID`.
- **Not offered:**
  - adding or updating pupils;
  - looking up a pupil's payment code;
  - setting fees or balances;
  - a test account;
  - a programme for software companies;
  - how reversals appear, or error codes.
- **Terms:** the school keeps its pupils and fees in SchoolPay itself. Service data is confidential and can't be given to a third party without written consent.

## How it would work

There are two routes, plus a regular check:

- **Route B (automatic, with the webhook)** is the aim for every school that turns it on.
- **Route A, the bursar uploading SchoolPay's report,** is always available. It is the fallback for schools without the webhook, and for **every** school it is the regular **check** that what came in automatically matches SchoolPay's own record (owner, 19 October 2026: "these are money things").

### Route A: the bursar uploads SchoolPay's report

The bursar already signs in to the SchoolPay portal.

1. **Download.** They download the payments report for any period (a day, a week, a month) from SchoolPay, as Excel or CSV.
2. **Upload.** In SomaCampus, under **Fees → Import payments**, they upload it.
3. **Check.** SomaCampus reads the file and shows a check before saving anything:
   - **Matched:** pupil found, with the amount and receipt.
   - **Already recorded:** the same SchoolPay receipt number was recorded before. It is skipped, so uploading the same report twice is safe.
   - **Needs matching:** no pupil found. The bursar picks the pupil, and SomaCampus remembers that payment code for next time.
4. **Confirm.** The bursar confirms, and each payment is recorded through `record_fee_payment`, with the SchoolPay receipt number, channel and payer.
5. **Keep a copy.** The file and its summary are kept as a record in `fee_payment_imports`.

First step: **get a real SchoolPay report from a school** (with names hidden if needed), to learn the exact columns.

### Route B: automatic (the school turns on the webhook)

1. **Connect once.** The school enters its SchoolPay school code and API password in SomaCampus. The password is kept on the server only, never in the browser. The school then turns on the webhook in its SchoolPay portal, pointing at its SomaCampus address.
2. **Payments arrive two ways,** so none are missed:
   - the webhook within seconds;
   - an hourly fetch of the day's payments, to catch any webhook that was lost.

   Every payment is kept once, by `schoolpayReceiptNumber`.
3. Matching and recording are the same as Route A. Anything unmatched waits in "Payments to match" for the bursar.

### The weekly or monthly check (every school, even with the webhook)

Money matters, so automatic is not enough on its own. At the end of each week or month, the bursar downloads SchoolPay's report for that period and uploads it to SomaCampus. SomaCampus compares it, payment by payment (by SchoolPay receipt number), with the SchoolPay payments it already holds, and shows:

| Result | What it means | What the bursar can do |
|---|---|---|
| **Agrees** | In both, with the same amount, pupil and date. | Nothing; counted in the total. |
| **Missing in SomaCampus** | In SchoolPay's report but never arrived here (for example a webhook that was lost while the hourly fetch also failed). | Record it now in one step; it goes through the normal matching. |
| **Missing in SchoolPay's report** | Recorded here as a SchoolPay payment but not in the report. It could be a reversal, a payment in a different period, or a mistake. | Look into it. Mark it reversed (recorded as a reversal, never deleted) or explain it with a note. |
| **Different** | Same receipt, but the amount, pupil or date differs. | See both side by side; correct it with a correction entry, never by overwriting. |
| **Still to match** | In both, but not yet linked to a pupil. | Match it to the pupil. |

Then:
- **Totals side by side:** SchoolPay's total and SomaCampus's total for the period, by channel (MTN, Airtel, banks). The difference must be explained before the check can be marked done.
- **Signed off:** the bursar marks the period as checked ("Checked by Prossy Nalwoga on 31 October: 214 payments, USh 48,350,000, all agree"). The uploaded file and the result are kept as the record, as with payroll sign-off.
- **The head sees** when the last check was done ("SchoolPay payments last checked: week ending 31 October"). If a check is overdue, it appears under "Waiting for you".
- **Office payments are left out.** Cash or bank payments recorded at the office never went through SchoolPay, so they are not compared with SchoolPay's report.
- **Nothing changes by itself.** The check only shows differences. Every fix is a decision by the bursar, recorded with who made it and why.

### Matching a payment to a pupil (both routes)

1. By SchoolPay payment code, stored on each pupil. It comes from the school's SchoolPay pupil list, imported once (see [spreadsheet-import.md](spreadsheet-import.md)), or from the bursar matching a payment by hand.
2. Then by registration number. Schools should put the SomaCampus admission number (e.g. RAO-2026-0031) in SchoolPay's registration number field.
3. **Never by guessing from a name.** Anything uncertain waits for the bursar.

### After a payment is recorded

- **The parent** gets a bell notice: "We received USh 350,000 for Ethan. Thank you." Their fee statement updates.
- **Fee promises:** if the payment covers an agreed fee promise or instalment, it is marked kept and reminders stop (see [fee-payment-promises.md](fee-payment-promises.md)).
- **Other fees** (uniform, trips, etc.) go to that specific charge, not the oldest debt. This needs a small change, because `record_fee_payment` always allocates oldest first today.
- **The bursar** gets a daily summary: money in by channel (MTN, Airtel, bank), how much was matched and unmatched, and SchoolPay's settlement bank. It is used to check against the bank statement.
- **Reversals:** a reversed payment is recorded as a reversal, never deleted. We need to learn how SchoolPay shows these.

### Later: "Pay now" for parents

A **Pay now** button on the parent's fee statement:
- the parent enters the amount and their phone number;
- SchoolPay sends the mobile money prompt to the phone;
- the payment arrives and is posted automatically.

The money still goes straight to the school through SchoolPay. This only starts after SchoolPay confirms we may use ad hoc payments for school fees.

## Keep in mind

- **Server-side only.** The SchoolPay password and all calls stay in a server function. The browser never sees them.
- **Check every webhook's signature,** and accept only SchoolPay's IP addresses once they are provided.
- **Times have no time zone** in SchoolPay's data. Treat them as Kampala time.
- **Amounts are text** ("350000" or "150000.00"). Read them carefully and refuse anything odd rather than guess.
- **Each school has its own Supabase project,** so each has its own webhook address and settings.
- **SchoolPay sells its own school system** (SchoolPay ERP). Present SomaCampus as working *with* SchoolPay: schools keep SchoolPay for collecting money and use SomaCampus to run the school.

## To ask SchoolPay

- Is there a partner arrangement for software companies, so one integration can serve many schools?
- Is there a test school code and password?
- How are reversed or refunded payments shown in the API and the webhook?
- Can schools export their pupil list with payment codes? In what format?
- What are the webhook IP addresses?
- Can ad hoc payments ("Pay now") be used for school fees and linked to a pupil?
- What written consent do they need from a school before sharing its payment data with us?

## Order of work

1. Get a sample SchoolPay payments report and pupil list from a school.
2. Route A: upload, check, match and record, with the bursar's daily summary. Build it so the same upload also does the weekly or monthly check (compare, totals, sign-off).
3. Ask SchoolPay the questions above; then Route B (webhook plus hourly fetch).
4. "Pay now", if SchoolPay allows it.
