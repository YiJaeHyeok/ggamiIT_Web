import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManageSite } from "@/lib/roles";
import { getSiteSettings } from "@/lib/site-data";
import core from "@/lib/yeje-core.js";

export async function GET() {
  const data = await getSiteSettings();
  return NextResponse.json({ data });
}

export async function PUT(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀만 사이트 설정을 변경할 수 있습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const normalized = core.normalizeChurchData(body?.data ?? body);

    const supabase = await createClient();
    const { error } = await supabase.from("site_settings").upsert(
      {
        id: 1,
        active_theme: normalized.activeTheme,
        data: normalized,
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, data: normalized });
  } catch {
    return NextResponse.json({ error: "설정 저장 중 오류가 발생했습니다." }, { status: 400 });
  }
}
