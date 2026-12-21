"use client";

import { Plus, Trash2 } from "lucide-react";
import { Avatar, Chip, Field, Input, Select } from "@/components/ui";
import { CATEGORIES } from "@/lib/constants";
import { cn, nameOf } from "@/lib/utils";
import type { MiniProfile, Recurrence } from "@/lib/types";
import { useApp } from "./AppContext";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function CategoryPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
      {CATEGORIES.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} onClick={() => onChange(c.id)}
          className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition",
            value === c.id ? `${c.bg} ${c.border} ${c.ink} font-medium` : "border-line bg-white/60 text-ink-soft hover:border-line-strong")}>
          <span className={cn("size-2 rounded-full", c.dot)} />{c.label}
        </button>
      ))}
    </div>
  );
}

export function RecurrenceEditor({ value, onChange, startDate }: { value: Recurrence | null; onChange: (v: Recurrence | null) => void; startDate?: string }) {
  const freq = value?.freq ?? "none";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(["none", "daily", "weekly", "monthly"] as const).map((f) => (
          <Chip key={f} active={freq === f} onClick={() => onChange(f === "none" ? null : {
            freq: f, interval: 1,
            byweekday: f === "weekly" ? [startDate ? new Date(startDate + "T12:00").getDay() : new Date().getDay()] : undefined,
          })}>
            {f === "none" ? "Doesn’t repeat" : f[0].toUpperCase() + f.slice(1)}
          </Chip>
        ))}
      </div>
      {value && (
        <div className="grid gap-3 rounded-2xl border border-line bg-white/50 p-3 sm:grid-cols-2">
          <Field label="Every">
            <div className="flex items-center gap-2">
              <Input type="number" min={1} max={30} value={value.interval ?? 1} className="w-20"
                onChange={(e) => onChange({ ...value, interval: Math.max(1, Number(e.target.value) || 1) })} />
              <span className="text-sm text-ink-soft">{value.freq === "daily" ? "day(s)" : value.freq === "weekly" ? "week(s)" : "month(s)"}</span>
            </div>
          </Field>
          <Field label="Until (optional)">
            <Input type="date" value={value.until ?? ""} min={startDate} onChange={(e) => onChange({ ...value, until: e.target.value || null })} />
          </Field>
          {value.freq === "weekly" && (
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-sm font-medium">On</p>
              <div className="flex gap-1.5">
                {WEEKDAYS.map((d, i) => {
                  const on = value.byweekday?.includes(i);
                  return (
                    <button key={i} type="button" aria-pressed={on} aria-label={["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][i]}
                      onClick={() => {
                        const set = new Set(value.byweekday ?? []);
                        if (on) set.delete(i); else set.add(i);
                        onChange({ ...value, byweekday: [...set].sort() });
                      }}
                      className={cn("size-9 rounded-full text-sm font-medium transition", on ? "bg-terracotta text-white" : "border border-line bg-white text-ink-soft hover:border-line-strong")}>
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const REMINDER_OPTIONS = [0, 5, 15, 30, 60, 1440];
export function ReminderPicker({ value, onChange }: { value: { minutes_before: number }[]; onChange: (v: { minutes_before: number }[]) => void }) {
  const has = (m: number) => value.some((r) => r.minutes_before === m);
  return (
    <div className="flex flex-wrap gap-2">
      {REMINDER_OPTIONS.map((m) => (
        <Chip key={m} active={has(m)} onClick={() => onChange(has(m) ? value.filter((r) => r.minutes_before !== m) : [...value, { minutes_before: m }])}>
          {m === 0 ? "At start" : m < 60 ? `${m} min before` : m === 60 ? "1 hour before" : "1 day before"}
        </Chip>
      ))}
    </div>
  );
}

export function SpaceSelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { spaces } = useApp();
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} aria-label="Space">
      <option value="">No space</option>
      {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </Select>
  );
}

export function GoalSelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { goals } = useApp();
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} aria-label="Goal">
      <option value="">Not linked to a goal</option>
      {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
    </Select>
  );
}

export function FriendPicker({ value, onChange, emptyHint = "Add friends first to share with them." }: {
  value: string[]; onChange: (v: string[]) => void; emptyHint?: string;
}) {
  const { friends } = useApp();
  if (!friends.length) return <p className="text-sm text-ink-muted">{emptyHint}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {friends.map((f: MiniProfile) => {
        const on = value.includes(f.id);
        return (
          <button key={f.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== f.id) : [...value, f.id])}
            className={cn("flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition", on ? "border-terracotta/40 bg-peach" : "border-line bg-white/60 hover:border-line-strong")}>
            <Avatar src={f.avatar_url} name={nameOf(f)} size={24} />{nameOf(f)}
          </button>
        );
      })}
    </div>
  );
}

export function ListEditor({ items, onChange, placeholder, addLabel }: {
  items: { id?: string; title: string; done?: boolean }[]; onChange: (v: { id?: string; title: string; done?: boolean }[]) => void; placeholder: string; addLabel: string;
}) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={it.id ?? `new-${i}`} className="flex items-center gap-2">
          <input type="checkbox" checked={!!it.done} onChange={(e) => onChange(items.map((x, j) => j === i ? { ...x, done: e.target.checked } : x))}
            className="size-4 accent-[var(--color-terracotta)]" aria-label={`Mark ${it.title || "item"} done`} />
          <Input value={it.title} placeholder={placeholder} className="h-10" onChange={(e) => onChange(items.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
          <button type="button" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))} className="grid size-9 shrink-0 place-items-center rounded-lg text-terracotta hover:bg-peach-soft"><Trash2 className="size-4" /></button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, { title: "" }])} className="flex items-center gap-1.5 text-sm font-medium text-terracotta hover:underline">
        <Plus className="size-4" />{addLabel}
      </button>
    </div>
  );
}

/** Replace selected-friend grants for one object. */
export async function saveGrants(sb: ReturnType<typeof import("@/lib/supabase/client").supabaseBrowser>, ownerId: string,
  type: string, id: string, visibility: string, friendIds: string[]) {
  await sb.from("visibility_grants").delete().eq("object_type", type).eq("object_id", id);
  if (visibility === "selected_friends" && friendIds.length) {
    const { error } = await sb.from("visibility_grants").insert(friendIds.map((g) => ({ owner_id: ownerId, object_type: type, object_id: id, grantee_id: g })));
    if (error) throw error;
  }
}
