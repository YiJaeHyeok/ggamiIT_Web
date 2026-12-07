import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth";
import { canAccessWorshipStudio } from "@/lib/roles";
import { InternalNav } from "@/components/InternalNav";
import { WorshipSubTabs } from "@/components/WorshipSubTabs";
import { PptStudio } from "@/components/PptStudio";

export const metadata: Metadata = {
  title: "예배 PPT 만들기 | YEJE 예배 관리",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PptPage() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect("/login?next=/ppt");
  }
  if (!canAccessWorshipStudio(profile.role)) {
    redirect("/prayer?notice=restricted");
  }

  return (
    <>
      <InternalNav profile={profile} />
      <WorshipSubTabs />
      <Suspense fallback={null}>
        <PptStudio />
      </Suspense>
    </>
  );
}
