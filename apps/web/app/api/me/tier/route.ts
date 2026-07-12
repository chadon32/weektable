import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import {
  getOrCreateDemoUser,
  normalizeQuotaWeek,
  saveDemoUser,
} from "@/lib/demo-store";
import { z } from "zod";

const Body = z.object({
  tier: z.enum(["free", "pro"]),
});

/** Demo-only toggle to simulate Pro (Stripe lands in P2). */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid" }, { status: 400 });
  }
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  normalizeQuotaWeek(user);
  user.tier = parsed.data.tier;
  if (parsed.data.tier === "pro") {
    user.weeklyPlansUsed = 0;
    user.swapsUsed = 0;
  }
  saveDemoUser(user);
  return NextResponse.json({ tier: user.tier });
}
