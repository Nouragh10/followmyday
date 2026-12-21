"use client";

import Image from "next/image";
import Link from "next/link";
import { Layers, UserX } from "lucide-react";
import { Card, EmptyState } from "@/components/ui";

const SOON = [["notebook.jpg", "Weekly reset"], ["study-desk.jpg", "University planner"], ["coffee.jpg", "Interview prep"], ["ramadan.jpg", "Ramadan planner"]];

export function TemplatesComingSoon() {
  return (
    <Card className="p-6">
      <EmptyState icon={Layers} title="The template library is being built"
        body="Functional templates (university planner, job tracker, weekly reset, Ramadan planner and more), plus publishing your own, arrive in the next build phase. Until then, create a routine from the New menu." />
      <div className="mt-4 grid grid-cols-2 gap-3 opacity-70 sm:grid-cols-4">
        {SOON.map(([img, t]) => (
          <div key={t} className="overflow-hidden rounded-2xl border border-line">
            <div className="relative h-20"><Image src={`/images/${img}`} alt="" fill className="object-cover" sizes="25vw" /></div>
            <p className="p-2.5 text-sm font-medium">{t}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function ProfileUnavailable() {
  return (
    <Card className="mx-auto max-w-xl p-6">
      <EmptyState icon={UserX} title="Profile not available" body="This person doesn’t exist or isn’t available to you."
        action={<Link href="/friends" className="text-terracotta hover:underline">Back to friends</Link>} />
    </Card>
  );
}
