import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManageSite } from "@/lib/roles";

const ALLOWED_STATUS = new Set(["new", "in_progress", "done"]);

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀 권한이 필요합니다." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select("id, category, name, contact, message, status, admin_note, created_at, updated_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const list = data ?? [];
  const unreadCount = list.filter((item) => item.status === "new").length;
  return NextResponse.json({ inquiries: list, unreadCount });
}

export async function PATCH(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀 권한이 필요합니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "문의 ID가 필요합니다." }, { status: 400 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body?.status === "string" && ALLOWED_STATUS.has(body.status)) {
      updates.status = body.status;
    }
    if (typeof body?.admin_note === "string") {
      updates.admin_note = body.admin_note.trim().slice(0, 1000);
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("inquiries")
      .update(updates)
      .eq("id", id)
      .select("id, category, name, contact, message, status, admin_note, created_at, updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, inquiry: data });
  } catch {
    return NextResponse.json({ error: "잘못된 요청 형식입니다." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀 권한이 필요합니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ error: "삭제할 문의 ID가 필요합니다." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.from("inquiries").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
