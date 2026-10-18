import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Upload } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/LoadingState';
import { termPlanFileService, TERM_PLAN_FILE_TYPES, type TermPlanFile } from './termPlanFileService';

/**
 * The handwritten plan: photos or a PDF attached to a term plan. `canEdit` only
 * shows the controls; the server decides who may add or remove a file.
 */
export const TermPlanFiles: React.FC<{ schoolId: string; schemeId: string; canEdit: boolean; onFilesChanged?: (files: TermPlanFile[]) => void }> = ({ schoolId, schemeId, canEdit, onFilesChanged }) => {
  const [files, setFiles] = useState<TermPlanFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const changed = useRef(onFilesChanged);
  changed.current = onFilesChanged;

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { const rows = await termPlanFileService.list(schemeId); setFiles(rows); changed.current?.(rows); }
    catch (err) { setError(err instanceof Error ? err.message : 'The plan files could not be loaded.'); }
    finally { setLoading(false); }
  }, [schemeId]);
  useEffect(() => { void load(); }, [load]);

  const add = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!chosen.length || busy) return;
    setBusy(true); setError(null);
    try {
      for (const file of chosen) await termPlanFileService.add(schoolId, schemeId, file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The file could not be added.');
    } finally { setBusy(false); await load(); }
  };

  const open = async (file: TermPlanFile) => {
    setError(null);
    try { window.open(await termPlanFileService.openUrl(file), '_blank', 'noopener'); }
    catch (err) { setError(err instanceof Error ? err.message : 'The file could not be opened.'); }
  };

  const remove = async (file: TermPlanFile) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await termPlanFileService.archive(file.id); }
    catch (err) { setError(err instanceof Error ? err.message : 'The file could not be removed.'); }
    finally { setBusy(false); await load(); }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>1. Your handwritten plan</CardTitle>
          <p className="text-sm text-text-muted mt-1">Photos or a PDF of the plan as it was written. School leadership reads this when approving.</p>
        </div>
        {canEdit && <>
          <input ref={picker} type="file" multiple accept={TERM_PLAN_FILE_TYPES.join(',')} onChange={add} className="hidden" aria-label="Add photo or PDF of the plan" />
          <Button variant="outline" isLoading={busy} onClick={() => picker.current?.click()} leftIcon={<Upload className="w-4 h-4" />}>Add photo or PDF</Button>
        </>}
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
        {loading ? <LoadingState label="Loading plan files…" /> : files.length === 0 ? (
          <p className="text-sm text-text-muted">{canEdit ? 'No pages added yet. Take a photo of each page, or add the PDF.' : 'No handwritten plan has been added.'}</p>
        ) : (
          <ul className="divide-y divide-line">
            {files.map((file, index) => (
              <li key={file.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm text-ink min-w-0">
                  {file.mimeType === 'application/pdf' ? <FileText className="w-4 h-4 text-primary shrink-0" /> : <ImageIcon className="w-4 h-4 text-primary shrink-0" />}
                  <span className="truncate">Page {index + 1} · {file.fileName}</span>
                </span>
                <span className="flex gap-2">
                  <Button variant="outline" onClick={() => void open(file)}>Open</Button>
                  {canEdit && <Button variant="ghost" disabled={busy} onClick={() => void remove(file)}>Remove</Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
