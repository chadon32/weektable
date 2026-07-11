import { cookies } from "next/headers";

const COOKIE = "weektable_session";

export async function getSessionId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  if (existing) return existing;
  const id = `user_${Math.random().toString(36).slice(2, 12)}`;
  jar.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return id;
}

export async function ensureSessionCookie(): Promise<string> {
  return getSessionId();
}
