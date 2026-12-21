import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/supabase/config";

/** Permanently deletes the signed-in user. Uses the service role key, which only exists on the server. */
export async function POST() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Account deletion isn’t configured on this server." }, { status: 501 });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false } });
  // Remove stored files, then the auth user (profile and all content cascade).
  for (const bucket of ["avatars", "covers", "vision"]) {
    const { data } = await admin.storage.from(bucket).list(user.id);
    if (data?.length) await admin.storage.from(bucket).remove(data.map((f) => `${user.id}/${f.name}`));
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
