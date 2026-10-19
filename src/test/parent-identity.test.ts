import { describe, it, expect, vi, afterEach } from 'vitest';

const { mockRpc } = vi.hoisted(() => ({ mockRpc: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc: mockRpc } }));

import { resolveMyChildIds } from '../modules/auth/parentIdentity';

// School scoping, the guardian link and the active-enrolment rule are enforced inside
// public.current_guardian_student_ids_for_school (proved in the database); these tests pin
// the client contract around it.
afterEach(() => {
  vi.clearAllMocks();
});

describe('resolveMyChildIds (Phase 8A Task 2)', () => {
  it('(a) guardian with 2 children in the same school -> both ids', async () => {
    mockRpc.mockResolvedValue({ data: ['stu-1', 'stu-2'], error: null });
    const ids = await resolveMyChildIds('school-A');
    expect([...ids].sort()).toEqual(['stu-1', 'stu-2']);
  });

  it('(b) no guardian link -> [] (fail-closed)', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await expect(resolveMyChildIds('school-A')).resolves.toEqual([]);
  });

  it('(c) asks the database for this school only', async () => {
    mockRpc.mockResolvedValue({ data: ['stu-1'], error: null });
    await expect(resolveMyChildIds('school-A')).resolves.toEqual(['stu-1']);
    expect(mockRpc).toHaveBeenCalledWith('current_guardian_student_ids_for_school', { p_school_id: 'school-A' });
  });

  it('(d) DB error throws (never silent [])', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'denied' } });
    await expect(resolveMyChildIds('school-A')).rejects.toBeTruthy();
  });

  it('(e) repeated or empty ids are dropped', async () => {
    mockRpc.mockResolvedValue({ data: ['stu-1', 'stu-1', null, ''], error: null });
    await expect(resolveMyChildIds('school-A')).resolves.toEqual(['stu-1']);
  });

  it('requires a schoolId (mirrors resolveMyEmployeeId error convention)', async () => {
    await expect(resolveMyChildIds('')).rejects.toThrow('requires a schoolId');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('no signed-in user -> [] (the database returns no rows; fail-closed)', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    await expect(resolveMyChildIds('school-A')).resolves.toEqual([]);
  });
});
