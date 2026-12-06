"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { UserProfile } from "@/lib/auth";
import {
  LAST_ACTIVITY_STORAGE_KEY,
  SESSION_TIMEOUT_MS,
} from "@/lib/session-timeout";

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
  const [remainingMin, setRemainingMin] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastServerPingRef = useRef<number>(Date.now());
  const loggingOutRef = useRef<boolean>(false);

  const performLogout = useCallback(
    async (isTimeout: boolean) => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      try {
        localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {
        // ignore network errors during logout
      }
      if (isTimeout) {
        router.push(`/login?reason=timeout&next=${encodeURIComponent(pathname)}`);
      } else {
        router.push("/");
      }
      router.refresh();
    },
    [pathname, router]
  );

  useEffect(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    lastServerPingRef.current = now;
    try {
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
    } catch {
      // ignore
    }

    let lastRecorded = now;
    const recordActivity = () => {
      const ts = Date.now();
      if (ts - lastRecorded < 15_000) return;
      lastRecorded = ts;
      lastActivityRef.current = ts;
      setRemainingMin(null);
      try {
        localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts));
      } catch {
        // ignore
      }
      // Keep server-side sliding cookie alive every 5 minutes while user is active
      if (ts - lastServerPingRef.current >= 5 * 60 * 1000) {
        lastServerPingRef.current = ts;
        fetch("/api/auth/me", { method: "GET" }).catch(() => {});
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === LAST_ACTIVITY_STORAGE_KEY && e.newValue) {
        const parsed = Number(e.newValue);
        if (Number.isFinite(parsed) && parsed > lastActivityRef.current) {
          lastActivityRef.current = parsed;
          setRemainingMin(null);
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "click",
    ];
    events.forEach((ev) => window.addEventListener(ev, recordActivity, { passive: true }));
    window.addEventListener("storage", onStorage);

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remainMs = SESSION_TIMEOUT_MS - elapsed;
      if (remainMs <= 0) {
        performLogout(true);
      } else if (remainMs <= 5 * 60 * 1000) {
        setRemainingMin(Math.max(1, Math.ceil(remainMs / 60_000)));
      } else {
        setRemainingMin(null);
      }
    }, 10_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, recordActivity));
      window.removeEventListener("storage", onStorage);
      window.clearInterval(interval);
    };
  }, [performLogout]);

  async function handleLogout() {
    await performLogout(false);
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
            href="/downloads"
            onClick={() => setMenuOpen(false)}
            className={`yeje-internal-nav-link ${pathname.startsWith("/downloads") ? "active" : ""}`}
          >
            유틸리티 다운로드
          </Link>
          <Link
            href="/"
            onClick={() => setMenuOpen(false)}
            className="yeje-internal-nav-link"
          >
            공식 홈페이지 ↗
          </Link>
        </nav>

        <div className="yeje-internal-nav-user">
          {remainingMin !== null && (
            <span
              className="studio-badge studio-badge-cream"
              title="활동이 없으면 자동으로 로그아웃됩니다"
            >
              {remainingMin}분 후 자동 로그아웃
            </span>
          )}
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
