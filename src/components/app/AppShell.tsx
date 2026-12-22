"use client";

import { useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell, Calendar, ChevronDown, Compass, Folder, Home, ImageIcon, Layers, LogOut, Menu as MenuIcon, MessageCircle, Plus, Repeat, Search, Settings, Target, User, Users, UsersRound, X,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { Avatar, Menu } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, nameOf } from "@/lib/utils";
import type { MiniProfile, Space } from "@/lib/types";
import { useApp } from "./AppContext";
import { CreateMenuButton, CreateModals } from "./CreateMenu";
import { SpaceDialog } from "./SpaceDialog";
import { useUnreadMessages } from "./Chat";
import { SPACE_BG, SPACE_ICON } from "./spaceStyle";

/** Small spinner shown inside a sidebar link while its page loads. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={cn("ml-auto size-3.5 rounded-full border-2 border-terracotta/30 border-t-terracotta transition-opacity", pending ? "animate-spin opacity-100" : "opacity-0")} />;
}

const NAV = [
  { href: "/today", label: "Today", icon: Home },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/goals", label: "Goals & Habits", icon: Target },
  { href: "/circles", label: "Circles", icon: UsersRound },
  { href: "/vision", label: "Vision Board", icon: ImageIcon },
  { href: "/routines", label: "Routines", icon: Repeat },
  { href: "/templates", label: "Templates", icon: Layers },
];

function Sidebar({ onNavigate, pendingRequests, unreadMessages }: { onNavigate?: () => void; pendingRequests: number; unreadMessages: number }) {
  const pathname = usePathname();
  const { spaces } = useApp();
  const [spaceOpen, setSpaceOpen] = useState(false);
  return (
    <nav aria-label="App" className="flex h-full flex-col gap-1 px-4 py-4">
      {NAV.map((n) => {
        const active = pathname.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition",
              active ? "bg-peach font-medium text-terracotta-dark" : "text-ink-soft hover:bg-cream-2 hover:text-ink")}>
            <n.icon className="size-[19px]" strokeWidth={1.8} />{n.label}
            {n.href === "/friends" && pendingRequests > 0 && <span className="ml-auto rounded-full bg-terracotta px-1.5 text-xs text-white">{pendingRequests}</span>}
            {n.href === "/messages" && unreadMessages > 0 && <span className="ml-auto rounded-full bg-terracotta px-1.5 text-xs text-white">{unreadMessages > 99 ? "99+" : unreadMessages}</span>}
            <PendingHint />
          </Link>
        );
      })}
      <div className="my-3 h-px bg-line" />
      <div className="flex items-center justify-between px-3 pb-1">
        <span className="text-sm font-medium text-ink">My Spaces</span>
      </div>
      <div className="scrollbar-thin -mr-2 flex-1 space-y-0.5 overflow-y-auto pr-2">
        {spaces.map((s: Space) => {
          const Icon = SPACE_ICON[s.icon] ?? Folder;
          const active = pathname === `/spaces/${s.id}`;
          return (
            <Link key={s.id} href={`/spaces/${s.id}`} onClick={onNavigate}
              className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] transition", active ? "bg-cream-2 text-ink" : "text-ink-soft hover:bg-cream-2 hover:text-ink")}>
              <span className={cn("grid size-6 place-items-center rounded-lg", SPACE_BG[s.color] ?? SPACE_BG.peach)}><Icon className="size-3.5" /></span>
              <span className="truncate">{s.name}</span>
            </Link>
          );
        })}
        <button onClick={() => setSpaceOpen(true)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[15px] text-terracotta transition hover:bg-peach-soft">
          <span className="grid size-6 place-items-center rounded-lg border border-dashed border-terracotta/50"><Plus className="size-3.5" /></span>Add New Space
        </button>
      </div>
      <SpaceDialog open={spaceOpen} onClose={() => setSpaceOpen(false)} />
    </nav>
  );
}

function GlobalSearch({ autoFocus }: { autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<MiniProfile[]>([]);
  const [tasks, setTasks] = useState<{ id: string; title: string; date: string | null }[]>([]);
  const { profile } = useApp();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setPeople([]); setTasks([]); return; }
    const t = setTimeout(async () => {
      const sb = supabaseBrowser();
      const safe = term.replace(/[%_,()]/g, "");
      const [p, tk] = await Promise.all([
        sb.from("profiles").select("id,username,display_name,avatar_url").or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`).neq("id", profile.id).not("username", "is", null).limit(5),
        sb.from("tasks").select("id,title,date").eq("owner_id", profile.id).ilike("title", `%${safe}%`).neq("status", "archived").limit(5),
      ]);
      setPeople((p.data as MiniProfile[]) ?? []);
      setTasks(tk.data ?? []);
    }, 200);
    return () => clearTimeout(t);
  }, [q, profile.id]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };

  return (
    <div ref={box} className="relative w-full sm:max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        placeholder="Search FollowMyDay…" aria-label="Search" autoFocus={autoFocus}
        className="h-10 w-full rounded-full border border-line bg-white/70 pr-4 pl-10 text-[15px] placeholder:text-ink-muted focus:border-terracotta/50 focus:bg-white focus:ring-4 focus:ring-peach/60 focus:outline-none" />
      {open && q.trim().length >= 2 && (
        <div className="animate-pop absolute top-12 z-40 w-full rounded-2xl border border-line bg-white p-2 shadow-[var(--shadow-lift)]">
          {people.length === 0 && tasks.length === 0 && <p className="px-3 py-4 text-center text-sm text-ink-muted">No results for “{q}”</p>}
          {people.length > 0 && <p className="px-3 pt-1 pb-1 text-xs font-medium text-ink-muted">People</p>}
          {people.map((p) => (
            <button key={p.id} onClick={() => go(`/friends/${p.username}`)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-cream-2">
              <Avatar src={p.avatar_url} name={nameOf(p)} size={28} /><span className="text-sm"><b>{nameOf(p)}</b> <span className="text-ink-muted">@{p.username}</span></span>
            </button>
          ))}
          {tasks.length > 0 && <p className="px-3 pt-2 pb-1 text-xs font-medium text-ink-muted">Your tasks</p>}
          {tasks.map((t) => (
            <button key={t.id} onClick={() => go(`/calendar?view=day&date=${t.date ?? ""}`)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-cream-2">
              {t.title}<span className="text-xs text-ink-muted">{t.date ?? "No date"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const { profile } = useApp();
  const [unread, setUnread] = useState(initialUnread);
  useEffect(() => setUnread(initialUnread), [initialUnread]);
  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb.channel(`notif-${profile.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${profile.id}` }, () => setUnread((u) => u + 1))
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [profile.id]);
  return (
    <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative grid size-9 sm:size-10 place-items-center rounded-full text-ink-soft hover:bg-cream-2 hover:text-ink">
      <Bell className="size-5" strokeWidth={1.8} />
      {unread > 0 && <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-terracotta px-1 text-[10px] font-semibold text-white ring-2 ring-cream">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}

export function AppShell({ children, unread, pendingRequests }: { children: React.ReactNode; unread: number; pendingRequests: number }) {
  const { profile } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const unreadMessages = useUnreadMessages();
  useEffect(() => { setDrawer(false); setSearchOpen(false); }, [pathname]);

  async function signOut() {
    await supabaseBrowser().auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-cream">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-cream/90 backdrop-blur">
        <div className="flex h-16 items-center gap-0.5 px-2 min-[380px]:gap-1 min-[380px]:px-3 sm:gap-3 sm:px-4 lg:px-6">
          <button className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream-2 sm:size-10 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><MenuIcon className="size-5" /></button>
          <div className="min-w-0 pl-0.5 lg:w-[244px]"><Logo href="/today" /></div>
          <div className="hidden flex-1 justify-center sm:flex"><GlobalSearch /></div>
          <span className="flex-1 sm:hidden" />
          <button className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream-2 sm:hidden" onClick={() => setSearchOpen((o) => !o)}
            aria-label={searchOpen ? "Close search" : "Search"} aria-expanded={searchOpen}>{searchOpen ? <X className="size-5" /> : <Search className="size-5" />}</button>
          <CreateMenuButton className="hidden md:inline-flex" />
          <Link href="/messages" aria-label={`Messages${unreadMessages ? `, ${unreadMessages} unread` : ""}`} className="relative grid size-9 place-items-center rounded-full text-ink-soft hover:bg-cream-2 hover:text-ink sm:size-10">
            <MessageCircle className="size-5" strokeWidth={1.8} />
            {unreadMessages > 0 && <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-terracotta px-1 text-[10px] font-semibold text-white ring-2 ring-cream">{unreadMessages > 9 ? "9+" : unreadMessages}</span>}
          </Link>
          <NotificationBell initialUnread={unread} />
          <Menu trigger={(p) => (
            <button {...p} className="flex items-center gap-1 rounded-full p-0.5 hover:bg-cream-2" aria-label="Account menu">
              <Avatar src={profile.avatar_url} name={nameOf(profile)} size={36} /><ChevronDown className="hidden size-4 text-ink-soft sm:block" />
            </button>
          )} items={[
            { label: "My profile", icon: User, onSelect: () => router.push(`/friends/${profile.username}`) },
            { label: "Settings", icon: Settings, onSelect: () => router.push("/settings") },
            "divider",
            { label: "Log out", icon: LogOut, onSelect: signOut },
          ]} />
        </div>
        {searchOpen && <div className="border-t border-line px-4 py-3 sm:hidden"><GlobalSearch autoFocus /></div>}
      </header>

      <div className="flex">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-[270px] shrink-0 border-r border-line lg:block">
          <Sidebar pendingRequests={pendingRequests} unreadMessages={unreadMessages} />
        </aside>
        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="absolute inset-0 bg-ink/30" onClick={() => setDrawer(false)} />
            <div className="animate-fade-up absolute inset-y-0 left-0 w-[280px] bg-cream shadow-[var(--shadow-lift)]">
              <div className="flex h-16 items-center justify-between px-5"><Logo href="/today" /><button aria-label="Close menu" onClick={() => setDrawer(false)} className="grid size-9 place-items-center rounded-full hover:bg-cream-2"><X className="size-5" /></button></div>
              <div className="h-[calc(100%-4rem)]"><Sidebar onNavigate={() => setDrawer(false)} pendingRequests={pendingRequests} unreadMessages={unreadMessages} /></div>
            </div>
          </div>
        )}
        <main id="main" className="min-w-0 flex-1 px-4 pt-5 pb-28 sm:pt-6 lg:px-8 lg:pb-12">{children}</main>
      </div>

      {/* Mobile bottom nav */}
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-cream/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        {NAV.slice(0, 2).map((n) => <MobileTab key={n.href} {...n} active={pathname.startsWith(n.href)} />)}
        <CreateMenuButton round />
        {NAV.slice(2, 4).map((n) => <MobileTab key={n.href} {...n} active={pathname.startsWith(n.href)} />)}
      </nav>
      <CreateModals />
    </div>
  );
}

function MobileTab({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ElementType; active: boolean }) {
  return (
    <Link href={href} className={cn("flex flex-col items-center gap-0.5 px-3 text-[11px]", active ? "text-terracotta" : "text-ink-muted")}>
      <Icon className="size-5" />{label}
    </Link>
  );
}
