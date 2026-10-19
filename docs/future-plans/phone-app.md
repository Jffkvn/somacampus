# Future: a phone app for parents, pupils and teachers

Status: researched on 19 October 2026 for the owner's question "can SomaCampus have a phone app with the same features and the same database?". Nothing here is built. **Short answer: yes.** Start with an installable web app (a PWA) built from the app we already have. It is free, needs no app store, and works with each school's own database. App-store apps can come later if schools ask.

## Why

Most parents and many teachers will use SomaCampus on a phone, not a computer. Parents check fees, homework and marks in the evening. Pupils do quizzes on a parent's phone. Teachers take the register and record lessons between classes. Today they open a website in the browser. An app icon on the phone, phone-sized screens and phone pop-ups would make this feel like "the school's app".

## What exists today

**Screens**
- One React app for everyone: staff, parents and pupils. On a phone, the side menu turns into a drawer behind a menu button, and most cards stack into one column.
- **Teacher Today** is already phone-aware: large buttons (44 px tall, easy to tap), and timetable rows that stack on a narrow screen.
- **Parent home** and **pupil home** are single columns of cards, so they work on a phone. They still sit inside the staff frame, though: top bar, academic-year chip, side menu, and a ⌘K search that phones cannot use.
- **Fees** and **HR approvals** use wide tables that scroll sideways on a phone. The head's dashboard stacks into one column.
- Payroll, the timetable builder, fee set-up and imports are computer work and can stay that way.

**Camera and voice already work in the browser**
- A teacher can record a lesson note by voice. The recording is small (32 kbit/s), which suits mobile data.
- A teacher can photograph handwritten notes. On a phone, this opens the back camera directly.
- Pupils can photograph their work, and teachers can photograph exam mark sheets.

**Install and offline**
- No app manifest (the file that gives an installed app its name and icon) and no service worker (the part that lets an app open offline and receive pop-ups).
- Icons for installing are already in `public/` (192, 512, maskable and Apple 180 px), but they show SomaCampus, not the school.
- Nothing works offline. Every page needs a connection, and nothing is saved on the phone except the school's colours.
- **The whole app is a single download** of about 2.5 MB (about 630 KB compressed, measured on 19 October). A parent who only wants to see fees also downloads payroll, the timetable builder and every staff page. On Ugandan mobile data, this costs money and time.

**Schools, sign-ins and notifications**
- Each school has its own Supabase project. Each school also has its own Vercel copy of the site, with that school's database address built in (onboarding checklist, step 7). So **the web address already decides which school's database is used.**
- The school's colours and logo come from `schools.settings.branding` and `logo_url`. They apply after sign-in, and the phone remembers them for next time.
- Parents sign in with their phone number and pupils with their admission number. This already works on phones.
- Notifications: the in-app bell (`notification_events`, `notification_deliveries`) with pg_cron reminders. The delivery channels allowed today are `in_app`, `email`, `sms` and `whatsapp`. There is no `push` channel yet.

## Who would use it on a phone, and for what

| Who | Daily tasks on a phone |
|---|---|
| Parents | See each child's homework due, quiz marks and the "why" behind answers, attendance, notes from teachers, and the fee balance with receipts. Start a quiz with their child ("Start it with Amari"). Get pop-ups for new quizzes, the day before they are due, and when they are marked. |
| Pupils (Year 3+) | Pupil home: what is due, then do the quiz and see their marks. Usually on a parent's phone. |
| Teachers | Today: clock in, take the morning register, see the next lesson, then record the lesson by voice or photo. Set and mark homework. |
| Head | What is waiting for them (approvals: leave, advances, payroll sign-off, report cards), and the school dashboard (attendance today, fees collected, lessons recorded). |
| Bursar and admin | Mostly at a computer. On a phone they would only look things up, such as a family's balance or a pupil's details. |

## The three ways to build it

All three use the same Supabase database, the same sign-ins and the same access rules (RLS and the server functions). The database does not change. Only the app around it does.

| | (a) Installable web app (PWA) | (b) The same app inside a store wrapper (Capacitor) | (c) A separate phone app (React Native / Expo) |
|---|---|---|---|
| What it is | Today's app, plus a manifest, a service worker and phone layouts. Installed with "Add to Home Screen" or Chrome's "Install app". | The same React app packaged as a real Android and iPhone app. | New phone screens, rebuilt from scratch, that reuse our TypeScript services and types. |
| Cost to run | Free | Google US$25 once. Apple US$99 a year per developer account (Uganda was not on Apple's fee-waiver list when last reported). Optional live-update service. | Same store fees. Expo's free plan (30 builds a month) is enough at first. |
| Effort | Small. A few weeks for install, phone screens for parents and pupils, and pop-ups. | (a) plus a few weeks more: native set-up, store listings and screenshots, plus each store's review. | Large. About 70 pages to rebuild, then every new feature built twice. |
| Store review | None. | Google and Apple review the first release and every native update. Apple can reject an app that is "just a website" (guideline 4.2). | Same as (b). |
| Pop-ups on Android | Yes, even when SomaCampus is closed, once the parent taps "Allow". | Yes (Firebase, free). | Yes. |
| Pop-ups on iPhone | Only after "Add to Home Screen", on iOS 16.4 or newer, in Safari. Works, but less reliable than Android, and few parents find the step on their own. | Yes, like any app. | Yes. |
| Poor connections | The app opens offline. It can show what was last loaded and hold registers and lesson notes on the phone until there is a signal. | Same as (a). | Same, with more work. |
| Camera and voice | Already works. | Works, with native camera plugins if wanted. | Must be rebuilt. |
| School's name and logo | Each school's own web address gives its own installed app: the school's name, logo icon and colours. | A per-school store listing (the school's name and icon), or one shared "SomaCampus" app with the logo after sign-in. | Same as (b). |
| One listing or many | Nothing to list. Each school's site is its own app. | Apple rule 4.2.6: a per-school app must be published from **the school's own Apple developer account** (an organisation account needs a D-U-N-S number). One shared SomaCampus app avoids that, but parents see SomaCampus, not the school. | Same as (b). |
| How updates reach people | On next open, the same as the website today. | Web code: through the website or a live-update service. Native changes: a new store release and review. | A store release, or an Expo update for small changes. |

**A middle step for Android only.** A PWA can also go into the Google Play Store as a thin wrapper (a "Trusted Web Activity", made with Google's Bubblewrap or Microsoft's PWABuilder). It costs US$25 once. The app is still the school's website, so it updates instantly. It needs a small file on the school's site that proves the site and the app belong together. Use it only if a school specifically wants "an app in the Play Store".

### How the app finds the right school's database

- **Installable web app (recommended):** the school's web address is the school, for example `app.gracescambridge.ac.ug`. The sign-in slip carries the address and a QR code. Once installed, the icon always opens that school. Nothing new is needed, and no list of schools exists anywhere.
- **One shared store app (if ever):** at first opening, the parent types a school code from their slip (for example `GCC`). The app looks up that one code on our server and gets that school's database address and public key. The key is public by design, and RLS still protects the data. The lookup must answer one code at a time and never show a list of schools. The app then remembers the school. Signing out of the school, or "change school", clears everything.

## Recommendation: an installable web app, in four steps

One codebase, one set of features, one database per school. Phones get **phone layouts of the same pages**, not a second app.

**Step 1. Installable, school-branded app (free, about 1–2 weeks)**
- Add an app manifest and a service worker (for example with `vite-plugin-pwa`). Each school's copy of the site gets its own name, short name, colours and icons, made from the school's logo when we set the school up. Add this to the onboarding checklist.
- Add an "Install the app" card for parents and staff. It shows Android's one-tap install, and the three iPhone steps with pictures (Share → Add to Home Screen → open from the icon).
- **Split the download** so that parents and pupils load only their own pages. Payroll, the timetable builder and other staff pages load only when someone opens them. This is the biggest saving on mobile data.
- When there is no connection, show "You're offline" clearly. Never show old figures as if they were current: fee balances show "as of 7:40 pm".
- When a new version is ready, show "A new version is ready, tap to refresh", so no one is left on an old version.

**Step 2. Phone screens for parents and pupils**
- A **phone frame for families**: no side menu, no academic-year chip, no ⌘K. A bottom bar with Home, Homework, Fees and Notifications, and a child switcher at the top for siblings.
- Parent home becomes one card per child, in this order: what is due, latest marks, fee balance, then attendance.
- The pupil home and quiz player get big buttons and one question per screen.

**Step 3. Phone pop-ups (free)**
- Parents and pupils tap "Allow notifications" once. Their phone's subscription is stored per person, and only that person can see or delete it.
- Add a `push` channel to `notification_deliveries`. The same event that puts a notice in the bell sends the pop-up, from a Supabase server function, using free web-push keys. Keep the existing rule: one buzz per phone per quiz, with the child's first name first.
- Pop-ups stay short and carry no private details ("Amari: new quiz due Friday"). The details are shown after the parent opens the app.

**Step 4. Teacher and head screens**
- Teachers: Today, the morning register (one pupil per row, big present/absent buttons) and "Record lesson" (voice or photo).
- Registers and lesson notes **save on the phone first if there is no signal**, labelled "Saved on this phone, will send when online". They are sent when the signal returns, and the server still decides whether to accept them. Nothing is shown as "Saved" until the server has accepted it.
- Head: "Waiting for you" as cards with Approve and Decline, plus a short dashboard. Long tables become cards on phones.

**Later, only if schools ask:** a Play Store listing for Android (the thin wrapper above). An iPhone App Store app with Capacitor only if iPhone pop-ups prove unreliable for a school's parents. A separate React Native app is not recommended: it splits the work in two, and features would drift apart.

### Keeping one codebase and one set of features

- The same routes, the same services (`src/modules/*/*Service.ts`), the same RLS and server functions. A phone frame is chosen by role and screen width. Pages are made responsive, not copied.
- Every feature can be reached on a phone. Computer-heavy pages (payroll, timetable builder, imports) say "Easier on a computer", but still open.
- Add phone-size checks (375 × 812) to the browser tests for every page in steps 2 and 4. Following the honest-testing rule, test pop-ups on a real Android phone and a real iPhone before calling them done.

## Keep in mind

- **iPhone pop-ups depend on parents installing the app.** Many won't, so the bell, and "Send on WhatsApp" by hand, stay important. Most phones in Uganda are Android, where pop-ups work well.
- **Shared phones.** A child often uses the parent's phone. The parent's view is not stored on the phone, signing out clears what the app saved, and pop-ups never show marks, fees or teachers' notes. Payroll and pay amounts are never stored on a phone.
- **Old phones and small storage.** Keep the download small (step 1) and the offline store small. Older browsers (such as Opera Mini or old Android browsers) may not install the app or show pop-ups. The website still works there.
- **Stale versions.** A service worker can keep an old version running after an update. The "new version ready" prompt and careful caching rules prevent this. Test after every release.
- **Each school's web address.** The installed app's name and icon come from the school's own site. Each school needs its own address and its own icons, set up at onboarding. A wrong icon or name looks unprofessional.
- **Offline saving must be honest.** The phone shows what is waiting to send. It never says "Saved" or "Submitted" before the server has accepted it. Quiz answers are marked by the server when the phone is back online.
- **Vercel's free plan is for non-commercial use.** A paid product needs Vercel Pro (already noted in the [notifications plan](pupils-parents-and-notifications.md)). A PWA adds no extra cost to that.
- **Store apps cost upkeep, not just fees.** Every Android or iPhone version change can need a new release. Apple's per-school account rule also means paperwork for each school.

## Questions for the owner

1. Is it agreed to start with the installable web app, with no app stores, and add a Play Store listing only if a school asks?
2. What web address should each school have: the school's own (for example `app.gracescambridge.ac.ug`), or one under a SomaCampus domain (for example `gcc.somacampus.app`)? This becomes the installed app's home.
3. If a school ever wants a store app: its own listing in its own name (the school opens its own Apple and Google accounts), or one shared SomaCampus app with a school code?
4. Which teacher tasks must work with no signal: the morning register, lesson notes, or both? Should pupils be able to do a quiz offline and send it later?
5. Roughly how many parents at the pilot school use iPhones? This decides how much the iPhone install steps matter.
6. On shared phones, should the app forget everything on sign-out (safer, but slower on the next sign-in)?

## Sources (read 19 October 2026)

- iPhone web pop-ups, home-screen requirement and limits: [MagicBell guide](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide), [Pushpad](https://pushpad.xyz/blog/ios-special-requirements-for-web-push-notifications), [WebsCraft, 2026](https://webscraft.org/blog/pwa-pushspovischennya-na-ios-u-2026-scho-realno-pratsyuye?lang=en)
- Apple rule 4.2.6 on template apps: [TechCrunch](https://techcrunch.com/2017/12/20/apple-revises-its-controversial-guidelines-on-template-based-apps/), [GoodBarber](https://www.goodbarber.com/blog/app-store-4-2-6-rule-and-app-builders-a885/). Check Apple's current guidelines before building (b).
- Google Play: a new personal account needs 12 testers for 14 days before release (organisation accounts are exempt): [ExtendsClass](https://extendsclass.com/blog/google-plays-closed-testing-requirement-what-developers-need-to-know-in-2026), [Choicely](https://www.choicely.com/blog/google-play-12-tester-rule)
- Expo pricing: [expo.dev/pricing](https://expo.dev:443/pricing), [Expo plan docs](https://docs.expo.dev/billing/plans/)
- Apple fee waivers for schools (2020 country list): [AppleInsider](https://appleinsider.com/articles/20/02/03/apple-extends-developer-program-fee-waivers-to-8-countries)
