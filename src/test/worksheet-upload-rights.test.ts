import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const upload = vi.fn();
vi.mock('../lib/supabase', () => ({ supabase: { storage: { from: () => ({ upload }) } } }));

import { teachingFileService } from '../modules/teaching/teachingFileService';

describe('uploaded worksheets need sharing rights (Twinkl and similar licences)', () => {
  it('refuses before uploading anything when the teacher has not confirmed', async () => {
    const file = new File(['x'], 'sheet.pdf', { type: 'application/pdf' });
    await expect(teachingFileService.addWorksheetFile({ schoolId: 's', authorName: 'T', title: 'Counting', level: 'Kindergarten', subject: '', file, rightsConfirmed: false }))
      .rejects.toThrow(/written permission/);
    expect(upload).not.toHaveBeenCalled();
  });
  it('tells kindergarten teachers to print paid-site sheets from the website, and records the confirmation', () => {
    const page = readFileSync(resolve(__dirname, '../modules/teaching/WorksheetsPage.tsx'), 'utf8');
    expect(page).toMatch(/Twinkl or other paid websites cannot be stored or shared here/);
    expect(page).toMatch(/!uploadRights\}/);
    expect(readFileSync(resolve(__dirname, '../modules/teaching/teachingFileService.ts'), 'utf8')).toMatch(/'sharing-rights-confirmed'/);
  });
});
