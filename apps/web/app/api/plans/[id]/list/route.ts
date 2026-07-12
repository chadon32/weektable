import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser, saveDemoUser } from "@/lib/demo-store";
import { z } from "zod";
import { FREE_LIMITS } from "@weektable/shared";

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
  if (user.tier !== "pro" && planIndex >= FREE_LIMITS.planHistory) {
    return NextResponse.json(
      {
        error: "This plan is in your archive. Upgrade to Pro to unlock full history.",
        code: "HISTORY_LOCKED",
      },
      { status: 403 },
    );
  }
  const items = user.shoppingLists[plan.shoppingListId] ?? [];
  return NextResponse.json({ planId: id, items });
}

const PatchSchema = z.object({
  itemId: z.string(),
  checked: z.boolean().optional(),
  haveAtHome: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const parsed = PatchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  const plan = user.plans.find((p) => p.id === id);
  if (!plan) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const planIndex = user.plans.findIndex((p) => p.id === id);
  if (user.tier !== "pro" && planIndex >= FREE_LIMITS.planHistory) {
    return NextResponse.json(
      {
        error: "This plan is in your archive. Upgrade to Pro to unlock full history.",
        code: "HISTORY_LOCKED",
      },
      { status: 403 },
    );
  }
  const items = user.shoppingLists[plan.shoppingListId] ?? [];
  const item = items.find((i) => i.id === parsed.data.itemId);
  if (!item) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }
  if (parsed.data.checked !== undefined) item.checked = parsed.data.checked;
  if (parsed.data.haveAtHome !== undefined)
    item.haveAtHome = parsed.data.haveAtHome;
  saveDemoUser(user);
  return NextResponse.json({ item });
}
