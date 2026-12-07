import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/roles";

export type { UserRole };

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
}

export function resolveLoginEmail(usernameOrEmail: string): string | null {
  const normalized = usernameOrEmail.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.endsWith("@yeje.local")) {
    const local = normalized.slice(0, -"@yeje.local".length);
    return /^[a-z0-9][a-z0-9._-]{1,31}$/.test(local) ? normalized : null;
  }
  if (/^[a-z0-9][a-z0-9._-]{1,31}$/.test(normalized)) {
    return `${normalized}@yeje.local`;
  }
  return null;
}

export function toSupabasePassword(rawPassword: string): string {
  const prefix = process.env.YEJE_AUTH_PREFIX ?? "yeje-pw:";
  return `${prefix}${rawPassword}`;
}

export const getCurrentUserProfile = cache(async (): Promise<UserProfile | null> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, username, display_name, role")
      .eq("id", user.id)
      .single();

    if (!profile) return null;
    return profile as UserProfile;
  } catch {
    return null;
  }
});
