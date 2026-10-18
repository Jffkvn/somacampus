/**
 * Online quizzes are homework for pupils from Year 3 (owner decision, 18 October 2026).
 * Younger pupils get homework on paper.
 */
export const ONLINE_QUIZ_FROM_YEAR = 3;

/**
 * True when a class is Year 3 or above, read from its level or name ("Year 4", "Stage 5",
 * "Grade 3", "P.4"). Kindergarten classes are never eligible. A class whose level cannot be
 * read is allowed, so a school with its own class names is not blocked.
 */
export function canSetOnlineQuiz(cls: { name?: string | null; stageLevel?: string | null }): boolean {
  const text = `${cls.stageLevel ?? ''} ${cls.name ?? ''}`.toLowerCase();
  if (/\b(kg|kindergarten|nursery|reception|baby|middle|top class|pre-?school|early years)\b/.test(text)) return false;
  const level = text.match(/\b(?:year|stage|grade|primary|p\.?|y)\s*(\d{1,2})\b/);
  if (level) return Number(level[1]) >= ONLINE_QUIZ_FROM_YEAR;
  const bare = text.match(/\b(\d{1,2})\b/);
  return bare ? Number(bare[1]) >= ONLINE_QUIZ_FROM_YEAR : true;
}
