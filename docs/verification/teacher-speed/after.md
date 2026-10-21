# Teacher speed: after

Measured 2026-10-21T07:26:43.113Z.

production bundle; desktop teacher / phone pupil; fresh context per sample; no latency emulation

Environment: .env; anonymous key + test-account sessions. Database migration NOT applied.

Opening a quiz means resuming/viewing an existing attempt. First-attempt creation is a write and is blocked.

| Sample | Sign-in → usable Today (ms) | Homework → Online quizzes (ms) | Pupil quiz (ms) | Errors |
|---|---:|---:|---:|---:|
| 1 | 5945 | 1214 | 888 | 0 |
| 2 | 2337 | 1684 | 1373 | 0 |
| 3 | 2357 | 1692 | 853 | 0 |

Each request is listed in start order below. Times are relative to its phase, not the previous request. Overlap is observed concurrency, not proof of causation. Background Today reads may continue after Homework opens.

## Sample 1

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 66 | 1328 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 1405 | 641 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 1406 | 585 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 2026 | 2779 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 2027 | 369 | 200 | with #2, #4 |
| 6 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 2049 | 380 | 200 | with #4, #5 |
| 7 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 2050 | 635 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 2051 | 357 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/lessons (timetable_entry_id) | 2051 | 414 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 2052 | 355 | 200 | with #4, #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 2398 | 298 | 200 | with #4, #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 2689 | 2706 | 200 | with #4, #11 |
| 13 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 2690 | 2191 | 200 | with #4, #11, #12 |
| 14 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 5424 | 319 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 5426 | 477 | 200 | with #14 |
| 16 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 5745 | 305 | 200 | with #15 |
| 17 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 5747 | 2369 | 200 | with #15, #16 |
| 18 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 5905 | 341 | 200 | with #16, #17 |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 19 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 354 | 395 | 200 | no earlier request in flight |
| 20 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 416 | 333 | 200 | with #19 |
| 21 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 417 | 450 | 200 | with #19, #20 |
| 22 | GET /rest/v1/online_sessions (offering_id) | 417 | 560 | 200 | with #19, #20, #21 |
| 23 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 417 | 379 | 200 | with #19, #20, #21, #22 |
| 24 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 751 | 268 | 200 | with #21, #22, #23 |
| 25 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2143 | 328 | 200 | no earlier request in flight |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 27 | 1248 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 1282 | 348 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 1284 | 310 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1619 | 273 | 200 | with #2 |
| 5 | GET /rest/v1/people (id) | 1619 | 323 | 200 | with #2, #4 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 2 | 344 | 200 | no earlier request in flight |
| 7 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 4 | 331 | 200 | with #6 |
| 8 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 317 | 292 | 200 | with #6, #7 |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 9 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 12 | 466 | 200 | no earlier request in flight |
| 10 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 13 | 429 | 200 | with #9 |
| 11 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 14 | 451 | 200 | with #9, #10 |
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 64 | 422 | 200 | with #9, #10, #11 |
| 13 | GET /rest/v1/learning_quizzes (*) | 64 | 284 | 200 | with #9, #10, #11, #12 |
| 14 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 65 | 745 | 200 | with #9, #10, #11, #12, #13 |
| 15 | POST /rest/v1/rpc/get_my_quiz_review | 817 | 306 | 200 | no earlier request in flight |

## Sample 2

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 33 | 612 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 651 | 437 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 653 | 414 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1090 | 326 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 1091 | 347 | 200 | with #4 |
| 6 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1096 | 458 | 200 | with #4, #5 |
| 7 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1096 | 584 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1096 | 473 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/lessons (timetable_entry_id) | 1096 | 356 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1386 | 432 | 200 | with #4, #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1439 | 415 | 200 | with #6, #7, #8, #9, #10 |
| 12 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 1683 | 343 | 200 | with #10, #11 |
| 13 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1685 | 352 | 200 | with #10, #11, #12 |
| 14 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 2054 | 418 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 2056 | 447 | 200 | with #14 |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 16 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 110 | 422 | 200 | no earlier request in flight |
| 17 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 110 | 2355 | 200 | with #16 |
| 18 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 142 | 330 | 200 | with #16, #17 |
| 19 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 352 | 306 | 200 | with #16, #17, #18 |
| 20 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 660 | 275 | 200 | with #17 |
| 21 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 890 | 295 | 200 | with #17, #20 |
| 22 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 891 | 294 | 200 | with #17, #20, #21 |
| 23 | GET /rest/v1/online_sessions (offering_id) | 891 | 426 | 200 | with #17, #20, #21, #22 |
| 24 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 891 | 459 | 200 | with #17, #20, #21, #22, #23 |
| 25 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2466 | 332 | 200 | no earlier request in flight |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 31 | 546 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 581 | 465 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 582 | 464 | 200 | with #2 |
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1070 | 274 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 1071 | 486 | 200 | with #4 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 1 | 347 | 200 | no earlier request in flight |
| 7 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 6 | 472 | 200 | with #6 |
| 8 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 354 | 336 | 200 | with #7 |
| 9 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 356 | 279 | 200 | with #7, #8 |
| 10 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 357 | 300 | 200 | with #7, #8, #9 |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 11 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 8 | 273 | 200 | no earlier request in flight |
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 65 | 804 | 200 | with #11 |
| 13 | GET /rest/v1/learning_quizzes (*) | 66 | 308 | 200 | with #11, #12 |
| 14 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 66 | 569 | 200 | with #11, #12, #13 |
| 15 | POST /rest/v1/rpc/get_my_quiz_review | 874 | 294 | 200 | no earlier request in flight |

## Sample 3

### teacher-today

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 44 | 541 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 590 | 334 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 592 | 458 | 200 | with #2 |
| 4 | GET /rest/v1/class_teachers (id,class_id,stream_id,teacher_id,effective_from,effective_to,classes!inner(id,name,school_id),streams(id,name)) | 1065 | 284 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/timetable_entries (id,timetable_id,class_id,stream_id,subject_id,teacher_id,room_name,day_of_week,start_time,end_time,timetables!inner(is_active,status,school_id,terms!inner(start_date,end_date,academic_years!inner(school_id))),subjects(id,name),classes(id,name),streams(id,name),teacher:employees!timetable_entries_teacher_id_fkey(id,people(first_name,last_name))) | 1068 | 685 | 200 | with #4 |
| 6 | GET /rest/v1/teacher_attendance (clock_in,verification_status) | 1069 | 467 | 200 | with #4, #5 |
| 7 | GET /rest/v1/lessons (timetable_entry_id) | 1070 | 467 | 200 | with #4, #5, #6 |
| 8 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1087 | 423 | 200 | with #4, #5, #6, #7 |
| 9 | GET /rest/v1/people (id) | 1088 | 307 | 200 | with #4, #5, #6, #7, #8 |
| 10 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1376 | 276 | 200 | with #5, #6, #7, #8, #9 |
| 11 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 1397 | 268 | 200 | with #5, #6, #7, #8, #10 |
| 12 | GET /rest/v1/student_enrolments (student_id,class_id,stream_id,start_date,end_date) | 1758 | 284 | 200 | no earlier request in flight |
| 13 | GET /rest/v1/student_attendance_sessions (id,class_id,stream_id,recorded_by_teacher_id,recorded_at,total_students,present_count,absent_count,late_count,excused_count,recorder:employees!student_attendance_sessions_recorded_by_teacher_id_fkey(people(first_name,last_name))) | 1759 | 291 | 200 | with #12 |
| 14 | GET /rest/v1/assignments (id,title,due_date,submission_type,status,class_id,stream_id,subjects(name),classes(name),streams(name)) | 2066 | 285 | 200 | no earlier request in flight |
| 15 | GET /rest/v1/timetable_entries (id,class_id,day_of_week,start_time,created_at,classes(name),subjects(name),timetables!inner(school_id,status,is_active,terms(start_date,end_date))) | 2068 | 436 | 200 | with #14 |
| 16 | GET /rest/v1/student_submissions (id,student_id,assignment_id,participation_status,submission_status,teacher_review_status,work_type,submitted_at) | 2352 | 529 | 200 | with #15 |
| 17 | GET /rest/v1/learning_submissions (id,student_id,assignment_id,state,attempt,submitted_at,late,attachments:learning_submission_attachments(id)) | 2353 | 2480 | 200 | with #15, #16 |

### teacher-homework-quizzes

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 18 | GET /rest/v1/lessons (timetable_entry_id,lesson_date) | 114 | 459 | 200 | no earlier request in flight |
| 19 | GET /rest/v1/assignments (*,classes(name),streams(name),subjects(name),teacher:employees!assignments_teacher_id_fkey(people(first_name,last_name))) | 354 | 330 | 200 | with #18 |
| 20 | GET /rest/v1/student_submissions (assignment_id,participation_status,submission_status,teacher_review_status) | 686 | 280 | 200 | no earlier request in flight |
| 21 | GET /rest/v1/teaching_allocations (class_id,subject_id) | 898 | 312 | 200 | with #20 |
| 22 | GET /rest/v1/online_teaching_assignments (offering_id,engagement:online_teacher_engagements!inner(employee_id,status)) | 899 | 310 | 200 | with #20, #21 |
| 23 | GET /rest/v1/online_sessions (offering_id) | 899 | 317 | 200 | with #20, #21, #22 |
| 24 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks),attempts:learning_quiz_attempts(id,state)) | 899 | 492 | 200 | with #20, #21, #22, #23 |
| 25 | GET /rest/v1/students (id,person:people!students_person_id_fkey(first_name,last_name)) | 2440 | 424 | 200 | no earlier request in flight |

### pupil-sign-in

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 1 | POST /auth/v1/token | 29 | 907 | 200 | no earlier request in flight |
| 2 | GET /rest/v1/employees (id,school_id,teaching_level,person:people!inner(first_name,last_name,auth_user_id)) | 940 | 479 | 200 | no earlier request in flight |
| 3 | POST /rest/v1/rpc/resolve_my_app_roles | 940 | 320 | 200 | with #2 |

### pupil-existing-attempt-discovery

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 4 | GET /rest/v1/schools (id,name,code,settings,logo_url) | 1 | 283 | 200 | no earlier request in flight |
| 5 | GET /rest/v1/people (id) | 2 | 347 | 200 | with #4 |
| 6 | GET /rest/v1/students (id,person:people!inner(first_name,auth_user_id),enrolments:student_enrolments(school_id,status)) | 3 | 362 | 200 | with #4, #5 |
| 7 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,state,learning_quizzes!inner(is_published,status)) | 4 | 332 | 200 | with #4, #5, #6 |

### pupil-open-quiz

| # | Request / selected fields | Start ms | Duration ms | Status | Observed overlap |
|---|---|---:|---:|---:|---|
| 8 | GET /rest/v1/notification_deliveries (*,notification_events(id,event_type,payload)) | 11 | 275 | 200 | no earlier request in flight |
| 9 | GET /rest/v1/learning_quizzes (*,classes(name),subjects(name),online_offerings(title),items:learning_quiz_items(marks)) | 28 | 469 | 200 | with #8 |
| 10 | GET /rest/v1/learning_quiz_attempts (id,quiz_id,student_id,attempt_no,state,expires_at,started_at,submitted_at) | 29 | 291 | 200 | with #8, #9 |
| 11 | GET /rest/v1/learning_results (id,quiz_id,attempt_id,score,max_score,created_at) | 29 | 433 | 200 | with #8, #9, #10 |
| 12 | POST /rest/v1/rpc/get_learner_quiz_attempt | 59 | 446 | 200 | with #8, #9, #10, #11 |
| 13 | GET /rest/v1/learning_quizzes (*) | 60 | 312 | 200 | with #8, #9, #10, #11, #12 |
| 14 | GET /rest/v1/learning_quiz_items (question_id,marks,sort_order,question:learning_quiz_questions(id,question_type,prompt,options,default_marks)) | 60 | 614 | 200 | with #8, #9, #10, #11, #12, #13 |
| 15 | POST /rest/v1/rpc/get_my_quiz_review | 679 | 436 | 200 | no earlier request in flight |
