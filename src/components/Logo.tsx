import Link from "next/link";
import { CalendarHeart } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", className, compact }: { href?: string; className?: string; compact?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 text-ink sm:gap-2.5", className)} aria-label="FollowMyDay home">
      <span className="grid size-9 place-items-center rounded-xl bg-peach-soft text-terracotta ring-1 ring-peach">
        <CalendarHeart className="size-5" strokeWidth={1.8} />
      </span>
      {!compact && <span className="text-[15px] font-semibold tracking-tight min-[380px]:text-[16px] min-[400px]:text-[17px] sm:text-[19px]">FollowMyDay<span className="text-ink-muted max-[400px]:hidden">.com</span></span>}
    </Link>
  );
}
