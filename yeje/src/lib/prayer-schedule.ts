/**
 * Anchor-based Sunday rotation schedule utilities for YEJE Representative Prayer & Offering Committee.
 * Prayer Anchor:   2026-12-06 -> sort_order index 0 (1. 이종성 장로).
 * Offering Anchor: 2026-11-29 -> 2026-12-13 is weekDiff=2 -> sort_order index 2 (3. 최효영집사).
 *   Verification (8 members):
 *   2026-12-13 -> 3번 최효영집사 | 2026-12-20 -> 4번 최주희집사 | 2026-12-27 -> 5번 김민정집사
 *   2027-01-03 -> 6번 이주리집사 | 2027-01-10 -> 7번 이승희집사 | 2027-01-17 -> 8번 장수지집사
 *   2027-01-24 -> 1번 유경미집사 | 2027-01-31 -> 2번 오은주집사
 */

export type RosterType = "prayer" | "offering";

export const ANCHOR_SUNDAY = "2026-12-06";
export const OFFERING_ANCHOR_SUNDAY = "2026-11-29";

export function normalizeRosterType(raw: unknown): RosterType {
  return raw === "offering" ? "offering" : "prayer";
}

export function getAnchorForType(rosterType: RosterType = "prayer"): string {
  return rosterType === "offering" ? OFFERING_ANCHOR_SUNDAY : ANCHOR_SUNDAY;
}

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function todayIsoKL(): string {
  const nowUtc = new Date();
  const kl = new Date(nowUtc.getTime() + 8 * 60 * 60 * 1000);
  return new Date(
    Date.UTC(kl.getUTCFullYear(), kl.getUTCMonth(), kl.getUTCDate())
  )
    .toISOString()
    .slice(0, 10);
}

/**
 * Returns Sunday itself if baseDate is Sunday, or the upcoming Sunday if Mon~Sat.
 * Example: 2026-12-07 (Mon) -> 2026-12-13 (Sun).
 */
export function upcomingSunday(baseDateStr?: string | null): string {
  const base =
    baseDateStr && /^\d{4}-\d{2}-\d{2}$/.test(baseDateStr)
      ? baseDateStr
      : todayIsoKL();
  const d = parseUtcDate(base);
  const weekday = d.getUTCDay(); // 0 = Sunday
  const addDays = (7 - weekday) % 7;
  d.setUTCDate(d.getUTCDate() + addDays);
  return toIsoDate(d);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = parseUtcDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

export function formatKoreanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

export function formatShortMonthDay(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number);
  return `${m}/${d}`;
}

export function formatKstTimestamp(isoString?: string | null): string {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(dt);
  return `${parts} KST`;
}

export function getRosterSlotForDate(
  targetDateStr: string | null | undefined,
  rosterLength: number,
  rosterType: RosterType = "prayer"
): { serviceDate: string; weekDiff: number; index: number } {
  const serviceDate = upcomingSunday(targetDateStr);
  const anchor = getAnchorForType(rosterType);
  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const weekDiff = Math.round(
    (parseUtcDate(serviceDate).getTime() - parseUtcDate(anchor).getTime()) /
      msPerWeek
  );
  if (rosterLength <= 0) {
    return { serviceDate, weekDiff, index: -1 };
  }
  const index = ((weekDiff % rosterLength) + rosterLength) % rosterLength;
  return { serviceDate, weekDiff, index };
}

/**
 * Returns Sunday ISO dates for the Offering Committee monthly bulletin block:
 * - Day 1..19: all Sundays of that month (1st..last day).
 * - Day 20..31: all Sundays from 20th..end of month + first 3 Sundays of next month.
 */
export function getOfferingScheduleDates(serviceDateIso: string): string[] {
  const base = parseUtcDate(serviceDateIso);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth(); // 0-based
  const day = base.getUTCDate();

  const sundaysInRange = (startDate: Date, endDate: Date): string[] => {
    const out: string[] = [];
    const cur = new Date(startDate.getTime());
    const offset = (7 - cur.getUTCDay()) % 7;
    cur.setUTCDate(cur.getUTCDate() + offset);
    while (cur.getTime() <= endDate.getTime()) {
      out.push(toIsoDate(cur));
      cur.setUTCDate(cur.getUTCDate() + 7);
    }
    return out;
  };

  const monthEnd = new Date(Date.UTC(year, month + 1, 0));

  if (day <= 19) {
    const monthStart = new Date(Date.UTC(year, month, 1));
    return sundaysInRange(monthStart, monthEnd);
  }

  const from20th = new Date(Date.UTC(year, month, 20));
  const currentRest = sundaysInRange(from20th, monthEnd);

  const nextMonthStart = new Date(Date.UTC(year, month + 1, 1));
  const nextMonthEnd = new Date(Date.UTC(year, month + 2, 0));
  const nextMonthSundays = sundaysInRange(nextMonthStart, nextMonthEnd).slice(0, 3);

  return [...currentRest, ...nextMonthSundays];
}

/**
 * Returns the next 2 upcoming Sunday dates after serviceDateIso (D+7, D+14).
 */
export function getUpcomingPrayerDates(serviceDateIso: string): string[] {
  return [addDaysIso(serviceDateIso, 7), addDaysIso(serviceDateIso, 14)];
}

/**
 * Monthly rotation Sunday rule for the bulletin 3-column table:
 * - Given Sunday D:
 *   - If (D + 7 days) is in the SAME month as D -> return all Sundays (1st..last day) of D's month.
 *   - If (D + 7 days) is in the NEXT month (= D is the last Sunday of its month, e.g. 2026-12-27)
 *     -> return all Sundays (1st..last day) of the NEXT month (e.g. 2027-01: 1/3, 1/10, 1/17, 1/24, 1/31).
 */
export function getMonthlyRotationSundays(serviceDateIso: string): {
  year: number;
  month: number;
  monthLabel: string;
  dates: string[];
} {
  const sundayIso = upcomingSunday(serviceDateIso);
  const base = parseUtcDate(sundayIso);
  const nextWeek = parseUtcDate(addDaysIso(sundayIso, 7));

  const targetDate = nextWeek.getUTCMonth() !== base.getUTCMonth() ? nextWeek : base;
  const targetYear = targetDate.getUTCFullYear();
  const targetMonthIndex = targetDate.getUTCMonth(); // 0-based
  const targetMonth = targetMonthIndex + 1;

  const monthStart = new Date(Date.UTC(targetYear, targetMonthIndex, 1));
  const monthEnd = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0));

  const dates: string[] = [];
  const cur = new Date(monthStart.getTime());
  const offset = (7 - cur.getUTCDay()) % 7;
  cur.setUTCDate(cur.getUTCDate() + offset);
  while (cur.getTime() <= monthEnd.getTime()) {
    dates.push(toIsoDate(cur));
    cur.setUTCDate(cur.getUTCDate() + 7);
  }

  return {
    year: targetYear,
    month: targetMonth,
    monthLabel: `${targetMonth}월`,
    dates,
  };
}

export interface RollingRosterRow {
  rosterIdx: number;
  originalNumber: number;
  isoDate: string;
  label: string;
  badge: "today" | "next" | null;
}

/**
 * Computes rolling display order starting from the upcoming Sunday (inclusive of today if Sunday).
 * Passed Sundays rotate to the bottom while keeping their original 1-based roster number.
 */
export function computeRollingRosterSchedule(
  rosterLength: number,
  todayStr?: string,
  rosterType: RosterType = "prayer"
): RollingRosterRow[] {
  if (rosterLength <= 0) return [];
  const today = todayStr || todayIsoKL();
  const nextSun = upcomingSunday(today);
  const { index: startIdx } = getRosterSlotForDate(nextSun, rosterLength, rosterType);
  if (startIdx < 0) return [];

  const isTodaySunday = nextSun === today;

  return Array.from({ length: rosterLength }, (_, k) => {
    const rosterIdx = (startIdx + k) % rosterLength;
    const isoDate = addDaysIso(nextSun, k * 7);
    let badge: "today" | "next" | null = null;
    if (isoDate === today) {
      badge = "today";
    } else if ((!isTodaySunday && k === 0) || (isTodaySunday && k === 1)) {
      badge = "next";
    }
    return {
      rosterIdx,
      originalNumber: rosterIdx + 1,
      isoDate,
      label: formatKoreanDate(isoDate),
      badge,
    };
  });
}
