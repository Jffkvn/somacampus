import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { canAccessPath } from '../lib/teacherPrivacy';
import { NAVIGATION_CONFIG } from '../config/navigation';
import { changeWords, moneyShort, type TodayReport } from '../modules/schoolReports/schoolReportsService';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../lib/supabase', () => ({ supabase: { rpc } }));
vi.mock('../lib/authContext', () => ({ useAuth: () => ({ schoolId: 'school-1', role: 'principal' }) }));
vi.mock('../lib/useSchoolIdentity', () => ({ useSchoolIdentity: () => ({ name: 'SomaCampus School' }) }));

import { SchoolReportsTodayPage, attentionRows } from '../modules/schoolReports/SchoolReportsTodayPage';
import { AttendanceReportPage } from '../modules/schoolReports/AttendanceReportPage';
import { MoneyReportPage } from '../modules/schoolReports/MoneyReportPage';
import { StaffReportPage } from '../modules/schoolReports/StaffReportPage';
import { SuppliesReportPage, lastsWords } from '../modules/schoolReports/SuppliesReportPage';
import { MyClassReportPage } from '../modules/schoolReports/MyClassReportPage';
import { ResultsReportPage, changeCell, subjectHighlights } from '../modules/schoolReports/ResultsReportPage';
import type { ResultsReport } from '../modules/schoolReports/schoolReportsService';

const today: TodayReport = {
  today: '2026-10-23',
  attendanceToday: 94,
  attendanceSameDayLastWeek: 92,
  feesThisWeek: null,
  feesLastWeek: null,
  lessonsThisWeek: { scheduled: 20, recorded: 17 },
  lessonsLastWeek: { scheduled: 20, recorded: 16 },
  oftenAbsent: 3,
  registersNotTaken: ['Year 3 Green', 'KG 2'],
  lowStock: [{ name: 'Chalk', left: 2, unit: 'boxes' }],
  waitingApproval: { leave: 1, supplies: 0 },
  week: [{ day: '2026-10-19', rate: 95 }, { day: '2026-10-20', rate: 86 }],
};

describe('school reports access', () => {
  it('only the principal and admin open reports', () => {
    for (const role of ['principal', 'admin'] as const) {
      expect(canAccessPath(role, '/school-reports')).toBe(true);
      expect(canAccessPath(role, '/school-reports/attendance')).toBe(true);
    }
    for (const role of ['teacher', 'parent', 'student', 'bursar'] as const) {
      expect(canAccessPath(role, '/school-reports')).toBe(false);
      expect(canAccessPath(role, '/school-reports/attendance')).toBe(false);
    }
  });

  it('the bursar opens the money report and nothing else in reports', () => {
    expect(canAccessPath('bursar', '/school-reports/results')).toBe(false);
    expect(canAccessPath('bursar', '/school-reports/staff')).toBe(true);
    expect(canAccessPath('teacher', '/school-reports/my-class')).toBe(true);
    expect(canAccessPath('teacher', '/school-reports/supplies')).toBe(false);
    for (const role of ['parent', 'student', 'bursar'] as const) expect(canAccessPath(role, '/school-reports/my-class')).toBe(false);
    expect(canAccessPath('teacher', '/school-reports/staff')).toBe(false);
    expect(canAccessPath('parent', '/school-reports/staff')).toBe(false);
    expect(canAccessPath('teacher', '/school-reports/results')).toBe(false);
    expect(canAccessPath('principal', '/school-reports/results')).toBe(true);
    expect(canAccessPath('bursar', '/school-reports/money')).toBe(true);
    expect(canAccessPath('principal', '/school-reports/money')).toBe(true);
    expect(canAccessPath('admin', '/school-reports/money')).toBe(true);
    for (const role of ['teacher', 'parent', 'student'] as const) {
      expect(canAccessPath(role, '/school-reports/money')).toBe(false);
    }
    const money = NAVIGATION_CONFIG.find((n) => n.id === 'school_reports')?.subItems?.find((s) => s.href === '/school-reports/money');
    expect(money?.roles).toContain('bursar');
  });

  it('Reports is one menu with Overview, Money, Results and Attendance', () => {
    const group = NAVIGATION_CONFIG.find((n) => n.id === 'school_reports');
    expect(group?.href).toBeUndefined();
    expect(group?.subItems?.map((s) => s.label)).toEqual(['Overview', 'Money', 'Results', 'Attendance', 'Staff', 'Supplies', 'Class report']);
    expect(group?.subItems?.find((s) => s.label === 'Overview')).toMatchObject({ href: '/school-reports', exact: true, roles: ['principal', 'admin'] });
    for (const s of group?.subItems ?? []) {
      if (s.label !== 'Money' && s.label !== 'Staff') expect(s.roles).not.toContain('bursar');
    }
  });
});

describe('report wording', () => {
  it('words changes plainly', () => {
    expect(changeWords(94, 92)).toEqual({ text: '↑ 2 points', tone: 'up' });
    expect(changeWords(90, 91)).toEqual({ text: '↓ 1 point', tone: 'down' });
    expect(changeWords(90, 90)?.tone).toBe('same');
    expect(changeWords(90, null)).toBeNull();
    expect(moneyShort(4_200_000)).toBe('4.2M');
  });

  it('lists what needs attention today', () => {
    const rows = attentionRows(today);
    expect(rows[0]).toMatchObject({ label: 'Registers not taken', value: '2', detail: 'Year 3 Green, KG 2', urgent: true });
    expect(rows[1]).toMatchObject({ value: '3' });
    expect(rows[2]).toMatchObject({ value: '1 item' });
    expect(rows[3]).toMatchObject({ value: '1 · leave' });
  });
});

describe('report screens', () => {
  beforeEach(() => rpc.mockReset());

  it('Today shows the numbers and hides fees when the database gives none', async () => {
    rpc.mockResolvedValue({ data: today, error: null });
    render(<MemoryRouter><SchoolReportsTodayPage /></MemoryRouter>);
    expect(await screen.findByText('Today at SomaCampus School')).toBeTruthy();
    expect(screen.getByText('94%')).toBeTruthy();
    expect(screen.getByText('↑ 2 points on last Friday')).toBeTruthy();
    expect(screen.getByText('85%')).toBeTruthy();
    expect(screen.queryByText('Fees received this week')).toBeNull();
    expect(rpc).toHaveBeenCalledWith('report_today', { p_school_id: 'school-1' });
  });

  it('a refusal from the database shows as an error, not empty numbers', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Only the principal or admin can see school reports.' } });
    render(<MemoryRouter><AttendanceReportPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Only the principal or admin can see school reports.')).toBeTruthy();
  });

  it('Attendance lists classes lowest first and the often-absent pupils', async () => {
    rpc.mockResolvedValue({
      data: {
        from: '2026-09-01', to: '2026-10-23', rate: 93, previousRate: 92, lateCount: 31, registersOnTime: 97,
        byClass: [
          { classId: 'a', streamId: null, label: 'Year 1', rate: 95, recorded: 100 },
          { classId: 'b', streamId: 's', label: 'Year 3 Green', rate: 86, recorded: 90 },
        ],
        oftenAbsent: [{ studentId: 'p1', name: 'Trevor Okello', class: 'Year 3 Green', absentDays: 7, recordedDays: 38, absentPct: 18.4 }],
      },
      error: null,
    });
    render(<MemoryRouter><AttendanceReportPage /></MemoryRouter>);
    expect(await screen.findByText('Trevor Okello')).toBeTruthy();
    expect(screen.getByText('7 days · 18%')).toBeTruthy();
    const byClass = document.getElementById('byclass-section')!;
    const labels = Array.from(byClass.querySelectorAll('span.font-bold')).map((n) => n.textContent).filter((t) => /^(Year 1|Year 3 Green)$/.test(t ?? ''));
    expect(labels).toEqual(['Year 3 Green', 'Year 1']);
  });

  it('Money shows the term, the classes and who owes in the class that owes most', async () => {
    rpc.mockResolvedValue({
      data: {
        term: { id: 't1', name: 'Term 1', start: '2026-09-01', end: '2026-12-18' },
        terms: [{ id: 't1', name: '2026 · Term 1' }],
        pupils: 13, expected: 14_000_000, received: 4_200_000, owed: 9_800_000, pupilsOwing: 2,
        rate: 30, previousRate: null, notMatched: 0,
        byClass: [
          { classId: 'a', streamId: null, label: 'Year 1', pupils: 10, expected: 10_000_000, received: 4_000_000, owed: 6_000_000, rate: 40 },
          { classId: 'b', streamId: 's', label: 'KG 2 Blue', pupils: 3, expected: 4_000_000, received: 200_000, owed: 3_800_000, rate: 5 },
        ],
        owing: [
          { studentId: 'p1', name: 'Patience Achan', classId: 'a', streamId: null, class: 'Year 1', owed: 6_000_000 },
          { studentId: 'p2', name: 'Hope Namirembe', classId: 'b', streamId: 's', class: 'KG 2 Blue', owed: 3_800_000 },
        ],
        spending: { payroll: 10_000_000, expenses: 1_000_000, receivedMinusSpent: -6_800_000 },
      },
      error: null,
    });
    render(<MemoryRouter><MoneyReportPage /></MemoryRouter>);
    expect(await screen.findByText('Money · Term 1')).toBeTruthy();
    expect(screen.getByText('UGX 14M')).toBeTruthy();
    expect(screen.getByText('Who owes · Year 1')).toBeTruthy();
    expect(screen.getByText('Patience Achan')).toBeTruthy();
    expect(screen.queryByText('Hope Namirembe')).toBeNull();
    expect(screen.getByText('UGX -6.8M')).toBeTruthy();
    screen.getByRole('button', { name: 'KG 2 Blue' }).click();
    expect(await screen.findByText('Hope Namirembe')).toBeTruthy();
  });

  it('Results says plainly when nothing is marked yet', async () => {
    rpc.mockResolvedValue({ data: { from: '2026-09-01', to: '2026-10-23', previousFrom: '2026-07-10', previousTo: '2026-08-31', classId: null, classes: [], marks: 0, average: null, previousAverage: null, pupilsCompared: 0, pupilsImproved: 0, pupilsWentDown: 0, bySubject: [], byGroup: [] }, error: null });
    render(<MemoryRouter><ResultsReportPage /></MemoryRouter>);
    expect(await screen.findByText(/No marks recorded in these dates yet/)).toBeTruthy();
  });

  it('Results shows subjects with their change and teacher', async () => {
    rpc.mockResolvedValue({ data: results, error: null });
    render(<MemoryRouter><ResultsReportPage /></MemoryRouter>);
    expect(await screen.findByText('9 of 13')).toBeTruthy();
    expect(screen.getAllByText('↑ 7').length).toBeGreaterThan(0);
    expect(screen.getByText('Sarah Namukasa')).toBeTruthy();
    expect(screen.getByText('James Kato, Paul Mukasa and 1 more')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('report_results', { p_school_id: 'school-1', p_class_id: null, p_from: null, p_to: null });
  });
});

const results: ResultsReport = {
  from: '2026-09-01', to: '2026-10-23', previousFrom: '2026-07-10', previousTo: '2026-08-31', classId: null,
  classes: [{ id: 'y5', name: 'Year 5' }], marks: 40, average: 64, previousAverage: 61,
  pupilsCompared: 13, pupilsImproved: 9, pupilsWentDown: 4,
  bySubject: [
    { subjectId: 'en', name: 'English', average: 72, previous: 65, pupils: 13, marks: 12, teachers: ['Sarah Namukasa'] },
    { subjectId: 'ma', name: 'Mathematics', average: 55, previous: 59, pupils: 13, marks: 20, teachers: ['James Kato', 'Paul Mukasa', 'Mary Nabatanzi'] },
  ],
  byGroup: [{ classId: 'y5', streamId: 'b', label: 'Year 5 Blue', average: 66, previous: 62 }],
};

describe('staff report screen', () => {
  beforeEach(() => rpc.mockReset());

  it('shows teachers needing attention first, payroll and leave', async () => {
    rpc.mockResolvedValue({
      data: {
        from: '2026-10-01', to: '2026-10-23', previousFrom: '2026-09-01', previousTo: '2026-09-23', schoolDays: 17,
        staffActive: 15, staffInToday: 14, onLeaveToday: [{ name: 'Joan Atim', until: '2026-10-26' }],
        onTimeRate: 91, previousOnTimeRate: 87, payrollMonth: 9_500_000, payrollPreviousMonth: 9_500_000, payrollTerm: 28_500_000,
        payrollByDepartment: [{ department: 'Academics', cost: 7_000_000, staff: 10 }, { department: 'Administration', cost: 2_500_000, staff: 4 }],
        feesReceivedMonth: 14_800_000, lessonsNotRecordedWeek: 9, teachersBehindWeek: 3, leaveWaiting: 2,
        advancesOwed: { staff: 3, amount: 650_000 },
        teachers: [{ employeeId: 'e1', name: 'Paul Mukasa', present: 15, onLeave: 0, late: 5, scheduled: 68, recorded: 48, lessonRate: 71, registersOnTime: 88, leaveLeft: 9 }],
      },
      error: null,
    });
    render(<MemoryRouter><StaffReportPage /></MemoryRouter>);
    expect(await screen.findByText('Staff · October 2026')).toBeTruthy();
    expect(screen.getByText('14 of 15')).toBeTruthy();
    expect(screen.getByText('↑ 4 points on September')).toBeTruthy();
    expect(screen.getByText('same as September')).toBeTruthy();
    expect(screen.getByText('this week, by 3 teachers')).toBeTruthy();
    expect(screen.getByText('Paul Mukasa')).toBeTruthy();
    expect(screen.getByText('64%')).toBeTruthy();
    expect(screen.getByText('3 staff · UGX 650,000')).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('report_staff', { p_school_id: 'school-1', p_month: null });
  });

  it('a refusal shows as an error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Only the principal, the school office or the bursar can see the staff report.' } });
    render(<MemoryRouter><StaffReportPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('supplies and class report screens', () => {
  beforeEach(() => rpc.mockReset());

  it('words how long stock lasts', () => {
    expect(lastsWords(null)).toBeNull();
    expect(lastsWords(0.4)).toBe('runs out this week');
    expect(lastsWords(1.2)).toBe('lasts about 1 week');
    expect(lastsWords(2.6)).toBe('lasts about 3 weeks');
  });

  it('Supplies lists what is running low and the waiting requests', async () => {
    rpc.mockResolvedValue({
      data: {
        from: '2026-09-01', to: '2026-10-23', itemsTracked: 20, requestsWaiting: 1, oldestWaitingDays: 3, givenOut: 142, givenOutTo: 11, deliveriesCost: 2_300_000,
        lowStock: [{ consumableId: 'c1', name: 'Chalk (white)', unit: 'box', left: 4, reorderLevel: 5, perWeek: 2, weeksLeft: 2 }],
        mostUsed: [{ name: 'Exercise books', unit: 'piece', qty: 80 }],
        requests: [{ id: 'r1', requester: 'Joan Atim', items: 'Paint, 6', status: 'pending', requestedDate: '2026-10-20', daysWaiting: 3 }],
      },
      error: null,
    });
    render(<MemoryRouter><SuppliesReportPage /></MemoryRouter>);
    expect(await screen.findByText('Chalk (white)')).toBeTruthy();
    expect(screen.getByText('4 box left')).toBeTruthy();
    expect(screen.getByText('lasts about 2 weeks')).toBeTruthy();
    expect(screen.getByText('Waiting · 3 days')).toBeTruthy();
    expect(screen.getByText('items to 11 staff')).toBeTruthy();
  });

  const classReport = {
    from: '2026-09-01', to: '2026-10-23', previousFrom: '2026-07-10', previousTo: '2026-08-31',
    classId: 'y5', streamId: 'b', label: 'Year 5 Blue', classTeacher: 'Sarah Namukasa', canChoose: false, options: [],
    counts: { onTrack: 1, watch: 0, needsHelp: 1, noData: 0 },
    pupils: [
      { studentId: 'p1', name: 'Brian Kigozi', attendance: 90, recordedDays: 38, homeworkSet: 8, homeworkDone: 5, average: 48, previous: 61, status: 'needs_help' },
      { studentId: 'p2', name: 'Amari Kyomugisha', attendance: 100, recordedDays: 38, homeworkSet: 8, homeworkDone: 8, average: 84, previous: 78, status: 'on_track' },
    ],
  };

  it('My class shows each pupil with a status, and no class picker for a teacher', async () => {
    rpc.mockResolvedValue({ data: classReport, error: null });
    render(<MemoryRouter><MyClassReportPage /></MemoryRouter>);
    expect(await screen.findByText('Class report · Year 5 Blue')).toBeTruthy();
    expect(screen.getByText('Brian Kigozi')).toBeTruthy();
    expect(screen.getByText('5 of 8')).toBeTruthy();
    expect(screen.getByText('↓ 13')).toBeTruthy();
    expect(screen.getAllByText('Needs help').length).toBeGreaterThan(1);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(rpc).toHaveBeenCalledWith('report_my_class', { p_school_id: 'school-1', p_class_id: null, p_stream_id: null });
  });

  it('the principal gets a class picker', async () => {
    rpc.mockResolvedValue({ data: { ...classReport, canChoose: true, options: [
      { classId: 'y5', streamId: 'b', label: 'Year 5 Blue', className: 'Year 5' },
      { classId: 'k1', streamId: null, label: 'KG 1', className: 'KG 1' },
    ] }, error: null });
    render(<MemoryRouter><MyClassReportPage /></MemoryRouter>);
    const picker = await screen.findByRole('combobox');
    expect(Array.from(picker.querySelectorAll('option')).map((o) => o.textContent)).toEqual(['KG 1', 'Year 5 Blue']);
  });
});

describe('results wording', () => {
  it('words a subject change', () => {
    expect(changeCell(72, 65)).toEqual({ text: '↑ 7', tone: 'up' });
    expect(changeCell(55, 59)).toEqual({ text: '↓ 4', tone: 'down' });
    expect(changeCell(60, 60).text).toBe('same');
    expect(changeCell(60, null).text).toBe('new');
  });

  it('picks the most improved subject and the one that fell', () => {
    const h = subjectHighlights(results);
    expect(h.best?.name).toBe('English');
    expect(h.worst?.name).toBe('Mathematics');
    expect(h.compared).toBe(true);
  });

  it('with nothing to compare, shows the strongest and weakest subject', () => {
    const h = subjectHighlights({ ...results, bySubject: results.bySubject.map((s) => ({ ...s, previous: null })) });
    expect(h).toMatchObject({ compared: false });
    expect(h.best?.name).toBe('English');
    expect(h.worst?.name).toBe('Mathematics');
  });
});
