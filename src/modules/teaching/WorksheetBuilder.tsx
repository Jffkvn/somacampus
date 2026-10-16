import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { WorksheetQuestionEditor } from './WorksheetQuestionEditor';
import { worksheetCss, worksheetHeaderHtml, worksheetQuestionHtml, type WorksheetDraft, type WorksheetPrintHeader, type WorksheetQuestion } from './worksheetDomain';

const field = 'w-full mt-1 p-2 border border-line rounded-lg bg-surface';
const tool = 'inline-flex items-center gap-1 px-3 min-h-11 rounded-lg border border-line text-sm font-medium bg-surface hover:bg-surface-tint disabled:opacity-50';

/**
 * The worksheet as it will print, edited in place. The teacher clicks a question
 * to change it, or uses the buttons under it to redo, move or remove it.
 * Sheet markup comes from the same escaped renderer as the printout.
 */
export const WorksheetBuilder: React.FC<{
  draft: WorksheetDraft; level: string; header: WorksheetPrintHeader; images: Record<string, string>;
  disabled?: boolean; canRedo: boolean;
  onChange: (next: WorksheetDraft) => void;
  onRedo: (index: number) => Promise<void>;
  onUploadPicture: (file: File) => Promise<string>;
}> = ({ draft, level, header, images, disabled, canRedo, onChange, onRedo, onUploadPicture }) => {
  const [editing, setEditing] = useState<number | null>(null);
  const [editingTop, setEditingTop] = useState(false);
  const [redoing, setRedoing] = useState<number | null>(null);
  const [redoError, setRedoError] = useState<string | null>(null);

  const setQuestions = (questions: WorksheetQuestion[]) => onChange({ ...draft, questions });
  const linesQuestions = draft.questions.filter((q) => (q.answer ?? 'lines') === 'lines').length;
  // Adds or removes one writing line on every question answered on lines (1–6 lines each).
  const changeLines = (by: number) => setQuestions(draft.questions.map((q) => (q.answer ?? 'lines') === 'lines'
    ? { ...q, answerLines: Math.min(6, Math.max(1, q.answerLines + by)) } : q));
  const setLayout = (patch: Partial<NonNullable<WorksheetDraft['layout']>>) => {
    const next = { ...draft.layout, ...patch };
    if (next.spacing === 'normal') delete next.spacing;
    if (next.textSize === 'normal') delete next.textSize;
    const { layout: _old, ...rest } = draft;
    onChange(Object.keys(next).length ? { ...rest, layout: next } : rest);
  };
  const move = (from: number, to: number) => {
    const next = [...draft.questions]; const [item] = next.splice(from, 1); next.splice(to, 0, item);
    setQuestions(next); setEditing(editing === from ? to : editing);
  };
  const remove = (index: number) => { setQuestions(draft.questions.filter((_, i) => i !== index)); setEditing(null); };
  const add = () => { setQuestions([...draft.questions, { prompt: '', answerLines: 2 }]); setEditing(draft.questions.length); };
  const redo = async (index: number) => {
    setRedoing(index); setRedoError(null);
    try { await onRedo(index); setEditing(null); }
    catch (err) { setRedoError(err instanceof Error ? err.message : 'The question could not be redone.'); }
    finally { setRedoing(null); }
  };
  const busy = disabled || redoing !== null;

  let top = '';
  try { top = worksheetHeaderHtml(draft, level, { schoolName: header.schoolName || 'School name loading', className: header.className || 'not chosen yet' }); }
  catch { top = ''; }

  return (
    <div>
      <style>{worksheetCss(level, '.ws', draft.layout)}</style>
      <div className="mb-3 rounded-xl border border-line bg-surface p-3 flex flex-wrap items-end gap-x-6 gap-y-3" aria-label="Whole worksheet">
        <p className="w-full text-xs font-bold uppercase tracking-wider text-primary">Whole worksheet</p>
        <div className="text-sm"><p className="font-medium">Answer lines</p>
          <div className="flex gap-2 mt-1">
            <button type="button" className={tool} disabled={busy || !linesQuestions} aria-label="One less answer line on every question" onClick={() => changeLines(-1)}>− 1 line</button>
            <button type="button" className={tool} disabled={busy || !linesQuestions} aria-label="One more answer line on every question" onClick={() => changeLines(1)}>+ 1 line</button>
          </div></div>
        <label className="text-sm font-medium">Space between questions
          <select aria-label="Space between questions" className={field} value={draft.layout?.spacing ?? 'normal'} disabled={busy}
            onChange={(e) => setLayout({ spacing: e.target.value as 'compact' | 'normal' | 'roomy' })}>
            <option value="compact">Compact (fits more on a page)</option><option value="normal">Normal</option><option value="roomy">Roomy (more room to write)</option>
          </select></label>
        <label className="text-sm font-medium">Text size
          <select aria-label="Text size" className={field} value={draft.layout?.textSize ?? 'normal'} disabled={busy}
            onChange={(e) => setLayout({ textSize: e.target.value as 'normal' | 'large' })}>
            <option value="normal">Normal</option><option value="large">Larger</option>
          </select></label>
      </div>
      <div className="ws rounded-xl border border-line bg-white p-4 sm:p-8 shadow-sm">
        <div dangerouslySetInnerHTML={{ __html: top }} />
        <div className="mt-2">
          <button type="button" className={tool} disabled={busy} onClick={() => setEditingTop(!editingTop)}><Pencil className="w-4 h-4" />{editingTop ? 'Done' : 'Edit title and instructions'}</button>
        </div>
        {editingTop && <div className="mt-3 space-y-3 rounded-lg border border-line p-3 bg-surface">
          <label className="block text-sm font-medium">Title<input aria-label="Worksheet title" maxLength={120} className={field} value={draft.title} disabled={busy} onChange={(e) => onChange({ ...draft, title: e.target.value })} /></label>
          <label className="block text-sm font-medium">Instructions<textarea aria-label="Worksheet instructions" maxLength={1200} rows={2} className={field} value={draft.instructions} disabled={busy} onChange={(e) => onChange({ ...draft, instructions: e.target.value })} /></label>
        </div>}

        {draft.questions.map((q, index) => {
          let sheet = '';
          let problem = '';
          try { sheet = worksheetQuestionHtml(q, index + 1, level, { images, preview: true }); }
          catch (err) { problem = q.prompt.trim() ? (err instanceof Error ? err.message : 'This question needs finishing.') : 'Not written yet.'; }
          return <div key={index} className="mt-2">
            {sheet
              ? <div role="button" tabIndex={0} aria-label={`Question ${index + 1} on the sheet. Click to edit.`} title="Click to edit this question" className="cursor-pointer rounded-2xl outline-none hover:ring-2 hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => !busy && setEditing(index)} onKeyDown={(e) => { if (e.key === 'Enter' && !busy) setEditing(index); }}
                  dangerouslySetInnerHTML={{ __html: sheet }} />
              : <button type="button" className="mt-4 w-full text-left rounded-2xl border-2 border-dashed border-warning p-4 text-warning-text" disabled={busy} onClick={() => setEditing(index)}>
                  Question {index + 1}: {problem.replace(/^.*?:\s*/, '') || problem} Click to finish it.
                </button>}
            <div className="flex flex-wrap gap-2 mt-2" aria-label={`Question ${index + 1} actions`}>
              <button type="button" className={tool} disabled={busy} aria-label={editing === index ? `Close question ${index + 1}` : `Edit question ${index + 1}`} onClick={() => setEditing(editing === index ? null : index)}><Pencil className="w-4 h-4" />{editing === index ? 'Close' : 'Edit'}</button>
              {canRedo && <button type="button" className={tool} disabled={busy} onClick={() => void redo(index)}><Sparkles className="w-4 h-4" />{redoing === index ? 'Redoing…' : 'Redo with AI'}</button>}
              <button type="button" className={tool} disabled={busy || index === 0} aria-label={`Move question ${index + 1} up`} onClick={() => move(index, index - 1)}><ArrowUp className="w-4 h-4" /></button>
              <button type="button" className={tool} disabled={busy || index === draft.questions.length - 1} aria-label={`Move question ${index + 1} down`} onClick={() => move(index, index + 1)}><ArrowDown className="w-4 h-4" /></button>
              <button type="button" className={tool} disabled={busy || draft.questions.length === 1} onClick={() => remove(index)}><Trash2 className="w-4 h-4" />Remove</button>
            </div>
            {redoError && redoing === null && editing === null && <p role="alert" className="text-sm text-critical-text mt-1">{redoError}</p>}
            {editing === index && <div className="mt-3 rounded-lg bg-surface p-1">
              <WorksheetQuestionEditor index={index} question={q} disabled={busy} pictureUrl={q.image ? images[q.image.path] : undefined}
                onUploadPicture={onUploadPicture} onChange={(next) => setQuestions(draft.questions.map((item, at) => at === index ? next : item))} />
              <div className="flex justify-end p-2"><button type="button" className={tool} onClick={() => setEditing(null)}>Done</button></div>
            </div>}
          </div>;
        })}
        {draft.questions.length < 20 && <button type="button" className={`${tool} mt-4`} disabled={busy} onClick={add}><Plus className="w-4 h-4" />Add a question</button>}
      </div>
    </div>
  );
};
