import { supabase } from '@/lib/supabase';

/** Photos or a PDF of a handwritten term plan. The file is the plan of record. */
export interface TermPlanFile {
  id: string;
  schemeId: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

const BUCKET = 'term-plans';
export const TERM_PLAN_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const TERM_PLAN_FILE_MAX_BYTES = 10 * 1024 * 1024;
const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
};

export const termPlanFileService = {
  async list(schemeId: string): Promise<TermPlanFile[]> {
    const { data, error } = await supabase
      .from('scheme_of_work_attachments')
      .select('id, scheme_id, storage_path, file_name, mime_type, size_bytes, created_at')
      .eq('scheme_id', schemeId)
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    if (error) throw new Error(`The plan files could not be loaded: ${error.message}`);
    return (data ?? []).map((row) => ({
      id: row.id, schemeId: row.scheme_id, storagePath: row.storage_path, fileName: row.file_name,
      mimeType: row.mime_type, sizeBytes: Number(row.size_bytes), createdAt: row.created_at,
    }));
  },

  /** Uploads the file under the plan's own folder, then records it on the plan. */
  async add(schoolId: string, schemeId: string, file: File): Promise<void> {
    if (!TERM_PLAN_FILE_TYPES.includes(file.type)) throw new Error('Use a photo (JPG, PNG or WebP) or a PDF.');
    if (file.size <= 0 || file.size > TERM_PLAN_FILE_MAX_BYTES) throw new Error('Each file must be 10 MB or smaller.');
    const path = `${schoolId}/${schemeId}/${crypto.randomUUID()}.${EXTENSION[file.type]}`;
    const upload = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (upload.error) throw new Error(`The file could not be uploaded: ${upload.error.message}`);
    const { error } = await supabase.rpc('add_scheme_of_work_attachment', {
      p_scheme_id: schemeId, p_storage_path: path, p_file_name: file.name,
      p_mime_type: file.type, p_size_bytes: file.size,
    });
    if (error) throw new Error(`The file was uploaded but could not be added to the plan: ${error.message}`);
  },

  /** Short-lived link to a private file. */
  async openUrl(file: TermPlanFile): Promise<string> {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(file.storagePath, 300);
    if (error || !data?.signedUrl) throw new Error(error?.message ?? 'The file could not be opened.');
    return data.signedUrl;
  },

  /** Takes the file off the plan. The file itself is kept. */
  async archive(fileId: string): Promise<void> {
    const { error } = await supabase.rpc('archive_scheme_of_work_attachment', { p_attachment_id: fileId });
    if (error) throw new Error(`The file could not be removed from the plan: ${error.message}`);
  },
};
