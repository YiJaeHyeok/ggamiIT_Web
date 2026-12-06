import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { addDaysIso, getRosterSlotForDate } from "@/lib/prayer-schedule";

export async function GET(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requestedDate = searchParams.get("date");

  const supabase = await createClient();
  const { data: roster, error } = await supabase
    .from("prayer_roster")
    .select("id, name, sort_order, is_active, note")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const activeRoster = roster ?? [];
  const { serviceDate, index } = getRosterSlotForDate(
    requestedDate,
    activeRoster.length
  );

  if (activeRoster.length === 0 || index < 0) {
    return NextResponse.json({
      service_date: serviceDate,
      roster_id: null,
      prayer_name: "",
      sort_order: null,
      status: "unassigned",
      is_assigned: false,
      upcoming: [],
    });
  }

  const chosen = activeRoster[index];
  const upcoming = Array.from({ length: 4 }, (_, i) => {
    const member = activeRoster[(index + i) % activeRoster.length];
    return {
      service_date: addDaysIso(serviceDate, i * 7),
      roster_id: member.id,
      prayer_name: member.name,
      sort_order: member.sort_order,
    };
  });

  return NextResponse.json({
    service_date: serviceDate,
    roster_id: chosen.id,
    prayer_name: chosen.name,
    sort_order: chosen.sort_order,
    status: "scheduled",
    is_assigned: true,
    upcoming,
  });
}
