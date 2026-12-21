import { Suspense } from "react";
import { SettingsView } from "@/components/app/SettingsView";
import { requireUser } from "@/lib/supabase/server";
import { getProfilesById } from "@/lib/queries";

export const metadata = { title: "Settings" };

export default async function Page() {
  const { supabase, user, profile } = await requireUser();
  const [prefs, blocks] = await Promise.all([
    supabase.from("notification_prefs").select("*").eq("user_id", profile.id).single(),
    supabase.from("blocks").select("blocked_id").eq("blocker_id", profile.id),
  ]);
  const blocked = await getProfilesById(supabase, (blocks.data ?? []).map((b) => b.blocked_id));
  return (
    <Suspense>
      <SettingsView email={user.email ?? ""} prefs={prefs.data ?? {}} blocked={[...blocked.values()]}
        canDelete={Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)} />
    </Suspense>
  );
}
