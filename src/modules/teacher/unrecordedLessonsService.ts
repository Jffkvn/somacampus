import { supabase } from '@/lib/supabase';

/** A timetabled lesson from the last week that has no lesson record yet. */
export interface UnrecordedLesson { entryId: string; classId: string; className: string; subjectName: string; date: string; startTime: string }

/** Lessons can be recorded up to this many days late (the server enforces the same limit). */
export const LATE_RECORDING_DAYS = 7;

const isoWeekday = (date: string) => { const d = new Date(`${date}T00:00:00Z`).getUTCDay(); return d === 0 ? 7 : d; };
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * The teacher's timetabled lessons of the last 7 days (not today) that were not
 * recorded, within the timetable's term. School holidays are not known here, so
 * a lesson that did not happen may be listed; the teacher can ignore it. Days
 * before a lesson was added to the timetable are not listed.
 */
export const unrecordedLessonsService = {
  async getUnrecorded(schoolId: string, teacherId: string, today: string): Promise<UnrecordedLesson[]> {
    if (!schoolId || !teacherId) return [];
    const from = addDays(today, -LATE_RECORDING_DAYS);
    const [entries, recorded] = await Promise.all([
      supabase.from('timetable_entries')
        .select('id, class_id, day_of_week, start_time, created_at, classes(name), subjects(name), timetables!inner(school_id, status, is_active, terms(start_date, end_date))')
        .eq('teacher_id', teacherId).eq('timetables.school_id', schoolId).eq('timetables.status', 'published'),
      supabase.from('lessons').select('timetable_entry_id, lesson_date')
        .eq('teacher_id', teacherId).eq('school_id', schoolId).gte('lesson_date', from).lt('lesson_date', today),
    ]);
    if (entries.error) throw new Error(`Could not load your timetable: ${entries.error.message}`);
    if (recorded.error) throw new Error(`Could not load your recorded lessons: ${recorded.error.message}`);
    return findUnrecordedLessons(entries.data ?? [], recorded.data ?? [], today);
  },
};

/** Build the same seven-day reminders from already loaded, authenticated rows. */
export function findUnrecordedLessons(entries: any[], recorded: any[], today: string): UnrecordedLesson[] {
    const done = new Set(recorded.map((r) => `${r.timetable_entry_id}:${r.lesson_date}`));
    const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
    const missing: UnrecordedLesson[] = [];
    for (let back = 1; back <= LATE_RECORDING_DAYS; back++) {
      const date = addDays(today, -back);
      const weekday = isoWeekday(date);
      for (const e of entries as any[]) {
        const tt = one(e.timetables) as { is_active?: boolean; terms?: unknown } | null;
        const term = one(tt?.terms as any) as { start_date?: string; end_date?: string } | null;
        if (e.day_of_week !== weekday || tt?.is_active === false) continue;
        if (!term?.start_date || date < term.start_date || (term.end_date && date > term.end_date)) continue;
        if (done.has(`${e.id}:${date}`)) continue;
        // A lesson cannot have been missed before it was put on the timetable.
        if (e.created_at && date < String(e.created_at).slice(0, 10)) continue;
        missing.push({ entryId: e.id, classId: e.class_id, className: (one(e.classes) as any)?.name ?? 'Class',
          subjectName: (one(e.subjects) as any)?.name ?? 'Lesson', date, startTime: String(e.start_time ?? '').slice(0, 5) });
      }
    }
    return missing.sort((a, b) => b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime));
}
