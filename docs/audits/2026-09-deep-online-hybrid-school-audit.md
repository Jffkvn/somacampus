# SomaCampus — Deep Online / Hybrid School Product Audit & Architectural Gap Analysis

> Historical assessment/plan from the original local checkout, preserved on 10 October 2026. The current learning implementation and reviewed release supersede its description of missing features. Start with [the project index](../PROJECT-SOURCE-OF-TRUTH.md) before using this document for new work.

**Document Version:** 1.0.0
**Date:** 22 September 2026
**Auditor:** Senior Product Architect & Systems Engineer
**Repository Target:** `https://github.com/Jffkvn/somacampus` (HEAD: `84b9ffe` on `main`)
**Scope:** Greenfield Online Learning Centre (Phase 9), Teaching Loop (Phases 1–6), Academic Model, Parent/Student Portals (Phase 8), and Live Video Architecture.

---

# 1. Executive Conclusion: The Unvarnished Truth

> **"If a real school decided tomorrow to run a serious online or hybrid school using SomaCampus, is what we have actually enough to operate the school end-to-end?"**

### **The Honest Verdict: NO. It is NOT enough to operate an online school.**

SomaCampus today is **NOT an Online School**, nor is it a true **Learning Management System (LMS)**.

What SomaCampus actually is today:
> **A high-integrity Physical School Management System (SMS) with an experimental "Sessional Tutoring / Booking Extension" attached.**

While the engineering standards of what has been built are exceptionally high (zero in-memory cheats, atomic PostgreSQL RPCs, RLS tenant isolation, fail-closed financial integrity, Cambridge curriculum grounding), the **functional product boundaries** reveal severe, fatal gaps for any institution attempting to educate students online:

1. **Students Cannot Submit Work Online (Zero Student Submission UI)**: While the backend table `student_submissions` exists and `assignmentService.updateSubmission` exists in code, there is **no student-facing submission interface in the entire application**. The student dashboard (`/student/home`) renders assignment titles as inert, unclickable text. There is no file upload widget, no text editor, and no submit button for a learner.
2. **Asynchronous Learning is Structurally Impossible (Database Constraint Lock)**: The database migration `20260915000002_online_academic_safe_origin.sql` enforces constraint `assignments_origin_check`:
   $$\text{CHECK } ((\text{online\_session\_id IS NULL AND class\_id IS NOT NULL}) \lor (\text{online\_session\_id IS NOT NULL}))$$
   This means **an online assignment CANNOT exist without a scheduled live video session (`online_sessions`)**. A teacher cannot publish a reading pack, weekly project, or independent study module to an online course or programme without fabricating a fake live video session.
3. **The "Virtual Classroom" is Literally a Hyperlink (`target="_blank"`)**: SomaCampus possesses zero native video, zero embedded classroom, zero live chat, zero whiteboard, zero breakout rooms, zero screen sharing, and zero automated attendance capture. "Joining a session" simply opens an external Zoom or Google Meet URL in a new browser tab.
4. **Students are Completely Disenfranchised from Communication**: The messaging module (`/communication/messages`) and announcements (`/communication/announcements`) are strictly role-gated to `teacher`, `admin`, `principal`, and `parent`. **Students have no inbox, cannot message their teachers, cannot participate in class discussions, and cannot view school announcements.**
5. **Assessments and Gradebooks Do Not Exist**: The routes `/teaching/quizzes` and `/teaching/worksheets` are hardcoded `ModulePlaceholder` stubs. There is no gradebook UI for teachers, students, or parents.
6. **No Course Structure or Syllabus Hierarchy**: An online school requires Courses/Subjects divided into Units, Weeks, and Modules. SomaCampus only has `online_programmes` (e.g. "Cambridge Online") and `online_offerings` (e.g. "Maths Tutoring"), which schedule isolated calendar slots. There is no concept of a self-paced curriculum path.

---

# 2. Defining What a REAL Online / Hybrid School Actually Is

To evaluate SomaCampus objectively, we must distinguish between five fundamentally different categories of software:

```mermaid
flowchart LR
    SMS[1. School Management System<br/>SIS / Fees / Payroll / HR]
    LMS[2. Learning Management System<br/>Modules / Quizzes / Gradebook]
    VC[3. Virtual Classroom<br/>Live Video / Chat / Whiteboard]
    CP[4. Course Platform<br/>Self-Paced Videos / Paywall]
    OS[5. Complete Online School<br/>Integrated Operation E2E]

    SMS -.-> OS
    LMS -.-> OS
    VC -.-> OS
    CP -.-> OS
```

| System Category | Primary Purpose | Real-World Benchmarks | Does SomaCampus Have It? |
|---|---|---|---|
| **School Management System (SMS/SIS)** | Identity, enrolments, fee billing, payroll, staff HR, physical timetables | PowerSchool, Veracross, JantaHR | **YES (90% complete & production-grade)** |
| **Learning Management System (LMS)** | Asynchronous modules, syllabus, file submissions, auto-marked quizzes, gradebook, rubrics | Canvas, Moodle, Google Classroom, Schoology | **NO (15% — fragmented stubs, no student submission UI)** |
| **Virtual Classroom** | Synchronous real-time video, audio, interactive whiteboard, breakout rooms, screen share, in-class polls | LiveKit, Zoom Video SDK, Engageli, Class Technologies | **NO (0% — external hyperlink launcher only)** |
| **Course Platform** | Pre-recorded video hosting, asynchronous progress tracking, drip content | Teachable, Kajabi, Coursera | **NO (0% — no video hosting or module progression)** |
| **Complete Online School** | A unified operational platform combining SMS + LMS + Virtual Classroom with a designated "Learning Coach" home workflow | Connections Academy (Pearson Connexus), K12 / Stride | **NO (Currently an SMS with a tutoring calendar)** |

### Benchmarking Real Online Schools: Connections Academy & K12/Stride
In our research of Pearson Online Classroom (Connexus) and K12/Stride:
1. **The Asynchronous Backbone**: Over 70% of an online student's learning is asynchronous. Students log in, view a daily **Pacing Guide**, complete structured readings and interactive lessons, upload assignments, and take mastery checks.
2. **LiveLesson® is Targeted & Synchronous**: Live video sessions are NOT all-day lectures. They are 30–45 minute targeted workshops, small-group interventions, or lab reviews. Crucially, every LiveLesson is automatically recorded and indexed back into the course pacing guide for asynchronous catch-up.
3. **The Learning Coach (Parent) Workflow**: In K–8 virtual schools, a parent acts as the designated **Learning Coach**. The parent portal is not a passive fee-viewing card; it is an active daily cockpit where parents log daily instructional hours, verify completed offline work, and sign off on attendance.
4. **Attendance = Logged Hours + Mastered Lessons**: In an online school, "attendance" is never a binary morning roll-call. It is a dual compliance metric: **Instructional Time Logged** (seat time) + **Course Pacing Progress** (lessons completed).

---

# 3. End-to-End Online School Lifecycle Audit

We trace a student attending SomaCampus as an online learner across the 9 lifecycle stages:

```mermaid
flowchart TD
    A[A. Enquiry & Admission] -->|Partial: Physical Form| B[B. Onboarding]
    B -->|Broken: No Orientation / Course Setup| C[C. Daily Learning]
    C -->|Partial: Sees Session Cards| D[D. Live Teaching]
    D -->|External: Zoom/Meet Link Only| E[E. Async Learning]
    E -->|FAILED: No Student Upload UI| F[F. Assessment]
    F -->|FAILED: Quizzes are Placeholders| G[G. Progress Monitoring]
    G -->|Partial: Teacher Only| H[H. Communication]
    H -->|FAILED: Students Banned from Messaging| I[I. Reporting]
    I -->|FAILED: No Gradebook / Report Cards| A
```

### Stage-by-Stage Trace:
- **A. Enquiry / Admission [PARTIAL]**: Admissions queue (`/admissions`) and wizard (`/students/new`) exist, but they are built entirely for a physical school (asking for class/stream assignment). `online_admissions.sql` has backend tables for enquiries and offers, but there is no public-facing application portal for online students.
- **B. Onboarding [MISSING]**: No student onboarding, no orientation module, no device/connectivity check, no Learning Coach setup.
- **C. Daily Learning [PARTIAL]**: Student logs into `/student/home`. They see "Up next" (next live session) and "Assignments due" (text list). But they cannot see course syllabi, lesson notes, or learning materials.
- **D. Live Teaching [EXTERNAL ONLY]**: Teacher and student click an external link. All teaching, screen sharing, chatting, and interaction happens outside SomaCampus on Zoom or Google Meet.
- **E. Independent / Asynchronous Learning [FATAL FAILURE]**: Student cannot download lesson packs, view multimedia content, or submit completed homework. The teacher cannot assign work without tying it to a live session.
- **F. Assessment [MISSING]**: Quizzes are a `ModulePlaceholder`. Formal exams, diagnostic tests, auto-graded multiple choice, and rubric evaluations do not exist.
- **G. Progress Monitoring [PARTIAL]**: Teachers can view student profiles and record qualitative observations. Parents see a high-level attendance percentage and fee balance. But there is no course completion progress bar (e.g. "Unit 3: 65% completed").
- **H. Communication / Support [FATAL FAILURE]**: Students have no access to the messaging module. If an online student is stuck on a math problem, they have zero ways to message their teacher within SomaCampus.
- **I. Completion / Reporting [MISSING]**: No termly report card generation, no academic transcripts, no gradebook exports.

---

# 4. Deep Audit: The Online Teacher Experience

Imagine hiring a full-time online teacher (e.g. based in Nairobi or Kampala) to teach Year 5 Cambridge Mathematics completely online via SomaCampus.

### What the Teacher Sees on Monday Morning:
1. They log in and land on `/teaching/online` (`OnlineDayPage.tsx`).
2. They see a timeline of their scheduled sessions for the day.
3. They click a session and enter `/teaching/online/:sessionId` (`OnlineSessionCockpitPage.tsx`).
4. **The Cockpit Offers**:
   - A button: **"Join session"** (opens their personal Zoom/Meet link in a new tab).
   - A button: **"Start session"** (sets status to `IN_PROGRESS`).
   - A participant roster with dropdowns to mark: `present`, `absent`, `late`, `partial`, `excused`.
   - An advisory AI panel suggesting warm-up questions and retrieving prior session notes.
   - A required text box: **"Completion note"** to mark the session `COMPLETED`.

### Can this teacher actually teach a complete online course from inside SomaCampus?
### **Verdict: NO.**

```mermaid
graph TD
    subgraph What Teacher CAN Do
        T1[View Day Schedule]
        T2[Click External Zoom Link]
        T3[Mark Participation Present/Absent]
        T4[Write Text Completion Note]
        T5[Create Session-Tied Assignment]
        T6[Manually Grade Submissions in Roster]
    end

    subgraph What Teacher CANNOT Do
        F1[Launch Native Video/Audio]
        F2[Share Screen or Whiteboard]
        F3[Upload PDF/Slides for Students]
        F4[Create Quizzes / Tests]
        F5[Receive Digital Files from Students]
        F6[Message Students Outside Class]
        F7[Maintain a Subject Gradebook]
        F8[Post Asynchronous Course Modules]
        F9[Host Office Hours / 1-on-1 Help]
        F10[Record Sessions & Share Replays]
    end
```

The teacher is forced to conduct **90% of their actual teaching job in external third-party tools**:
- Video, screen sharing, and whiteboard $\to$ **Zoom**
- File distribution, worksheets, and slide decks $\to$ **Google Drive / WhatsApp**
- Student homework collection $\to$ **Email / WhatsApp**
- Quizzes and tests $\to$ **Google Forms / Kahoot**
- Student questions and office hours $\to$ **WhatsApp / Telegram**

SomaCampus acts only as an administrative log where the teacher returns *after class* to record that the class happened and mark attendance.

---

# 5. Live Video & Virtual Classroom Architecture Investigation

The repository currently uses **Option A (External Link Model)**:
- `online_sessions.join_url` stores a plain string URL (`https://zoom.us/j/...` or `https://meet.google.com/...`).
- `onlineClassroomService.ts` contains regex parsers for Zoom/Meet/Teams links.
- `online_session_signals` stores joined/left events, but these must be manually triggered or pushed via webhooks.

### Architectural Evaluation of Video Options

| Criterion | Option A: External Link (Current) | Option B: Embedded Classroom (SDK/IFrame) | Option C: Native Classroom (WebRTC/LiveKit) |
|---|---|---|---|
| **What It Is** | Opens Zoom/Meet in external tab | Embeds Zoom Video SDK, Jitsi, or Daily.co inside SomaCampus UI | SomaCampus builds its own WebRTC media server using LiveKit |
| **Development Effort** | 0 days (Already built) | 3–4 weeks | 3–6 months |
| **Ongoing Cost** | Free (Schools pay Zoom directly) | \$0.004–\$0.009 per user/min (Zoom SDK) or server costs (Jitsi) | \$0.0015/min (LiveKit Cloud) or \$150/mo dedicated media server |
| **User Experience** | Fragmented; students leave the app; zero telemetry | Seamless; students stay inside SomaCampus; unified branding | Fully bespoke; total control over UI, widgets, and tools |
| **Attendance Telemetry** | 0% automated (Teacher must manually mark roster) | 100% automated (SDK emits join/leave/heartbeat events) | 100% automated (Server tracks exact connection duration) |
| **In-Class Tools (Chat, Whiteboard, Polls)** | Handled by external app; lost when session ends | Native SDK tools or custom React overlays | Custom built; saved directly into SomaCampus lesson evidence |
| **Recordings** | Stored in teacher's Zoom cloud; manual link pasting | Auto-saved to Supabase Storage / S3 via webhook | Auto-recorded via egress server; instantly linked to session |
| **African Connectivity Resilience** | **High** (Zoom/Meet have battle-tested UDP fallbacks & low-bitrate modes) | **Medium-High** (Zoom SDK inherits Zoom network; Jitsi struggles without heavy tuning) | **High** (LiveKit has excellent dynacast/simulcast, but requires expert tuning) |

### Concrete Architecture Recommendation for SomaCampus
> [!IMPORTANT]
> **Do NOT build a native WebRTC media server from scratch (Option C).**
> Building video infrastructure is a massive distraction from educational workflows and is disastrous on unstable mobile networks in East Africa.
>
> **The Optimal Strategy: Adopt a Hybrid of Option A & Option B:**
> 1. **Phase 1 (Immediate)**: Retain **Option A** as a zero-cost baseline, but automate Zoom/Google Meet link generation via OAuth/REST APIs rather than requiring teachers to manually paste links.
> 2. **Phase 2 (Target Architecture)**: Implement **Option B using the Zoom Video SDK or LiveKit React Components** embedded directly inside `OnlineSessionCockpitPage.tsx`.
>    - When a student or teacher opens the session, the video window renders *inside* the cockpit.
>    - The participant roster on the right updates in real-time as WebRTC peer connections open.
>    - Session recordings automatically dump to an S3/Supabase bucket via webhook upon session completion.

---

# 6. Asynchronous Learning Audit

In a viable online school, asynchronous learning is the primary vehicle of instruction. We tested the entire asynchronous path in SomaCampus:

### 1. Can a teacher publish an asynchronous assignment?
- **In Physical School**: YES. Teacher goes to `/teaching/assignments/new`, selects Class and Subject, sets instructions and due date, and publishes.
- **In Online School**: **NO, NOT WITHOUT A LIVE SESSION.**
  - Database constraint `assignments_origin_check` rejects any assignment where `class_id IS NULL` unless `online_session_id IS NOT NULL`.
  - There is no `online_offering_id` or `online_programme_id` column on `assignments`.
  - If a teacher wants to assign a 2-week reading project for "Year 5 English Online", they are forced to attach it to a specific 45-minute live session on the calendar.

### 2. Can a student view and download learning resources?
- **NO.**
- The `ResourceLibraryPage.tsx` (`/teaching/resources`) is restricted by role to `teacher`, `admin`, and `principal`.
- Students have **zero access** to the Resource Library.
- Assignments only have a plain text `instructions` field. There is no file attachment support (no PDFs, worksheets, or reading materials attached to an assignment).

### 3. Can a student upload their completed work?
- **FATAL GAP: NO.**
- On `/student/home`, the student sees:
  ```tsx
  <li key={a.submissionId} className="flex items-center justify-between gap-4 py-3">
    <div className="min-w-0">
      <p className="text-sm font-semibold text-slate-800 truncate">{a.title}</p>
      <p className="text-xs text-slate-400">{a.subject} • Due {a.dueDate}</p>
    </div>
    <StatusPill status={a.status} label={a.status} />
  </li>
  ```
- This text is unclickable. There is no modal, no detail page, no file upload button, and no text submission box.
- The service function `onlineAcademicService.submitSessionWork` exists in code, but **no UI component in the entire frontend calls it**.

### 4. How does the teacher receive work?
- In `AssignmentReviewPage.tsx`, the teacher sees a roster of students with a manual dropdown:
  - Work Type: `Physical Notebook`, `Written Sheet`, `Photo Reference`, `File / Document`.
  - Work Summary: `<input placeholder="e.g. Workbook Page 42, fraction diagrams" />`.
- **The teacher has to manually type what the student did.** This was designed for a physical classroom where the teacher walks around inspecting physical notebooks. It is completely broken for an online school where the student is sitting at home 50 kilometers away.

---

# 7. Assessment vs. Assignment Audit

| Assessment Capability | Mature Online School Expectation | SomaCampus Current State | Functional? |
|---|---|---|---|
| **Formative Assignments** | Weekly homework, reading reflections, practice tasks | Supported via `assignments` table, but teacher must manually record submission | **PARTIAL (Teacher-entry only)** |
| **Auto-Graded Quizzes** | Multiple-choice, fill-in-the-blank, instant scoring, question banks | Route `/teaching/quizzes` is a hardcoded `ModulePlaceholder` | **COMPLETELY MISSING** |
| **Diagnostic Assessments** | Baseline tests at start of term to identify learning gaps | Conceptual only in `domain.ts`; no test engine or UI | **COMPLETELY MISSING** |
| **Summative Exams** | Timed, locked assessment windows, proctoring/integrity checks | `session_type = 'assessment'` exists in enum, but has no exam engine | **COMPLETELY MISSING** |
| **Rubric-Based Scoring** | Multi-criteria rubrics (e.g. 4 criteria × 4 performance levels) | Schema supports rubrics in AI assignment drafts, but grading UI is a single raw `score` number | **PARTIAL (Drafting only, no rubric grading)** |
| **Gradebook** | Matrix of students × assignments/assessments, category weighting (e.g. Homework 20%, Tests 50%, Exam 30%), term averages | Zero gradebook UI in the application | **COMPLETELY MISSING** |
| **Report Card Integration** | Aggregates term grades into a printable/PDF report card with teacher remarks | Zero report card generation in the application | **COMPLETELY MISSING** |

### Two Direct Answers:
> **Could a teacher administer and assess a student's learning without ever conducting a live video lesson?**
> ### **NO.**
> Because online assignments cannot be created without an `online_session_id`, quizzes are unbuilt, and exams do not exist.

> **Could an online-only student complete an entire academic subject through asynchronous learning + assessments + teacher support?**
> ### **NO.**
> The student cannot access subject materials, cannot submit assignments, cannot take quizzes, and cannot view a gradebook.

---

# 8. Student Experience Audit

### The 10-Year-Old Online Student Persona:
A 10-year-old student (e.g. "Amari") logs into SomaCampus on a laptop or tablet at home.

```
+-----------------------------------------------------------------------+
|  Hi Amari!                                                            |
|  Your upcoming sessions, assignments and teacher feedback.            |
+-----------------------------------------------------------------------+
|  [UP NEXT]                                                            |
|  Year 5 Mathematics - Fractions                                       |
|  Today, 10:00 AM • Teacher Sarah                                      |
|  [ Join session ]  <-- Opens external Zoom tab                        |
+-----------------------------------------------------------------------+
|  [ COMING UP ]                                                        |
|  • Science Lab - Forces (Tomorrow, 11:00 AM)  [ Join ]                |
|  • English Literature (Thursday, 09:00 AM)    [ Join ]                |
+-----------------------------------------------------------------------+
|  [ ASSIGNMENTS DUE ]                                                  |
|  • Fractions Worksheet 3 • Due Tomorrow       [ PENDING ] (Unclickable)|
|  • Forces Reading • Due Friday                [ PENDING ] (Unclickable)|
+-----------------------------------------------------------------------+
|  [ RECENT FEEDBACK ]                                                  |
|  • Fractions Lesson: "Amari engaged well with fraction diagrams."     |
+-----------------------------------------------------------------------+
```

### Critical Student Questions & SomaCampus Answers:

| Student Question | Can Amari Answer This in SomaCampus? | Why / Why Not? |
|---|---|---|
| **What do I have today?** | **YES** | The "Up next" hero card and timeline clearly show today's scheduled sessions. |
| **Where do I join my live class?** | **YES** | The "Join session" button launches Zoom/Meet. |
| **What assignments do I have due?** | **PARTIAL** | She sees the titles and due dates, but **cannot click them to read full instructions or download materials**. |
| **How do I submit my homework?** | **NO** | There is no upload button, no text box, no camera capture, and no submit action. |
| **Where are my course books and slides?** | **NO** | There is no student course library or resource repository. |
| **What is my grade in Mathematics?** | **NO** | There is no gradebook, no percentage score, and no term progress tracker. |
| **What did I get on my test?** | **NO** | Quizzes and tests do not exist. |
| **How do I message my teacher for help?** | **NO** | Students are completely excluded from the messaging module. |
| **What if I missed a live class?** | **NO** | There are no recordings, no lesson replay links, and no missed-class catch-up flow. |

---

# 9. Parent / Learning Coach Experience Audit

In a primary/middle online school, the parent is the **Learning Coach** (Connections Academy benchmark). They provide daily structure, verify offline work, and keep the child on track.

### Does SomaCampus Support the Learning Coach Workflow?
### **Verdict: NO. It provides a passive financial/summary portal, not a Learning Coach cockpit.**

```mermaid
flowchart LR
    subgraph Real Online School: Learning Coach Cockpit
        LC1[View Daily Pacing Guide]
        LC2[Sign Off Completed Offline Hours]
        LC3[Verify Homework Before Submission]
        LC4[Direct Message with Teacher]
        LC5[Real-Time Gradebook & Missing Alerts]
    end

    subgraph SomaCampus Parent Portal Today
        SC1[Read-Only Fee Statement]
        SC2[Morning Attendance Percentage]
        SC3[Upcoming Online Session List]
        SC4[Unclickable Assignment List]
        SC5[AI 'Explain Simply' Button for Notes]
    end
```

### What is Missing for the Parent:
1. **Daily Checklist / Pacing Visibility**: Parents cannot see what their child is expected to complete today hour-by-hour.
2. **Attendance Sign-Off**: In virtual schools, parents verify instructional hours spent on independent learning. In SomaCampus, parents only passively view a percentage derived from physical roll-call or teacher-marked session clicks.
3. **Assignment Details & Rubrics**: Parents see assignment titles and status pills (`Pending`, `Submitted`, `Missing`), but cannot view the instructions or expected standards.
4. **Active Learning Interventions**: When a student struggles, the parent should receive an actionable notification (e.g. *"Amari struggled with equivalent fractions today; click here for a 10-minute home practice guide"*). The backend AI assistant generates this (`draftInterventionSuggestion`), but it is routed only to the teacher, never to the parent.

---

# 10. Online School Administration & Hybrid Transitions

### Can an Administrator Operate an Online School in SomaCampus Today?
- **Creating Programmes & Offerings**: YES. `CentreOpsPage.tsx` allows admins to create programmes (e.g. "Primary Cambridge Online") and offerings (e.g. "Year 5 Maths", format: `one_to_one`, `small_group`, `group`).
- **Slot Templates & Sessional Scheduling**: YES. Backend tables exist to generate recurring slot templates and book sessions.
- **Teacher Workload & Sessional Compensation**: YES. `online_teacher_engagements`, `online_teaching_assignments`, and `online_compensation_rules` track sessional pay and feed into the Phase 7 payroll engine.
- **Financial Monitoring**: YES. `centreOpsService.getProgrammeEconomics` calculates invoiced revenue vs. sessional teacher costs and computes gross contribution in UGX.

### The Fatal Flaw in Administration: Cohorts, Courses & Syllabi
An administrator cannot:
1. **Create an Academic Course**: There is no entity representing "Year 5 Cambridge Science" containing 36 weeks of curriculum content.
2. **Manage Student Cohorts**: Students are booked into individual session slots. There is no concept of a "Class of 2026 Online Cohort" that moves through an academic year together.
3. **Manage Capacity Across Asynchronous Courses**: Capacity is modeled only as `max_participants` in a live video room (e.g. 8 students in a Zoom call).

### The Hybrid Student Scenario:
> *Can a student attend physically on Monday/Wednesday and online on Tuesday/Thursday? Or take 3 subjects physically and 2 online?*

**Current State: CONFLICTED ARCHITECTURE.**
- The data model claims "Two Operations, One Academic Core."
- In practice, a physical student belongs to a `classes` row (e.g. "Primary 5 Blue") with a `streams` row and a weekly physical timetable.
- An online student belongs to `online_enrolments` with no class or stream.
- If a student is **hybrid**:
  - If they are enrolled in a physical class, they are expected on the daily morning roll-call (`attendance_sessions`). On the days they stay home to learn online, the morning register marks them `absent`, triggering truancy alerts!
  - The timetable solver (`timetableSolverService.ts`) calculates conflicts between physical periods and online sessions for teachers, but **not for students**.
  - There is no unified "Hybrid Learner" profile that treats on-site days and online days as a coherent schedule.

---

# 11. The Academic Model: "Two Operations, One Academic Core"

SomaCampus’s founding architectural premise was:
> **"Two Operations (Physical School & Online Learning Centre), One Academic Core."**

### Does This Principle Genuinely Work?
### **Verdict: PARTIALLY, but it is crippled by an artificial database constraint.**

```mermaid
classDiagram
    class AcademicCore {
        <<Shared Authority>>
        learning_objectives
        curriculum_frameworks
        subjects
        people
        students
        employees
    }

    class PhysicalOperation {
        classes
        streams
        timetable_entries
        attendance_sessions
        daily_rollcall
    }

    class OnlineOperation {
        online_programmes
        online_offerings
        online_sessions
        online_enrolments
        session_participants
    }

    class AcademicWork {
        assignments
        student_submissions
        teacher_observations
    }

    AcademicCore <-- PhysicalOperation
    AcademicCore <-- OnlineOperation
    PhysicalOperation --> AcademicWork : class_id
    OnlineOperation --> AcademicWork : online_session_id (FORCED)
```

### The Conceptual Inconsistency:
The shared tables `assignments` and `teacher_observations` were modified in Phase 9 to support both operations:
```sql
ALTER TABLE public.assignments
  ADD CONSTRAINT assignments_origin_check
  CHECK (
    (online_session_id IS NULL AND class_id IS NOT NULL)
    OR (online_session_id IS NOT NULL)
  );
```
**Why this breaks the academic core:**
- In the physical school, an assignment belongs to a **Class & Subject** (e.g. "Class 5B - Mathematics"). It does NOT require a specific timetable slot.
- In the online school, an assignment is forced to belong to a **Live Session** (`online_session_id`).
- This violates the principle of "One Academic Core." An assignment should belong to an **Academic Subject & Cohort/Enrolment**, regardless of delivery mode!
- By tying online assignments to a scheduled video call, SomaCampus accidentally made online education *subservient* to live video, destroying asynchronous learning.

---

# 12. Feature-by-Feature Comparison Matrix

The following matrix compares SomaCampus against mature online school systems (Connections Academy, Canvas LMS, K12/Stride):

| Domain | Capability | Mature Online School Expectation | SomaCampus Current State | Evidence in Repo | Gap Classification | Strategic Recommendation |
|---|---|---|---|---|---|---|
| **Operations** | Online Admissions | Public web application form with document upload & program selection | Internal wizard (`/students/new`) and reception queue (`/admissions`) | `admissionService.ts`, `AdmitStudentPage.tsx` | **Implemented but partial** | Add public-facing online application portal |
| **Operations** | Online Programmes & Offerings | Structured degree/grade programmes with specific course catalogues | `online_programmes` and `online_offerings` with delivery formats | `20260914000000_online_centre.sql`, `centreOpsService.ts` | **Fully implemented and usable** | Mature foundation; retain as-is |
| **Operations** | Sessional Scheduling & Capacity | Slot templates with recurring generation and conflict detection | `online_slot_templates`, `online_bookings`, conflict checking in service | `onlineBookingService.ts` | **Fully implemented and usable** | Mature foundation; retain as-is |
| **Teacher** | Online Teaching Day | Chronological timeline of live sessions and physical periods | Merged timeline on `/teaching/online` with context badges | `OnlineDayPage.tsx`, `onlineTeachingService.ts` | **Fully implemented and usable** | Excellent usability; retain as-is |
| **Teacher** | Live Session Cockpit | Single screen to launch class, view roster, track participation, take notes | `/teaching/online/:sessionId` with participation dropdowns & notes | `OnlineSessionCockpitPage.tsx` | **Fully implemented and usable** | Good shell; needs embedded video |
| **Teacher** | Course Authoring | Ability to organize a subject into weeks, units, lessons, and modules | **Completely missing.** No course/module tables or authoring UI | No course tables in schema | **Completely missing** | Build Course/Module hierarchy |
| **Teacher** | Resource Sharing | Ability to attach PDFs, slides, videos, and links to lessons/assignments | Resource library is text/cambridge-only; no file upload to assignments | `ResourceLibraryPage.tsx` | **Backend exists but UI/workflow incomplete** | Add file attachments to assignments via Supabase Storage |
| **Live Class** | Video & Audio | Multi-party interactive video and audio streaming | Plain hyperlink (`join_url`) opening external Zoom/Meet | `onlineClassroomService.ts`, `join_url` column | **Dependent on external service** | Embed Zoom Video SDK or LiveKit inside cockpit |
| **Live Class** | Interactive Whiteboard | Shared canvas for math, diagrams, and collaborative student work | **Completely missing.** Relies on external Zoom whiteboard | No whiteboard code | **Completely missing** | Integrate tldraw or excalidraw iframe/component |
| **Live Class** | In-Class Chat & Polls | Real-time text chat, Q&A, and live diagnostic polls | **Completely missing.** Relies on Zoom chat | No real-time chat in sessions | **Completely missing** | Add Supabase Realtime chat panel in cockpit |
| **Live Class** | Session Recordings & Replay | Automated recording of live classes with student replay access | Plain text metadata in signals; no video storage or playback UI | `online_session_signals.sql` | **Only planned/documented** | Integrate cloud recording webhooks + video player |
| **Live Class** | Automated Attendance | Join/leave time tracking with automated duration calculation | `online_session_signals` tracks timestamps, but teacher must manually mark status | `onlineClassroomService.computePresenceDurations` | **Implemented but partial** | Auto-suggest participation status from presence duration |
| **Async Learning** | Independent Assignments | Assignments decoupled from live sessions with deadlines | **Blocked by DB constraint.** Assignments require `online_session_id` | `20260915000002_online_academic_safe_origin.sql` | **Backend exists but constraint broken** | Drop `online_session_id` requirement; link to `online_offering_id` |
| **Async Learning** | Student Submission UI | Web upload for text, PDFs, photos of written work, and files | **Completely missing.** Student home has unclickable text | `StudentOnlineHomePage.tsx` | **Completely missing (FATAL)** | Build Student Assignment Detail & Submission Page |
| **Async Learning** | Student Pacing Guide | Daily/weekly checklist of lessons, readings, and tasks to complete | **Completely missing.** Only shows next live session and due list | `StudentOnlineHomePage.tsx` | **Completely missing** | Build weekly pacing guide view |
| **Assessment** | Quizzes & Auto-Grading | Interactive quizzes (MCQ, short answer) with instant grading | Route `/teaching/quizzes` is hardcoded `ModulePlaceholder` | `App.tsx` line 172 | **Scaffold / Mock / Fallback** | Build interactive quiz engine |
| **Assessment** | Formal Gradebook | Multi-category weighted gradebook with term averages | Zero gradebook UI. Gradebook exists only as a unit test for score separation | `test/gradebook-separation.test.ts` | **Completely missing** | Build Teacher Subject Gradebook UI |
| **Student** | Student Portal | Comprehensive home for courses, tasks, grades, and teacher contact | `/student/home` shows sessions and inert assignment list | `StudentOnlineHomePage.tsx` | **Implemented but partial** | Expand with course viewer, submissions, and inbox |
| **Student** | Student-Teacher Messaging | Private messaging and Q&A with subject teachers | **Completely missing.** Students are excluded from messaging | `navigation.ts`, `is_authorised_parent_teacher_contact` | **Completely missing (FATAL)** | Enable student-to-teacher messaging channels |
| **Parent** | Learning Coach Cockpit | Daily schedule, instructional hours log, offline task verification | `/parent/home` shows read-only fees, attendance %, and session list | `ParentHomePage.tsx` | **Implemented but partial** | Add Learning Coach daily task verification |
| **AI Teaching** | Pre-Lesson Briefing | AI synthesis of prior session notes, misconceptions, and warm-ups | Implemented in `onlineAiService.ts` and `OnlineAiPanels.tsx` | `onlineAiService.ts`, `OnlineAiPanels.tsx` | **Fully implemented and usable** | Outstanding implementation; retain as-is |
| **AI Teaching** | Assignment Drafting | Cambridge-grounded assignment drafting with rubrics and hints | Implemented via Edge Function + Gemini with Zod validation | `ai-teaching-assistant/index.ts` | **Fully implemented and usable** | Outstanding implementation; retain as-is |
| **AI Teaching** | Zero AI Grading Law | Inviolable rule: AI extracts observations, never grades | Enforced at prompt, schema, and database trigger levels | `trg_fn_enforce_assignment_ai_publication_gate` | **Fully implemented and usable** | Production trust benchmark; retain as-is |

---

# 13. What is SomaCampus Conceptually?

> **"Is SomaCampus currently an Online School, an Online Learning Centre, or primarily a School Management System with online-session capabilities?"**

### **The Honest Answer:**
SomaCampus is **primarily a School Management System (SMS) with an experimental Online Sessional Booking capability.**

It was built with the mindset of a physical school operator:
- Everything revolves around **calendar dates, periods, clock-in times, morning roll-calls, payroll bands, and fee clearance**.
- When the "Online Centre" was added in Phase 9, it was modeled as a **sessional booking business** (like a private tutoring center or music academy where students book 45-minute slots with a teacher).
- It was **never modeled as an asynchronous online school** (like Connections Academy, Florida Virtual School, or Canvas LMS).

### What Must Change to Legitimately Support:
### `Physical School + Online School + Hybrid School` using One Academic Core

To support all three modes without building two separate software products, SomaCampus must evolve its architecture across **four pillars**:

```mermaid
flowchart TD
    subgraph 1. Academic Core Decoupling
        AC[Academic Core: Subjects & Curricula]
        COURSES[New: Course & Module Structure]
        AC --> COURSES
    end

    subgraph 2. Delivery Modes
        PHYS[Physical Delivery<br/>Classes & Streams]
        ONL[Online Delivery<br/>Programmes & Cohorts]
        HYB[Hybrid Delivery<br/>Blended Tracks]
        COURSES --> PHYS
        COURSES --> ONL
        COURSES --> HYB
    end

    subgraph 3. Unified Academic Work
        ASG[Assignments & Projects]
        QUIZ[Quizzes & Assessments]
        SUB[Digital & Physical Submissions]
        GB[Unified Gradebook]
        PHYS --> ASG
        ONL --> ASG
        HYB --> ASG
        ASG --> SUB --> GB
        QUIZ --> GB
    end
```

1. **Decouple Assignments from Live Sessions**:
   - Allow assignments to belong to an `online_offering_id` or `course_id` directly, with an optional `online_session_id`.
   - An online course must have a syllabus of assignments that exist whether a live session occurs or not.
2. **Build the Student Digital Submission Loop**:
   - Provide students with an assignment detail view where they can read instructions, view attached resources, type text, or upload photos/PDFs of their written work.
   - Store submitted files in Supabase Storage under a private, authenticated bucket.
3. **Embed the Virtual Classroom**:
   - Upgrade from an external hyperlink to an embedded classroom (using Zoom Video SDK or LiveKit) so live teaching happens *inside* SomaCampus, enabling automated telemetry, in-class chat, and recording links.
4. **Build the Asynchronous Course Hierarchy**:
   - Introduce `courses`, `units`, and `lessons` so online learners have a structured path to follow each week.

---

# 14. Product Gap Report: Critical, Important & Nice-to-Have

### 🔴 Critical Gaps (School Cannot Operate Without These)
1. **Student Assignment Detail & Submission UI**: A student cannot view instructions or upload completed homework.
2. **Database Constraint Decoupling**: Remove the constraint forcing online assignments to have an `online_session_id`.
3. **Student-to-Teacher Communication**: Students are locked out of messaging. They must be able to send private questions to their assigned teachers.
4. **File Storage for Academic Work**: Configure a Supabase Storage bucket (`academic-submissions`) with RLS policies allowing students to upload and teachers to review files.
5. **Interactive Quiz / Assessment Engine**: Build the unbuilt `/teaching/quizzes` module so teachers can administer auto-graded knowledge checks.
6. **Teacher Gradebook UI**: A spreadsheet-style matrix where teachers record and view marks per student across all assignments and assessments.

### 🟡 Important Gaps (Operational Friction Without These)
7. **Embedded Video Classroom**: Replace external Zoom/Meet links with an embedded Zoom SDK or LiveKit component inside the session cockpit.
8. **Automated Session Recordings**: Capture class recording links via webhook and display them on the student portal for missed-class replay.
9. **Automated Attendance from Telemetry**: Auto-mark student participation as `present` or `late` based on session signal duration rather than requiring 100% manual teacher clicks.
10. **Learning Coach Daily Pacing Guide**: Provide parents of primary learners with a daily checklist of tasks to verify and sign off.
11. **Student Calendar & Announcements**: Give students access to the school calendar and class announcements.
12. **Printable / PDF Report Cards**: Generate termly report cards aggregating attendance, assignment grades, and qualitative teacher observations.

### 🟢 Nice-to-Have Gaps (Future Enhancements)
13. **Collaborative Whiteboard**: In-cockpit shared canvas (e.g. tldraw).
14. **In-Session Breakout Rooms**: Split group sessions into smaller working pairs.
15. **Offline PWA Caching**: Allow students to download lesson packs and work offline, syncing submissions when connectivity returns (crucial for rural Uganda/Kenya).

---

# 15. Recommended Redesign Plan (Phases 9K – 9N)

To transition SomaCampus into a legitimate online and hybrid school platform, we recommend executing the following phased roadmap:

```mermaid
gantt
    title SomaCampus Online School Evolution Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 9K: Async Learning Foundation
    DB Constraint Decoupling & Course Schema    :9k_1, 2026-10-01, 3d
    Supabase Storage Bucket for Student Work    :9k_2, after 9k_1, 2d
    Student Assignment Detail & Upload UI       :9k_3, after 9k_2, 5d
    Student-to-Teacher Messaging Channel        :9k_4, after 9k_3, 3d
    section Phase 9L: Assessment & Gradebook
    Interactive Quiz Engine (/teaching/quizzes) :9l_1, after 9k_4, 5d
    Teacher Subject Gradebook Grid              :9l_2, after 9l_1, 5d
    Term Report Card Generator                  :9l_3, after 9l_2, 4d
    section Phase 9M: Embedded Virtual Classroom
    Zoom Video SDK / LiveKit Integration        :9m_1, after 9l_3, 7d
    In-Cockpit WebRTC Video & Chat              :9m_2, after 9m_1, 5d
    Automated Recording & Replay Webhooks       :9m_3, after 9m_2, 4d
    section Phase 9N: Learning Coach & Hybrid Pacing
    Parent Daily Pacing Guide & Hours Sign-off  :9n_1, after 9m_3, 4d
    Hybrid Attendance Reconciliation Engine     :9n_2, after 9n_1, 4d
```

---

# 16. Final Question & Verdict

> **"Imagine we launch SomaCampus Online School next month and enroll 100 students who never physically attend the school. Could those students genuinely receive a complete education through SomaCampus, and could their teachers genuinely teach, assess, communicate with, and manage those students through the system?"**

### **The Definitive Answer:**

| Capability | Status | Detailed Reality |
|---|---|---|
| **Receive a Complete Education** | **NO** | Students have no access to asynchronous course materials, cannot submit homework, cannot take quizzes or exams, have no gradebook to track progress, and cannot message their teachers when stuck. They would be receiving a Zoom calendar, not an education. |
| **Teachers Can Teach** | **PARTIAL** | Teachers can view their schedule, click an external Zoom link, take attendance notes, and use AI to draft assignments. But they cannot share files with students, cannot conduct in-app classes, and cannot host office hours. |
| **Teachers Can Assess** | **NO** | Quizzes are unbuilt stubs. Assignments require manual teacher data entry. There is no gradebook UI. Report card generation does not exist. |
| **Teachers & Students Can Communicate** | **NO** | Students are locked out of the messaging system and announcements. All communication must occur outside SomaCampus on WhatsApp or email. |
| **Administration Can Manage** | **PARTIAL** | Admins can create programmes, schedule slots, bill fees, and pay teachers sessionally. But they cannot monitor student academic pacing or manage course syllabi. |

### What Prevents a True "YES":
SomaCampus built the **administrative shell** and the **sessional financial bridge** before building the **student learning loop**.

The moment we:
1. Allow students to view assignments and upload digital work,
2. Decouple assignments from live video sessions,
3. Open messaging channels to students, and
4. Provide a functional gradebook,

SomaCampus will instantly cross the threshold from an administrative school management system into a **world-class, high-integrity online and hybrid school platform**.
