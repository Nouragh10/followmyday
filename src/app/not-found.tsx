import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 text-center">
      <div>
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-peach text-terracotta"><Compass className="size-7" /></span>
        <h1 className="text-4xl font-semibold">Page not found</h1>
        <p className="mt-2 text-ink-soft">This page wandered off. Let’s get you back to your day.</p>
        <Link href="/today" className="mt-6 inline-flex rounded-xl bg-terracotta px-5 py-2.5 font-medium text-white hover:bg-terracotta-dark">Go to Today</Link>
      </div>
    </div>
  );
}
