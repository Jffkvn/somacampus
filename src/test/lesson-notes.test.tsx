import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authorizeAndValidate, AUDIO_DATA_URL, type GroundingStore } from '../../supabase/functions/ai-teaching-assistant/guard';
import * as providerApi from '../../supabase/functions/ai-teaching-assistant/provider';

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock('../lib/imageDataUrl', () => ({ imageToDataUrl: async () => 'data:image/jpeg;base64,QUJD' }));

import { lessonNotesService } from '../modules/teaching/lessonNotesService';

const SCHOOL = 'school-a';
function store(entry: { schoolId: string; teacherId: string } | null, role = 'teacher'): GroundingStore {
  return {
    getUserRoles: async () => [{ school_id: SCHOOL, role_id: role }],
    getClassSchool: async () => SCHOOL, getStreamSchool: async () => SCHOOL, getSubjectSchool: async () => SCHOOL,
    getEmployeeSchool: async () => SCHOOL, getEmployeeIdForAuthUser: async () => 'teacher-1',
    isStudentInSchool: async () => true, getResourceSchool: async () => SCHOOL, objectiveExists: async () => true,
    getTimetableEntry: async () => entry,
  };
}
const mine = { schoolId: SCHOOL, teacherId: 'teacher-1' };
const photo = { timetableEntryId: 'e1', pages: ['data:image/jpeg;base64,QUJD'] };
const voice = { timetableEntryId: 'e1', audio: 'data:audio/webm;codecs=opus;base64,QUJD' };

beforeEach(() => { mocks.invoke.mockReset(); });

describe('lesson notes: who may send them (server guard)', () => {
  it('lets the lesson\'s own teacher and leadership send a photo or a voice note', async () => {
    await expect(authorizeAndValidate(store(mine), 'u', 'read_lesson_notes', { schoolId: SCHOOL, ...photo })).resolves.toBeDefined();
    await expect(authorizeAndValidate(store(mine), 'u', 'transcribe_lesson_note', { schoolId: SCHOOL, ...voice })).resolves.toBeDefined();
    await expect(authorizeAndValidate(store({ ...mine, teacherId: 'teacher-2' }, 'principal'), 'u', 'read_lesson_notes', { schoolId: SCHOOL, ...photo })).resolves.toBeDefined();
  });
  it('refuses another teacher\'s lesson, another school, and a parent', async () => {
    await expect(authorizeAndValidate(store({ ...mine, teacherId: 'teacher-2' }), 'u', 'read_lesson_notes', { schoolId: SCHOOL, ...photo })).rejects.toMatchObject({ code: 'LESSON_NOT_YOURS' });
    await expect(authorizeAndValidate(store({ ...mine, schoolId: 'school-b' }), 'u', 'transcribe_lesson_note', { schoolId: SCHOOL, ...voice })).rejects.toMatchObject({ code: 'TENANT_MISMATCH' });
    await expect(authorizeAndValidate(store(mine, 'parent'), 'u', 'read_lesson_notes', { schoolId: SCHOOL, ...photo })).rejects.toMatchObject({ status: 403 });
  });
  it('accepts only photos and supported audio', async () => {
    await expect(authorizeAndValidate(store(mine), 'u', 'read_lesson_notes', { schoolId: SCHOOL, timetableEntryId: 'e1', pages: [photo.pages[0], photo.pages[0], photo.pages[0]] })).rejects.toMatchObject({ code: 'INVALID_NOTE_PAGES' });
    await expect(authorizeAndValidate(store(mine), 'u', 'transcribe_lesson_note', { schoolId: SCHOOL, timetableEntryId: 'e1', audio: 'data:audio/ogg;base64,QUJD' })).rejects.toMatchObject({ code: 'INVALID_AUDIO' });
    expect(AUDIO_DATA_URL.test('data:audio/mp4;base64,QUJD')).toBe(true);
    expect(AUDIO_DATA_URL.test('data:text/plain;base64,QUJD')).toBe(false);
  });
});

describe('lesson notes: speech to text', () => {
  const cfg = { provider: 'openai' as const, apiKey: 'k', model: 'chat-model' };
  it('sends the audio to the configured transcription model and returns the text', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: ' We added numbers. ' })));
    const text = await providerApi.transcribeAudio(cfg, 'gpt-transcribe', voice.audio, 'context', fetcher);
    expect(text).toBe('We added numbers.');
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect((init.body as FormData).get('model')).toBe('gpt-transcribe');
  });
  it('refuses when the model is not configured, never assuming one', async () => {
    await expect(providerApi.transcribeAudio(cfg, '', voice.audio, '', vi.fn())).rejects.toMatchObject({ code: 'AI_TRANSCRIBE_UNCONFIGURED' });
  });
});

describe('lesson notes: app side', () => {
  it('returns the copied notes and their questions for the teacher to check', async () => {
    mocks.invoke.mockResolvedValue({ data: { text: 'Adding [?] numbers', questions: ['Is it "2-digit"?'] }, error: null });
    const r = await lessonNotesService.readHandwriting(SCHOOL, 'e1', [new File(['x'], 'n.jpg', { type: 'image/jpeg' })]);
    expect(r).toEqual({ text: 'Adding [?] numbers', questions: ['Is it "2-digit"?'] });
    expect(mocks.invoke.mock.calls[0][1].body).toMatchObject({ action: 'read_lesson_notes', payload: { schoolId: SCHOOL, timetableEntryId: 'e1' } });
  });
  it('refuses empty or too-long recordings before sending anything', async () => {
    await expect(lessonNotesService.transcribe(SCHOOL, 'e1', new Blob([]))).rejects.toThrow(/Nothing was recorded/);
    await expect(lessonNotesService.transcribe(SCHOOL, 'e1', new Blob([new Uint8Array(3_000_000)]))).rejects.toThrow(/under three minutes/);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it('explains plainly when voice notes are not set up', async () => {
    const response = new Response(JSON.stringify({ error: 'AI_TRANSCRIBE_UNCONFIGURED' }), { status: 503 });
    mocks.invoke.mockResolvedValue({ data: null, error: { message: 'x', context: response } });
    await expect(lessonNotesService.transcribe(SCHOOL, 'e1', new Blob(['abc'], { type: 'audio/webm' }))).rejects.toThrow(/not set up yet/);
  });
});
