import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser } from "@/lib/demo-store";
import { isPlanIndexLocked, HISTORY_LOCKED_BODY } from "@/lib/history";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  const plan = user.plans.find((p) => p.id === id);
  if (!plan) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const planIndex = user.plans.findIndex((p) => p.id === id);
  if (isPlanIndexLocked(planIndex, user.tier)) {
    return NextResponse.json(HISTORY_LOCKED_BODY, { status: 403 });
  }
  const meals = plan.meals.map((m) => ({
    ...m,
    recipe: user.recipes[m.recipeId] ?? null,
  }));
  return NextResponse.json({ plan: { ...plan, meals } });
}
