// Phase B: Edge-side mirror of src/modules/teaching/teachingAiSchema.ts.
//
// The Edge function cannot import Vite client sources, so the minimal output
// contracts are DUPLICATED here with npm:zod and validated BEFORE any Gemini
// output is returned. Any change to the canonical client schema must be
// reflected here (and vice versa); parity of the key invariants is asserted by
// src/test/teaching-ai-provider.test.ts ("Edge schema mirror parity").
//
// Unified rubric shape (prompt shape): { criteria, maxPoints, guidance }.
// The legacy divergent shape is intentionally NOT accepted here.

import { z } from "npm:zod";

export const FORBIDDEN_GRADING_KEYS_EDGE = [
  'score',
  'mark',
  'marks',
  'percentage',
  'percent',
  'grade',
  'ranking',
  'rank',
] as const;

export const RubricCriterionEdgeSchema = z
  .object({
    criteria: z.string().min(1),
    maxPoints: z.number().positive(),
    guidance: z.string().min(1),
  })
  .strict();

export const AssignmentDraftEdgeSchema = z
  .object({
    title: z.string().min(1),
    instructions: z.string().min(1),
    rubric: z.array(RubricCriterionEdgeSchema).min(1),
    maxScore: z.number().positive(),
    // Known governance envelope passthroughs (optional): model outputs that
    // echo these fields must still validate; anything else is rejected.
    provider: z.string().optional(),
    isAiDrafted: z.literal(true).optional(),
    requiresHumanApproval: z.literal(true).optional(),
    status: z.literal("draft").optional(),
    approvalState: z.string().optional(),
  })
  .strict();

const gradingKeyRefinement = (obj: Record<string, unknown>, ctx: z.RefinementCtx) => {
  for (const key of Object.keys(obj)) {
    if ((FORBIDDEN_GRADING_KEYS_EDGE as readonly string[]).includes(key.toLowerCase())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Forbidden grading key present: "${key}". AI grading is never permitted.`,
      });
    }
  }
};

const NO_GRADE_TEXT_EDGE_CI =
  /(%|\bpercent(?:age)?s?\b|\bmarks?\b|\bscores?\b|\bscored\b|\brankings?\b|\branked\b|\bgrade\s+[A-F]\b|\bfinal\s+grades?\b|\bgraded?\s+\d+\s*\/\s*\d+|\bgrading\s+(scale|system)\b)/i;

// Policy (Phase C drive-by): the 2+-digit number pattern is lowercase-only
// ('grade 85' rejected) so capitalized stage labels ('Grade 10') pass.
// No /i flag by design.
const NO_GRADE_NUMBER_CS =
  /\bgraded?\s+\d{2,}\b/;

const containsGradingProseEdge = (t: string): boolean =>
  NO_GRADE_TEXT_EDGE_CI.test(t) || NO_GRADE_NUMBER_CS.test(t);

export const ObservationDraftEdgeSchema = z
  .object({
    observationType: z.enum(["learning_progress", "misconception"]),
    observationText: z
      .string()
      .min(1)
      .refine((t) => !containsGradingProseEdge(t), {
        message: "Observation text must not contain scores, percentages, marks, or grades.",
      }),
    suggestedFollowupFocus: z.string().min(1).optional(),
    // Known governance envelope passthroughs (optional): model outputs that
    // echo these fields must still validate; anything else is rejected.
    provider: z.string().optional(),
    isAiDrafted: z.literal(true).optional(),
    requiresHumanApproval: z.literal(true).optional(),
    isGradingForbidden: z.literal(true).optional(),
  })
  .strict()
  .superRefine(gradingKeyRefinement);

export const InterventionDraftEdgeSchema = z
  .object({
    learningArea: z.string().min(1),
    topicName: z.string().min(1),
    reason: z.string().min(1),
    strategyAction: z.string().min(1),
    targetOutcome: z.string().min(1),
    suggestedDurationDays: z.number().int().positive(),
    // Status is forced to draft, defaulting when omitted (the prompt does not
    // request it). Anything else is rejected, never coerced.
    status: z.literal("draft").default("draft"),
    // Known governance envelope passthroughs (optional).
    provider: z.string().optional(),
    studentId: z.string().optional(),
    isAiSuggested: z.literal(true).optional(),
  })
  .strict();

// Printable content only; teacher review occurs in the application. Pictures are
// names from the application's built-in set, never image data or markup.
export const WORKSHEET_PICTURE_NAMES = ['apple', 'star', 'ball', 'fish', 'flower', 'heart', 'sun', 'tree', 'cup', 'book'] as const;
const shortLabel = z.string().trim().min(1).max(12);
// Maths diagrams the application draws from numbers; mirrors src/modules/teaching/worksheetDiagrams.ts.
export const WorksheetDiagramEdgeSchema = z.union([
  z.object({ type: z.literal('numberLine'), from: z.number().int().min(-100).max(1000), to: z.number().int().min(-100).max(1000),
    step: z.number().int().min(1).max(100), hidden: z.array(z.number().int()).max(10).optional() }).strict()
    .refine((d) => d.to > d.from && (d.to - d.from) / d.step >= 2 && (d.to - d.from) / d.step <= 20 && (d.to - d.from) % d.step === 0),
  z.object({ type: z.literal('clock'), hour: z.number().int().min(1).max(12), minute: z.number().int().min(0).max(55).multipleOf(5), showHands: z.boolean() }).strict(),
  z.object({ type: z.literal('shape'), shape: z.enum(['triangle', 'square', 'rectangle', 'circle', 'pentagon', 'hexagon']), count: z.number().int().min(1).max(10) }).strict(),
  z.object({ type: z.literal('fraction'), parts: z.number().int().min(2).max(12), shaded: z.number().int().min(0).max(12) }).strict().refine((d) => d.shaded <= d.parts),
  z.object({ type: z.literal('barChart'), labels: z.array(shortLabel).min(2).max(6), values: z.array(z.number().int().min(0).max(20)).min(2).max(6) }).strict()
    .refine((d) => d.labels.length === d.values.length),
  z.object({ type: z.literal('tenFrame'), filled: z.number().int().min(0).max(10) }).strict(),
  z.object({ type: z.literal('ruler'), length: z.number().int().min(5).max(15), objectLength: z.number().int().min(1).max(15).optional(),
    object: z.enum(['pencil', 'crayon', 'ribbon']).optional() }).strict()
    .refine((d) => d.objectLength === undefined || d.objectLength <= d.length),
]);
// The AI never supplies a stored picture ("image"); it may only describe one for the teacher to add.
export const WorksheetQuestionEdgeSchema = z.object({
  prompt: z.string().trim().min(1).max(800),
  answerLines: z.number().int().min(1).max(6),
  answer: z.enum(['lines', 'box', 'choices', 'truefalse', 'match', 'label', 'draw', 'trace']).optional(),
  choices: z.array(z.string().trim().min(1).max(24)).min(2).max(4).optional(),
  traceText: z.string().trim().min(1).max(20).optional(),
  pairs: z.array(z.object({ left: z.string().trim().min(1).max(40), right: z.string().trim().min(1).max(40) }).strict()).min(2).max(6).optional(),
  labelCount: z.number().int().min(1).max(8).optional(),
  picture: z.enum(WORKSHEET_PICTURE_NAMES).optional(),
  pictureCount: z.number().int().min(1).max(20).optional(),
  diagram: WorksheetDiagramEdgeSchema.optional(),
  imageNeeded: z.string().trim().min(1).max(160).optional(),
}).strict().superRefine((q, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (q.pictureCount !== undefined && !q.picture) issue('pictureCount needs a picture');
  if ([q.picture, q.diagram, q.imageNeeded].filter(Boolean).length > 1) issue('one figure per question');
  if (q.answer === 'choices' && !q.choices) issue('choices are required');
  if (q.answer === 'trace' && !q.traceText) issue('traceText is required');
  if (q.answer === 'match' && !q.pairs) issue('pairs are required');
  if (q.answer === 'label' && !(q.picture || q.diagram || q.imageNeeded)) issue('label needs a figure');
});
export const hasWorksheetFigure = (q: { picture?: unknown; diagram?: unknown; imageNeeded?: unknown }) => Boolean(q.picture || q.diagram || q.imageNeeded);
export const WorksheetDraftEdgeSchema = z.object({
  title: z.string().trim().min(1).max(120),
  instructions: z.string().trim().min(1).max(1200),
  questions: z.array(WorksheetQuestionEdgeSchema).min(1).max(20),
  teacherNotes: z.string().max(1600).optional(),
  provider: z.string().optional(), isAiDrafted: z.literal(true).optional(), requiresHumanApproval: z.literal(true).optional(), status: z.literal('draft').optional(), approvalState: z.literal('unreviewed').optional(),
}).strict();

// "Read my plan": units copied from photos of a handwritten term plan, for the
// teacher to check. Weeks are left out when the page does not show them.
export const TermPlanUnitEdgeSchema = z.object({
  title: z.string().trim().min(1).max(200),
  weekStart: z.number().int().min(1).max(20).optional(),
  weekEnd: z.number().int().min(1).max(20).optional(),
  learningFocus: z.string().trim().max(1000).optional(),
}).strict().refine((u) => u.weekStart === undefined || u.weekEnd === undefined || u.weekEnd >= u.weekStart);
export const TermPlanReadingEdgeSchema = z.object({
  units: z.array(TermPlanUnitEdgeSchema).max(20),
  couldNotRead: z.string().trim().max(600).optional(),
  questions: z.array(z.string().trim().min(1).max(200)).max(15).optional(),
}).strict();

// "Check my plan": suggestions against the official goals the server supplied.
// Codes are checked against that list on the server before anything is returned.
export const TermPlanCheckEdgeSchema = z.object({
  summary: z.string().trim().max(600).optional(),
  units: z.array(z.object({
    unitNumber: z.number().int().min(1).max(200),
    goalCodes: z.array(z.string().trim().min(1).max(20)).max(30),
    note: z.string().trim().max(400).optional(),
  }).strict()).max(40),
  notCovered: z.array(z.string().trim().min(1).max(20)).max(150).optional(),
  timing: z.array(z.string().trim().min(1).max(300)).max(10).optional(),
  order: z.array(z.string().trim().min(1).max(300)).max(10).optional(),
}).strict();

// Lesson notes copied from a photo of the teacher's handwriting, word for word.
export const LessonNotesReadingEdgeSchema = z.object({
  text: z.string().max(6000),
  questions: z.array(z.string().trim().min(1).max(200)).max(10).optional(),
}).strict();

// Online quiz homework: multiple choice (four choices, one right) and true/false, each with a
// short explanation the pupil sees after finishing. The teacher checks every question.
const QuizChoiceText = z.string().trim().min(1).max(120);
export const QuizQuestionEdgeSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('mcq'),
    prompt: z.string().trim().min(3).max(300),
    choices: z.array(QuizChoiceText).length(4),
    correct: z.number().int().min(0).max(3),
    explanation: z.string().trim().min(3).max(300),
  }).strict(),
  z.object({
    type: z.literal('truefalse'),
    prompt: z.string().trim().min(3).max(300),
    answer: z.boolean(),
    explanation: z.string().trim().min(3).max(300),
  }).strict(),
]);
export const QuizDraftEdgeSchema = z.object({
  title: z.string().trim().min(2).max(120),
  questions: z.array(QuizQuestionEdgeSchema).min(1).max(20),
}).strict();
