# Future: fee payment promises and reminders

Status: noted for later (owner request, 18 October 2026). Nothing here is built. When it is, show promises due on the Money report and on the Overview's "Needs attention today" ([reports, later additions](reports-later.md)).

**Owner decisions (18 October 2026):**
- The office must agree every promise date.
- The first reminder goes 3 days before the date.
- A broken promise is reported to the parent and the bursar. A school with no bursar sends it to the admin instead.

## The idea

A parent often tells the school "I will pay the balance by the 30th". Today that promise lives in someone's head or a notebook. SomaCampus should record it, remind the parent before the date, and tell the office if the date passes without payment, so nobody has to remember to chase.

## What exists today to build on

- Each family's fee account and statement, and payments recorded with `record_fee_payment` (the parent sees the statement on their home page).
- The in-app bell for parents and staff, and daily automatic reminders: quiz "due tomorrow" reminders already run every day at 1 pm with `pg_cron`.
- The head's "Waiting for you" list on the School Cockpit.

## How it would work

1. **Recording a promise.** The office agrees the date with the parent (by phone, in person or by message) and records it: "Mrs Nakato will pay USh 775,000 by Friday 30 October". Parents can't set a date on their own. A promise has an amount, a date, who agreed it in the office and a short note. A family can have several, for example when paying in instalments. The parent sees the agreed date on their fee statement.
2. **Reminders to the parent,** all on the in-app bell, which is free:
   - 3 days before: "Reminder: you agreed to pay USh 775,000 to the school by Friday 30 October.";
   - on the day;
   - after the date has passed, if it hasn't been paid.
3. **When a promise is broken.** If the date passes and the payment isn't in:
   - **the parent** gets a polite notice that the agreed date has passed;
   - **the bursar** sees it under "Waiting for you" ("3 fee promises not kept"), with the family's phone number, so they can call or send a WhatsApp from their own phone and agree a new date.
   In a school with no bursar, the admin gets these instead.
4. **Promise kept.** When a payment is recorded that covers the amount, the promise is marked kept and reminders stop. A part payment keeps the promise open for the rest, or the office agrees a new date.
5. **A clear record** for the office and head: promises made, kept, late and broken, by family and by class. It shows who needs a conversation.

## Payment plans, discounts and bursaries (agreed 19 October 2026)

These were seen in other systems (SchoolCues, FACTS) and agreed by the owner.

- **Instalment plans.** A set of agreed dates for one family, for example "40% by week 2, the rest by week 6". Each date is a fee promise, so the same rules apply: the office agrees it, a reminder goes 3 days before, and a missed date goes to the parent and bursar (or the admin).
- **Standard plans per school.** The school can set ready-made plans (pay in full, two parts, three parts), and the office picks one for a family instead of typing dates.
- **Sibling discounts.** A rule set by each school, for example 10% off the second child and 15% off the third, applied automatically when fees are charged. The database already has `fee_adjustments` with a discount type.
- **Bursaries and scholarships.** The admin proposes the amount and the reason; the director or principal approves before it reaches the family's account. A second person checks every money change of this kind.
- **Late fees.** Optional and off by default. A school that wants them sets the amount and the grace period.
- **Payments from SchoolPay** (see [schoolpay-payments.md](schoolpay-payments.md)) mark a promise kept as soon as they are posted.

## Keep in mind

- **Polite and private.** Messages come from the school, in the school's name, never shaming. Pupils never see fee messages, and only the parent and finance staff see promises.
- **Plain English** with exact amounts and dates.
- **Archive, never delete.** A changed promise keeps its history ("moved from 30 October to 13 November").
- **Free first.** The bell costs nothing. SMS, automatic WhatsApp and email reminders come later, when the school pays for them (see [pupils-parents-and-notifications.md](pupils-parents-and-notifications.md)).
- **Phone pop-ups** arrive with the installable app, also planned in that note.

## Questions for the owner

- Should a long-overdue balance affect anything (for example, holding back the printed report card), or is that the school's own decision outside the system?
- Should the school be able to send a polite reminder to every family that owes, without a promise, in one click?
