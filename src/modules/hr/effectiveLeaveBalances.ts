/**
 * Effective Leave Balances Engine — Native SomaCampus HR
 *
 * Implements:
 * 1. Merging school-wide leave type policies with employee-specific database records
 * 2. Subtracting pending in-flight leave requests from available balance so staff
 *    cannot overdraw their leave quota by submitting concurrent requests
 */

import { LeaveType, LeaveEntitlement, LeaveRequest } from '../../types/domain';

export interface EffectiveLeaveBalanceItem {
  leaveTypeId: string;
  code: string;
  name: string;
  color: string;
  isPaid: boolean;
  entitledDays: number;
  usedDays: number;
  pendingDays: number;
  availableDays: number;
  isDefault: boolean;
}

/** Request overlaps the leave year (cross-year leave counts only that year's span). */
export function requestInLeaveYear(req: LeaveRequest, leaveYear: number): boolean {
  return workingDaysInLeaveYear(req, leaveYear) > 0 || (req.startDate == null);
}

/** Count Mon–Fri, non-holiday dates in [start, end] inclusive. */
function countWorkingSpan(
  startIso: string,
  endIso: string,
  holidaySet: Set<string>,
): number {
  if (!startIso || !endIso || startIso > endIso) return 0;
  let n = 0;
  let d = Date.parse(startIso);
  const end = Date.parse(endIso);
  const day = 86400000;
  while (d <= end) {
    const dateStr = new Date(d).toISOString().slice(0, 10);
    const dow = new Date(d).getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidaySet.has(dateStr)) n += 1;
    d += day;
  }
  return n;
}

/**
 * Working days (Mon–Fri) of the request that fall inside `leaveYear`.
 * Does not scale by calendar proportion — 31 Dec–3 Jan counts 1 + 2, not 3.
 */
export function workingDaysInLeaveYear(
  req: LeaveRequest,
  leaveYear: number,
  holidayDates: string[] = [],
): number {
  const total = Number(req.workingDays || 0);
  const start = req.startDate ? String(req.startDate).slice(0, 10) : null;
  const end = req.endDate ? String(req.endDate).slice(0, 10) : (start ?? null);
  if (!start) return total;
  const holidaySet = new Set(holidayDates);
  const yStart = `${leaveYear}-01-01`;
  const yEnd = `${leaveYear}-12-31`;
  const s = start > yStart ? start : yStart;
  const e = (end ?? start) < yEnd ? (end ?? start) : yEnd;
  const inYear = countWorkingSpan(s, e, holidaySet);
  const full = countWorkingSpan(start, end ?? start, holidaySet);
  if (full <= 0) return 0;
  // Wholly in one year: trust the request's stored workingDays.
  if (full === inYear) return total;
  // Cross-year: exact holiday-adjusted days in this year (never sum above total).
  return Math.min(total, inYear);
}

/**
 * Calculates effective leave balances including pending request deductions.
 * Only requests overlapping the entitlement year reduce this year's balance.
 * If entitlement.usedDays is provided it is authoritative for approved leave
 * (requests are not added again — avoids double-count).
 */
export function buildEffectiveLeaveBalances(
  leaveTypes: LeaveType[],
  entitlements: LeaveEntitlement[] = [],
  pendingRequests: LeaveRequest[] = [],
  leaveYear: number = new Date().getFullYear(),
  holidayDates: string[] = []
): EffectiveLeaveBalanceItem[] {
  return leaveTypes.map((type) => {
    const explicit = entitlements.find((e) => e.leaveTypeId === type.id);
    const entitledDays = explicit
      ? Number(explicit.entitledDays)
      : Number(type.defaultEntitlementDays || 0);

    const approvedDays = pendingRequests
      .filter((req) => req.leaveTypeId === type.id && req.status === 'approved')
      .reduce((sum, req) => sum + workingDaysInLeaveYear(req, leaveYear, holidayDates), 0);

    // Avoid double-counting: take the larger of the entitlement rollup and
    // this year's approved requests (stale usedDays=0 still picks up approved).
    const usedDays = Math.max(Number(explicit?.usedDays ?? 0), approvedDays);

    // Sum working days of any pending requests for this leave type
    const pendingDays = pendingRequests
      .filter((req) => req.leaveTypeId === type.id && req.status === 'pending')
      .reduce((sum, req) => sum + workingDaysInLeaveYear(req, leaveYear, holidayDates), 0);

    const availableDays = Math.max(0, entitledDays - usedDays - pendingDays);

    return {
      leaveTypeId: type.id,
      code: type.code,
      name: type.name,
      color: type.color || '#1e40af',
      isPaid: type.isPaid,
      entitledDays,
      usedDays,
      pendingDays,
      availableDays,
      isDefault: !explicit,
    };
  });
}
