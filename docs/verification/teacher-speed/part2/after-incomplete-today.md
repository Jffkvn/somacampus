# Teacher speed: after

Measured 2026-10-21T11:10:44.634Z.

production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation

Environment: .env; anonymous key + test-account sessions. No database changes by this run.

Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.

| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |
|---|---:|---:|---:|---:|
| 1 | — | — | — | 0 |

**Diagnostic only: API/browser errors prevent a clean pass.**
- locator.waitFor: Timeout 15000ms exceeded.
Call log:
  - waiting for getByRole('heading', { name: /Good (morning|afternoon|evening),/ }) to be visible


Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.

## Sample 1

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 63 | 3348 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 3418 | 8009 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 3419 | 606 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 4058 | 321 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 4058 | 349 | 200 | with #2, #4 |
| 6 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 4408 | 322 | 200 | with #2 |
| 7 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name),roster:student_submissions(id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at,pupil:students!student_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name))),photos:learning_submissions(id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id),pupil:students!learning_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name)))) | 11436 | 492 | 200 | no earlier request in flight |
| 8 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 11440 | 5617 | 200 | with #7 |
| 9 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,created_at,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 11441 | 387 | 200 | with #7, #8 |
| 10 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 11442 | 457 | 200 | with #7, #8, #9 |
| 11 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 11442 | 3795 | 200 | with #7, #8, #9, #10 |
| 12 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 11443 | 365 | 200 | with #7, #8, #9, #10, #11 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 17060 | 384 | 200 | no earlier request in flight |
