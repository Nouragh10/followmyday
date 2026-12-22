import Link from "next/link";
import { Database } from "lucide-react";

export function SetupNotice() {
  return (
    <div className="rounded-3xl border border-line bg-white/70 p-8">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-peach text-terracotta"><Database className="size-6" /></span>
      <h1 className="text-3xl font-semibold">Connect Supabase to continue</h1>
      <p className="mt-3 text-ink-soft">
        Accounts, planners and friends are stored in Supabase. Add <code className="rounded bg-cream-2 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="rounded bg-cream-2 px-1">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to <code className="rounded bg-cream-2 px-1">.env.local</code>, run the migrations, and restart the server.
      </p>
      <Link href="/setup" className="mt-6 inline-flex rounded-xl bg-terracotta px-4 py-2.5 font-medium text-white hover:bg-terracotta-dark">See setup steps</Link>
    </div>
  );
}
