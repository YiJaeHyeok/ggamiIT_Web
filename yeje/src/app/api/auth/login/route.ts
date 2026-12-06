import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveLoginEmail, toSupabasePassword } from "@/lib/auth";
import { LAST_ACTIVITY_COOKIE, SESSION_TIMEOUT_SEC } from "@/lib/session-timeout";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const email = resolveLoginEmail(username);
    if (!email || !password) {
      return NextResponse.json(
        { error: "아이디 또는 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: toSupabasePassword(password),
    });

    if (error || !data.user) {
      return NextResponse.json(
        { error: "아이디 또는 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, username, display_name, role")
      .eq("id", data.user.id)
      .single();

    const res = NextResponse.json({
      ok: true,
      profile: profile ?? {
        id: data.user.id,
        username,
        display_name: username,
        role: username === "admin" ? "admin" : "staff",
      },
    });
    res.cookies.set(LAST_ACTIVITY_COOKIE, String(Date.now()), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TIMEOUT_SEC,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "로그인 처리 중 오류가 발생했습니다." },
      { status: 400 }
    );
  }
}
