/**
 * Anchor-based Sunday rotation schedule utilities for YEJE Representative Prayer.
 * Anchor: 2026-12-06 -> sort_order index 0 (1. 이종성 장로).
 */

export const ANCHOR_SUNDAY = "2026-12-06";

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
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
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = parseUtcDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatKoreanDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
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
  rosterLength: number
): { serviceDate: string; weekDiff: number; index: number } {
  const serviceDate = upcomingSunday(targetDateStr);
  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const weekDiff = Math.round(
    (parseUtcDate(serviceDate).getTime() - parseUtcDate(ANCHOR_SUNDAY).getTime()) /
      msPerWeek
  );
  if (rosterLength <= 0) {
    return { serviceDate, weekDiff, index: -1 };
  }
  const index = ((weekDiff % rosterLength) + rosterLength) % rosterLength;
  return { serviceDate, weekDiff, index };
}

export interface RosterRowDateInfo {
  isoDate: string;
  label: string;
  badge: "done" | "today" | "next" | null;
}

/**
 * Computes each roster row's scheduled Sunday date for the current active cycle.
 */
export function computeRosterRowDates(
  rosterLength: number,
  todayStr?: string
): RosterRowDateInfo[] {
  if (rosterLength <= 0) return [];
  const today = todayStr || todayIsoKL();
  const nextSun = upcomingSunday(today);
  const msPerWeek = 7 * 24 * 60 * 60 * 1000;
  const weeksFromAnchor = Math.round(
    (parseUtcDate(nextSun).getTime() - parseUtcDate(ANCHOR_SUNDAY).getTime()) /
      msPerWeek
  );
  const cycleOffset =
    weeksFromAnchor >= 0 ? Math.floor(weeksFromAnchor / rosterLength) : 0;

  // Next upcoming Sunday AFTER today (if today is 2026-12-06 Sunday, next week is 2026-12-13)
  const nextUpcomingAfterToday =
    nextSun === today ? addDaysIso(nextSun, 7) : nextSun;

  return Array.from({ length: rosterLength }, (_, idx) => {
    const isoDate = addDaysIso(
      ANCHOR_SUNDAY,
      (cycleOffset * rosterLength + idx) * 7
    );
    let badge: "done" | "today" | "next" | null = null;
    if (isoDate < today) badge = "done";
    else if (isoDate === today) badge = "today";
    else if (isoDate === nextUpcomingAfterToday) badge = "next";

    return {
      isoDate,
      label: formatKoreanDate(isoDate),
      badge,
    };
  });
}
