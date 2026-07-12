import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionId } from "@/lib/session";
import { getOrCreateDemoUser, saveDemoUser } from "@/lib/demo-store";

const OnboardingSchema = z.object({
  displayName: z.string().min(1),
  householdSize: z.number().int().min(1).max(12),
  allergies: z.array(z.string()),
  dislikedIngredients: z.array(z.string()),
  cuisines: z.array(z.string()),
  spiceLevel: z.number().int().min(0).max(5),
  cookingStyle: z.string(),
  budgetCentsWeek: z.number().int().nonnegative(),
  maxCookMinutes: z.number().int().positive(),
  goals: z.array(
    z.enum(["family_ease", "macros", "budget", "variety", "time"]),
  ),
  location: z.string(),
  calorieTarget: z.number().optional(),
  macroTargets: z
    .object({
      proteinG: z.number().optional(),
      carbsG: z.number().optional(),
      fatG: z.number().optional(),
    })
    .optional(),
  pantry: z.array(z.string()).optional(),
});

export async function POST(req: Request) {
  const json = await req.json();
  const parsed = OnboardingSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const sessionId = await getSessionId();
  const user = getOrCreateDemoUser(sessionId);
  user.onboarding = parsed.data;
  user.onboardingComplete = true;
  user.pantry = Array.from(
    new Set(
      (parsed.data.pantry ?? [])
        .map((p) => p.trim().toLowerCase().slice(0, 40))
        .filter(Boolean),
    ),
  );
  saveDemoUser(user);
  return NextResponse.json({ ok: true });
}
