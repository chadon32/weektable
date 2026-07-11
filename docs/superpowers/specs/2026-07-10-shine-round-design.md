# Weektable — "Shine Round" Design (Demo Polish + P1 Gap Fill)

**Date:** 2026-07-10
**Status:** Approved by product owner (2026-07-10, brainstorming dialogue)
**Parent spec:** `2026-07-08-weektable-design.md` (P0+P1 build exists; this round refines it)
**Optimizes for:** an impressive, key-free demo — premium feel end-to-end in demo mode

---

## 1. Goal

Take the working P0+P1 demo from "functional" to "showable": fix the four
credibility bugs, make demo generation genuinely varied and persona-aware, give
the AI moment weight, add the missing Pantry surface and spec-correct
navigation, enforce the Free history rule, and apply a premium editorial visual
pass. Demo mode remains the default path; the Gemini provider path is untouched.

**Out of scope (unchanged from parent spec P2/P3):** Supabase/Stripe live
wiring, fridge vision, leftovers, preference learning, multi-member profiles,
voice, AI recipe images, real worker/Inngest infra, Playwright E2E.

---

## 2. Part A — Correctness core

### A1. Weekly quota reset

- Add `quotaWeekKey: string` to `DemoState` (format `YYYY-MM-DD`, the Monday
  UTC week start from the existing `startOfUtcWeek`).
- New helper in `apps/web/lib/demo-store.ts`: `normalizeQuotaWeek(user, now?)` —
  if the current week key differs from `user.quotaWeekKey`, set the new key and
  reset `weeklyPlansUsed` and `swapsUsed` to 0. Defensive: treat a missing
  `quotaWeekKey` (pre-existing in-process sessions) as "different week".
- Called at the top of every quota-reading/writing route: `/api/me`,
  `/api/jobs/weekly-plan`, `/api/jobs/meal-swap`.
- Tests: same-week no-op; week rollover resets both counters; missing key resets.

### A2. Deterministic ingredient prices

- New `packages/ai/src/pricing.ts`: `estimateIngredientCents(name, quantity, unit): number`.
  - Curated table of ~40 common ingredients (substring match on normalized
    name) with per-unit prices where units are meaningful (oz, lb, cup, whole,
    can, tbsp…).
  - Fallback: base price by `guessStoreSection(name)` section (e.g. produce low,
    meat/seafood high) ± stable jitter derived from a hash of the name (so
    unknown items look organic but never change between calls).
  - Quantity-aware scaling with sane clamps: min 25¢, max $25 per line.
  - Pure and deterministic: same inputs → same output, no `Math.random`.
- Replace both `Math.random()` price call sites in `demo-store.ts`.
- Tests: known ingredient expected price; unknown ingredient stable across
  calls; scales with quantity; clamps respected.

### A3. Checkoff-preserving shopping list rebuilds

- `replaceMealRecipe` rebuild merges by lowercased ingredient name key:
  - Surviving keys keep previous `id`, `checked`, `haveAtHome`, `estCents`;
    quantity is recomputed from the new plan contents.
  - New keys enter unchecked with pantry-derived `haveAtHome` and estimated price.
  - Removed keys drop out.
- Tests: swap preserves checked/haveAtHome/id/price for surviving items; new
  ingredient appears unchecked; removed ingredient disappears.

### A4. Demo meal bank + persona-aware generation

New `packages/ai/src/meal-bank.ts` replaces the hardcoded 4-meal week in
`demo-plan.ts` (public function signatures stay back-compatible, with an added
optional `seed` parameter).

- **Bank:** ~32 entries (≈8 breakfasts, ≈10 lunches, ≈14 dinners). Each entry:
  `PlannedMeal` fields plus `cuisine` and `tags` (`budget`, `fast`,
  `high_protein`, `family`, `vegetarian`, …). Ingredients are authored for a
  base of 2 servings; realistic prep/cook times, plausible nutrition, 3–6
  instruction steps.
- **Selection pipeline** in `buildDemoWeeklyPlan(preferences?, seed?)`:
  1. **Hard filters:** exclude meals whose ingredients match allergies or
     disliked ingredients (reuse allergen-filter matching — never relaxed);
     exclude meals whose `prepMin + cookMin` exceeds `maxCookMinutes`
     (relaxed only if fewer than the needed distinct meals remain — time may
     relax, allergens never).
  2. **Weighting:** goals boost tags (`budget`→budget, `time`→fast,
     `macros`→high_protein, `family_ease`→family); preferred cuisines boost
     matching entries.
  3. **Seeded pick** (mulberry32-style PRNG; seed defaults to a caller-supplied
     value — the API route passes `Date.now() + plansUsed` so successive
     generations differ): weighted sampling without replacement.
  4. **Week pattern (21 meals):** breakfasts — 3 distinct in pattern
     `A A B B C C A`; lunches — 4 distinct in `A A B B C C D`; dinners — 7
     distinct. Mirrors real batch cooking and shows variety.
  5. **Servings scaling:** ingredient quantities scale by `householdSize / 2`,
     rounded to one decimal.
  6. **weekSummary** composed from the actual selection (dominant cuisines,
     max dinner time, budget/goal nods) — no more canned sentence.
- **Variations** (`buildDemoMealVariation`) draw from the bank:
  - Candidates = same `mealType`, excluding titles already in the plan and the
    current title. Allergen/dislike hard filter applies.
  - `cheaper` → lowest total `estimateIngredientCents` (must beat current when
    possible); `faster` → lowest total minutes (beating current when
    possible); `higher_protein` → highest `proteinG` (beating current when
    possible); `swap` → seeded random candidate.
  - Seed mixes plan id, meal id, mode, and swaps-used so consecutive swaps of
    the same slot differ.
  - Caller (`/api/jobs/meal-swap`) passes plan context (existing titles,
    current meal, preferences). Demo provider signature extended accordingly;
    Gemini provider keeps its current prompt behavior.
- Tests (safety-critical marked ★): ★ allergy exclusion (e.g. "peanut" user
  never receives a peanut-containing meal across many seeds); dislike
  exclusion; maxCook filter with relaxation ordering (time relaxes, allergens
  never); 7 distinct dinners; breakfast/lunch patterns; different seeds →
  different weeks; same seed → same week; servings scaling; variation
  respects mealType, excludes current/plan titles, and satisfies its
  cheaper/faster/protein contract.

---

## 3. Part B — New surfaces

### B1. Generation overlay ("AI at work")

- `apps/web/components/generation-overlay.tsx`, used by the dashboard generate
  flow (API stays synchronous).
- Full-screen calm panel; staged copy advancing on timers
  (~1.2–1.6s each, ~5s total): *Reading your kitchen profile → Balancing
  budget & nutrition → Drafting your 21 meals → Building your shopping list.*
- If the API resolves early, fast-forward to a brief "Your week is set." beat
  (~600ms) then navigate to the plan. If the API is still pending after the
  stages (live Gemini), hold the final stage with a subtle pulse. On error:
  inline message + Retry button inside the overlay, plus dismiss.

### B2. Pantry page

- `apps/web/app/pantry/page.tsx` + `apps/web/app/api/pantry/route.ts`
  (GET / POST `{name}` / DELETE `{name}`).
- Storage stays `DemoState.pantry: string[]`: trimmed, lowercase-deduped,
  40-char max per item.
- Free cap **30 items**, enforced server-side: `FREE_PANTRY_ITEM_CAP` and
  `canAddPantryItem(count, tier)` in `@weektable/shared` limits (+ tests). At
  the cap, POST returns an error payload with an upgrade message; UI shows the
  nudge. Pro = unlimited.
- UX: add input + button, removable chips, `n / 30` counter on Free, explainer
  ("Items you have are marked 'have at home' on shopping lists and inform your
  next plan."). Onboarding pantry answers continue to seed the same array
  (verify the onboarding route writes it; wire if missing).

### B3. Navigation + Account

- `AppNav` becomes the parent spec's five tabs:
  **Home** `/dashboard` · **Plan** `/plans/latest` · **List**
  `/plans/latest/list` · **Pantry** `/pantry` · **Account** `/account`.
- `/plans/latest` and `/plans/latest/list`: server route handlers that redirect
  to the newest plan **visible at the user's tier** (see B4), else to
  `/dashboard`.
- Active-state rules: List active when pathname ends with `/list`; Plan active
  on other `/plans/*` paths; others by prefix.
- `/account`: minimal client page — email, tier badge, Simulate Pro / Back to
  Free toggle (existing `/api/me/tier`), links to Preferences (`/onboarding`)
  and Pricing. Dashboard keeps its existing buttons.

### B4. Free history limit (server-enforced)

- Free tier sees the **latest 2** plans (`FREE_PLAN_HISTORY_LIMIT = 2` in
  `@weektable/shared`, + test):
  - `/api/me`: returns latest 2 plans for Free plus `lockedPlanCount`.
  - `/api/plans/[id]` (and its `/list`): Free requests for an older plan get
    **403** with an upgrade-worded error.
- Dashboard: when `lockedPlanCount > 0`, render that many locked rows (lock
  glyph, "Upgrade to unlock your full history" linking to `/pricing`) — a
  fair, visible upgrade moment, not a dead end.

---

## 4. Part C — Premium visual pass

Direction per parent spec §8: premium editorial food brand — calm, spacious,
warm neutrals, deep accent. Implementation is driven by the frontend-design
skill; the commitments below are the contract.

- **Typography:** Fraunces (variable, via `next/font/google`, `display: swap`)
  wired into the existing `weektable-display` hook for headlines; current
  clean sans stays for UI. Serif fallback stack if the font can't load.
- **Palette & surfaces:** warm stone base retained; deep forest-green accent;
  restrained terracotta secondary for tags/highlights. Expressed as CSS custom
  properties in `globals.css`; consistent radius scale and soft shadows.
- **Plate tiles (zero-asset meal art):** deterministic per recipe title —
  hash picks one of ~10 curated warm gradient pairs + a food glyph mapped from
  ingredients/title keywords (fish, taco, bowl, pasta, egg, chicken, …;
  neutral fallback). Rendered as CSS gradient + aria-hidden glyph on plan-board
  cards, recipe headers, and dashboard plan rows. No stock photos, no AI images.
- **Screen upgrades:**
  - Landing: tightened hero + plate-tile mosaic.
  - Onboarding: stepper with progress dots; **chip inputs** (type, Enter/comma
    to add, × to remove) for allergies, dislikes, and cuisines — payload shape
    unchanged (`string[]`).
  - Plan: true 7-day board layout on desktop widths; cards on mobile.
  - Shopping list: checkbox strike animation; section headers polished.
  - All app screens: skeleton loaders instead of "Loading…" text; designed
    empty states (dashboard no-plans hero pointing at Generate); consistent
    error banners; hover/press micro-interactions. CSS-only motion — no new
    animation dependencies.

---

## 5. Testing & verification

- **Vitest units** (all CI-safe, demo provider only, no live AI): everything
  enumerated in A1–A4 and B2/B4 above.
- **Manual demo walkthrough** before finishing: onboard → generate twice
  (different weeks) → swap a breakfast (get a breakfast; checkmarks survive;
  prices stable) → pantry add/remove reflects on next list → Free week
  rollover → history lock as Free → all five nav tabs → `pnpm test` and
  `pnpm build` green.

## 6. Delivery

- Baseline commit of untouched P0+P1 on `master` (done: `99937f9`), then all
  work on branch `feature/shine`, small conventional commits per slice
  (A1…C), merged when green.

## 7. Risks / notes

- Demo store is in-memory: field additions need only defensive normalization
  (A1), no migrations.
- `next/font` needs network at build time for Fraunces; fallback stack keeps
  offline builds acceptable.
- Meal bank authoring is the largest single chunk; keep entries data-only so
  quality can be tuned without logic changes.
- Nutrition copy remains "estimates," never medical advice (parent spec rule).

## 8. Spec self-review (2026-07-10)

| Check | Result |
|-------|--------|
| Placeholders | None. All counts/limits/patterns pinned (32-meal bank, 30-item cap, history 2, week pattern strings). |
| Internal consistency | Nav depends on B4 tier-visible redirect — stated in B3. Variations depend on A2 pricing — ordering noted in Delivery (A-parts before B/C). Demo signatures stay back-compatible per A4. |
| Scope | Single implementation plan; P2/P3 explicitly out. |
| Ambiguity | Relaxation ordering (time yes, allergens never), merge-key semantics, seed sources, and 403 behaviors are explicit. |
