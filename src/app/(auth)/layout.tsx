import Image from "next/image";
import { Logo } from "@/components/Logo";
import { ToastProvider } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <div className="grid min-h-screen lg:grid-cols-2">
        <div className="flex flex-col px-6 py-8 sm:px-12">
          <Logo />
          <div className="flex flex-1 items-center justify-center py-10"><div className="w-full max-w-md">{children}</div></div>
        </div>
        <div className="relative hidden flex-col justify-center gap-8 overflow-hidden bg-gradient-to-br from-peach-soft via-peach to-[#EFC7AE] px-14 lg:flex">
          <div className="relative h-44 w-full max-w-xl overflow-hidden rounded-3xl shadow-[var(--shadow-lift)] ring-1 ring-white/60">
            <Image src="/images/morning-wide.jpg" alt="" fill priority className="object-cover" sizes="600px" />
          </div>
          <div className="grid max-w-xl grid-cols-3 gap-3">
            {[["Morning routine", "bg-white/70", "7:00 AM"], ["Study session", "bg-lavender", "9:00 AM"], ["Gym with Sara", "bg-sage", "6:00 PM"]].map(([t, c, h]) => (
              <div key={t} className={`rounded-2xl px-4 py-3 ${c}`}><p className="text-sm font-medium text-ink">{t}</p><p className="text-xs text-ink-soft">{h}</p></div>
            ))}
          </div>
          <blockquote className="max-w-xl">
            <p className="font-serif text-4xl leading-tight text-ink">Plan your day.<br />Grow together.</p>
            <p className="mt-3 text-ink-soft">Your planner, with your favourite people beside you.</p>
          </blockquote>
        </div>
      </div>
    </ToastProvider>
  );
}
