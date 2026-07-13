import { NextResponse } from "next/server";
import { z } from "zod";
import { canAddPantryItem, FREE_LIMITS } from "@weektable/shared";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser, saveDemoUser } from "@/lib/demo-store";

export async function GET() {
  const user = getOrCreateDemoUser(await getSessionId());
  return NextResponse.json({
    items: user.pantry,
    cap: user.tier === "free" ? FREE_LIMITS.pantryItems : null,
    tier: user.tier,
  });
}

const ItemSchema = z.object({ name: z.string().min(1).max(40) });

export async function POST(req: Request) {
  const parsed = ItemSchema.safeParse(await req.json());
  const name = parsed.success ? parsed.data.name.trim().toLowerCase() : "";
  if (!name) {
    return NextResponse.json({ error: "Invalid item name" }, { status: 400 });
  }
  const user = getOrCreateDemoUser(await getSessionId());
  if (user.pantry.includes(name)) {
    return NextResponse.json({ items: user.pantry });
  }
  if (!canAddPantryItem(user.pantry.length, user.tier)) {
    return NextResponse.json(
      {
        error: `Free pantry holds ${FREE_LIMITS.pantryItems} items. Upgrade to Pro for an unlimited pantry.`,
        code: "PANTRY_CAP",
      },
      { status: 403 },
    );
  }
  user.pantry.push(name);
  saveDemoUser(user);
  return NextResponse.json({ items: user.pantry });
}

export async function DELETE(req: Request) {
  const parsed = ItemSchema.safeParse(await req.json());
  const name = parsed.success ? parsed.data.name.trim().toLowerCase() : "";
  if (!name) {
    return NextResponse.json({ error: "Invalid item name" }, { status: 400 });
  }
  const user = getOrCreateDemoUser(await getSessionId());
  user.pantry = user.pantry.filter((p) => p !== name);
  saveDemoUser(user);
  return NextResponse.json({ items: user.pantry });
}
