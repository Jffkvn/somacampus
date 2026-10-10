# SomaCampus GitHub file map

> Historical review/handoff, preserved during consolidation on 10 October 2026. Earlier worktree paths and instructions describe the original session. For current work use [the canonical project index](../../PROJECT-SOURCE-OF-TRUTH.md); this document is not a current release verdict. Original supporting captures and live outputs are retained in the ignored local archive.

Source: `Jffkvn/somacampus` `main` at `f6ed963561b8208892ef675def88597619756b4d` (29 September 2026).

Tracked files: **674**. This is a file-by-file structural map generated from the actual contents. It records ownership, exports, database contacts, and evidence artifacts. It is an orientation index, not a claim that every runtime behavior was independently verified.

## Product map

Physical school: admissions, classes, attendance, timetable, lessons, curriculum, evidence, student profiles. Online school: offerings, bookings, sessions, participation, photo work, marking, quizzes, reports. Shared operations: fees, payroll, HR, inventory, communication, calendar, parent and student portals.

## File index

### .agents/rules (1 files)

| File | Size | What it contains |
|---|---:|---|
| `.agents/rules/production-trust-gate.md` | 4,372 B | SomaCampus Production Trust Gate & Engineering Rules (54 lines) |

### .agents/skills (5 files)

| File | Size | What it contains |
|---|---:|---|
| `.agents/skills/somacampus-verify/SKILL.md` | 6,696 B | SomaCampus Production Trust Verification Gate (126 lines) |
| `.agents/skills/somacampus-verify/scripts/audit-db-contracts.mjs` | 4,028 B | application configuration / source (100 lines) |
| `.agents/skills/somacampus-verify/scripts/check-migration-sync.mjs` | 3,219 B | application configuration / source (90 lines) |
| `.agents/skills/somacampus-verify/scripts/check-service-columns.mjs` | 8,256 B | application configuration / source (222 lines) |
| `.agents/skills/somacampus-verify/scripts/detect-mock-rot.mjs` | 3,511 B | application configuration / source (109 lines) |

### .github/workflows (2 files)

| File | Size | What it contains |
|---|---:|---|
| `.github/workflows/live-e2e.yml` | 2,311 B | application configuration / source (67 lines) |
| `.github/workflows/verify.yml` | 1,500 B | application configuration / source (53 lines) |

### docs/2026-09-11-p0-fixes.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/2026-09-11-p0-fixes.md` | 35,898 B | P0 Fixes Log — 2026-09-11 (527 lines) |

### docs/ADR-001-standalone-repository.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/ADR-001-standalone-repository.md` | 2,913 B | ADR-001: Standalone SomaCampus Repository (50 lines) |

### docs/AI-PROVIDER-CONFIG.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/AI-PROVIDER-CONFIG.md` | 2,510 B | AI Provider Configuration — Teaching Loop (`ai-teaching-assistant`) (45 lines) |

### docs/COMMISSIONING-LOG.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/COMMISSIONING-LOG.md` | 7,044 B | SomaCampus — Live Commissioning Log (64 lines) |

### docs/PROJECT-STATUS.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/PROJECT-STATUS.md` | 4,358 B | SomaCampus — Project Status (46 lines) |

### docs/WRITE-PATH-MATRIX.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/WRITE-PATH-MATRIX.md` | 30,893 B | Write-Path Matrix — SomaCampus Operational Integrity (Phase 0b) (105 lines) |

### docs/architecture (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/architecture/schoolpay-integration-roadmap.md` | 16,834 B | SchoolPay Uganda Integration Architecture & Roadmap (362 lines) |

### docs/plans (18 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/plans/2026-09-04-phase2-teacher-slice.md` | 8,029 B | Phase 2: Teacher Daily Workflow Vertical Slice Implementation Plan (126 lines) |
| `docs/plans/2026-09-04-phase3-monitoring.md` | 2,917 B | Phase 3: Leadership Monitoring (Live Lessons Monitor) Implementation Plan (57 lines) |
| `docs/plans/2026-09-04-phase8a-parent-foundation.md` | 4,675 B | Phase 8A: Parent Identity & Portal Foundation — Implementation Plan (56 lines) |
| `docs/plans/2026-09-05-phase8b-announcements.md` | 1,467 B | Phase 8B: School Announcements — Implementation Plan (as built) (16 lines) |
| `docs/plans/2026-09-05-phase8c-notifications.md` | 1,399 B | Phase 8C: Notification Engine — Implementation Plan (as built) (15 lines) |
| `docs/plans/2026-09-05-phase8d-messaging.md` | 1,443 B | Phase 8D: Parent–Teacher Messaging — Implementation Plan (as built) (15 lines) |
| `docs/plans/2026-09-05-phase8e-calendar.md` | 972 B | Phase 8E: School Calendar — Implementation Plan (as built) (11 lines) |
| `docs/plans/2026-09-05-phase8f-ai-drafting.md` | 1,584 B | Phase 8F: AI Drafting (Advisory-Only) — Implementation Plan (as built) (14 lines) |
| `docs/plans/2026-09-11-timetable-wizard-design.md` | 2,246 B | Timetable Wizard Redesign — Design Doc (2026-09-11) (40 lines) |
| `docs/plans/2026-09-15-ui-revamp-institutional-glass.md` | 9,184 B | SomaCampus UI Revamp Plan — Institutional Glass (181 lines) |
| `docs/plans/2026-09-22-ai-gateway-plan.md` | 8,372 B | SomaCampus — AI Gateway Plan (whole product) (162 lines) |
| `docs/plans/2026-09-22-digital-learning-spine-P2.md` | 5,718 B | Digital Learning Spine — P2 Plan (Advanced Learning Platform) (123 lines) |
| `docs/plans/2026-09-22-digital-learning-spine-P3.md` | 6,458 B | Digital Learning Spine — P3 Plan (Assessment & Academic Records) (104 lines) |
| `docs/plans/2026-09-22-digital-learning-spine-STATUS.md` | 23,422 B | Digital Learning Spine — STATUS / HANDOFF (343 lines) |
| `docs/plans/2026-09-22-digital-learning-spine.md` | 13,029 B | SomaCampus Digital Learning Spine — Implementation Plan (402 lines) |
| `docs/plans/2026-09-22-p3-hardening-checklist.md` | 2,746 B | P3 Completion / Hardening Pass (51 lines) |
| `docs/plans/2026-10-schoolpay-integration-roadmap.md` | 3,174 B | Future Plan: SchoolPay Uganda Integration (56 lines) |
| `docs/plans/PHASE-9-ONLINE-LEARNING-CENTRE.md` | 6,074 B | SomaCampus Phase 9: Online Learning Centre — Architectural Record & Hardening (82 lines) |

### docs/seed-validation.md (1 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/seed-validation.md` | 1,358 B | Seed validation note (35 lines) |

### docs/verification (71 files)

| File | Size | What it contains |
|---|---:|---|
| `docs/verification/AI_TEACHING_LOOP_WALKTHROUGH.md` | 16,954 B | SomaCampus AI Teaching Loop: Operational Architecture & Verification Walkthrough (212 lines) |
| `docs/verification/README.md` | 7,123 B | SomaCampus Core Operations — Automated Browser Verification (100 lines) |
| `docs/verification/browser_test_report.json` | 6,184 B | configuration / data (195 lines) |
| `docs/verification/learning-assessment-pack-seed.json` | 161 B | configuration / data (5 lines) |
| `docs/verification/learning-community-seed.json` | 215 B | configuration / data (6 lines) |
| `docs/verification/learning-quiz-seed.json` | 541 B | configuration / data (14 lines) |
| `docs/verification/learning-ui-authed-report.json` | 1,357 B | configuration / data (50 lines) |
| `docs/verification/learning-ui-report.json` | 1,100 B | configuration / data (37 lines) |
| `docs/verification/learning-write-path-report.json` | 1,931 B | configuration / data (62 lines) |
| `docs/verification/learning-write-path-seed.json` | 604 B | configuration / data (13 lines) |
| `docs/verification/p2-quiz-ui-report.json` | 1,584 B | configuration / data (54 lines) |
| `docs/verification/p2-report-ui-report.json` | 616 B | configuration / data (26 lines) |
| `docs/verification/p2a2-p2a3-ui-report.json` | 588 B | configuration / data (24 lines) |
| `docs/verification/p2a4-ui-report.json` | 703 B | configuration / data (26 lines) |
| `docs/verification/p2b1-ui-report.json` | 333 B | configuration / data (15 lines) |
| `docs/verification/screenshots/00_admin_overview_cockpit.png` | 222,542 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/01_admissions_wizard.png` | 117,218 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/02_admissions_queue.png` | 106,424 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/03_staff_directory.png` | 184,579 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/04_staff_hire_wizard.png` | 131,086 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/05_staff_dossier_personal.png` | 120,416 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/06_staff_dossier_leave.png` | 118,097 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/07_staff_dossier_payroll.png` | 130,328 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/08_classes_management.png` | 243,007 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/09_hr_approvals_cockpit.png` | 110,868 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/10_inventory_cockpit.png` | 188,289 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/10b_inventory_adjust_delta.png` | 242,375 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/11_timetable_draft.png` | 158,849 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/12_school_calendar.png` | 107,582 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/13_expenses_logging.png` | 136,274 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/14_teacher_today.png` | 243,519 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/15_bulk_attendance_register.png` | 245,669 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/16_resource_library.png` | 189,938 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/17_ai_teaching_assignment_studio.png` | 178,571 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/18_ai_evidence_extraction_loop.png` | 227,440 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/19_ai_intervention_suggestion.png` | 248,124 B | Image evidence / asset, 1440×960 |
| `docs/verification/screenshots/_e2e_work_photo.jpg` | 631 B | Image evidence / asset, 1×1 |
| `docs/verification/screenshots/e2e_parent_after_coach_note.png` | 243,451 B | Image evidence / asset, 1440×2390 |
| `docs/verification/screenshots/e2e_photo_modal_open.png` | 306,503 B | Image evidence / asset, 1440×2667 |
| `docs/verification/screenshots/e2e_photo_queued.png` | 305,466 B | Image evidence / asset, 1440×2667 |
| `docs/verification/screenshots/e2e_rubric_marking_panel.png` | 179,370 B | Image evidence / asset, 1280×1313 |
| `docs/verification/screenshots/e2e_rubric_review_page.png` | 131,549 B | Image evidence / asset, 1280×720 |
| `docs/verification/screenshots/e2e_student_home_after_submit.png` | 211,669 B | Image evidence / asset, 1440×2138 |
| `docs/verification/screenshots/e2e_student_home_before_submit.png` | 269,653 B | Image evidence / asset, 1440×2667 |
| `docs/verification/screenshots/e2e_student_sees_coach_confirmation.png` | 255,051 B | Image evidence / asset, 1440×2443 |
| `docs/verification/screenshots/learn__login.png` | 345,202 B | Image evidence / asset, 1440×983 |
| `docs/verification/screenshots/learn__student_home.png` | 345,202 B | Image evidence / asset, 1440×983 |
| `docs/verification/screenshots/learn__teacher_today.png` | 345,202 B | Image evidence / asset, 1440×983 |
| `docs/verification/screenshots/learn_login_student.png` | 382,506 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/learn_login_teacher.png` | 74,901 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/learn_student_home_authed.png` | 231,070 B | Image evidence / asset, 1440×2372 |
| `docs/verification/screenshots/learn_student_photo_submit_modal.png` | 267,610 B | Image evidence / asset, 1440×2372 |
| `docs/verification/screenshots/learn_teacher_today_authed.png` | 308,128 B | Image evidence / asset, 1440×1660 |
| `docs/verification/screenshots/p2_quiz_answered.png` | 93,698 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/p2_quiz_loaded.png` | 93,330 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/p2_quiz_login_student.png` | 43,287 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/p2_quiz_scored.png` | 67,663 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/p2_quiz_teacher_today.png` | 320,045 B | Image evidence / asset, 1440×1700 |
| `docs/verification/screenshots/p2_report_parent.png` | 78,098 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2_report_teacher.png` | 115,516 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2a2_quiz_student.png` | 95,607 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2a3_rubric_comments.png` | 200,130 B | Image evidence / asset, 1440×1427 |
| `docs/verification/screenshots/p2a4_assessment_pack_student.png` | 86,427 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2a4_teacher_shell.png` | 321,236 B | Image evidence / asset, 1440×1700 |
| `docs/verification/screenshots/p2b1_analytics_teacher.png` | 118,712 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2b2_suggestions_teacher.png` | 132,558 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2d1_community_teacher.png` | 95,587 B | Image evidence / asset, 1440×1200 |
| `docs/verification/screenshots/p2d2_teacher_post.png` | 108,758 B | Image evidence / asset, 1440×1400 |
| `docs/verification/screenshots/p2d3_peer_review_panel.png` | 128,641 B | Image evidence / asset, 1440×1600 |
| `docs/verification/screenshots/p2d4_moderation_queue.png` | 142,458 B | Image evidence / asset, 1440×1800 |
| `docs/verification/screenshots/p3a_grading_admin.png` | 124,215 B | Image evidence / asset, 1440×1400 |

### gui-test-screenshots/b1_attendance_recorded_24h.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/b1_attendance_recorded_24h.png` | 351,227 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/b2_d4_modal_shows_recorded.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/b2_d4_modal_shows_recorded.png` | 374,455 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/b3_role_aware_landing.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/b3_role_aware_landing.png` | 360,812 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/b4_unallocated_banner.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/b4_unallocated_banner.png` | 396,305 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/b5_cockpit_honest_chart.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/b5_cockpit_honest_chart.png` | 370,248 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/b6_teacher_week_view.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/b6_teacher_week_view.png` | 218,478 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fe_a1_bursar_draft_saved.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_a1_bursar_draft_saved.png` | 253,246 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fe_a2_principal_approved_applied.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_a2_principal_approved_applied.png` | 317,631 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fe_a3_ledger_billed.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_a3_ledger_billed.png` | 563,396 B | Image evidence / asset, 1440×1311 |

### gui-test-screenshots/fe_a4_parent_fees.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_a4_parent_fees.png` | 390,319 B | Image evidence / asset, 1440×1861 |

### gui-test-screenshots/fe_c1_chess_club_created.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_c1_chess_club_created.png` | 343,484 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fe_c2_bulk_enrolled_billed.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_c2_bulk_enrolled_billed.png` | 414,011 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fe_c3_two_clubs.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_c3_two_clubs.png` | 351,066 B | Image evidence / asset, 1440×990 |

### gui-test-screenshots/fe_c4_parent_two_clubs.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fe_c4_parent_two_clubs.png` | 186,795 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_d6_assignments_clean.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_d6_assignments_clean.png` | 259,425 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f1_cockpit_working.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f1_cockpit_working.png` | 267,873 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f1_teacher_today.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f1_teacher_today.png` | 355,661 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f1b_teacher_today_realdate.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f1b_teacher_today_realdate.png` | 343,276 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f2_parent_home.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f2_parent_home.png` | 330,843 B | Image evidence / asset, 1440×1671 |

### gui-test-screenshots/fix_f3_student_home.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f3_student_home.png` | 177,032 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f4_publish_result.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f4_publish_result.png` | 323,149 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f4b_classic_submit.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f4b_classic_submit.png` | 389,252 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_f4c_wizard_scorecard_publish.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_f4c_wizard_scorecard_publish.png` | 133,798 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/fix_governance_queue_full_loop.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/fix_governance_queue_full_loop.png` | 390,787 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t0_login.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t0_login.png` | 630,135 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t10_live_lesson_detail.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t10_live_lesson_detail.png` | 237,277 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t11_fees.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t11_fees.png` | 285,622 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t12_parent_home.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t12_parent_home.png` | 147,172 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t13_student_home.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t13_student_home.png` | 189,291 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t1_teacher_today.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t1_teacher_today.png` | 528,232 B | Image evidence / asset, 1440×1187 |

### gui-test-screenshots/t2_lesson_cockpit_error.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t2_lesson_cockpit_error.png` | 145,818 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t3_attendance_register.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t3_attendance_register.png` | 418,599 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t4_absent_marked.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t4_absent_marked.png` | 415,860 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t5_attendance_saved.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t5_attendance_saved.png` | 414,308 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t6_after_save.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t6_after_save.png` | 444,583 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t7_assignments.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t7_assignments.png` | 360,316 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t8_master_timetable.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t8_master_timetable.png` | 397,868 B | Image evidence / asset, 1440×900 |

### gui-test-screenshots/t9_principal_cockpit.png (1 files)

| File | Size | What it contains |
|---|---:|---|
| `gui-test-screenshots/t9_principal_cockpit.png` | 428,120 B | Image evidence / asset, 1440×1069 |

### pdf_report/SomaCampus_Product_Review_Report.pdf (1 files)

| File | Size | What it contains |
|---|---:|---|
| `pdf_report/SomaCampus_Product_Review_Report.pdf` | 4,737,148 B | PDF report, 17 page(s) |

### pdf_report/body.pdf (1 files)

| File | Size | What it contains |
|---|---:|---|
| `pdf_report/body.pdf` | 4,722,942 B | PDF report, 16 page(s) |

### pdf_report/cover.pdf (1 files)

| File | Size | What it contains |
|---|---:|---|
| `pdf_report/cover.pdf` | 12,562 B | PDF report, 1 page(s) |

### pdf_report/cover_content.json (1 files)

| File | Size | What it contains |
|---|---:|---|
| `pdf_report/cover_content.json` | 440 B | configuration / data (9 lines) |

### pdf_report/generate_body.py (1 files)

| File | Size | What it contains |
|---|---:|---|
| `pdf_report/generate_body.py` | 36,789 B | application configuration / source (652 lines) |

### root (21 files)

| File | Size | What it contains |
|---|---:|---|
| `.env.example` | 865 B | application configuration / source (24 lines) |
| `.gitignore` | 243 B | application configuration / source (17 lines) |
| `AGENTS.md` | 2,232 B | AGENTS.md — SomaCampus Multi-Agent Engineering Instructions (35 lines) |
| `REUSE_REGISTER.md` | 9,410 B | SomaCampus: Proven Code Reuse Register (122 lines) |
| `SOMACAMPUS PHASE 7.md` | 27,296 B | SOMACAMPUS PHASE 7 (2,098 lines) |
| `SOMACAMPUS_IMPLEMENTATION_BLUEPRINT_v1_1.md` | 66,926 B | SOMACAMPUS (3,624 lines) |
| `SOMACAMPUS_PHASE6_ARCHITECTURE.md` | 38,765 B | SOMACAMPUS PHASE 6 ARCHITECTURE CONTRACT (791 lines) |
| `SOMACAMPUS_PHASE7_ARCHITECTURE.md` | 22,448 B | SOMACAMPUS PHASE 7 ARCHITECTURE CONTRACT (417 lines) |
| `SOMACAMPUS_v1_7.md` | 84,766 B | SOMACAMPUS (4,197 lines) |
| `SomaCampusLogo.tsx` | 4,896 B | application configuration / source (114 lines) |
| `index.html` | 772 B | application configuration / source (16 lines) |
| `package-lock.json` | 159,666 B | configuration / data (4,620 lines) |
| `package.json` | 2,044 B | configuration / data (55 lines) |
| `postcss.config.js` | 81 B | application configuration / source (6 lines) |
| `somacampus_logo_mockup.jpg` | 147,774 B | Image evidence / asset, 1376×768 |
| `tailwind.config.js` | 1,914 B | application configuration / source (65 lines) |
| `tsconfig.app.json` | 605 B | configuration / data (25 lines) |
| `tsconfig.json` | 119 B | configuration / data (7 lines) |
| `tsconfig.node.json` | 436 B | configuration / data (18 lines) |
| `vite.config.ts` | 317 B | application configuration / source (17 lines) |
| `vitest.config.ts` | 470 B | application configuration / source (19 lines) |

### scripts/generate-demo-seed.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/generate-demo-seed.mjs` | 22,875 B | development, seeding, or verification script (401 lines) |

### scripts/import-cambridge-pack.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/import-cambridge-pack.mjs` | 9,617 B | development, seeding, or verification script (303 lines) |

### scripts/inspect-browser-live.ts (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/inspect-browser-live.ts` | 8,590 B | development, seeding, or verification script (215 lines) |

### scripts/inspect-phase4-live.ts (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/inspect-phase4-live.ts` | 4,017 B | development, seeding, or verification script (114 lines) |

### scripts/inspect-scrolled-profile.ts (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/inspect-scrolled-profile.ts` | 2,368 B | development, seeding, or verification script (71 lines) |

### scripts/probe-p0-root-causes.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/probe-p0-root-causes.mjs` | 5,306 B | development, seeding, or verification script (86 lines) |

### scripts/run-browser-tests.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/run-browser-tests.mjs` | 16,977 B | development, seeding, or verification script (347 lines) |

### scripts/seed-auth-users.ts (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-auth-users.ts` | 8,635 B | development, seeding, or verification script (284 lines) |

### scripts/seed-demo-school.sql (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-demo-school.sql` | 123,673 B | migration (812 lines) |

### scripts/seed-learning-assessment-pack.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-learning-assessment-pack.mjs` | 2,114 B | development, seeding, or verification script (62 lines) |

### scripts/seed-learning-community.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-learning-community.mjs` | 1,996 B | development, seeding, or verification script (62 lines) |

### scripts/seed-learning-quiz.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-learning-quiz.mjs` | 5,069 B | development, seeding, or verification script (174 lines) |

### scripts/seed-learning-write-path.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-learning-write-path.mjs` | 6,840 B | development, seeding, or verification script (209 lines) |

### scripts/seed-pilot-planning.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/seed-pilot-planning.mjs` | 6,986 B | development, seeding, or verification script (200 lines) |

### scripts/validate-seed.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/validate-seed.mjs` | 5,394 B | development, seeding, or verification script (173 lines) |

### scripts/verify-browser-playwright.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-browser-playwright.mjs` | 25,184 B | development, seeding, or verification script (651 lines) |

### scripts/verify-learning-quiz-ui.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-learning-quiz-ui.mjs` | 5,517 B | development, seeding, or verification script (138 lines) |

### scripts/verify-learning-report-ui.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-learning-report-ui.mjs` | 3,758 B | development, seeding, or verification script (98 lines) |

### scripts/verify-learning-ui-authed.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-learning-ui-authed.mjs` | 5,336 B | development, seeding, or verification script (130 lines) |

### scripts/verify-learning-ui.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-learning-ui.mjs` | 4,171 B | development, seeding, or verification script (112 lines) |

### scripts/verify-learning-write-path.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-learning-write-path.mjs` | 8,577 B | development, seeding, or verification script (204 lines) |

### scripts/verify-p2a2-p2a3-ui.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-p2a2-p2a3-ui.mjs` | 4,050 B | development, seeding, or verification script (100 lines) |

### scripts/verify-p2a4-ui.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-p2a4-ui.mjs` | 3,290 B | development, seeding, or verification script (84 lines) |

### scripts/verify-p2b1-ui.mjs (1 files)

| File | Size | What it contains |
|---|---:|---|
| `scripts/verify-p2b1-ui.mjs` | 2,547 B | development, seeding, or verification script (62 lines) |

### src/App.tsx (1 files)

| File | Size | What it contains |
|---|---:|---|
| `src/App.tsx` | 26,274 B | application configuration / source (568 lines) |

### src/components (17 files)

| File | Size | What it contains |
|---|---:|---|
| `src/components/brand/SomaCampusLogo.tsx` | 4,624 B | application configuration / source (101 lines) |
| `src/components/layout/AppShell.tsx` | 2,742 B | application configuration / source (83 lines) |
| `src/components/layout/Sidebar.tsx` | 8,190 B | application configuration / source (219 lines) |
| `src/components/layout/TopHeader.tsx` | 12,066 B | application configuration / source (281 lines) |
| `src/components/ui/Button.tsx` | 1,925 B | application configuration / source (61 lines) |
| `src/components/ui/Card.tsx` | 2,119 B | application configuration / source (106 lines) |
| `src/components/ui/CommandPalette.tsx` | 4,833 B | application configuration / source (137 lines) |
| `src/components/ui/EmptyState.tsx` | 1,215 B | application configuration / source (42 lines) |
| `src/components/ui/LoadingState.tsx` | 3,123 B | application configuration / source (94 lines) |
| `src/components/ui/Modal.tsx` | 4,564 B | application configuration / source (147 lines) |
| `src/components/ui/ModulePlaceholder.tsx` | 2,422 B | application configuration / source (65 lines) |
| `src/components/ui/PageHeader.tsx` | 1,471 B | application configuration / source (46 lines) |
| `src/components/ui/Sheet.tsx` | 4,698 B | application configuration / source (148 lines) |
| `src/components/ui/SlideToConfirm.tsx` | 3,400 B | application configuration / source (112 lines) |
| `src/components/ui/StatCard.tsx` | 3,024 B | application configuration / source (96 lines) |
| `src/components/ui/StatusPill.tsx` | 1,606 B | application configuration / source (66 lines) |
| `src/components/ui/Toast.tsx` | 3,667 B | application configuration / source (117 lines) |

### src/config (2 files)

| File | Size | What it contains |
|---|---:|---|
| `src/config/navigation.ts` | 5,948 B | application configuration / source (167 lines) |
| `src/config/permissions.ts` | 3,873 B | application configuration / source (153 lines) |

### src/curriculum (20 files)

| File | Size | What it contains |
|---|---:|---|
| `src/curriculum/packs/cambridge_primary/framework.json` | 296 B | configuration / data (7 lines) |
| `src/curriculum/packs/cambridge_primary/index.ts` | 2,734 B | application configuration / source (103 lines) |
| `src/curriculum/packs/cambridge_primary/manifest.json` | 539 B | configuration / data (21 lines) |
| `src/curriculum/packs/cambridge_primary/relationships/prerequisites.json` | 1,840 B | configuration / data (44 lines) |
| `src/curriculum/packs/cambridge_primary/stages.json` | 582 B | configuration / data (8 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/computing/objectives.json` | 1,671 B | configuration / data (47 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/computing/strands.json` | 896 B | configuration / data (32 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/computing/subject.json` | 255 B | configuration / data (7 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/english/objectives.json` | 1,934 B | configuration / data (56 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/english/strands.json` | 1,267 B | configuration / data (34 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/english/subject.json` | 241 B | configuration / data (7 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/global_perspectives/objectives.json` | 1,641 B | configuration / data (47 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/global_perspectives/strands.json` | 1,037 B | configuration / data (38 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/global_perspectives/subject.json` | 277 B | configuration / data (7 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/mathematics/objectives.json` | 3,191 B | configuration / data (92 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/mathematics/strands.json` | 1,610 B | configuration / data (44 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/mathematics/subject.json` | 210 B | configuration / data (7 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/science/objectives.json` | 1,675 B | configuration / data (47 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/science/strands.json` | 1,838 B | configuration / data (52 lines) |
| `src/curriculum/packs/cambridge_primary/subjects/science/subject.json` | 244 B | configuration / data (7 lines) |

### src/lib (7 files)

| File | Size | What it contains |
|---|---:|---|
| `src/lib/aiGateway.ts` | 3,333 B | application configuration / source (109 lines) |
| `src/lib/authContext.tsx` | 5,605 B | application configuration / source (177 lines) |
| `src/lib/financialAudit.ts` | 2,783 B | application configuration / source (76 lines) |
| `src/lib/numberFlow.ts` | 2,490 B | application configuration / source (87 lines) |
| `src/lib/supabase.ts` | 586 B | application configuration / source (15 lines) |
| `src/lib/teacherPrivacy.ts` | 9,336 B | application configuration / source (165 lines) |
| `src/lib/utils.ts` | 640 B | application configuration / source (19 lines) |

### src/main.tsx (1 files)

| File | Size | What it contains |
|---|---:|---|
| `src/main.tsx` | 352 B | application configuration / source (15 lines) |

### src/modules/activities (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/activities/ActivitiesPage.tsx` | 34,509 B | exports: ActivitiesPage (799 lines) |
| `src/modules/activities/activityService.ts` | 13,543 B | exports: toParticipantProjection, activityService; DB: school_activities, activity_enrolments, activity_clearances, students; RPC: enroll_students_in_activity (368 lines) |
| `src/modules/activities/fixtures/activityFixtures.ts` | 3,507 B | exports: INITIAL_ACTIVITIES, INITIAL_ACTIVITY_ENROLMENTS, INITIAL_CLEARANCES (133 lines) |

### src/modules/admin (2 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/admin/AdminOverviewPage.tsx` | 23,019 B | exports: AdminOverviewPage; DB: schools, academic_years, terms, student_enrolments (565 lines) |
| `src/modules/admin/DesignBenchPage.tsx` | 5,118 B | exports: DesignBenchPage (131 lines) |

### src/modules/admissions (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/admissions/AdmissionsQueuePage.tsx` | 21,327 B | exports: AdmissionsQueuePage; DB: classes, streams (452 lines) |
| `src/modules/admissions/AdmitStudentPage.tsx` | 22,435 B | exports: AdmitStudentPage; DB: classes, streams (503 lines) |
| `src/modules/admissions/admissionService.ts` | 16,941 B | exports: AdmissionStatus, AdmissionDocType, AdmissionGuardianInput; DB: admission_applications, admission_application_guardians, admission_application_documents; RPC: approve_admission_application (447 lines) |

### src/modules/attendance (1 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/attendance/BulkAttendanceRegisterPage.tsx` | 20,359 B | exports: BulkAttendanceRegisterPage (483 lines) |

### src/modules/auth (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/auth/LoginPage.tsx` | 8,159 B | exports: LoginPage (220 lines) |
| `src/modules/auth/identity.ts` | 1,580 B | exports: resolveMyEmployeeId; DB: people, employees (44 lines) |
| `src/modules/auth/parentIdentity.ts` | 2,188 B | exports: resolveMyChildIds; DB: people, student_guardians, student_enrolments (55 lines) |

### src/modules/calendar (2 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/calendar/SchoolCalendarPage.tsx` | 23,844 B | exports: SchoolCalendarPage (622 lines) |
| `src/modules/calendar/calendarService.ts` | 16,549 B | exports: CalendarAudience, CalendarEventType, CalendarEvent; DB: people, students, student_enrolments, school_calendars (465 lines) |

### src/modules/classes (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/classes/ClassesPage.tsx` | 37,055 B | exports: ClassesPage; DB: employees (867 lines) |
| `src/modules/classes/classesService.ts` | 19,089 B | exports: StreamSummary, ClassSummary, EnrolledStudentRosterItem; DB: classes, streams, class_teachers, student_enrolments; RPC: assign_class_teacher, transfer_student_enrolment (586 lines) |
| `src/modules/classes/fixtures/classesFixtures.ts` | 1,491 B | exports: INITIAL_CLASSES_DATA, classesFixtureStore (65 lines) |

### src/modules/communication (5 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/communication/AnnouncementsPage.tsx` | 25,903 B | exports: discardAnnouncementDraft, AnnouncementsPage; DB: people (638 lines) |
| `src/modules/communication/MessagesPage.tsx` | 19,826 B | exports: MessagesPage (522 lines) |
| `src/modules/communication/aiDraftService.ts` | 9,325 B | exports: BANNED_WORDS, DraftVisibility, DraftSourceObservation (249 lines) |
| `src/modules/communication/announcementService.ts` | 11,209 B | exports: AnnouncementAudience, AnnouncementPriority, AnnouncementAckResponse; DB: school_announcements, announcement_acknowledgements (298 lines) |
| `src/modules/communication/communicationService.ts` | 25,301 B | exports: ThreadContextType, Thread, ThreadMessage; DB: people, communication_participants, communication_threads, communication_messages; RPC: is_authorised_parent_teacher_contact (664 lines) |

### src/modules/curriculum (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/curriculum/CurriculumExplorerPage.tsx` | 13,895 B | exports: CurriculumExplorerPage (342 lines) |
| `src/modules/curriculum/curriculumImportService.ts` | 12,962 B | exports: ImportValidationResult, ImportExecutionResult, CurriculumImportService; DB: curriculum_frameworks, curriculum_versions, curriculum_stages, curriculum_subjects (385 lines) |
| `src/modules/curriculum/curriculumService.ts` | 8,256 B | exports: ObjectiveFilter, CurriculumService, curriculumService; DB: curriculum_frameworks, curriculum_versions, curriculum_subjects, curriculum_stages (265 lines) |

### src/modules/expenses (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/expenses/ExpensesPage.tsx` | 21,283 B | exports: ExpensesPage (535 lines) |
| `src/modules/expenses/expenseService.ts` | 7,798 B | exports: isUUID, expenseService; DB: school_expense_categories, school_expenses (241 lines) |
| `src/modules/expenses/fixtures/expenseFixtures.ts` | 3,911 B | exports: DEFAULT_EXPENSE_CATEGORIES, INITIAL_EXPENSES, expenseFixtureStore (90 lines) |

### src/modules/fees (5 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/fees/FeeProfilePage.tsx` | 9,992 B | exports: FeeProfilePage (235 lines) |
| `src/modules/fees/FeeSetupPage.tsx` | 20,376 B | exports: FeeSetupPage (494 lines) |
| `src/modules/fees/FeesPage.tsx` | 27,608 B | exports: FeesPage (621 lines) |
| `src/modules/fees/feesService.ts` | 4,005 B | exports: FeeAccountSummaryItem, FeesDashboardViewModel, feesService; DB: student_fee_accounts, student_enrolments (108 lines) |
| `src/modules/fees/fixtures/feesFixtures.ts` | 1,456 B | exports: INITIAL_FEE_ACCOUNTS, feesFixtureStore (59 lines) |

### src/modules/finance (5 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/finance/feeSetupService.ts` | 7,953 B | exports: FeeCategory, FeeClass, FeeStructureApproval; DB: people, terms, classes, fee_categories; RPC: set_fee_structure_approval, generate_charges_from_structures (249 lines) |
| `src/modules/finance/financeService.ts` | 17,989 B | exports: RecordFeePaymentPayload, financeService; DB: fee_categories, student_fee_accounts, fee_payments, student_charges; RPC: record_fee_payment (496 lines) |
| `src/modules/finance/fixtures/feeSetupFixtures.ts` | 557 B | exports: MOCK_TERMS (12 lines) |
| `src/modules/finance/fixtures/financeFixtures.ts` | 5,064 B | exports: INITIAL_FEE_CATEGORIES, INITIAL_CHARGES, INITIAL_PAYMENTS (138 lines) |
| `src/modules/finance/moneyMovementService.ts` | 3,352 B | exports: moneyMovementService (89 lines) |

### src/modules/hr (4 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/hr/HRApprovalsPage.tsx` | 39,104 B | exports: HRApprovalsPage (925 lines) |
| `src/modules/hr/MyHRPage.tsx` | 33,029 B | exports: MyHRPageProps, MyHRPage (771 lines) |
| `src/modules/hr/effectiveLeaveBalances.ts` | 2,085 B | exports: EffectiveLeaveBalanceItem, buildEffectiveLeaveBalances (66 lines) |
| `src/modules/hr/hrService.ts` | 23,913 B | exports: hrService; DB: leave_types, public_holidays, leave_entitlements, leave_requests (697 lines) |

### src/modules/intelligence (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/intelligence/InterventionModal.tsx` | 16,346 B | exports: InterventionModal (409 lines) |
| `src/modules/intelligence/aiIntelligenceAssistant.ts` | 3,767 B | exports: AiDraftIntervention, AiBriefingSynthesis, aiIntelligenceAssistant (103 lines) |
| `src/modules/intelligence/learningIntelligenceService.ts` | 43,800 B | exports: HEURISTIC_MIN_EVIDENCE_FOR_PATTERN, HEURISTIC_FORMAL_SUPPORT_THRESHOLD_PCT, HEURISTIC_MIN_CONCERN_OBSERVATIONS; DB: people, employees, students, student_enrolments (1,139 lines) |

### src/modules/inventory (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/inventory/InventoryPage.tsx` | 97,300 B | exports: InventoryPage (2,113 lines) |
| `src/modules/inventory/InventoryRequestPage.tsx` | 11,371 B | exports: InventoryRequestPage; DB: people (255 lines) |
| `src/modules/inventory/inventoryService.ts` | 34,749 B | exports: InventoryStore, ItemCategory, ConsumableItem; DB: people, stores, item_categories, consumables; RPC: issue_stock_for_request, record_stock_receipt (1,117 lines) |

### src/modules/leadership (4 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/leadership/LiveLessonsMonitorPage.tsx` | 9,435 B | exports: LiveLessonsMonitorPage (213 lines) |
| `src/modules/leadership/SchoolDashboardPage.tsx` | 17,614 B | exports: SchoolDashboardPage (371 lines) |
| `src/modules/leadership/fixtures/leadershipFixtures.ts` | 1,843 B | exports: INITIAL_LEADERSHIP_LESSONS, getInitialLeadershipLessons (56 lines) |
| `src/modules/leadership/leadershipService.ts` | 26,840 B | exports: LeadershipDashboardViewModel, leadershipService, LiveLessonPeriod; DB: schools, terms, student_enrolments, employees (666 lines) |

### src/modules/learning (54 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/learning/AssessmentPackPage.tsx` | 6,038 B | exports: AssessmentPackPageProps, AssessmentPackPage (152 lines) |
| `src/modules/learning/CommunityFeedPanel.tsx` | 7,152 B | exports: CommunityFeedPanelProps, CommunityFeedPanel (201 lines) |
| `src/modules/learning/CommunityPage.tsx` | 2,643 B | exports: CommunityPage; DB: people (71 lines) |
| `src/modules/learning/ExamMarkEntryPage.tsx` | 12,285 B | exports: ExamMarkEntryPageProps, ExamMarkEntryPage (333 lines) |
| `src/modules/learning/ExamPaperBuilderPage.tsx` | 15,464 B | exports: ExamPaperBuilderPageProps, ExamPaperBuilderPage (375 lines) |
| `src/modules/learning/GradingScalePanel.tsx` | 5,913 B | exports: GradingScalePanelProps, GradingScalePanel (170 lines) |
| `src/modules/learning/IssuedReportPage.tsx` | 5,690 B | exports: IssuedReportPageProps, IssuedReportPage (146 lines) |
| `src/modules/learning/LearningCoachPanel.tsx` | 10,164 B | exports: LearningCoachPanelProps, LearningCoachPanel (275 lines) |
| `src/modules/learning/ModerationQueuePanel.tsx` | 3,867 B | exports: ModerationQueuePanelProps, ModerationQueuePanel (111 lines) |
| `src/modules/learning/PeerReviewPanel.tsx` | 5,780 B | exports: PeerReviewPanelProps, PeerReviewPanel (160 lines) |
| `src/modules/learning/ReportCardPage.tsx` | 9,466 B | exports: ReportCardPageProps, ReportCardPage (240 lines) |
| `src/modules/learning/ReportPackDocument.tsx` | 6,077 B | exports: ReportPackDocumentProps, ReportPackDocument (136 lines) |
| `src/modules/learning/ResultsSlipDocument.tsx` | 6,281 B | exports: ResultsSlipDocumentProps, ResultsSlipDocument (148 lines) |
| `src/modules/learning/RubricMarkingPanel.tsx` | 7,203 B | exports: RubricMarkingPanelProps, RubricMarkingPanel (218 lines) |
| `src/modules/learning/StudentAnalyticsPanel.tsx` | 6,515 B | exports: StudentAnalyticsPanelProps, StudentAnalyticsPanel (165 lines) |
| `src/modules/learning/StudentLearningCockpit.tsx` | 10,997 B | exports: StudentLearningCockpitPanels (301 lines) |
| `src/modules/learning/StudentQuizPage.tsx` | 1,978 B | exports: StudentQuizPage (58 lines) |
| `src/modules/learning/StudentQuizPanel.tsx` | 11,716 B | exports: StudentQuizPanelProps, StudentQuizPanel (316 lines) |
| `src/modules/learning/StudentWorkSubmitModal.tsx` | 9,404 B | exports: StudentWorkSubmitModalProps, StudentWorkSubmitModal (279 lines) |
| `src/modules/learning/SuggestionsPanel.tsx` | 5,181 B | exports: SuggestionsPanelProps, SuggestionsPanel (141 lines) |
| `src/modules/learning/TeacherMarkingCockpit.tsx` | 5,830 B | exports: TeacherMarkingCockpitPanels (134 lines) |
| `src/modules/learning/analyticsDomain.ts` | 4,095 B | exports: EvidenceRef, AnalyticsClaim, StudentAnalytics (144 lines) |
| `src/modules/learning/analyticsService.ts` | 3,435 B | exports: analyticsService; DB: learning_results, student_submissions (97 lines) |
| `src/modules/learning/assessmentPackDomain.ts` | 4,971 B | exports: PackKind, ObjectiveMapEntry, PackItemSummary (157 lines) |
| `src/modules/learning/assessmentPackService.ts` | 6,397 B | exports: assessmentPackService; DB: learning_assessment_packs, learning_assessment_items, learning_results (175 lines) |
| `src/modules/learning/communityDomain.ts` | 3,483 B | exports: CommunityPolicy, CommunityType, CapabilityCheck (108 lines) |
| `src/modules/learning/communityService.ts` | 7,413 B | exports: CommunitySpace, communityService; DB: community_policies, learning_communities, community_members, community_posts (201 lines) |
| `src/modules/learning/examDomain.ts` | 1,984 B | exports: ExamDelivery, ExamStatus, ExamSitting (65 lines) |
| `src/modules/learning/examService.ts` | 5,624 B | exports: examService; DB: exam_sittings, student_enrolments, exam_marks, students; RPC: record_exam_mark (164 lines) |
| `src/modules/learning/gradebookService.ts` | 9,956 B | exports: RubricLevel, RubricCriterion, LearningRubric; DB: learning_rubrics, learning_results; RPC: record_learning_result, revise_learning_result (299 lines) |
| `src/modules/learning/gradingDomain.ts` | 6,219 B | exports: ResultFormula, GradeBand, GradingScale (196 lines) |
| `src/modules/learning/gradingService.ts` | 2,465 B | exports: gradingService; DB: grading_scales (79 lines) |
| `src/modules/learning/issuedReportService.ts` | 4,481 B | exports: ReportKind, IssuedReport, ReportSnapshotInput; DB: issued_reports; RPC: issue_term_report (138 lines) |
| `src/modules/learning/learningActivityService.ts` | 5,899 B | exports: LearningActivityType, LearningActivity, CreateLearningActivityInput; DB: learning_activities, learning_activity_objectives (167 lines) |
| `src/modules/learning/learningCoachService.ts` | 10,100 B | exports: LearningCoachSettings, LearningCoachAssignment, CoachConfirmationKind; DB: learning_coach_settings, learning_coach_assignments, learning_coach_confirmations (276 lines) |
| `src/modules/learning/learningCockpitDomain.ts` | 12,107 B | exports: WorkBucket, CockpitWorkItem, StudentLearningProgress (398 lines) |
| `src/modules/learning/learningCockpitService.ts` | 17,367 B | exports: resolveStudentId, learningCockpitService; DB: people, students, online_enrolments, learning_activities (391 lines) |
| `src/modules/learning/markSheetDomain.ts` | 2,894 B | exports: SuggestedMark, MarkSheetParseResult, parseMarkSheetText (86 lines) |
| `src/modules/learning/moderationDomain.ts` | 2,019 B | exports: ModerationReport, canReplyInSpace, peerRequiresModeration (52 lines) |
| `src/modules/learning/moderationService.ts` | 4,325 B | exports: moderationService; DB: community_replies, community_reports (119 lines) |
| `src/modules/learning/paperDraftDomain.ts` | 5,129 B | exports: PaperSectionSpec, PaperStructure, TeacherBrief (181 lines) |
| `src/modules/learning/paperService.ts` | 8,986 B | exports: ExamPaper, PaperVersion, aiDraftPaper; DB: exam_paper_templates, exam_papers, exam_paper_versions, ai_gateway_audit; RPC: approve_exam_paper (275 lines) |
| `src/modules/learning/peerReviewDomain.ts` | 1,991 B | exports: PeerReviewPrompt, PeerReviewTask, PeerReviewResponse (64 lines) |
| `src/modules/learning/peerReviewService.ts` | 4,129 B | exports: peerReviewService; DB: peer_review_tasks, peer_review_responses (122 lines) |
| `src/modules/learning/photoUpload.ts` | 3,061 B | exports: CompressedPhoto, MAX_PHOTO_EDGE, MAX_PHOTO_BYTES (104 lines) |
| `src/modules/learning/promotionDomain.ts` | 1,657 B | exports: PromotionDecision, PromotionRecord, validatePromotion (54 lines) |
| `src/modules/learning/quizDomain.ts` | 5,044 B | exports: QuizQuestionType, QuizQuestion, QuizItem (158 lines) |
| `src/modules/learning/quizService.ts` | 9,921 B | exports: LearningQuiz, QuizAttempt, quizService; DB: learning_quiz_questions, learning_quizzes, learning_quiz_items, learning_quiz_attempts; RPC: start_learning_quiz_attempt, submit_learning_quiz_attempt (283 lines) |
| `src/modules/learning/reportCardDomain.ts` | 4,423 B | exports: ObjectiveScore, ReportAssessmentLine, SubjectReport (138 lines) |
| `src/modules/learning/reportCardService.ts` | 10,293 B | exports: currentAcademicWindow, reportCardService; DB: people, students, academic_years, learning_results (260 lines) |
| `src/modules/learning/resultsSlipDomain.ts` | 2,065 B | exports: ResultsSlipInput, ResultsSlipSnapshot, buildResultsSlip (67 lines) |
| `src/modules/learning/submissionService.ts` | 5,822 B | exports: SubmissionState, SubmissionAttachmentKind, SubmissionAttachment; DB: learning_submissions; RPC: submit_learning_work (183 lines) |
| `src/modules/learning/suggestionDomain.ts` | 3,324 B | exports: SuggestionKind, SuggestionStatus, LearningSuggestion (90 lines) |
| `src/modules/learning/suggestionService.ts` | 3,503 B | exports: suggestionService; DB: learning_suggestions; RPC: decide_learning_suggestion (102 lines) |

### src/modules/notifications (3 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/notifications/NotificationPreferencesPage.tsx` | 7,643 B | exports: NotificationPreferencesPage; DB: people (225 lines) |
| `src/modules/notifications/notificationFanout.ts` | 7,499 B | exports: FanoutResult, CreateEventInput, createEventAndFanOut; DB: communication_threads, notification_events (209 lines) |
| `src/modules/notifications/notificationService.ts` | 9,718 B | exports: NotificationChannel, NotificationStatus, NotificationCategory; DB: people, notification_deliveries, notification_preferences (282 lines) |

### src/modules/online (18 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/online/CatchUpPanel.tsx` | 4,180 B | exports: CatchUpPanelProps, CatchUpPanel (112 lines) |
| `src/modules/online/CentreOpsPage.tsx` | 23,248 B | exports: CentreOpsPage (546 lines) |
| `src/modules/online/OfficeHoursPanel.tsx` | 6,128 B | exports: OfficeHoursPanelProps, OfficeHoursPanel (175 lines) |
| `src/modules/online/OnlineAiPanels.tsx` | 20,199 B | exports: AiBadge, MatchingPanel, PrepSummaryPanel (515 lines) |
| `src/modules/online/OnlineDayPage.tsx` | 8,718 B | exports: OnlineDayPage (203 lines) |
| `src/modules/online/OnlineSessionCockpitPage.tsx` | 17,765 B | exports: OnlineSessionCockpitPage (460 lines) |
| `src/modules/online/StudentOnlineHomePage.tsx` | 13,001 B | exports: StudentOnlineHomePage (314 lines) |
| `src/modules/online/centreOpsService.ts` | 26,536 B | exports: CentreOpsViewerRole, CentreOpsViewer, CentreDayStats; DB: online_sessions, online_session_participants, online_enrolments, student_charges (739 lines) |
| `src/modules/online/officeHoursService.ts` | 5,745 B | exports: OfficeHoursSlot, OfficeHoursBooking, officeHoursService; DB: online_slot_templates, online_bookings (174 lines) |
| `src/modules/online/onlineAcademicService.ts` | 24,478 B | exports: SessionAssignment, CreateSessionAssignmentResult, SessionObservation; DB: employees, online_sessions, learning_objectives, assignments (637 lines) |
| `src/modules/online/onlineAiSchema.ts` | 6,175 B | exports: AiResultClassificationSchema, AiResultClassification, AiProvenanceSchema (195 lines) |
| `src/modules/online/onlineAiService.ts` | 24,226 B | exports: stripBannedWords, createDefaultProvenance, validateAiOutput (770 lines) |
| `src/modules/online/onlineBookingService.ts` | 10,709 B | exports: AcceptedEnrolment, ConfirmedBooking, acceptOffer; DB: online_offers, online_enrolments, online_enquiries, timetable_entries; RPC: confirm_online_booking_atomic (256 lines) |
| `src/modules/online/onlineCentreService.ts` | 14,096 B | exports: OnlineCentreViewerRole, PricingDisplayMode, OnlineProgramme; DB: online_programmes, online_offerings, online_pricing_options, online_enrolments (417 lines) |
| `src/modules/online/onlineClassroomService.ts` | 18,720 B | exports: ClassroomProvider, CLASSROOM_PROVIDERS, ClassroomSignalType; DB: employees, online_sessions, online_session_participants, online_session_signals (515 lines) |
| `src/modules/online/onlineStudentService.ts` | 12,264 B | exports: OnlineHomeSession, OnlineHomeAssignment, OnlineHomeFeedback; DB: people, students, online_session_participants, online_sessions (301 lines) |
| `src/modules/online/onlineTeachingService.ts` | 19,138 B | exports: ParticipationStatus, OnlineSessionSummary, OnlineDaySession; DB: employees, online_sessions, online_session_participants (505 lines) |
| `src/modules/online/sessionRecordingService.ts` | 9,715 B | exports: RecordingProvider, SessionRecording, IngestRecordingInput; DB: online_session_recordings, learning_activities, people, students (253 lines) |

### src/modules/parent (2 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/parent/ParentHomePage.tsx` | 29,029 B | exports: ParentHomePage (627 lines) |
| `src/modules/parent/parentService.ts` | 27,690 B | exports: ParentAcademicInput, toParentAcademicProjection, ParentAttendanceInput; DB: students, student_enrolments, student_attendance_records, student_submissions (745 lines) |

### src/modules/payroll (9 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/payroll/PayrollDashboardPage.tsx` | 23,471 B | exports: PayrollDashboardPage (561 lines) |
| `src/modules/payroll/PayrollVariancePanel.tsx` | 4,746 B | exports: PayrollVariancePanelProps, PayrollVariancePanel (125 lines) |
| `src/modules/payroll/PayslipDocument.tsx` | 10,170 B | exports: PayslipDocument (227 lines) |
| `src/modules/payroll/calculations.ts` | 6,883 B | exports: UG_PAYE_BANDS_2026, SURCHARGE_THRESHOLD, SURCHARGE_RATE (219 lines) |
| `src/modules/payroll/fixtures/payrollFixtures.ts` | 6,654 B | exports: INITIAL_PAYROLL_PERIODS, INITIAL_EMPLOYEE_PAYROLL_PROFILES, INITIAL_PAYROLL_RUNS (225 lines) |
| `src/modules/payroll/payrollItem.ts` | 11,580 B | exports: BuildPayrollItemInput, PayrollItemRecord, buildPayrollItem (323 lines) |
| `src/modules/payroll/payrollService.ts` | 33,867 B | exports: EffectiveTaxConfig, resolveEffectiveTaxConfig, selectEffectiveProfiles; DB: payroll_tax_configurations, payroll_periods, school_payroll_runs, school_payroll_items (907 lines) |
| `src/modules/payroll/payrollVarianceDomain.ts` | 7,793 B | exports: PayrollLine, PayrollRunSnapshot, VarianceFlagCode (248 lines) |
| `src/modules/payroll/payrollVarianceService.ts` | 3,604 B | exports: payrollVarianceService; DB: school_payroll_items, school_payroll_runs (86 lines) |

### src/modules/planning (9 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/planning/SchemeDetailPage.tsx` | 8,213 B | exports: SchemeDetailPage (187 lines) |
| `src/modules/planning/SchemesOfWorkPage.tsx` | 15,492 B | exports: SchemesOfWorkPage; DB: schools, classes, subjects, academic_years (383 lines) |
| `src/modules/planning/TimetableDraftPage.tsx` | 77,369 B | exports: TimetableDraftPageProps, TimetableDraftPage; DB: schools, terms, academic_years, classes (1,724 lines) |
| `src/modules/planning/TimetablePolicyPage.tsx` | 34,406 B | exports: TimetablePolicyPage; DB: schools, subjects, employees, timetable_entries (749 lines) |
| `src/modules/planning/TimetableWizard.tsx` | 30,993 B | exports: TimetableWizard; DB: academic_years, classes, subjects, employees (699 lines) |
| `src/modules/planning/WeekGrid.tsx` | 6,305 B | exports: WeekGridAssignment, BellBand, DEFAULT_BANDS (177 lines) |
| `src/modules/planning/academicPlanningService.ts` | 16,696 B | exports: CreateSchemeInput, CreateUnitInput, CreateSequenceInput; DB: school_curriculum_adoptions, school_curriculum_subject_maps, schemes_of_work, medium_term_plans (526 lines) |
| `src/modules/planning/timetablePolicyService.ts` | 26,342 B | exports: timetablePolicyService; DB: school_timetable_policies, timetable_subject_preferences, teacher_official_subjects, teaching_allocations; RPC: publish_timetable_atomic, approve_timetable_atomic (784 lines) |
| `src/modules/planning/timetableSolverService.ts` | 24,907 B | exports: SolverClassRequirement, SolverPeriodSlot, ScheduledAssignment (687 lines) |

### src/modules/staff (10 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/staff/HireStaffWizardPage.tsx` | 30,741 B | exports: HireStaffWizardPageProps, HireStaffWizardPage (744 lines) |
| `src/modules/staff/StaffDetailPage.tsx` | 36,569 B | exports: StaffDetailPage (848 lines) |
| `src/modules/staff/StaffDirectoryPage.tsx` | 13,940 B | exports: StaffDirectoryPage (347 lines) |
| `src/modules/staff/StaffDocumentUploadModal.tsx` | 5,095 B | exports: StaffDocumentUploadModal (138 lines) |
| `src/modules/staff/StaffEditModal.tsx` | 10,501 B | exports: StaffEditModal (282 lines) |
| `src/modules/staff/StaffExitModal.tsx` | 5,637 B | exports: StaffExitModal (155 lines) |
| `src/modules/staff/StaffLeaveEntitlementModal.tsx` | 6,886 B | exports: StaffLeaveEntitlementModal (201 lines) |
| `src/modules/staff/StaffPayrollEditModal.tsx` | 10,155 B | exports: StaffPayrollEditModal (268 lines) |
| `src/modules/staff/StaffSubjectAppointModal.tsx` | 5,322 B | exports: StaffSubjectAppointModal (151 lines) |
| `src/modules/staff/staffService.ts` | 26,236 B | exports: assertLeadershipRole, staffService; DB: employees, subjects, employee_payroll_profiles, teacher_official_subjects; RPC: hire_staff_member, appoint_teacher_subject (818 lines) |

### src/modules/students (7 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/students/StudentDetailPage.tsx` | 72,618 B | exports: StudentDetailPage (1,473 lines) |
| `src/modules/students/StudentDirectoryPage.tsx` | 8,086 B | exports: StudentDirectoryPage (193 lines) |
| `src/modules/students/StudentEditModal.tsx` | 6,932 B | exports: StudentEditModal (180 lines) |
| `src/modules/students/StudentMedicalEditModal.tsx` | 7,347 B | exports: StudentMedicalEditModal (177 lines) |
| `src/modules/students/StudentTransferModal.tsx` | 7,365 B | exports: StudentTransferModal; DB: classes, streams (206 lines) |
| `src/modules/students/StudentWithdrawModal.tsx` | 6,098 B | exports: StudentWithdrawModal (153 lines) |
| `src/modules/students/studentService.ts` | 27,979 B | exports: StudentDirectoryRow, StudentAttendanceRecord, StudentProfile; DB: student_enrolments, students, student_attendance_records, student_submissions; RPC: guardian_contact_for_viewer, transfer_student_enrolment (838 lines) |

### src/modules/teacher (6 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/teacher/TeacherTodayPage.tsx` | 36,187 B | exports: TeacherTodayPage (796 lines) |
| `src/modules/teacher/TeacherWeekPage.tsx` | 4,928 B | exports: TeacherWeekPage (123 lines) |
| `src/modules/teacher/attendanceCoverage.ts` | 3,663 B | exports: DailyAttendanceSession, DailyAttendanceCoverage, attendanceCoverageKey; DB: student_attendance_sessions (98 lines) |
| `src/modules/teacher/fixtures/teacherFixtures.ts` | 4,472 B | exports: INITIAL_TEACHER_SCHEDULE, getTeacherScheduleFallback, StudentRosterItem (115 lines) |
| `src/modules/teacher/scheduleUtils.ts` | 2,758 B | exports: toDayOfWeek, toHHMM, toLocalYYYYMMDD (75 lines) |
| `src/modules/teacher/teacherService.ts` | 33,692 B | exports: teacherService; DB: people, employees, class_teachers, timetable_entries (854 lines) |

### src/modules/teaching (15 files)

| File | Size | What it contains |
|---|---:|---|
| `src/modules/teaching/AssignmentCreatePage.tsx` | 34,001 B | exports: AssignmentCreatePage; DB: classes, subjects (756 lines) |
| `src/modules/teaching/AssignmentReviewPage.tsx` | 45,899 B | exports: AssignmentReviewPage (981 lines) |
| `src/modules/teaching/AssignmentsListPage.tsx` | 8,291 B | exports: AssignmentsListPage (217 lines) |
| `src/modules/teaching/LessonCockpitPage.tsx` | 21,713 B | exports: LessonCockpitPage (505 lines) |
| `src/modules/teaching/ObjectiveQuickChangeModal.tsx` | 7,482 B | exports: ObjectiveQuickChangeModal (185 lines) |
| `src/modules/teaching/ResourceLibraryPage.tsx` | 30,805 B | exports: ResourceLibraryPage (669 lines) |
| `src/modules/teaching/academicResources.ts` | 5,214 B | exports: AcademicResource, SEED_ACADEMIC_RESOURCES (131 lines) |
| `src/modules/teaching/assignmentDomain.ts` | 5,732 B | exports: CreateAssignmentPayload, validateAssignmentPayload, computeSubmissionMetrics (172 lines) |
| `src/modules/teaching/assignmentService.ts` | 16,548 B | exports: assignmentService; DB: assignments, student_enrolments, online_enrolments, student_submissions (472 lines) |
| `src/modules/teaching/cockpitAttendance.ts` | 2,163 B | exports: CockpitAttendanceStrip, resolveCockpitAttendanceStrip, formatCockpitStripMessage (59 lines) |
| `src/modules/teaching/lessonService.ts` | 9,338 B | exports: LessonSubmitContext, getLessonContext, submitLesson; DB: timetable_entries, lessons, lesson_learning_objectives, teacher_reflections (259 lines) |
| `src/modules/teaching/observationService.ts` | 6,498 B | exports: CreateObservationInput, observationService; DB: teacher_observations (177 lines) |
| `src/modules/teaching/resourceLibraryService.ts` | 6,705 B | exports: ResourceFilter, CreateResourceInput, resourceLibraryService; DB: school_resources (203 lines) |
| `src/modules/teaching/teachingAiSchema.ts` | 5,122 B | exports: FORBIDDEN_GRADING_KEYS, RubricCriterionAiSchema, RubricCriterionAi (132 lines) |
| `src/modules/teaching/teachingAiService.ts` | 26,997 B | exports: AiServiceError, __setTeachingAiTestSeamOverride, CurriculumObjectiveGrounding (726 lines) |

### src/styles (2 files)

| File | Size | What it contains |
|---|---:|---|
| `src/styles/index.css` | 1,765 B | application configuration / source (84 lines) |
| `src/styles/tokens.css` | 2,022 B | application configuration / source (76 lines) |

### src/test (126 files)

| File | Size | What it contains |
|---|---:|---|
| `src/test/academic-evidence-rls.test.ts` | 6,724 B | test suite, ~4 explicit cases (191 lines) |
| `src/test/academic-planning-domain.test.ts` | 2,678 B | test suite, ~4 explicit cases (78 lines) |
| `src/test/activity-firewall.test.ts` | 2,413 B | test suite, ~2 explicit cases (56 lines) |
| `src/test/activity-privacy.test.ts` | 7,840 B | test suite, ~10 explicit cases (207 lines) |
| `src/test/admissions-approve-schema.test.ts` | 3,228 B | test suite, ~4 explicit cases (81 lines) |
| `src/test/admissions-atomicity.test.ts` | 10,476 B | test suite, ~8 explicit cases (260 lines) |
| `src/test/admissions-flow.test.ts` | 13,327 B | test suite, ~9 explicit cases (344 lines) |
| `src/test/ai-draft-flow.test.ts` | 9,606 B | test suite, ~9 explicit cases (244 lines) |
| `src/test/ai-draft.test.ts` | 5,286 B | test suite, ~9 explicit cases (124 lines) |
| `src/test/ai-evidence-no-grading.test.ts` | 3,087 B | test suite, ~3 explicit cases (61 lines) |
| `src/test/ai-loop-negative-tenant.test.ts` | 10,505 B | test suite, ~11 explicit cases (265 lines) |
| `src/test/ai-publication-guard.test.ts` | 2,799 B | test suite, ~5 explicit cases (78 lines) |
| `src/test/ai-teaching-loop-e2e.test.ts` | 33,488 B | test suite, ~2 explicit cases (801 lines) |
| `src/test/allocation-audit.test.ts` | 21,004 B | test suite, ~15 explicit cases (522 lines) |
| `src/test/announcement-service.test.ts` | 10,123 B | test suite, ~10 explicit cases (299 lines) |
| `src/test/assignment-domain.test.ts` | 4,382 B | test suite, ~6 explicit cases (125 lines) |
| `src/test/assignment-service.test.ts` | 6,966 B | test suite, ~3 explicit cases (205 lines) |
| `src/test/attendance-coverage.test.ts` | 11,720 B | test suite, ~10 explicit cases (299 lines) |
| `src/test/audit-identity.test.ts` | 9,048 B | test suite, ~7 explicit cases (272 lines) |
| `src/test/auth-identity-hardening.test.tsx` | 3,953 B | test suite, ~4 explicit cases (119 lines) |
| `src/test/auth-login.test.ts` | 2,276 B | test suite, ~0 explicit cases (56 lines) |
| `src/test/auth-signout-scope.test.tsx` | 1,967 B | test suite, ~1 explicit cases (66 lines) |
| `src/test/bulk-attendance.test.ts` | 4,407 B | test suite, ~2 explicit cases (120 lines) |
| `src/test/calendar-service.test.ts` | 16,598 B | test suite, ~10 explicit cases (483 lines) |
| `src/test/centre-ops.test.ts` | 16,495 B | test suite, ~24 explicit cases (405 lines) |
| `src/test/class-teacher-domain.test.ts` | 3,148 B | test suite, ~3 explicit cases (71 lines) |
| `src/test/class-teacher-rls.test.ts` | 10,049 B | test suite, ~5 explicit cases (274 lines) |
| `src/test/classes-operations.test.ts` | 7,206 B | test suite, ~4 explicit cases (249 lines) |
| `src/test/cockpit-coverage.test.ts` | 4,114 B | test suite, ~9 explicit cases (117 lines) |
| `src/test/communication-service.test.ts` | 16,515 B | test suite, ~13 explicit cases (411 lines) |
| `src/test/curriculum-importer.test.ts` | 2,834 B | test suite, ~5 explicit cases (66 lines) |
| `src/test/curriculum-intelligence-integration.test.ts` | 3,995 B | test suite, ~2 explicit cases (110 lines) |
| `src/test/curriculum-pack-cambridge.test.ts` | 4,567 B | test suite, ~6 explicit cases (100 lines) |
| `src/test/day-over.test.ts` | 1,241 B | test suite, ~6 explicit cases (31 lines) |
| `src/test/design-system.test.tsx` | 5,753 B | test suite, ~10 explicit cases (134 lines) |
| `src/test/edge-ai-auth.test.ts` | 11,181 B | test suite, ~13 explicit cases (318 lines) |
| `src/test/evidence-integrity.test.ts` | 22,512 B | test suite, ~26 explicit cases (514 lines) |
| `src/test/fee-payment-rpc.test.ts` | 7,579 B | test suite, ~9 explicit cases (236 lines) |
| `src/test/finance-allocation.test.ts` | 3,524 B | test suite, ~4 explicit cases (87 lines) |
| `src/test/finance-failure-modes.test.ts` | 14,947 B | test suite, ~29 explicit cases (343 lines) |
| `src/test/fixbatch-f3-access.test.tsx` | 7,655 B | test suite, ~10 explicit cases (190 lines) |
| `src/test/gradebook-separation.test.ts` | 8,018 B | test suite, ~3 explicit cases (217 lines) |
| `src/test/greeting-name.test.ts` | 430 B | test suite, ~0 explicit cases (14 lines) |
| `src/test/helpers/supabaseEnv.ts` | 1,056 B | test suite, ~0 explicit cases (14 lines) |
| `src/test/hr-approvals-operations.test.ts` | 10,315 B | test suite, ~8 explicit cases (321 lines) |
| `src/test/hr-leave.test.ts` | 14,168 B | test suite, ~15 explicit cases (410 lines) |
| `src/test/hr-ui-trust.test.tsx` | 5,051 B | test suite, ~3 explicit cases (145 lines) |
| `src/test/intervention-curriculum-fk.test.ts` | 2,387 B | test suite, ~2 explicit cases (57 lines) |
| `src/test/intervention-service.test.ts` | 5,082 B | test suite, ~3 explicit cases (174 lines) |
| `src/test/inventory-operations.test.ts` | 18,565 B | test suite, ~15 explicit cases (500 lines) |
| `src/test/leadership-live.test.ts` | 7,394 B | test suite, ~3 explicit cases (207 lines) |
| `src/test/learning-analytics.test.ts` | 2,233 B | test suite, ~5 explicit cases (67 lines) |
| `src/test/learning-assessment-pack.test.ts` | 2,956 B | test suite, ~5 explicit cases (97 lines) |
| `src/test/learning-coach.test.ts` | 3,026 B | test suite, ~3 explicit cases (110 lines) |
| `src/test/learning-cockpit.test.ts` | 6,559 B | test suite, ~8 explicit cases (215 lines) |
| `src/test/learning-community.test.ts` | 1,637 B | test suite, ~5 explicit cases (44 lines) |
| `src/test/learning-exam.test.ts` | 1,634 B | test suite, ~4 explicit cases (42 lines) |
| `src/test/learning-gradebook.test.ts` | 2,823 B | test suite, ~6 explicit cases (89 lines) |
| `src/test/learning-grading.test.ts` | 2,544 B | test suite, ~7 explicit cases (84 lines) |
| `src/test/learning-intelligence-domain.test.ts` | 4,219 B | test suite, ~6 explicit cases (107 lines) |
| `src/test/learning-intelligence-rls.test.ts` | 6,588 B | test suite, ~4 explicit cases (180 lines) |
| `src/test/learning-issued-report.test.ts` | 2,283 B | test suite, ~3 explicit cases (65 lines) |
| `src/test/learning-mark-sheet.test.ts` | 1,105 B | test suite, ~3 explicit cases (26 lines) |
| `src/test/learning-moderation.test.ts` | 1,285 B | test suite, ~4 explicit cases (33 lines) |
| `src/test/learning-paper-draft.test.ts` | 1,716 B | test suite, ~3 explicit cases (51 lines) |
| `src/test/learning-peer-review.test.ts` | 1,647 B | test suite, ~5 explicit cases (61 lines) |
| `src/test/learning-photo-upload.test.ts` | 1,269 B | test suite, ~4 explicit cases (34 lines) |
| `src/test/learning-promotion.test.ts` | 1,277 B | test suite, ~3 explicit cases (44 lines) |
| `src/test/learning-quiz.test.ts` | 3,838 B | test suite, ~7 explicit cases (137 lines) |
| `src/test/learning-report-card.test.ts` | 2,100 B | test suite, ~4 explicit cases (53 lines) |
| `src/test/learning-results-slip.test.ts` | 1,870 B | test suite, ~2 explicit cases (49 lines) |
| `src/test/learning-suggestions.test.ts` | 1,729 B | test suite, ~4 explicit cases (62 lines) |
| `src/test/lesson-submit.test.ts` | 9,377 B | test suite, ~7 explicit cases (247 lines) |
| `src/test/money-movement.test.ts` | 1,412 B | test suite, ~1 explicit cases (33 lines) |
| `src/test/monitor-live.test.ts` | 7,077 B | test suite, ~4 explicit cases (199 lines) |
| `src/test/notification-fanout.test.ts` | 17,155 B | test suite, ~10 explicit cases (495 lines) |
| `src/test/notification-service.test.ts` | 10,851 B | test suite, ~8 explicit cases (302 lines) |
| `src/test/number-flow.test.ts` | 922 B | test suite, ~4 explicit cases (28 lines) |
| `src/test/office-hours.test.ts` | 1,763 B | test suite, ~3 explicit cases (66 lines) |
| `src/test/online-academic.test.ts` | 18,627 B | test suite, ~11 explicit cases (515 lines) |
| `src/test/online-ai.test.ts` | 17,100 B | test suite, ~16 explicit cases (394 lines) |
| `src/test/online-booking.test.ts` | 14,069 B | test suite, ~20 explicit cases (384 lines) |
| `src/test/online-centre.test.ts` | 13,000 B | test suite, ~21 explicit cases (338 lines) |
| `src/test/online-classroom.test.ts` | 16,928 B | test suite, ~21 explicit cases (446 lines) |
| `src/test/online-cockpit.test.ts` | 18,150 B | test suite, ~19 explicit cases (465 lines) |
| `src/test/online-hardening.test.ts` | 16,865 B | test suite, ~13 explicit cases (433 lines) |
| `src/test/online-student.test.ts` | 12,819 B | test suite, ~9 explicit cases (355 lines) |
| `src/test/operational-integrity-2c.test.ts` | 6,693 B | test suite, ~6 explicit cases (198 lines) |
| `src/test/parent-home-online-isolation.test.tsx` | 3,447 B | test suite, ~2 explicit cases (111 lines) |
| `src/test/parent-identity.test.ts` | 4,577 B | test suite, ~7 explicit cases (120 lines) |
| `src/test/parent-online.test.ts` | 14,607 B | test suite, ~9 explicit cases (393 lines) |
| `src/test/parent-projection.test.ts` | 25,136 B | test suite, ~11 explicit cases (762 lines) |
| `src/test/payroll-finalized-guard.test.ts` | 4,548 B | test suite, ~8 explicit cases (105 lines) |
| `src/test/payroll-parity.test.ts` | 9,261 B | test suite, ~23 explicit cases (223 lines) |
| `src/test/payroll-reconciliation.test.ts` | 8,049 B | test suite, ~10 explicit cases (208 lines) |
| `src/test/payroll-review-fixes.test.tsx` | 10,180 B | test suite, ~7 explicit cases (319 lines) |
| `src/test/payroll-snapshot.test.ts` | 18,588 B | test suite, ~12 explicit cases (468 lines) |
| `src/test/payroll-variance.test.ts` | 2,446 B | test suite, ~4 explicit cases (61 lines) |
| `src/test/phase7-ui-pages.test.tsx` | 10,385 B | test suite, ~8 explicit cases (264 lines) |
| `src/test/phase9-governance-intent.test.ts` | 11,943 B | test suite, ~8 explicit cases (329 lines) |
| `src/test/pre-lesson-briefing.test.ts` | 8,623 B | test suite, ~2 explicit cases (244 lines) |
| `src/test/recorder-label.test.ts` | 654 B | test suite, ~3 explicit cases (16 lines) |
| `src/test/resource-library-tenant.test.tsx` | 7,124 B | test suite, ~8 explicit cases (189 lines) |
| `src/test/session-recordings.test.ts` | 1,840 B | test suite, ~4 explicit cases (67 lines) |
| `src/test/session10-integrity.test.ts` | 5,316 B | test suite, ~4 explicit cases (148 lines) |
| `src/test/setup.ts` | 2,009 B | test suite, ~2 explicit cases (53 lines) |
| `src/test/staff-dossier.test.ts` | 13,992 B | test suite, ~8 explicit cases (402 lines) |
| `src/test/staff-hire-compensation.test.ts` | 5,800 B | test suite, ~4 explicit cases (179 lines) |
| `src/test/staff-modals-role.test.tsx` | 5,165 B | test suite, ~4 explicit cases (182 lines) |
| `src/test/staff-payroll-leave-editor.test.ts` | 9,136 B | test suite, ~7 explicit cases (288 lines) |
| `src/test/student-counts.test.ts` | 5,955 B | test suite, ~3 explicit cases (152 lines) |
| `src/test/student-dossier.test.ts` | 24,506 B | test suite, ~14 explicit cases (699 lines) |
| `src/test/student-evidence.test.ts` | 6,028 B | test suite, ~2 explicit cases (169 lines) |
| `src/test/student-print-tabs.test.tsx` | 5,299 B | test suite, ~2 explicit cases (193 lines) |
| `src/test/student-profile.test.ts` | 8,129 B | test suite, ~9 explicit cases (206 lines) |
| `src/test/supabase-connection.test.ts` | 2,317 B | test suite, ~0 explicit cases (47 lines) |
| `src/test/teacher-clockin.test.ts` | 966 B | test suite, ~2 explicit cases (24 lines) |
| `src/test/teacher-privacy.test.tsx` | 21,648 B | test suite, ~32 explicit cases (560 lines) |
| `src/test/teacher-schedule-live.test.ts` | 8,229 B | test suite, ~10 explicit cases (210 lines) |
| `src/test/teaching-ai-grounding.test.ts` | 8,536 B | test suite, ~11 explicit cases (221 lines) |
| `src/test/teaching-ai-provider.test.ts` | 13,767 B | test suite, ~23 explicit cases (393 lines) |
| `src/test/teaching-allocation.test.ts` | 14,313 B | test suite, ~7 explicit cases (416 lines) |
| `src/test/teaching-identity-failclosed.test.tsx` | 19,743 B | test suite, ~15 explicit cases (492 lines) |
| `src/test/timetable-policy.test.ts` | 26,144 B | test suite, ~14 explicit cases (597 lines) |
| `src/test/timetable-wizard.test.tsx` | 4,267 B | test suite, ~3 explicit cases (119 lines) |
| `src/test/toast-confirm.test.tsx` | 1,771 B | test suite, ~2 explicit cases (45 lines) |

### src/types (1 files)

| File | Size | What it contains |
|---|---:|---|
| `src/types/domain.ts` | 44,245 B | application configuration / source (1,685 lines) |

### src/vite-env.d.ts (1 files)

| File | Size | What it contains |
|---|---:|---|
| `src/vite-env.d.ts` | 205 B | application configuration / source (10 lines) |

### supabase/config.toml (1 files)

| File | Size | What it contains |
|---|---:|---|
| `supabase/config.toml` | 15,831 B | application configuration / source (420 lines) |

### supabase/functions (6 files)

| File | Size | What it contains |
|---|---:|---|
| `supabase/functions/ai-teaching-assistant/aiSchemas.ts` | 3,991 B | application configuration / source (108 lines) |
| `supabase/functions/ai-teaching-assistant/aiSchemasExtra.ts` | 2,585 B | application configuration / source (82 lines) |
| `supabase/functions/ai-teaching-assistant/guard.ts` | 6,784 B | application configuration / source (191 lines) |
| `supabase/functions/ai-teaching-assistant/index.ts` | 27,966 B | application configuration / source (781 lines) |
| `supabase/functions/ai-teaching-assistant/provider.ts` | 3,285 B | application configuration / source (99 lines) |
| `supabase/functions/recording-webhook/index.ts` | 3,072 B | application configuration / source (91 lines) |

### supabase/migrations (110 files)

| File | Size | What it contains |
|---|---:|---|
| `supabase/migrations/20260903000000_somacampus_core_schema.sql` | 16,304 B | migration; tables: organisations, schools, roles, permissions (396 lines) |
| `supabase/migrations/20260903000001_class_teacher_model.sql` | 12,193 B | migration; tables: class_teachers, subject_teachers, student_attendance_audit_logs; functions: log_attendance_record_correction, is_authorised_daily_attendance_recorder (320 lines) |
| `supabase/migrations/20260904000000_teacher_loop_hardening.sql` | 4,629 B | migration; functions: prevent_dual_class_stream_assignment (106 lines) |
| `supabase/migrations/20260905000000_enrolment_read_access.sql` | 1,059 B | migration (17 lines) |
| `supabase/migrations/20260906000000_lesson_submit_hardening.sql` | 1,348 B | migration (24 lines) |
| `supabase/migrations/20260907000000_students_read_access.sql` | 634 B | migration (10 lines) |
| `supabase/migrations/20260908000000_phase4_learning_evidence.sql` | 12,756 B | migration; tables: assignments, student_submissions, teacher_observations, academic_assessment_audit_logs; functions: log_academic_score_correction, is_authorised_assignment_creator (344 lines) |
| `supabase/migrations/20260908000001_phase4_rls_hardening.sql` | 3,258 B | migration; functions: log_academic_score_correction, is_authorised_assignment_creator (117 lines) |
| `supabase/migrations/20260909000000_phase5_learning_intelligence.sql` | 7,989 B | migration; tables: interventions, intervention_evidence, intervention_audit_logs; functions: trg_fn_intervention_status_audit, is_authorised_intervention_creator (218 lines) |
| `supabase/migrations/20260910000000_phase6_curriculum_engine.sql` | 8,928 B | migration; tables: curriculum_frameworks, curriculum_versions, curriculum_subjects, curriculum_stages (201 lines) |
| `supabase/migrations/20260910000001_phase6_academic_planning.sql` | 11,480 B | migration; tables: school_curriculum_adoptions, school_curriculum_subject_maps, schemes_of_work, medium_term_plans (275 lines) |
| `supabase/migrations/20260911000000_phase7_school_finance.sql` | 16,831 B | migration; tables: fee_categories, fee_structures, student_charges, payment_allocations; functions: refresh_student_fee_account, prevent_financial_audit_mutation, has_school_finance_access (382 lines) |
| `supabase/migrations/20260911000001_phase7_payroll_and_hr.sql` | 18,543 B | migration; tables: payroll_tax_configurations, employee_payroll_profiles, payroll_periods, school_payroll_runs; functions: guard_finalised_payroll_items, guard_payroll_run_status, rpc_calculate_leave_working_days (417 lines) |
| `supabase/migrations/20260912000000_fix_finance_role_key.sql` | 1,121 B | migration; functions: has_school_finance_access (25 lines) |
| `supabase/migrations/20260912000001_fix_intervention_effective_to.sql` | 2,918 B | migration; functions: is_authorised_intervention_creator (86 lines) |
| `supabase/migrations/20260912000002_fee_structures_remediation.sql` | 2,753 B | migration; tables: was, fee_categories (60 lines) |
| `supabase/migrations/20260912000003_planning_with_check_split.sql` | 16,227 B | migration (444 lines) |
| `supabase/migrations/20260912000004_finalized_payroll_coherence.sql` | 6,359 B | migration; functions: guard_finalized_payroll_coherence, guard_finalized_run_coherence (155 lines) |
| `supabase/migrations/20260912000005_payroll_item_calculation_snapshot.sql` | 2,197 B | migration (36 lines) |
| `supabase/migrations/20260912000006_school_scoped_employee_identity.sql` | 3,790 B | migration; functions: current_employee_id_for_school, current_employee_id (100 lines) |
| `supabase/migrations/20260912000007_drop_legacy_planning_reads.sql` | 1,291 B | migration (19 lines) |
| `supabase/migrations/20260912000008_fee_currency.sql` | 1,203 B | migration; tables: IF (16 lines) |
| `supabase/migrations/20260912000009_function_search_path.sql` | 1,156 B | migration (16 lines) |
| `supabase/migrations/20260912000010_financial_audit_insert.sql` | 835 B | migration (12 lines) |
| `supabase/migrations/20260913000000_parent_guardian_access.sql` | 3,536 B | migration; functions: current_guardian_student_ids_for_school (80 lines) |
| `supabase/migrations/20260913000001_guardian_read_access.sql` | 5,245 B | migration (109 lines) |
| `supabase/migrations/20260913000002_guardian_staff_scope.sql` | 923 B | migration (18 lines) |
| `supabase/migrations/20260913000003_school_announcements.sql` | 12,933 B | migration; tables: school_announcements, announcement_acknowledgements; functions: can_view_school_announcement (290 lines) |
| `supabase/migrations/20260913000004_notifications.sql` | 16,219 B | migration; tables: notification_events, notification_deliveries, notification_preferences; functions: create_attendance_notification_event (362 lines) |
| `supabase/migrations/20260913000005_messaging.sql` | 17,658 B | migration; tables: communication_threads, communication_participants, communication_messages, communication_reads; functions: is_thread_participant, is_authorised_parent_teacher_contact (394 lines) |
| `supabase/migrations/20260913000006_thread_creator_check.sql` | 1,590 B | migration; functions: is_thread_creator (35 lines) |
| `supabase/migrations/20260913000007_calendar_audience_rls.sql` | 3,750 B | migration; functions: can_view_calendar_event (68 lines) |
| `supabase/migrations/20260913000008_observation_visibility_rls.sql` | 2,070 B | migration (37 lines) |
| `supabase/migrations/20260913000009_notify_fanout_rpc.sql` | 15,831 B | migration; functions: create_event_and_fan_out (360 lines) |
| `supabase/migrations/20260914000000_online_centre.sql` | 36,142 B | migration; tables: IF, online_programmes, online_offerings, online_pricing_options; functions: online_centre_is_staff, online_centre_can_write, online_centre_is_learner (770 lines) |
| `supabase/migrations/20260914000001_online_admissions.sql` | 10,180 B | migration; tables: IF, online_enquiries, online_consultations, online_offers (186 lines) |
| `supabase/migrations/20260914000002_online_session_notes.sql` | 2,334 B | migration (42 lines) |
| `supabase/migrations/20260914000003_online_academic_links.sql` | 2,340 B | migration (43 lines) |
| `supabase/migrations/20260914000004_classroom_signals.sql` | 7,252 B | migration; tables: IF, online_session_signals; functions: online_classroom_signal_can_write (144 lines) |
| `supabase/migrations/20260915000000_online_cross_tenant_integrity.sql` | 9,452 B | migration; functions: check_online_cross_tenant_integrity (186 lines) |
| `supabase/migrations/20260915000001_online_rls_hardening.sql` | 11,744 B | migration; functions: online_centre_is_leadership, online_centre_my_student_id_for_school (269 lines) |
| `supabase/migrations/20260915000002_online_academic_safe_origin.sql` | 9,560 B | migration; functions: is_authorised_assignment_creator (260 lines) |
| `supabase/migrations/20260915000003_online_transactions_and_payroll_bridge.sql` | 12,241 B | migration; tables: online_session_payroll_claims; functions: record_online_session_payroll_claim, accept_online_offer_atomic, confirm_online_booking_atomic (362 lines) |
| `supabase/migrations/20260915000004_school_timetable_policies.sql` | 8,937 B | migration; tables: school_timetable_policies, timetable_subject_preferences; functions: check_timetable_policy_cross_tenant_integrity, publish_timetable_atomic, is_staff_in_school (229 lines) |
| `supabase/migrations/20260915000005_timetable_and_booking_security_hardening.sql` | 12,570 B | migration; functions: publish_timetable_atomic, confirm_online_booking_atomic, record_online_session_payroll_claim (393 lines) |
| `supabase/migrations/20260916000000_official_teaching_subjects_and_allocations.sql` | 26,266 B | migration; tables: teacher_official_subjects, teaching_allocations; functions: check_official_subject_tenant_integrity, check_teaching_allocation_subject_eligibility, approve_teaching_allocations_atomic (746 lines) |
| `supabase/migrations/20260916000001_phase9_fixbatch.sql` | 34,110 B | migration; functions: is_staff_in_school, is_leadership_in_school, confirm_online_booking_atomic (883 lines) |
| `supabase/migrations/20260916000002_online_school_resolution.sql` | 9,418 B | migration; functions: check_online_cross_tenant_integrity, online_centre_my_student_id_for_school (199 lines) |
| `supabase/migrations/20260917000000_people_operations.sql` | 27,228 B | migration; tables: IF, student_medical, student_emergency_contacts, admission_counters; functions: generate_admission_number, approve_admission_application (669 lines) |
| `supabase/migrations/20260917000001_enrolment_interval_history.sql` | 7,427 B | migration; functions: transfer_student_enrolment, withdraw_student (208 lines) |
| `supabase/migrations/20260917000002_staff_operations.sql` | 11,047 B | migration; functions: hire_staff_member, exit_staff_member, appoint_teacher_subject (329 lines) |
| `supabase/migrations/20260917000003_daily_operations.sql` | 5,599 B | migration; functions: assign_class_teacher (154 lines) |
| `supabase/migrations/20260917000004_school_inventory_and_assets.sql` | 26,603 B | migration; tables: stores, item_categories, consumables, equipment_assets; functions: prevent_stock_movement_mutation, record_stock_receipt, issue_stock_for_request (719 lines) |
| `supabase/migrations/20260917000005_guardian_contact_gate.sql` | 5,194 B | migration; functions: guardian_contact_for_viewer (134 lines) |
| `supabase/migrations/20260918000000_admissions_auth_and_isolation.sql` | 12,124 B | migration; functions: is_admin_or_principal_in_school, approve_admission_application (333 lines) |
| `supabase/migrations/20260918000001_enrolment_exit_notes.sql` | 2,364 B | migration; functions: withdraw_student (74 lines) |
| `supabase/migrations/20260918000002_role_permissions_rls.sql` | 656 B | migration (15 lines) |
| `supabase/migrations/20260919000000_ai_teaching_loop_hardening.sql` | 8,184 B | migration; tables: school_resources; functions: trg_fn_enforce_assignment_ai_publication_gate (199 lines) |
| `supabase/migrations/20260919000001_seed_primary_five_assignment.sql` | 2,571 B | migration (95 lines) |
| `supabase/migrations/20260919000002_fix_teacher_observations_rls.sql` | 2,028 B | migration (47 lines) |
| `supabase/migrations/20260919000003_roles_and_teacher_observations_rls.sql` | 1,827 B | migration (50 lines) |
| `supabase/migrations/20260920000000_intervention_status_default_draft.sql` | 878 B | migration (14 lines) |
| `supabase/migrations/20260921000000_resolve_my_app_roles.sql` | 935 B | migration; functions: resolve_my_app_roles (23 lines) |
| `supabase/migrations/20260922000000_fix_approve_admission_schema.sql` | 6,177 B | migration; functions: approve_admission_application (184 lines) |
| `supabase/migrations/20260922000001_record_fee_payment.sql` | 7,923 B | migration; functions: record_fee_payment (207 lines) |
| `supabase/migrations/20260922000002_record_fee_payment_tmp_fix.sql` | 7,829 B | migration; functions: record_fee_payment (206 lines) |
| `supabase/migrations/20260922000003_record_fee_payment_no_delete.sql` | 7,923 B | migration; functions: record_fee_payment (207 lines) |
| `supabase/migrations/20260922000004_calendar_writes.sql` | 1,869 B | migration (41 lines) |
| `supabase/migrations/20260922000005_stock_request_leadership_file.sql` | 1,040 B | migration (22 lines) |
| `supabase/migrations/20260922000006_announcement_multi_audience.sql` | 6,501 B | migration; functions: can_view_school_announcement (168 lines) |
| `supabase/migrations/20260922000007_academic_year_term_policies.sql` | 2,614 B | migration (66 lines) |
| `supabase/migrations/20260922000008_timetable_publish_rpc_and_people_dedupe.sql` | 7,463 B | migration; functions: create_timetable_with_entries (172 lines) |
| `supabase/migrations/20260922000009_create_timetable_with_entries_meta.sql` | 4,142 B | migration; functions: create_timetable_with_entries (104 lines) |
| `supabase/migrations/20260922000010_create_timetable_reviewed_inactive.sql` | 4,652 B | migration; functions: create_timetable_with_entries (113 lines) |
| `supabase/migrations/20260922000011_fee_setup_approval.sql` | 12,565 B | migration; functions: is_fee_approver_in_school, set_fee_structure_approval, generate_charges_from_structures (296 lines) |
| `supabase/migrations/20260922000012_fee_approval_rpc_fix.sql` | 1,974 B | migration; functions: set_fee_structure_approval (53 lines) |
| `supabase/migrations/20260922000013_generate_charges_count_fix.sql` | 4,854 B | migration; functions: generate_charges_from_structures (120 lines) |
| `supabase/migrations/20260922000014_activity_enrolment_billing.sql` | 7,632 B | migration; functions: enroll_students_in_activity (175 lines) |
| `supabase/migrations/20260922000015_timetable_scorecard_attestation.sql` | 4,286 B | migration; functions: approve_timetable_atomic (114 lines) |
| `supabase/migrations/20260922000016_drop_legacy_approve_overload.sql` | 759 B | migration (12 lines) |
| `supabase/migrations/20260922000017_auto_bill_new_enrolments.sql` | 5,136 B | migration; functions: bill_new_enrolment (129 lines) |
| `supabase/migrations/20260922000018_allocation_pair_uniqueness.sql` | 1,781 B | migration (48 lines) |
| `supabase/migrations/20260922000019_subjects_leadership_write_policy.sql` | 468 B | migration (9 lines) |
| `supabase/migrations/20260922000020_class_teachers_halfopen_ranges.sql` | 4,806 B | migration; functions: prevent_dual_class_stream_assignment, assign_class_teacher (141 lines) |
| `supabase/migrations/20260922000021_seed_staff_payroll_profiles.sql` | 2,459 B | migration (86 lines) |
| `supabase/migrations/20260922000023_learning_spine_origins.sql` | 8,419 B | migration; functions: is_authorised_assignment_creator (246 lines) |
| `supabase/migrations/20260922000024_learning_activities.sql` | 6,747 B | migration; tables: learning_activities, learning_activity_objectives (177 lines) |
| `supabase/migrations/20260922000025_learning_submissions_storage.sql` | 9,749 B | migration; tables: learning_submissions, learning_submission_attachments; functions: submit_learning_work (272 lines) |
| `supabase/migrations/20260922000026_learning_results_rubrics.sql` | 7,609 B | migration; tables: learning_rubrics, learning_results; functions: compute_rubric_total, record_learning_result (190 lines) |
| `supabase/migrations/20260922000027_learning_coach.sql` | 9,445 B | migration; tables: learning_coach_settings, learning_coach_assignments, learning_coach_confirmations (219 lines) |
| `supabase/migrations/20260922000028_office_hours_booking.sql` | 1,907 B | migration; functions: enforce_office_hours_capacity (50 lines) |
| `supabase/migrations/20260922000029_online_session_recordings.sql` | 4,107 B | migration; tables: online_session_recordings (92 lines) |
| `supabase/migrations/20260922000030_learning_coach_settings_unique.sql` | 1,225 B | migration (35 lines) |
| `supabase/migrations/20260922000031_learning_quizzes.sql` | 17,253 B | migration; tables: learning_quiz_questions, learning_quizzes, learning_quiz_items, learning_quiz_attempts; functions: score_quiz_answers, submit_learning_quiz_attempt (469 lines) |
| `supabase/migrations/20260922000032_quiz_learner_read.sql` | 2,717 B | migration; functions: get_quiz_answer_keys (72 lines) |
| `supabase/migrations/20260922000033_quiz_scoring_fix.sql` | 3,956 B | migration; functions: submit_learning_quiz_attempt, start_learning_quiz_attempt (127 lines) |
| `supabase/migrations/20260922000034_quiz_behaviour.sql` | 6,074 B | migration; functions: submit_learning_quiz_attempt, start_learning_quiz_attempt (174 lines) |
| `supabase/migrations/20260922000035_advanced_rubrics.sql` | 4,741 B | migration; functions: compute_rubric_total, revise_learning_result, moderate_learning_result (133 lines) |
| `supabase/migrations/20260922000036_assessment_packs.sql` | 5,250 B | migration; tables: learning_assessment_packs, learning_assessment_items (122 lines) |
| `supabase/migrations/20260922000037_learning_suggestions.sql` | 4,132 B | migration; tables: learning_suggestions; functions: decide_learning_suggestion (115 lines) |
| `supabase/migrations/20260922000038_community_layer.sql` | 8,186 B | migration; tables: community_policies, learning_communities, community_members, community_posts; functions: community_peer_allowed (211 lines) |
| `supabase/migrations/20260922000039_community_rls_fix.sql` | 3,140 B | migration; functions: is_community_member, is_school_staff_role (85 lines) |
| `supabase/migrations/20260922000040_peer_review.sql` | 4,052 B | migration; tables: peer_review_tasks, peer_review_responses (95 lines) |
| `supabase/migrations/20260922000041_moderated_peer.sql` | 3,990 B | migration; tables: community_replies, community_reports (81 lines) |
| `supabase/migrations/20260922000042_grading_scales.sql` | 1,661 B | migration; tables: grading_scales (37 lines) |
| `supabase/migrations/20260922000043_exam_sittings.sql` | 5,018 B | migration; tables: exam_sittings, exam_marks; functions: record_exam_mark (130 lines) |
| `supabase/migrations/20260922000044_issued_reports.sql` | 4,605 B | migration; tables: issued_reports; functions: prevent_issued_report_mutation, issue_term_report (130 lines) |
| `supabase/migrations/20260922000045_exam_papers.sql` | 5,781 B | migration; tables: exam_paper_templates, exam_papers, exam_paper_versions; functions: approve_exam_paper (140 lines) |
| `supabase/migrations/20260922000046_promotion_records.sql` | 2,165 B | migration; tables: promotion_records (53 lines) |
| `supabase/migrations/20260922000047_ai_gateway_audit.sql` | 1,470 B | migration; tables: ai_gateway_audit (42 lines) |

### supabase/seed.sql (1 files)

| File | Size | What it contains |
|---|---:|---|
| `supabase/seed.sql` | 24,143 B | migration (591 lines) |
