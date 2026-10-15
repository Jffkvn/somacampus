import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { imageToDataUrl } from '@/lib/imageDataUrl';

export const LESSON_NOTE_MAX_PHOTOS = 2;
export const VOICE_NOTE_MAX_SECONDS = 180;
const MAX_AUDIO_BYTES = 2_800_000;

const ReadingSchema = z.object({ text: z.string().max(6000), questions: z.array(z.string().max(200)).max(10).optional() });
const TranscriptSchema = z.object({ text: z.string().max(6000) });
export interface CopiedNotes { text: string; questions: string[] }

async function invoke(action: string, payload: Record<string, unknown>, what: string): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke('ai-teaching-assistant', { body: { action, payload }, timeout: 95000 });
  if (error) {
    if (error.context instanceof Response) {
      let body: { error?: string; message?: string } | null = null;
      try { body = await error.context.clone().json(); } catch { /* Use the general message below. */ }
      if (body?.error === 'AI_PROVIDER_UNCONFIGURED' || body?.error === 'AI_TRANSCRIBE_UNCONFIGURED' || body?.error === 'AI_TRANSCRIBE_UNSUPPORTED') {
        throw new Error(`${what} is not set up yet. You can type the notes instead.`);
      }
      if (error.context.status >= 400 && error.context.status < 500 && typeof body?.message === 'string') throw new Error(`${what} did not work: ${body.message.slice(0, 200)}`);
    }
    throw new Error(`${what} did not work. Please try again, or type the notes.`);
  }
  return data;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('The recording could not be read.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Lesson notes the teacher does not have to type: a photo of their handwriting,
 * copied word for word, or a voice recording written down. The photo and audio
 * are sent once and not kept; nothing is saved until the teacher records the lesson.
 */
export const lessonNotesService = {
  async readHandwriting(schoolId: string, timetableEntryId: string, photos: File[]): Promise<CopiedNotes> {
    if (!photos.length || photos.length > LESSON_NOTE_MAX_PHOTOS) throw new Error(`Choose 1 or ${LESSON_NOTE_MAX_PHOTOS} photos of your notes.`);
    if (photos.some((p) => !p.type.startsWith('image/'))) throw new Error('Choose photos (JPG or PNG) of your notes.');
    const pages = [];
    for (const photo of photos) pages.push(await imageToDataUrl(photo, photo.name));
    const parsed = ReadingSchema.safeParse(await invoke('read_lesson_notes', { schoolId, timetableEntryId, pages }, 'Reading your notes'));
    if (!parsed.success) throw new Error('The notes came back incomplete. Please try again.');
    return { text: parsed.data.text.trim(), questions: parsed.data.questions ?? [] };
  },

  async transcribe(schoolId: string, timetableEntryId: string, recording: Blob): Promise<CopiedNotes> {
    if (!recording.size) throw new Error('Nothing was recorded. Check the microphone and try again.');
    if (recording.size > MAX_AUDIO_BYTES) throw new Error('The recording is too long. Keep voice notes under three minutes.');
    const audio = await blobToDataUrl(recording);
    const parsed = TranscriptSchema.safeParse(await invoke('transcribe_lesson_note', { schoolId, timetableEntryId, audio }, 'Writing down your voice note'));
    if (!parsed.success) throw new Error('The voice note came back incomplete. Please try again.');
    return { text: parsed.data.text.trim(), questions: [] };
  },
};
