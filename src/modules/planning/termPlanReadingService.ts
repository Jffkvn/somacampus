import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import type { TermPlanFile } from './termPlanFileService';

/** Mirrors TermPlanReadingEdgeSchema in supabase/functions/ai-teaching-assistant/aiSchemas.ts. */
const ReadUnitSchema = z.object({
  title: z.string().trim().min(1).max(200),
  weekStart: z.number().int().min(1).max(20).optional(),
  weekEnd: z.number().int().min(1).max(20).optional(),
  learningFocus: z.string().trim().max(1000).optional(),
});
const ReadingSchema = z.object({ units: z.array(ReadUnitSchema).max(20), couldNotRead: z.string().max(600).optional(), questions: z.array(z.string().max(200)).max(15).optional() });

export const TERM_PLAN_READ_MAX_PAGES = 8;
/** Pages sent to the AI in one request; longer plans are read in parts. */
const PAGES_PER_REQUEST = 4;
const MAX_UNITS = 20;
const PAGE_LONG_SIDE = 1600;
const PAGE_MAX_CHARS = 3_000_000;
const READABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** A unit row as the teacher edits it. Weeks are text so an unread week can stay empty until filled. */
export interface UnitRow { title: string; weekStart: string; weekEnd: string; learningFocus: string }
export interface PlanReading { units: UnitRow[]; couldNotRead: string | null; questions: string[] }

export const isReadablePlanPage = (file: TermPlanFile) => READABLE_TYPES.includes(file.mimeType);

/** Checks the rows and returns them in the shape the server accepts, or the first problem in plain words. */
export function checkUnitRows(rows: UnitRow[]): { units: Array<{ title: string; weekStart: number; weekEnd: number; learningFocus: string }> } | { problem: string } {
  if (!rows.length) return { problem: 'Add at least one unit.' };
  if (rows.length > 20) return { problem: 'Add at most 20 units at a time.' };
  const units = [];
  for (const [index, row] of rows.entries()) {
    const label = `Unit ${index + 1}`;
    const title = row.title.trim();
    const start = Number(row.weekStart);
    const end = Number(row.weekEnd || row.weekStart);
    if (!title) return { problem: `${label}: write the topic.` };
    if (title.includes('[?]') || row.learningFocus.includes('[?]')) return { problem: `${label}: replace [?] with the word from your plan.` };
    if (title.length > 200 || row.learningFocus.trim().length > 1000) return { problem: `${label}: shorten the text.` };
    if (!row.weekStart.trim() || !Number.isInteger(start) || start < 1 || start > 20) return { problem: `${label}: write the first week (1 to 20).` };
    if (!Number.isInteger(end) || end < start || end > 20) return { problem: `${label}: the last week must be from week ${start} to 20.` };
    units.push({ title, weekStart: start, weekEnd: end, learningFocus: row.learningFocus.trim() });
  }
  return { units };
}

/** Reduces a photo so handwriting stays readable but the request stays small. */
async function pageDataUrl(file: TermPlanFile): Promise<string> {
  const { data, error } = await supabase.storage.from('term-plans').download(file.storagePath);
  if (error || !data) throw new Error(`Page "${file.fileName}" could not be opened: ${error?.message ?? 'no file'}`);
  const bitmap = await createImageBitmap(data);
  const scale = Math.min(1, PAGE_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot prepare the photo.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL('image/jpeg', 0.82);
  if (url.length > PAGE_MAX_CHARS) throw new Error(`Page "${file.fileName}" is too large to read.`);
  return url;
}

async function readPart(schoolId: string, schemeId: string, pages: string[], firstPage: number) {
  const { data, error } = await supabase.functions.invoke('ai-teaching-assistant', {
    body: { action: 'read_term_plan', payload: { schoolId, schemeId, pages, firstPage } }, timeout: 105000,
  });
  if (error) {
    if (error.context instanceof Response) {
      let body: { error?: string; message?: string } | null = null;
      try { body = await error.context.clone().json(); } catch { /* Use the general message below. */ }
      if (error.context.status === 503 && body?.error === 'AI_PROVIDER_UNCONFIGURED') throw new Error('Reading plans is not set up yet. You can type the units instead.');
      if (error.context.status >= 400 && error.context.status < 500 && typeof body?.message === 'string') throw new Error(`Could not read the plan: ${body.message.slice(0, 200)}`);
    }
    throw new Error('Could not read the plan. Please try again, or type the units instead.');
  }
  const parsed = ReadingSchema.safeParse(data);
  if (!parsed.success) throw new Error('The reading came back incomplete. Please try again.');
  return parsed.data;
}

export const termPlanReadingService = {
  /** AI reads the photos and proposes units. Nothing is saved. */
  async read(schoolId: string, schemeId: string, files: TermPlanFile[]): Promise<PlanReading> {
    const pages = files.filter(isReadablePlanPage);
    if (!pages.length) throw new Error('Add a photo of the plan first. PDFs cannot be read yet; type the units instead.');
    if (pages.length > TERM_PLAN_READ_MAX_PAGES) throw new Error(`Read my plan works with up to ${TERM_PLAN_READ_MAX_PAGES} photos. Remove extra pages or type the rest.`);
    const units: UnitRow[] = [];
    const notes: string[] = [];
    const questions: string[] = [];
    for (let first = 0; first < pages.length; first += PAGES_PER_REQUEST) {
      const part = pages.slice(first, first + PAGES_PER_REQUEST);
      const dataUrls = [];
      for (const page of part) dataUrls.push(await pageDataUrl(page));
      const reading = await readPart(schoolId, schemeId, dataUrls, first + 1);
      units.push(...reading.units.map((u) => ({
        title: u.title, weekStart: u.weekStart ? String(u.weekStart) : '', weekEnd: u.weekEnd ? String(u.weekEnd) : '', learningFocus: u.learningFocus ?? '',
      })));
      const label = pages.length > PAGES_PER_REQUEST ? `Pages ${first + 1}–${first + part.length}: ` : '';
      if (reading.couldNotRead?.trim()) notes.push(label + reading.couldNotRead.trim());
      questions.push(...(reading.questions ?? []).map((q) => label + q));
    }
    if (units.length > MAX_UNITS) notes.push(`Only the first ${MAX_UNITS} units are shown. Save them, then type the rest.`);
    return { units: units.slice(0, MAX_UNITS), couldNotRead: notes.length ? notes.join(' ') : null, questions };
  },

  /** Adds the checked units after the plan's existing units. The server checks who may do this. */
  async saveUnits(schemeId: string, rows: UnitRow[]): Promise<number> {
    const checked = checkUnitRows(rows);
    if ('problem' in checked) throw new Error(checked.problem);
    const { data, error } = await supabase.rpc('add_term_plan_units', { p_scheme_id: schemeId, p_units: checked.units });
    if (error) throw new Error(`The units could not be saved: ${error.message}`);
    return Number(data);
  },
};
