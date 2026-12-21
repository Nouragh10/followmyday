import { TemplatesComingSoon } from "@/components/app/StaticStates";

export const metadata = { title: "Templates" };

export default function Page() {
  return (
    <div className="mx-auto max-w-[1200px]">
      <h1 className="mb-2 text-4xl font-semibold">Templates</h1>
      <p className="mb-6 text-ink-soft">Reusable planners that turn into real tasks, habits and goals.</p>
      <TemplatesComingSoon />
    </div>
  );
}
