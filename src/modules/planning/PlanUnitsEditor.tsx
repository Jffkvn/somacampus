import React, { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { termPlanFileService } from './termPlanFileService';
import { termPlanReadingService, checkUnitRows, type UnitRow } from './termPlanReadingService';

const EMPTY_ROW: UnitRow = { title: '', weekStart: '', weekEnd: '', learningFocus: '' };
const box = 'p-2 border border-line-field rounded-lg bg-surface text-sm font-normal';
const field = `block mt-1 w-full ${box}`;
const weekField = `block mt-1 w-28 ${box}`;

/**
 * Adds units to a term plan, either typed by the teacher or read from the
 * photos of their handwritten plan. Nothing is saved until the teacher has
 * checked every row and pressed Save.
 */
export const PlanUnitsEditor: React.FC<{ schoolId: string; schemeId: string; onSaved: () => void }> = ({ schoolId, schemeId, onSaved }) => {
  const [rows, setRows] = useState<UnitRow[] | null>(null);
  const [couldNotRead, setCouldNotRead] = useState<string | null>(null);
  const [fromPhotos, setFromPhotos] = useState(false);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = async () => {
    setReading(true); setError(null); setCouldNotRead(null);
    try {
      const result = await termPlanReadingService.read(schoolId, schemeId, await termPlanFileService.list(schemeId));
      setRows(result.units.length ? result.units : [{ ...EMPTY_ROW }]);
      setCouldNotRead(result.couldNotRead ?? (result.units.length ? null : 'No units could be read from the photos.'));
      setFromPhotos(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not read the plan.'); }
    finally { setReading(false); }
  };

  const typeOwn = () => { setRows([{ ...EMPTY_ROW }]); setFromPhotos(false); setCouldNotRead(null); setError(null); };
  const cancel = () => { setRows(null); setCouldNotRead(null); setError(null); };
  const change = (index: number, key: keyof UnitRow, value: string) =>
    setRows((current) => current && current.map((row, i) => (i === index ? { ...row, [key]: value } : row)));

  const save = async () => {
    if (!rows || saving) return;
    const checked = checkUnitRows(rows);
    if ('problem' in checked) { setError(checked.problem); return; }
    setSaving(true); setError(null);
    try { await termPlanReadingService.saveUnits(schemeId, rows); setRows(null); setCouldNotRead(null); onSaved(); }
    catch (err) { setError(err instanceof Error ? err.message : 'The units could not be saved.'); }
    finally { setSaving(false); }
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Units of the plan</CardTitle>
          <p className="text-sm text-text-muted mt-1">
            {rows ? 'Check every unit against your paper plan and correct anything that is wrong. Nothing is saved until you press Save.'
              : 'Let SomaCampus read the photos of your plan, or type the units yourself.'}
          </p>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        {!rows && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void read()} isLoading={reading} leftIcon={<Sparkles className="w-4 h-4" />}>Read my plan</Button>
            <Button variant="outline" onClick={typeOwn} disabled={reading} leftIcon={<Plus className="w-4 h-4" />}>Type the units</Button>
            {reading && <p className="w-full text-sm text-text-muted">Reading your handwriting. This can take up to a minute.</p>}
          </div>
        )}
        {fromPhotos && rows && (
          <p className="text-sm rounded-lg border border-line bg-surface-tint p-3">
            Read from your photos by AI. It can misread handwriting{couldNotRead ? `. It says: ${couldNotRead}` : '.'}
            {' '}Words it could not read are shown as [?].
          </p>
        )}
        {rows && (
          <ol className="space-y-3">
            {rows.map((row, index) => (
              <li key={index} className="rounded-xl border border-line p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">Unit {index + 1}</span>
                  <Button variant="ghost" aria-label={`Remove unit ${index + 1}`} disabled={saving}
                    onClick={() => setRows((current) => current && current.filter((_, i) => i !== index))} leftIcon={<Trash2 className="w-4 h-4" />}>Remove</Button>
                </div>
                <label className="block text-sm font-medium">Topic
                  <input aria-label={`Unit ${index + 1} topic`} className={field} maxLength={200} value={row.title} disabled={saving}
                    onChange={(e) => change(index, 'title', e.target.value)} placeholder="For example: Numbers to 100" /></label>
                <div className="flex flex-wrap gap-3">
                  <label className="text-sm font-medium">From week
                    <input aria-label={`Unit ${index + 1} first week`} type="number" min={1} max={20} className={weekField} value={row.weekStart} disabled={saving}
                      onChange={(e) => change(index, 'weekStart', e.target.value)} /></label>
                  <label className="text-sm font-medium">To week
                    <input aria-label={`Unit ${index + 1} last week`} type="number" min={1} max={20} className={weekField} value={row.weekEnd} disabled={saving}
                      onChange={(e) => change(index, 'weekEnd', e.target.value)} placeholder="Same" /></label>
                </div>
                <label className="block text-sm font-medium">What pupils will learn (optional)
                  <textarea aria-label={`Unit ${index + 1} what pupils will learn`} rows={2} maxLength={1000} className={field} value={row.learningFocus} disabled={saving}
                    onChange={(e) => change(index, 'learningFocus', e.target.value)} /></label>
              </li>
            ))}
          </ol>
        )}
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
        {rows && (
          <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-line">
            <Button variant="outline" disabled={saving || rows.length >= 20} onClick={() => setRows((current) => [...(current ?? []), { ...EMPTY_ROW }])}
              leftIcon={<Plus className="w-4 h-4" />}>Add a unit</Button>
            <span className="flex gap-2">
              <Button variant="ghost" onClick={cancel} disabled={saving}>Cancel</Button>
              <Button onClick={() => void save()} isLoading={saving} disabled={!rows.length}>Save {rows.length === 1 ? 'unit' : `${rows.length} units`}</Button>
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
