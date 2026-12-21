import Link from "next/link";
import { CalendarHeart } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", className, compact }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 text-ink", className)} aria-label="FollowMyDay home">
      <span className="grid size-9 place-items-center rounded-xl bg-peach-soft text-terracotta ring-1 ring-peach">
        <CalendarHeart className="size-5" strokeWidth={1.8} />
      </span>
      {!compact && <span className="text-[19px] font-semibold tracking-tight">FollowMyDay<span className="text-ink-muted">.com</span></span>}
    </Link>
  );
}
