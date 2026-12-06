import { UnavailabilityEntry } from '../core/services/unavailability.service';

/** free: nobody is unavailable · partial: some are, below the threshold · blocked: threshold reached */
export type DayStatus = 'free' | 'partial' | 'blocked';

/**
 * Groups unavailabilities by day, keeping only current members:
 * people removed from the group may still have entries stored.
 */
export function unavailableMembersByDay(
  entries: UnavailabilityEntry[],
  memberIds: string[],
): Map<string, string[]> {
  const members = new Set(memberIds);
  const byDay = new Map<string, string[]>();
  for (const { userId, dateStr } of entries) {
    if (!members.has(userId)) {
      continue;
    }
    const ids = byDay.get(dateStr) ?? [];
    if (!ids.includes(userId)) {
      ids.push(userId);
    }
    byDay.set(dateStr, ids);
  }
  return byDay;
}

export function dayStatus(unavailableCount: number, threshold: number): DayStatus {
  if (unavailableCount === 0) {
    return 'free';
  }
  return unavailableCount >= threshold ? 'blocked' : 'partial';
}
