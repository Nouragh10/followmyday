import Link from "next/link";
import { Logo } from "@/components/Logo";

export function InfoPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5"><Logo /><Link href="/" className="text-sm text-terracotta hover:underline">Back home</Link></header>
      <main className="mx-auto max-w-3xl px-5 pt-8 pb-20">
        <h1 className="mb-6 text-4xl font-semibold">{title}</h1>
        <div className="space-y-4 text-[17px] leading-relaxed text-ink-soft [&_h2]:mt-8 [&_h2]:font-sans [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc">{children}</div>
      </main>
    </div>
  );
}
