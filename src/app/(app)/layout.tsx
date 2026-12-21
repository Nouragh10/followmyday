import { AppProvider } from "@/components/app/AppContext";
import { AppShell } from "@/components/app/AppShell";
import { ReminderWatcher } from "@/components/app/ReminderWatcher";
import { ToastProvider } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";
import { getFriends } from "@/lib/queries";
import type { Space } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireUser();
  const [spaces, goals, friends, unread, pending] = await Promise.all([
    supabase.from("spaces").select("*").eq("owner_id", profile.id).order("position").order("created_at"),
    supabase.from("goals").select("id,title").eq("owner_id", profile.id).eq("archived", false).order("created_at"),
    getFriends(supabase, profile.id),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", profile.id).is("read_at", null),
    supabase.from("friendships").select("id", { count: "exact", head: true }).eq("addressee_id", profile.id).eq("status", "pending"),
  ]);
  return (
    <ToastProvider>
      <AppProvider profile={profile} spaces={(spaces.data as Space[]) ?? []} goals={goals.data ?? []} friends={friends}>
        <AppShell unread={unread.count ?? 0} pendingRequests={pending.count ?? 0}>{children}</AppShell>
        <ReminderWatcher />
      </AppProvider>
    </ToastProvider>
  );
}
