import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManageSite } from "@/lib/roles";

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("bulletin_defaults")
    .select("data, updated_at")
    .eq("id", 1)
    .maybeSingle();

  return NextResponse.json({ data: row?.data ?? {}, updated_at: row?.updated_at ?? null });
}

export async function PUT(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀만 기본 템플릿을 수정할 수 있습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const payload = body?.data ?? body;
    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ error: "올바른 설정 객체가 필요합니다." }, { status: 400 });
    }

    const supabase = await createClient();
    const { error } = await supabase.from("bulletin_defaults").upsert(
      {
        id: 1,
        data: payload,
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, data: payload });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}
