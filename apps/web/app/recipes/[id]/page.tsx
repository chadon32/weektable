"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlateTile } from "@/components/plate-tile";

interface Recipe {
  id: string;
  title: string;
  instructions: string[];
  prepMin: number;
  cookMin: number;
  servings: number;
  nutrition: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  ingredients: { name: string; quantity: number; unit: string }[];
}

interface LoadError {
  status: number;
  message: string;
}

export default function RecipePage() {
  const params = useParams();
  const id = params.id as string;
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRecipe(null);
    setLoadError(null);
    fetch(`/api/recipes/${id}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (!r.ok) {
          setLoadError({
            status: r.status,
            message: data.error ?? "This recipe couldn't be loaded.",
          });
          return;
        }
        setRecipe(data.recipe);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError({ status: 0, message: "Network error. Please try again." });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Task 13 header, unchanged — kept identical across the loaded and error states.
  const header = (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
        <Link href="/dashboard" className="text-sm text-stone-600 hover:text-stone-900">
          ← Dashboard
        </Link>
        <AppNav />
      </div>
    </header>
  );

  if (loadError) {
    return (
      <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
        {header}
        <main className="mx-auto flex max-w-3xl justify-center px-4 py-16">
          <Card className="max-w-md">
            <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
              {loadError.status === 403 && (
                <span aria-hidden className="text-3xl">
                  🔒
                </span>
              )}
              <h1 className="weektable-display text-xl font-semibold text-stone-900">
                This recipe isn&apos;t available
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

  if (!recipe) {
    return (
      <div className="flex min-h-screen items-center justify-center text-stone-500">
        Loading recipe…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      {header}
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="flex items-start gap-5">
          <PlateTile
            size="lg"
            title={recipe.title}
            hint={recipe.ingredients.map((i) => i.name).join(" ")}
          />
          <div>
            <h1 className="weektable-display text-3xl font-semibold">
              {recipe.title}
            </h1>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge>Prep {recipe.prepMin}m</Badge>
              <Badge>Cook {recipe.cookMin}m</Badge>
              <Badge>{recipe.servings} servings</Badge>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nutrition (estimates)</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-stone-600">
              {recipe.nutrition.calories} kcal · {recipe.nutrition.proteinG}g protein ·{" "}
              {recipe.nutrition.carbsG}g carbs · {recipe.nutrition.fatG}g fat
            </p>
            <p className="mt-2 text-xs text-stone-400">
              Estimates only — not medical advice.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ingredients</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-inside list-disc space-y-1 text-sm text-stone-700">
              {recipe.ingredients.map((ing, i) => (
                <li key={i}>
                  {ing.quantity} {ing.unit} {ing.name}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Instructions</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-inside list-decimal space-y-2 text-sm text-stone-700">
              {recipe.instructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
