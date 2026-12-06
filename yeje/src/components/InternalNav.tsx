"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/auth";

export function formatUserLabel(profile: UserProfile): string {
  const roleLabel = profile.role === "admin" ? "관리자" : "사역자";
  const name = (profile.display_name || profile.username || "").trim();
  if (!name || name === roleLabel) return roleLabel;
  return `${name} (${roleLabel})`;
}

export function InternalNav({ profile }: { profile: UserProfile }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  const userLabel = formatUserLabel(profile);

  return (
    <header className="yeje-internal-nav">
      <div className="yeje-internal-nav-bar">
        <Link href="/" className="yeje-internal-nav-brand">
          <img
            src="/assets/yeje-logo.png"
            alt="YEJE 로고"
            style={{ objectFit: "contain" }}
          />
          <span>YEJE 예배 관리</span>
        </Link>

        <button
          type="button"
          className="yeje-internal-nav-toggle"
          aria-expanded={menuOpen}
          aria-controls="yeje-internal-drawer"
          aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? "✕ 닫기" : "☰ 메뉴"}
        </button>
      </div>

      <div
        id="yeje-internal-drawer"
        className={`yeje-internal-nav-drawer ${menuOpen ? "is-open" : ""}`}
      >
        <nav className="yeje-internal-nav-links" aria-label="사역 도구 메뉴">
          <Link
            href="/prayer"
            onClick={() => setMenuOpen(false)}
            className={`yeje-internal-nav-link ${pathname.startsWith("/prayer") ? "active" : ""}`}
          >
            대표기도 로테이션
          </Link>
          <Link
            href="/bulletin"
            onClick={() => setMenuOpen(false)}
            className={`yeje-internal-nav-link ${pathname.startsWith("/bulletin") ? "active" : ""}`}
          >
            주보 만들기
          </Link>
          <Link
            href="/ppt"
            onClick={() => setMenuOpen(false)}
            className={`yeje-internal-nav-link ${pathname.startsWith("/ppt") ? "active" : ""}`}
          >
            예배 PPT 만들기
          </Link>
          {profile.role === "admin" && (
            <Link
              href="/admin"
              onClick={() => setMenuOpen(false)}
              className={`yeje-internal-nav-link ${pathname.startsWith("/admin") ? "active" : ""}`}
            >
              사이트 관리
            </Link>
          )}
          <Link
            href="/"
            onClick={() => setMenuOpen(false)}
            className="yeje-internal-nav-link"
          >
            공식 홈페이지 ↗
          </Link>
        </nav>

        <div className="yeje-internal-nav-user">
          <span>{userLabel}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="yeje-internal-nav-logout"
          >
            로그아웃
          </button>
        </div>
      </div>
    </header>
  );
}
