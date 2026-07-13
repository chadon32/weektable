"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlateTile } from "@/components/plate-tile";
import { Skeleton } from "@/components/skeleton";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface MealRow {
  id: string;
  dayOfWeek: number;
  mealType: string;
  recipeId: string;
  recipe: {
    id: string;
    title: string;
    prepMin: number;
    cookMin: number;
    nutrition: { calories: number; proteinG: number };
  } | null;
}

interface PlanData {
  plan: {
    id: string;
    weekStart: string;
    weekSummary: string;
    status: string;
    meals: MealRow[];
  };
}

interface LoadError {
  status: number;
  message: string;
}

function BoardHeader() {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/dashboard" className="text-sm text-stone-600 hover:text-stone-900">
          ← Dashboard
        </Link>
        <AppNav />
      </div>
    </header>
  );
}

export default function PlanPage() {
  const params = useParams();
  const id = params.id as string;
  const [data, setData] = useState<PlanData | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const res = await fetch(`/api/plans/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoadError({
          status: res.status,
          message: json.error ?? "This plan couldn't be loaded.",
        });
        return;
      }
      setLoadError(null);
      setData(json);
    } catch {
      setLoadError({ status: 0, message: "Network error. Please try again." });
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  async function act(mealId: string, mode: "swap" | "cheaper" | "faster" | "higher_protein") {
    setBusy(mealId + mode);
    setError(null);
    try {
      const res = await fetch("/api/jobs/meal-swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: id, mealId, mode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
        <BoardHeader />
        <main className="mx-auto flex max-w-6xl justify-center px-4 py-16">
          <Card className="max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              {loadError.status === 403 && (
                <span aria-hidden className="text-3xl">
                  🔒
                </span>
              )}
              <h1 className="weektable-display text-xl font-semibold text-stone-900">
                This plan isn&apos;t available
              </h1>
              <p className="text-sm text-stone-600">{loadError.message}</p>
              {loadError.status === 403 && (
                <Link href="/pricing" className="mt-2">
                  <Button>Upgrade to Pro</Button>
                </Link>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
        <BoardHeader />
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
          <p role="status" className="sr-only">
            Loading your plan…
          </p>
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-80" />
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-64" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  const byDay = DAYS.map((label, dayOfWeek) => ({
    label,
    dayOfWeek,
    meals: data.plan.meals.filter((m) => m.dayOfWeek === dayOfWeek),
  }));

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <BoardHeader />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="weektable-display text-3xl font-semibold">
              Week of {data.plan.weekStart}
            </h1>
            <p className="mt-2 max-w-2xl text-stone-600">{data.plan.weekSummary}</p>
          </div>
          <Link href={`/plans/${id}/list`}>
            <Button>Shopping list</Button>
          </Link>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {error}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
          {byDay.map((day) => (
            <Card key={day.dayOfWeek}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="weektable-display text-lg">{day.label}</span>
                  <Badge className="xl:hidden">{day.meals.length} meals</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {day.meals.length === 0 && (
                  <p className="text-sm text-stone-400">No meals</p>
                )}
                {day.meals.map((m) => (
                  <div
                    key={m.id}
                    className="wt-lift rounded-xl border border-stone-100 bg-stone-50/80 p-3"
                  >
                    <p className="text-xs font-medium uppercase tracking-wide text-stone-400">
                      {m.mealType}
                    </p>
                    {m.recipe ? (
                      <>
                        <div className="mt-1 flex items-start gap-3">
                          <PlateTile size="sm" title={m.recipe.title} />
                          <div className="min-w-0">
                            <Link
                              href={`/recipes/${m.recipe.id}`}
                              className="block font-medium text-forest hover:underline"
                            >
                              {m.recipe.title}
                            </Link>
                            <p className="mt-1 text-xs text-stone-500">
                              {m.recipe.prepMin + m.recipe.cookMin} min · ~
                              {m.recipe.nutrition.calories} kcal ·{" "}
                              {m.recipe.nutrition.proteinG}g protein
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(
                            [
                              ["swap", "Swap"],
                              ["cheaper", "Cheaper"],
                              ["faster", "Faster"],
                              ["higher_protein", "Protein"],
                            ] as const
                          ).map(([mode, label]) => (
                            <Button
                              key={mode}
                              size="sm"
                              variant="outline"
                              disabled={busy !== null}
                              onClick={() => act(m.id, mode)}
                            >
                              {busy === m.id + mode ? "…" : label}
                            </Button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-stone-400">Missing recipe</p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
