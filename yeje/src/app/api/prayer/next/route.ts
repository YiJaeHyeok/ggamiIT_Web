import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import {
  addDaysIso,
  formatShortMonthDay,
  getOfferingScheduleDates,
  getRosterSlotForDate,
  getUpcomingPrayerDates,
  upcomingSunday,
} from "@/lib/prayer-schedule";

export async function GET(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requestedDate = searchParams.get("date");

  const supabase = await createClient();
  const [prayerRes, offeringRes] = await Promise.all([
    supabase
      .from("prayer_roster")
      .select("id, name, sort_order, is_active, note")
      .eq("roster_type", "prayer")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("prayer_roster")
      .select("id, name, sort_order, is_active, note")
      .eq("roster_type", "offering")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (prayerRes.error) {
    return NextResponse.json({ error: prayerRes.error.message }, { status: 500 });
  }

  const prayerRoster = prayerRes.data ?? [];
  const offeringRoster = offeringRes.data ?? [];

  const serviceDate = upcomingSunday(requestedDate);
  const prayerSlot = getRosterSlotForDate(serviceDate, prayerRoster.length, "prayer");
  const offeringSlot = getRosterSlotForDate(serviceDate, offeringRoster.length, "offering");

  const chosenPrayer =
    prayerRoster.length > 0 && prayerSlot.index >= 0
      ? prayerRoster[prayerSlot.index]
      : null;

  const chosenOffering =
    offeringRoster.length > 0 && offeringSlot.index >= 0
      ? offeringRoster[offeringSlot.index]
      : null;

  const upcoming = chosenPrayer
    ? Array.from({ length: 4 }, (_, i) => {
        const member = prayerRoster[(prayerSlot.index + i) % prayerRoster.length];
        return {
          service_date: addDaysIso(serviceDate, i * 7),
          roster_id: member.id,
          prayer_name: member.name,
          sort_order: member.sort_order,
        };
      })
    : [];

  // Next 2 weeks of representative prayer (D+7, D+14)
  const prayerUpcoming =
    prayerRoster.length > 0
      ? getUpcomingPrayerDates(serviceDate).map((isoDate) => {
          const slot = getRosterSlotForDate(isoDate, prayerRoster.length, "prayer");
          const member = prayerRoster[slot.index];
          return {
            date: isoDate,
            label: formatShortMonthDay(isoDate),
            name: member?.name ?? "",
          };
        })
      : [];

  // Monthly / rollover schedule for offering committee (Day 1..19 vs Day 20..31)
  const offeringSchedule =
    offeringRoster.length > 0
      ? getOfferingScheduleDates(serviceDate).map((isoDate) => {
          const slot = getRosterSlotForDate(isoDate, offeringRoster.length, "offering");
          const member = offeringRoster[slot.index];
          return {
            date: isoDate,
            label: formatShortMonthDay(isoDate),
            name: member?.name ?? "",
          };
        })
      : [];

  return NextResponse.json({
    service_date: serviceDate,
    roster_id: chosenPrayer?.id ?? null,
    prayer_name: chosenPrayer?.name ?? "",
    sort_order: chosenPrayer?.sort_order ?? null,
    status: chosenPrayer ? "scheduled" : "unassigned",
    is_assigned: Boolean(chosenPrayer),
    upcoming,
    offering_roster_id: chosenOffering?.id ?? null,
    offering_name: chosenOffering?.name ?? "",
    prayer_upcoming: prayerUpcoming,
    offering_schedule: offeringSchedule,
  });
}
