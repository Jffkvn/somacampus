# Future: a phone app for parents, pupils and teachers

Status: researched on 19 October 2026 for the owner's question "can SomaCampus have a phone app with the same features and the same database?". The look, the branding and where things sit on screen were then agreed with the owner the same day, from a clickable prototype (see [How it should look](#how-it-should-look-agreed-19-october-2026)). **Steps 1 to 3 are built and in `main`** (installable app, parent and pupil phone screens, phone pop-ups; [PR #62](https://github.com/Jffkvn/somacampus/pull/62), 23 October 2026). Steps 4 and 5 are still to do. **Short answer: yes.** Start with an installable web app (a PWA) built from the app we already have. It is free, needs no app store, and works with each school's own database. App-store apps can come later if schools ask.

**It is the same app, with every module.** The phone app is SomaCampus itself on a phone, not a smaller product. Every module comes with it. The work is giving each screen a good phone layout (see [Every module on the phone](#every-module-on-the-phone)).

## Why

Most parents and many teachers will use SomaCampus on a phone, not a computer. Parents check fees, homework and marks in the evening. Pupils do quizzes on a parent's phone. Teachers take the register and record lessons between classes. Today they open a website in the browser. An app icon on the phone, phone-sized screens and phone pop-ups would make this feel like a real app.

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
- Icons for installing are already in `public/` (192, 512, maskable and Apple 180 px). They show the SomaCampus owl, which is what the app will use.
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
| Name and logo | SomaCampus name, owl icon and colours for every school (owner's choice, 19 October). Each school's own hosted copy is installed from that school's web address, which already picks its database. | Each school's store app is built from that school's copy. | Same as (b). |
| One listing or many | Nothing to list. Each school's hosted copy is its own installable app. | Apple rule 4.2.6: a per-school app must be published from **the school's own Apple developer account** (an organisation account needs a D-U-N-S number). | Same as (b). |
| How updates reach people | On next open, the same as the website today. | Web code: through the website or a live-update service. Native changes: a new store release and review. | A store release, or an Expo update for small changes. |

**A middle step for Android only.** A PWA can also go into the Google Play Store as a thin wrapper (a "Trusted Web Activity", made with Google's Bubblewrap or Microsoft's PWABuilder). It costs US$25 once. The app is still the school's website, so it updates instantly. It needs a small file on the school's site that proves the site and the app belong together. Use it only if a school specifically wants "an app in the Play Store".

### How the app finds the right school's database

**Each school has its own Supabase project and its own hosted copy of the same code** (owner, 20 October). That is how SomaCampus already works (onboarding checklist, step 7).
- Each school's copy has its own web address, with that school's database address built in. The address is what the parent or teacher installs, so the installed app always opens the right school. No school code and no lookup are needed, and no list of schools exists anywhere.
- Every copy looks the same: SomaCampus name, owl icon and colours. The sign-in slip carries the school's web address and a QR code.
- Updates: the same code is published to every school's copy. Each copy updates on its own, and each school's database gets the same migrations, checked live per school.
- The prototype showed a school-code box at sign-in. **It is not needed:** each school's copy, web or store, already knows its own database.

## Recommendation: an installable web app, in four steps

One codebase, one set of features, one database per school. Phones get **phone layouts of the same pages**, not a second app.

**Step 1. Installable SomaCampus app (free, about 1–2 weeks)**
- Add an app manifest and a service worker (for example with `vite-plugin-pwa`), with the SomaCampus name, owl icon and colours, the same for every school.
- Add the install details to each school's copy at onboarding (it is the same code, so nothing per school except its web address). Put the web address and a QR code on sign-in slips.
- Add an "Add SomaCampus to your home screen" card for parents and staff. It shows Android's one-tap install, and the three iPhone steps with pictures (Share → Add to Home Screen → open from the icon).
- **Split the download** so that parents and pupils load only their own pages. Payroll, the timetable builder and other staff pages load only when someone opens them. This is the biggest saving on mobile data.
- When there is no connection, show "You're offline" clearly. Never show old figures as if they were current: fee balances show "as of 7:40 pm".
- When a new version is ready, show "A new version is ready, tap to refresh", so no one is left on an old version.

**Step 2. Phone screens for parents and pupils**
- A **phone frame**: no side menu, no academic-year chip, no ⌘K. The bottom bar and the alerts bell follow the [same-place rules](#same-place-on-every-screen), and a child switcher sits near the top for siblings.
- Parent and pupil screens as in the prototype (see [Screens for each user](#screens-for-each-user)).

**Step 3. Phone pop-ups (free)**
- Parents and pupils tap "Allow notifications" once. Their phone's subscription is stored per person, and only that person can see or delete it.
- Add a `push` channel to `notification_deliveries`. The same event that puts a notice in the bell sends the pop-up, from a Supabase server function, using free web-push keys. Keep the existing rule: one buzz per phone per quiz, with the child's first name first.
- Pop-ups stay short and carry no private details ("Amari: new quiz due Friday"). The details are shown after the parent opens the app.

**Step 4. Teacher and head screens**
- Teachers: Today, the morning register (one pupil per row, big present/absent buttons) and "Record lesson" (voice or photo).
- Registers and lesson notes **save on the phone first if there is no signal**, labelled "Saved on this phone, will send when online". They are sent when the signal returns, and the server still decides whether to accept them. Nothing is shown as "Saved" until the server has accepted it. See [Working without signal](#working-without-signal-register-and-lesson-notes-only) for the rules.
- Quizzes need a connection to start and to hand in (owner, 20 October: a child might forget to send a quiz done offline).
- Head: "Waiting for you" as cards with Approve and Decline, plus a short dashboard. Long tables become cards on phones.

**Step 5. Every other module**
- Give the rest of the modules their phone layouts, group by group (see [Every module on the phone](#every-module-on-the-phone)).

**Database additions come with the step that needs them,** never ahead of it. Each is small and only adds:
- Step 1 (installable app, smaller download, offline messages): none.
- Step 3 (phone pop-ups): a table for each phone that allowed notifications, and "push" added to the notification channels.
- Step 4 (register and lesson notes without signal): an ID and a "tapped at" time on each saved item, so a resend is saved once and the server can say "already taken by the office".
- Optional, school news pictures: one extra field on announcements, using the existing file storage.
Each is applied to the school's live database and checked there before the step counts as done.

**Alongside, published only when a school asks:** Android and iPhone store versions with Capacitor, built and tested on our own phones from the start (see [Store apps, ready before a school asks](#store-apps-ready-before-a-school-asks)). A separate React Native app is not recommended: it splits the work in two, and features would drift apart.

### Keeping one codebase and one set of features

- The same routes, the same services (`src/modules/*/*Service.ts`), the same RLS and server functions. A phone frame is chosen by role and screen width. Pages are made responsive, not copied.
- Every feature can be reached on a phone. Computer-heavy pages (payroll, timetable builder, imports) say "Easier on a computer", but still open.
- Add phone-size checks (375 × 812) to the browser tests for every page in steps 2 and 4. Following the honest-testing rule, test pop-ups on a real Android phone and a real iPhone before calling them done.

## How it should look (agreed 19 October 2026)

The owner tried a clickable prototype on 19 October and agreed the direction below. The prototype is a private link (the owner shares it from the page's Share menu): <https://claude.ai/artifact/2gZVnhjL3xvkw8Ln1ukNEj>. A copy is kept beside this note as [prototype.html](prototype.html); open it in a browser. It is one page with example people. It is not connected to any database and is not app code.

### The feel

- **A modern app, not a website squeezed onto a phone.** The owner judged the first plain version "too basic" and asked for an iPhone/macOS-like smoothness.
- **SomaCampus branding throughout:** the name, the owl and the brand colours (teal, mint, coral, sun yellow, dark ink). No school name appears in the app itself.
- **The owl is the mascot.** On the opening screen it pops in and flies up to the sign-in page. It blinks, its spark twinkles, it cheers when a pupil gets an answer right and frowns a little when they don't. It also appears on "All done" screens.
- **Smooth movement:** new screens slide in from the right while the old one eases back; large page titles shrink into a see-through top bar as you scroll; buttons shrink slightly when pressed; panels rise from the bottom and close with a pull down; numbers count up and rings fill when a screen opens. Android phones give a tiny vibration on taps. Everything respects the phone's "reduce motion" setting.
- **Short confirmations** ("Register sent · 24 present") appear in a small pill at the top of the screen, like the iPhone's Dynamic Island.
- **Ideas taken from other school apps the owner shared:** colourful subject tiles and a month attendance calendar (School Desk); a friendly mascot on the opening and sign-in screens; overview tiles and a "Quick access" grid of icons (TechMinds).

### Same place on every screen

Each screen can look its own way, but the basic actions always sit in the same place for every user, the way social media apps do it:

| What | Where |
|---|---|
| Back | Top left |
| Alerts (bell with a count) | Top right, on every main screen |
| Home | First tab, bottom left |
| Me (profile, notifications, password, **Sign out**) | Last tab, bottom right |
| The main button (Sign in, Save register, Next, Save lesson) | At the bottom of the screen |

Bottom tabs: **parents** Home, Homework, Fees, Me; **pupils** Home, Marks, Me; **teachers** Today, Homework, Me; **the head** Today, Waiting, Me. The bar floats at the bottom, and the selected tab shows its name. Alerts open from the bell, not from a tab.

### Screens for each user

- **Sign-in:** the owl on teal, then **one box for everyone**: "Phone, admission number or email", a password with show/hide, and Sign in. No Parent / Pupil / Staff choice (owner, 20 October): the account decides. A phone number opens the parent's app, an admission number the pupil's, an email the staff member's (the app already reads sign-ins this way). Forgotten password: the office resets it; parents can reset their child's.
- **Parent:** "Good morning, Grace"; **school news first** (drawn pictures for events such as sports day and visiting day); the child switcher; today's status ("Amari is in school, arrived 7:41") with the term's attendance ring; tiles for homework due, fee balance, latest mark and messaging the class teacher; "Due soon" subject cards with "Start it with Amari"; a Quick access grid (homework, marks, attendance, fees, report card, timetable, calendar, messages); and the "Add SomaCampus to your home screen" card. Inside: an attendance month calendar (present, late, absent), marks with bars, the report card, today's timetable, the school calendar, messages with the class teacher, and fees (balance, charges, payments received with receipt numbers).
- **Pupil:** the owl greets them in a speech bubble; stars this term; big colourful cards for what is due; the quiz shows one question at a time with large A/B/C answers, then a panel rises with the owl and the reason; confetti and stars at the end.
- **Teacher:** "Slide to clock in"; a card for the lesson happening now (time used, what is next); quick buttons for register, record lesson, homework and alerts; the morning register (everyone starts present, one tap for P, A or L per pupil, totals at the top, Save at the bottom); the day's lessons on a timeline with "Note needed" where a record is missing; record lesson (how it went, a voice note with a live sound wave, a photo of notes, or typed words); homework with rings showing how many have finished.
- **Head:** what is waiting; rings for pupils in, lessons recorded and fees received; a bar chart of the last six days' attendance; requests that can be **swiped right to approve or left to decline** (the buttons still work), with a reason asked for every decline.
- **No signal:** a yellow strip says "No signal · showing what loaded at 10:05". Registers, lesson records, clock-ins and messages say "Saved on this phone" and send themselves when the signal returns. Quizzes, approvals and declines need a connection and say so.

### Every module on the phone

Every module comes with the phone app. Screens get one of three levels of design:

1. **Designed for the phone first** (what the prototype shows): the parent's home, homework and quizzes, fees and receipts, attendance, marks, report cards, messages and alerts; the pupil's home, quizzes and marks; the teacher's Today, clock-in, morning register, lesson records and homework; the head's dashboard and approvals.
2. **Work well on a phone once tidied up** (cards instead of wide tables, the same bars): pupil and staff directories and records, announcements, the school calendar, the timetable view, activities, cover lessons, My HR (leave, advances, payslips), exam marks by photo, stock requests and online lessons.
3. **Open on a phone, easier on a computer** (fully usable, with a short "easier on a computer" note): payroll runs, fee set-up and imports, the timetable builder, schemes of work and the curriculum, making quizzes, admissions, expenses, the audit log and school set-up.

New modules from the other future plans (SchoolPay payments, fee payment promises, who may collect a child, the library) get a phone layout when they are built, following the same rules.

## Owner's decisions, 20 October 2026

- **Build from `main`.** `main` is the real app. The RAO School demo stays on its own branch (`demo/rao-school`) for showcasing and is not built on.
- **Build and test on this computer first; host later.** No domain is bought yet. (A paid Vercel plan and the app's web address come when it goes live.)
- **We are building a template for one standalone school** (owner, 20 October). SomaCampus is built and tested for one school. When another school joins, everything is copied from this master: the code, a new Supabase project, its own hosting. There is no link between schools, so nothing in the app looks up or lists schools. For local testing, one copy on this computer and one free test database are enough.
- **Working without signal: the morning register and lesson notes, both.** Quizzes need a connection.
- **About 10–15 of 50 pilot parents use iPhones** (20–30%). The "Add SomaCampus to your home screen" help matters: pictures in the app, and a demonstration at a parents' meeting.
- **Vercel's free plan for now.** Each school's copy is its own free Vercel project. Vercel's free plan is meant for non-commercial use, so check its terms again before schools start paying (see Keep in mind).
- **Two test phones are available:** a low-cost Android phone and an iPhone.
- **One sign-in box for everyone** (see [Screens for each user](#screens-for-each-user)).
- **Get the store apps ready before any school asks** (see below), so that if a school asks, we only pay, submit and publish.

### Testing on phones while building locally

- On the computer, `localhost` is enough for the installable app and its offline part.
- A phone on the same Wi-Fi cannot install the app from a plain `http://` address, because browsers only allow installing and pop-ups on secure (`https://`) addresses. Use either a development certificate (the phone shows a warning once) or a free tunnel that gives a temporary `https://` address (for example Cloudflare's free quick tunnel). No hosting costs.

### Store apps, ready before a school asks

The plan is still: installable web app first. Alongside it, keep store versions built and tested, so that publishing is only a matter of paying and submitting.
- **One wrapper for both:** Capacitor, kept in the same repository, so Android and iPhone builds come from the same code. It adds native pop-ups and camera, which also helps with Apple's rule against apps that are "just a website".
- **Android, free for testing:** build the app file (APK) and install it on test phones by allowing "Install unknown apps" for the browser or file manager. No Google account fee is needed for this. Phones will warn that the app is from an unknown source; that is expected for testing.
- **iPhone, free for testing:** this Mac with Xcode can install the app on our own iPhone using a free Apple ID. Apps installed this way stop opening after 7 days and need reinstalling. Sharing with other testers (TestFlight) and publishing need the paid Apple Developer Program (US$99 a year).
- **Start the slow paperwork early:** an organisation account on Google Play (US$25 once) and Apple (US$99 a year) both need a free D-U-N-S number for the company, which can take a few weeks. A Google organisation account also skips the "12 testers for 14 days" rule that new personal accounts have.
- **Which database a store app opens:** each school's store app is built from that school's copy, so it opens that school's database. There is no shared SomaCampus listing across schools.
- **When a school asks:** pay for the account (if not already), submit, and wait for review (Apple usually takes a few days).

### Working without signal (register and lesson notes only)

It works, but it has real challenges. Each one needs a clear rule:
1. **Two people record the same register.** A teacher takes the register offline while the office records it online. Rule: the server keeps the first one it receives and tells the second person "Already taken by the office at 8:10", showing both so the right one can be kept.
2. **Things never sent.** The phone dies, the app is cleared, or the teacher signs out with items still waiting. Rule: show a clear "2 waiting to send" count; warn before signing out ("2 things are not sent yet"); remind the teacher after a few hours.
3. **iPhones only send while the app is open.** Android can finish sending in the background; an iPhone sends when the teacher next opens SomaCampus. The reminder above covers this.
4. **The server can still say no.** If a class or timetable changed while the phone was offline, the server rejects the item and the phone shows why ("Not accepted: this lesson was cancelled"). The teacher fixes it; nothing is lost silently.
5. **Wrong time on the phone.** Keep the time the teacher tapped and the time the server received it, and flag big differences for the office (as clock-ins already do).
6. **Large voice notes and photos.** Recordings stay small (32 kbit/s); photos are shrunk before saving; the phone holds a limited amount and says when it is full.
7. **More testing.** Every offline step is tested with the phone in aeroplane mode, on Android and iPhone, before it is called done.

## Where the phone app lives (owner, 20 October 2026)

The phone app has its own folders, but stays one app with one set of features.
- **Plans and the prototype:** this folder, `docs/future-plans/phone-app/`.
- **Phone-only code:** a `phone-app/` folder at the top of the repository, when building starts:
  - the phone frame (bottom tab bar, top bar with the bell, the same-place rules) and the phone layouts of screens;
  - install settings (app name, owl icons, colours) and the offline part (what is kept on the phone, the "waiting to send" list);
  - the store builds (Capacitor's `android/` and `ios/` projects), kept ready for testing on our own phones.
- **Shared, never copied:** pages' data, services (`src/modules/*/*Service.ts`), types, sign-in and the database stay where they are. `phone-app/` imports them. A rule for reviews: if something in `phone-app/` reads or writes data without going through a shared service, it is moved back to the shared code. This keeps every feature the same on phone and computer, and keeps the trust-gate checks covering the phone app too.
- **One build:** each school's hosted copy includes the phone layouts; a phone gets them automatically. The store apps wrap that same build.

## Keep in mind

- **iPhone pop-ups depend on parents installing the app.** Many won't, so the bell, and "Send on WhatsApp" by hand, stay important. Most phones in Uganda are Android, where pop-ups work well.
- **Shared phones.** A child often uses the parent's phone. The parent's view is not stored on the phone, signing out clears what the app saved, and pop-ups never show marks, fees or teachers' notes. Payroll and pay amounts are never stored on a phone.
- **Old phones and small storage.** Keep the download small (step 1) and the offline store small. Older browsers (such as Opera Mini or old Android browsers) may not install the app or show pop-ups. The website still works there.
- **Stale versions.** A service worker can keep an old version running after an update. The "new version ready" prompt and careful caching rules prevent this. Test after every release.
- **The same code everywhere.** Every school's copy must run the same version, and every school database must have the same migrations, checked live per school. When a new school is copied from the master, it starts on the latest version. A small checklist per release keeps existing schools in step.
- **Movement must stay light.** Cheap Android phones can stutter on heavy animation. Keep animations short, test on a low-cost Android phone, and follow the phone's "reduce motion" setting.
- **Offline saving must be honest.** The phone shows what is waiting to send. It never says "Saved" or "Submitted" before the server has accepted it. Quizzes are not done offline.
- **Vercel's free plan is for non-commercial use.** The owner is using it while building and testing (20 October). Before schools pay, check Vercel's terms; a paid product may need Vercel Pro (about US$20 a month, see the [notifications plan](../pupils-parents-and-notifications.md)). A PWA adds no extra cost either way.
- **Store apps cost upkeep, not just fees.** Every Android or iPhone version change can need a new release. Apple's per-school account rule also means paperwork for each school.

## Questions for the owner

Agreed on 19 October 2026: SomaCampus branding with no school name in the app, the owl as mascot, the smooth iPhone-like feel, the same-place rules, school news first on the parent's home, Sign out under Me for everyone, and every module included.

Agreed on 20 October 2026: see [Owner's decisions](#owners-decisions-20-october-2026).

Still open:
1. The web address pattern for schools' copies when they go live (for example `gcc.somacampus.app`, or the school's own domain).
2. If a school wants a store app: published under SomaCampus's developer accounts, or under the school's own (Apple's rule 4.2.6 may require the school's own account for an app made for one school)?
3. On shared phones, the prototype forgets everything on sign-out (safer, but slower on the next sign-in). Keep that?

## Sources (read 19 October 2026)

- iPhone web pop-ups, home-screen requirement and limits: [MagicBell guide](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide), [Pushpad](https://pushpad.xyz/blog/ios-special-requirements-for-web-push-notifications), [WebsCraft, 2026](https://webscraft.org/blog/pwa-pushspovischennya-na-ios-u-2026-scho-realno-pratsyuye?lang=en)
- Apple rule 4.2.6 on template apps: [TechCrunch](https://techcrunch.com/2017/12/20/apple-revises-its-controversial-guidelines-on-template-based-apps/), [GoodBarber](https://www.goodbarber.com/blog/app-store-4-2-6-rule-and-app-builders-a885/). Check Apple's current guidelines before building (b).
- Google Play: a new personal account needs 12 testers for 14 days before release (organisation accounts are exempt): [ExtendsClass](https://extendsclass.com/blog/google-plays-closed-testing-requirement-what-developers-need-to-know-in-2026), [Choicely](https://www.choicely.com/blog/google-play-12-tester-rule)
- Expo pricing: [expo.dev/pricing](https://expo.dev:443/pricing), [Expo plan docs](https://docs.expo.dev/billing/plans/)
- Apple fee waivers for schools (2020 country list): [AppleInsider](https://appleinsider.com/articles/20/02/03/apple-extends-developer-program-fee-waivers-to-8-countries)
