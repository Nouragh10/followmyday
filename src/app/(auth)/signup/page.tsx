import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { SetupNotice } from "@/components/SetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Create account" };
export default function SignupPage() {
  return isSupabaseConfigured ? <Suspense><AuthForm mode="signup" /></Suspense> : <SetupNotice />;
}
