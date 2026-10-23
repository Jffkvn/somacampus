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

  it('the Reports menu item is for the principal and admin only', () => {
    const item = NAVIGATION_CONFIG.find((n) => n.id === 'school_reports');
    expect(item?.href).toBe('/school-reports');
    expect(item?.roles).toEqual(['principal', 'admin']);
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
    expect(rows[0]).toMatchObject({ label: 'Registers not taken', value: '2 · Year 3 Green, KG 2', urgent: true });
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
    const labels = screen.getAllByText(/^(Year 1|Year 3 Green)$/).map((n) => n.textContent);
    expect(labels).toEqual(['Year 3 Green', 'Year 1']);
  });
});
