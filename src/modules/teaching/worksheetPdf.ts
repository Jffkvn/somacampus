import { worksheetPrintHtml, type WorksheetDraft, type WorksheetPrintHeader } from './worksheetDomain';

/**
 * Makes an A4 PDF of the worksheet in the browser and offers it to save.
 * The sheet is drawn from the same escaped HTML as the printout, at twice
 * screen resolution, and pages break between questions, never through one.
 */
const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const MARGIN_MM = 12;
const CSS_WIDTH = 720; // content width in CSS pixels (≈ 186 mm)

export function worksheetPdfFileName(draft: WorksheetDraft, header: WorksheetPrintHeader): string {
  return `${draft.title} - ${header.className}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) + '.pdf';
}

/**
 * Splits the sheet into page slices, ending each page at the last question that
 * fits. Only a single block taller than a page is ever cut.
 */
export function pageBreaks(blockBottoms: number[], totalHeight: number, pageHeight: number): Array<[number, number]> {
  const cuts = [...blockBottoms.filter((b) => b > 0 && b < totalHeight).sort((a, b) => a - b), totalHeight];
  const pages: Array<[number, number]> = [];
  let start = 0;
  let lastFit = 0;
  for (const bottom of cuts) {
    while (bottom - start > pageHeight) {
      const end = lastFit > start ? lastFit : start + pageHeight;
      pages.push([start, end]);
      start = end; lastFit = start;
    }
    lastFit = bottom;
  }
  if (lastFit > start) pages.push([start, lastFit]);
  return pages;
}

export async function createWorksheetPdf(draft: WorksheetDraft, level: string, header: WorksheetPrintHeader, images: Record<string, string>): Promise<Blob> {
  const html = worksheetPrintHtml(draft, level, header, { images });
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  Object.assign(frame.style, { position: 'fixed', left: '-10000px', top: '0', width: `${CSS_WIDTH}px`, height: '1200px', border: '0' });
  const loaded = new Promise<void>((resolve) => { frame.onload = () => resolve(); });
  frame.srcdoc = html;
  document.body.appendChild(frame);
  try {
    await loaded;
    const doc = frame.contentDocument;
    if (!doc) throw new Error('The worksheet could not be prepared for the PDF.');
    await Promise.all(Array.from(doc.images).map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })));
    if (Array.from(doc.images).some((img) => !img.naturalWidth)) throw new Error('A picture on the worksheet could not be loaded. Reload the page and try again.');
    const body = doc.body;
    body.style.width = `${CSS_WIDTH}px`;
    const canvas = await html2canvas(body, { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: CSS_WIDTH, logging: false });
    const pxPerMm = canvas.width / (PAGE_W_MM - MARGIN_MM * 2);
    const pageHeightPx = Math.floor((PAGE_H_MM - MARGIN_MM * 2) * pxPerMm);
    const scale = canvas.width / body.scrollWidth;
    const bottoms = Array.from(body.querySelectorAll<HTMLElement>('.question')).map((el) => Math.ceil((el.offsetTop + el.offsetHeight + 4) * scale));
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    pageBreaks(bottoms, canvas.height, pageHeightPx).forEach(([from, to], index) => {
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = to - from;
      const ctx = slice.getContext('2d');
      if (!ctx) throw new Error('The PDF could not be drawn in this browser.');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, from, canvas.width, to - from, 0, 0, canvas.width, to - from);
      if (index > 0) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN_MM, MARGIN_MM, PAGE_W_MM - MARGIN_MM * 2, (to - from) / pxPerMm);
    });
    pdf.setProperties({ title: draft.title, subject: `${header.schoolName} · ${header.className}` });
    return pdf.output('blob');
  } finally {
    frame.remove();
  }
}

type SaveFilePicker = (options: { suggestedName: string; types: Array<{ description: string; accept: Record<string, string[]> }> }) =>
  Promise<{ createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>; remove?: () => Promise<void> }>;

/**
 * Creates the PDF and saves it. Where the browser supports it (Chrome, Edge),
 * the teacher chooses the folder and name in the browser's Save window;
 * elsewhere it downloads with the worksheet's name. Returns false if cancelled.
 */
export async function downloadWorksheetPdf(draft: WorksheetDraft, level: string, header: WorksheetPrintHeader, images: Record<string, string> = {}): Promise<boolean> {
  // Check everything first, so a problem is reported before any file is created.
  worksheetPrintHtml(draft, level, header, { images });
  const fileName = worksheetPdfFileName(draft, header);
  const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (picker) {
    let handle: Awaited<ReturnType<SaveFilePicker>>;
    try { handle = await picker({ suggestedName: fileName, types: [{ description: 'PDF document', accept: { 'application/pdf': ['.pdf'] } }] }); }
    catch (err) { if ((err as { name?: string })?.name === 'AbortError') return false; throw err; }
    try {
      const blob = await createWorksheetPdf(draft, level, header, images);
      const writable = await handle.createWritable();
      await writable.write(blob); await writable.close();
    } catch (err) {
      // The Save window has already created the file; never leave an empty PDF behind.
      await handle.remove?.().catch(() => undefined);
      throw err;
    }
    return true;
  }
  const blob = await createWorksheetPdf(draft, level, header, images);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = fileName;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
