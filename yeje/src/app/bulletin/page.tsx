import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUserProfile } from "@/lib/auth";
import { canAccessWorshipStudio } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { InternalNav } from "@/components/InternalNav";
import { WorshipSubTabs } from "@/components/WorshipSubTabs";
import {
  BulletinStudio,
  type BulletinPayload,
  type BulletinStyle,
} from "@/components/BulletinStudio";

export const metadata: Metadata = {
  title: "주보 만들기 | YEJE 예배 관리",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const ALLOWED_STYLES: ReadonlySet<BulletinStyle> = new Set([
  "minimal",
  "default",
  "classic",
  "split",
]);

export default async function BulletinPage() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect("/login?next=/bulletin");
  }
  if (!canAccessWorshipStudio(profile.role)) {
    redirect("/prayer?notice=restricted");
  }

  let defaults: Partial<BulletinPayload> | undefined;
  let defaultStyle: BulletinStyle = "minimal";
  try {
    const supabase = await createClient();
    const { data: row } = await supabase
      .from("bulletin_defaults")
      .select("data")
      .eq("id", 1)
      .maybeSingle();
    if (row?.data && typeof row.data === "object") {
      const { default_style, ...rest } = row.data as Record<string, unknown>;
      if (
        typeof default_style === "string" &&
        ALLOWED_STYLES.has(default_style as BulletinStyle)
      ) {
        defaultStyle = default_style as BulletinStyle;
      }
      defaults = rest as Partial<BulletinPayload>;
    }
  } catch {
    // ignore
  }

  return (
    <>
      <InternalNav profile={profile} />
      <WorshipSubTabs />
      <BulletinStudio
        profile={profile}
        initialDefaults={defaults}
        defaultStyle={defaultStyle}
      />
    </>
  );
}
