import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser, normalizeQuotaWeek } from "@/lib/demo-store";
import { buildQuotaSnapshot } from "@/lib/quotas";
import { splitPlansForTier } from "@/lib/history";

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
    ...(() => {
      const { visible, lockedCount } = splitPlansForTier(user.plans, user.tier);
      return {
        plans: visible.map((p) => ({
          id: p.id,
          weekStart: p.weekStart,
          status: p.status,
          weekSummary: p.weekSummary,
          mealCount: p.meals.length,
        })),
        lockedPlanCount: lockedCount,
      };
    })(),
  });
}
