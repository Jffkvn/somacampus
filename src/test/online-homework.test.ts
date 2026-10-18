import { describe, it, expect } from 'vitest';
import { canSetOnlineQuiz } from '../modules/teaching/onlineHomework';

describe('online quizzes are for Year 3 and up', () => {
  it('allows Year 3 and above, however the school names its classes', () => {
    for (const c of [{ stageLevel: 'Year 3' }, { name: 'Stage 5 Blue' }, { name: 'Year 6' }, { name: 'Grade 4' }, { name: 'P.4' }, { stageLevel: '5' }]) {
      expect(canSetOnlineQuiz(c)).toBe(true);
    }
  });
  it('keeps younger pupils on paper', () => {
    for (const c of [{ stageLevel: 'Year 2' }, { name: 'Year 1 Red' }, { name: 'Stage 2' }, { name: 'KG 2' }, { name: 'Nursery' }, { name: 'Top Class' }, { name: 'Reception' }]) {
      expect(canSetOnlineQuiz(c)).toBe(false);
    }
  });
  it('does not block a class whose level cannot be read', () => {
    expect(canSetOnlineQuiz({ name: 'Blue Room' })).toBe(true);
  });
});
