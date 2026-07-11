import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser } from "@/lib/demo-store";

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
  const meals = plan.meals.map((m) => ({
    ...m,
    recipe: user.recipes[m.recipeId] ?? null,
  }));
  return NextResponse.json({ plan: { ...plan, meals } });
}
