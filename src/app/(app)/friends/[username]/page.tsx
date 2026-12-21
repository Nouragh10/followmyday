import Link from "next/link";
import { notFound } from "next/navigation";
import { Settings } from "lucide-react";
import { ProfileHeader } from "@/components/app/ProfileHeader";
import { FriendPlanner } from "@/components/app/FriendPlanner";
import { Card } from "@/components/ui";
import { ProfileUnavailable } from "@/components/app/StaticStates";
import { requireUser } from "@/lib/supabase/server";
import type { Friendship, Profile } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  return { title: `@${(await params).username}` };
}

export default async function FriendProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const { supabase, profile: me } = await requireUser();
  const { data: person } = await supabase.from("profiles").select("*").eq("username", decodeURIComponent(username).toLowerCase()).maybeSingle<Profile>();
  if (!person) {
    // Either doesn't exist or is blocked (RLS hides blocked profiles). Same message for both.
    return <ProfileUnavailable />;
  }
  if (!person.username) notFound();
  const isMe = person.id === me.id;
  const [fr, fol, followers, following] = await Promise.all([
    supabase.from("friendships").select("*").or(`and(requester_id.eq.${me.id},addressee_id.eq.${person.id}),and(requester_id.eq.${person.id},addressee_id.eq.${me.id})`).maybeSingle<Friendship>(),
    supabase.from("follows").select("follower_id").eq("follower_id", me.id).eq("following_id", person.id).maybeSingle(),
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", person.id),
    supabase.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", person.id),
  ]);
  const isFriend = fr.data?.status === "accepted";

  return (
    <div className="mx-auto max-w-5xl">
      <ProfileHeader person={person} isMe={isMe} friendship={fr.data ?? null} following={!!fol.data}
        counts={{ followers: followers.count ?? 0, following: following.count ?? 0 }} />
      <Card className="mt-5 p-5">
        {isMe && (
          <p className="mb-4 flex items-center gap-2 rounded-xl bg-peach-soft px-3 py-2 text-sm text-ink-soft">
            This is your profile. Friends only see items you’ve shared with them.
            <Link href="/settings?section=privacy" className="ml-auto flex items-center gap-1 font-medium text-terracotta hover:underline"><Settings className="size-3.5" />Privacy</Link>
          </p>
        )}
        <FriendPlanner friend={person} isFriend={isFriend} sections={person.section_visibility} />
      </Card>
    </div>
  );
}
