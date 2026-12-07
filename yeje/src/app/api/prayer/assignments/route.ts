import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";

const VALID_STATUSES = new Set(["scheduled", "completed", "swapped", "skipped"]);

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prayer_assignments")
    .select("id, service_date, roster_id, prayer_name, status, note, created_at, updated_at")
    .order("service_date", { ascending: false })
    .limit(52);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ assignments: data ?? [] });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const serviceDate = typeof body?.service_date === "string" ? body.service_date.trim() : "";
    const prayerName = typeof body?.prayer_name === "string" ? body.prayer_name.trim() : "";
    const rosterId = typeof body?.roster_id === "string" && body.roster_id ? body.roster_id : null;
    const status = VALID_STATUSES.has(body?.status) ? body.status : "scheduled";
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 300) : "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) || !prayerName) {
      return NextResponse.json({ error: "예배 날짜와 대표기도 이름이 필요합니다." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("prayer_assignments")
      .upsert(
        {
          service_date: serviceDate,
          roster_id: rosterId,
          prayer_name: prayerName.slice(0, 60),
          status,
          note,
          updated_by: profile.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "service_date" }
      )
      .select("id, service_date, roster_id, prayer_name, status, note, created_at, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ assignment: data });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}
