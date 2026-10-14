import type { ActivityParticipantProjection, ClearanceBasis } from '../../types/domain';

/** Participation is separate from fee clearance: no financial fields belong here. */
export const ACTIVITY_MEMBERSHIP_ALLOWLIST = [
  'studentId', 'studentName', 'className', 'streamName', 'activityId', 'activityName', 'membershipStatus',
] as const;

export type ActivityMembershipStatus = 'enrolled' | 'withdrawn' | 'suspended';

export interface ActivityMembership {
  studentId: string;
  studentName: string;
  className: string;
  streamName: string | null;
  activityId: string;
  activityName: string;
  membershipStatus: ActivityMembershipStatus;
}

export interface ActivityMembershipSummary {
  id: string;
  schoolId: string;
  academicYearId: string;
  termId: string;
  name: string;
  category: 'sports' | 'arts' | 'academic_club' | 'excursion' | 'special_service';
  capacity: number | null;
  enrolledCount: number;
  status: 'active' | 'completed' | 'cancelled';
}

/** Office-only view; payment/promise/waiver details are preserved for authorised staff. */
export interface ActivityFinanceParticipant extends ActivityParticipantProjection {
  membershipStatus: ActivityMembershipStatus;
  clearanceBasis: ClearanceBasis;
}

export function membershipLabel(status: ActivityMembershipStatus): string {
  return status === 'enrolled' ? 'Enrolled' : status === 'withdrawn' ? 'Withdrawn' : 'Membership paused';
}

export function toActivityMembership(row: {
  student_id: string; student_name: string; class_name: string; stream_name: string | null;
  activity_id: string; activity_name: string; membership_status: ActivityMembershipStatus;
}): ActivityMembership {
  return {
    studentId: row.student_id, studentName: row.student_name, className: row.class_name,
    streamName: row.stream_name, activityId: row.activity_id, activityName: row.activity_name,
    membershipStatus: row.membership_status,
  };
}
