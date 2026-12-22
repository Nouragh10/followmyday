"use client";

import Link from "next/link";
import Image from "next/image";
import { Pencil } from "lucide-react";
import { Avatar, Pill } from "@/components/ui";
import { nameOf } from "@/lib/utils";
import type { Friendship, Profile } from "@/lib/types";
import { useApp } from "./AppContext";
import { FriendActions, relationOf } from "./FriendActions";
import { ShareProfileButton } from "@/components/ShareProfileButton";

export function ProfileHeader({ person, isMe, friendship, following, counts }: {
  person: Profile; isMe: boolean; friendship: Friendship | null; following: boolean; counts: { followers: number; following: number };
}) {
  const { refresh, profile } = useApp();
  const rel = relationOf(friendship, profile.id);
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70">
      <div className="relative h-28 bg-gradient-to-r from-peach via-[#F3D3BF] to-[#EFC3A8] sm:h-44">
        <Image src={person.cover_url || "/images/sunset.jpg"} alt="" fill className="object-cover" sizes="100vw" priority unoptimized={!!person.cover_url} />
      </div>
      <div className="flex flex-col gap-3 px-5 pb-5 sm:flex-row sm:flex-wrap sm:items-end sm:gap-4 sm:px-6">
        <Avatar src={person.avatar_url} name={nameOf(person)} size={96} className="-mt-12 ring-4 sm:hidden" />
        <Avatar src={person.avatar_url} name={nameOf(person)} size={112} className="-mt-14 hidden ring-4 sm:inline-grid" />
        <div className="min-w-0 flex-1 sm:pt-3">
          <h1 className="text-2xl font-semibold sm:text-3xl">{nameOf(person)}</h1>
          <p className="text-ink-muted">@{person.username}{rel === "friends" && " · Friends"}</p>
          {person.bio && <p className="mt-1.5 max-w-xl text-ink-soft">{person.bio}</p>}
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-ink-soft"><span><b className="text-ink">{counts.followers}</b> followers</span><span><b className="text-ink">{counts.following}</b> following</span></div>
          {person.interests.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{person.interests.slice(0, 6).map((i) => <Pill key={i} className="bg-peach-soft text-terracotta-dark">{i}</Pill>)}</div>}
        </div>
        <div className="sm:pt-3">
          {isMe ? (
            <div className="flex flex-wrap gap-2">
              <ShareProfileButton username={person.username!} name={nameOf(person)} />
              <Link href={`/u/${person.username}`} className="inline-flex h-9 items-center rounded-xl px-3 text-sm font-medium text-ink-soft hover:bg-cream-2">Preview public page</Link>
              <Link href="/settings?section=profile" className="inline-flex h-9 items-center gap-2 rounded-xl border border-terracotta/60 px-3 text-sm font-medium text-terracotta hover:bg-peach-soft"><Pencil className="size-4" />Edit Profile</Link>
            </div>
          ) : <FriendActions person={person} relation={{ friendship, following }} onChange={refresh} size="sm" />}
        </div>
      </div>
    </div>
  );
}
