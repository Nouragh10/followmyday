import { NotificationsView } from "@/components/app/NotificationsView";
import { requireUser } from "@/lib/supabase/server";
import { getProfilesById } from "@/lib/queries";
import type { NotificationItem } from "@/lib/types";

export const metadata = { title: "Notifications" };

export default async function Page() {
  const { supabase, profile } = await requireUser();
  const [n, inv, req] = await Promise.all([
    supabase.from("notifications").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("shared_activity_participants").select("activity_id, shared_activities(id,title,date,start_time,creator_id)").eq("user_id", profile.id).eq("status", "invited"),
    supabase.from("friendships").select("id,requester_id").eq("addressee_id", profile.id).eq("status", "pending"),
  ]);
  const items = (n.data as NotificationItem[]) ?? [];
  type Inv = { activity_id: string; shared_activities: { id: string; title: string; date: string | null; start_time: string | null; creator_id: string } | null };
  const invites = ((inv.data as unknown as Inv[]) ?? []).filter((i) => i.shared_activities);
  const people = await getProfilesById(supabase, [...items.map((i) => i.actor_id ?? ""), ...invites.map((i) => i.shared_activities!.creator_id), ...(req.data ?? []).map((r) => r.requester_id)]);
  return <NotificationsView items={items} people={Object.fromEntries(people)} invites={invites.map((i) => ({ ...i.shared_activities!, activity_id: i.activity_id }))} requests={req.data ?? []} />;
}
