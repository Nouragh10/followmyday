"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shares a public profile link: native share sheet on phones, copy-to-clipboard elsewhere. */
export function ShareProfileButton({ username, name, className, label = "Share profile" }: {
  username: string; name: string; className?: string; label?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${location.origin}/u/${username}`;
    const text = `Follow my day on FollowMyDay`;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: `${name} on FollowMyDay`, text, url }); return; } catch { /* cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy your profile link:", url);
    }
  }

  return (
    <button type="button" onClick={share}
      className={cn("inline-flex h-9 items-center gap-2 rounded-xl bg-terracotta px-3 text-sm font-medium text-white transition hover:bg-terracotta-dark", className)}>
      {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
      <span aria-live="polite">{copied ? "Link copied" : label}</span>
    </button>
  );
}
