import { supabase } from '@/lib/supabase';

export interface LessonPlanGoal { id: string; code: string; description: string }
export interface LessonPlanUnit { id: string; unitNumber: number; title: string; weekStart: number; weekEnd: number; goals: LessonPlanGoal[] }
/** The teacher's own term plan as seen from a lesson: which unit is due this week and its official goals. */
export interface LessonPlan {
  schemeId: string;
  schemeTitle: string;
  status: string;
  termName: string;
  weekNumber: number | null;
  units: LessonPlanUnit[];
  /** The unit whose weeks include this week, or the nearest one. */
  currentUnitId: string | null;
}

const DAY_MS = 86_400_000;

/** Week of term (1 = the first week) for a date, counting from the term's first day. */
export function weekOfTerm(termStart: string, date: string): number | null {
  const start = Date.parse(`${termStart}T00:00:00Z`);
  const day = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(day) || day < start) return null;
  return Math.floor((day - start) / (7 * DAY_MS)) + 1;
}

/** The unit due in a given week: the one whose weeks include it, else the nearest by week. */
export function unitForWeek(units: Array<{ id: string; weekStart: number; weekEnd: number }>, week: number | null): string | null {
  if (!units.length) return null;
  if (week === null) return units[0].id;
  const exact = units.find((u) => week >= u.weekStart && week <= u.weekEnd);
  if (exact) return exact.id;
  const distance = (u: { weekStart: number; weekEnd: number }) => (week < u.weekStart ? u.weekStart - week : week - u.weekEnd);
  return [...units].sort((a, b) => distance(a) - distance(b))[0].id;
}

export const lessonPlanService = {
  /** The class's term plan for this subject in the current term, if the teacher has written one. */
  async getPlanForLesson(schoolId: string, classId: string, subjectId: string, date: string): Promise<LessonPlan | null> {
    const terms = await supabase.from('terms').select('id, name, start_date, end_date, academic_years!inner(school_id)')
      .eq('academic_years.school_id', schoolId).lte('start_date', date).gte('end_date', date).limit(1);
    if (terms.error) throw new Error(`Could not load the current term: ${terms.error.message}`);
    const term = terms.data?.[0];
    if (!term) return null;
    const plans = await supabase.from('schemes_of_work').select('id, title, status, created_at')
      .eq('school_id', schoolId).eq('class_id', classId).eq('subject_id', subjectId).eq('term_id', term.id).neq('status', 'archived');
    if (plans.error) throw new Error(`Could not load the term plan: ${plans.error.message}`);
    // An approved plan is preferred over a draft; the newest wins otherwise.
    const rank = (s: string) => (s === 'draft' ? 1 : 0);
    const plan = [...(plans.data ?? [])].sort((a, b) => rank(a.status) - rank(b.status) || String(b.created_at).localeCompare(String(a.created_at)))[0];
    if (!plan) return null;
    const units = await supabase.from('medium_term_plans').select('id, unit_number, title, week_start, week_end').eq('scheme_id', plan.id).order('unit_number');
    if (units.error) throw new Error(`Could not load the units of the plan: ${units.error.message}`);
    const unitRows = units.data ?? [];
    const links = unitRows.length
      ? await supabase.from('term_plan_unit_goals').select('unit_id, objective_id, learning_objectives(code, description)')
          .in('unit_id', unitRows.map((u) => u.id)).eq('is_active', true)
      : { data: [], error: null };
    if (links.error) throw new Error(`Could not load the plan's goals: ${links.error.message}`);
    const goalsByUnit = new Map<string, LessonPlanGoal[]>();
    for (const row of (links.data ?? []) as any[]) {
      const goal = Array.isArray(row.learning_objectives) ? row.learning_objectives[0] : row.learning_objectives;
      if (!goal) continue;
      const list = goalsByUnit.get(row.unit_id) ?? [];
      list.push({ id: row.objective_id, code: goal.code, description: goal.description });
      goalsByUnit.set(row.unit_id, list);
    }
    const mapped = unitRows.map((u) => ({
      id: u.id, unitNumber: u.unit_number, title: u.title, weekStart: u.week_start, weekEnd: u.week_end,
      goals: (goalsByUnit.get(u.id) ?? []).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })),
    }));
    const weekNumber = weekOfTerm(term.start_date, date);
    return { schemeId: plan.id, schemeTitle: plan.title, status: plan.status, termName: term.name, weekNumber, units: mapped,
      currentUnitId: unitForWeek(mapped, weekNumber) };
  },
};
