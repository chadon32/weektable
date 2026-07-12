import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser, normalizeQuotaWeek } from "@/lib/demo-store";
import { buildQuotaSnapshot } from "@/lib/quotas";

export async function GET() {
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  normalizeQuotaWeek(user);
  const quota = buildQuotaSnapshot(
    user.tier,
    user.weeklyPlansUsed,
    user.swapsUsed,
  );
  return NextResponse.json({
    email: user.email,
    onboardingComplete: user.onboardingComplete,
    onboarding: user.onboarding ?? null,
    tier: user.tier,
    quota,
    plans: user.plans.map((p) => ({
      id: p.id,
      weekStart: p.weekStart,
      status: p.status,
      weekSummary: p.weekSummary,
      mealCount: p.meals.length,
    })),
  });
}
