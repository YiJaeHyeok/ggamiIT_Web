import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth";
import { DownloadsClient } from "@/components/DownloadsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "YEJE Utility Tool v2.3.0 다운로드 | YEJE 교회",
  description:
    "YEJE 교회 사역자·관리자 전용 Windows 유틸리티(YEJE Utility Tool v2.3.0) 다운로드 페이지.",
  robots: { index: false, follow: false },
};

export default async function DownloadsPage() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect("/login?next=/downloads");
  }
  return <DownloadsClient profile={profile} />;
}
