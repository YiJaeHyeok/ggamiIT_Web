import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManageSite } from "@/lib/roles";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀만 사진 업로드를 할 수 있습니다." }, { status: 403 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const slot = String(form.get("slot") || "media").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "이미지 파일을 선택해주세요." }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: "JPG, PNG, WebP 이미지만 업로드할 수 있습니다." }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "이미지 크기는 5MB 이하로 올려주세요." }, { status: 400 });
    }

    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${slot}-${Date.now()}.${ext}`;
    const bytes = await file.arrayBuffer();

    const supabase = await createClient();
    const { error } = await supabase.storage
      .from("church-media")
      .upload(path, bytes, { contentType: file.type, upsert: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { data: pub } = supabase.storage.from("church-media").getPublicUrl(path);
    return NextResponse.json({ ok: true, url: pub.publicUrl });
  } catch {
    return NextResponse.json({ error: "이미지 업로드 중 오류가 발생했습니다." }, { status: 400 });
  }
}
