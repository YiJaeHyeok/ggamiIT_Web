import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { isValidRole } from "@/lib/roles";

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "관리자만 계정 목록을 볼 수 있습니다." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, role, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ accounts: data ?? [], currentUserId: profile.id });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "관리자만 계정을 생성할 수 있습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const displayName = typeof body?.display_name === "string" ? body.display_name.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const role = isValidRole(body?.role) ? body.role : "viewer";

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_create_account", {
      p_username: username,
      p_display_name: displayName || username,
      p_password: password,
      p_role: role,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, account: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "계정 생성 요청이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "관리자만 계정 정보를 수정할 수 있습니다." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const userId = typeof body?.id === "string" ? body.id : "";
    if (!userId) {
      return NextResponse.json({ error: "대상 계정 ID가 필요합니다." }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_update_account", {
      p_user_id: userId,
      p_display_name: typeof body?.display_name === "string" ? body.display_name : null,
      p_role: isValidRole(body?.role) ? body.role : null,
      p_new_password: typeof body?.new_password === "string" && body.new_password ? body.new_password : null,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, account: data });
  } catch {
    return NextResponse.json({ error: "계정 수정 요청이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (profile.role !== "admin") {
    return NextResponse.json({ error: "관리자만 계정을 삭제할 수 있습니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "삭제할 계정 ID가 필요합니다." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_delete_account", {
    p_user_id: id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, result: data });
}
