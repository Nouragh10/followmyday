"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Modal, VisibilityPicker, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { SPACE_COLORS, SPACE_ICONS } from "@/lib/constants";
import { cn, errorMessage } from "@/lib/utils";
import type { Space, Visibility } from "@/lib/types";
import { SPACE_BG, SPACE_ICON } from "./spaceStyle";

export function SpaceDialog({ open, onClose, edit }: { open: boolean; onClose: () => void; edit?: Space }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>("folder");
  const [color, setColor] = useState<string>("peach");
  const [visibility, setVisibility] = useState<Visibility>("only_me");
  const [cover, setCover] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(edit?.name ?? ""); setIcon(edit?.icon ?? "folder"); setColor(edit?.color ?? "peach");
    setVisibility(edit?.visibility ?? "only_me"); setCover(null); setError(null);
  }, [open, edit]);

  async function save() {
    if (!name.trim()) return setError("Name your space");
    if (cover && cover.size > 5 * 1024 * 1024) return setError("Cover image must be under 5 MB");
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      let cover_url = edit?.cover_url ?? null;
      if (cover) {
        const { data: { user } } = await sb.auth.getUser();
        const path = `${user!.id}/space-${Date.now()}.${cover.name.split(".").pop()}`;
        const { error } = await sb.storage.from("covers").upload(path, cover, { upsert: true });
        if (error) throw error;
        cover_url = sb.storage.from("covers").getPublicUrl(path).data.publicUrl;
      }
      const row = { name: name.trim(), icon, color, visibility, cover_url };
      if (edit) {
        const { error } = await sb.from("spaces").update(row).eq("id", edit.id);
        if (error) throw error;
        toast.success("Space updated");
        router.refresh();
      } else {
        const { data, error } = await sb.from("spaces").insert(row).select("id").single();
        if (error) throw error;
        toast.success(`“${name.trim()}” created`);
        router.push(`/spaces/${data.id}`);
        router.refresh();
      }
      onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={edit ? "Edit space" : "New space"} description="A home for one area of your life, with its own tasks, notes, goals and habits."
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>{edit ? "Save" : "Create space"}</Button></>}>
      <div className="space-y-5">
        <Field label="Name" htmlFor="s-name" error={error}><Input id="s-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. Study" /></Field>
        <Field label="Icon">
          <div className="flex flex-wrap gap-2">
            {SPACE_ICONS.map((k) => { const I = SPACE_ICON[k]; return (
              <button key={k} type="button" aria-label={k} aria-pressed={icon === k} onClick={() => setIcon(k)}
                className={cn("grid size-10 place-items-center rounded-xl border", icon === k ? "border-terracotta/50 ring-2 ring-peach" : "border-line", SPACE_BG[color])}><I className="size-5" /></button>
            ); })}
          </div>
        </Field>
        <Field label="Color">
          <div className="flex gap-2">{SPACE_COLORS.map((c) => (
            <button key={c} type="button" aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)}
              className={cn("size-9 rounded-full border-2", SPACE_BG[c], color === c ? "border-terracotta" : "border-transparent")} />
          ))}</div>
        </Field>
        <Field label="Cover image" hint="Optional · JPG or PNG under 5 MB">
          <input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] ?? null)} className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-peach file:px-3 file:py-1.5 file:text-terracotta-dark" />
        </Field>
        <Field label="Who can see this space"><VisibilityPicker value={visibility} onChange={setVisibility} compact /></Field>
      </div>
    </Modal>
  );
}
