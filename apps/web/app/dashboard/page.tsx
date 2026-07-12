"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GenerationOverlay } from "@/components/generation-overlay";
import type { QuotaSnapshot } from "@weektable/shared";

interface MeResponse {
  email: string;
  onboardingComplete: boolean;
  onboarding: { displayName?: string } | null;
  tier: string;
  quota: QuotaSnapshot;
  plans: {
    id: string;
    weekStart: string;
    status: string;
    weekSummary: string;
    mealCount: number;
  }[];
  lockedPlanCount: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [genStatus, setGenStatus] = useState<null | "working" | "done">(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/me");
    const data = await res.json();
    setMe(data);
    setLoading(false);
    if (!data.onboardingComplete) router.replace("/onboarding");
  }

  useEffect(() => {
    load();
  }, []);

  async function generate() {
    setGenStatus("working");
    setError(null);
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/jobs/weekly-plan", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setGenStatus(null);
        setError(data.error ?? "Generation failed");
        return;
      }
      const remaining = Math.max(0, 4200 - (Date.now() - startedAt));
      setTimeout(() => {
        setGenStatus("done");
        setTimeout(() => router.push(`/plans/${data.mealPlanId}`), 700);
      }, remaining);
    } catch {
      setGenStatus(null);
      setError("Network error");
    }
  }

  async function setTier(tier: "free" | "pro") {
    await fetch("/api/me/tier", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier }),
    });
    await load();
  }

  if (loading || !me) {
    return (
      <div className="flex min-h-screen items-center justify-center text-stone-500">
        Loading your kitchen…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      {genStatus && <GenerationOverlay status={genStatus} />}
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <span className="text-xs font-semibold tracking-[0.2em] text-emerald-900">
            WEEKTABLE
          </span>
          <AppNav />
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="weektable-display text-3xl font-semibold text-stone-900">
              Hello{me.onboarding?.displayName ? `, ${me.onboarding.displayName}` : ""}
            </h1>
            <p className="mt-1 text-stone-600">
              {me.email} ·{" "}
              <Badge className={me.tier === "pro" ? "bg-emerald-100 text-emerald-900" : ""}>
                {me.tier.toUpperCase()}
              </Badge>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={generate}
              disabled={genStatus !== null || !me.quota.canCreateWeeklyPlan}
            >
              {genStatus ? "Building your week…" : "Generate this week"}
            </Button>
            {me.tier === "free" ? (
              <Button variant="outline" onClick={() => setTier("pro")}>
                Simulate Pro
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setTier("free")}>
                Back to Free
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Weekly plans</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {me.quota.weeklyPlansUsed}
                {me.tier === "free" ? " / 1" : ""}
              </p>
              <p className="text-sm text-stone-500">used this week</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Meal swaps</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {me.quota.swapsUsed}
                {me.tier === "free" ? " / 3" : ""}
              </p>
              <p className="text-sm text-stone-500">used this week</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Upgrade</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-stone-600">
                Pro is $15/mo for unlimited plans.{" "}
                <Link href="/pricing" className="text-emerald-900 underline">
                  See pricing
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {error}
            {error.includes("Upgrade") && (
              <button
                type="button"
                className="ml-2 font-medium underline"
                onClick={() => setTier("pro")}
              >
                Simulate Pro now
              </button>
            )}
          </div>
        )}

        <section>
          <h2 className="text-lg font-semibold">Your plans</h2>
          {me.plans.length === 0 ? (
            <p className="mt-3 text-stone-500">
              No plans yet. Generate your first week — it takes a few seconds in demo mode.
            </p>
          ) : (
            <>
              <ul className="mt-4 space-y-3">
                {me.plans.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/plans/${p.id}`}
                      className="block rounded-2xl border border-stone-200 bg-white p-4 transition hover:border-emerald-800/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">Week of {p.weekStart}</span>
                        <Badge>{p.status}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-stone-600 line-clamp-2">
                        {p.weekSummary}
                      </p>
                      <p className="mt-2 text-xs text-stone-400">{p.mealCount} meals</p>
                    </Link>
                  </li>
                ))}
              </ul>
              {me.lockedPlanCount > 0 && (
                <ul className="mt-3 space-y-3">
                  {Array.from({ length: me.lockedPlanCount }).map((_, i) => (
                    <li key={`locked-${i}`}>
                      <Link
                        href="/pricing"
                        className="flex items-center justify-between rounded-2xl border border-dashed border-stone-300 bg-stone-100/60 p-4 text-stone-500 transition hover:border-emerald-800/40"
                      >
                        <span className="flex items-center gap-2">
                          <span aria-hidden>🔒</span> Archived week
                        </span>
                        <span className="text-sm font-medium text-emerald-900">
                          Upgrade to unlock full history
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
