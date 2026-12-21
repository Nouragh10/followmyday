import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { SetupNotice } from "@/components/SetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = { title: "Log in" };
export default function LoginPage() {
  return isSupabaseConfigured ? <Suspense><AuthForm mode="login" /></Suspense> : <SetupNotice />;
}
