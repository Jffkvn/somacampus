import { z } from 'zod';
import { supabase } from '../../lib/supabase';
import type { QuizQuestionDraft } from './quizDomain';

/** What the teacher chooses before the AI writes the quiz (the same idea as worksheets). */
export interface QuizAiRequest {
  schoolId: string;
  classId: string;
  subjectId: string;
  topic: string;
  objectiveId?: string | null;
  difficulty: 'simple' | 'standard' | 'challenge';
  questionCount: number;
  trueFalse: 'none' | 'some';
  note?: string;
  /** Questions already in the quiz, so a swapped question is new. */
  avoid?: string[];
}

const AiQuestion = z.discriminatedUnion('type', [
  z.object({ type: z.literal('mcq'), prompt: z.string().min(1), choices: z.array(z.string().min(1)).length(4), correct: z.number().int().min(0).max(3), explanation: z.string().min(1) }),
  z.object({ type: z.literal('truefalse'), prompt: z.string().min(1), answer: z.boolean(), explanation: z.string().min(1) }),
]);
const AiQuiz = z.object({ title: z.string().min(1), questions: z.array(AiQuestion).min(1).max(20) });

export const QUIZ_QUESTION_COUNTS = [5, 10, 15, 20] as const;

/** One AI question as an editable quiz question; the explanation is kept in its answer key. */
export function toQuestionDraft(q: z.infer<typeof AiQuestion>): QuizQuestionDraft {
  if (q.type === 'mcq') {
    const ids = ['a', 'b', 'c', 'd'];
    return {
      questionType: 'mcq',
      prompt: q.prompt,
      options: q.choices.map((text, i) => ({ id: ids[i], text })),
      answerKey: { correct_option_id: ids[q.correct], explanation: q.explanation },
      marks: 1,
    };
  }
  return { questionType: 'true_false', prompt: q.prompt, options: [], answerKey: { correct: q.answer, explanation: q.explanation }, marks: 1 };
}

export const quizAiService = {
  async generate(request: QuizAiRequest): Promise<{ title: string; questions: QuizQuestionDraft[] }> {
    if (!request.topic.trim() || request.topic.length > 200) throw new Error('Write the topic, in up to 200 characters.');
    if (!Number.isInteger(request.questionCount) || request.questionCount < 1 || request.questionCount > 20) throw new Error('Choose 1 to 20 questions.');
    const { data, error } = await supabase.functions.invoke('ai-teaching-assistant', {
      body: { action: 'generate_quiz', payload: { ...request, topic: request.topic.trim(), note: request.note?.trim() || undefined, objectiveId: request.objectiveId || undefined } },
      timeout: 95000,
    });
    if (error) {
      const ctx = (error as any).context;
      let body: any = null;
      if (ctx instanceof Response) {
        try { body = await ctx.clone().json(); } catch { /* unreadable error body */ }
      }
      if (body?.error === 'AI_PROVIDER_UNCONFIGURED') throw new Error('AI is not set up for the school yet. You can write the questions yourself.');
      if (ctx instanceof Response && ctx.status >= 400 && ctx.status < 500 && typeof body?.message === 'string') {
        throw new Error(body.message.slice(0, 200));
      }
      throw new Error('The questions could not be made just now. Please try again, or write them yourself.');
    }
    const parsed = AiQuiz.safeParse(data);
    if (!parsed.success) throw new Error('The questions came back incomplete. Please try again.');
    return { title: parsed.data.title, questions: parsed.data.questions.map(toQuestionDraft) };
  },
};
