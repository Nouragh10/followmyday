import type { SupabaseClient } from "@supabase/supabase-js";
import type { Friendship, MiniProfile } from "./types";

const MINI = "id,username,display_name,avatar_url";

/** Accepted friends of `me`. */
export async function getFriends(sb: SupabaseClient, me: string): Promise<MiniProfile[]> {
  const { data } = await sb.from("friendships").select("requester_id,addressee_id").eq("status", "accepted");
  const ids = (data ?? []).map((f: Pick<Friendship, "requester_id" | "addressee_id">) => (f.requester_id === me ? f.addressee_id : f.requester_id));
  if (!ids.length) return [];
  const { data: profiles } = await sb.from("profiles").select(MINI).in("id", ids).order("display_name");
  return (profiles as MiniProfile[]) ?? [];
}

export async function getProfilesById(sb: SupabaseClient, ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map<string, MiniProfile>();
  const { data } = await sb.from("profiles").select(MINI).in("id", uniq);
  return new Map(((data as MiniProfile[]) ?? []).map((p) => [p.id, p]));
}
