import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-stone-50">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-16">
        <h1 className="weektable-display text-4xl font-semibold text-stone-900">
          Simple pricing
        </h1>
        <p className="mt-3 text-stone-600">
          Generous free tier. Pro when you&apos;re ready for unlimited planning.
        </p>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <section className="wt-lift rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="weektable-display text-xl font-semibold text-stone-900">
              Free
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              1 plan per week · 3 meal swaps · smart list · 2 plan history
            </p>
            <p className="mt-6 text-3xl font-semibold">$0</p>
            <Link href="/login" className="mt-6 block">
              <Button variant="outline" className="w-full">
                Get started
              </Button>
            </Link>
          </section>
          <section className="wt-lift overflow-hidden rounded-2xl border border-forest/30 bg-white shadow-sm">
            <div className="bg-cream px-6 py-5">
              <h2 className="weektable-display text-xl font-semibold text-forest">
                Pro
              </h2>
            </div>
            <div className="p-6">
              <p className="text-sm text-stone-600">
                Unlimited plans & swaps · pantry tools · advanced kitchen features
              </p>
              <p className="mt-6 text-3xl font-semibold">
                $15
                <span className="text-base font-normal text-stone-500">/mo</span>
              </p>
              <p className="mt-1 text-xs text-stone-500">or $144/year (save 20%)</p>
              <Link href="/login" className="mt-6 block">
                <Button className="w-full">Upgrade path in app</Button>
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
