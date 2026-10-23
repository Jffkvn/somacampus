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

export interface MoneyClassRow { classId: string | null; streamId: string | null; label: string; pupils: number; expected: number; received: number; owed: number; rate: number | null }

/** Fees for one term (report_money). Finance access only; SomaCampus records what the school received. */
export interface MoneyReport {
  term: { id: string; name: string; start: string; end: string } | null;
  terms: Array<{ id: string; name: string }>;
  pupils: number;
  expected: number;
  received: number;
  owed: number;
  pupilsOwing: number;
  rate: number | null;
  previousRate: number | null;
  notMatched: number;
  byClass: MoneyClassRow[];
  owing: Array<{ studentId: string; name: string; classId: string | null; streamId: string | null; class: string; owed: number }>;
  spending: { payroll: number; expenses: number; receivedMinusSpent: number };
}

/** Average marks (report_results): the same marks as report cards, compared with the period before. */
export interface ResultsReport {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  classId: string | null;
  classes: Array<{ id: string; name: string }>;
  marks: number;
  average: number | null;
  previousAverage: number | null;
  pupilsCompared: number;
  pupilsImproved: number;
  pupilsWentDown: number;
  bySubject: Array<{ subjectId: string; name: string; average: number | null; previous: number | null; pupils: number; marks: number; teachers: string[] }>;
  byGroup: Array<{ classId: string; streamId: string | null; label: string; average: number | null; previous: number | null }>;
}

/** One month of staff (report_staff). Pay figures: principal, school office and bursar only. */
export interface StaffReport {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  schoolDays: number;
  staffActive: number;
  staffInToday: number;
  onLeaveToday: Array<{ name: string; until: string }>;
  onTimeRate: number | null;
  previousOnTimeRate: number | null;
  payrollMonth: number;
  payrollPreviousMonth: number;
  payrollTerm: number | null;
  payrollByDepartment: Array<{ department: string; cost: number; staff: number }>;
  feesReceivedMonth: number;
  lessonsNotRecordedWeek: number;
  teachersBehindWeek: number;
  leaveWaiting: number;
  advancesOwed: { staff: number; amount: number };
  teachers: Array<{
    employeeId: string; name: string; present: number; onLeave: number; late: number;
    scheduled: number; recorded: number; lessonRate: number | null; registersOnTime: number | null; leaveLeft: number | null;
  }>;
}

/** Store and supply requests (report_supplies). */
export interface SuppliesReport {
  from: string;
  to: string;
  lowStock: Array<{ consumableId: string; name: string; unit: string; left: number; reorderLevel: number; perWeek: number | null; weeksLeft: number | null }>;
  itemsTracked: number;
  requestsWaiting: number;
  oldestWaitingDays: number | null;
  givenOut: number;
  givenOutTo: number;
  deliveriesCost: number;
  mostUsed: Array<{ name: string; unit: string; qty: number }>;
  requests: Array<{ id: string; requester: string; items: string | null; status: string; requestedDate: string; daysWaiting: number | null }>;
}

export type PupilStatus = 'needs_help' | 'watch' | 'on_track' | 'no_data';

/** One class, pupil by pupil (report_my_class). */
export interface MyClassReport {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  classId: string | null;
  streamId: string | null;
  label: string | null;
  classTeacher: string | null;
  canChoose: boolean;
  options: Array<{ classId: string; streamId: string | null; label: string; className: string }>;
  counts: { onTrack: number; watch: number; needsHelp: number; noData: number };
  pupils: Array<{ studentId: string; name: string; attendance: number | null; recordedDays: number; homeworkSet: number; homeworkDone: number; average: number | null; previous: number | null; status: PupilStatus }>;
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

  async getMoney(schoolId: string, termId?: string): Promise<MoneyReport> {
    const { data, error } = await supabase.rpc('report_money', { p_school_id: schoolId, p_term_id: termId ?? null });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    const n = (v: unknown) => Number(v ?? 0);
    return {
      term: j.term ?? null,
      terms: j.terms ?? [],
      pupils: n(j.pupils), expected: n(j.expected), received: n(j.received), owed: n(j.owed), pupilsOwing: n(j.pupilsOwing),
      rate: num(j.rate), previousRate: num(j.previousRate), notMatched: n(j.notMatched),
      byClass: (j.byClass ?? []).map((c: any) => ({
        classId: c.classId ?? null, streamId: c.streamId ?? null, label: c.label, pupils: n(c.pupils),
        expected: n(c.expected), received: n(c.received), owed: n(c.owed), rate: num(c.rate),
      })),
      owing: (j.owing ?? []).map((o: any) => ({ studentId: o.studentId, name: o.name, classId: o.classId ?? null, streamId: o.streamId ?? null, class: o.class, owed: n(o.owed) })),
      spending: { payroll: n(j.spending?.payroll), expenses: n(j.spending?.expenses), receivedMinusSpent: n(j.spending?.receivedMinusSpent) },
    };
  },

  async getResults(schoolId: string, classId?: string | null, from?: string, to?: string): Promise<ResultsReport> {
    const { data, error } = await supabase.rpc('report_results', { p_school_id: schoolId, p_class_id: classId ?? null, p_from: from ?? null, p_to: to ?? null });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    return {
      from: j.from, to: j.to, previousFrom: j.previousFrom, previousTo: j.previousTo,
      classId: j.classId ?? null,
      classes: j.classes ?? [],
      marks: Number(j.marks ?? 0),
      average: num(j.average), previousAverage: num(j.previousAverage),
      pupilsCompared: Number(j.pupilsCompared ?? 0), pupilsImproved: Number(j.pupilsImproved ?? 0), pupilsWentDown: Number(j.pupilsWentDown ?? 0),
      bySubject: (j.bySubject ?? []).map((s: any) => ({
        subjectId: s.subjectId, name: s.name, average: num(s.average), previous: num(s.previous),
        pupils: Number(s.pupils ?? 0), marks: Number(s.marks ?? 0), teachers: s.teachers ?? [],
      })),
      byGroup: (j.byGroup ?? []).map((g: any) => ({ classId: g.classId, streamId: g.streamId ?? null, label: g.label, average: num(g.average), previous: num(g.previous) })),
    };
  },

  async getStaff(schoolId: string, month?: string): Promise<StaffReport> {
    const { data, error } = await supabase.rpc('report_staff', { p_school_id: schoolId, p_month: month ?? null });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    const n = (v: unknown) => Number(v ?? 0);
    return {
      from: j.from, to: j.to, previousFrom: j.previousFrom, previousTo: j.previousTo,
      schoolDays: n(j.schoolDays), staffActive: n(j.staffActive), staffInToday: n(j.staffInToday),
      onLeaveToday: j.onLeaveToday ?? [],
      onTimeRate: num(j.onTimeRate), previousOnTimeRate: num(j.previousOnTimeRate),
      payrollMonth: n(j.payrollMonth), payrollPreviousMonth: n(j.payrollPreviousMonth), payrollTerm: num(j.payrollTerm),
      payrollByDepartment: (j.payrollByDepartment ?? []).map((d: any) => ({ department: d.department, cost: n(d.cost), staff: n(d.staff) })),
      feesReceivedMonth: n(j.feesReceivedMonth),
      lessonsNotRecordedWeek: n(j.lessonsNotRecordedWeek), teachersBehindWeek: n(j.teachersBehindWeek),
      leaveWaiting: n(j.leaveWaiting),
      advancesOwed: { staff: n(j.advancesOwed?.staff), amount: n(j.advancesOwed?.amount) },
      teachers: (j.teachers ?? []).map((t: any) => ({
        employeeId: t.employeeId, name: t.name, present: n(t.present), onLeave: n(t.onLeave), late: n(t.late),
        scheduled: n(t.scheduled), recorded: n(t.recorded), lessonRate: num(t.lessonRate),
        registersOnTime: num(t.registersOnTime), leaveLeft: num(t.leaveLeft),
      })),
    };
  },

  async getSupplies(schoolId: string): Promise<SuppliesReport> {
    const { data, error } = await supabase.rpc('report_supplies', { p_school_id: schoolId, p_from: null, p_to: null });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    const n = (v: unknown) => Number(v ?? 0);
    return {
      from: j.from, to: j.to,
      lowStock: (j.lowStock ?? []).map((s: any) => ({ consumableId: s.consumableId, name: s.name, unit: s.unit, left: n(s.left), reorderLevel: n(s.reorderLevel), perWeek: num(s.perWeek), weeksLeft: num(s.weeksLeft) })),
      itemsTracked: n(j.itemsTracked), requestsWaiting: n(j.requestsWaiting), oldestWaitingDays: num(j.oldestWaitingDays),
      givenOut: n(j.givenOut), givenOutTo: n(j.givenOutTo), deliveriesCost: n(j.deliveriesCost),
      mostUsed: (j.mostUsed ?? []).map((m: any) => ({ name: m.name, unit: m.unit, qty: n(m.qty) })),
      requests: (j.requests ?? []).map((r: any) => ({ id: r.id, requester: r.requester, items: r.items ?? null, status: r.status, requestedDate: r.requestedDate, daysWaiting: num(r.daysWaiting) })),
    };
  },

  async getMyClass(schoolId: string, classId?: string | null, streamId?: string | null): Promise<MyClassReport> {
    const { data, error } = await supabase.rpc('report_my_class', { p_school_id: schoolId, p_class_id: classId ?? null, p_stream_id: streamId ?? null });
    if (error) throw new Error(error.message);
    const j = (data ?? {}) as any;
    const n = (v: unknown) => Number(v ?? 0);
    return {
      from: j.from, to: j.to, previousFrom: j.previousFrom, previousTo: j.previousTo,
      classId: j.classId ?? null, streamId: j.streamId ?? null, label: j.label ?? null, classTeacher: j.classTeacher ?? null,
      canChoose: Boolean(j.canChoose),
      options: (j.options ?? []).map((o: any) => ({ classId: o.classId, streamId: o.streamId ?? null, label: o.label, className: o.className })),
      counts: { onTrack: n(j.counts?.onTrack), watch: n(j.counts?.watch), needsHelp: n(j.counts?.needsHelp), noData: n(j.counts?.noData) },
      pupils: (j.pupils ?? []).map((p: any) => ({
        studentId: p.studentId, name: p.name, attendance: num(p.attendance), recordedDays: n(p.recordedDays), homeworkSet: n(p.homeworkSet), homeworkDone: n(p.homeworkDone),
        average: num(p.average), previous: num(p.previous), status: p.status as PupilStatus,
      })),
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
  if (n < 0) return `-${moneyShort(-n)}`;
  if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toString()}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.round(n));
}
