import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canAccessWorshipStudio } from "@/lib/roles";

export async function GET(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canAccessWorshipStudio(profile.role)) {
    return NextResponse.json({ error: "PPT/주보 접근 권한이 없습니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year");
  const status = searchParams.get("status");

  const supabase = await createClient();
  let query = supabase
    .from("bulletins")
    .select(
      "id, service_date, status, style, payload, pdf_path, pptx_path, last_editor_name, finalized_at, created_at, updated_at"
    )
    .order("service_date", { ascending: false })
    .limit(104);

  if (year && /^\d{4}$/.test(year)) {
    query = query.gte("service_date", `${year}-01-01`).lte("service_date", `${year}-12-31`);
  }
  if (status === "finalized" || status === "draft") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ bulletins: data ?? [] });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canAccessWorshipStudio(profile.role)) {
    return NextResponse.json({ error: "PPT/주보 접근 권한이 없습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const serviceDate = typeof body?.service_date === "string" ? body.service_date.trim() : "";
    const payload = body?.payload;
    const requestedStatus = body?.status === "finalized" ? "finalized" : "draft";
    const lastEditorName =
      typeof body?.last_editor_name === "string"
        ? body.last_editor_name.trim().slice(0, 60)
        : "";
    const style =
      typeof payload?.layout?.style === "string" ? payload.layout.style : "default";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) || !payload || typeof payload !== "object") {
      return NextResponse.json({ error: "예배 날짜와 주보 데이터가 필요합니다." }, { status: 400 });
    }

    if (requestedStatus === "finalized" && !canAccessWorshipStudio(profile.role)) {
      return NextResponse.json(
        { error: "최종 확정은 관리자 또는 운영팀만 가능합니다." },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const rowData: Record<string, unknown> = {
      service_date: serviceDate,
      status: requestedStatus,
      style,
      payload,
      last_editor_name: lastEditorName || profile.display_name || profile.username,
      updated_by: profile.id,
      created_by: profile.id,
      updated_at: nowIso,
    };
    if (requestedStatus === "finalized") {
      rowData.finalized_at = nowIso;
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bulletins")
      .upsert(rowData, { onConflict: "service_date" })
      .select(
        "id, service_date, status, style, payload, pdf_path, pptx_path, last_editor_name, finalized_at, created_at, updated_at"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Clear stale PPT slide_overrides so /ppt always reflects the latest saved/finalized bulletin
    if (data?.id) {
      await supabase.from("slide_overrides").delete().eq("bulletin_id", data.id);
    }

    return NextResponse.json({ bulletin: data }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}
