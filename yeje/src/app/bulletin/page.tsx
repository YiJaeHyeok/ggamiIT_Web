import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth";
import { canAccessWorshipStudio } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { InternalNav } from "@/components/InternalNav";
import { WorshipSubTabs } from "@/components/WorshipSubTabs";
import { BulletinStudio, type BulletinPayload } from "@/components/BulletinStudio";

export const metadata: Metadata = {
  title: "주보 만들기 | YEJE 예배 관리",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function BulletinPage() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect("/login?next=/bulletin");
  }
  if (!canAccessWorshipStudio(profile.role)) {
    redirect("/prayer?notice=restricted");
  }

  let defaults: Partial<BulletinPayload> | undefined;
  try {
    const supabase = await createClient();
    const { data: row } = await supabase
      .from("bulletin_defaults")
      .select("data")
      .eq("id", 1)
      .maybeSingle();
    if (row?.data) {
      defaults = row.data as Partial<BulletinPayload>;
    }
  } catch {
    // ignore
  }

  return (
    <>
      <InternalNav profile={profile} />
      <WorshipSubTabs />
      <BulletinStudio profile={profile} initialDefaults={defaults} />
    </>
  );
}
