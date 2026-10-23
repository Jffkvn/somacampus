import { describe, expect, it } from 'vitest';
import { deliveryStatus, dueDay, outcomeOf, popupText } from '../../supabase/functions/send-push/logic';

const monday = new Date('2026-10-19T09:00:00');

describe('phone pop-up words', () => {
  it('starts with the child’s first name and stays short', () => {
    const p = popupText('quiz_set', { childName: 'Amari', quizTitle: 'Adding fractions', dueDate: '2026-10-23' }, monday);
    expect(p.title).toBe('Amari: new quiz');
    expect(p.body).toBe('“Adding fractions”, hand in by Friday.');
  });

  it('says tomorrow for a quiz due tomorrow', () => {
    expect(popupText('quiz_due', { childName: 'Zuri', quizTitle: 'Animal sounds', dueDate: '2026-10-20' }, monday)).toMatchObject({
      title: 'Zuri: quiz due tomorrow',
      body: '“Animal sounds” is not finished yet.',
    });
  });

  it('never shows the mark, even when the notice carries it', () => {
    const p = popupText('quiz_marked', { childName: 'Amari', quizTitle: 'Place value', score: 3, maxScore: 10 }, monday);
    expect(`${p.title} ${p.body}`).not.toMatch(/\d+\s*(\/|out of)\s*\d+|\b3\b/);
    expect(p.body).toBe('“Place value”. Open SomaCampus to see it.');
  });

  it('never shows amounts for fees, or the message text', () => {
    const fee = popupText('fee_payment_received', { childName: 'Amari', amount: 450000, receiptNumber: 'RC-1' }, monday);
    expect(`${fee.title} ${fee.body}`).not.toMatch(/450|RC-1|UGX/);
    const msg = popupText('message_received', { preview: 'Amari was unwell today' }, monday);
    expect(`${msg.title} ${msg.body}`).not.toMatch(/unwell/);
  });

  it('has plain words for any other notice', () => {
    expect(popupText('something_new', null, monday)).toEqual({ title: 'SomaCampus', body: 'You have a new notice.', url: '/' });
  });

  it('names the day simply', () => {
    expect(dueDay('2026-10-19', monday)).toBe('today');
    expect(dueDay('2026-10-20', monday)).toBe('tomorrow');
    expect(dueDay('2026-10-22', monday)).toBe('Thursday');
    expect(dueDay('2026-11-02', monday)).toBe('Mon 2 Nov');
  });
});

describe('what the push service’s answer means', () => {
  it('reads the answer for one phone', () => {
    expect(outcomeOf(201)).toBe('sent');
    expect(outcomeOf(410)).toBe('gone');
    expect(outcomeOf(404)).toBe('gone');
    expect(outcomeOf(429)).toBe('try_later');
    expect(outcomeOf(503)).toBe('try_later');
    expect(outcomeOf(null)).toBe('try_later');
    expect(outcomeOf(400)).toBe('failed');
  });

  it('decides the notice across all of a person’s phones', () => {
    expect(deliveryStatus(['gone', 'sent'], 0)).toBe('sent');
    expect(deliveryStatus(['gone', 'gone'], 0)).toBe('skipped');
    expect(deliveryStatus([], 0)).toBe('skipped');
    expect(deliveryStatus(['try_later'], 10 * 60 * 1000)).toBe('pending');
    expect(deliveryStatus(['try_later'], 2 * 60 * 60 * 1000)).toBe('failed');
    expect(deliveryStatus(['failed'], 0)).toBe('failed');
  });
});
