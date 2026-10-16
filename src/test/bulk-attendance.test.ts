import { describe, it, expect, vi, beforeEach } from 'vitest';
const { rpc, from, fanOut } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), fanOut: vi.fn() }));
vi.mock('../lib/supabase', () => ({ supabase: { from, rpc } }));
vi.mock('../modules/notifications/notificationFanout', () => ({ fanOutAttendanceRecord: fanOut }));
import { teacherService } from '../modules/teacher/teacherService';
const school = '22222222-2222-2222-2222-222222222222';
const cls = '33333333-3333-3333-3333-333333333333';
const teacher = '55555555-5555-5555-5555-555555555555';
const pupil = '77777777-7777-7777-7777-777777777771';
const args = () => ({ schoolId: school, classId: cls, date: '2026-10-13', classTeacherId: teacher, recordedByTeacherId: teacher,
  records: [{ studentId: pupil, status: 'absent' as const, remarks: 'Medical appointment', correctionReason: 'Office confirmed' }] });
const saved = { id: '88888888-8888-8888-8888-888888888888', school_id: school, class_id: cls, stream_id: null, date: '2026-10-13', class_teacher_id: teacher,
  recorded_by_teacher_id: teacher, total_students: 1, present_count: 0, absent_count: 1, late_count: 0, excused_count: 0, recorded_at: '2026-10-13T08:00:00Z', created_at: '2026-10-13T08:00:00Z' };
beforeEach(() => { vi.clearAllMocks(); rpc.mockResolvedValue({ data: saved, error: null }); fanOut.mockResolvedValue({}); });
describe('Atomic whole-class morning register', () => {
  it('sends a real identity and complete register to one server transaction, then notifies', async () => {
    const result = await teacherService.recordDailyAttendance(args());
    expect(rpc).toHaveBeenCalledWith('record_daily_class_attendance_atomic', {
      p_school_id: school, p_class_id: cls, p_stream_id: null, p_date: '2026-10-13', p_class_teacher_id: teacher, p_recorded_by_teacher_id: teacher,
      p_records: [{ student_id: pupil, status: 'absent', remarks: 'Medical appointment', correction_reason: 'Office confirmed' }],
    });
    expect(from).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: saved.id, totalStudents: 1, absentCount: 1, updatedAt: saved.recorded_at });
    expect(fanOut).toHaveBeenCalledTimes(1);
  });
  it('a denied pupil write rejects the whole save and never notifies', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'Pupil is not enrolled for the register date' } });
    await expect(teacherService.recordDailyAttendance(args())).rejects.toThrow('Pupil is not enrolled');
    expect(fanOut).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
  it('does not report a saved register if the RPC returns no session', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(teacherService.recordDailyAttendance(args())).rejects.toThrow(/confirmed register/i);
    expect(fanOut).not.toHaveBeenCalled();
  });
  it('rejects synthetic staff IDs without calling the database', async () => {
    await expect(teacherService.recordDailyAttendance({ ...args(), recordedByTeacherId: 'teacher-sarah' })).rejects.toThrow(/staff identity/i);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('rejects empty and duplicate rosters without calling the database', async () => {
    await expect(teacherService.recordDailyAttendance({ ...args(), records: [] })).rejects.toThrow(/pupils/i);
    await expect(teacherService.recordDailyAttendance({ ...args(), records: [...args().records, ...args().records] })).rejects.toThrow(/duplicate/i);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('notification delivery failure cannot undo a confirmed register', async () => {
    fanOut.mockRejectedValue(new Error('Notification offline'));
    await expect(teacherService.recordDailyAttendance(args())).resolves.toMatchObject({ id: saved.id });
  });
});
