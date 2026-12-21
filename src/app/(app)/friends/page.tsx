import { Suspense } from "react";
import { FriendsPage } from "@/components/app/FriendsPage";
import { requireUser } from "@/lib/supabase/server";
import { getProfilesById } from "@/lib/queries";
import type { Friendship } from "@/lib/types";

export const metadata = { title: "Friends" };

export default async function Page() {
  const { supabase, profile } = await requireUser();
  const [fr, following, followers] = await Promise.all([
    supabase.from("friendships").select("*").or(`requester_id.eq.${profile.id},addressee_id.eq.${profile.id}`).neq("status", "declined"),
    supabase.from("follows").select("following_id").eq("follower_id", profile.id),
    supabase.from("follows").select("follower_id").eq("following_id", profile.id),
  ]);
  const friendships = (fr.data as Friendship[]) ?? [];
  const ids = [
    ...friendships.map((f) => (f.requester_id === profile.id ? f.addressee_id : f.requester_id)),
    ...(following.data ?? []).map((f) => f.following_id), ...(followers.data ?? []).map((f) => f.follower_id),
  ];
  const people = await getProfilesById(supabase, ids);
  return (
    <Suspense>
      <FriendsPage friendships={friendships} people={Object.fromEntries(people)}
        following={(following.data ?? []).map((f) => f.following_id)} followers={(followers.data ?? []).map((f) => f.follower_id)} />
    </Suspense>
  );
}
