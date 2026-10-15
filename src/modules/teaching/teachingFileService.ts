import { supabase } from '@/lib/supabase';
import { resourceLibraryService } from './resourceLibraryService';
import type { AcademicResource } from './academicResources';

/**
 * Teachers' own files, private to the school: pictures for worksheet questions
 * and ready-made worksheets they already have (PDF or photo).
 */
const BUCKET = 'teaching-files';
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const WORKSHEET_TYPES: Record<string, string> = { ...IMAGE_TYPES, 'application/pdf': 'pdf' };
export const PICTURE_ACCEPT = Object.keys(IMAGE_TYPES).join(',');
export const WORKSHEET_FILE_ACCEPT = Object.keys(WORKSHEET_TYPES).join(',');

async function upload(schoolId: string, folder: 'images' | 'worksheets', file: File, types: Record<string, string>, maxMb: number): Promise<string> {
  if (!schoolId) throw new Error('Your school could not be identified. Reload the page and try again.');
  const ext = types[file.type];
  if (!ext) throw new Error(folder === 'images' ? 'Use a photo or picture (JPG, PNG or WebP).' : 'Use a PDF or a photo (JPG, PNG or WebP).');
  if (file.size <= 0 || file.size > maxMb * 1024 * 1024) throw new Error(`The file must be ${maxMb} MB or smaller.`);
  const path = `${schoolId}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (error) throw new Error(`The file could not be uploaded: ${error.message}`);
  return path;
}

export const teachingFileService = {
  /** A picture for one worksheet question. Returns its stored path. */
  uploadPicture(schoolId: string, file: File): Promise<string> {
    return upload(schoolId, 'images', file, IMAGE_TYPES, 5);
  },

  /** Short-lived links for stored pictures, keyed by path. */
  async pictureUrls(paths: string[]): Promise<Record<string, string>> {
    const unique = [...new Set(paths.filter(Boolean))];
    if (!unique.length) return {};
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, 600);
    if (error) throw new Error(`The pictures could not be loaded: ${error.message}`);
    const urls: Record<string, string> = {};
    for (const item of data ?? []) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
    return urls;
  },

  /** A ready-made worksheet the teacher already has, added to the school library. */
  async addWorksheetFile(input: { schoolId: string; authorName: string; title: string; level: string; subject: string; file: File; rightsConfirmed: boolean }): Promise<AcademicResource> {
    // Paid sites such as Twinkl do not allow their sheets to be hosted on school systems.
    if (!input.rightsConfirmed) throw new Error('Confirm that you made this worksheet or have written permission to share it.');
    const title = input.title.trim();
    if (!title) throw new Error('Give the worksheet a title.');
    const path = await upload(input.schoolId, 'worksheets', input.file, WORKSHEET_TYPES, 15);
    return resourceLibraryService.createResource({
      schoolId: input.schoolId, authorName: input.authorName, title: title.slice(0, 120), type: 'worksheet',
      subject: input.subject.trim() || 'General learning', stageLevel: input.level, topic: title.slice(0, 200),
      curriculumObjectiveCode: 'TEACHER_TOPIC', curriculumObjectiveText: 'Teacher-uploaded worksheet. Not an official curriculum objective.',
      approvalState: 'teacher_approved', previewText: `Uploaded file: ${input.file.name}`.slice(0, 400),
      fileUrl: path, tags: ['uploaded-worksheet', 'teacher-reviewed', 'sharing-rights-confirmed'],
    });
  },

  /** Opens an uploaded worksheet file in a new tab, where the teacher can print it. */
  async openWorksheetFile(path: string): Promise<void> {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
    if (error || !data?.signedUrl) throw new Error(error?.message ?? 'The file could not be opened.');
    window.open(data.signedUrl, '_blank', 'noopener');
  },
};
