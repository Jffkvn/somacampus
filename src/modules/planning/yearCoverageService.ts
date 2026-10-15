import { supabase } from '@/lib/supabase';

/** A term plan in which an official goal is linked to a unit. */
export interface GoalPlacement { schemeId: string; title: string; termName: string; termNumber: number; status: string }
export interface YearCoverage {
  /** Placements per official goal (learning_objectives.id). Goals with none are not planned yet. */
  byObjective: Record<string, GoalPlacement[]>;
  planCount: number;
}

export const STATUS_LABEL: Record<string, string> = { draft: 'draft', approved: 'approved', active: 'approved' };

/**
 * Where each official goal is planned this school year for one class and subject,
 * from the goals teachers linked to the units of their term plans. Archived plans
 * do not count. "This year" is the academic year of the school's current term.
 */
export const yearCoverageService = {
  async getYearCoverage(schoolId: string, classId: string, subjectId: string): Promise<YearCoverage> {
    if (!schoolId || !classId || !subjectId) throw new Error('Choose a class and subject first.');
    const current = await supabase.from('terms').select('academic_year_id, academic_years!inner(school_id)')
      .eq('academic_years.school_id', schoolId).eq('is_current', true).limit(1);
    if (current.error) throw new Error(`Could not load the current term: ${current.error.message}`);
    let plans = supabase.from('schemes_of_work').select('id, title, status, terms(name, term_number)')
      .eq('school_id', schoolId).eq('class_id', classId).eq('subject_id', subjectId).neq('status', 'archived');
    const yearId = current.data?.[0]?.academic_year_id as string | undefined;
    if (yearId) plans = plans.eq('academic_year_id', yearId);
    const schemes = await plans;
    if (schemes.error) throw new Error(`Could not load the term plans: ${schemes.error.message}`);
    const planRows = schemes.data ?? [];
    if (!planRows.length) return { byObjective: {}, planCount: 0 };
    const units = await supabase.from('medium_term_plans').select('id, scheme_id').in('scheme_id', planRows.map((p) => p.id));
    if (units.error) throw new Error(`Could not load the units of the term plans: ${units.error.message}`);
    const unitPlan = new Map((units.data ?? []).map((u) => [u.id as string, u.scheme_id as string]));
    const links = unitPlan.size
      ? await supabase.from('term_plan_unit_goals').select('unit_id, objective_id').in('unit_id', [...unitPlan.keys()]).eq('is_active', true)
      : { data: [], error: null };
    if (links.error) throw new Error(`Could not load the planned goals: ${links.error.message}`);
    const planInfo = new Map(planRows.map((p: any) => {
      const term = Array.isArray(p.terms) ? p.terms[0] : p.terms;
      return [p.id as string, { schemeId: p.id, title: p.title, termName: term?.name ?? 'Term', termNumber: Number(term?.term_number ?? 0), status: p.status }];
    }));
    const byObjective: Record<string, GoalPlacement[]> = {};
    for (const link of links.data ?? []) {
      const plan = planInfo.get(unitPlan.get(link.unit_id as string) ?? '');
      if (!plan) continue;
      const list = (byObjective[link.objective_id as string] ??= []);
      if (!list.some((p) => p.schemeId === plan.schemeId)) list.push(plan);
    }
    for (const list of Object.values(byObjective)) list.sort((a, b) => a.termNumber - b.termNumber);
    return { byObjective, planCount: planRows.length };
  },

  /** Classes of the school whose level is the given Year 1–6. */
  async getClassesForYear(schoolId: string, year: number, yearOf: (stageLevel: string) => number | null): Promise<Array<{ id: string; name: string }>> {
    const { data, error } = await supabase.from('classes').select('id, name, stage_level').eq('school_id', schoolId).order('name');
    if (error) throw new Error(`Could not load the classes: ${error.message}`);
    return (data ?? []).filter((c) => yearOf(c.stage_level ?? '') === year).map((c) => ({ id: c.id, name: c.name }));
  },
};

export function placementLabel(p: GoalPlacement): string {
  return `${p.termName} · ${STATUS_LABEL[p.status] ?? p.status}`;
}
