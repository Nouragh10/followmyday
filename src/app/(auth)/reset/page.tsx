"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button, Field, Input, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";

/** Step 1: request a reset email. Step 2 (arrived from the email link with a session): set a new password. */
export default function ResetPage() {
  const router = useRouter();
  const toast = useToast();
  const [hasSession, setHasSession] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser().auth.getSession().then(({ data }) => setHasSession(!!data.session && location.search.includes("update")));
  }, []);

  async function request(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address");
    setLoading(true); setError(null);
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/auth/callback?next=/reset?update=1`,
    });
    setLoading(false);
    if (error) setError(error.message); else setSent(true);
  }

  async function update(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters");
    setLoading(true); setError(null);
    try {
      const { error } = await supabaseBrowser().auth.updateUser({ password });
      if (error) throw error;
      toast.success("Password updated");
      router.replace("/today");
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }

  if (sent) return (
    <div className="text-center">
      <CheckCircle2 className="mx-auto mb-3 size-10 text-sage-ink" />
      <h1 className="text-3xl font-semibold">Email sent</h1>
      <p className="mt-2 text-ink-soft">If an account exists for {email}, you’ll get a link to choose a new password.</p>
      <Link href="/login" className="mt-6 inline-block text-terracotta hover:underline">Back to log in</Link>
    </div>
  );

  return hasSession ? (
    <form onSubmit={update} className="space-y-4" noValidate>
      <h1 className="text-4xl font-semibold">Choose a new password</h1>
      <Field label="New password" htmlFor="pw" error={error}>
        <Input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={loading}>Update password</Button>
    </form>
  ) : (
    <form onSubmit={request} className="space-y-4" noValidate>
      <h1 className="text-4xl font-semibold">Reset your password</h1>
      <p className="text-ink-soft">We’ll email you a link to set a new one.</p>
      <Field label="Email" htmlFor="email" error={error}>
        <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={loading}>Send reset link</Button>
      <p className="text-center text-sm"><Link href="/login" className="text-terracotta hover:underline">Back to log in</Link></p>
    </form>
  );
}
