import React, { useEffect, useRef, useState } from 'react';
import { Camera, Mic, Square } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { lessonNotesService, LESSON_NOTE_MAX_PHOTOS, VOICE_NOTE_MAX_SECONDS, type CopiedNotes } from './lessonNotesService';

const pickRecorderType = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
  .find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t));

/**
 * For teachers who would rather write by hand or speak than type: a photo of the
 * handwritten notes is copied word for word, or a voice note is written down.
 * The teacher checks the text and chooses where it goes before recording the lesson.
 */
export const LessonNoteHelpers: React.FC<{
  schoolId: string; timetableEntryId: string; disabled?: boolean;
  onUse: (target: 'taught' | 'note', text: string) => void;
}> = ({ schoolId, timetableEntryId, disabled, onUse }) => {
  const [busy, setBusy] = useState<'photo' | 'voice' | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<(CopiedNotes & { source: 'photo' | 'voice' }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setSeconds((s) => {
      if (s + 1 >= VOICE_NOTE_MAX_SECONDS) recorder.current?.stop();
      return s + 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);
  useEffect(() => () => { recorder.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const fromPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, LESSON_NOTE_MAX_PHOTOS);
    event.target.value = '';
    if (!files.length) return;
    setBusy('photo'); setError(null); setResult(null);
    try { setResult({ ...(await lessonNotesService.readHandwriting(schoolId, timetableEntryId, files)), source: 'photo' }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Your notes could not be read.'); }
    finally { setBusy(null); }
  };

  const startRecording = async () => {
    setError(null); setResult(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setError('This browser cannot record sound. Use a photo of your notes or type them.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = pickRecorderType();
      const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type: rec.mimeType || type || 'audio/webm' });
        setBusy('voice');
        try { setResult({ ...(await lessonNotesService.transcribe(schoolId, timetableEntryId, blob)), source: 'voice' }); }
        catch (e) { setError(e instanceof Error ? e.message : 'Your voice note could not be written down.'); }
        finally { setBusy(null); }
      };
      recorder.current = rec;
      setSeconds(0); setRecording(true);
      rec.start();
    } catch {
      setError('The microphone could not be used. Allow microphone access for this site, or use a photo of your notes.');
    }
  };

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={picker} type="file" accept="image/*" capture="environment" multiple className="hidden" aria-label="Photo of handwritten notes" onChange={fromPhotos} />
        <Button type="button" variant="outline" size="sm" disabled={disabled || busy !== null || recording} isLoading={busy === 'photo'}
          onClick={() => picker.current?.click()} leftIcon={<Camera className="w-4 h-4" />}>Photo of my notes</Button>
        {recording
          ? <Button type="button" variant="primary" size="sm" onClick={() => recorder.current?.stop()} leftIcon={<Square className="w-4 h-4" />}>Stop recording ({clock})</Button>
          : <Button type="button" variant="outline" size="sm" disabled={disabled || busy !== null} isLoading={busy === 'voice'}
              onClick={() => void startRecording()} leftIcon={<Mic className="w-4 h-4" />}>Speak my notes</Button>}
        <span className="text-xs text-slate-500">{recording ? `Recording. Up to ${VOICE_NOTE_MAX_SECONDS / 60} minutes.` : busy ? 'Writing it down…' : 'Or type below.'}</span>
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      {result && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
        <p className="text-xs font-semibold text-amber-900">
          {result.source === 'photo' ? 'Copied from your photo by AI.' : 'Written down from your voice note by AI.'} It can make mistakes: read every word and correct it before using it.
          {result.source === 'photo' ? ' Words it could not read are shown as [?].' : ''}
        </p>
        {result.questions.length > 0 && <ul className="list-disc pl-5 text-xs text-amber-900">{result.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>}
        <textarea aria-label="Copied notes" rows={5} value={result.text} onChange={(e) => setResult({ ...result, text: e.target.value })}
          className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white" />
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={!result.text.trim() || result.text.includes('[?]')} onClick={() => { onUse('taught', result.text.trim()); setResult(null); }}>Use as "What was taught"</Button>
          <Button type="button" size="sm" variant="outline" disabled={!result.text.trim() || result.text.includes('[?]')} onClick={() => { onUse('note', result.text.trim()); setResult(null); }}>Use as the lesson note</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setResult(null)}>Discard</Button>
        </div>
        {result.text.includes('[?]') && <p className="text-xs text-amber-900">Replace every [?] with the word from your notes first.</p>}
      </div>}
    </div>
  );
};
