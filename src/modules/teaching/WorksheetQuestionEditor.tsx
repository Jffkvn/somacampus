import React, { useRef, useState } from 'react';
import { WORKSHEET_PICTURES, type WorksheetPicture } from './worksheetPictures';
import { DIAGRAM_SHAPES, RULER_OBJECTS, type DiagramType, type WorksheetDiagram } from './worksheetDiagrams';
import type { WorksheetAnswerKind, WorksheetQuestion } from './worksheetDomain';
import { PICTURE_ACCEPT } from './teachingFileService';

const ANSWER_LABELS: Record<WorksheetAnswerKind, string> = {
  lines: 'Writes on lines', box: 'Writes a number in a box', choices: 'Circles an answer', truefalse: 'Circles true or false',
  match: 'Matches pairs', label: 'Labels the picture', draw: 'Draws', trace: 'Traces',
};
const DIAGRAM_LABELS: Record<DiagramType, string> = {
  numberLine: 'Number line', clock: 'Clock face', shape: 'Shapes', fraction: 'Fraction bar', barChart: 'Bar chart', tenFrame: 'Ten frame', ruler: 'Ruler',
};
const DIAGRAM_DEFAULTS: Record<DiagramType, WorksheetDiagram> = {
  numberLine: { type: 'numberLine', from: 0, to: 10, step: 1 }, clock: { type: 'clock', hour: 3, minute: 0, showHands: true },
  shape: { type: 'shape', shape: 'triangle', count: 1 }, fraction: { type: 'fraction', parts: 4, shaded: 1 },
  barChart: { type: 'barChart', labels: ['A', 'B', 'C'], values: [3, 5, 2] }, tenFrame: { type: 'tenFrame', filled: 6 },
  ruler: { type: 'ruler', length: 10, objectLength: 7, object: 'pencil' },
};
type FigureKind = 'none' | 'picture' | 'diagram' | 'image';
const field = 'w-full mt-1 p-2 border border-line rounded-lg bg-surface';
const title = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const num = (value: string) => Number(value);

/** One worksheet question: what it asks, its picture or diagram, and how the pupil answers. */
export const WorksheetQuestionEditor: React.FC<{
  index: number; question: WorksheetQuestion; disabled?: boolean; pictureUrl?: string;
  onChange: (next: WorksheetQuestion) => void;
  onUploadPicture: (file: File) => Promise<string>;
}> = ({ index, question: q, disabled, pictureUrl, onChange, onUploadPicture }) => {
  const n = index + 1;
  const kind = q.answer ?? 'lines';
  const figure: FigureKind = q.picture ? 'picture' : q.diagram ? 'diagram' : q.image || q.imageNeeded ? 'image' : 'none';
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const withoutFigure = () => { const { picture: _a, pictureCount: _b, diagram: _c, image: _d, imageNeeded: _e, ...rest } = q; return rest; };
  const setFigure = (next: FigureKind) => {
    const rest = withoutFigure();
    if (next === 'picture') onChange({ ...rest, picture: 'apple', pictureCount: 3 });
    else if (next === 'diagram') onChange({ ...rest, diagram: DIAGRAM_DEFAULTS.numberLine });
    else if (next === 'image') onChange({ ...rest, imageNeeded: q.imageNeeded ?? 'Your own picture' });
    else onChange({ ...rest, ...(kind === 'label' ? { answer: 'lines' as const } : {}) });
  };
  const setKind = (next: WorksheetAnswerKind) => {
    const { choices: _a, traceText: _b, pairs: _c, labelCount: _d, ...rest } = q;
    onChange({ ...rest, answer: next,
      ...(next === 'choices' ? { choices: q.choices ?? ['A', 'B', 'C'] } : {}),
      ...(next === 'trace' ? { traceText: q.traceText ?? '1 2 3' } : {}),
      ...(next === 'match' ? { pairs: q.pairs ?? [{ left: 'cat', right: 'kitten' }, { left: 'dog', right: 'puppy' }] } : {}),
      ...(next === 'label' ? { labelCount: q.labelCount ?? 4, ...(figure === 'none' ? { imageNeeded: 'A picture to label' } : {}) } : {}) });
  };
  const setDiagram = (patch: Partial<WorksheetDiagram>) => q.diagram && onChange({ ...q, diagram: { ...q.diagram, ...patch } as WorksheetDiagram });
  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    setUploading(true); setUploadError(null);
    try { const path = await onUploadPicture(file); onChange({ ...withoutFigure(), image: { path, ...(q.image?.caption ? { caption: q.image.caption } : {}) } }); }
    catch (err) { setUploadError(err instanceof Error ? err.message : 'The picture could not be added.'); }
    finally { setUploading(false); }
  };

  return (
    <div className="rounded-lg border border-line p-3 space-y-3">
      <label className="block text-sm font-medium">Question {n}
        <textarea aria-label={`Question ${n}`} rows={2} maxLength={800} className={field} value={q.prompt} disabled={disabled} onChange={(e) => onChange({ ...q, prompt: e.target.value })} />
      </label>

      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm font-medium">Picture or diagram
          <select aria-label={`Figure ${n}`} className={field} value={figure} disabled={disabled} onChange={(e) => setFigure(e.target.value as FigureKind)}>
            <option value="none">None</option><option value="picture">Simple pictures to count</option>
            <option value="diagram">Maths diagram (drawn for you)</option><option value="image">My own picture</option>
          </select>
        </label>
        {figure === 'picture' && <>
          <label className="text-sm font-medium">Picture
            <select aria-label={`Picture ${n}`} className={field} value={q.picture} disabled={disabled} onChange={(e) => onChange({ ...q, picture: e.target.value as WorksheetPicture })}>
              {WORKSHEET_PICTURES.map((name) => <option key={name} value={name}>{title(name)}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">How many
            <input type="number" min={1} max={20} aria-label={`Number of pictures ${n}`} className={field} value={q.pictureCount ?? 1} disabled={disabled} onChange={(e) => onChange({ ...q, pictureCount: num(e.target.value) })} />
          </label>
        </>}
        {figure === 'diagram' && q.diagram && <>
          <label className="text-sm font-medium">Diagram
            <select aria-label={`Diagram type ${n}`} className={field} value={q.diagram.type} disabled={disabled} onChange={(e) => onChange({ ...q, diagram: DIAGRAM_DEFAULTS[e.target.value as DiagramType] })}>
              {(Object.keys(DIAGRAM_LABELS) as DiagramType[]).map((t) => <option key={t} value={t}>{DIAGRAM_LABELS[t]}</option>)}
            </select>
          </label>
          <DiagramFields n={n} diagram={q.diagram} disabled={disabled} onPatch={setDiagram} />
        </>}
        {figure === 'image' && <div className="sm:col-span-2 text-sm space-y-2">
          {q.imageNeeded && !q.image && <p className="text-warning-text">Picture to add: {q.imageNeeded}</p>}
          {pictureUrl && <img src={pictureUrl} alt={`Picture for question ${n}`} className="max-h-32 rounded border border-line" />}
          <input ref={picker} type="file" accept={PICTURE_ACCEPT} className="hidden" aria-label={`Upload picture ${n}`} onChange={upload} />
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className="px-3 py-2 rounded-lg border border-line font-semibold text-primary min-h-11" disabled={disabled || uploading} onClick={() => picker.current?.click()}>{uploading ? 'Uploading…' : q.image ? 'Replace picture' : 'Upload picture'}</button>
            <span className="text-text-muted">Your own photo or drawing, or a picture you are allowed to use. Not pictures from Twinkl or other paid websites.</span>
          </div>
          {q.image && <label className="block font-medium">Caption (optional)
            <input aria-label={`Picture caption ${n}`} maxLength={80} className={field} value={q.image.caption ?? ''} disabled={disabled} onChange={(e) => onChange({ ...q, image: { path: q.image!.path, ...(e.target.value ? { caption: e.target.value } : {}) } })} />
          </label>}
          {uploadError && <p role="alert" className="text-critical-text">{uploadError}</p>}
        </div>}
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm font-medium">The pupil
          <select aria-label={`Answer type ${n}`} className={field} value={kind} disabled={disabled} onChange={(e) => setKind(e.target.value as WorksheetAnswerKind)}>
            {(Object.keys(ANSWER_LABELS) as WorksheetAnswerKind[]).map((k) => <option key={k} value={k}>{ANSWER_LABELS[k]}</option>)}
          </select>
        </label>
        {kind === 'lines' && <label className="text-sm font-medium">Answer lines
          <input type="number" min={1} max={6} aria-label={`Answer lines ${n}`} className={field} value={q.answerLines} disabled={disabled} onChange={(e) => onChange({ ...q, answerLines: num(e.target.value) })} />
        </label>}
        {kind === 'label' && <label className="text-sm font-medium">Labels to write
          <input type="number" min={1} max={8} aria-label={`Label count ${n}`} className={field} value={q.labelCount ?? 4} disabled={disabled} onChange={(e) => onChange({ ...q, labelCount: num(e.target.value) })} />
        </label>}
        {kind === 'choices' && <div className="sm:col-span-2 text-sm">
          <p className="font-medium">Answers to circle (include the right one)</p>
          <div className="flex flex-wrap gap-2 mt-1">
            {(q.choices ?? []).map((c, k) => <input key={k} aria-label={`Answer option ${k + 1} for question ${n}`} maxLength={24} className="w-24 p-2 border border-line rounded-lg" value={c} disabled={disabled}
              onChange={(e) => onChange({ ...q, choices: (q.choices ?? []).map((x, at) => at === k ? e.target.value : x) })} />)}
            {(q.choices?.length ?? 0) < 4 && <button type="button" className="px-3 rounded-lg border border-line text-primary min-h-11" disabled={disabled} onClick={() => onChange({ ...q, choices: [...(q.choices ?? []), ''] })}>+ Option</button>}
            {(q.choices?.length ?? 0) > 2 && <button type="button" className="px-3 rounded-lg border border-line min-h-11" disabled={disabled} onClick={() => onChange({ ...q, choices: (q.choices ?? []).slice(0, -1) })}>− Option</button>}
          </div>
        </div>}
        {kind === 'trace' && <label className="text-sm font-medium sm:col-span-2">What to trace
          <input aria-label={`Trace text ${n}`} maxLength={20} className={field} value={q.traceText ?? ''} disabled={disabled} onChange={(e) => onChange({ ...q, traceText: e.target.value })} />
        </label>}
        {kind === 'match' && <div className="sm:col-span-3 text-sm space-y-2">
          <p className="font-medium">Pairs to match (the right-hand side is mixed up on the sheet)</p>
          {(q.pairs ?? []).map((pair, k) => <div key={k} className="flex gap-2 items-center">
            <input aria-label={`Match left ${k + 1} for question ${n}`} maxLength={40} className="flex-1 p-2 border border-line rounded-lg" value={pair.left} disabled={disabled}
              onChange={(e) => onChange({ ...q, pairs: (q.pairs ?? []).map((x, at) => at === k ? { ...x, left: e.target.value } : x) })} />
            <span aria-hidden>goes with</span>
            <input aria-label={`Match right ${k + 1} for question ${n}`} maxLength={40} className="flex-1 p-2 border border-line rounded-lg" value={pair.right} disabled={disabled}
              onChange={(e) => onChange({ ...q, pairs: (q.pairs ?? []).map((x, at) => at === k ? { ...x, right: e.target.value } : x) })} />
          </div>)}
          <div className="flex gap-2">
            {(q.pairs?.length ?? 0) < 6 && <button type="button" className="px-3 rounded-lg border border-line text-primary min-h-11" disabled={disabled} onClick={() => onChange({ ...q, pairs: [...(q.pairs ?? []), { left: '', right: '' }] })}>+ Pair</button>}
            {(q.pairs?.length ?? 0) > 2 && <button type="button" className="px-3 rounded-lg border border-line min-h-11" disabled={disabled} onClick={() => onChange({ ...q, pairs: (q.pairs ?? []).slice(0, -1) })}>− Pair</button>}
          </div>
        </div>}
      </div>
    </div>
  );
};

const DiagramFields: React.FC<{ n: number; diagram: WorksheetDiagram; disabled?: boolean; onPatch: (patch: Partial<WorksheetDiagram>) => void }> = ({ n, diagram: d, disabled, onPatch }) => {
  const box = (label: string, value: number, key: string, min: number, max: number) => (
    <label className="text-sm font-medium">{label}
      <input type="number" min={min} max={max} aria-label={`${label} ${n}`} className={field} value={value} disabled={disabled} onChange={(e) => onPatch({ [key]: num(e.target.value) } as Partial<WorksheetDiagram>)} />
    </label>
  );
  switch (d.type) {
    case 'numberLine': return <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">{box('Start at', d.from, 'from', -100, 1000)}{box('End at', d.to, 'to', -100, 1000)}{box('Count in steps of', d.step, 'step', 1, 100)}</div>
      <label className="block text-sm font-medium">Numbers pupils fill in (shown as empty boxes)
        <input aria-label={`Hide numbers ${n}`} className={field} disabled={disabled} placeholder="For example, 13, 17"
          value={(d.hidden ?? []).join(', ')}
          onChange={(e) => { const hidden = e.target.value.split(',').map((v) => v.trim()).filter((v) => /^-?\d+$/.test(v)).map(Number).slice(0, 10);
            onPatch({ hidden: hidden.length ? hidden : undefined } as Partial<WorksheetDiagram>); }} />
      </label>
    </div>;
    case 'clock': return <div className="grid grid-cols-3 gap-2 items-end">{box('Hour', d.hour, 'hour', 1, 12)}{box('Minutes past', d.minute, 'minute', 0, 55)}
      <label className="text-sm flex items-center gap-2 min-h-11"><input type="checkbox" aria-label={`Show hands ${n}`} checked={d.showHands} disabled={disabled} onChange={(e) => onPatch({ showHands: e.target.checked } as Partial<WorksheetDiagram>)} />Draw the hands (untick for pupils to draw them)</label></div>;
    case 'shape': return <div className="grid grid-cols-2 gap-2">
      <label className="text-sm font-medium">Shape<select aria-label={`Shape ${n}`} className={field} value={d.shape} disabled={disabled} onChange={(e) => onPatch({ shape: e.target.value } as Partial<WorksheetDiagram>)}>{DIAGRAM_SHAPES.map((s) => <option key={s} value={s}>{title(s)}</option>)}</select></label>
      {box('How many', d.count, 'count', 1, 10)}</div>;
    case 'fraction': return <div className="grid grid-cols-2 gap-2">{box('Equal parts', d.parts, 'parts', 2, 12)}{box('Shade', d.shaded, 'shaded', 0, 12)}</div>;
    case 'tenFrame': return box('Counters', d.filled, 'filled', 0, 10);
    case 'ruler': return <div className="grid grid-cols-3 gap-2">
      {box('Ruler length (cm)', d.length, 'length', 5, 15)}
      <label className="text-sm font-medium">Object on the ruler<select aria-label={`Ruler object ${n}`} className={field} value={d.objectLength ? d.object ?? 'pencil' : ''} disabled={disabled}
        onChange={(e) => onPatch((e.target.value ? { object: e.target.value, objectLength: d.objectLength ?? Math.min(7, d.length) } : { object: undefined, objectLength: undefined }) as Partial<WorksheetDiagram>)}>
        <option value="">None (ruler only)</option>{RULER_OBJECTS.map((o) => <option key={o} value={o}>{title(o)}</option>)}</select></label>
      {d.objectLength !== undefined && box('Its length (cm)', d.objectLength, 'objectLength', 1, 15)}
    </div>;
    case 'barChart': return <div className="text-sm space-y-2">
      <p className="font-medium">Bars</p>
      {d.labels.map((label, k) => <div key={k} className="flex gap-2 items-center">
        <input aria-label={`Bar ${k + 1} name for question ${n}`} maxLength={12} className="flex-1 p-2 border border-line rounded-lg" value={label} disabled={disabled}
          onChange={(e) => onPatch({ labels: d.labels.map((x, at) => at === k ? e.target.value : x) } as Partial<WorksheetDiagram>)} />
        <input type="number" min={0} max={20} aria-label={`Bar ${k + 1} height for question ${n}`} className="w-20 p-2 border border-line rounded-lg" value={d.values[k] ?? 0} disabled={disabled}
          onChange={(e) => onPatch({ values: d.values.map((x, at) => at === k ? num(e.target.value) : x) } as Partial<WorksheetDiagram>)} />
      </div>)}
      <div className="flex gap-2">
        {d.labels.length < 6 && <button type="button" className="px-3 rounded-lg border border-line text-primary min-h-11" disabled={disabled} onClick={() => onPatch({ labels: [...d.labels, 'New'], values: [...d.values, 1] } as Partial<WorksheetDiagram>)}>+ Bar</button>}
        {d.labels.length > 2 && <button type="button" className="px-3 rounded-lg border border-line min-h-11" disabled={disabled} onClick={() => onPatch({ labels: d.labels.slice(0, -1), values: d.values.slice(0, -1) } as Partial<WorksheetDiagram>)}>− Bar</button>}
      </div>
    </div>;
  }
};
