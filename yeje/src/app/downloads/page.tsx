import type { Metadata } from "next";
import { getCurrentUserProfile } from "@/lib/auth";
import { DownloadsClient } from "@/components/DownloadsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "YEJE Utility Tool v2.3.0 다운로드 | YEJE 교회",
  description:
    "YEJE 교회 예배 준비용 Windows 유틸리티(YEJE Utility Tool v2.3.0) 다운로드 페이지. 유튜브 MP4/MP3 일괄 다운로드, 개역개정 성경 조회, 열린 PowerPoint 바로 Export 지원.",
  openGraph: {
    title: "YEJE Utility Tool v2.3.0 다운로드 | YEJE 교회",
    description:
      "Windows 10/11 64-bit 무설치 포터블 ZIP 다운로드 및 SHA-256 무결성 검증 안내.",
    url: "https://yeje-church.vercel.app/downloads",
  },
};

export default async function DownloadsPage() {
  const profile = await getCurrentUserProfile();
  return <DownloadsClient profile={profile} />;
}
