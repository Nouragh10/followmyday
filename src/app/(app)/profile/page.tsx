import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";

export default async function MyProfile() {
  const { profile } = await requireUser();
  redirect(`/friends/${profile.username}`);
}
