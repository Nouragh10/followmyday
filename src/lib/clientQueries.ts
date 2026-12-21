"use client";
import { supabaseBrowser } from "./supabase/client";
import type { MiniProfile } from "./types";

export async function getProfilesClient(ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map<string, MiniProfile>();
  const { data } = await supabaseBrowser().from("profiles").select("id,username,display_name,avatar_url").in("id", uniq);
  return new Map(((data as MiniProfile[]) ?? []).map((p) => [p.id, p]));
}
