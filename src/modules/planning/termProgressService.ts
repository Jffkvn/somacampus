import { supabase } from '@/lib/supabase';
import { weekOfTerm } from './lessonPlanService';

export type LessonOutcome = 'completed' | 'partial' | 'not_completed' | 'struggled' | 'advanced';
/** How a lesson went, in the words a teacher would use. */
export const OUTCOME_LABEL: Record<LessonOutcome, string> = {
  advanced: 'went very well', completed: 'went well', partial: 'partly covered', struggled: 'class struggled', not_completed: 'not finished',
};

export interface GoalProgress {
  id: string; code: string; description: string;
  taught: boolean;
  /** Lessons in which the goal was ticked, newest first. */
  lessons: Array<{ date: string; outcome: LessonOutcome }>;
  /** Taught only because the whole unit was marked done (no lesson tick). */
  byUnitMark: boolean;
  moved: boolean;
}
export type UnitState = 'done' | 'covered' | 'moved' | 'this_week' | 'behind' | 'coming';
export interface UnitProgress {
  id: string; unitNumber: number; title: string; weekStart: number; weekEnd: number;
  state: UnitState; mark: { status: 'done' | 'moved'; note: string | null } | null; goals: GoalProgress[];
  /** Lessons recorded against this unit, and how many of them were recorded late. */
  lessons: number; lateLessons: number;
}
export interface PlanProgress {
  termName: string; weekNumber: number | null; termOver: boolean; lessonsRecorded: number;
  units: UnitProgress[];
  totals: { goals: number; taught: number; moved: number; notYet: number; unitsBehind: number; unitsTaught: number; lateLessons: number };
}

const todayIn = (timeZone: string) => new Date().toLocaleDateString('en-CA', { timeZone });

/**
 * Planned, taught and how it went for one term plan: goals linked to its units,
 * lessons of the class and subject in that term in which teachers ticked them,
 * and units the teacher marked done or moved. Nothing here is a judgement of
 * pupils; "how it went" is what the teacher recorded on the lesson card.
 */
export const termProgressService = {
  async getPlanProgress(schemeId: string, timeZone = 'Africa/Kampala'): Promise<PlanProgress> {
    const plan = await supabase.from('schemes_of_work').select('class_id, subject_id, terms(name, start_date, end_date)').eq('id', schemeId).maybeSingle();
    if (plan.error || !plan.data) throw new Error(`Could not load the term plan: ${plan.error?.message ?? 'not found'}`);
    const term = (Array.isArray(plan.data.terms) ? plan.data.terms[0] : plan.data.terms) as { name: string; start_date: string; end_date: string } | null;
    if (!term) throw new Error('This plan has no term, so its progress cannot be shown.');
    const units = await supabase.from('medium_term_plans').select('id, unit_number, title, week_start, week_end').eq('scheme_id', schemeId).order('unit_number');
    if (units.error) throw new Error(`Could not load the units: ${units.error.message}`);
    const unitRows = units.data ?? [];
    const unitIds = unitRows.map((u) => u.id);
    const [links, marks, lessons] = await Promise.all([
      unitIds.length ? supabase.from('term_plan_unit_goals').select('unit_id, objective_id, learning_objectives(code, description)').in('unit_id', unitIds).eq('is_active', true) : Promise.resolve({ data: [], error: null }),
      unitIds.length ? supabase.from('term_plan_unit_progress').select('unit_id, status, note').in('unit_id', unitIds).eq('is_active', true) : Promise.resolve({ data: [], error: null }),
      supabase.from('lessons').select('id, lesson_date, lesson_status, plan_unit_id, recorded_late').eq('class_id', plan.data.class_id).eq('subject_id', plan.data.subject_id)
        .gte('lesson_date', term.start_date).lte('lesson_date', term.end_date),
    ]);
    for (const r of [links, marks, lessons]) if (r.error) throw new Error(`Could not load the term progress: ${r.error.message}`);
    const lessonRows = (lessons.data ?? []) as Array<{ id: string; lesson_date: string; lesson_status: LessonOutcome; plan_unit_id: string | null; recorded_late: boolean }>;
    const ticks = lessonRows.length
      ? await supabase.from('lesson_learning_objectives').select('lesson_id, learning_objective_id').in('lesson_id', lessonRows.map((l) => l.id))
      : { data: [], error: null };
    if (ticks.error) throw new Error(`Could not load the goals taught: ${ticks.error.message}`);

    const lessonById = new Map(lessonRows.map((l) => [l.id, l]));
    const lessonsByGoal = new Map<string, Array<{ date: string; outcome: LessonOutcome }>>();
    for (const t of (ticks.data ?? []) as Array<{ lesson_id: string; learning_objective_id: string }>) {
      const l = lessonById.get(t.lesson_id);
      if (!l) continue;
      const list = lessonsByGoal.get(t.learning_objective_id) ?? [];
      list.push({ date: l.lesson_date, outcome: l.lesson_status });
      lessonsByGoal.set(t.learning_objective_id, list);
    }
    for (const list of lessonsByGoal.values()) list.sort((a, b) => b.date.localeCompare(a.date));
    const markByUnit = new Map(((marks.data ?? []) as Array<{ unit_id: string; status: 'done' | 'moved'; note: string | null }>).map((m) => [m.unit_id, m]));

    const today = todayIn(timeZone);
    const termOver = today > term.end_date;
    const weekNumber = termOver ? null : weekOfTerm(term.start_date, today);
    const pastWeek = termOver ? Number.POSITIVE_INFINITY : (weekNumber ?? 0);

    const result: UnitProgress[] = unitRows.map((u) => {
      const mark = markByUnit.get(u.id) ?? null;
      const goals: GoalProgress[] = ((links.data ?? []) as any[]).filter((l) => l.unit_id === u.id).map((l) => {
        const goal = Array.isArray(l.learning_objectives) ? l.learning_objectives[0] : l.learning_objectives;
        const taughtIn = lessonsByGoal.get(l.objective_id) ?? [];
        const byUnitMark = !taughtIn.length && mark?.status === 'done';
        return { id: l.objective_id, code: goal?.code ?? '', description: goal?.description ?? '', lessons: taughtIn,
          taught: taughtIn.length > 0 || byUnitMark, byUnitMark, moved: !taughtIn.length && mark?.status === 'moved' };
      }).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
      const allTaught = goals.length > 0 && goals.every((g) => g.taught);
      // Lessons count towards their unit even when no goals were ticked or linked.
      const unitLessons = lessonRows.filter((l) => l.plan_unit_id === u.id);
      const started = unitLessons.length > 0 || goals.some((g) => g.taught);
      const state: UnitState = mark?.status === 'moved' ? 'moved'
        : mark?.status === 'done' || allTaught ? 'done'
        : started && pastWeek > u.week_end ? 'covered'
        : pastWeek > u.week_end ? 'behind'
        : started || pastWeek >= u.week_start ? 'this_week' : 'coming';
      return { id: u.id, unitNumber: u.unit_number, title: u.title, weekStart: u.week_start, weekEnd: u.week_end,
        state, mark: mark ? { status: mark.status, note: mark.note } : null, goals,
        lessons: unitLessons.length, lateLessons: unitLessons.filter((l) => l.recorded_late).length };
    });
    const all = result.flatMap((u) => u.goals);
    return {
      termName: term.name, weekNumber, termOver, lessonsRecorded: lessonRows.length, units: result,
      totals: { goals: all.length, taught: all.filter((g) => g.taught).length, moved: all.filter((g) => g.moved).length,
        notYet: all.filter((g) => !g.taught && !g.moved).length, unitsBehind: result.filter((u) => u.state === 'behind').length,
        unitsTaught: result.filter((u) => ['done', 'covered'].includes(u.state)).length, lateLessons: lessonRows.filter((l) => l.recorded_late).length },
    };
  },

  async setUnitMark(unitId: string, status: 'done' | 'moved' | 'open', note?: string): Promise<void> {
    const { error } = await supabase.rpc('set_term_plan_unit_progress', { p_unit_id: unitId, p_status: status, p_note: note ?? null });
    if (error) throw new Error(`The unit could not be updated: ${error.message}`);
  },
};
