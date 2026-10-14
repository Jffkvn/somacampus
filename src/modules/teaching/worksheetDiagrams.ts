import { z } from 'zod';

/**
 * Maths diagrams the system draws itself from a few numbers, so they are always
 * exact and cost nothing to produce. No markup is ever taken from AI or teacher text.
 */
export const DIAGRAM_SHAPES = ['triangle', 'square', 'rectangle', 'circle', 'pentagon', 'hexagon'] as const;
export const DIAGRAM_TYPES = ['numberLine', 'clock', 'shape', 'fraction', 'barChart', 'tenFrame', 'ruler'] as const;
export const RULER_OBJECTS = ['pencil', 'crayon', 'ribbon'] as const;
export type DiagramType = typeof DIAGRAM_TYPES[number];

const shortLabel = z.string().trim().min(1).max(12);
export const WorksheetDiagramSchema = z.union([
  z.object({ type: z.literal('numberLine'), from: z.number().int().min(-100).max(1000), to: z.number().int().min(-100).max(1000),
    step: z.number().int().min(1).max(100), hidden: z.array(z.number().int()).max(10).optional() }).strict()
    .refine((d) => d.to > d.from && (d.to - d.from) / d.step >= 2 && (d.to - d.from) / d.step <= 20 && (d.to - d.from) % d.step === 0,
      { message: 'A number line needs 2–20 equal steps.' }),
  z.object({ type: z.literal('clock'), hour: z.number().int().min(1).max(12), minute: z.number().int().min(0).max(55).multipleOf(5),
    showHands: z.boolean() }).strict(),
  z.object({ type: z.literal('shape'), shape: z.enum(DIAGRAM_SHAPES), count: z.number().int().min(1).max(10) }).strict(),
  z.object({ type: z.literal('fraction'), parts: z.number().int().min(2).max(12), shaded: z.number().int().min(0).max(12) }).strict()
    .refine((d) => d.shaded <= d.parts, { message: 'Shaded parts cannot exceed the parts.' }),
  z.object({ type: z.literal('barChart'), labels: z.array(shortLabel).min(2).max(6), values: z.array(z.number().int().min(0).max(20)).min(2).max(6) }).strict()
    .refine((d) => d.labels.length === d.values.length, { message: 'Each bar needs a label and a value.' }),
  z.object({ type: z.literal('tenFrame'), filled: z.number().int().min(0).max(10) }).strict(),
  // A centimetre ruler, optionally with an object lying on it from 0 to objectLength cm.
  z.object({ type: z.literal('ruler'), length: z.number().int().min(5).max(15), objectLength: z.number().int().min(1).max(15).optional(),
    object: z.enum(RULER_OBJECTS).optional() }).strict()
    .refine((d) => d.objectLength === undefined || d.objectLength <= d.length, { message: 'The object must fit on the ruler.' }),
]);
export type WorksheetDiagram = z.infer<typeof WorksheetDiagramSchema>;

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const svg = (w: number, h: number, body: string, label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" style="max-width:100%;height:auto">${body}</svg>`;
const S = 'stroke="#111" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const TEXT = 'font-family="Arial,sans-serif" fill="#111" text-anchor="middle"';

function polygon(sides: number, cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: sides }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  });
  return `<polygon ${S} points="${pts.join(' ')}"/>`;
}

/** The diagram as inline SVG, sized for an A4 worksheet. */
export function worksheetDiagramSvg(input: WorksheetDiagram): string {
  const d = WorksheetDiagramSchema.parse(input);
  switch (d.type) {
    case 'numberLine': {
      const steps = (d.to - d.from) / d.step; const w = 560; const pad = 28; const gap = (w - pad * 2) / steps;
      const hidden = new Set(d.hidden ?? []);
      const ticks = Array.from({ length: steps + 1 }, (_, i) => {
        const x = pad + i * gap; const value = d.from + i * d.step;
        const label = hidden.has(value) ? `<rect x="${x - 15}" y="44" width="30" height="26" rx="4" ${S}/>` : `<text x="${x}" y="64" font-size="18" ${TEXT}>${value}</text>`;
        return `<line x1="${x}" y1="18" x2="${x}" y2="38" ${S}/>${label}`;
      }).join('');
      return svg(w, 78, `<line x1="${pad - 14}" y1="28" x2="${w - pad + 14}" y2="28" ${S}/><path d="M${pad - 14} 28l8-6M${pad - 14} 28l8 6M${w - pad + 14} 28l-8-6M${w - pad + 14} 28l-8 6" ${S}/>${ticks}`, `Number line from ${d.from} to ${d.to}`);
    }
    case 'clock': {
      const c = 90; const r = 78;
      const numbers = Array.from({ length: 12 }, (_, i) => {
        const n = i + 1; const a = (n * Math.PI) / 6 - Math.PI / 2;
        return `<text x="${(c + 62 * Math.cos(a)).toFixed(1)}" y="${(c + 62 * Math.sin(a) + 6).toFixed(1)}" font-size="17" ${TEXT}>${n}</text>`;
      }).join('');
      let hands = '';
      if (d.showHands) {
        const minuteA = (d.minute * Math.PI) / 30 - Math.PI / 2;
        const hourA = (((d.hour % 12) + d.minute / 60) * Math.PI) / 6 - Math.PI / 2;
        hands = `<line x1="${c}" y1="${c}" x2="${(c + 46 * Math.cos(minuteA)).toFixed(1)}" y2="${(c + 46 * Math.sin(minuteA)).toFixed(1)}" stroke="#111" stroke-width="3" stroke-linecap="round"/><line x1="${c}" y1="${c}" x2="${(c + 32 * Math.cos(hourA)).toFixed(1)}" y2="${(c + 32 * Math.sin(hourA)).toFixed(1)}" stroke="#111" stroke-width="5" stroke-linecap="round"/>`;
      }
      return svg(180, 180, `<circle cx="${c}" cy="${c}" r="${r}" ${S}/>${numbers}${hands}<circle cx="${c}" cy="${c}" r="4" fill="#111"/>`, d.showHands ? 'Clock face' : 'Clock face without hands');
    }
    case 'shape': {
      const one = (x: number) => {
        if (d.shape === 'circle') return `<circle cx="${x}" cy="50" r="38" ${S}/>`;
        if (d.shape === 'square') return `<rect x="${x - 36}" y="14" width="72" height="72" ${S}/>`;
        if (d.shape === 'rectangle') return `<rect x="${x - 44}" y="26" width="88" height="50" ${S}/>`;
        return polygon(d.shape === 'triangle' ? 3 : d.shape === 'pentagon' ? 5 : 6, x, 52, 40);
      };
      const w = 104 * d.count;
      return svg(w, 100, Array.from({ length: d.count }, (_, i) => one(52 + i * 104)).join(''), `${d.count} ${d.shape}`);
    }
    case 'fraction': {
      const w = 420; const cell = w / d.parts;
      const cells = Array.from({ length: d.parts }, (_, i) => `<rect x="${(i * cell + 2).toFixed(1)}" y="2" width="${(cell - 0).toFixed(1)}" height="56" ${i < d.shaded ? 'fill="#bbb"' : 'fill="none"'} stroke="#111" stroke-width="2.5"/>`).join('');
      return svg(w + 4, 60, cells, `Bar in ${d.parts} equal parts`);
    }
    case 'barChart': {
      const max = Math.max(1, ...d.values); const bars = d.labels.length; const left = 36; const top = 12; const h = 180; const slot = 90;
      const w = left + bars * slot + 10;
      const grid = Array.from({ length: max + 1 }, (_, v) => { const y = top + h - (v * h) / max; return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${w - 6}" y2="${y.toFixed(1)}" stroke="#ccc" stroke-width="1"/><text x="${left - 10}" y="${(y + 5).toFixed(1)}" font-size="13" ${TEXT}>${v}</text>`; }).join('');
      const cols = d.labels.map((label, i) => { const bh = (d.values[i] * h) / max; const x = left + i * slot + 18;
        return `<rect x="${x}" y="${(top + h - bh).toFixed(1)}" width="54" height="${bh.toFixed(1)}" fill="#ddd" stroke="#111" stroke-width="2"/><text x="${x + 27}" y="${top + h + 22}" font-size="14" ${TEXT}>${esc(label)}</text>`; }).join('');
      return svg(w, top + h + 32, `${grid}<line x1="${left}" y1="${top}" x2="${left}" y2="${top + h}" ${S}/><line x1="${left}" y1="${top + h}" x2="${w - 6}" y2="${top + h}" ${S}/>${cols}`, 'Bar chart');
    }
    case 'ruler': {
      const cm = 36; const left = 16; const w = left * 2 + d.length * cm + 28; const top = d.objectLength ? 64 : 10;
      let object = '';
      if (d.objectLength) {
        const len = d.objectLength * cm; const y = 18;
        if ((d.object ?? 'pencil') === 'ribbon') object = `<path d="M${left} ${y + 12}q${len / 4} -14 ${len / 2} 0t${len / 2} 0" ${S} stroke-width="6"/>`;
        else {
          const tip = Math.min(26, len / 3);
          object = `<rect x="${left}" y="${y}" width="${(len - tip).toFixed(1)}" height="24" rx="3" ${S}/><path d="M${(left + len - tip).toFixed(1)} ${y}L${left + len} ${y + 12}L${(left + len - tip).toFixed(1)} ${y + 24}" ${S}/>`
            + ((d.object ?? 'pencil') === 'pencil' ? `<line x1="${left + 12}" y1="${y}" x2="${left + 12}" y2="${y + 24}" ${S}/>` : '');
        }
        object += `<line x1="${left}" y1="${y - 6}" x2="${left}" y2="${top}" stroke="#999" stroke-width="1.5" stroke-dasharray="3 3"/><line x1="${left + len}" y1="${y - 6}" x2="${left + len}" y2="${top}" stroke="#999" stroke-width="1.5" stroke-dasharray="3 3"/>`;
      }
      const ticks = Array.from({ length: d.length * 2 + 1 }, (_, i) => {
        const x = left + (i * cm) / 2; const whole = i % 2 === 0;
        return `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + (whole ? 18 : 10)}" stroke="#111" stroke-width="${whole ? 2 : 1.5}"/>${whole ? `<text x="${x}" y="${top + 36}" font-size="15" ${TEXT}>${i / 2}</text>` : ''}`;
      }).join('');
      return svg(w, top + 52, `${object}<rect x="2" y="${top}" width="${w - 4}" height="48" rx="4" ${S}/>${ticks}<text x="${w - 16}" y="${top + 36}" font-size="13" ${TEXT}>cm</text>`,
        d.objectLength ? `A ${d.object ?? 'pencil'} on a centimetre ruler` : `Centimetre ruler from 0 to ${d.length}`);
    }
    case 'tenFrame': {
      const cells = Array.from({ length: 10 }, (_, i) => { const x = 4 + (i % 5) * 56; const y = 4 + Math.floor(i / 5) * 56;
        return `<rect x="${x}" y="${y}" width="56" height="56" ${S}/>${i < d.filled ? `<circle cx="${x + 28}" cy="${y + 28}" r="18" fill="#111"/>` : ''}`; }).join('');
      return svg(288, 120, cells, `Ten frame with ${d.filled} counters`);
    }
  }
}
