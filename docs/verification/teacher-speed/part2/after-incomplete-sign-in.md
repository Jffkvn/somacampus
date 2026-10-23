# Teacher speed: after

Measured 2026-10-21T11:08:42.387Z.

production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation

Environment: .env; anonymous key + test-account sessions. No database changes by this run.

Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.

| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |
|---|---:|---:|---:|---:|
| 1 | 8437 | 1202 | — | 1 |

**Diagnostic only: API/browser errors prevent a clean pass.**
- page.waitForURL: Timeout 15000ms exceeded.
=========================== logs ===========================
waiting for navigation to "**/student/today" until "load"
============================================================

Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.

## Sample 1

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 67 | 2729 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 2803 | 1728 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 2805 | 678 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 3516 | 538 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 3517 | 1202 | 200 | with #2, #4 |
| 6 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name),roster:student_submissions(id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at,pupil:students!student_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name))),photos:learning_submissions(id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id),pupil:students!learning_submissions_student_id_fkey(id,person:people!students_person_id_fkey(first_name,last_name)))) | 4541 | 568 | 200 | with #5 |
| 7 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 4543 | 348 | 200 | with #5, #6 |
| 8 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,created_at,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 4544 | 475 | 200 | with #5, #6, #7 |
| 9 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 4544 | 2752 | 200 | with #5, #6, #7, #8 |
| 10 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 4545 | 454 | 200 | with #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 4545 | 334 | 200 | with #5, #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 4721 | 835 | 200 | with #6, #7, #8, #9, #10, #11 |
| 13 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 7298 | 921 | 200 | no earlier request in flight |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 14 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 350 | pending at navigation | — | no earlier request in flight |
| 15 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 409 | 286 | 200 | no earlier request in flight |
| 16 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 410 | 295 | 200 | with #15 |
| 17 | GET /rest/v1/online_sessions (offering_id) | 410 | 293 | 200 | with #15, #16 |
| 18 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 411 | 433 | 200 | with #15, #16, #17 |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 30 | pending at navigation | — | no earlier request in flight |

Errors:

- Requests did not settle within 5 seconds after the usable screen
