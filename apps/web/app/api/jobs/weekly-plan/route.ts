import { NextResponse } from "next/server";
import {
  filterAllergensFromPlan,
  getAIProvider,
} from "@weektable/ai";
import { canCreateWeeklyPlan } from "@weektable/shared";
import { getSessionId } from "@/lib/session";
import {
  getOrCreateDemoUser,
  normalizeQuotaWeek,
  persistWeeklyPlan,
  saveDemoUser,
} from "@/lib/demo-store";

function mondayIso(d = new Date()): string {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setUTCDate(date.getUTCDate() + diff);
  return date.toISOString().slice(0, 10);
}

export async function POST() {
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  normalizeQuotaWeek(user);

  if (!user.onboardingComplete || !user.onboarding) {
    return NextResponse.json(
      { error: "Complete onboarding first" },
      { status: 400 },
    );
  }

  if (!canCreateWeeklyPlan(user.weeklyPlansUsed, user.tier)) {
    return NextResponse.json(
      {
        error: "Free plan limit reached (1 plan / week). Upgrade to Pro for unlimited plans.",
        code: "QUOTA_WEEKLY_PLAN",
      },
      { status: 403 },
    );
  }

  try {
    const provider = getAIProvider();
    let plan = await provider.generateWeeklyPlan({
      preferences: user.onboarding,
      pantryNames: user.pantry,
      weekStartIso: mondayIso(),
      seed: Date.now() + user.weeklyPlansUsed,
    });

    let filtered = filterAllergensFromPlan(plan, user.onboarding.allergies);
    if (!filtered.ok) {
      plan = await provider.generateWeeklyPlan({
        preferences: user.onboarding,
        pantryNames: user.pantry,
        weekStartIso: mondayIso(),
        variationHint: `CRITICAL: remove allergens: ${filtered.violations.join("; ")}`,
        seed: Date.now() + user.weeklyPlansUsed + 1,
      });
      filtered = filterAllergensFromPlan(plan, user.onboarding.allergies);
      if (!filtered.ok) {
        return NextResponse.json(
          { error: `Allergen check failed: ${filtered.violations.join("; ")}` },
          { status: 422 },
        );
      }
    }

    const { planId, jobId } = persistWeeklyPlan(
      user,
      filtered.plan,
      mondayIso(),
    );
    return NextResponse.json({ mealPlanId: planId, jobId });
  } catch (e) {
    saveDemoUser(user);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Generation failed" },
      { status: 500 },
    );
  }
}
