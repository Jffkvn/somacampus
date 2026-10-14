/** Children's worksheet printout: exact picture counts, answer areas, safe markup. */
import { describe, expect, it } from 'vitest';
import { WorksheetDraftSchema, restoreWorksheet, serializeWorksheet, worksheetPrintHtml, type WorksheetDraft } from '../modules/teaching/worksheetDomain';
import { WORKSHEET_PICTURES } from '../modules/teaching/worksheetPictures';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const header = { schoolName: 'Grace School', className: 'KG 2 Red' };
const draft: WorksheetDraft = { title: 'Counting to 10', instructions: 'Count and write.', questions: [
  { prompt: 'How many apples?', answerLines: 2, picture: 'apple', pictureCount: 7, answer: 'box' },
  { prompt: 'Count the fish. Circle the number.', answerLines: 2, picture: 'fish', pictureCount: 5, answer: 'choices', choices: ['4', '5', '6'] },
  { prompt: 'Trace the numbers.', answerLines: 2, answer: 'trace', traceText: '3 5 7' },
  { prompt: 'Draw 4 balls.', answerLines: 2, answer: 'draw' },
  { prompt: 'Write your name.', answerLines: 3 },
] };
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('children\'s worksheet printout', () => {
  it('draws each picture exactly the stated number of times', () => {
    const html = worksheetPrintHtml(draft, 'Kindergarten', header);
    expect(count(html, 'aria-label="apple"')).toBe(7);
    expect(count(html, 'aria-label="fish"')).toBe(5);
  });

  it('gives each answer kind its own space: box, choices, trace, drawing space and lines', () => {
    const html = worksheetPrintHtml(draft, 'Kindergarten', header);
    expect(count(html, '<div class="box">')).toBe(1);
    for (const n of ['4', '5', '6']) expect(html).toContain(`aria-label="${n}"`);
    expect(html).toContain('<div class="trace">3 5 7</div>');
    expect(count(html, '<div class="draw">')).toBe(1);
    expect(count(html, 'class="line wide"')).toBe(3);
    expect(html).toContain('Grace School'); expect(html).toContain('Class: KG 2 Red');
  });

  it('uses larger type and pictures for young classes than for older ones', () => {
    expect(worksheetPrintHtml(draft, 'Kindergarten', header)).toContain('width="54"');
    expect(worksheetPrintHtml(draft, 'Year 5', header)).toContain('width="40"');
  });

  it('escapes teacher and AI text in choices and trace text', () => {
    const html = worksheetPrintHtml({ ...draft, questions: [
      { prompt: 'Pick', answerLines: 2, answer: 'choices', choices: ['<b>x</b>', 'ok'] },
      { prompt: 'Trace', answerLines: 2, answer: 'trace', traceText: '<img src=x>' },
    ] }, 'Year 1', header);
    expect(html).not.toContain('<img'); expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('rejects incoherent questions and unknown pictures', () => {
    const withQuestion = (q: Record<string, unknown>) => WorksheetDraftSchema.safeParse({ title: 'T', instructions: 'I', questions: [{ prompt: 'P', answerLines: 2, ...q }] }).success;
    expect(withQuestion({ answer: 'box', picture: 'apple', pictureCount: 3 })).toBe(true);
    expect(withQuestion({ pictureCount: 3 })).toBe(false);
    expect(withQuestion({ answer: 'choices' })).toBe(false);
    expect(withQuestion({ answer: 'trace' })).toBe(false);
    expect(withQuestion({ picture: 'dragon' })).toBe(false);
    expect(withQuestion({ picture: 'apple', pictureCount: 21 })).toBe(false);
    expect(withQuestion({ picture: '<svg onload=alert(1)>' })).toBe(false);
  });

  it('the AI function accepts exactly the same picture names and answer kinds as the app', () => {
    const edge = readFileSync(path.resolve(process.cwd(), 'supabase/functions/ai-teaching-assistant/aiSchemas.ts'), 'utf8');
    expect(edge).toContain(`WORKSHEET_PICTURE_NAMES = [${WORKSHEET_PICTURES.map((n) => `'${n}'`).join(', ')}] as const`);
    expect(edge).toContain("answer: z.enum(['lines', 'box', 'choices', 'truefalse', 'match', 'label', 'draw', 'trace']).optional()");
  });

  it('still opens worksheets saved before pictures existed, and round-trips the new ones', () => {
    const context = { level: 'Kindergarten', subject: 'General learning', topic: 'Counting' };
    const old = JSON.stringify({ kind: 'somacampus-topic-worksheet', version: 1, provenance: 'teacher-entered-topic', context,
      draft: { title: 'Old', instructions: 'Do it.', questions: [{ prompt: 'Count the stars.', answerLines: 2 }] } });
    expect(restoreWorksheet(old).draft.questions[0]).toEqual({ prompt: 'Count the stars.', answerLines: 2 });
    expect(restoreWorksheet(serializeWorksheet(draft, context)).draft).toEqual(draft);
  });
});

describe('diagrams, the teacher\'s own pictures and new question kinds', () => {
  const base = { title: 'Maths', instructions: 'Answer.' };
  it('draws exact maths diagrams from numbers', async () => {
    const { worksheetDiagramSvg } = await import('../modules/teaching/worksheetDiagrams');
    const line = worksheetDiagramSvg({ type: 'numberLine', from: 0, to: 20, step: 2, hidden: [6, 14] });
    expect(count(line, '<line x1=')).toBe(11 + 1);
    expect(line).not.toContain('>6<'); expect(line).not.toContain('>14<'); expect(line).toContain('>8<');
    expect(count(worksheetDiagramSvg({ type: 'tenFrame', filled: 7 }), '<circle')).toBe(7);
    expect(count(worksheetDiagramSvg({ type: 'fraction', parts: 4, shaded: 3 }), 'fill="#bbb"')).toBe(3);
    expect(count(worksheetDiagramSvg({ type: 'shape', shape: 'circle', count: 3 }), '<circle')).toBe(3);
    expect(() => worksheetDiagramSvg({ type: 'numberLine', from: 0, to: 7, step: 2 })).toThrow();
    expect(worksheetDiagramSvg({ type: 'barChart', labels: ['<b>', 'Tue'], values: [3, 5] })).toContain('&lt;b&gt;');
  });

  it('prints the teacher\'s own picture from a secure link and refuses unsafe or missing links', () => {
    const d: WorksheetDraft = { ...base, questions: [{ prompt: 'Label the plant.', answerLines: 2, answer: 'label', labelCount: 4, image: { path: 'school/images/a.jpg', caption: 'A bean plant' } }] };
    const html = worksheetPrintHtml(d, 'Year 3', header, { images: { 'school/images/a.jpg': 'https://files.example/a.jpg?token=1' } });
    expect(html).toContain('<img src="https://files.example/a.jpg?token=1"'); expect(html).toContain('A bean plant');
    expect(count(html, '<li><span></span></li>')).toBe(4);
    expect(() => worksheetPrintHtml(d, 'Year 3', header, { images: { 'school/images/a.jpg': 'javascript:alert(1)' } })).toThrow(/unsafe/);
    expect(() => worksheetPrintHtml(d, 'Year 3', header)).toThrow(/not loaded/);
  });

  it('will not print a worksheet that is still waiting for a picture, but previews a placeholder', () => {
    const d: WorksheetDraft = { ...base, questions: [{ prompt: 'Label it.', answerLines: 2, answer: 'label', imageNeeded: 'Diagram of the heart' }] };
    expect(() => worksheetPrintHtml(d, 'Year 5', header)).toThrow(/Add the picture for question 1/);
    expect(worksheetPrintHtml(d, 'Year 5', header, { preview: true })).toContain('Picture to add: Diagram of the heart');
  });

  it('prints true-or-false and matching with the right-hand answers moved out of line', () => {
    const d: WorksheetDraft = { ...base, questions: [
      { prompt: 'Plants need light.', answerLines: 2, answer: 'truefalse' },
      { prompt: 'Match.', answerLines: 2, answer: 'match', pairs: [{ left: 'root', right: 'takes in water' }, { left: 'leaf', right: 'makes food' }, { left: 'stem', right: 'holds the plant up' }] },
    ] };
    const html = worksheetPrintHtml(d, 'Year 3', header);
    expect(html).toContain('aria-label="True"'); expect(html).toContain('aria-label="False"');
    expect(html.indexOf('root <i>')).toBeLessThan(html.indexOf('<i></i> makes food'));
    expect(html).not.toMatch(/root <i><\/i><\/div><div class="m-gap"><\/div><div class="m-right"><i><\/i> takes in water/);
  });
});

describe('ruler diagram', () => {
  it('draws a centimetre ruler with whole and half marks, and an object from 0 to its length', async () => {
    const { worksheetDiagramSvg } = await import('../modules/teaching/worksheetDiagrams');
    const ruler = worksheetDiagramSvg({ type: 'ruler', length: 10 });
    for (let n = 0; n <= 10; n++) expect(ruler).toContain(`>${n}</text>`);
    expect(count(ruler, '<line x1=')).toBe(21);
    const withPencil = worksheetDiagramSvg({ type: 'ruler', length: 10, objectLength: 7, object: 'pencil' });
    expect(withPencil).toContain('aria-label="A pencil on a centimetre ruler"');
    expect(withPencil).toContain('x2="268"'); // pencil end: 16 + 7 × 36
    expect(() => worksheetDiagramSvg({ type: 'ruler', length: 6, objectLength: 9 })).toThrow();
  });
  it('the AI function accepts the ruler too', () => {
    const edge = readFileSync(path.resolve(process.cwd(), 'supabase/functions/ai-teaching-assistant/aiSchemas.ts'), 'utf8');
    expect(edge).toContain("z.literal('ruler')");
  });
});

describe('whole-worksheet layout', () => {
  const d: WorksheetDraft = { title: 'T', instructions: 'I', questions: [{ prompt: 'P', answerLines: 2 }] };
  it('prints roomy spacing and larger text when chosen, and the standard look otherwise', () => {
    const plain = worksheetPrintHtml(d, 'Year 3', header);
    const roomy = worksheetPrintHtml({ ...d, layout: { spacing: 'roomy', textSize: 'large' } }, 'Year 3', header);
    expect(plain).not.toContain('margin-top:32px;padding:22px');
    expect(roomy).toContain('.question{margin-top:32px;padding:22px}');
    expect(roomy).toContain('body{font-size:19px}');
    expect(worksheetPrintHtml({ ...d, layout: { spacing: 'compact' } }, 'Year 3', header)).toContain('.question{margin-top:10px;padding:10px}');
  });
  it('keeps the layout when a worksheet is saved and reopened', () => {
    const context = { level: 'Year 3', subject: 'Maths', topic: 'T' };
    expect(restoreWorksheet(serializeWorksheet({ ...d, layout: { spacing: 'roomy' } }, context)).draft.layout).toEqual({ spacing: 'roomy' });
  });
});
