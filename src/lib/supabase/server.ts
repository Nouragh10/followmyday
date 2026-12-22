import "server-only";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "./config";
import type { Profile } from "../types";

/** Server client bound to the request's auth cookies. RLS applies. */
export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component; the proxy refreshes cookies instead.
        }
      },
    },
  });
}

/**
 * The signed-in user's id and email, verified from the session token.
 * getClaims() checks the token's signature locally (no round trip to Supabase Auth)
 * when the project uses asymmetric signing keys, and falls back to a network check otherwise.
 */
export async function currentUser(supabase: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  return c?.sub ? { id: c.sub as string, email: (c.email as string | undefined) ?? null } : null;
}

/** Signed-in user + profile, shared by the layout and the page within one request. */
const loadSession = cache(async () => {
  const supabase = await supabaseServer();
  const user = await currentUser(supabase);
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  return { supabase, user, profile };
});

/** Returns the signed-in user and profile, or redirects. */
export async function requireUser(opts: { allowUnonboarded?: boolean } = {}) {
  await connection(); // always render signed-in pages per request
  if (!isSupabaseConfigured) redirect("/setup");
  const { supabase, user, profile } = await loadSession();
  if (!user || !profile) redirect("/login");
  if (!opts.allowUnonboarded && !profile.onboarded_at) redirect("/onboarding");
  return { supabase, user, profile };
}
