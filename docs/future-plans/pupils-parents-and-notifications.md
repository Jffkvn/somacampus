# Future: pupil and parent sign-ins, and notifications

Status: agreed with the owner on 18 October 2026. **Built locally on 18 October (branch `feat/pupil-parent-sign-ins`, not pushed):** pupil and parent sign-ins with slips, parent resets, "Start it with Amari", the pupil home, and bell notifications (quiz set, due tomorrow, marked). **Still future:** the installable app with phone pop-ups (free), then email, SMS and automatic WhatsApp (paid).

## Why

Online quizzes are homework for pupils from Year 3 (built: AI-made quizzes, marked instantly, answers with a short "why"). Pupils need a way to sign in, and parents need to see homework, marks and fees for their own children.

## 1. Sign-ins (first, when the school is onboarded)

Same idea as staff sign-ins (built 18 October): created inside SomaCampus, no email needed, a printed slip.

**Pupils (Year 3 and up)**
- The **class teacher** creates sign-ins for their whole class at once; the office and principal can too.
- Username: the **admission number** (for example GCC-1234). Password: a simple word and number (for example lion-47).
- **No forced change** for children; their password stays as given.
- One printed sheet of cut-out slips per class. The slip goes home; **parents take a photo of it or note it down**.
- The class teacher can reset a pupil's password in one tap. **Parents can also reset their own child's password** from their parent sign-in (no need to reach the school at night).
- A pupil sees only their own quizzes, marks and answers.

**Parents**
- Username: **phone number or email**.
- First password on a printed slip (or sent by the school by hand on WhatsApp, see 3); the parent **may set their own** at first sign-in.
- One sign-in covers all their children (siblings, different classes).
- Parents see, per child: homework due, quiz marks and answers, notes about their own child, and **fees** (already built: total charged, paid, balance, each charge with its due date, payment history with receipt numbers).
- Forgotten parent password: the office resets it (free). Self-service reset by email or SMS needs the paid channels in 4.

**Shared phones**
- From the parent's sign-in: **"Amari has a quiz. Start it with Amari."** The quiz is recorded as Amari's.
- If the parent signs out, the child uses their own pupil sign-in. Both work.

**Pupil home**
- A child-friendly page: big buttons, "My quizzes", "My marks", "Due soon", nothing else. Simple words a Year 3 child can read.
- The first thing a child sees when signing in is what is due (for example "Due soon: Adding fractions quiz, hand in by Friday"), with no notification needed.

## 2. Notifications: bell and phone pop-ups (free, built with the sign-ins)

When: a quiz or homework is set; the day before it is due if not done; when it is marked.
Who: **both the child and the parent**. With several children, every message starts with the child's first name ("Amari: new quiz 'Adding fractions', hand in by Friday."). Do not buzz the same phone twice for the same quiz.

| Channel | Cost | Notes |
|---|---|---|
| Bell inside SomaCampus | Free | Built (in-app notifications). |
| Phone pop-ups (web push) | Free | Needs the installable app (5) and the parent tapping "Allow notifications" once. Android works with SomaCampus closed; iPhone needs "Add to Home Screen", iOS 16.4+. The school explains this to parents in person. |

## 3. WhatsApp

- **Now, free, by hand:** a "Send on WhatsApp" button opens the teacher's or office's own WhatsApp with the message (or login slip) filled in. Also the school's free WhatsApp Business app with class broadcast lists (up to 256 parents who saved the school's number) or class groups.
- **Do not** use unofficial tools that drive WhatsApp Web automatically: against WhatsApp's terms, the number gets banned, and it carries children's details.
- **Automatic later (paid):** the official WhatsApp Business Platform. **Start Meta's paperwork early**, approval takes weeks: Meta business verification (company registration documents), a phone number used only for this, approved message templates. Meta charges per message by the recipient's country; Uganda is in the "Rest of Africa" row of Meta's rate card (rates change 1 October 2026). Sending directly through Meta avoids a middleman fee.

## 4. Email and SMS (when funds allow)

**Email** (password reset and notifications)
- Sent **from the school's own domain** (for example "Grace's Cambridge Centre <noreply@gracescambridge.ac.ug>"). The owner adds the domain settings for each school. Parents see the school, not SomaCampus.
- Email service: Resend (free 3,000 a month / 100 a day, one domain; about US$20/month for more) or Amazon SES (any number of domains, about US$0.10 per 1,000 emails). Confirm prices when building.
- The owner includes the domain and email cost in the school's price.

**SMS** (optional, for parents without smartphones, or reset codes)
- For example Africa's Talking or a Ugandan bulk SMS provider: roughly UGX 20–32 per SMS (third-party estimates, confirm before building).

## 5. Installable app

Full plan, with phone screens and a comparison with app-store apps: [Phone app](phone-app/README.md).

- "Add to Home Screen" app (a progressive web app): opens full screen, works on Android and iPhone, no app store, free. Needed for phone pop-ups (2). Good for demos.
- **Updated 20 October 2026:** the owner chose **SomaCampus branding** (name, owl icon, colours) for every school instead of each school's own name and logo. Each school still has its own Supabase project and its own hosted copy of the same code; its web address picks its database. See the phone app plan.
- Real app-store apps (Google US$25 once, Apple US$99 a year, more upkeep) only if parents ask later. Android apps can be installed from a website, but phones warn parents; iPhones cannot install apps from websites.

## 6. Running costs (for pricing)

- Supabase: one Pro account US$25/month includes the first school's database; each further school about US$10/month (Micro: 1 GB memory, 200 pooled connections, 8 GB database). Enough for a school of about 50 pupils (about 150 sign-ins, 20–40 people at once at busy times); AI and files do not use it. Larger schools or heavy use: the next size, Small (2 GB), about US$15/month, a one-click change. Watch memory and CPU per school in Supabase Reports. Daily backups kept 7 days. Testing can stay on the free plan (free projects pause after about a week unused: open it the day before a demo).
- Vercel: the free plan is for non-commercial use; a paid product needs Vercel Pro (about US$20/month).
- Message volume for a 50-pupil school (about 80 parents, about 4 messages each a month): about 320 messages a month. Email fits the free tier; SMS roughly UGX 8,000–10,000 a month; WhatsApp to be worked out from Meta's "Rest of Africa" utility rate.

## Order when building

Free, at onboarding:
1. Pupil and parent sign-ins with slips; parents reset their children's passwords; "Start it with Amari"; "Send on WhatsApp".
2. Child-friendly pupil home showing what is due.
3. Installable school-branded app, bell notifications and phone pop-ups to child and parent.

Paid, when funds allow:
4. Email from the school's domain (password reset and notifications).
5. Automatic WhatsApp after Meta approval; SMS if the school wants it.
