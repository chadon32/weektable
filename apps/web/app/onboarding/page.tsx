"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChipInput } from "@/components/chip-input";
import type { PreferenceGoals } from "@weektable/shared";

const GOAL_OPTIONS: { id: PreferenceGoals; label: string }[] = [
  { id: "family_ease", label: "Family-friendly" },
  { id: "macros", label: "Macros / fitness" },
  { id: "budget", label: "Budget" },
  { id: "variety", label: "Variety" },
  { id: "time", label: "Save time" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("Alex");
  const [householdSize, setHouseholdSize] = useState(2);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([
    "Italian",
    "Mexican",
    "American",
  ]);
  const [spiceLevel, setSpiceLevel] = useState(2);
  const [cookingStyle, setCookingStyle] = useState("Simple weeknight");
  const [budget, setBudget] = useState(120);
  const [maxCook, setMaxCook] = useState(30);
  const [goals, setGoals] = useState<PreferenceGoals[]>(["family_ease", "time"]);
  const [location, setLocation] = useState("Phoenix, AZ");
  const [pantry, setPantry] = useState("rice, olive oil, garlic, eggs");
  const [calorieTarget, setCalorieTarget] = useState(2000);

  function toggleGoal(g: PreferenceGoals) {
    setGoals((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g],
    );
  }

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          householdSize,
          allergies,
          dislikedIngredients: dislikes,
          cuisines,
          spiceLevel,
          cookingStyle,
          budgetCentsWeek: budget * 100,
          maxCookMinutes: maxCook,
          goals,
          location,
          calorieTarget,
          pantry: splitCsv(pantry),
        }),
      });
      if (!res.ok) throw new Error("Could not save preferences");
      router.push("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  const steps = [
    <div key="about" className="space-y-4">
      <div className="space-y-2">
        <Label>Your name</Label>
        <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label>Household size</Label>
        <Input
          type="number"
          min={1}
          max={12}
          value={householdSize}
          onChange={(e) => setHouseholdSize(Number(e.target.value))}
        />
      </div>
      <div className="space-y-2">
        <Label>Location (for seasonal ideas)</Label>
        <Input value={location} onChange={(e) => setLocation(e.target.value)} />
      </div>
    </div>,
    <div key="diet" className="space-y-4">
      <div className="space-y-2">
        <Label>Allergies</Label>
        <ChipInput
          value={allergies}
          onChange={setAllergies}
          placeholder="Type and press Enter — e.g. peanut"
        />
        <p className="text-xs text-stone-500">
          Meals containing these are always excluded.
        </p>
      </div>
      <div className="space-y-2">
        <Label>Disliked ingredients</Label>
        <ChipInput
          value={dislikes}
          onChange={setDislikes}
          placeholder="e.g. cilantro"
        />
      </div>
      <div className="space-y-2">
        <Label>Daily calorie target (estimate)</Label>
        <Input
          type="number"
          value={calorieTarget}
          onChange={(e) => setCalorieTarget(Number(e.target.value))}
        />
      </div>
    </div>,
    <div key="taste" className="space-y-4">
      <div className="space-y-2">
        <Label>Favorite cuisines</Label>
        <ChipInput value={cuisines} onChange={setCuisines} placeholder="e.g. Thai" />
      </div>
      <div className="space-y-2">
        <Label>Spice level (0–5): {spiceLevel}</Label>
        <input
          type="range"
          min={0}
          max={5}
          value={spiceLevel}
          onChange={(e) => setSpiceLevel(Number(e.target.value))}
          className="w-full"
        />
      </div>
      <div className="space-y-2">
        <Label>Cooking style</Label>
        <Input value={cookingStyle} onChange={(e) => setCookingStyle(e.target.value)} />
      </div>
    </div>,
    <div key="budget" className="space-y-4">
      <div className="space-y-2">
        <Label>Weekly grocery budget ($)</Label>
        <Input
          type="number"
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value))}
        />
      </div>
      <div className="space-y-2">
        <Label>Max cook time per meal (minutes)</Label>
        <Input
          type="number"
          value={maxCook}
          onChange={(e) => setMaxCook(Number(e.target.value))}
        />
      </div>
      <div className="space-y-2">
        <Label>What&apos;s already in your pantry?</Label>
        <Input value={pantry} onChange={(e) => setPantry(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label>Goals</Label>
        <div className="flex flex-wrap gap-2">
          {GOAL_OPTIONS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => toggleGoal(g.id)}
              className={`rounded-full px-3 py-1 text-sm ${
                goals.includes(g.id)
                  ? "bg-emerald-900 text-white"
                  : "bg-stone-100 text-stone-700"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
  ];

  return (
    <div className="min-h-screen bg-stone-50 pb-24 md:pb-8">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <span className="text-xs font-semibold tracking-[0.2em] text-emerald-900">
            WEEKTABLE
          </span>
          <AppNav />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-8">
        <p className="text-sm text-stone-500">
          Step {step + 1} of {steps.length}
        </p>
        <div className="mt-3 flex gap-2">
          {steps.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                i <= step ? "bg-forest" : "bg-stone-200"
              }`}
            />
          ))}
        </div>
        <h1 className="weektable-display mt-2 text-3xl font-semibold">
          Set your kitchen profile
        </h1>
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>
              {["About you", "Diet & health", "Tastes", "Budget & pantry"][step]}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {steps[step]}
            {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={step === 0}
                onClick={() => setStep((s) => s - 1)}
              >
                Back
              </Button>
              {step < steps.length - 1 ? (
                <Button type="button" onClick={() => setStep((s) => s + 1)}>
                  Continue
                </Button>
              ) : (
                <Button type="button" onClick={submit} disabled={loading}>
                  {loading ? "Saving…" : "Finish & open kitchen"}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function splitCsv(s: string): string[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}
