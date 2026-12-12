import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canAccessWorshipStudio } from "@/lib/roles";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canAccessWorshipStudio(profile.role)) {
    return NextResponse.json({ error: "PPT/주보 접근 권한이 없습니다." }, { status: 403 });
  }
  const { id } = await context.params;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bulletins")
    .select(
      "id, service_date, status, style, payload, pdf_path, pptx_path, last_editor_name, finalized_at, created_at, updated_at"
    )
    .eq("id", id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "주보를 찾을 수 없습니다." }, { status: 404 });
  }

  let pdfUrl: string | null = null;
  if (data.pdf_path) {
    const { data: signed } = await supabase.storage
      .from("bulletins")
      .createSignedUrl(data.pdf_path, 3600);
    pdfUrl = signed?.signedUrl ?? null;
  }

  return NextResponse.json({ bulletin: data, pdfUrl });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canAccessWorshipStudio(profile.role)) {
    return NextResponse.json({ error: "PPT/주보 접근 권한이 없습니다." }, { status: 403 });
  }
  const { id } = await context.params;

  try {
    const body = await request.json();
    const updates: Record<string, unknown> = {
      updated_by: profile.id,
      updated_at: new Date().toISOString(),
    };

    if (body?.status === "finalized" || body?.status === "draft") {
      if (!canAccessWorshipStudio(profile.role)) {
        return NextResponse.json(
          { error: "상태 변경(확정/해제)은 관리자 또는 운영팀만 가능합니다." },
          { status: 403 }
        );
      }
      updates.status = body.status;
      if (body.status === "finalized") {
        updates.finalized_at = new Date().toISOString();
      }
    }

    if (typeof body?.last_editor_name === "string" && body.last_editor_name.trim()) {
      updates.last_editor_name = body.last_editor_name.trim().slice(0, 60);
    }

    if (body?.payload && typeof body.payload === "object") {
      updates.payload = body.payload;
      if (typeof body.payload?.layout?.style === "string") {
        updates.style = body.payload.layout.style;
      }
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bulletins")
      .update(updates)
      .eq("id", id)
      .select(
        "id, service_date, status, style, payload, pdf_path, pptx_path, last_editor_name, finalized_at, created_at, updated_at"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Clear stale PPT slide_overrides when bulletin content or finalized status changes
    if (data?.id && (body?.payload || body?.status === "finalized")) {
      await supabase.from("slide_overrides").delete().eq("bulletin_id", data.id);
    }

    return NextResponse.json({ bulletin: data });
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canAccessWorshipStudio(profile.role)) {
    return NextResponse.json({ error: "PPT/주보 접근 권한이 없습니다." }, { status: 403 });
  }
  if (!canAccessWorshipStudio(profile.role)) {
    return NextResponse.json({ error: "주보 삭제는 관리자 또는 운영팀만 가능합니다." }, { status: 403 });
  }

  const { id } = await context.params;
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("bulletins")
    .select("pdf_path")
    .eq("id", id)
    .maybeSingle();

  if (existing?.pdf_path) {
    await supabase.storage.from("bulletins").remove([existing.pdf_path]);
  }

  const { error } = await supabase.from("bulletins").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
