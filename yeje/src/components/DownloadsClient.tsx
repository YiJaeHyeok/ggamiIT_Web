"use client";

import { useState } from "react";
import Link from "next/link";
import type { UserProfile } from "@/lib/auth";
import { InternalNav } from "@/components/InternalNav";
import "@/styles/studio-theme.css";

export const RELEASE_INFO = {
  appName: "YEJE Utility Tool",
  version: "v2.3.0",
  platform: "Windows 10 / 11 (64-bit · 무설치 포터블)",
  fileName: "YEJE-Utility-Tool-Windows-v2.3.0.zip",
  zipSizeLabel: "92.03 MB",
  extractedSizeLabel: "약 232.5 MB",
  sha256: "262d1ad867ea9c899c94fc9025a2f17e7fafa1c1e6dc132c5d80ca8b06e813f8",
  downloadUrl:
    "https://psmd8be5wsbzvllj.public.blob.vercel-storage.com/releases/v2.3.0/YEJE-Utility-Tool-Windows-v2.3.0.zip",
  checksumsUrl:
    "https://psmd8be5wsbzvllj.public.blob.vercel-storage.com/releases/v2.3.0/SHA256SUMS.txt",
};

const FEATURES = [
  {
    badge: "YouTube",
    title: "유튜브 MP4 / MP3 검색 및 일괄 다운로드",
    desc: "예배 영상·찬양 음원을 바로 검색하고 원하는 형식(MP4 / MP3)으로 여러 건을 한 번에 다운로드할 수 있습니다.",
  },
  {
    badge: "Bible",
    title: "개역개정 성경 본문 조회 및 복사",
    desc: "장·절 입력만으로 개역개정 성경 본문을 빠르게 조회하고 클립보드로 즉시 복사해 주보나 자료에 활용할 수 있습니다.",
  },
  {
    badge: "PowerPoint",
    title: "열린 예배 PowerPoint 바로 Export",
    desc: "유튜브 MP4는 검은 배경 전체 화면 영상으로 삽입하고, 성경 본문은 예배 템플릿 슬라이드를 복제해 자동으로 분할 배치합니다.",
  },
  {
    badge: "Diagnostics",
    title: "성경 조회 오류 진단 & 자동 문의 접수",
    desc: "성경 조회 오류 발생 시 원인을 자동 진단해 동의 기반으로 문의를 접수할 수 있으며, 상시 '진단 리포트 보내기'를 지원합니다.",
  },
];

const GUIDE_STEPS = [
  {
    step: "1",
    title: "ZIP 파일 전체 압축 해제",
    desc: "다운로드한 YEJE-Utility-Tool-Windows-v2.3.0.zip 파일의 전체를 먼저 압축 해제해 주세요. 실행 파일과 _internal 폴더가 함께 있어야 정상 동작합니다.",
  },
  {
    step: "2",
    title: "YEJE Utility Tool.exe 실행",
    desc: "압축을 푼 YEJE Utility Tool 폴더 안의 YEJE Utility Tool.exe 파일을 더블 클릭해 실행합니다. 별도 설치 과정은 필요하지 않습니다.",
  },
  {
    step: "3",
    title: "Windows SmartScreen 안내 시 실행 허용",
    desc: "최초 실행 시 'Windows의 PC 보호' 경고 창이 나타나면 [추가 정보]를 누른 뒤 [실행] 버튼을 클릭해 실행해 주세요.",
  },
  {
    step: "4",
    title: "PowerPoint 바로 Export 사용 시",
    desc: "대상 예배 PPT 파일을 PowerPoint에서 먼저 열어 둔 상태로 Export를 실행하고, 완료 후 PowerPoint에서 직접 저장(Ctrl+S)해 주세요.",
  },
];

export function DownloadsClient({ profile }: { profile: UserProfile | null }) {
  const [copiedHash, setCopiedHash] = useState(false);

  async function handleCopyHash() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(RELEASE_INFO.sha256);
      } else {
        const ta = document.createElement("textarea");
        ta.value = RELEASE_INFO.sha256;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      setCopiedHash(false);
    }
  }

  return (
    <div className="yeje-studio-theme" style={{ minHeight: "100svh" }}>
      {profile ? (
        <InternalNav profile={profile} />
      ) : (
        <header className="yeje-internal-nav">
          <div className="yeje-internal-nav-bar">
            <Link href="/" className="yeje-internal-nav-brand">
              <img
                src="/assets/yeje-logo.png"
                alt="YEJE 로고"
                style={{ objectFit: "contain" }}
              />
              <span>YEJE 교회</span>
            </Link>
            <nav
              className="yeje-internal-nav-links"
              aria-label="페이지 이동"
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <Link href="/" className="yeje-internal-nav-link">
                공식 홈페이지 ↗
              </Link>
              <Link href="/login" className="yeje-internal-nav-link">
                사역자 로그인
              </Link>
            </nav>
          </div>
        </header>
      )}

      <main className="studio-container-narrow" style={{ maxWidth: 920, width: "min(920px, calc(100% - clamp(24px, 6vw, 72px)))" }}>
        {/* Hero Download Card */}
        <section className="studio-card" aria-labelledby="download-hero-title">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            <span className="studio-badge studio-badge-cream">
              최신 버전 {RELEASE_INFO.version}
            </span>
            <span className="studio-badge studio-badge-green">무설치 포터블</span>
            <span className="studio-badge studio-badge-muted">
              Windows 10 / 11 · 64-bit
            </span>
          </div>

          <h1
            id="download-hero-title"
            className="studio-title"
            style={{ fontSize: "clamp(22px, 3vw, 28px)", letterSpacing: "-0.01em" }}
          >
            {RELEASE_INFO.appName} {RELEASE_INFO.version}
          </h1>
          <p
            className="studio-subtitle"
            style={{ fontSize: 14, lineHeight: 1.6, marginTop: 8 }}
          >
            YEJE 교회 예배 준비를 위한 Windows 데스크톱 유틸리티입니다. 유튜브 영상·음원
            일괄 다운로드, 개역개정 성경 본문 조회, 열린 예배 PowerPoint 바로 Export를 한
            프로그램에서 빠르게 처리할 수 있습니다.
          </p>

          {/* Primary Download Actions */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 10,
              marginTop: 22,
            }}
          >
            <a
              href={RELEASE_INFO.downloadUrl}
              download={RELEASE_INFO.fileName}
              className="studio-btn studio-btn-primary"
              style={{
                minHeight: 46,
                padding: "0 22px",
                fontSize: 15,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span>⬇ Windows용 다운로드 (.zip)</span>
              <span style={{ opacity: 0.78, fontSize: 13, fontWeight: 600 }}>
                {RELEASE_INFO.zipSizeLabel}
              </span>
            </a>

            <a
              href={RELEASE_INFO.checksumsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="studio-btn"
              style={{
                minHeight: 46,
                padding: "0 16px",
                fontSize: 13.5,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              SHA256SUMS.txt ↗
            </a>
          </div>

          {/* Package Metadata */}
          <div
            className="studio-subcard"
            style={{
              marginTop: 20,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>파일명</div>
              <div
                style={{
                  fontSize: 13,
                  color: "var(--ink)",
                  fontWeight: 600,
                  marginTop: 3,
                  wordBreak: "break-all",
                }}
              >
                {RELEASE_INFO.fileName}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>파일 크기</div>
              <div style={{ fontSize: 13, color: "var(--ink)", fontWeight: 600, marginTop: 3 }}>
                {RELEASE_INFO.zipSizeLabel}{" "}
                <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 12 }}>
                  (해제 후 {RELEASE_INFO.extractedSizeLabel})
                </span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--muted)" }}>지원 운영체제</div>
              <div style={{ fontSize: 13, color: "var(--ink)", fontWeight: 600, marginTop: 3 }}>
                {RELEASE_INFO.platform}
              </div>
            </div>
          </div>

          {/* SHA-256 Verification Box */}
          <div
            className="studio-subcard"
            style={{
              marginTop: 12,
              display: "grid",
              gap: 8,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--accent, #f1dab3)" }}>
                SHA-256 체크섬 (무결성 검증)
              </span>
              <button
                type="button"
                onClick={handleCopyHash}
                className={`studio-btn studio-btn-sm ${copiedHash ? "studio-btn-success" : ""}`}
                style={{ minHeight: 32 }}
              >
                {copiedHash ? "복사됨 ✓" : "SHA-256 복사"}
              </button>
            </div>
            <code
              style={{
                display: "block",
                padding: "9px 12px",
                borderRadius: 8,
                background: "rgba(10, 9, 8, 0.55)",
                border: "1px solid rgba(244, 233, 214, 0.14)",
                color: "#f6e7cc",
                fontSize: 12.5,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
                wordBreak: "break-all",
                lineHeight: 1.5,
              }}
            >
              {RELEASE_INFO.sha256}
            </code>
            <p style={{ margin: 0, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
              PowerShell 검증 명령:{" "}
              <code style={{ color: "#e8dfd5" }}>
                Get-FileHash .\{RELEASE_INFO.fileName} -Algorithm SHA256
              </code>
            </p>
          </div>
        </section>

        {/* Key Features Section */}
        <section
          className="studio-card"
          style={{ marginTop: 18 }}
          aria-labelledby="download-features-title"
        >
          <h2 id="download-features-title" className="studio-title" style={{ fontSize: 18 }}>
            v2.3.0 주요 기능
          </h2>
          <p className="studio-subtitle">
            예배 준비와 PPT 제작에 필요한 기능을 한곳에 모았습니다.
          </p>

          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 12,
            }}
          >
            {FEATURES.map((item) => (
              <div
                key={item.title}
                className="studio-subcard"
                style={{ display: "grid", gap: 6, alignContent: "start" }}
              >
                <div>
                  <span className="studio-badge studio-badge-cream">{item.badge}</span>
                </div>
                <h3
                  style={{
                    margin: "4px 0 0",
                    fontSize: 14.5,
                    fontWeight: 700,
                    color: "var(--ink)",
                    lineHeight: 1.4,
                  }}
                >
                  {item.title}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: "var(--muted)",
                    lineHeight: 1.6,
                  }}
                >
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Installation & Execution Guide */}
        <section
          className="studio-card"
          style={{ marginTop: 18 }}
          aria-labelledby="download-guide-title"
        >
          <h2 id="download-guide-title" className="studio-title" style={{ fontSize: 18 }}>
            설치 및 실행 안내
          </h2>
          <p className="studio-subtitle">
            압축 해제 후 바로 실행할 수 있으며, 아래 순서를 따라 사용해 주세요.
          </p>

          <ol
            style={{
              listStyle: "none",
              padding: 0,
              margin: "16px 0 0",
              display: "grid",
              gap: 10,
            }}
          >
            {GUIDE_STEPS.map((item) => (
              <li
                key={item.step}
                className="studio-subcard"
                style={{
                  display: "grid",
                  gridTemplateColumns: "32px 1fr",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <span className="prayer-num" style={{ marginTop: 2 }}>
                  {item.step}
                </span>
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: "var(--ink)",
                      lineHeight: 1.4,
                    }}
                  >
                    {item.title}
                  </div>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: 13,
                      color: "var(--muted)",
                      lineHeight: 1.6,
                    }}
                  >
                    {item.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div
            style={{
              marginTop: 16,
              padding: "11px 14px",
              borderRadius: 10,
              background: "rgba(241, 218, 179, 0.1)",
              border: "1px solid rgba(241, 218, 179, 0.28)",
              color: "#efe3cf",
              fontSize: 12.5,
              lineHeight: 1.6,
            }}
          >
            <strong>안내:</strong> ZIP 파일 안에서 바로 실행하거나{" "}
            <code>YEJE Utility Tool.exe</code>만 따로 꺼내어 실행하면{" "}
            <code>_internal</code> 구성 요소를 찾지 못해 실행되지 않습니다. 반드시 전체 압축을
            해제한 폴더에서 실행해 주세요.
          </div>
        </section>

        <div style={{ marginTop: 20, textAlign: "center" }}>
          <Link
            href="/"
            style={{ fontSize: 13, color: "var(--muted)", textDecoration: "none" }}
          >
            ← YEJE 교회 공식 홈페이지로 돌아가기
          </Link>
        </div>
      </main>
    </div>
  );
}
