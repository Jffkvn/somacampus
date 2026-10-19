# Future: pricing

Status: brainstorm with the owner, 19 October 2026. Nothing decided on amounts.

## Owner's position

- One simple price, with no setup fee.
- **At least one term paid upfront**, or a higher price for paying monthly.

## Why per term

- Ugandan schools budget and collect money by term, so a termly bill matches how they think.
- Each school runs on its own Supabase project, which costs money every month whether or not the school has paid. Paying upfront protects against unpaid months.

## A possible shape

| Option | How it works |
|---|---|
| **Per term (standard)** | Paid upfront, due by week 3–4 of term, after the school's own fee collection has started. |
| **Whole year (3 terms)** | Paid upfront, with a small discount. |
| **Monthly** | For schools that insist; about 15–20% more than the termly price. |

- **The amount:** a price per pupil per term, with a minimum per school, so a very small school still covers its hosting.
- **Included:** everything in SomaCampus, the in-app notifications, the parent and pupil sign-ins, and a fair amount of AI use.
- **Paid extras on top:** SMS and automatic WhatsApp messages, email from the school's own domain (the owner sets up the DNS), and heavy AI use beyond the fair amount.
- **Trial:** the RAO School demo, then a short trial on the school's own data. The first term is paid before the school goes live.

## What other systems charge (for reference, October 2026)

- **SchoolCues** (USA, small private schools): from $75 a month, with no setup, training or support fees.
- **aSc TimeTables:** an unlimited free trial in which printouts are watermarked and export is blocked until the school pays.
- **Arbor** (UK): roughly £1,500 to £25,000 a year depending on the school.
- **SchoolPay:** schools pay a subscription to SchoolPay, and parents pay the mobile money or bank charges.

## Questions for later

- The per-pupil amount and the minimum per school.
- Whether onboarding (importing the school's spreadsheets, training staff) is included in the first term or charged once.
- What happens when a term isn't paid: read-only access, with no new records, until payment?
