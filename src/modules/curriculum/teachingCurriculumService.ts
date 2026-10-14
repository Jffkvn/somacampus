import { supabase } from '@/lib/supabase';
import { curriculumService } from './curriculumService';
import type { LearningObjective } from '@/types/domain';
import type { CurriculumObjectiveGrounding } from '../teaching/teachingAiService';

export interface TeachingChoice {
  classId: string;
  className: string;
  stageLevel: string;
  subjectId: string;
  subjectName: string;
}
export interface TeachingCurriculum {
  frameworkName: string;
  versionId: string;
  versionCode: string;
  subjectName: string;
  stageNumber: number;
  objectives: LearningObjective[];
}

export function classYearNumber(stageLevel: string): number | null {
  const text = stageLevel.trim();
  const match = text.match(/^(?:(?:stage|year|primary|p)\s*)?([1-6])(?:\b|$)/i);
  return match ? Number(match[1]) : null;
}

export function objectiveGrounding(objective: LearningObjective, context: TeachingCurriculum): CurriculumObjectiveGrounding {
  return { id: objective.id, versionId: context.versionId, frameworkName: context.frameworkName,
    code: objective.code, stageNumber: context.stageNumber, stageLevel: `Year ${context.stageNumber}`,
    subjectCode: '', subjectName: context.subjectName, strandCode: '', title: objective.title,
    description: objective.description, isAuthoritative: objective.isAuthoritative,
    provenanceSource: objective.provenanceSource ?? undefined };
}

export const teachingCurriculumService = {
  async getTeachingChoices(schoolId: string, teacherId: string, leadership = false): Promise<TeachingChoice[]> {
    if (!schoolId || (!teacherId && !leadership)) throw new Error('Your school and staff identity are required.');
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kampala' });
    let query = supabase.from('teaching_allocations')
      .select('class_id, subject_id, classes(id,name,stage_level), subjects(id,name)')
      .eq('school_id', schoolId).in('status', ['approved', 'active'])
      .or(`effective_from.is.null,effective_from.lte.${today}`)
      .or(`effective_to.is.null,effective_to.gte.${today}`);
    if (!leadership) query = query.eq('teacher_id', teacherId);
    const { data, error } = await query.order('class_id');
    if (error) throw new Error(`Could not load your teaching assignments: ${error.message}`);
    const choices = (data ?? []).map((row: any) => {
      const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
      const subj = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
      if (!cls?.name || !subj?.name) throw new Error('A teaching assignment is missing its class or subject. Ask the school office to check it.');
      return { classId: row.class_id, className: cls.name, stageLevel: cls.stage_level, subjectId: row.subject_id, subjectName: subj.name };
    });
    return Array.from(new Map(choices.map((c) => [`${c.classId}:${c.subjectId}`, c])).values());
  },

  async getTeachingCurriculum(schoolId: string, classId: string, subjectId: string): Promise<TeachingCurriculum> {
    if (!schoolId || !classId || !subjectId) throw new Error('Choose a class and subject first.');
    const [cls, adoptions] = await Promise.all([
      supabase.from('classes').select('stage_level').eq('school_id', schoolId).eq('id', classId).maybeSingle(),
      supabase.from('school_curriculum_adoptions').select('id,version_id,framework_id').eq('school_id', schoolId).eq('status', 'active'),
    ]);
    if (cls.error) throw new Error(`Could not load the class year: ${cls.error.message}`);
    if (adoptions.error) throw new Error(`Could not load the school curriculum: ${adoptions.error.message}`);
    if (!cls.data) throw new Error('This class is not available in your school.');
    const stageNumber = classYearNumber(cls.data.stage_level);
    if (!stageNumber) throw new Error('No Years 1–6 curriculum level is configured for this class. Kindergarten can use topic worksheets.');
    const adopted = adoptions.data ?? [];
    if (!adopted.length) throw new Error('The school has not selected its curriculum yet. Ask the school office to configure it.');
    const maps = await supabase.from('school_curriculum_subject_maps').select('adoption_id,curriculum_subject_id')
      .eq('school_id', schoolId).eq('subject_id', subjectId).in('adoption_id', adopted.map((a) => a.id));
    if (maps.error) throw new Error(`Could not load the subject curriculum: ${maps.error.message}`);
    if (!maps.data?.length) throw new Error('This subject is not linked to the school curriculum yet. Ask the school office to configure it.');
    if (maps.data.length !== 1) throw new Error('More than one curriculum is linked to this subject. Ask the school office to choose the teaching framework.');
    const map = maps.data[0];
    const adoption = adopted.find((a) => a.id === map.adoption_id)!;
    const [subjects, stages, frameworks, version] = await Promise.all([
      curriculumService.getSubjects(adoption.version_id), curriculumService.getStages(adoption.version_id),
      curriculumService.getFrameworks(),
      supabase.from('curriculum_versions').select('version_code').eq('id', adoption.version_id).maybeSingle(),
    ]);
    if (version.error) throw new Error(`Could not load the curriculum edition: ${version.error.message}`);
    const subject = subjects.find((s) => s.id === map.curriculum_subject_id);
    const stage = stages.find((s) => s.stageNumber === stageNumber);
    const framework = frameworks.find((f) => f.id === adoption.framework_id);
    if (!subject || !stage || !framework || !version.data) throw new Error('The class curriculum mapping is incomplete. Ask the school office to check it.');
    const objectives = await curriculumService.getObjectives({ versionId: adoption.version_id, subjectId: subject.id, stageId: stage.id });
    return { frameworkName: framework.name, versionId: adoption.version_id, versionCode: version.data.version_code, subjectName: subject.name, stageNumber, objectives };
  },
};
