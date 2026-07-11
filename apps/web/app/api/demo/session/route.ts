import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOrCreateDemoUser, saveDemoUser } from "@/lib/demo-store";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string };
  const jar = await cookies();
  let sessionId = jar.get("weektable_session")?.value;
  if (!sessionId) {
    sessionId = `user_${Math.random().toString(36).slice(2, 12)}`;
    jar.set("weektable_session", sessionId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  const user = getOrCreateDemoUser(sessionId);
  if (body.email) user.email = body.email;
  saveDemoUser(user);
  return NextResponse.json({
    userId: user.userId,
    onboardingComplete: user.onboardingComplete,
  });
}
