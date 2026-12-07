import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth";
import { InternalNav } from "@/components/InternalNav";
import { PrayerManager } from "@/components/PrayerManager";

export const metadata: Metadata = {
  title: "대표기도/헌금위원 | YEJE 예배 관리",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function PrayerPage() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect("/login?next=/prayer");
  }

  return (
    <>
      <InternalNav profile={profile} />
      <Suspense fallback={null}>
        <PrayerManager profile={profile} />
      </Suspense>
    </>
  );
}
