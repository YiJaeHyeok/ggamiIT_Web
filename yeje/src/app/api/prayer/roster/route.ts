import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile, type UserProfile } from "@/lib/auth";
import { canEditPrayerRoster } from "@/lib/roles";
import { normalizeRosterType, type RosterType } from "@/lib/prayer-schedule";

async function saveAutoSnapshot(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profile: UserProfile,
  rosterType: RosterType,
  action: string,
  summary: string
) {
  try {
    const { data: current } = await supabase
      .from("prayer_roster")
      .select("id, name, sort_order, is_active, note, roster_type")
      .eq("roster_type", rosterType)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (!current || current.length === 0) return;
    await supabase.from("prayer_roster_snapshots").insert({
      roster_type: rosterType,
      action,
      summary: summary.slice(0, 140),
      created_by: profile.id,
      created_by_name: profile.display_name || profile.username,
      roster_snapshot: current,
    });
  } catch {
    // non-fatal snapshot error
  }
}

export async function GET(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rosterType = normalizeRosterType(searchParams.get("type"));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prayer_roster")
    .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
    .eq("roster_type", rosterType)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ roster_type: rosterType, roster: data ?? [] });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canEditPrayerRoster(profile.role)) {
    return NextResponse.json(
      { error: "조회 전용 권한입니다. 명단을 수정할 수 없습니다." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const rosterType = normalizeRosterType(body?.roster_type);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 200) : "";
    const rawPos = body?.position;

    if (!name || name.length > 60) {
      return NextResponse.json({ error: "이름을 1~60자 이내로 입력해주세요." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: existingList } = await supabase
      .from("prayer_roster")
      .select("id, sort_order")
      .eq("roster_type", rosterType)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    const list = existingList ?? [];
    const maxPos = list.length + 1;
    let targetPos = maxPos;

    if (rawPos !== undefined && rawPos !== null && rawPos !== "") {
      const parsed = Number(rawPos);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return NextResponse.json({ error: "순번은 1 이상의 정수로 입력해주세요." }, { status: 400 });
      }
      targetPos = Math.min(parsed, maxPos);
    }

    await saveAutoSnapshot(
      supabase,
      profile,
      rosterType,
      "add",
      `명단 추가 전 백업 (${targetPos}번: ${name})`
    );

    const nowIso = new Date().toISOString();
    if (targetPos <= list.length) {
      await Promise.all(
        list.map((row, idx) => {
          const desiredOrder = idx + 1 >= targetPos ? idx + 2 : idx + 1;
          if (row.sort_order === desiredOrder) return Promise.resolve();
          return supabase
            .from("prayer_roster")
            .update({ sort_order: desiredOrder, updated_at: nowIso })
            .eq("id", row.id);
        })
      );
    }

    const { data, error } = await supabase
      .from("prayer_roster")
      .insert({
        roster_type: rosterType,
        name,
        note,
        sort_order: targetPos,
        is_active: true,
      })
      .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: updatedRoster } = await supabase
      .from("prayer_roster")
      .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
      .eq("roster_type", rosterType)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    return NextResponse.json(
      { roster_type: rosterType, member: data, roster: updatedRoster ?? [] },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canEditPrayerRoster(profile.role)) {
    return NextResponse.json(
      { error: "조회 전용 권한입니다. 순번을 변경할 수 없습니다." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const rosterType = normalizeRosterType(body?.roster_type);
    const supabase = await createClient();

    // Manual move: move a specific member to a target 1-based position (shifting others)
    if (body?.move && typeof body.move === "object") {
      const targetId = String(body.move.id || "");
      const toPos = Number(body.move.toPosition);
      if (!targetId || !Number.isInteger(toPos) || toPos < 1) {
        return NextResponse.json({ error: "이동할 대상과 올바른 순번을 입력해주세요." }, { status: 400 });
      }

      const { data: currentList, error: listErr } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order")
        .eq("roster_type", rosterType)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (listErr || !currentList || currentList.length === 0) {
        return NextResponse.json({ error: "명단을 불러오지 못했습니다." }, { status: 500 });
      }

      const fromIdx = currentList.findIndex((r) => r.id === targetId);
      if (fromIdx < 0) {
        return NextResponse.json({ error: "이동할 대상을 찾을 수 없습니다." }, { status: 404 });
      }

      const clampedToIdx = Math.min(Math.max(toPos - 1, 0), currentList.length - 1);
      const movedMember = currentList[fromIdx];

      await saveAutoSnapshot(
        supabase,
        profile,
        rosterType,
        "move",
        `수동 순서 변경 전 백업 (${movedMember.name}: ${fromIdx + 1}번 → ${clampedToIdx + 1}번)`
      );

      const reordered = [...currentList];
      const [item] = reordered.splice(fromIdx, 1);
      reordered.splice(clampedToIdx, 0, item);

      const nowIso = new Date().toISOString();
      await Promise.all(
        reordered.map((row, idx) => {
          const desired = idx + 1;
          if (row.sort_order === desired) return Promise.resolve();
          return supabase
            .from("prayer_roster")
            .update({ sort_order: desired, updated_at: nowIso })
            .eq("id", row.id);
        })
      );

      const { data: updatedRoster } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
        .eq("roster_type", rosterType)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return NextResponse.json({
        ok: true,
        roster_type: rosterType,
        roster: updatedRoster ?? [],
        fromPosition: fromIdx + 1,
        toPosition: clampedToIdx + 1,
      });
    }

    // 1:1 Swap two members' sort_order atomically
    if (Array.isArray(body?.swap) && body.swap.length === 2) {
      const [idA, idB] = body.swap.map(String);
      if (!idA || !idB || idA === idB) {
        return NextResponse.json({ error: "서로 다른 두 명을 선택해주세요." }, { status: 400 });
      }
      const { data: pair, error: pairErr } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order, roster_type")
        .eq("roster_type", rosterType)
        .in("id", [idA, idB]);

      if (pairErr || !pair || pair.length !== 2) {
        return NextResponse.json({ error: "교체할 두 명단을 찾을 수 없습니다." }, { status: 404 });
      }

      const rowA = pair.find((r) => r.id === idA)!;
      const rowB = pair.find((r) => r.id === idB)!;

      await saveAutoSnapshot(
        supabase,
        profile,
        rosterType,
        "swap",
        `순번 교체 전 백업 (${rowA.name} ↔ ${rowB.name})`
      );

      const nowIso = new Date().toISOString();
      await Promise.all([
        supabase
          .from("prayer_roster")
          .update({ sort_order: rowB.sort_order, updated_at: nowIso })
          .eq("id", idA),
        supabase
          .from("prayer_roster")
          .update({ sort_order: rowA.sort_order, updated_at: nowIso })
          .eq("id", idB),
      ]);

      const { data: updatedRoster } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
        .eq("roster_type", rosterType)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return NextResponse.json({ ok: true, roster_type: rosterType, roster: updatedRoster ?? [] });
    }

    // Batch reorder
    if (Array.isArray(body?.order)) {
      await saveAutoSnapshot(supabase, profile, rosterType, "move", "전체 순서 변경 전 백업");
      const nowIso = new Date().toISOString();
      await Promise.all(
        body.order.map((id: unknown, idx: number) => {
          if (typeof id !== "string") return Promise.resolve();
          return supabase
            .from("prayer_roster")
            .update({ sort_order: idx + 1, updated_at: nowIso })
            .eq("id", id)
            .eq("roster_type", rosterType);
        })
      );
      const { data } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
        .eq("roster_type", rosterType)
        .order("sort_order", { ascending: true });
      return NextResponse.json({ roster_type: rosterType, roster: data ?? [] });
    }

    // Single update
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "대상 ID가 필요합니다." }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim().slice(0, 60);
    }
    if (typeof body.is_active === "boolean") {
      updates.is_active = body.is_active;
    }
    if (typeof body.note === "string") {
      updates.note = body.note.trim().slice(0, 200);
    }

    const { data, error } = await supabase
      .from("prayer_roster")
      .update(updates)
      .eq("id", id)
      .select("id, name, sort_order, is_active, note, roster_type, created_at, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ member: data });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canEditPrayerRoster(profile.role)) {
    return NextResponse.json(
      { error: "조회 전용 권한입니다. 명단을 삭제할 수 없습니다." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "삭제할 대상 ID가 필요합니다." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: targetRow } = await supabase
    .from("prayer_roster")
    .select("name, roster_type")
    .eq("id", id)
    .maybeSingle();

  const rosterType = normalizeRosterType(
    targetRow?.roster_type ?? searchParams.get("type")
  );

  await saveAutoSnapshot(
    supabase,
    profile,
    rosterType,
    "delete",
    `명단 삭제 전 백업 (${targetRow?.name || id.slice(0, 8)})`
  );

  const { error } = await supabase.from("prayer_roster").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data: remaining } = await supabase
    .from("prayer_roster")
    .select("id, sort_order")
    .eq("roster_type", rosterType)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (remaining && remaining.length > 0) {
    const nowIso = new Date().toISOString();
    await Promise.all(
      remaining.map((row, idx) => {
        const desired = idx + 1;
        if (row.sort_order === desired) return Promise.resolve();
        return supabase
          .from("prayer_roster")
          .update({ sort_order: desired, updated_at: nowIso })
          .eq("id", row.id);
      })
    );
  }

  return NextResponse.json({ ok: true, roster_type: rosterType });
}
