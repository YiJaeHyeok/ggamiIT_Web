"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/auth";

export function InternalNav({ profile }: { profile: UserProfile }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="yeje-internal-nav">
      <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
        <Link href="/" className="yeje-internal-nav-brand">
          <img src="/assets/yeje-logo.png" alt="YEJE 로고" style={{ objectFit: "contain" }} />
          <span>YEJE 예배 관리</span>
        </Link>
        <nav className="yeje-internal-nav-links" aria-label="사역 도구 메뉴">
          <Link
            href="/prayer"
            className={`yeje-internal-nav-link ${pathname.startsWith("/prayer") ? "active" : ""}`}
          >
            대표기도 로테이션
          </Link>
          <Link
            href="/bulletin"
            className={`yeje-internal-nav-link ${pathname.startsWith("/bulletin") ? "active" : ""}`}
          >
            주보 만들기
          </Link>
          <Link
            href="/ppt"
            className={`yeje-internal-nav-link ${pathname.startsWith("/ppt") ? "active" : ""}`}
          >
            예배 PPT 만들기
          </Link>
          {profile.role === "admin" && (
            <Link
              href="/admin"
              className={`yeje-internal-nav-link ${pathname.startsWith("/admin") ? "active" : ""}`}
            >
              사이트 관리
            </Link>
          )}
          <Link href="/" className="yeje-internal-nav-link">
            공식 홈페이지 ↗
          </Link>
        </nav>
      </div>
      <div className="yeje-internal-nav-user">
        <span>
          {profile.display_name} ({profile.role === "admin" ? "관리자" : "사역자"})
        </span>
        <button type="button" onClick={handleLogout} className="yeje-internal-nav-logout">
          로그아웃
        </button>
      </div>
    </header>
  );
}
