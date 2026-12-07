import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManagePrayerSnapshots } from "@/lib/roles";
import { normalizeRosterType } from "@/lib/prayer-schedule";

export async function GET(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManagePrayerSnapshots(profile.role)) {
    return NextResponse.json(
      { error: "스냅샷 백업 확인 및 복구는 관리자 또는 운영팀만 가능합니다." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rosterType = normalizeRosterType(searchParams.get("type"));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prayer_roster_snapshots")
    .select("id, roster_type, action, summary, created_by_name, roster_snapshot, created_at")
    .eq("roster_type", rosterType)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ roster_type: rosterType, snapshots: data ?? [] });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManagePrayerSnapshots(profile.role)) {
    return NextResponse.json(
      { error: "스냅샷 백업 및 복구는 관리자 또는 운영팀만 가능합니다." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const action = body?.action;
    const rosterType = normalizeRosterType(body?.roster_type);
    const supabase = await createClient();

    const { data: currentRoster } = await supabase
      .from("prayer_roster")
      .select("id, name, sort_order, is_active, note, roster_type")
      .eq("roster_type", rosterType)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (action === "manual") {
      const label = rosterType === "offering" ? "헌금위원" : "대표기도";
      const summary =
        typeof body?.summary === "string" && body.summary.trim()
          ? body.summary.trim().slice(0, 120)
          : `${label} 수동 스냅샷 백업 (${(currentRoster ?? []).length}명)`;

      const { data: created, error } = await supabase
        .from("prayer_roster_snapshots")
        .insert({
          roster_type: rosterType,
          action: "manual",
          summary,
          created_by: profile.id,
          created_by_name: profile.display_name || profile.username,
          roster_snapshot: currentRoster ?? [],
        })
        .select("id, roster_type, action, summary, created_by_name, roster_snapshot, created_at")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, snapshot: created }, { status: 201 });
    }

    if (action === "restore") {
      const snapshotId = typeof body?.snapshotId === "string" ? body.snapshotId : "";
      if (!snapshotId) {
        return NextResponse.json({ error: "복구할 스냅샷 ID가 필요합니다." }, { status: 400 });
      }

      const { data: snap, error: snapErr } = await supabase
        .from("prayer_roster_snapshots")
        .select("id, roster_type, summary, roster_snapshot, created_at")
        .eq("id", snapshotId)
        .single();

      if (snapErr || !snap || !Array.isArray(snap.roster_snapshot)) {
        return NextResponse.json({ error: "복구할 스냅샷을 찾을 수 없습니다." }, { status: 404 });
      }

      const snapType = normalizeRosterType(snap.roster_type ?? rosterType);

      const { data: targetCurrentRoster } =
        snapType === rosterType
          ? { data: currentRoster }
          : await supabase
              .from("prayer_roster")
              .select("id, name, sort_order, is_active, note, roster_type")
              .eq("roster_type", snapType)
              .order("sort_order", { ascending: true })
              .order("created_at", { ascending: true });

      // Save pre-restore safety snapshot
      await supabase.from("prayer_roster_snapshots").insert({
        roster_type: snapType,
        action: "restore",
        summary: `복구 직전 자동 백업 (복구 대상: ${snap.summary || snap.id.slice(0, 8)})`,
        created_by: profile.id,
        created_by_name: profile.display_name || profile.username,
        roster_snapshot: targetCurrentRoster ?? [],
      });

      // Replace only this roster_type's rows cleanly with snapshot items
      const existingIds = (targetCurrentRoster ?? []).map((r) => r.id);
      if (existingIds.length > 0) {
        await supabase.from("prayer_roster").delete().in("id", existingIds);
      }

      const items = (
        snap.roster_snapshot as Array<{
          name?: string;
          sort_order?: number;
          is_active?: boolean;
          note?: string;
        }>
      )
        .filter((item) => typeof item?.name === "string" && item.name.trim())
        .map((item, idx) => ({
          roster_type: snapType,
          name: item.name!.trim().slice(0, 60),
          sort_order: idx + 1,
          is_active: item.is_active !== false,
          note: typeof item.note === "string" ? item.note.slice(0, 200) : "",
        }));

      if (items.length > 0) {
        const { error: insErr } = await supabase.from("prayer_roster").insert(items);
        if (insErr) {
          return NextResponse.json({ error: insErr.message }, { status: 500 });
        }
      }

      const { data: restoredRoster } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
        .eq("roster_type", snapType)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return NextResponse.json({ ok: true, roster_type: snapType, roster: restoredRoster ?? [] });
    }

    return NextResponse.json({ error: "지원하지 않는 요청입니다." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "스냅샷 처리 중 오류가 발생했습니다." }, { status: 400 });
  }
}
