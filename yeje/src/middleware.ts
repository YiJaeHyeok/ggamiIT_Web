import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  LAST_ACTIVITY_COOKIE,
  SESSION_TIMEOUT_MS,
  SESSION_TIMEOUT_SEC,
} from "@/lib/session-timeout";

const PROTECTED_PREFIXES = ["/bulletin", "/prayer", "/ppt", "/admin", "/downloads"];

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  let {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isAuthEndpoint =
    pathname === "/api/auth/login" || pathname === "/api/auth/logout";
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  // Enforce 30-minute idle session timeout for all authenticated accounts
  if (user && !isAuthEndpoint) {
    const rawLast = request.cookies.get(LAST_ACTIVITY_COOKIE)?.value;
    const lastMs = rawLast ? Number(rawLast) : NaN;
    const now = Date.now();
    const isExpired =
      !Number.isFinite(lastMs) || now - lastMs > SESSION_TIMEOUT_MS;

    if (isExpired) {
      await supabase.auth.signOut();
      user = null;

      const applyClearedCookies = (target: NextResponse) => {
        supabaseResponse.cookies.getAll().forEach((c) => {
          target.cookies.set(c.name, c.value, c);
        });
        target.cookies.set(LAST_ACTIVITY_COOKIE, "", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 0,
        });
        return target;
      };

      if (pathname.startsWith("/api/")) {
        return applyClearedCookies(
          NextResponse.json(
            {
              error:
                "30분 동안 활동이 없어 자동 로그아웃되었습니다. 다시 로그인해주세요.",
              code: "session_timeout",
            },
            { status: 401 }
          )
        );
      }

      if (isProtected) {
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = "/login";
        loginUrl.searchParams.set("reason", "timeout");
        loginUrl.searchParams.set("next", pathname);
        return applyClearedCookies(NextResponse.redirect(loginUrl));
      }

      applyClearedCookies(supabaseResponse);
    } else {
      // Sliding window: refresh idle timer on active request
      supabaseResponse.cookies.set(LAST_ACTIVITY_COOKIE, String(now), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: SESSION_TIMEOUT_SEC,
      });
    }
  }

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if ((pathname === "/admin" || pathname.startsWith("/admin/")) && user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") {
      const fallbackUrl = request.nextUrl.clone();
      fallbackUrl.pathname = "/bulletin";
      fallbackUrl.searchParams.set("notice", "admin-only");
      return NextResponse.redirect(fallbackUrl);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|assets/|fonts/|api/bulletin/|api/bible/|api/ppt/).*)",
  ],
};
