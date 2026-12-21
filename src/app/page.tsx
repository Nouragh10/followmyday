import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bookmark, Calendar, Camera, Check, ChevronDown, CirclePlay, Music2, Sparkles, Target, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { DashboardPreview } from "@/components/landing/DashboardPreview";
import { ProductDemo } from "@/components/landing/ProductDemo";

const FEATURES = [
  { icon: Calendar, title: "Personal Planning", body: "Daily, weekly and monthly planner" },
  { icon: Users, title: "Stay Connected", body: "See friends’ plans and progress" },
  { icon: Target, title: "Build Better Habits", body: "Track habits and stay consistent" },
  { icon: Sparkles, title: "Get Inspired", body: "Discover and copy routines" },
];

const ROUTINES = [
  { img: "morning.jpg", title: "Productive Morning Routine", by: "Lina", saves: "12.4k", tags: ["Morning", "Focus", "Wellness"] },
  { img: "study.jpg", title: "University Study Plan", by: "Omar", saves: "8.9k", tags: ["Study", "Student", "Productivity"] },
  { img: "fitness.jpg", title: "Fitness & Wellness Routine", by: "Sara", saves: "6.1k", tags: ["Fitness", "Health", "Routine"] },
  { img: "travel.jpg", title: "Travel Planning Flow", by: "Huda", saves: "5.3k", tags: ["Travel", "Planning", "Lifestyle"] },
];

const TEMPLATES = [
  { img: "notebook.jpg", title: "Weekly Reset", body: "Review, tidy, plan the week ahead." },
  { img: "coffee.jpg", title: "Interview Prep Planner", body: "Applications, mock interviews and follow-ups." },
  { img: "ramadan.jpg", title: "Ramadan Planner", body: "Suhoor, prayers, Quran goals and iftar plans." },
  { img: "study-desk.jpg", title: "Job Application Tracker", body: "Every role, stage and deadline in one place." },
];

const TAG_COLORS = ["bg-blush text-blush-ink", "bg-lavender text-lavender-ink", "bg-peach text-terracotta-dark"];

const FAQ = [
  ["Is my planner private?", "Yes. Everything you create is private by default. You decide, item by item, whether something is visible to only you, selected friends, all friends, or the public, and that rule is enforced by the database itself, not just the interface."],
  ["Can friends edit my plans?", "Never without your permission. Friends can like, comment, send encouragement or join an activity you invite them to; a joined activity is copied into their own planner."],
  ["What does FollowMyDay Plus add?", "The AI planning assistant, advanced analytics and habit insights, premium templates, extra dashboard layouts and more vision board customization. Everything social stays free."],
  ["Does it sync with Google or Apple Calendar?", "Calendar sync is on the roadmap. You’ll be able to connect it from Settings → Connected calendars once it launches."],
  ["Is there a mobile app?", "FollowMyDay works beautifully in any mobile browser today. Native apps are planned."],
];

export default function Landing() {
  return (
    <div className="bg-cream">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5">
          <Logo />
          <nav className="hidden items-center gap-1 text-[15px] text-ink-soft md:flex" aria-label="Main">
            {[["Features", "#features"], ["Discover", "#routines"], ["Templates", "#templates"], ["Pricing", "#pricing"], ["FAQ", "#faq"]].map(([l, h]) => (
              <a key={l} href={h} className="rounded-xl px-3 py-2 hover:bg-cream-2 hover:text-ink">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="rounded-xl px-4 py-2 text-[15px] font-medium text-ink-soft hover:bg-cream-2 hover:text-ink">Log In</Link>
            <Link href="/signup" className="hidden rounded-xl bg-terracotta px-4 py-2 text-[15px] font-medium text-white hover:bg-terracotta-dark sm:inline-flex">Get Started</Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-0 -z-0 bg-[radial-gradient(ellipse_at_top_right,#F5DED0_0%,transparent_55%)]" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pt-14 pb-20 lg:grid-cols-[1fr_1.15fr] lg:pt-20">
            <div className="animate-fade-up">
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-3 py-1 text-sm text-ink-soft">
                <Sparkles className="size-4 text-terracotta" /> Plan your day. Grow together.
              </p>
              <h1 className="text-5xl leading-[1.05] font-semibold sm:text-6xl">
                Plan, track, and share your life with{" "}
                <span className="relative whitespace-nowrap">friends
                  <svg aria-hidden viewBox="0 0 200 12" className="absolute -bottom-2 left-0 w-full text-terracotta-light"><path d="M2 8c50-6 140-8 196-2" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>
                </span>
              </h1>
              <p className="mt-6 max-w-lg text-lg text-ink-soft">
                A social planner to organize your day, build habits, reach your goals, and get inspired by the people you love.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className="inline-flex h-13 items-center gap-2 rounded-2xl bg-terracotta px-6 text-lg font-medium text-white shadow-sm hover:bg-terracotta-dark">
                  Get Started for Free <ArrowRight className="size-5" />
                </Link>
                <Link href="/login" className="inline-flex h-13 items-center rounded-2xl border border-terracotta/60 bg-white/60 px-6 text-lg font-medium text-terracotta hover:bg-peach-soft">
                  Log In
                </Link>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-soft">
                {["Plan your day", "Track goals", "Share with friends", "Discover routines"].map((x) => (
                  <li key={x} className="flex items-center gap-1.5"><Check className="size-4 text-terracotta" />{x}</li>
                ))}
              </ul>
            </div>
            <DashboardPreview />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-y border-line/70 bg-white/40">
          <div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex items-center gap-4">
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-peach-soft text-terracotta"><f.icon className="size-7" strokeWidth={1.6} /></span>
                <div><h3 className="font-sans text-lg font-semibold">{f.title}</h3><p className="text-ink-soft">{f.body}</p></div>
              </div>
            ))}
          </div>
        </section>

        {/* Demo */}
        <section className="mx-auto max-w-7xl px-5 py-24">
          <p className="text-sm font-semibold tracking-widest text-terracotta uppercase">How it works</p>
          <h2 className="mt-2 mb-10 max-w-2xl text-4xl font-semibold">Your own planner, with your favourite people beside you.</h2>
          <ProductDemo />
        </section>

        {/* Routines */}
        <section id="routines" className="mx-auto max-w-7xl px-5 pb-20">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="text-3xl font-semibold">Popular community routines</h2>
            <Link href="/signup" className="hidden items-center gap-1.5 font-medium text-terracotta hover:underline sm:inline-flex">Explore Discover <ArrowRight className="size-4" /></Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROUTINES.map((r) => (
              <article key={r.title} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-white/70 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                <div className="relative h-36 overflow-hidden"><Image src={`/images/${r.img}`} alt="" fill sizes="(max-width:768px) 100vw, 25vw" className="object-cover transition duration-500 group-hover:scale-105" /></div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2"><h3 className="font-sans text-[17px] font-semibold">{r.title}</h3><Bookmark className="size-5 shrink-0 text-ink-soft" /></div>
                  <p className="mt-0.5 text-sm text-ink-muted">By {r.by} · {r.saves} saves</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">{r.tags.map((t, i) => <span key={t} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TAG_COLORS[i % 3]}`}>{t}</span>)}</div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Templates */}
        <section id="templates" className="bg-white/40 py-20">
          <div className="mx-auto max-w-7xl px-5">
            <h2 className="text-3xl font-semibold">Planner templates that actually work</h2>
            <p className="mt-2 max-w-xl text-ink-soft">Not printable PDFs. Every template becomes real, editable tasks, habits and goals in your own planner.</p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {TEMPLATES.map((t) => (
                <div key={t.title} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-cream">
                  <div className="relative h-28"><Image src={`/images/${t.img}`} alt="" fill sizes="25vw" className="object-cover" /></div>
                  <div className="p-4"><h3 className="font-sans font-semibold">{t.title}</h3><p className="mt-1 text-sm text-ink-soft">{t.body}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-5xl px-5 py-24">
          <h2 className="text-center text-4xl font-semibold">Simple pricing</h2>
          <p className="mx-auto mt-3 max-w-lg text-center text-ink-soft">Planning and friendship are free, forever. Upgrade when you want a little more magic.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-line bg-white/70 p-8">
              <h3 className="font-sans text-xl font-semibold">Free</h3>
              <p className="mt-2"><span className="font-serif text-5xl">$0</span><span className="text-ink-muted"> / forever</span></p>
              <ul className="mt-6 space-y-2.5">
                {["Daily planner & calendar", "Tasks and basic habit tracking", "Goal tracking", "All social features", "Free community templates"].map((x) => (
                  <li key={x} className="flex gap-2"><Check className="mt-0.5 size-5 text-terracotta" />{x}</li>
                ))}
              </ul>
              <Link href="/signup" className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-2xl border border-terracotta/60 font-medium text-terracotta hover:bg-peach-soft">Get started</Link>
            </div>
            <div className="relative rounded-3xl border border-terracotta/40 bg-peach-soft p-8">
              <span className="absolute -top-3 right-6 rounded-full bg-terracotta px-3 py-1 text-xs font-semibold text-white">Coming soon</span>
              <h3 className="font-sans text-xl font-semibold">FollowMyDay Plus</h3>
              <p className="mt-2"><span className="font-serif text-5xl">$5</span><span className="text-ink-muted"> / month</span></p>
              <ul className="mt-6 space-y-2.5">
                {["AI planning assistant", "Advanced analytics & habit insights", "Premium templates", "Extra dashboard layouts & customization", "Expanded vision boards"].map((x) => (
                  <li key={x} className="flex gap-2"><Check className="mt-0.5 size-5 text-terracotta" />{x}</li>
                ))}
              </ul>
              <Link href="/signup" className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-terracotta font-medium text-white hover:bg-terracotta-dark">Start free, upgrade later</Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 pb-24">
          <h2 className="mb-8 text-center text-4xl font-semibold">Questions, answered</h2>
          <div className="divide-y divide-line rounded-3xl border border-line bg-white/70">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium">
                  {q}<ChevronDown className="size-5 shrink-0 text-ink-soft transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-ink-soft">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-5 pb-16">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-peach-soft p-8 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4"><Sparkles className="size-10 text-terracotta" strokeWidth={1.4} />
              <div><h2 className="font-sans text-2xl font-semibold">Create your first plan today</h2><p className="text-ink-soft">Organize your day, set goals, and invite your friends.</p></div></div>
            <Link href="/signup" className="inline-flex h-12 items-center gap-2 rounded-2xl bg-terracotta px-6 font-medium text-white hover:bg-terracotta-dark">Start Planning <ArrowRight className="size-5" /></Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
          <div><Logo /><p className="mt-3 text-sm text-ink-soft">Plan your day. Grow together.</p></div>
          {[["Product", [["Features", "#features"], ["Templates", "#templates"], ["Pricing", "#pricing"]]],
            ["Community", [["Discover", "#routines"], ["Creators", "#routines"], ["Guidelines", "/guidelines"]]],
            ["Company", [["About", "/about"], ["Privacy", "/privacy"], ["Terms", "/terms"]]]].map(([h, links]) => (
            <div key={h as string}><p className="mb-2 font-semibold">{h as string}</p>
              <ul className="space-y-1.5 text-sm text-ink-soft">{(links as string[][]).map(([l, href]) => <li key={l}><a href={href} className="hover:text-ink">{l}</a></li>)}</ul></div>
          ))}
          <div className="flex gap-3 text-ink-soft">
            <a href="https://instagram.com" aria-label="Instagram" className="hover:text-terracotta"><Camera className="size-5" /></a>
            <a href="https://tiktok.com" aria-label="TikTok" className="hover:text-terracotta"><Music2 className="size-5" /></a>
            <a href="https://youtube.com" aria-label="YouTube" className="hover:text-terracotta"><CirclePlay className="size-5" /></a>
          </div>
        </div>
        <p className="pb-8 text-center text-xs text-ink-muted">© {new Date().getFullYear()} FollowMyDay.com</p>
      </footer>
    </div>
  );
}
