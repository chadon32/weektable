# Weektable P0 + P1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Weektable’s foundation and magical core: monorepo, Supabase schema/auth, AI provider + worker, onboarding, weekly meal plan generation, plan UI with swaps/variations, recipes, smart shopping list with retailer deep links, and Free-tier quota enforcement.

**Architecture:** Next.js 15 app (`apps/web`) for UI and short AI streams; dedicated worker (`apps/worker`) via Inngest for long AI jobs; Supabase for Auth, Postgres, RLS, Storage, Realtime; shared packages for DB types, AI adapters (Gemini Flash default), and Free/Pro limits.

**Tech Stack:** Next.js 15 App Router, TypeScript, Tailwind CSS, shadcn/ui, Supabase, Vercel AI SDK + `@ai-sdk/google`, Inngest, Zod, Vitest, Playwright, pnpm workspaces, Stripe scaffolding only (live billing in P2).

**Spec:** `docs/superpowers/specs/2026-07-08-weektable-design.md`

## Global Constraints

- Product name in UI copy: **Weektable** (never Prepwise or PlateAI).
- Default AI: **Gemini Flash** via `AI_PROVIDER=gemini` (adapters must allow openai|anthropic|xai later).
- Retail grocery: **smart deep links only** — no partner cart APIs.
- Free limits (enforce server-side): **1 weekly plan / week**, **3 swaps / week**, history last **2** plans, pantry cap **30**, fridge vision **1 trial**.
- Pro price target: **$15/month** (billing UI can soft-link; full Stripe in P2).
- Nutrition and health copy must say **estimates**, not medical advice.
- Allergen hard filter after AI parse; never persist a plan that includes user allergens.
- No service-role Supabase key in client bundles.
- Tests: Vitest for unit; mock AI in CI (no live paid calls).
- Commits: small, conventional (`feat:`, `fix:`, `chore:`, `test:`).
- Node **20+**, package manager **pnpm**.

## Out of scope for this plan (P2 / P3)

- Live Stripe Checkout / webhooks / Customer Portal (scaffold env only).
- Fridge vision production UX, leftover optimizer, persistent preference learning, multi-member family UI, AI recipe images, voice onboarding.
- Feature flags for those modules may exist as `false` constants.

---

## File map (create)

```
mealprepai/
├── package.json                          # pnpm workspace root
├── pnpm-workspace.yaml
├── turbo.json                            # optional; scripts can use pnpm -r
├── .gitignore
├── .env.example
├── README.md
├── apps/
│   ├── web/
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── postcss.config.mjs
│   │   ├── tsconfig.json
│   │   ├── vitest.config.ts
│   │   ├── playwright.config.ts
│   │   ├── components.json               # shadcn
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx                  # marketing
│   │   │   ├── globals.css
│   │   │   ├── login/page.tsx
│   │   │   ├── auth/callback/route.ts
│   │   │   ├── onboarding/page.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── plans/[id]/page.tsx
│   │   │   ├── plans/[id]/list/page.tsx
│   │   │   ├── recipes/[id]/page.tsx
│   │   │   ├── pricing/page.tsx
│   │   │   └── api/
│   │   │       ├── jobs/weekly-plan/route.ts
│   │   │       ├── jobs/meal-swap/route.ts
│   │   │       ├── inngest/route.ts
│   │   │       └── health/route.ts
│   │   ├── components/
│   │   │   ├── ui/                       # shadcn
│   │   │   ├── marketing/hero.tsx
│   │   │   ├── onboarding/wizard.tsx
│   │   │   ├── plans/meal-board.tsx
│   │   │   ├── plans/meal-card.tsx
│   │   │   ├── plans/job-progress.tsx
│   │   │   ├── plans/quota-badge.tsx
│   │   │   ├── shopping/shopping-list.tsx
│   │   │   ├── shopping/store-shop-buttons.tsx
│   │   │   └── recipes/recipe-detail.tsx
│   │   ├── lib/
│   │   │   ├── supabase/client.ts
│   │   │   ├── supabase/server.ts
│   │   │   ├── supabase/middleware.ts
│   │   │   ├── quotas.ts
│   │   │   └── deep-links.ts
│   │   ├── middleware.ts
│   │   └── tests/
│   │       ├── unit/quotas.test.ts
│   │       ├── unit/deep-links.test.ts
│   │       └── unit/allergen-filter.test.ts
│   └── worker/
│       ├── package.json
│       ├── tsconfig.json
│       ├── src/
│       │   ├── index.ts                  # Inngest client + functions export
│       │   ├── functions/weekly-plan.ts
│       │   ├── functions/meal-swap.ts
│       │   ├── functions/shopping-rebuild.ts
│       │   └── lib/supabase-admin.ts
│       └── vitest.config.ts
├── packages/
│   ├── shared/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── limits.ts
│   │   │   ├── enums.ts
│   │   │   └── types.ts
│   │   └── src/limits.test.ts
│   ├── ai/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── provider.ts
│   │   │   ├── providers/gemini.ts
│   │   │   ├── schemas/meal-plan.ts
│   │   │   ├── schemas/shopping.ts
│   │   │   ├── allergen-filter.ts
│   │   │   └── prompts/
│   │   │       ├── meal-planner.ts
│   │   │       └── shopping-list.ts
│   │   └── src/allergen-filter.test.ts
│   └── db/
│       ├── package.json
│       ├── supabase/
│       │   ├── config.toml
│       │   └── migrations/
│       │       └── 20260708000000_init.sql
│       └── src/types.ts                   # hand-written or generated
└── docs/superpowers/...
```

---

### Task 1: Monorepo scaffold + shared limits package

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `.env.example`, `README.md`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/limits.ts`, `packages/shared/src/enums.ts`, `packages/shared/src/types.ts`, `packages/shared/src/index.ts`, `packages/shared/src/limits.test.ts`

**Interfaces:**
- Produces: `FREE_LIMITS`, `PRO_PRICE_MONTHLY_CENTS`, `canCreateWeeklyPlan(usageCountThisWeek, tier)`, `canSwapMeal(swapCountThisWeek, tier)`, package name `@weektable/shared`

- [ ] **Step 1: Create workspace root**

```json
// package.json
{
  "name": "weektable",
  "private": true,
  "packageManager": "pnpm@9.15.0",
  "scripts": {
    "dev": "pnpm --filter @weektable/web dev",
    "dev:worker": "pnpm --filter @weektable/worker dev",
    "build": "pnpm -r build",
    "test": "pnpm -r test",
    "lint": "pnpm -r lint"
  }
}
```

```yaml
# pnpm-workspace.yaml
packages:
  - "apps/*"
  - "packages/*"
```

```gitignore
# .gitignore
node_modules
.next
.turbo
dist
.env
.env.local
*.log
coverage
playwright-report
test-results
```

```env
# .env.example
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=
AI_PROVIDER=gemini
AI_MODEL=gemini-2.0-flash
INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
```

- [ ] **Step 2: Write failing tests for Free limits**

```ts
// packages/shared/src/limits.test.ts
import { describe, it, expect } from "vitest";
import { canCreateWeeklyPlan, canSwapMeal, FREE_LIMITS } from "./limits";

describe("canCreateWeeklyPlan", () => {
  it("allows free user with 0 plans this week", () => {
    expect(canCreateWeeklyPlan(0, "free")).toBe(true);
  });
  it("blocks free user at weekly cap", () => {
    expect(canCreateWeeklyPlan(FREE_LIMITS.weeklyPlansPerWeek, "free")).toBe(false);
  });
  it("allows pro unlimited", () => {
    expect(canCreateWeeklyPlan(100, "pro")).toBe(true);
  });
});

describe("canSwapMeal", () => {
  it("allows free user under swap cap", () => {
    expect(canSwapMeal(2, "free")).toBe(true);
  });
  it("blocks free user at swap cap", () => {
    expect(canSwapMeal(FREE_LIMITS.swapsPerWeek, "free")).toBe(false);
  });
});
```

- [ ] **Step 3: Implement `@weektable/shared`**

```ts
// packages/shared/src/enums.ts
export type SubscriptionTier = "free" | "pro";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type MealPlanStatus = "draft" | "generating" | "ready" | "archived" | "failed";
export type AiJobType =
  | "weekly_plan"
  | "meal_swap"
  | "meal_variation"
  | "shopping_rebuild"
  | "fridge_vision"
  | "recipe_image"
  | "leftover_optimize"
  | "preference_update";
export type AiJobStatus = "queued" | "running" | "completed" | "failed";
export type StoreSection =
  | "produce"
  | "dairy"
  | "meat"
  | "seafood"
  | "bakery"
  | "frozen"
  | "pantry"
  | "beverages"
  | "other";
```

```ts
// packages/shared/src/limits.ts
import type { SubscriptionTier } from "./enums";

export const PRO_PRICE_MONTHLY_CENTS = 1500;
export const PRO_PRICE_YEARLY_CENTS = 14400;

export const FREE_LIMITS = {
  weeklyPlansPerWeek: 1,
  swapsPerWeek: 3,
  planHistory: 2,
  pantryItems: 30,
  fridgeVisionTrials: 1,
} as const;

export function canCreateWeeklyPlan(
  weeklyPlanCountThisWeek: number,
  tier: SubscriptionTier,
): boolean {
  if (tier === "pro") return true;
  return weeklyPlanCountThisWeek < FREE_LIMITS.weeklyPlansPerWeek;
}

export function canSwapMeal(
  swapCountThisWeek: number,
  tier: SubscriptionTier,
): boolean {
  if (tier === "pro") return true;
  return swapCountThisWeek < FREE_LIMITS.swapsPerWeek;
}
```

```ts
// packages/shared/src/types.ts
import type { MealType, SubscriptionTier } from "./enums";

export type PreferenceGoals =
  | "family_ease"
  | "macros"
  | "budget"
  | "variety"
  | "time";

export interface OnboardingPayload {
  displayName: string;
  householdSize: number;
  allergies: string[];
  dislikedIngredients: string[];
  cuisines: string[];
  spiceLevel: number; // 0-5
  cookingStyle: string;
  budgetCentsWeek: number;
  maxCookMinutes: number;
  goals: PreferenceGoals[];
  location: string;
  calorieTarget?: number;
  macroTargets?: { proteinG?: number; carbsG?: number; fatG?: number };
}

export interface QuotaSnapshot {
  tier: SubscriptionTier;
  weeklyPlansUsed: number;
  swapsUsed: number;
  canCreateWeeklyPlan: boolean;
  canSwapMeal: boolean;
}
```

```ts
// packages/shared/src/index.ts
export * from "./enums";
export * from "./limits";
export * from "./types";
```

```json
// packages/shared/package.json
{
  "name": "@weektable/shared",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "test": "vitest run",
    "build": "tsc --noEmit"
  },
  "devDependencies": {
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

- [ ] **Step 4: Run tests**

Run: `cd packages/shared && pnpm install && pnpm test`  
Expected: PASS (all limits tests green)

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-workspace.yaml .gitignore .env.example README.md packages/shared
git commit -m "chore: scaffold monorepo and shared Free/Pro limits"
```

---

### Task 2: Database migration (Supabase)

**Files:**
- Create: `packages/db/package.json`, `packages/db/supabase/migrations/20260708000000_init.sql`, `packages/db/src/types.ts`

**Interfaces:**
- Produces: SQL schema for all P0/P1 tables + RLS; TypeScript row types matching columns

- [ ] **Step 1: Write migration SQL**

Create `packages/db/supabase/migrations/20260708000000_init.sql` with:

- Extensions: `pgcrypto` if needed for `gen_random_uuid()`
- Tables: `profiles`, `households`, `household_members`, `preference_profiles`, `onboarding_responses`, `meal_plans`, `meals`, `recipes`, `recipe_ingredients`, `pantry_items`, `shopping_lists`, `shopping_list_items`, `ai_jobs`, `ai_usage_events`, `preference_events`, `subscriptions`
- Columns per design spec Section 4 (use `text[]` for allergies/dislikes; `jsonb` for nutrition, macros, instructions, cheaper_alt, learned_weights, payload)
- FK: `profiles.id` → `auth.users(id)` on delete cascade
- Default subscription row: trigger on profile create → `subscriptions.tier = 'free'`, `status = 'active'`
- Indexes: `meal_plans(household_id, week_start)`, `ai_jobs(status, created_at)`, `ai_usage_events(user_id, created_at)`, `shopping_list_items(list_id, section)`
- RLS enabled on all; policies: user can CRUD rows where they own the household (`households.owner_id = auth.uid()` OR member of household for read)
- For P1 simplicity: **single-owner household** — owner has full access; `household_members` table exists for P3 multi-member UI but Free uses one member “self”

Minimal RLS pattern for owner-scoped tables:

```sql
create policy "owners manage meal_plans"
on public.meal_plans for all
using (
  exists (
    select 1 from public.households h
    where h.id = meal_plans.household_id and h.owner_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.households h
    where h.id = meal_plans.household_id and h.owner_id = auth.uid()
  )
);
```

- [ ] **Step 2: Add hand-written TS types** for critical tables in `packages/db/src/types.ts` (`Profile`, `Household`, `MealPlan`, `Meal`, `Recipe`, `ShoppingListItem`, `AiJob`, `Subscription`)

- [ ] **Step 3: Document apply steps in README**

```bash
# requires Supabase CLI linked project
pnpm dlx supabase db push
# or paste migration in Supabase SQL editor
```

- [ ] **Step 4: Commit**

```bash
git add packages/db
git commit -m "feat(db): add initial Supabase schema and RLS for Weektable"
```

---

### Task 3: AI package — schemas, allergen filter, Gemini provider

**Files:**
- Create: `packages/ai/**` as in file map
- Test: `packages/ai/src/allergen-filter.test.ts`

**Interfaces:**
- Produces:
  - `WeeklyMealPlanSchema` (Zod)
  - `filterAllergensFromPlan(plan, allergies: string[]): { ok: true; plan } | { ok: false; violations: string[] }`
  - `getAIProvider(): AIProvider`
  - `buildMealPlannerMessages(input): ModelMessage[]`
  - Package `@weektable/ai`

- [ ] **Step 1: Write allergen filter tests**

```ts
// packages/ai/src/allergen-filter.test.ts
import { describe, it, expect } from "vitest";
import { filterAllergensFromPlan } from "./allergen-filter";
import type { WeeklyMealPlan } from "./schemas/meal-plan";

const basePlan = {
  weekSummary: "test",
  days: [
    {
      dayOfWeek: 1,
      meals: [
        {
          mealType: "dinner" as const,
          title: "Peanut Stir Fry",
          prepMin: 10,
          cookMin: 15,
          servings: 2,
          instructions: ["Cook"],
          nutrition: { calories: 500, proteinG: 20, carbsG: 40, fatG: 20 },
          ingredients: [
            { name: "peanut butter", quantity: 2, unit: "tbsp" },
            { name: "rice", quantity: 1, unit: "cup" },
          ],
        },
      ],
    },
  ],
} satisfies WeeklyMealPlan;

describe("filterAllergensFromPlan", () => {
  it("flags peanut when allergy is peanut", () => {
    const result = filterAllergensFromPlan(basePlan, ["peanut"]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.violations.length).toBeGreaterThan(0);
  });
  it("passes when no allergens match", () => {
    const result = filterAllergensFromPlan(basePlan, ["shellfish"]);
    expect(result.ok).toBe(true);
  });
});
```

- [ ] **Step 2: Implement Zod meal plan schema**

```ts
// packages/ai/src/schemas/meal-plan.ts
import { z } from "zod";

export const IngredientSchema = z.object({
  name: z.string(),
  quantity: z.number().nonnegative(),
  unit: z.string(),
  optional: z.boolean().optional(),
});

export const PlannedMealSchema = z.object({
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  title: z.string(),
  prepMin: z.number().int().nonnegative(),
  cookMin: z.number().int().nonnegative(),
  servings: z.number().int().positive(),
  instructions: z.array(z.string()).min(1),
  nutrition: z.object({
    calories: z.number(),
    proteinG: z.number(),
    carbsG: z.number(),
    fatG: z.number(),
  }),
  ingredients: z.array(IngredientSchema).min(1),
});

export const WeeklyMealPlanSchema = z.object({
  weekSummary: z.string(),
  days: z
    .array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        meals: z.array(PlannedMealSchema).min(1),
      }),
    )
    .min(1)
    .max(7),
});

export type WeeklyMealPlan = z.infer<typeof WeeklyMealPlanSchema>;
```

- [ ] **Step 3: Implement allergen filter (case-insensitive substring match on ingredient names and titles)**

```ts
// packages/ai/src/allergen-filter.ts
import type { WeeklyMealPlan } from "./schemas/meal-plan";

export function filterAllergensFromPlan(
  plan: WeeklyMealPlan,
  allergies: string[],
): { ok: true; plan: WeeklyMealPlan } | { ok: false; violations: string[] } {
  const normalized = allergies.map((a) => a.trim().toLowerCase()).filter(Boolean);
  if (normalized.length === 0) return { ok: true, plan };

  const violations: string[] = [];
  for (const day of plan.days) {
    for (const meal of day.meals) {
      const haystacks = [
        meal.title,
        ...meal.ingredients.map((i) => i.name),
      ].map((s) => s.toLowerCase());
      for (const allergen of normalized) {
        if (haystacks.some((h) => h.includes(allergen))) {
          violations.push(`${meal.title}: contains "${allergen}"`);
        }
      }
    }
  }
  if (violations.length) return { ok: false, violations };
  return { ok: true, plan };
}
```

- [ ] **Step 4: Implement provider interface + Gemini structured generation**

Use `@ai-sdk/google` + `ai` `generateObject` with `WeeklyMealPlanSchema`.

```ts
// packages/ai/src/provider.ts
import type { WeeklyMealPlan } from "./schemas/meal-plan";
import type { OnboardingPayload } from "@weektable/shared";

export interface MealPlanGenerationInput {
  preferences: OnboardingPayload;
  pantryNames: string[];
  weekStartIso: string;
  variationHint?: string;
}

export interface AIProvider {
  generateWeeklyPlan(input: MealPlanGenerationInput): Promise<WeeklyMealPlan>;
  generateMealVariation(input: {
    currentMealTitle: string;
    preferences: OnboardingPayload;
    variation: "cheaper" | "faster" | "higher_protein";
  }): Promise<WeeklyMealPlan["days"][0]["meals"][0]>;
}

export function getAIProvider(): AIProvider {
  const provider = process.env.AI_PROVIDER ?? "gemini";
  if (provider === "gemini") {
    // dynamic import or static import of gemini provider
    const { createGeminiProvider } = require("./providers/gemini") as typeof import("./providers/gemini");
    return createGeminiProvider();
  }
  throw new Error(`Unsupported AI_PROVIDER: ${provider}`);
}
```

Prefer ESM import map over `require` in final code:

```ts
import { createGeminiProvider } from "./providers/gemini";

export function getAIProvider(): AIProvider {
  const provider = process.env.AI_PROVIDER ?? "gemini";
  switch (provider) {
    case "gemini":
      return createGeminiProvider();
    default:
      throw new Error(`Unsupported AI_PROVIDER: ${provider}`);
  }
}
```

```ts
// packages/ai/src/providers/gemini.ts
import { google } from "@ai-sdk/google";
import { generateObject } from "ai";
import {
  WeeklyMealPlanSchema,
  PlannedMealSchema,
  type WeeklyMealPlan,
} from "../schemas/meal-plan";
import type { AIProvider, MealPlanGenerationInput } from "../provider";
import { buildMealPlannerSystemPrompt, buildMealPlannerUserPrompt } from "../prompts/meal-planner";

export function createGeminiProvider(): AIProvider {
  const modelId = process.env.AI_MODEL ?? "gemini-2.0-flash";

  return {
    async generateWeeklyPlan(input: MealPlanGenerationInput): Promise<WeeklyMealPlan> {
      const { object } = await generateObject({
        model: google(modelId),
        schema: WeeklyMealPlanSchema,
        system: buildMealPlannerSystemPrompt(),
        prompt: buildMealPlannerUserPrompt(input),
      });
      return object;
    },
    async generateMealVariation({ currentMealTitle, preferences, variation }) {
      const { object } = await generateObject({
        model: google(modelId),
        schema: PlannedMealSchema,
        system: buildMealPlannerSystemPrompt(),
        prompt: `Replace the meal "${currentMealTitle}" with a ${variation} variation. Preferences: ${JSON.stringify(preferences)}`,
      });
      return object;
    },
  };
}
```

```ts
// packages/ai/src/prompts/meal-planner.ts
import type { MealPlanGenerationInput } from "../provider";

export function buildMealPlannerSystemPrompt(): string {
  return `You are Weektable's meal planning chef. Create practical, delicious weekly plans.
HARD RULES:
- Never include ingredients matching user allergies (any form).
- Respect budget, cook time, dislikes, and household size.
- Prefer pantry items when listed.
- Nutrition fields are estimates only — never claim medical accuracy.
- Include breakfast, lunch, dinner for each day; snacks optional.
- Output must match the provided JSON schema exactly.`;
}

export function buildMealPlannerUserPrompt(input: MealPlanGenerationInput): string {
  return JSON.stringify(
    {
      weekStart: input.weekStartIso,
      preferences: input.preferences,
      pantry: input.pantryNames,
      variationHint: input.variationHint ?? null,
    },
    null,
    2,
  );
}
```

- [ ] **Step 5: Run unit tests**

Run: `pnpm --filter @weektable/ai test`  
Expected: allergen tests PASS (Gemini live calls not required in unit tests)

- [ ] **Step 6: Commit**

```bash
git add packages/ai
git commit -m "feat(ai): add Gemini provider, meal plan schema, allergen filter"
```

---

### Task 4: Next.js web app shell + design system

**Files:**
- Create: `apps/web/**` shell — layout, marketing page, Tailwind, shadcn baseline components (`button`, `card`, `input`, `label`, `badge`, `progress`, `tabs`, `dialog`)

**Interfaces:**
- Produces: `apps/web` runnable on `:3000`; brand “Weektable”; tagline “Your week, set.”

- [ ] **Step 1: Scaffold Next.js 15 app**

```bash
pnpm create next-app@15 apps/web --typescript --tailwind --eslint --app --src-dir=false --import-alias "@/*" --use-pnpm
```

Then set package name to `@weektable/web` and depend on `@weektable/shared`.

- [ ] **Step 2: Install shadcn and core components**

```bash
cd apps/web
pnpm dlx shadcn@latest init -y
pnpm dlx shadcn@latest add button card input label badge progress tabs dialog
```

- [ ] **Step 3: Global layout + marketing hero**

```tsx
// apps/web/app/layout.tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Weektable",
  description: "Your week, set. AI meal planning and smart grocery lists.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
```

```tsx
// apps/web/app/page.tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-8 px-6 py-16">
      <p className="text-sm font-medium tracking-wide text-emerald-800">WEEKTABLE</p>
      <h1 className="max-w-2xl text-5xl font-semibold tracking-tight text-stone-900">
        Your week, set.
      </h1>
      <p className="max-w-xl text-lg text-stone-600">
        Personalized meal plans, smart shopping lists, and less waste — built for real kitchens.
      </p>
      <div className="flex gap-3">
        <Button asChild size="lg">
          <Link href="/login">Get started</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <Link href="/pricing">View pricing</Link>
        </Button>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Pricing page (static Free vs Pro $15)**

```tsx
// apps/web/app/pricing/page.tsx
export default function PricingPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Simple pricing</h1>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-medium">Free</h2>
          <p className="mt-2 text-stone-600">1 plan per week, 3 meal swaps, smart list.</p>
          <p className="mt-6 text-3xl font-semibold">$0</p>
        </section>
        <section className="rounded-2xl border border-emerald-800 bg-white p-6">
          <h2 className="text-xl font-medium">Pro</h2>
          <p className="mt-2 text-stone-600">Unlimited plans, advanced kitchen tools.</p>
          <p className="mt-6 text-3xl font-semibold">$15<span className="text-base font-normal">/mo</span></p>
        </section>
      </div>
    </main>
  );
}
```

- [ ] **Step 5: Health route + run dev smoke**

```ts
// apps/web/app/api/health/route.ts
import { NextResponse } from "next/server";
export function GET() {
  return NextResponse.json({ ok: true, service: "weektable-web" });
}
```

Run: `pnpm --filter @weektable/web dev`  
Open `/` and `/api/health` — expect marketing + `{ ok: true }`.

- [ ] **Step 6: Commit**

```bash
git add apps/web
git commit -m "feat(web): add Next.js shell, marketing, and pricing pages"
```

---

### Task 5: Supabase auth (login + session + middleware)

**Files:**
- Create: `apps/web/lib/supabase/client.ts`, `server.ts`, `middleware.ts`
- Create: `apps/web/middleware.ts`, `apps/web/app/login/page.tsx`, `apps/web/app/auth/callback/route.ts`
- Create: `apps/web/app/dashboard/page.tsx` (protected shell)

**Interfaces:**
- Produces: email magic-link or password auth via Supabase; protected `/dashboard`, `/onboarding`, `/plans/*`

- [ ] **Step 1: Install deps**

```bash
pnpm --filter @weektable/web add @supabase/supabase-js @supabase/ssr
```

- [ ] **Step 2: Implement browser + server clients** (standard Supabase SSR pattern for Next.js App Router — cookie-based session in `server.ts` and `middleware.ts`).

- [ ] **Step 3: Login page** with email + password sign-up/sign-in forms calling `supabase.auth.signUp` / `signInWithPassword`, then redirect to `/onboarding` if no preference profile, else `/dashboard`.

- [ ] **Step 4: On first login server action / route** ensure:
  1. `profiles` row exists  
  2. `households` row with `owner_id`  
  3. `household_members` self row  
  4. `subscriptions` free tier  
  (Can be a Postgres trigger from Task 2; if so, only verify in app.)

- [ ] **Step 5: Manual test**

With local or cloud Supabase + env vars: sign up → land on onboarding or dashboard.

- [ ] **Step 6: Commit**

```bash
git add apps/web
git commit -m "feat(web): add Supabase auth, session middleware, dashboard shell"
```

---

### Task 6: Onboarding wizard + persistence

**Files:**
- Create: `apps/web/components/onboarding/wizard.tsx`
- Create: `apps/web/app/onboarding/page.tsx`
- Create: `apps/web/app/api/onboarding/route.ts` (or server action `apps/web/app/onboarding/actions.ts`)

**Interfaces:**
- Consumes: `OnboardingPayload` from `@weektable/shared`
- Produces: writes `onboarding_responses`, `preference_profiles`, updates `profiles.location` / display name

- [ ] **Step 1: Multi-step wizard UI** (steps: about you → diet & allergies → tastes → budget & time → goals & location). Use controlled state; final submit POSTs payload.

- [ ] **Step 2: Server handler validates with Zod**

```ts
import { z } from "zod";

export const OnboardingSchema = z.object({
  displayName: z.string().min(1),
  householdSize: z.number().int().min(1).max(12),
  allergies: z.array(z.string()),
  dislikedIngredients: z.array(z.string()),
  cuisines: z.array(z.string()),
  spiceLevel: z.number().int().min(0).max(5),
  cookingStyle: z.string(),
  budgetCentsWeek: z.number().int().nonnegative(),
  maxCookMinutes: z.number().int().positive(),
  goals: z.array(z.enum(["family_ease", "macros", "budget", "variety", "time"])),
  location: z.string(),
  calorieTarget: z.number().optional(),
  macroTargets: z
    .object({
      proteinG: z.number().optional(),
      carbsG: z.number().optional(),
      fatG: z.number().optional(),
    })
    .optional(),
});
```

- [ ] **Step 3: Persist** under user household; set `onboarding_completed_at` on profile if column added (add column in a small follow-up migration `20260708000001_onboarding_flag.sql`: `profiles.onboarding_completed_at timestamptz`).

- [ ] **Step 4: Redirect** to `/dashboard?ready=1`.

- [ ] **Step 5: Commit**

```bash
git add apps/web packages/db
git commit -m "feat(web): onboarding questionnaire and preference persistence"
```

---

### Task 7: Worker + Inngest weekly plan job

**Files:**
- Create: `apps/worker/**`, `apps/web/app/api/inngest/route.ts`, `apps/web/app/api/jobs/weekly-plan/route.ts`
- Create: `packages/ai` shopping list builder helper if needed in worker: `apps/worker/src/lib/persist-plan.ts`

**Interfaces:**
- Consumes: `getAIProvider()`, `filterAllergensFromPlan`, `canCreateWeeklyPlan`
- Produces: Inngest function `weektable/weekly-plan.generate`; API `POST /api/jobs/weekly-plan` → enqueues job + returns `{ jobId, mealPlanId }`

- [ ] **Step 1: Add Inngest to web + worker packages**

```bash
pnpm --filter @weektable/web add inngest
pnpm --filter @weektable/worker add inngest @weektable/ai @weektable/shared @supabase/supabase-js zod
```

- [ ] **Step 2: `POST /api/jobs/weekly-plan`**

Auth required. Load subscription tier + count of `ai_usage_events` where `job_type = 'weekly_plan'` since start of week (user timezone or UTC Monday). If `!canCreateWeeklyPlan`, return **402** or **403** with upgrade message.

Else:

1. Insert `meal_plans` (`status: generating`, `week_start`)  
2. Insert `ai_jobs` (`type: weekly_plan`, `status: queued`, payload with householdId, mealPlanId)  
3. Send Inngest event `weektable/weekly-plan.requested`  
4. Return ids  

- [ ] **Step 3: Inngest function**

```ts
// apps/worker/src/functions/weekly-plan.ts (logic also registered from web inngest route for Vercel)
import { inngest } from "../index";
import { getAIProvider, filterAllergensFromPlan } from "@weektable/ai";
import { createAdminClient } from "../lib/supabase-admin";

export const generateWeeklyPlan = inngest.createFunction(
  { id: "weekly-plan-generate", retries: 2 },
  { event: "weektable/weekly-plan.requested" },
  async ({ event, step }) => {
    const { jobId, mealPlanId, householdId, preferences, pantryNames, weekStartIso, userId } =
      event.data;

    const admin = createAdminClient();

    await step.run("mark-running", async () => {
      await admin.from("ai_jobs").update({ status: "running", progress: 5 }).eq("id", jobId);
    });

    const plan = await step.run("generate", async () => {
      const provider = getAIProvider();
      let raw = await provider.generateWeeklyPlan({
        preferences,
        pantryNames,
        weekStartIso,
      });
      let filtered = filterAllergensFromPlan(raw, preferences.allergies);
      if (!filtered.ok) {
        raw = await provider.generateWeeklyPlan({
          preferences,
          pantryNames,
          weekStartIso,
          variationHint: `CRITICAL: remove allergens: ${filtered.violations.join("; ")}`,
        });
        filtered = filterAllergensFromPlan(raw, preferences.allergies);
        if (!filtered.ok) {
          throw new Error(`Allergen violations: ${filtered.violations.join("; ")}`);
        }
      }
      return filtered.plan;
    });

    await step.run("persist", async () => {
      // For each day/meal: insert recipes, recipe_ingredients, meals
      // Build shopping_lists + items (aggregate ingredients, set section via simple keyword map)
      // Update meal_plans status ready, ai_jobs completed progress 100
      // Insert ai_usage_events weekly_plan for userId
    });

    return { mealPlanId, jobId };
  },
);
```

**Persist details (required):**

- `recipes.instructions` = jsonb array of steps  
- `recipes.nutrition` = meal.nutrition  
- `meals.day_of_week` = day.dayOfWeek  
- Aggregate ingredients by normalized name for shopping list; `section` via helper:

```ts
export function guessStoreSection(name: string): StoreSection {
  const n = name.toLowerCase();
  if (/(milk|cheese|yogurt|butter|cream)/.test(n)) return "dairy";
  if (/(chicken|beef|pork|turkey|bacon)/.test(n)) return "meat";
  if (/(salmon|shrimp|fish|tuna)/.test(n)) return "seafood";
  if (/(bread|bagel|tortilla)/.test(n)) return "bakery";
  if (/(frozen|ice cream)/.test(n)) return "frozen";
  if (/(apple|banana|lettuce|tomato|onion|garlic|spinach|berry)/.test(n)) return "produce";
  if (/(water|juice|soda|coffee|tea)/.test(n)) return "beverages";
  if (/(flour|rice|pasta|oil|spice|can|beans)/.test(n)) return "pantry";
  return "other";
}
```

- Subtract pantry: if pantry item name matches, set `have_at_home = true` and/or skip quantity  

- [ ] **Step 4: Wire Inngest serve route** at `app/api/inngest/route.ts` exporting functions.

- [ ] **Step 5: Unit test section guesser** in `apps/web/tests/unit/store-section.test.ts` or packages.

- [ ] **Step 6: Commit**

```bash
git add apps/worker apps/web packages/ai
git commit -m "feat: weekly plan AI job with Inngest, persistence, shopping list build"
```

---

### Task 8: Job progress UI + meal plan board

**Files:**
- Create: `apps/web/components/plans/job-progress.tsx`, `meal-board.tsx`, `meal-card.tsx`, `quota-badge.tsx`
- Create: `apps/web/app/plans/[id]/page.tsx`
- Modify: `apps/web/app/dashboard/page.tsx` — “Generate this week” button

**Interfaces:**
- Consumes: Supabase Realtime on `ai_jobs` for `jobId`; reads `meal_plans`, `meals`, `recipes`

- [ ] **Step 1: Dashboard** loads quota snapshot + latest plan; button calls `POST /api/jobs/weekly-plan` then navigates to `/plans/[id]?job=[jobId]`.

- [ ] **Step 2: JobProgress** subscribes to `ai_jobs` id; shows Progress 0–100; on `completed` refresh meals; on `failed` show error + retry.

- [ ] **Step 3: MealBoard** 7-column (or stacked mobile) grid of MealCards linking to `/recipes/[id]`. Actions menu: Swap, Cheaper, Faster, Higher protein (Task 9).

- [ ] **Step 4: QuotaBadge** displays Free remaining plans/swaps.

- [ ] **Step 5: Manual / Playwright smoke** with mocked job completion (optional mock route in test env).

- [ ] **Step 6: Commit**

```bash
git add apps/web
git commit -m "feat(web): meal plan board and live job progress"
```

---

### Task 9: Meal swap + variations + recipe detail

**Files:**
- Create: `apps/web/app/api/jobs/meal-swap/route.ts`
- Create: `apps/web/app/recipes/[id]/page.tsx`, `components/recipes/recipe-detail.tsx`
- Create: worker function or inline path for swap (Inngest `weektable/meal-swap.requested`)

**Interfaces:**
- `POST /api/jobs/meal-swap` body: `{ mealId, mode: "swap" | "cheaper" | "faster" | "higher_protein" }`
- Enforces `canSwapMeal`; on success replaces `meals.recipe_id`, rebuilds shopping list for plan

- [ ] **Step 1: API + quota for swaps** counting `ai_usage_events` where `job_type in ('meal_swap','meal_variation')` this week.

- [ ] **Step 2: Worker/step generates one meal via `generateMealVariation` or full swap prompt; allergen filter; insert new recipe; point meal to it; call shopping rebuild.**

- [ ] **Step 3: Recipe detail page** shows title, times, servings, nutrition disclaimer (“Estimates only — not medical advice.”), ingredients, numbered instructions.

- [ ] **Step 4: Commit**

```bash
git add apps/web apps/worker
git commit -m "feat: meal swap/variations and recipe detail pages"
```

---

### Task 10: Smart shopping list + store deep links

**Files:**
- Create: `apps/web/lib/deep-links.ts`, `apps/web/tests/unit/deep-links.test.ts`
- Create: `apps/web/components/shopping/shopping-list.tsx`, `store-shop-buttons.tsx`
- Create: `apps/web/app/plans/[id]/list/page.tsx`

**Interfaces:**
- Produces: `buildWalmartSearchUrl(query)`, `buildAmazonSearchUrl(query)`, `buildInstacartSearchUrl(query)`

- [ ] **Step 1: Failing tests for deep links**

```ts
// apps/web/tests/unit/deep-links.test.ts
import { describe, it, expect } from "vitest";
import {
  buildWalmartSearchUrl,
  buildAmazonSearchUrl,
  buildInstacartSearchUrl,
} from "@/lib/deep-links";

describe("deep links", () => {
  it("builds walmart search url", () => {
    const url = buildWalmartSearchUrl("organic spinach");
    expect(url).toContain("walmart.com");
    expect(url.toLowerCase()).toContain("spinach");
  });
  it("builds amazon search url", () => {
    expect(buildAmazonSearchUrl("oat milk")).toContain("amazon.com");
  });
  it("builds instacart search url", () => {
    expect(buildInstacartSearchUrl("eggs")).toContain("instacart.com");
  });
});
```

- [ ] **Step 2: Implement deep links**

```ts
// apps/web/lib/deep-links.ts
export function buildWalmartSearchUrl(query: string): string {
  const q = encodeURIComponent(query.trim());
  return `https://www.walmart.com/search?q=${q}`;
}

export function buildAmazonSearchUrl(query: string): string {
  const q = encodeURIComponent(query.trim());
  return `https://www.amazon.com/s?k=${q}`;
}

export function buildInstacartSearchUrl(query: string): string {
  const q = encodeURIComponent(query.trim());
  return `https://www.instacart.com/store/s?k=${q}`;
}

export function buildStoreLinks(itemName: string) {
  return {
    walmart: buildWalmartSearchUrl(itemName),
    amazon: buildAmazonSearchUrl(itemName),
    instacart: buildInstacartSearchUrl(itemName),
  };
}
```

- [ ] **Step 3: Shopping list UI** — group by `section`, checkbox toggles `checked` / `have_at_home` via Supabase client updates, show `est_cents` sum, per-item store buttons + top “Shop this list” buttons using primary queries (e.g. first unchecked item or combined search where supported).

- [ ] **Step 4: Run unit tests**

Run: `pnpm --filter @weektable/web test`  
Expected: deep-link tests PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): shopping list UI and retailer deep links"
```

---

### Task 11: Quota helpers server-side + dashboard polish

**Files:**
- Create: `apps/web/lib/quotas.ts`
- Test: `apps/web/tests/unit/quotas.test.ts`
- Modify: dashboard, job routes to use shared helper

**Interfaces:**
- `async function getQuotaSnapshot(userId: string): Promise<QuotaSnapshot>`
- `function startOfUtcWeek(d: Date): Date`

- [ ] **Step 1: Implement week-bounded counts** from `ai_usage_events` + `subscriptions.tier` (default free if missing).

- [ ] **Step 2: Tests for `startOfUtcWeek` and pure decision functions (reuse `@weektable/shared` limits).

- [ ] **Step 3: Surface upgrade CTA when blocked: link to `/pricing` with copy “Upgrade to Pro ($15/mo) for unlimited plans.”

- [ ] **Step 4: Commit**

```bash
git add apps/web
git commit -m "feat(web): server-side quota snapshot and upgrade CTAs"
```

---

### Task 12: End-to-end verification checklist + README

**Files:**
- Modify: `README.md`
- Create: `docs/superpowers/plans/e2e-p1-checklist.md` (optional short checklist)

- [ ] **Step 1: README** with:
  - Product name Weektable  
  - Setup: Supabase project, apply migration, env vars, `pnpm install`, `pnpm dev`, Inngest dev (`npx inngest-cli@latest dev`)  
  - Gemini API key  
  - Scripts  

- [ ] **Step 2: Manual E2E path**

1. Sign up  
2. Complete onboarding  
3. Generate plan (real Gemini in local only)  
4. View board + recipe  
5. Swap once  
6. Open list, check item, open Walmart link  
7. Confirm second generate in same week blocked on Free  

- [ ] **Step 3: Commit**

```bash
git add README.md docs
git commit -m "docs: setup and P1 verification guide for Weektable"
```

---

## Plan self-review

### Spec coverage (P0/P1)

| Spec area | Task(s) |
|-----------|---------|
| Monorepo + stack | 1, 4 |
| Supabase schema/RLS | 2 |
| Gemini + swappable provider shell | 3 |
| App + worker architecture / Inngest | 7 |
| Onboarding | 6 |
| Weekly plan AI | 7–8 |
| Swap / variations | 9 |
| Recipes + nutrition disclaimer | 9 |
| Shopping list + deep links | 7, 10 |
| Free quotas | 1, 7, 9, 11 |
| Auth + dashboard | 5, 8 |
| Marketing + pricing $15 | 4 |
| Allergen safety | 3, 7 |
| P2 Stripe live | Out of scope (env scaffold in Task 1) |
| P3 advanced features | Out of scope |

### Placeholder scan

No TBD implementation steps; open ops choices (exact Gemini model id) pinned to `AI_MODEL` env default `gemini-2.0-flash` (adjust if Google renames).

### Type consistency

- `OnboardingPayload` / `SubscriptionTier` / job enums live in `@weektable/shared`.  
- `WeeklyMealPlan` Zod types in `@weektable/ai`.  
- Job event name: `weektable/weekly-plan.requested` / `weektable/meal-swap.requested`.

---

## Follow-on plans (not this file)

1. **P2** — Stripe live billing, history polish, plan archive  
2. **P3** — Pantry depth, fridge vision, leftovers, learning, multi-member, seasonal, images, voice  

---

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-08-weektable-p0-p1-implementation.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — execute tasks in this session with checkpoints  

**Which approach?**
