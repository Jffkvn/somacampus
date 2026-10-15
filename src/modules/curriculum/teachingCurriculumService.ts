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

/** A school subject linked to an adopted curriculum, as offered on the curriculum page. */
export interface CurriculumSubjectChoice { subjectId: string; subjectName: string }
export interface CurriculumGroup { code: string; name: string; subStrands: Array<{ code: string; name: string; goals: LearningObjective[] }> }
/** One subject and stage of the school's curriculum, laid out as in the official document. */
export interface CurriculumStageView {
  frameworkName: string;
  versionCode: string;
  subjectName: string;
  stageNumber: number;
  stageNumbers: number[];
  /** Where the goals come from, e.g. the official framework and version. Null when mixed or demonstration content. */
  source: string | null;
  isOfficial: boolean;
  groups: CurriculumGroup[];
  total: number;
  document: { title: string; storagePath: string } | null;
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

  /**
   * Subjects the signed-in person may browse: every linked subject for the
   * principal and admin, the subjects they are assigned to teach for a teacher.
   */
  async getCurriculumSubjects(schoolId: string, teacherId: string, leadership: boolean): Promise<CurriculumSubjectChoice[]> {
    if (!schoolId || (!teacherId && !leadership)) throw new Error('Your school and staff identity are required.');
    const adoptions = await supabase.from('school_curriculum_adoptions').select('id').eq('school_id', schoolId).eq('status', 'active');
    if (adoptions.error) throw new Error(`Could not load the school curriculum: ${adoptions.error.message}`);
    if (!adoptions.data?.length) return [];
    const maps = await supabase.from('school_curriculum_subject_maps').select('subject_id, subjects(id,name)')
      .eq('school_id', schoolId).in('adoption_id', adoptions.data.map((a) => a.id));
    if (maps.error) throw new Error(`Could not load the subject curriculum: ${maps.error.message}`);
    let subjects = (maps.data ?? []).map((row: any) => {
      const subj = Array.isArray(row.subjects) ? row.subjects[0] : row.subjects;
      return { subjectId: row.subject_id as string, subjectName: (subj?.name as string | undefined) ?? 'Subject' };
    });
    if (!leadership) {
      const taught = new Set((await this.getTeachingChoices(schoolId, teacherId)).map((c) => c.subjectId));
      subjects = subjects.filter((s) => taught.has(s.subjectId));
    }
    return Array.from(new Map(subjects.map((s) => [s.subjectId, s])).values()).sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  },

  /** One stage of a subject, grouped by strand and sub-strand in the framework's order. */
  async getCurriculumStage(schoolId: string, subjectId: string, stageNumber: number): Promise<CurriculumStageView> {
    if (!schoolId || !subjectId || !Number.isInteger(stageNumber)) throw new Error('Choose a subject and year first.');
    const adoptions = await supabase.from('school_curriculum_adoptions').select('id,version_id,framework_id').eq('school_id', schoolId).eq('status', 'active');
    if (adoptions.error) throw new Error(`Could not load the school curriculum: ${adoptions.error.message}`);
    const adopted = adoptions.data ?? [];
    if (!adopted.length) throw new Error('The school has not selected its curriculum yet. Ask the school office to configure it.');
    const maps = await supabase.from('school_curriculum_subject_maps').select('adoption_id,curriculum_subject_id')
      .eq('school_id', schoolId).eq('subject_id', subjectId).in('adoption_id', adopted.map((a) => a.id));
    if (maps.error) throw new Error(`Could not load the subject curriculum: ${maps.error.message}`);
    if (!maps.data?.length) throw new Error('This subject is not linked to the school curriculum yet. Ask the school office to configure it.');
    if (maps.data.length !== 1) throw new Error('More than one curriculum is linked to this subject. Ask the school office to choose the teaching framework.');
    const map = maps.data[0];
    const adoption = adopted.find((a) => a.id === map.adoption_id)!;
    const [subjects, stages, frameworks, strands, version, documents] = await Promise.all([
      curriculumService.getSubjects(adoption.version_id), curriculumService.getStages(adoption.version_id),
      curriculumService.getFrameworks(), curriculumService.getStrands(adoption.version_id, map.curriculum_subject_id),
      supabase.from('curriculum_versions').select('version_code').eq('id', adoption.version_id).maybeSingle(),
      supabase.from('curriculum_documents').select('title, storage_path').eq('curriculum_subject_id', map.curriculum_subject_id).eq('is_active', true).limit(1),
    ]);
    if (version.error) throw new Error(`Could not load the curriculum edition: ${version.error.message}`);
    if (documents.error) throw new Error(`Could not load the official document: ${documents.error.message}`);
    const subject = subjects.find((s) => s.id === map.curriculum_subject_id);
    const stage = stages.find((s) => s.stageNumber === stageNumber);
    const framework = frameworks.find((f) => f.id === adoption.framework_id);
    if (!subject || !stage || !framework || !version.data) throw new Error('The curriculum for this subject and year is incomplete. Ask the school office to check it.');
    const objectives = await curriculumService.getObjectives({ versionId: adoption.version_id, subjectId: subject.id, stageId: stage.id });
    const ordered = [...objectives].sort((a, b) => a.progressionOrder - b.progressionOrder || a.code.localeCompare(b.code));
    const groups: CurriculumGroup[] = strands.map((strand) => ({
      code: strand.code, name: strand.name,
      subStrands: [
        ...strand.subStrands.map((ss) => ({ code: ss.code, name: ss.name, goals: ordered.filter((o) => o.subStrandId === ss.id) })),
        { code: strand.code, name: '', goals: ordered.filter((o) => o.strandId === strand.id && !o.subStrandId) },
      ].filter((ss) => ss.goals.length),
    })).filter((g) => g.subStrands.length);
    const sources = new Set(objectives.map((o) => o.provenanceSource ?? ''));
    const isOfficial = objectives.length > 0 && objectives.every((o) => o.isAuthoritative);
    const doc = documents.data?.[0];
    return {
      frameworkName: framework.name, versionCode: version.data.version_code, subjectName: subject.name, stageNumber,
      stageNumbers: stages.map((s) => s.stageNumber).filter((n) => n >= 1 && n <= 6).sort((a, b) => a - b),
      source: isOfficial && sources.size === 1 ? [...sources][0] || null : null, isOfficial, groups, total: objectives.length,
      document: doc ? { title: doc.title, storagePath: doc.storage_path } : null,
    };
  },

  /** A short-lived link to the school's private copy of the official document. */
  async openDocumentUrl(storagePath: string): Promise<string> {
    const { data, error } = await supabase.storage.from('curriculum-documents').createSignedUrl(storagePath, 600);
    if (error || !data?.signedUrl) throw new Error(`The official document could not be opened: ${error?.message ?? 'no link'}`);
    return data.signedUrl;
  },
};
