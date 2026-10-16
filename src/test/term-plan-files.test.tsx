/** Handwritten term plan: photos or a PDF attached to a plan. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ upload: vi.fn(), rpc: vi.fn(), rows: [] as unknown[] }));
vi.mock('@/lib/supabase', () => {
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) query[m] = () => query;
  query.order = () => Promise.resolve({ data: mocks.rows, error: null });
  return { supabase: { from: () => query, rpc: mocks.rpc, storage: { from: () => ({ upload: mocks.upload }) } } };
});

import { TermPlanFiles } from '../modules/planning/TermPlanFiles';
import { termPlanFileService } from '../modules/planning/termPlanFileService';

const photo = (type = 'image/jpeg', size = 2000) => { const f = new File(['x'], 'page-1.jpg', { type }); Object.defineProperty(f, 'size', { value: size }); return f; };

beforeEach(() => {
  vi.clearAllMocks(); mocks.rows = [];
  mocks.upload.mockResolvedValue({ error: null }); mocks.rpc.mockResolvedValue({ data: 'file-1', error: null });
});

describe('handwritten term plan files', () => {
  it('uploads into the plan folder and records the file on the plan', async () => {
    await termPlanFileService.add('school-1', 'plan-1', photo());
    const path = mocks.upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^school-1\/plan-1\/[0-9a-f-]{36}\.jpg$/);
    expect(mocks.rpc).toHaveBeenCalledWith('add_scheme_of_work_attachment', expect.objectContaining({
      p_scheme_id: 'plan-1', p_storage_path: path, p_file_name: 'page-1.jpg', p_mime_type: 'image/jpeg', p_size_bytes: 2000 }));
  });

  it('refuses other file types and oversized files before uploading', async () => {
    await expect(termPlanFileService.add('school-1', 'plan-1', photo('video/mp4'))).rejects.toThrow(/photo .* or a PDF/i);
    await expect(termPlanFileService.add('school-1', 'plan-1', photo('image/jpeg', 11 * 1024 * 1024))).rejects.toThrow(/10 MB/);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it('says so honestly when the upload worked but the plan record failed', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'You cannot add files to this term plan' } });
    await expect(termPlanFileService.add('school-1', 'plan-1', photo())).rejects.toThrow(/uploaded but could not be added/);
  });

  it('a reader sees the pages with no add or remove controls', async () => {
    mocks.rows = [{ id: 'f1', scheme_id: 'plan-1', storage_path: 'school-1/plan-1/a.jpg', file_name: 'page-1.jpg', mime_type: 'image/jpeg', size_bytes: 2000, created_at: '' }];
    render(<TermPlanFiles schoolId="school-1" schemeId="plan-1" canEdit={false} />);
    expect(await screen.findByText(/Page 1 · page-1.jpg/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add photo or PDF/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('the author removes a page by archiving it', async () => {
    mocks.rows = [{ id: 'f1', scheme_id: 'plan-1', storage_path: 'school-1/plan-1/a.jpg', file_name: 'page-1.jpg', mime_type: 'image/jpeg', size_bytes: 2000, created_at: '' }];
    render(<TermPlanFiles schoolId="school-1" schemeId="plan-1" canEdit />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('archive_scheme_of_work_attachment', { p_attachment_id: 'f1' }));
  });
});
