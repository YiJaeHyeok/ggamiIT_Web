"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import "@/styles/studio-theme.css";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const isTimedOut = searchParams.get("reason") === "timeout";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "로그인에 실패했습니다.");
        setLoading(false);
        return;
      }
      const role = json.profile?.role;
      const safeNext =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : null;
      if (safeNext && !(role !== "admin" && safeNext.startsWith("/admin"))) {
        router.push(safeNext);
      } else {
        router.push(role === "admin" ? "/admin" : "/bulletin");
      }
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해주세요.");
      setLoading(false);
    }
  }

  return (
    <div
      className="yeje-studio-theme"
      style={{
        minHeight: "100svh",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <div
        className="studio-card"
        style={{
          width: "100%",
          maxWidth: 410,
          padding: "32px 28px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
          <img
            src="/assets/yeje-logo.png"
            alt="YEJE 로고"
            style={{ width: 42, height: 42, objectFit: "contain" }}
          />
          <div>
            <h1 className="studio-title" style={{ fontSize: 19 }}>
              YEJE 예배 관리 로그인
            </h1>
            <p className="studio-subtitle" style={{ marginTop: 3 }}>
              관리자 및 사역자 전용 공간입니다.
            </p>
          </div>
        </div>

        {isTimedOut && (
          <div
            role="status"
            style={{
              marginBottom: 16,
              padding: "10px 13px",
              borderRadius: 10,
              background: "rgba(241, 218, 179, 0.14)",
              border: "1px solid rgba(241, 218, 179, 0.42)",
              color: "#f1dab3",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            30분 동안 활동이 없어 보안을 위해 자동 로그아웃되었습니다. 다시 로그인해 주세요.
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
          <div className="studio-field">
            <label htmlFor="login-username">아이디</label>
            <input
              id="login-username"
              className="studio-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="아이디 입력"
              autoComplete="username"
              required
            />
          </div>

          <div className="studio-field">
            <label htmlFor="login-password">비밀번호</label>
            <input
              id="login-password"
              className="studio-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호 입력"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div role="alert" className="studio-alert-err">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="studio-btn studio-btn-primary"
            style={{ width: "100%", minHeight: 44, fontSize: 14.5, marginTop: 4 }}
          >
            {loading ? "로그인 중..." : "로그인"}
          </button>
        </form>

        <div style={{ marginTop: 20, textAlign: "center" }}>
          <Link
            href="/"
            style={{ fontSize: 13, color: "var(--muted)", textDecoration: "none" }}
          >
            ← YEJE 교회 공식 홈페이지로 돌아가기
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
