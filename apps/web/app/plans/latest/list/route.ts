import { NextResponse } from "next/server";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser } from "@/lib/demo-store";
import { splitPlansForTier } from "@/lib/history";

export async function GET(req: Request) {
  const user = getOrCreateDemoUser(await getSessionId());
  const { visible } = splitPlansForTier(user.plans, user.tier);
  const dest = visible[0] ? `/plans/${visible[0].id}/list` : "/dashboard";
  return NextResponse.redirect(new URL(dest, req.url));
}
