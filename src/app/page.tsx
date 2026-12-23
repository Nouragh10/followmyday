import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Camera, Check, ChevronDown, CirclePlay, Music2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Doodle, HandNote, Reveal } from "@/components/landing/Art";
import { DayScroll } from "@/components/landing/DayScroll";
import { Hero } from "@/components/landing/Hero";
import { Playground } from "@/components/landing/Playground";
import { FeatureNotes, RoutineRibbon } from "@/components/landing/Sections";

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
        <Hero />

        {/* Features as pinned notes */}
        <section id="features" className="relative bg-cream-2 pt-16 pb-24">
          <div className="mx-auto max-w-7xl px-5">
            <Reveal className="mb-12 flex flex-wrap items-end justify-between gap-4">
              <h2 className="max-w-xl text-4xl leading-tight font-semibold sm:text-5xl">Everything you need, <span className="font-normal text-terracotta italic">nothing you don’t</span>.</h2>
              <HandNote arrow="down-right" rotate={-4} className="hidden sm:inline-flex">hover the notes</HandNote>
            </Reveal>
            <FeatureNotes />
          </div>
        </section>

        <DayScroll />

        {/* Try it */}
        <section className="paper-grain relative bg-cream py-24">
          <Doodle kind="squiggle" className="absolute top-10 right-[8%] hidden h-12 w-24 text-lavender-ink/40 sm:block" />
          <Doodle kind="star" fill className="absolute bottom-16 left-[4%] hidden size-8 text-terracotta-light sm:block" />
          <Reveal className="mx-auto max-w-7xl px-5"><Playground /></Reveal>
        </section>

        {/* Routines */}
        <section id="routines" className="overflow-hidden bg-cream-2 pt-20 pb-10">
          <div className="mx-auto max-w-7xl px-5">
            <Reveal className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold tracking-widest text-terracotta uppercase">Discover</p>
                <h2 className="mt-2 text-4xl font-semibold">Routines from real people</h2>
              </div>
              <div className="flex items-center gap-4">
                <HandNote arrow="none" rotate={-3} className="hidden md:inline-flex">drag me ⟷</HandNote>
                <Link href="/signup" className="inline-flex items-center gap-1.5 font-medium text-terracotta hover:underline">Explore Discover <ArrowRight className="size-4" /></Link>
              </div>
            </Reveal>
            <RoutineRibbon routines={ROUTINES} />
          </div>
        </section>

        {/* Templates */}
        <section id="templates" className="bg-cream py-24">
          <div className="mx-auto max-w-7xl px-5">
            <h2 className="text-4xl font-semibold">Planner templates that <span className="font-normal text-terracotta italic">actually</span> work</h2>
            <p className="mt-2 max-w-xl text-ink-soft">Not printable PDFs. Every template becomes real, editable tasks, habits and goals in your own planner.</p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {TEMPLATES.map((t, i) => (
                <Reveal key={t.title} delay={i * 80} className="group overflow-hidden rounded-[var(--radius-card)] border border-line bg-cream transition duration-300 hover:-translate-y-1.5 hover:shadow-[var(--shadow-lift)]">
                  <div className="relative h-32 overflow-hidden"><Image src={`/images/${t.img}`} alt="" fill sizes="25vw" className="object-cover transition duration-700 group-hover:scale-110" /></div>
                  <div className="p-4"><h3 className="font-sans font-semibold">{t.title}</h3><p className="mt-1 text-sm text-ink-soft">{t.body}</p></div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-5xl px-5 py-24">
          <h2 className="text-center text-4xl font-semibold">Simple pricing</h2>
          <p className="mx-auto mt-3 max-w-lg text-center text-ink-soft">Planning and friendship are free, forever. Upgrade when you want a little more magic.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <Reveal className="rounded-3xl border border-line bg-white/70 p-8 transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
              <h3 className="font-sans text-xl font-semibold">Free</h3>
              <p className="mt-2"><span className="font-serif text-5xl">$0</span><span className="text-ink-muted"> / forever</span></p>
              <ul className="mt-6 space-y-2.5">
                {["Daily planner & calendar", "Tasks and basic habit tracking", "Goal tracking", "All social features", "Free community templates"].map((x) => (
                  <li key={x} className="flex gap-2"><Check className="mt-0.5 size-5 text-terracotta" />{x}</li>
                ))}
              </ul>
              <Link href="/signup" className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-2xl border border-terracotta/60 font-medium text-terracotta hover:bg-peach-soft">Get started</Link>
            </Reveal>
            <Reveal delay={120} className="relative rounded-3xl border border-terracotta/40 bg-peach-soft p-8 transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]">
              <span className="absolute -top-3 right-6 rounded-full bg-terracotta px-3 py-1 text-xs font-semibold text-white">Coming soon</span>
              <h3 className="font-sans text-xl font-semibold">FollowMyDay Plus</h3>
              <p className="mt-2"><span className="font-serif text-5xl">$5</span><span className="text-ink-muted"> / month</span></p>
              <ul className="mt-6 space-y-2.5">
                {["AI planning assistant", "Advanced analytics & habit insights", "Premium templates", "Extra dashboard layouts & customization", "Expanded vision boards"].map((x) => (
                  <li key={x} className="flex gap-2"><Check className="mt-0.5 size-5 text-terracotta" />{x}</li>
                ))}
              </ul>
              <Link href="/signup" className="mt-8 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-terracotta font-medium text-white hover:bg-terracotta-dark">Start free, upgrade later</Link>
            </Reveal>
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
        <section className="mx-auto max-w-7xl px-5 pb-20">
          <Reveal className="paper-grain relative overflow-hidden rounded-[2.5rem] bg-terracotta px-8 py-16 text-center text-white sm:py-20">
            <Doodle kind="star" fill className="animate-drift absolute top-8 left-[8%] size-10 text-peach/70" />
            <Doodle kind="heart" fill className="animate-drift absolute right-[10%] bottom-10 size-9 text-blush/70" />
            <Doodle kind="squiggle" className="absolute top-12 right-[14%] hidden h-10 w-24 text-white/40 sm:block" />
            <Doodle kind="loop" className="absolute bottom-8 left-[14%] hidden h-14 w-20 text-white/30 sm:block" />
            <p className="font-hand text-3xl text-peach">your future self says thanks</p>
            <h2 className="mx-auto mt-3 max-w-2xl text-4xl leading-tight font-semibold sm:text-5xl">Create your first plan today</h2>
            <p className="mx-auto mt-4 max-w-md text-lg text-white/85">Organize your day, set goals, and bring your favourite people along.</p>
            <Link href="/signup" className="group mt-8 inline-flex h-14 items-center gap-2 rounded-2xl bg-cream px-7 text-lg font-medium text-terracotta-dark shadow-[0_10px_30px_-10px_rgba(0,0,0,.4)] transition hover:-translate-y-0.5 hover:bg-white">
              Start Planning <ArrowRight className="size-5 transition group-hover:translate-x-1" />
            </Link>
          </Reveal>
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
