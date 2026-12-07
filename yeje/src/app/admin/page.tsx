import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManageSite } from "@/lib/roles";
import { getSiteSettings } from "@/lib/site-data";
import { createClient } from "@/lib/supabase/server";
import { InternalNav } from "@/components/InternalNav";
import { AdminPanel } from "@/components/AdminPanel";

export const metadata: Metadata = {
  title: "사이트 관리 | YEJE 예배 관리",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const [profile, siteData, defaultsRes] = await Promise.all([
    getCurrentUserProfile(),
    getSiteSettings(),
    supabase.from("bulletin_defaults").select("data").eq("id", 1).maybeSingle(),
  ]);

  if (!profile) {
    redirect("/login?next=/admin");
  }
  if (!canManageSite(profile.role)) {
    redirect("/prayer?notice=restricted");
  }

  return (
    <>
      <InternalNav profile={profile} />
      <AdminPanel
        profile={profile}
        initialSiteData={siteData}
        initialBulletinDefaults={
          (defaultsRes.data?.data as Record<string, unknown>) ?? {}
        }
      />
    </>
  );
}
