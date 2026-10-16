import { supabase } from '@/lib/supabase';
import { resourceLibraryService } from './resourceLibraryService';
import { WorksheetContextSchema, WorksheetDraftSchema, serializeWorksheet, type WorksheetDraft, type WorksheetContext } from './worksheetDomain';
/** Kinds of question a teacher can ask for in the worksheet form. */
export const WORKSHEET_QUESTION_KINDS = ['short', 'choices', 'fill', 'truefalse', 'match', 'label', 'draw'] as const;
export type WorksheetQuestionKind = typeof WORKSHEET_QUESTION_KINDS[number];
export interface WorksheetRequest extends WorksheetContext {
  schoolId: string; teacherId: string; classId?: string; subjectId?: string;
  difficulty: 'simple' | 'standard' | 'challenge'; questionCount: number;
  /** How many questions should have a picture or diagram (0..questionCount). */
  figureCount?: number;
  questionKinds?: WorksheetQuestionKind[];
  note?: string; title?: string; objective?: string;
}
export const worksheetService = {
  async generate(request: WorksheetRequest): Promise<WorksheetDraft> {
    if (!request.schoolId || !request.teacherId || !request.topic.trim()) throw new Error('Your school, staff identity and topic are required.');
    if (!WorksheetContextSchema.safeParse(request).success) throw new Error('Choose a teaching level, a topic within 200 characters and a learning area within 80 characters.');
    if (!['Kindergarten', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6'].includes(request.level)
      || !Number.isInteger(request.questionCount) || request.questionCount < 1 || request.questionCount > 20) throw new Error('Choose a teaching level and 1–20 questions.');
    if (request.level === 'Kindergarten') throw new Error('Kindergarten worksheets are uploaded or written by the teacher.');
    const figures = request.figureCount ?? 0;
    if (!Number.isInteger(figures) || figures < 0 || figures > request.questionCount) throw new Error('The number of questions with a picture must be between 0 and the number of questions.');
    const { data, error } = await supabase.functions.invoke('ai-teaching-assistant', {
      body: { action: 'generate_worksheet', payload: request }, timeout: 35000,
    });
    if (error) {
      // Only interpret the structured error code; provider settings/messages stay off the pupil/teacher screen.
      let unconfigured = false;
      if (error.context instanceof Response && error.context.status === 503) {
        try { unconfigured = (await error.context.clone().json())?.error === 'AI_PROVIDER_UNCONFIGURED'; }
        catch { /* An unreadable error response cannot be treated as a successful draft. */ }
      }
      if (unconfigured) throw new Error('AI worksheet generation is not set up yet. You can write your own questions.');
      // Request problems (4xx) carry the school's own plain message, such as an unassigned class.
      if (error.context instanceof Response && error.context.status >= 400 && error.context.status < 500) {
        let reason = '';
        try { const body = await error.context.clone().json(); reason = typeof body?.message === 'string' ? body.message.slice(0, 200) : ''; }
        catch { /* Fall through to the general message. */ }
        if (reason) throw new Error(`Could not prepare the worksheet: ${reason}`);
      }
      throw new Error(`Could not prepare the worksheet: ${error.message}. Please try again or write your own questions.`);
    }
    const parsed = WorksheetDraftSchema.safeParse(data);
    if (!parsed.success) throw new Error('The worksheet response was incomplete. Please try again.');
    // A different number of questions is shown to the teacher with a note, not discarded.
    // AI-suggested pictures are descriptions for the teacher to fill; it never supplies a stored picture.
    if (parsed.data.questions.some((q) => q.image)) throw new Error('The worksheet response was not valid. Please try again.');
    return parsed.data;
  },
  async save(schoolId: string, authorName: string, context: WorksheetContext, draft: WorksheetDraft, reviewed: boolean) {
    if (!reviewed) throw new Error('Review and approve the worksheet before saving it.');
    if (!WorksheetContextSchema.safeParse(context).success) throw new Error('Check the teaching level, topic and learning area before saving the worksheet.');
    const checked = WorksheetDraftSchema.parse(draft);
    return resourceLibraryService.createResource({ schoolId, authorName, title: checked.title, type: 'worksheet',
      subject: context.subject, stageLevel: context.level, topic: context.topic,
      curriculumObjectiveCode: 'TEACHER_TOPIC', curriculumObjectiveText: `Teacher-entered topic: ${context.topic}. Not an official curriculum objective.`,
      approvalState: 'teacher_approved', previewText: `${checked.instructions}\n${checked.questions[0].prompt}`.slice(0, 400),
      contentText: serializeWorksheet(checked, context), tags: ['topic-worksheet', 'teacher-reviewed'] });
  },
};
