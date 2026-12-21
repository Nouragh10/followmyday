import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

const OWNED: [string, string][] = [
  ["spaces", "owner_id"], ["tasks", "owner_id"], ["task_completions", "owner_id"], ["events", "owner_id"], ["notes", "owner_id"],
  ["habits", "owner_id"], ["habit_logs", "owner_id"], ["goals", "owner_id"], ["routines", "owner_id"], ["templates", "owner_id"],
  ["vision_boards", "owner_id"], ["comments", "author_id"], ["likes", "user_id"], ["saves", "user_id"], ["encouragements", "sender_id"],
  ["follows", "follower_id"], ["blocks", "blocker_id"], ["notifications", "user_id"],
];

/** Downloads all of the signed-in user's own data as JSON. */
export async function GET() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), email: user.email };
  const { data: profile } = await sb.from("profiles").select("*").eq("id", user.id).single();
  out.profile = profile;
  for (const [table, col] of OWNED) {
    const { data, error } = await sb.from(table).select("*").eq(col, user.id);
    out[table] = error ? { error: error.message } : data;
  }
  const { data: goals } = await sb.from("goals").select("id, milestones(*)").eq("owner_id", user.id);
  out.milestones = (goals ?? []).flatMap((g) => g.milestones ?? []);
  const { data: tasks } = await sb.from("tasks").select("id, subtasks(*)").eq("owner_id", user.id);
  out.subtasks = (tasks ?? []).flatMap((t) => t.subtasks ?? []);
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="followmyday-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
