import { redirect } from "next/navigation";
import { Onboarding } from "@/components/Onboarding";
import { ToastProvider } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Welcome" };

export default async function OnboardingPage() {
  const { profile } = await requireUser({ allowUnonboarded: true });
  if (profile.onboarded_at) redirect("/today");
  return <ToastProvider><Onboarding profile={profile} /></ToastProvider>;
}
