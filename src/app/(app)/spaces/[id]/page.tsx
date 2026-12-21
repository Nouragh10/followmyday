import { notFound } from "next/navigation";
import { SpaceView } from "@/components/app/SpaceView";
import { requireUser } from "@/lib/supabase/server";
import type { Space } from "@/lib/types";

export default async function SpacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await supabase.from("spaces").select("*").eq("id", id).eq("owner_id", profile.id).maybeSingle<Space>();
  if (!data) notFound();
  return <SpaceView space={data} />;
}
