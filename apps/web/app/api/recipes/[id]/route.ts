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
  const recipe = user.recipes[id];
  if (!recipe) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const referencingIndexes = user.plans
    .map((p, i) => (p.meals.some((m) => m.recipeId === id) ? i : -1))
    .filter((i) => i >= 0);
  if (
    referencingIndexes.length > 0 &&
    referencingIndexes.every((i) => isPlanIndexLocked(i, user.tier))
  ) {
    return NextResponse.json(HISTORY_LOCKED_BODY, { status: 403 });
  }
  return NextResponse.json({ recipe });
}
