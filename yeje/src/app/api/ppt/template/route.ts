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
  const { data } = await supabase.storage
    .from("presentations")
    .list("templates", { limit: 10 });

  const tpl = (data ?? []).find((f) => f.name === "default.pptx");
  return NextResponse.json({
    exists: Boolean(tpl),
    updated_at: tpl?.updated_at ?? null,
    size: tpl?.metadata?.size ?? null,
  });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀만 기본 PPT 템플릿을 교체할 수 있습니다." }, { status: 403 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: ".pptx 파일을 선택해주세요." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".pptx")) {
      return NextResponse.json({ error: ".pptx 형식의 PowerPoint 파일만 업로드할 수 있습니다." }, { status: 400 });
    }
    if (file.size > 48 * 1024 * 1024) {
      return NextResponse.json({ error: "파일 크기는 48MB 이하로 업로드해주세요." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const supabase = await createClient();
    const { error } = await supabase.storage
      .from("presentations")
      .upload("templates/default.pptx", bytes, {
        contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        upsert: true,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, path: "templates/default.pptx", size: file.size });
  } catch {
    return NextResponse.json({ error: "템플릿 업로드 중 오류가 발생했습니다." }, { status: 400 });
  }
}
