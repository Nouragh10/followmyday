"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Bell, Calendar, CreditCard, Download, Globe, Lock, Palette, ShieldOff, Trash2, User, UserCircle,
} from "lucide-react";
import { Avatar, Button, Card, Chip, ConfirmDialog, Field, Input, Select, Textarea, Toggle, VisibilityPicker, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { INTERESTS, VISIBILITY_OPTIONS } from "@/lib/constants";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { MiniProfile, Visibility } from "@/lib/types";
import { useApp } from "./AppContext";

const SECTIONS = [
  { id: "account", label: "Account", icon: User }, { id: "profile", label: "Profile", icon: UserCircle },
  { id: "privacy", label: "Privacy", icon: Lock }, { id: "notifications", label: "Notifications", icon: Bell },
  { id: "calendars", label: "Connected calendars", icon: Calendar }, { id: "appearance", label: "Appearance", icon: Palette },
  { id: "language", label: "Language", icon: Globe }, { id: "blocked", label: "Blocked users", icon: ShieldOff },
  { id: "subscription", label: "Subscription", icon: CreditCard }, { id: "data", label: "Data export", icon: Download },
] as const;
type Section = (typeof SECTIONS)[number]["id"];

export async function uploadImage(bucket: "avatars" | "covers", userId: string, file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > 5 * 1024 * 1024) throw new Error("Images must be under 5 MB");
  const sb = supabaseBrowser();
  const path = `${userId}/${bucket}-${Date.now()}.${file.name.split(".").pop() || "jpg"}`;
  const { error } = await sb.storage.from(bucket).upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export function SettingsView({ email, prefs, blocked, canDelete }: { email: string; prefs: Record<string, boolean>; blocked: MiniProfile[]; canDelete: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const section = (params.get("section") as Section) || "account";
  const go = (s: Section) => router.replace(`${pathname}?section=${s}`, { scroll: false });

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-3xl font-semibold sm:text-4xl">Settings</h1>
      <div className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings" className="flex gap-1 overflow-x-auto md:flex-col">
          {SECTIONS.map((s) => (
            <button key={s.id} onClick={() => go(s.id)} aria-current={section === s.id ? "page" : undefined}
              className={cn("flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[15px] transition",
                section === s.id ? "bg-peach font-medium text-terracotta-dark" : "text-ink-soft hover:bg-cream-2 hover:text-ink")}>
              <s.icon className="size-4" />{s.label}
            </button>
          ))}
        </nav>
        <Card className="p-6">
          {section === "account" && <AccountSection email={email} canDelete={canDelete} />}
          {section === "profile" && <ProfileSection />}
          {section === "privacy" && <PrivacySection />}
          {section === "notifications" && <NotificationSection prefs={prefs} />}
          {section === "calendars" && <CalendarsSection />}
          {section === "appearance" && <AppearanceSection />}
          {section === "language" && <LanguageSection />}
          {section === "blocked" && <BlockedSection blocked={blocked} />}
          {section === "subscription" && <SubscriptionSection />}
          {section === "data" && <DataSection />}
        </Card>
      </div>
    </div>
  );
}

const H = ({ title, body }: { title: string; body?: string }) => (
  <div className="mb-6"><h2 className="text-2xl font-semibold">{title}</h2>{body && <p className="mt-1 text-sm text-ink-muted">{body}</p>}</div>
);

function AccountSection({ email, canDelete }: { email: string; canDelete: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const { profile } = useApp();
  const [pw, setPw] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function changePassword() {
    if (pw.length < 8) return toast.error("Use at least 8 characters");
    setSaving(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setSaving(false);
    if (error) toast.error(error.message); else { toast.success("Password updated"); setPw(""); }
  }
  async function deleteAccount() {
    setDeleting(true);
    const res = await fetch("/api/account/delete", { method: "POST" });
    setDeleting(false);
    if (!res.ok) return toast.error((await res.json().catch(() => ({}))).error ?? "Couldn’t delete account");
    await supabaseBrowser().auth.signOut();
    router.replace("/");
  }
  return (
    <div className="space-y-8">
      <H title="Account" />
      <Field label="Email"><Input value={email} readOnly disabled /></Field>
      <div className="space-y-3">
        <Field label="New password" htmlFor="newpw"><Input id="newpw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Button onClick={changePassword} loading={saving} disabled={!pw}>Update password</Button>
      </div>
      <div className="rounded-2xl border border-[#F0CFC9] bg-[#FDF6F4] p-5">
        <h3 className="font-sans font-semibold text-danger">Delete account</h3>
        <p className="mt-1 text-sm text-ink-soft">Permanently deletes your account, planner, goals, habits and messages. This can’t be undone. Export your data first if you want a copy.</p>
        {!canDelete && <p className="mt-2 text-sm text-ink-muted">Account deletion needs the server’s <code>SUPABASE_SERVICE_ROLE_KEY</code> to be configured.</p>}
        <Button variant="danger" className="mt-3" onClick={() => setConfirm(true)} disabled={!canDelete}><Trash2 className="size-4" />Delete my account</Button>
      </div>
      <ConfirmDialog open={confirm} onClose={() => { setConfirm(false); setTyped(""); }} danger title="Delete your account?" confirmLabel="Delete forever" loading={deleting}
        onConfirm={() => typed === profile.username ? deleteAccount() : toast.error("Type your username to confirm")}
        body={<div className="space-y-3"><p>Everything will be permanently deleted. Type <b>{profile.username}</b> to confirm.</p><Input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type your username" /></div>} />
    </div>
  );
}

function ProfileSection() {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [displayName, setDisplayName] = useState(profile.display_name ?? "");
  const [username, setUsername] = useState(profile.username ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [interests, setInterests] = useState(profile.interests);
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [cover, setCover] = useState(profile.cover_url);
  const [uploading, setUploading] = useState<null | "avatars" | "covers">(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function upload(bucket: "avatars" | "covers", file?: File) {
    if (!file) return;
    setUploading(bucket);
    try { const url = await uploadImage(bucket, profile.id, file); if (bucket === "avatars") setAvatar(url); else setCover(url); }
    catch (e) { toast.error(errorMessage(e)); } finally { setUploading(null); }
  }
  async function save() {
    const u = username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(u)) return setError("3–24 characters: letters, numbers, dots or underscores");
    setError(null); setSaving(true);
    const { error } = await supabaseBrowser().from("profiles").update({ display_name: displayName.trim() || null, username: u, bio: bio.trim() || null, interests, avatar_url: avatar, cover_url: cover }).eq("id", profile.id);
    setSaving(false);
    if (error) return error.code === "23505" ? setError("That username is taken") : toast.error(error.message);
    toast.success("Profile saved"); refresh();
  }
  return (
    <div className="space-y-6">
      <H title="Profile" body="How you appear to friends and on Discover." />
      <div className="flex items-center gap-4">
        <Avatar src={avatar} name={displayName || username} size={72} />
        <label className="cursor-pointer"><span className="inline-flex h-9 items-center rounded-xl bg-peach px-3 text-sm font-medium text-terracotta-dark hover:bg-[#F0D2C0]">{uploading === "avatars" ? "Uploading…" : "Change photo"}</span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload("avatars", e.target.files?.[0])} /></label>
        {avatar && <Button variant="ghost" size="sm" onClick={() => setAvatar(null)}>Remove</Button>}
      </div>
      <Field label="Cover image" hint={cover ? "Cover set" : "Optional"}>
        <label className="cursor-pointer"><span className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3 text-sm hover:bg-cream-2">{uploading === "covers" ? "Uploading…" : "Upload cover"}</span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload("covers", e.target.files?.[0])} /></label>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name" htmlFor="dn"><Input id="dn" value={displayName} maxLength={60} onChange={(e) => setDisplayName(e.target.value)} /></Field>
        <Field label="Username" htmlFor="un" error={error}><Input id="un" value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
      </div>
      <Field label="Bio" htmlFor="bio" hint={`${bio.length}/280`}><Textarea id="bio" value={bio} maxLength={280} onChange={(e) => setBio(e.target.value)} /></Field>
      <Field label="Interests"><div className="flex flex-wrap gap-2">{INTERESTS.map((i) => <Chip key={i} active={interests.includes(i)} onClick={() => setInterests(interests.includes(i) ? interests.filter((x) => x !== i) : [...interests, i])}>{i}</Chip>)}</div></Field>
      <Button onClick={save} loading={saving} disabled={!!uploading}>Save profile</Button>
    </div>
  );
}

const PROFILE_SECTIONS = [["planner", "Planner"], ["goals", "Goals"], ["habits", "Habits"], ["routines", "Routines"], ["templates", "Templates"], ["vision", "Vision board"], ["achievements", "Achievements"]] as const;
function PrivacySection() {
  const { profile, refresh } = useApp();
  const toast = useToast();
  const [def, setDef] = useState<Visibility>(profile.default_visibility);
  const [sections, setSections] = useState<Record<string, Visibility>>(profile.section_visibility);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    const { error } = await supabaseBrowser().from("profiles").update({ default_visibility: def, section_visibility: sections }).eq("id", profile.id);
    setSaving(false);
    if (error) toast.error(error.message); else { toast.success("Privacy settings saved"); refresh(); }
  }
  return (
    <div className="space-y-8">
      <H title="Privacy" body="Your planner is private by default. These rules are enforced by the database, not just this screen." />
      <div className="flex items-start justify-between gap-4 rounded-2xl border border-line p-4">
        <div>
          <p className="font-medium">List me in Discover</p>
          <p className="text-sm text-ink-muted">Show your profile under Discover → Creators so people can find and follow you. Your planner items still follow their own visibility.</p>
        </div>
        <Toggle label="List me in Discover" checked={sections.discover === "public"} onChange={(v) => setSections({ ...sections, discover: v ? "public" : "only_me" })} />
      </div>
      <Field label="Default visibility for new items" hint="You can still change it on each task, event, goal or habit."><VisibilityPicker value={def} onChange={setDef} /></Field>
      <div>
        <p className="mb-1 text-sm font-medium">Profile sections</p>
        <p className="mb-3 text-xs text-ink-muted">Choose which sections of your profile others can open. Each item inside still follows its own visibility.</p>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {PROFILE_SECTIONS.map(([k, label]) => (
            <li key={k} className="flex items-center justify-between gap-3 px-4 py-3">
              <span>{label}</span>
              <Select className="h-9 w-40 text-sm sm:w-48" value={sections[k] ?? "all_friends"} onChange={(e) => setSections({ ...sections, [k]: e.target.value as Visibility })} aria-label={`${label} visibility`}>
                {VISIBILITY_OPTIONS.filter((o) => o.id !== "selected_friends").map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </Select>
            </li>
          ))}
        </ul>
      </div>
      <Button onClick={save} loading={saving}>Save privacy settings</Button>
    </div>
  );
}

const PREF_LABELS: [string, string][] = [
  ["task_reminders", "Task reminders"], ["upcoming_events", "Upcoming events"], ["friend_requests", "Friend requests"],
  ["new_followers", "New followers"], ["likes_comments", "Likes, comments & encouragement"], ["activity_invites", "Shared activity invitations"],
  ["goal_milestones", "Goal milestones"], ["checkins", "Accountability check-ins"], ["circle_invites", "Group invitations"], ["email_digest", "Weekly email digest (coming soon)"],
];
function NotificationSection({ prefs: initial }: { prefs: Record<string, boolean> }) {
  const { profile } = useApp();
  const toast = useToast();
  const [prefs, setPrefs] = useState(initial);
  async function set(k: string, v: boolean) {
    setPrefs((p) => ({ ...p, [k]: v }));
    const { error } = await supabaseBrowser().from("notification_prefs").update({ [k]: v }).eq("user_id", profile.id);
    if (error) { toast.error(error.message); setPrefs((p) => ({ ...p, [k]: !v })); }
  }
  return (
    <div>
      <H title="Notifications" body="Choose what shows up in your notification center. Changes save instantly." />
      <ul className="divide-y divide-line">
        {PREF_LABELS.map(([k, l]) => (
          <li key={k} className="flex items-center justify-between py-3"><span>{l}</span>
            <Toggle label={l} checked={prefs[k] ?? true} onChange={(v) => set(k, v)} disabled={k === "email_digest"} /></li>
        ))}
      </ul>
    </div>
  );
}

function CalendarsSection() {
  return (
    <div className="space-y-4">
      <H title="Connected calendars" body="Bring events from your other calendars into FollowMyDay." />
      {[["Google Calendar", "Needs a Google Cloud OAuth app with Calendar access."], ["Apple Calendar", "Needs CalDAV with an app-specific password from Apple."]].map(([n, why]) => (
        <div key={n} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4">
          <div><p className="font-medium">{n}</p><p className="text-sm text-ink-muted">Not available yet. {why}</p></div>
          <Button variant="secondary" disabled>Connect</Button>
        </div>
      ))}
    </div>
  );
}

function AppearanceSection() {
  const { profile, refresh } = useApp();
  const toast = useToast();
  async function setLayout(v: string) {
    const { error } = await supabaseBrowser().from("profiles").update({ planner_layout: v }).eq("id", profile.id);
    if (error) toast.error(error.message); else { toast.success("Saved"); refresh(); }
  }
  return (
    <div className="space-y-6">
      <H title="Appearance" />
      <Field label="Theme" hint="A dark theme is planned."><div className="flex gap-2"><Chip active>Warm light</Chip><Chip disabled className="opacity-50">Dark (soon)</Chip></div></Field>
      <Field label="Preferred planner layout">
        <div className="flex gap-2">{[["timeline", "Timeline"], ["list", "List"], ["board", "Board"]].map(([v, l]) => <Chip key={v} active={profile.planner_layout === v} onClick={() => setLayout(v)}>{l}</Chip>)}</div>
      </Field>
    </div>
  );
}

function LanguageSection() {
  const { profile, refresh } = useApp();
  const toast = useToast();
  async function set(v: string) {
    const { error } = await supabaseBrowser().from("profiles").update({ language: v }).eq("id", profile.id);
    if (error) toast.error(error.message); else { toast.success("Language preference saved"); refresh(); }
  }
  return (
    <div>
      <H title="Language" body="The interface is in English today. Your choice is saved so the app can switch once translations land." />
      <div className="flex gap-2"><Chip active={profile.language === "en"} onClick={() => set("en")}>English</Chip><Chip active={profile.language === "ar"} onClick={() => set("ar")}>العربية</Chip></div>
    </div>
  );
}

function BlockedSection({ blocked }: { blocked: MiniProfile[] }) {
  const { profile, refresh } = useApp();
  const toast = useToast();
  async function unblock(p: MiniProfile) {
    const { error } = await supabaseBrowser().from("blocks").delete().eq("blocker_id", profile.id).eq("blocked_id", p.id);
    if (error) toast.error(error.message); else { toast.success(`Unblocked ${nameOf(p)}`); refresh(); }
  }
  return (
    <div>
      <H title="Blocked users" body="Blocked people can’t see you, find you, or contact you." />
      {blocked.length === 0 ? <p className="text-sm text-ink-muted">You haven’t blocked anyone.</p> : (
        <ul className="divide-y divide-line">{blocked.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-3"><Avatar src={p.avatar_url} name={nameOf(p)} size={36} /><span className="flex-1">{nameOf(p)}</span>
            <Button size="sm" variant="secondary" onClick={() => unblock(p)}>Unblock</Button></li>
        ))}</ul>
      )}
    </div>
  );
}

function SubscriptionSection() {
  const { profile } = useApp();
  return (
    <div className="space-y-4">
      <H title="Subscription" />
      <div className="rounded-2xl border border-line p-5"><p className="text-sm text-ink-muted">Current plan</p><p className="font-serif text-2xl">{profile.plan === "plus" ? "FollowMyDay Plus" : "Free"}</p></div>
      <div className="rounded-2xl bg-peach-soft p-5">
        <p className="font-medium">FollowMyDay Plus is coming soon</p>
        <p className="mt-1 text-sm text-ink-soft">AI planning assistant, advanced analytics, premium templates and more. Payments aren’t switched on yet.</p>
        <Button className="mt-3" disabled>Upgrade (coming soon)</Button>
      </div>
    </div>
  );
}

function DataSection() {
  return (
    <div className="space-y-4">
      <H title="Data export" body="Download everything you’ve created as a JSON file: tasks, events, notes, habits, goals, routines and more." />
      <a href="/api/export" className="inline-flex h-10 items-center gap-2 rounded-xl bg-terracotta px-4 font-medium text-white hover:bg-terracotta-dark"><Download className="size-4" />Download my data</a>
    </div>
  );
}
