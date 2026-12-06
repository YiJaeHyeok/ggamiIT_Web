import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prayer_roster")
    .select("id, name, sort_order, is_active, note, created_at, updated_at")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ roster: data ?? [] });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  try {
    const body = await request.json();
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

    const nowIso = new Date().toISOString();

    // Normalize existing rows and shift items at >= targetPos down by +1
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
      .insert({ name, note, sort_order: targetPos, is_active: true })
      .select("id, name, sort_order, is_active, note, created_at, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: updatedRoster } = await supabase
      .from("prayer_roster")
      .select("id, name, sort_order, is_active, note, created_at, updated_at")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    return NextResponse.json({ member: data, roster: updatedRoster ?? [] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const supabase = await createClient();

    // 1:1 Swap two members' sort_order atomically
    if (Array.isArray(body?.swap) && body.swap.length === 2) {
      const [idA, idB] = body.swap.map(String);
      if (!idA || !idB || idA === idB) {
        return NextResponse.json({ error: "서로 다른 두 명을 선택해주세요." }, { status: 400 });
      }
      const { data: pair, error: pairErr } = await supabase
        .from("prayer_roster")
        .select("id, sort_order")
        .in("id", [idA, idB]);

      if (pairErr || !pair || pair.length !== 2) {
        return NextResponse.json({ error: "교체할 두 명단을 찾을 수 없습니다." }, { status: 404 });
      }

      const rowA = pair.find((r) => r.id === idA)!;
      const rowB = pair.find((r) => r.id === idB)!;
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
        .select("id, name, sort_order, is_active, note, created_at, updated_at")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return NextResponse.json({ ok: true, roster: updatedRoster ?? [] });
    }

    // Batch reorder
    if (Array.isArray(body?.order)) {
      for (let i = 0; i < body.order.length; i++) {
        const id = body.order[i];
        if (typeof id === "string") {
          await supabase
            .from("prayer_roster")
            .update({ sort_order: i + 1, updated_at: new Date().toISOString() })
            .eq("id", id);
        }
      }
      const { data } = await supabase
        .from("prayer_roster")
        .select("id, name, sort_order, is_active, note, created_at, updated_at")
        .order("sort_order", { ascending: true });
      return NextResponse.json({ roster: data ?? [] });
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
      .select("id, name, sort_order, is_active, note, created_at, updated_at")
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

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "삭제할 대상 ID가 필요합니다." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("prayer_roster").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Re-compact sort_order 1..N after deletion so positions stay contiguous
  const { data: remaining } = await supabase
    .from("prayer_roster")
    .select("id, sort_order")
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

  return NextResponse.json({ ok: true });
}
