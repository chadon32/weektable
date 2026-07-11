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
  const recipe = user.recipes[id];
  if (!recipe) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ recipe });
}
