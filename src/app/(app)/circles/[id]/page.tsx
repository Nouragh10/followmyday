import { notFound } from "next/navigation";
import { CircleView } from "@/components/app/CircleView";

export const metadata = { title: "Circle" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <CircleView key={id} id={id} />;
}
