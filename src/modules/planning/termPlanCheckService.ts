import { z } from 'zod';
import { supabase } from '@/lib/supabase';

/** Mirrors the check_term_plan response of supabase/functions/ai-teaching-assistant. */
const CheckSchema = z.object({
  year: z.number().int(),
  subjectName: z.string(),
  summary: z.string(),
  units: z.array(z.object({ unitNumber: z.number().int(), goalCodes: z.array(z.string()), note: z.string().optional() })),
  notCovered: z.array(z.string()),
  /** Goals linked in the class's other term plans this school year, with where. */
  elsewhere: z.record(z.string(), z.array(z.string())).default({}),
  timing: z.array(z.string()),
  order: z.array(z.string()),
  ignoredCodes: z.number().int().min(0),
  goals: z.record(z.string(), z.object({ id: z.string(), description: z.string() })),
});
export type PlanCheck = z.infer<typeof CheckSchema>;

/** An official goal linked to a unit, with the wording from the curriculum. */
export interface UnitGoalLink { unitId: string; objectiveId: string; code: string; description: string }

export const termPlanCheckService = {
  /** AI suggestions against the official goals for the plan's subject and year. Nothing is saved. */
  async check(schoolId: string, schemeId: string): Promise<PlanCheck> {
    const { data, error } = await supabase.functions.invoke('ai-teaching-assistant', {
      body: { action: 'check_term_plan', payload: { schoolId, schemeId } }, timeout: 95000,
    });
    if (error) {
      if (error.context instanceof Response) {
        let body: { error?: string; message?: string } | null = null;
        try { body = await error.context.clone().json(); } catch { /* Use the general message below. */ }
        if (error.context.status === 503 && body?.error === 'AI_PROVIDER_UNCONFIGURED') throw new Error('Checking plans is not set up yet.');
        if (error.context.status >= 400 && error.context.status < 500 && typeof body?.message === 'string') throw new Error(`Could not check the plan: ${body.message.slice(0, 200)}`);
      }
      throw new Error('Could not check the plan. Please try again.');
    }
    const parsed = CheckSchema.safeParse(data);
    if (!parsed.success) throw new Error('The check came back incomplete. Please try again.');
    // Every code shown must have its official wording.
    const known = (code: string) => code in parsed.data.goals;
    if (![...parsed.data.units.flatMap((u) => u.goalCodes), ...parsed.data.notCovered].every(known)) {
      throw new Error('The check referred to a goal that is not in the curriculum. Please try again.');
    }
    return parsed.data;
  },

  async listLinks(unitIds: string[]): Promise<UnitGoalLink[]> {
    if (!unitIds.length) return [];
    const { data, error } = await supabase.from('term_plan_unit_goals')
      .select('unit_id, objective_id, learning_objectives(code, description)')
      .in('unit_id', unitIds).eq('is_active', true);
    if (error) throw new Error(`The linked goals could not be loaded: ${error.message}`);
    return (data ?? []).map((row: any) => {
      const goal = Array.isArray(row.learning_objectives) ? row.learning_objectives[0] : row.learning_objectives;
      return { unitId: row.unit_id, objectiveId: row.objective_id, code: goal?.code ?? '', description: goal?.description ?? '' };
    }).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  },

  /** Links or unlinks an official goal. The server checks who may change the plan. */
  async setLink(unitId: string, objectiveId: string, linked: boolean): Promise<void> {
    const { error } = await supabase.rpc('set_term_plan_unit_goal', { p_unit_id: unitId, p_objective_id: objectiveId, p_linked: linked });
    if (error) throw new Error(`The goal could not be ${linked ? 'linked' : 'unlinked'}: ${error.message}`);
  },
};
