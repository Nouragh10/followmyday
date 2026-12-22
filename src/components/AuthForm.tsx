"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Mail } from "lucide-react";
import { Button, Field, Input, useToast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.1 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"/></svg>
);
const AppleIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" aria-hidden fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9zM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z"/></svg>
);

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState<null | "email" | "google" | "apple">(null);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [sent, setSent] = useState(false);
  const next = params.get("next") || "/today";

  // Remember who shared their profile link, so onboarding can suggest them as a friend.
  useEffect(() => {
    const ref = params.get("ref");
    if (ref && /^[a-z0-9_.]{3,24}$/i.test(ref)) { try { localStorage.setItem("fmd.ref", ref.toLowerCase()); } catch {} }
  }, [params]);

  function validate() {
    const e: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = "Enter a valid email address";
    if (password.length < 8) e.password = "Use at least 8 characters";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) return;
    setLoading("email");
    const supabase = supabaseBrowser();
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: `${location.origin}/auth/callback?next=/onboarding` },
        });
        if (error) throw error;
        if (!data.session) { setSent(true); return; }
        router.replace("/onboarding");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(next);
        router.refresh();
      }
    } catch (e) {
      const msg = errorMessage(e);
      setErrors({ form: /invalid login/i.test(msg) ? "That email and password don’t match." : msg });
    } finally {
      setLoading(null);
    }
  }

  async function oauth(provider: "google" | "apple") {
    setLoading(provider);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setLoading(null);
      toast.error(/not enabled|unsupported provider/i.test(error.message)
        ? `${provider === "google" ? "Google" : "Apple"} sign-in isn’t set up yet. Use email for now.`
        : error.message);
    }
  }

  if (sent) {
    return (
      <div className="animate-fade-up text-center">
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-peach text-terracotta"><Mail className="size-7" /></span>
        <h1 className="text-3xl font-semibold">Check your inbox</h1>
        <p className="mt-3 text-ink-soft">We sent a confirmation link to <b>{email}</b>. Open it to finish creating your account.</p>
        <Button variant="ghost" className="mt-6" onClick={() => setSent(false)}>Use a different email</Button>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-4xl font-semibold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="mt-2 text-ink-soft">{mode === "login" ? "Pick up right where you left off." : "Free forever. Private by default."}</p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Button type="button" variant="secondary" className="h-11 border-line text-ink" onClick={() => oauth("google")} loading={loading === "google"} disabled={!!loading}>
          {loading !== "google" && <GoogleIcon />} Google
        </Button>
        <Button type="button" variant="secondary" className="h-11 border-line text-ink" onClick={() => oauth("apple")} loading={loading === "apple"} disabled={!!loading}>
          {loading !== "apple" && <AppleIcon />} Apple
        </Button>
      </div>
      <div className="my-6 flex items-center gap-3 text-sm text-ink-muted"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>

      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} placeholder="you@example.com" />
        </Field>
        <Field label={<span className="flex justify-between">Password{mode === "login" && <Link href="/reset" className="font-normal text-terracotta hover:underline">Forgot?</Link>}</span>} htmlFor="password" error={errors.password}>
          <div className="relative">
            <Input id="password" type={show ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} className="pr-11" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-muted hover:text-ink">
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        {errors.form && <p role="alert" className="rounded-xl bg-[#FDF2F0] px-3 py-2 text-sm text-danger">{errors.form}</p>}
        <Button type="submit" size="lg" className="w-full" loading={loading === "email"} disabled={!!loading}>
          {mode === "login" ? "Log In" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">
        {mode === "login" ? <>New here? <Link href="/signup" className="font-medium text-terracotta hover:underline">Create an account</Link></>
          : <>Already have an account? <Link href="/login" className="font-medium text-terracotta hover:underline">Log in</Link></>}
      </p>
    </div>
  );
}
