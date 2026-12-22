"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, LayoutList, Columns3, Clock, Search, UserPlus } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Avatar, Button, Chip, Field, Input, VisibilityPicker, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { INTERESTS, PRODUCTIVITY_GOALS } from "@/lib/constants";
import { cn, errorMessage, nameOf } from "@/lib/utils";
import type { MiniProfile, Profile, Visibility } from "@/lib/types";
import { uploadImage } from "@/components/app/SettingsView";

const STEPS = ["Username", "Photo", "Interests", "Goals", "Layout", "Privacy", "First space", "Friends"] as const;
const SPACE_SUGGESTIONS = [
  { name: "Study", icon: "book-open", color: "lavender" }, { name: "Work", icon: "briefcase", color: "peach" },
  { name: "Fitness", icon: "dumbbell", color: "sage" }, { name: "Personal", icon: "heart", color: "blush" }, { name: "Travel", icon: "plane", color: "sand" },
];

export function Onboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [username, setUsername] = useState(profile.username ?? "");
  const [displayName, setDisplayName] = useState(profile.display_name ?? "");
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [uploading, setUploading] = useState(false);
  const [interests, setInterests] = useState<string[]>(profile.interests);
  const [goals, setGoals] = useState<string[]>(profile.productivity_goals);
  const [layout, setLayout] = useState(profile.planner_layout);
  const [visibility, setVisibility] = useState<Visibility>("only_me");
  const [spaces, setSpaces] = useState<string[]>(["Study", "Personal"]);
  const [customSpace, setCustomSpace] = useState("");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<MiniProfile[]>([]);
  const [requested, setRequested] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [referrer, setReferrer] = useState<MiniProfile | null>(null);
  const sb = supabaseBrowser();

  useEffect(() => {
    let ref: string | null = null;
    try { ref = localStorage.getItem("fmd.ref"); } catch {}
    if (!ref) return;
    sb.from("profiles").select("id,username,display_name,avatar_url").eq("username", ref).neq("id", profile.id).maybeSingle()
      .then(({ data }) => setReferrer((data as MiniProfile) ?? null));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step !== 7 || q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      const term = q.trim().replace(/[%_,()@]/g, "");
      const { data } = await sb.from("profiles").select("id,username,display_name,avatar_url").or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).neq("id", profile.id).not("username", "is", null).limit(8);
      setResults((data as MiniProfile[]) ?? []);
    }, 250);
    return () => clearTimeout(t);
  }, [q, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function next() {
    setSaving(true);
    try {
      if (step === 0) {
        const u = username.trim().toLowerCase();
        if (!/^[a-z0-9_.]{3,24}$/.test(u)) { setUsernameError("3–24 characters: letters, numbers, dots or underscores"); return; }
        const { error } = await sb.from("profiles").update({ username: u, display_name: displayName.trim() || null }).eq("id", profile.id);
        if (error) { setUsernameError(error.code === "23505" ? "That username is taken" : error.message); return; }
        setUsernameError(null);
      }
      if (step === 1) await sb.from("profiles").update({ avatar_url: avatar }).eq("id", profile.id);
      if (step === 2) await sb.from("profiles").update({ interests }).eq("id", profile.id);
      if (step === 3) await sb.from("profiles").update({ productivity_goals: goals }).eq("id", profile.id);
      if (step === 4) await sb.from("profiles").update({ planner_layout: layout }).eq("id", profile.id);
      if (step === 5) await sb.from("profiles").update({ default_visibility: visibility }).eq("id", profile.id);
      if (step === 6) {
        const names = [...spaces, ...(customSpace.trim() ? [customSpace.trim()] : [])];
        if (names.length) {
          const { error } = await sb.from("spaces").insert(names.map((n, i) => {
            const s = SPACE_SUGGESTIONS.find((x) => x.name === n);
            return { name: n, icon: s?.icon ?? "folder", color: s?.color ?? "peach", position: i };
          }));
          if (error) throw error;
        }
      }
      if (step === STEPS.length - 1) return finish();
      setStep((s) => s + 1);
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  }

  async function finish() {
    const { error } = await sb.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", profile.id);
    if (error) return toast.error(error.message);
    try { localStorage.removeItem("fmd.ref"); } catch {}
    router.replace("/today");
    router.refresh();
  }

  async function addFriend(p: MiniProfile) {
    const { error } = await sb.rpc("send_friend_request", { p_user: p.id });
    if (error) return toast.error(errorMessage(error));
    setRequested((r) => [...r, p.id]);
  }

  const optional = step > 0;
  const inviteLink = typeof window !== "undefined" ? `${location.origin}/u/${username}` : "";

  return (
    <div className="min-h-screen bg-cream">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
        <Logo href="/" />
        <span className="text-sm text-ink-muted">Step {step + 1} of {STEPS.length}</span>
      </header>
      <div className="mx-auto max-w-3xl px-5">
        <div className="flex gap-1.5" aria-hidden>{STEPS.map((s, i) => <span key={s} className={cn("h-1.5 flex-1 rounded-full transition", i <= step ? "bg-terracotta" : "bg-line")} />)}</div>
      </div>
      <main key={step} className="animate-fade-up mx-auto max-w-xl px-5 pt-12 pb-32">
        {step === 0 && <>
          <h1 className="text-4xl font-semibold">Welcome! What should we call you?</h1>
          <p className="mt-2 text-ink-soft">Friends will find you by your username.</p>
          <div className="mt-8 space-y-4">
            <Field label="Your name" htmlFor="dn"><Input id="dn" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Norah" maxLength={60} /></Field>
            <Field label="Username" htmlFor="un" error={usernameError} hint="Lowercase letters, numbers, dots and underscores">
              <div className="relative"><span className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-muted">@</span>
                <Input id="un" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} className="pl-8" aria-invalid={!!usernameError} autoCapitalize="none" /></div>
            </Field>
          </div>
        </>}
        {step === 1 && <>
          <h1 className="text-4xl font-semibold">Add a profile picture</h1>
          <p className="mt-2 text-ink-soft">Help friends recognize you.</p>
          <div className="mt-8 flex flex-col items-center gap-4">
            <Avatar src={avatar} name={displayName || username} size={128} />
            <label className="cursor-pointer">
              <span className="inline-flex h-10 items-center rounded-xl bg-peach px-4 font-medium text-terracotta-dark hover:bg-[#F0D2C0]">{uploading ? "Uploading…" : avatar ? "Choose another" : "Upload photo"}</span>
              <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                setUploading(true);
                try { setAvatar(await uploadImage("avatars", profile.id, f)); } catch (err) { toast.error(errorMessage(err)); } finally { setUploading(false); }
              }} />
            </label>
          </div>
        </>}
        {step === 2 && <>
          <h1 className="text-4xl font-semibold">What are you into?</h1>
          <p className="mt-2 text-ink-soft">We’ll tailor Discover to you.</p>
          <div className="mt-8 flex flex-wrap gap-2">{INTERESTS.map((i) => <Chip key={i} active={interests.includes(i)} onClick={() => toggle(interests, setInterests, i)}>{i}</Chip>)}</div>
        </>}
        {step === 3 && <>
          <h1 className="text-4xl font-semibold">What do you want to work on?</h1>
          <div className="mt-8 grid gap-2 sm:grid-cols-2">{PRODUCTIVITY_GOALS.map((g) => (
            <button key={g} onClick={() => toggle(goals, setGoals, g)} aria-pressed={goals.includes(g)}
              className={cn("flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition", goals.includes(g) ? "border-terracotta/40 bg-peach" : "border-line bg-white/60 hover:border-line-strong")}>
              {g}{goals.includes(g) && <Check className="size-4 text-terracotta" />}</button>
          ))}</div>
        </>}
        {step === 4 && <>
          <h1 className="text-4xl font-semibold">How do you like to plan?</h1>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {([["timeline", "Timeline", "Hour by hour", Clock], ["list", "List", "Simple checklist", LayoutList], ["board", "Board", "Week at a glance", Columns3]] as const).map(([v, l, d, I]) => (
              <button key={v} onClick={() => setLayout(v)} aria-pressed={layout === v}
                className={cn("rounded-2xl border p-5 text-left transition", layout === v ? "border-terracotta/40 bg-peach" : "border-line bg-white/60 hover:border-line-strong")}>
                <I className="mb-3 size-6 text-terracotta" /><p className="font-medium">{l}</p><p className="text-sm text-ink-muted">{d}</p>
              </button>
            ))}
          </div>
        </>}
        {step === 5 && <>
          <h1 className="text-4xl font-semibold">Who sees your plans?</h1>
          <p className="mt-2 text-ink-soft">This is the default for new items. You can change it on anything, anytime. Private is the safest place to start.</p>
          <div className="mt-8"><VisibilityPicker value={visibility} onChange={setVisibility} /></div>
        </>}
        {step === 6 && <>
          <h1 className="text-4xl font-semibold">Create your first spaces</h1>
          <p className="mt-2 text-ink-soft">Spaces keep each area of your life organized.</p>
          <div className="mt-8 flex flex-wrap gap-2">{SPACE_SUGGESTIONS.map((s) => <Chip key={s.name} active={spaces.includes(s.name)} onClick={() => toggle(spaces, setSpaces, s.name)}>{s.name}</Chip>)}</div>
          <Field label="Or name your own" className="mt-6"><Input value={customSpace} onChange={(e) => setCustomSpace(e.target.value)} placeholder="e.g. Ramadan" maxLength={40} /></Field>
        </>}
        {step === 7 && <>
          <h1 className="text-4xl font-semibold">Find your friends</h1>
          <p className="mt-2 text-ink-soft">Planning is better together.</p>
          {referrer && (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-terracotta/30 bg-peach-soft p-4">
              <Avatar src={referrer.avatar_url} name={nameOf(referrer)} size={48} />
              <span className="flex-1"><span className="block text-xs text-ink-muted">You joined through</span><b className="block">{nameOf(referrer)}</b><span className="text-sm text-ink-muted">@{referrer.username}</span></span>
              <Button size="sm" variant={requested.includes(referrer.id) ? "ghost" : "primary"} disabled={requested.includes(referrer.id)} onClick={() => addFriend(referrer)}>
                {requested.includes(referrer.id) ? <><Check className="size-4" />Sent</> : <><UserPlus className="size-4" />Add friend</>}</Button>
            </div>
          )}
          <div className="relative mt-8"><Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @username" className="pl-10" /></div>
          <ul className="mt-3 divide-y divide-line">{results.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3"><Avatar src={p.avatar_url} name={nameOf(p)} size={38} />
              <span className="flex-1"><b className="block font-medium">{nameOf(p)}</b><span className="text-sm text-ink-muted">@{p.username}</span></span>
              <Button size="sm" variant={requested.includes(p.id) ? "ghost" : "primary"} disabled={requested.includes(p.id)} onClick={() => addFriend(p)}>
                {requested.includes(p.id) ? <><Check className="size-4" />Sent</> : <><UserPlus className="size-4" />Add</>}</Button></li>
          ))}</ul>
          <div className="mt-6 rounded-2xl border border-line bg-white/60 p-4">
            <p className="font-medium">Invite friends</p>
            <p className="mb-3 text-sm text-ink-muted">Share your profile link. When friends join through it, you’re suggested as their first friend.</p>
            <div className="flex gap-2"><Input readOnly value={inviteLink} className="h-10 text-sm" aria-label="Invite link" />
              <Button variant="soft" className="h-10" onClick={() => navigator.clipboard?.writeText(inviteLink).then(() => toast.success("Link copied"))}><Copy className="size-4" /></Button></div>
          </div>
        </>}
      </main>
      <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-cream/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-4">
          {step > 0 && <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={saving}><ArrowLeft className="size-4" />Back</Button>}
          <span className="flex-1" />
          {optional && <Button variant="ghost" onClick={() => step === STEPS.length - 1 ? finish() : setStep((s) => s + 1)} disabled={saving}>Skip</Button>}
          <Button onClick={next} loading={saving} disabled={uploading}>{step === STEPS.length - 1 ? "Start planning" : "Continue"}<ArrowRight className="size-4" /></Button>
        </div>
      </footer>
    </div>
  );
}
