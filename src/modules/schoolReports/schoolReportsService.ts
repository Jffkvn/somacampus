import { supabase } from '../../lib/supabase';

/** The principal's daily view (report_today). Fee figures are null without finance access. */
export interface TodayReport {
  today: string;
  attendanceToday: number | null;
  attendanceSameDayLastWeek: number | null;
  feesThisWeek: number | null;
  feesLastWeek: number | null;
  lessonsThisWeek: { scheduled: number; recorded: number };
  lessonsLastWeek: { scheduled: number; recorded: number };
  oftenAbsent: number | null;
  registersNotTaken: string[];
  lowStock: Array<{ name: string; left: number; unit: string | null }>;
  waitingApproval: { leave: number; supplies: number };
  week: Array<{ day: string; rate: number | null }>;
}

export interface AttendanceReport {
  from: string;
  to: string;
  rate: number | null;
  previousRate: number | null;
  lateCount: number;
  registersOnTime: number | null;
  byClass: Array<{ classId: string; streamId: string | null; label: string; rate: number | null; recorded: number }>;
  oftenAbsent: Array<{ studentId: string; name: string; class: string; absentDays: number; recordedDays: number; absentPct: number }>;
}

const num = (v: unknown): number | null => (v == null ? null : Number(v));

export const schoolReportsService = {
  async getToday(schoolId: string): Promise<TodayReport> {
    const { data, error } = await supabase.rpc('report_today', { p_school_id: schoolId });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    return {
      today: j.today,
      attendanceToday: num(j.attendanceToday),
      attendanceSameDayLastWeek: num(j.attendanceSameDayLastWeek),
      feesThisWeek: num(j.feesThisWeek),
      feesLastWeek: num(j.feesLastWeek),
      lessonsThisWeek: { scheduled: Number(j.lessonsThisWeek?.scheduled ?? 0), recorded: Number(j.lessonsThisWeek?.recorded ?? 0) },
      lessonsLastWeek: { scheduled: Number(j.lessonsLastWeek?.scheduled ?? 0), recorded: Number(j.lessonsLastWeek?.recorded ?? 0) },
      oftenAbsent: num(j.oftenAbsent),
      registersNotTaken: j.registersNotTaken ?? [],
      lowStock: (j.lowStock ?? []).map((s: any) => ({ name: s.name, left: Number(s.left), unit: s.unit ?? null })),
      waitingApproval: { leave: Number(j.waitingApproval?.leave ?? 0), supplies: Number(j.waitingApproval?.supplies ?? 0) },
      week: (j.week ?? []).map((d: any) => ({ day: d.day, rate: num(d.rate) })),
    };
  },

  async getAttendance(schoolId: string, from?: string, to?: string): Promise<AttendanceReport> {
    const { data, error } = await supabase.rpc('report_attendance', { p_school_id: schoolId, p_from: from ?? null, p_to: to ?? null });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    return {
      from: j.from,
      to: j.to,
      rate: num(j.rate),
      previousRate: num(j.previousRate),
      lateCount: Number(j.lateCount ?? 0),
      registersOnTime: num(j.registersOnTime),
      byClass: (j.byClass ?? []).map((c: any) => ({ classId: c.classId, streamId: c.streamId ?? null, label: c.label, rate: num(c.rate), recorded: Number(c.recorded ?? 0) })),
      oftenAbsent: (j.oftenAbsent ?? []).map((o: any) => ({
        studentId: o.studentId, name: o.name, class: o.class,
        absentDays: Number(o.absentDays), recordedDays: Number(o.recordedDays), absentPct: Number(o.absentPct),
      })),
    };
  },
};

/** "↑ 2 points", "↓ 0.8M", "same": a change worded for a report tile. */
export function changeWords(now: number | null, before: number | null, unit: 'points' | 'money' = 'points'): { text: string; tone: 'up' | 'down' | 'same' } | null {
  if (now == null || before == null) return null;
  const d = Math.round((now - before) * 10) / 10;
  if (d === 0) return { text: 'same as before', tone: 'same' };
  const size = unit === 'money' ? moneyShort(Math.abs(d)) : `${Math.abs(d)} point${Math.abs(d) === 1 ? '' : 's'}`;
  return { text: `${d > 0 ? '↑' : '↓'} ${size}`, tone: d > 0 ? 'up' : 'down' };
}

export function moneyShort(n: number): string {
  if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toString()}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.round(n));
}
