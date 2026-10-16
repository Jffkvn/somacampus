import { z } from 'zod';
import { WORKSHEET_PICTURES, worksheetPictureSvg } from './worksheetPictures';
import { WorksheetDiagramSchema, worksheetDiagramSvg } from './worksheetDiagrams';

/**
 * How a pupil answers: write on lines, a number in a box, circle a choice,
 * true or false, match pairs, label a picture, draw, or trace.
 */
export const WORKSHEET_ANSWER_KINDS = ['lines', 'box', 'choices', 'truefalse', 'match', 'label', 'draw', 'trace'] as const;
export type WorksheetAnswerKind = typeof WORKSHEET_ANSWER_KINDS[number];
export const WorksheetQuestionSchema = z.object({
  prompt: z.string().trim().min(1).max(800),
  answerLines: z.number().int().min(1).max(6),
  answer: z.enum(WORKSHEET_ANSWER_KINDS).optional(),
  choices: z.array(z.string().trim().min(1).max(24)).min(2).max(4).optional(),
  traceText: z.string().trim().min(1).max(20).optional(),
  pairs: z.array(z.object({ left: z.string().trim().min(1).max(40), right: z.string().trim().min(1).max(40) }).strict()).min(2).max(6).optional(),
  labelCount: z.number().int().min(1).max(8).optional(),
  // One figure at most: a built-in picture, a system-drawn diagram, or the teacher's own picture.
  picture: z.enum(WORKSHEET_PICTURES).optional(),
  pictureCount: z.number().int().min(1).max(20).optional(),
  diagram: WorksheetDiagramSchema.optional(),
  image: z.object({ path: z.string().trim().min(1).max(300), caption: z.string().trim().max(80).optional() }).strict().optional(),
  // A picture the teacher still has to add, described in words (for example by the AI).
  imageNeeded: z.string().trim().min(1).max(160).optional(),
}).strict().superRefine((q, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (q.pictureCount !== undefined && !q.picture) issue('Choose a picture for the number of pictures.');
  if ([q.picture, q.diagram, q.image].filter(Boolean).length > 1) issue('Use one picture or diagram per question.');
  if (q.imageNeeded && (q.picture || q.diagram)) issue('This question already has a picture.');
  if (q.answer === 'choices' && !q.choices) issue('Add the choices pupils can circle.');
  if (q.answer === 'trace' && !q.traceText) issue('Add what pupils should trace.');
  if (q.answer === 'match' && !q.pairs) issue('Add the pairs pupils should match.');
  if (q.answer === 'label' && !(q.picture || q.diagram || q.image || q.imageNeeded)) issue('A labelling question needs a picture.');
});
export type WorksheetQuestion = z.infer<typeof WorksheetQuestionSchema>;

/** Questions (1-based) still waiting for the teacher's own picture. */
export function questionsMissingPictures(draft: WorksheetDraft): number[] {
  return draft.questions.flatMap((q, i) => (q.imageNeeded && !q.image ? [i + 1] : []));
}
/** Whole-sheet look, chosen by the teacher and saved with the worksheet. */
export const WorksheetLayoutSchema = z.object({
  spacing: z.enum(['compact', 'normal', 'roomy']).optional(),
  textSize: z.enum(['normal', 'large']).optional(),
}).strict();
export type WorksheetLayout = z.infer<typeof WorksheetLayoutSchema>;
export const WorksheetDraftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  instructions: z.string().trim().min(1).max(1200),
  questions: z.array(WorksheetQuestionSchema).min(1).max(20),
  teacherNotes: z.string().max(1600).optional(),
  layout: WorksheetLayoutSchema.optional(),
  provider: z.string().optional(),
  isAiDrafted: z.literal(true).optional(), requiresHumanApproval: z.literal(true).optional(), status: z.literal('draft').optional(), approvalState: z.literal('unreviewed').optional(),
}).strict();
export type WorksheetDraft = z.infer<typeof WorksheetDraftSchema>;
export interface WorksheetContext { level: string; subject: string; topic: string; }
export const WorksheetContextSchema = z.object({
  level: z.enum(['Kindergarten', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6']),
  subject: z.string().trim().min(1).max(80), topic: z.string().trim().min(1).max(200),
});
const SavedWorksheetSchema = z.object({ kind: z.literal('somacampus-topic-worksheet'), version: z.literal(1), provenance: z.literal('teacher-entered-topic'), context: WorksheetContextSchema, draft: WorksheetDraftSchema });
export function serializeWorksheet(draft: WorksheetDraft, context: WorksheetContext): string {
  return JSON.stringify(SavedWorksheetSchema.parse({ kind: 'somacampus-topic-worksheet', version: 1, provenance: 'teacher-entered-topic', context, draft }));
}
export function restoreWorksheet(content: string): { context: WorksheetContext; draft: WorksheetDraft } {
  try { const result = SavedWorksheetSchema.parse(JSON.parse(content)); return { context: result.context, draft: result.draft }; }
  catch { throw new Error('This resource is not a saved editable worksheet. Open it from the resource library instead.'); }
}
const escapeText = (text: string): string => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Every printed worksheet carries the school's name and the class it is for. */
export interface WorksheetPrintHeader { schoolName: string; className: string; }
const isYoungLevel = (level: string): boolean => /^(kindergarten|year [12])$/i.test(level.trim());
export interface WorksheetRenderOptions {
  /** Short-lived links for the teacher's own pictures, keyed by stored path. */
  images?: Record<string, string>;
  /** On-screen preview: show a placeholder where a picture is still to be added. */
  preview?: boolean;
}
function figureHtml(q: WorksheetQuestion, n: number, pictureSize: number, options: WorksheetRenderOptions): string {
  if (q.picture) return `<div class="pics">${Array.from({ length: q.pictureCount ?? 1 }, () => worksheetPictureSvg(q.picture!, pictureSize)).join('')}</div>`;
  if (q.diagram) return `<div class="figure">${worksheetDiagramSvg(q.diagram)}</div>`;
  if (q.image) {
    const url = options.images?.[q.image.path];
    if (!url) {
      if (options.preview) return '<div class="figure missing">Loading picture…</div>';
      throw new Error(`The picture for question ${n} has not loaded yet. Wait a moment and try again.`);
    }
    if (!/^(https:|blob:|data:image\/)/.test(url)) throw new Error(`The picture for question ${n} has an unsafe address.`);
    return `<figure class="figure"><img src="${escapeText(url)}" alt="${escapeText(q.image.caption ?? `Picture for question ${n}`)}">${q.image.caption ? `<figcaption>${escapeText(q.image.caption)}</figcaption>` : ''}</figure>`;
  }
  if (q.imageNeeded) {
    if (options.preview) return `<div class="figure missing">Picture to add: ${escapeText(q.imageNeeded)}</div>`;
    throw new Error(`Add the picture for question ${n}, or remove it, before printing.`);
  }
  return '';
}
/** Answer ovals and question numbers are drawn as SVG so text stays centred on screen, on paper and in PDFs. */
function pillSvg(text: string, young: boolean): string {
  const size = young ? 24 : 18; const h = young ? 54 : 46;
  const w = Math.max(h, Math.round(Array.from(text).length * size * 0.62 + 30));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeText(text)}"><rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="${(h - 3) / 2}" fill="none" stroke="#111" stroke-width="2"/><text x="${w / 2}" y="${h / 2}" dy="0.35em" text-anchor="middle" font-size="${size}" font-family="${young ? 'Comic Sans MS, Chalkboard SE, ' : ''}Arial, sans-serif" fill="#111">${escapeText(text)}</text></svg>`;
}
function numberSvg(n: number, young: boolean): string {
  const d = young ? 34 : 28;
  return `<svg class="num" xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}" viewBox="0 0 ${d} ${d}" aria-hidden="true"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}" fill="#111"/><text x="${d / 2}" y="${d / 2}" dy="0.35em" text-anchor="middle" font-size="${young ? 18 : 15}" font-weight="bold" font-family="Arial, sans-serif" fill="#fff">${n}</text></svg>`;
}
function answerHtml(q: WorksheetQuestion, young: boolean): string {
  const kind = q.answer ?? 'lines';
  if (kind === 'box') return '<div class="box"></div>';
  if (kind === 'draw') return '<div class="draw"></div>';
  if (kind === 'choices') return `<div class="choices">${(q.choices ?? []).map((c) => pillSvg(c, young)).join('')}</div>`;
  if (kind === 'truefalse') return `<div class="choices">${pillSvg('True', young)}${pillSvg('False', young)}</div>`;
  if (kind === 'trace') return `<div class="trace">${escapeText(q.traceText ?? '')}</div>`;
  if (kind === 'label') return `<ol class="labels">${Array.from({ length: q.labelCount ?? 4 }, () => '<li><span></span></li>').join('')}</ol>`;
  if (kind === 'match') {
    const pairs = q.pairs ?? [];
    // Right-hand items are shown in a shifted order so the answers are not side by side.
    const right = pairs.map((_, i) => pairs[(i + 1) % pairs.length].right);
    return `<div class="match">${pairs.map((p, i) => `<div class="m-left">${escapeText(p.left)} <i></i></div><div class="m-gap"></div><div class="m-right"><i></i> ${escapeText(right[i])}</div>`).join('')}</div>`;
  }
  return `<div class="lines">${Array.from({ length: q.answerLines }, () => `<div class="line${young ? ' wide' : ''}"></div>`).join('')}</div>`;
}
/**
 * The worksheet's styles. With `scope` (for example '.ws') every rule is limited
 * to that container, so the same look can be shown inside the app.
 */
export function worksheetCss(level: string, scope = '', layout: WorksheetLayout = {}): string {
  const young = isYoungLevel(level);
  const root = scope || 'body';
  const p = scope ? `${scope} ` : '';
  return worksheetBaseCss(young, root, p, scope) + worksheetLayoutCss(young, root, p, layout);
}

/** Whole-sheet adjustments layered over the standard look. */
function worksheetLayoutCss(young: boolean, root: string, p: string, layout: WorksheetLayout): string {
  let css = '';
  if (layout.spacing === 'compact') css += `${p}.question{margin-top:10px;padding:10px}${p}.work{margin-top:8px}${p}.line{height:24px}${p}.line.wide{height:32px}${p}.draw{height:${young ? 120 : 100}px}`;
  if (layout.spacing === 'roomy') css += `${p}.question{margin-top:32px;padding:22px}${p}.work{margin-top:18px}${p}.line{height:38px}${p}.line.wide{height:52px}${p}.draw{height:${young ? 230 : 190}px}`;
  if (layout.textSize === 'large') css += `${root}{font-size:${young ? 24 : 19}px}${p}h1{font-size:${young ? 34 : 28}px}`;
  return css;
}

function worksheetBaseCss(young: boolean, root: string, p: string, scope: string): string {
  return `${scope ? '' : '@page{size:A4;margin:14mm}*{box-sizing:border-box}'}${root}{margin:0;font:${young ? 20 : 16}px/1.5 ${young ? '"Comic Sans MS","Chalkboard SE","Comic Neue",' : ''}Arial,sans-serif;color:#111}
${p}.school{display:flex;justify-content:space-between;gap:16px;font-size:16px;font-weight:bold;border-bottom:3px solid #111;padding-bottom:8px}
${p}.who{display:flex;gap:24px;margin:16px 0 4px}${p}.who span{flex:1;border-bottom:2px dotted #555;padding-bottom:2px}
${p}h1{font-size:${young ? 30 : 24}px;margin:16px 0 4px;font-weight:bold}${p}.meta{font-size:13px;color:#555}${p}.intro{margin:10px 0 0;white-space:pre-wrap}
${p}.question{break-inside:avoid;margin-top:${young ? 22 : 18}px;border:2px solid #111;border-radius:14px;padding:${young ? 16 : 12}px;background:#fff}
${p}.prompt{display:flex;gap:12px;align-items:flex-start;margin:0;white-space:pre-wrap;font-weight:${young ? 'bold' : 'normal'}}
${p}.num{flex:none;display:block}
${p}.work{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:12px;flex-wrap:wrap}
${p}.pics{display:flex;flex-wrap:wrap;gap:8px;flex:1 1 60%}${p}.figure{margin:0;flex:0 1 auto;max-width:100%}${p}.figure img{display:block;max-width:100%;max-height:260px;object-fit:contain}
${p}.figure figcaption{font-size:13px;color:#444;margin-top:4px}${p}.figure.missing{border:2px dashed #b45309;color:#b45309;border-radius:10px;padding:24px 16px;font-size:15px;min-width:240px;text-align:center}
${p}.lines{flex:1 1 100%}${p}.line{height:28px;border-bottom:1px solid #999}${p}.line.wide{height:40px;border-bottom:2px solid #999}
${p}.box{flex:none;width:68px;height:68px;border:3px solid #111;border-radius:12px}${p}.draw{flex:1 1 100%;height:${young ? 170 : 130}px;border:3px dashed #111;border-radius:14px}
${p}.choices{display:flex;gap:14px;flex-wrap:wrap}${p}.choices svg{display:block;flex:none}
${p}.trace{flex:1 1 100%;font:bold ${young ? 68 : 48}px/1.1 Arial,sans-serif;letter-spacing:14px;color:transparent;-webkit-text-stroke:2px #999;border-bottom:2px solid #bbb;padding:0 4px}
${p}.labels{flex:1 1 200px;margin:0;padding-left:28px}${p}.labels li{margin:10px 0}${p}.labels span{display:block;border-bottom:1px solid #999;height:26px}
${p}.match{flex:1 1 100%;display:grid;grid-template-columns:1fr 80px 1fr;row-gap:16px;align-items:center}${p}.m-left{text-align:right}${p}.match i{display:inline-block;width:12px;height:12px;border-radius:50%;background:#111;vertical-align:middle}`;
}

function checkHeader(header: WorksheetPrintHeader): { schoolName: string; className: string } {
  const schoolName = header.schoolName.trim(); const className = header.className.trim();
  if (!schoolName) throw new Error('The school name could not be loaded, so the worksheet cannot be printed yet. Reload the page and try again.');
  if (!className) throw new Error('Choose the class this worksheet is for before printing.');
  return { schoolName, className };
}

/** The top of the sheet: school, class, name and date lines, title and instructions. Text is escaped. */
export function worksheetHeaderHtml(draft: Pick<WorksheetDraft, 'title' | 'instructions'>, level: string, header: WorksheetPrintHeader): string {
  const { schoolName, className } = checkHeader(header);
  return `<div class="school"><span>${escapeText(schoolName)}</span><span>Class: ${escapeText(className)}</span></div><div class="who"><span>Name:</span><span>Date:</span></div><h1>${escapeText(draft.title)}</h1><div class="meta">${escapeText(level)}</div><p class="intro">${escapeText(draft.instructions)}</p>`;
}

/** One question exactly as it prints. All text is escaped; pictures and diagrams come from this application. */
export function worksheetQuestionHtml(question: WorksheetQuestion, number: number, level: string, options: WorksheetRenderOptions = {}): string {
  const q = WorksheetQuestionSchema.parse(question);
  const young = isYoungLevel(level);
  return `<section class="question"><p class="prompt">${numberSvg(number, young)}<span>${escapeText(q.prompt)}</span></p><div class="work">${figureHtml(q, number, young ? 54 : 40, options)}${answerHtml(q, young)}</div></section>`;
}

export function worksheetPrintHtml(draft: WorksheetDraft, level: string, header: WorksheetPrintHeader, options: WorksheetRenderOptions = {}): string {
  const checked = WorksheetDraftSchema.parse(draft);
  checkHeader(header);
  const questions = checked.questions.map((q, i) => worksheetQuestionHtml(q, i + 1, level, options)).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeText(checked.title)}</title><style>${worksheetCss(level, '', checked.layout)}</style></head><body>${worksheetHeaderHtml(checked, level, header)}${questions}</body></html>`;
}
/**
 * Opens the system print window for the worksheet alone. The same window saves a
 * PDF (choose "Save as PDF"); while it is open the page title is the worksheet's
 * name, so a saved PDF gets a sensible file name.
 */
export function printWorksheet(draft: WorksheetDraft, level: string, header: WorksheetPrintHeader, images: Record<string, string> = {}): void {
  const html = worksheetPrintHtml(draft, level, header, { images });
  const frame = document.createElement('iframe');
  frame.title = 'Worksheet print preview';
  Object.assign(frame.style, { position: 'fixed', left: '-10000px', width: '794px', height: '1123px', border: '0' });
  const pageTitle = document.title;
  const fileName = `${draft.title} - ${header.className}`.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100);
  frame.onload = () => {
    if (!frame.contentWindow) { frame.remove(); return; }
    frame.contentWindow.addEventListener('afterprint', () => { document.title = pageTitle; frame.remove(); }, { once: true });
    document.title = fileName;
    frame.contentWindow.focus(); frame.contentWindow.print();
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}
