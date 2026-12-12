import { createClient } from "@/lib/supabase/server";
import core from "@/lib/yeje-core.js";

export interface ChurchSiteData {
  schemaVersion: number;
  activeTheme: "c" | "h5" | "s3" | "t4";
  sections: {
    showWorshipSpace: boolean;
    showNews: boolean;
  };
  churchName: string;
  churchSubtitle: string;
  tagline: string;
  welcomeTitle: string;
  welcomeBody: string;
  welcomeNote: string;
  services: Array<{
    id: string;
    name: string;
    time: string;
    place: string;
    note: string;
  }>;
  wayfinding: {
    address: string;
    floorBadge: string;
    floorSummary: string;
    steps: Array<{ step: string; title: string; description: string }>;
    memo: string;
    routesFrom: Array<{
      id?: string;
      area: string;
      badge?: string;
      duration: string;
      roads?: string;
      description?: string;
      tip?: string;
      originQuery?: string;
      note?: string;
    }>;
    googleMapsUrl: string;
    wazeUrl: string;
  };
  contact: {
    phone: string;
    email: string;
    whatsappUrl?: string;
    kakaoUrl?: string;
    messengerNote: string;
    pastorNote: string;
  };
  news: Array<{
    id: string;
    date: string;
    category: string;
    title: string;
    summary: string;
    body: string;
  }>;
  photos: Record<string, { src: string; alt: string; caption: string }>;
}

export async function getSiteSettings(): Promise<ChurchSiteData> {
  try {
    const supabase = await createClient();
    const { data: row } = await supabase
      .from("site_settings")
      .select("active_theme, data")
      .eq("id", 1)
      .maybeSingle();

    if (row && row.data && Object.keys(row.data).length > 0) {
      return core.normalizeChurchData({
        ...row.data,
        activeTheme: row.active_theme ?? row.data.activeTheme ?? "c",
      }) as ChurchSiteData;
    }
  } catch {
    // Graceful fallback to default data when DB is unavailable
  }
  return core.normalizeChurchData(core.DEFAULT_CHURCH_DATA) as ChurchSiteData;
}
