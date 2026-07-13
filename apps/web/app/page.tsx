import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { PlateTile } from "@/components/plate-tile";

const MOSAIC_MEALS = [
  "Sheet Pan Salmon & Broccoli",
  "Coconut Chickpea Curry",
  "Blueberry Oat Pancakes",
  "Turkey Taco Skillet",
  "Creamy Mushroom Risotto",
  "Thai Peanut Noodles",
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-stone-50 via-stone-50 to-cream/50">
      <SiteHeader />
      <main className="mx-auto flex max-w-6xl flex-col gap-16 px-4 py-16 md:py-24">
        <section className="grid gap-12 md:grid-cols-[1.15fr_1fr] md:items-center">
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-[0.25em] text-forest">
              WEEKTABLE
            </p>
            <h1 className="weektable-display mt-4 text-5xl font-semibold text-stone-900 md:text-6xl">
              Your week, set.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-stone-600">
              Highly personalized meal plans from your preferences, budget, time,
              and what&apos;s already in the kitchen — then a smart shopping list
              ready for Walmart, Amazon, or Instacart.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login">
                <Button size="lg">Start free</Button>
              </Link>
              <Link href="/pricing">
                <Button size="lg" variant="outline">
                  Pro · $15/mo
                </Button>
              </Link>
            </div>
            <p className="mt-4 text-sm text-stone-500">
              Demo mode works out of the box — no API keys required to explore.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-md md:justify-self-end">
            {MOSAIC_MEALS.map((title) => (
              <div
                key={title}
                className="wt-lift flex flex-col items-center gap-2 rounded-2xl border border-stone-200/70 bg-white p-3 text-center shadow-sm"
              >
                <PlateTile size="md" title={title} />
                <span className="text-xs text-stone-600">{title}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          {[
            {
              title: "Plans that fit real life",
              body: "Allergies, macros, family size, cook time, and budget — one adaptive profile.",
            },
            {
              title: "Smart grocery lists",
              body: "Grouped by store section, cost estimates, pantry-aware, one-click shop links.",
            },
            {
              title: "Swap until it feels right",
              body: "Regenerate meals: cheaper, faster, higher protein — without starting over.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="wt-lift rounded-2xl border border-stone-200 bg-white/80 p-6 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-stone-900">{f.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                {f.body}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
