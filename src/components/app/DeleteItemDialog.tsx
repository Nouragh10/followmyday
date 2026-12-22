"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Trash2 } from "lucide-react";
import { Button, Modal, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";
import type { Recurrence } from "@/lib/types";

/**
 * Delete a task or event. For repeating items, choose between skipping just
 * one day (stored as an exception date on the rule) or deleting every repeat.
 */
export function DeleteItemDialog({ kind, id, title, recurrence, date, onClose, onDeleted }: {
  kind: "task" | "event"; id: string; title: string; recurrence: Recurrence | null;
  date?: string | null; onClose: () => void; onDeleted: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<null | "one" | "all">(null);
  const table = kind === "task" ? "tasks" : "events";
  const repeats = !!recurrence;
  const dayLabel = date ? format(parseISO(date), "EEE, MMM d") : "this day";

  async function deleteAll() {
    setBusy("all");
    const { error } = await supabaseBrowser().from(table).delete().eq("id", id);
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success(repeats ? `Deleted “${title}” and all its repeats` : `Deleted “${title}”`);
    onDeleted();
  }

  async function deleteOne() {
    if (!date || !recurrence) return;
    setBusy("one");
    const sb = supabaseBrowser();
    const exdates = [...new Set([...(recurrence.exdates ?? []), date])];
    const { error } = await sb.from(table).update({ recurrence: { ...recurrence, exdates } }).eq("id", id);
    if (!error && kind === "task") await sb.from("task_completions").delete().eq("task_id", id).eq("date", date);
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success(`Removed “${title}” on ${dayLabel}`);
    onDeleted();
  }

  return (
    <Modal open onClose={onClose} size="sm" title={`Delete this ${kind}?`}
      description={repeats ? `“${title}” repeats. Remove just ${dayLabel}, or every repeat?` : `“${title}” will be permanently deleted.`}
      footer={repeats ? (
        <>
          <Button variant="ghost" onClick={onClose} disabled={!!busy}>Cancel</Button>
          {date && <Button variant="secondary" onClick={deleteOne} loading={busy === "one"} disabled={!!busy}>Only {dayLabel}</Button>}
          <Button variant="danger" onClick={deleteAll} loading={busy === "all"} disabled={!!busy}><Trash2 className="size-4" />All repeats</Button>
        </>
      ) : (
        <>
          <Button variant="ghost" onClick={onClose} disabled={!!busy}>Cancel</Button>
          <Button variant="danger" onClick={deleteAll} loading={busy === "all"} data-autofocus><Trash2 className="size-4" />Delete</Button>
        </>
      )}>
      <p className="text-sm text-ink-muted">This can’t be undone.{kind === "task" ? " If you might need it later, archive it instead." : ""}</p>
    </Modal>
  );
}
