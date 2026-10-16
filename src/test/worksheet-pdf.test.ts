/** Worksheet PDF: file name and page splitting between questions. */
import { describe, expect, it, vi } from 'vitest';
import { pageBreaks, worksheetPdfFileName } from '../modules/teaching/worksheetPdf';

describe('worksheet PDF', () => {
  it('names the file after the worksheet and class, without unsafe characters', () => {
    expect(worksheetPdfFileName({ title: 'Time: hours/half past', instructions: 'x', questions: [] } as never, { schoolName: 'S', className: 'Year 2 Test' }))
      .toBe('Time hours half past - Year 2 Test.pdf');
  });

  it('keeps a short sheet on one page', () => {
    expect(pageBreaks([300, 600], 650, 1000)).toEqual([[0, 650]]);
  });

  it('starts a new page at a question boundary, never through a question', () => {
    // Questions end at 400, 800 and 1200; a page holds 1000.
    expect(pageBreaks([400, 800, 1200], 1250, 1000)).toEqual([[0, 800], [800, 1250]]);
  });

  it('covers the whole sheet with no gaps or overlaps', () => {
    const bottoms = [350, 700, 1050, 1400, 1750, 2100, 2450];
    const pages = pageBreaks(bottoms, 2500, 1000);
    expect(pages[0][0]).toBe(0); expect(pages[pages.length - 1][1]).toBe(2500);
    for (let i = 1; i < pages.length; i++) expect(pages[i][0]).toBe(pages[i - 1][1]);
    for (const [from, to] of pages) { expect(to - from).toBeLessThanOrEqual(1000); expect([...bottoms, 2500]).toContain(to); }
  });

  it('only cuts a single block that is taller than a page', () => {
    expect(pageBreaks([300, 2600], 2700, 1000)).toEqual([[0, 300], [300, 1300], [1300, 2300], [2300, 2700]]);
  });
});

describe('Download PDF never leaves an empty file', () => {
  const draft = { title: 'Sums', instructions: 'Answer.', questions: [{ prompt: 'Write 2 + 3.', answerLines: 1 }] };
  it('reports a missing class before opening the Save window', async () => {
    const { downloadWorksheetPdf } = await import('../modules/teaching/worksheetPdf');
    const picker = vi.fn();
    (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = picker;
    await expect(downloadWorksheetPdf(draft, 'Year 2', { schoolName: 'Grace School', className: '' })).rejects.toThrow(/Choose the class/);
    expect(picker).not.toHaveBeenCalled();
  });
  it('removes the file the Save window created if making the PDF fails', async () => {
    const { downloadWorksheetPdf } = await import('../modules/teaching/worksheetPdf');
    const remove = vi.fn(async () => undefined);
    (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = vi.fn(async () => ({ createWritable: vi.fn(), remove }));
    // jsdom cannot draw pages, so the PDF step fails here, as a real failure would.
    await expect(downloadWorksheetPdf(draft, 'Year 2', { schoolName: 'Grace School', className: 'Year 2 Blue' })).rejects.toThrow();
    expect(remove).toHaveBeenCalled();
  });
});
