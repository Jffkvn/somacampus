import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { rpc, from } }));
import { activityService } from '../modules/activities/activityService';
import { toParentActivityProjection } from '../modules/parent/parentService';

const membership = {
  student_id: 'pupil-1', student_name: 'Amina', class_name: 'Year 3', stream_name: 'Blue',
  activity_id: 'club-1', activity_name: 'Football', membership_status: 'enrolled',
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: [membership], error: null });
});

describe('membership-only activity reads', () => {
  it('uses the authenticated class-scoped RPC instead of reading school-wide clearance tables', async () => {
    const rows = await activityService.getRosterForTeacher('club-1', 'school-1');
    expect(rpc).toHaveBeenCalledWith('get_activity_memberships', {
      p_school_id: 'school-1', p_activity_id: 'club-1', p_student_id: null, p_term_id: null,
      p_scope: 'class',
    });
    expect(from).not.toHaveBeenCalled();
    expect(rows).toEqual([{
      studentId: 'pupil-1', studentName: 'Amina', className: 'Year 3', streamName: 'Blue',
      activityId: 'club-1', activityName: 'Football', membershipStatus: 'enrolled',
    }]);
  });

  it('does not leak finance fields even if an RPC response contains extra columns', async () => {
    rpc.mockResolvedValue({ data: [{ ...membership, basis: 'promise_to_pay', operational_note: 'Private commitment', charge_id: 'charge-1' }], error: null });
    const rows = await activityService.getRosterForTeacher('club-1', 'school-1');
    expect(JSON.stringify(rows)).not.toMatch(/promise|commitment|basis|clearance|charge|operational/i);
  });

  it('keeps an empty scope empty without a fallback roster', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await activityService.getRosterForTeacher('club-1', 'school-1')).toEqual([]);
  });

  it('shows a query failure honestly instead of demo pupils', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(activityService.getRosterForTeacher('club-1', 'school-1')).rejects.toThrow('permission denied');
  });

  it('blocks a read when the school is missing', async () => {
    await expect(activityService.getRosterForTeacher('club-1', '')).rejects.toThrow(/school/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('parent participation projection contains membership only, with no financial approval note', () => {
    const projection = toParentActivityProjection({
      studentId: 'pupil-1', studentName: 'Amina', className: 'Year 3', streamName: 'Blue',
      activityId: 'club-1', activityName: 'Football', membershipStatus: 'enrolled',
      status: 'cleared', basis: 'promise_to_pay', operationalNote: 'Private commitment',
    } as any);
    expect(projection).toEqual({
      studentId: 'pupil-1', studentName: 'Amina', className: 'Year 3', streamName: 'Blue',
      activityId: 'club-1', activityName: 'Football', membershipStatus: 'enrolled',
    });
  });
});
