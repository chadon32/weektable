# Weektable — Product & Technical Design

**Date:** 2026-07-08  
**Status:** Approved by product owner (2026-07-08)  
**Codename / product name:** Weektable  
**Workspace:** `mealprepai`

---

## 1. Vision

Weektable is a premium SaaS that creates highly personalized weekly meal plans from user preferences, budget, time, dietary needs, household profiles, and what is already at home — then produces smart shopping lists with one-click deep links to Walmart, Amazon, and Instacart.

It must feel magical and useful for:

- Busy parents / families  
- Health & fitness users (macros, goals)  
- Budget-conscious cooks  
- Convenience-focused professionals  

One product, **persona-aware onboarding and prompts** — not separate apps.

**Tagline direction:** “Your week, set.”

---

## 2. Decisions locked

| Decision | Choice |
|----------|--------|
| MVP framing | Balanced core + full advanced surface (kitchen-sink scope, quality-gated rollout) |
| Personas | All four via adaptive profiles |
| Backend | Supabase (Auth, Postgres, RLS, Storage, Realtime) |
| Default AI | Google **Gemini Flash** (swappable providers) |
| Monetization | Generous Free + soft Pro |
| Pro price | **$15/month** (annual ~20% off, e.g. $144/year) |
| Retailers | **Smart deep links** only (no partner cart APIs in v1) |
| Architecture | **Next.js app + dedicated AI worker from day one** |
| Brand name | **Weektable** (Prepwise / PlateAI avoided due to collisions) |

---

## 3. System architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Next.js 15 (Vercel) — App Router                           │
│  Marketing · Auth · Onboarding · Dashboard · Plans          │
│  Recipes · Shopping list · Pantry · Billing · Settings      │
└────────────┬──────────────────────────────┬─────────────────┘
             │                              │
             ▼                              ▼
┌────────────────────────┐    ┌─────────────────────────────┐
│  Supabase              │    │  AI Worker                  │
│  Auth · Postgres · RLS │◄──►│  Long jobs: weekly plan,    │
│  Storage · Realtime    │    │  fridge vision, recipe imgs │
│                        │    │  leftovers, preference learn│
└────────────────────────┘    └──────────────┬──────────────┘
                                             │
                                             ▼
                                  Gemini Flash (default)
                                  + OpenAI / Claude / xAI adapters
```

### Responsibilities

| Piece | Owns |
|-------|------|
| **Next.js app** | UI, sessions, non-heavy CRUD, Stripe webhooks, deep-link builders, short streaming AI (single-meal swap/variation when latency allows) |
| **AI worker** | Full weekly plan generation, fridge photo → ingredients, AI recipe images, leftover optimization, preference model updates, token/cost logging |
| **Supabase** | Source of truth for users, plans, recipes, lists, pantry, jobs, subscriptions |
| **Stripe** | Checkout, Customer Portal, webhooks → `subscriptions` |

### Job flow (weekly plan)

1. User completes onboarding or taps “Generate week.”  
2. App checks Free/Pro quotas server-side.  
3. App inserts `ai_jobs` (`status: queued`) and a skeleton `meal_plans` row.  
4. Worker claims job (`queued` → `running`), calls Gemini with structured schema.  
5. Progress written to `ai_jobs.progress`; UI listens via Supabase Realtime.  
6. Worker persists meals, recipes, ingredients, shopping list; marks job `completed`.  
7. UI shows the finished plan; failures set `failed` + retry CTA.

**Queue implementation:** Inngest (preferred) or Trigger.dev for retries, cron (preference learning), and Vercel-friendly ops. Alternative: small Node worker on Railway/Fly polling Supabase. Service role keys exist only on worker and trusted server routes — never in the browser.

### Short vs long AI

| In app (stream via Vercel AI SDK) | In worker |
|-----------------------------------|-----------|
| Single meal swap / variation (when fast) | Full weekly plan |
| Light “why this meal?” explanations | Fridge vision, recipe images, leftover batch, preference rollup |

### Non-goals (architecture)

- Real Instacart / Walmart / Amazon cart partner APIs  
- Per-domain microservices (planning, grocery, billing as separate deployables)  
- Multi-region complexity in v1  
- Native mobile apps in v1  

---

## 4. Data model

### Tables

```
profiles                 # extends auth.users
households               # family unit
household_members        # multi-profile dietary needs
preference_profiles      # stated + learned preferences
onboarding_responses     # raw questionnaire answers

meal_plans               # weekly plan header
meals                    # day + meal_type → recipe
recipes                  # steps, times, nutrition, image
recipe_ingredients       # normalized line items

pantry_items             # what user has at home
shopping_lists           # per meal_plan
shopping_list_items      # sections, checkoffs, cost estimates

ai_jobs                  # async AI queue
ai_usage_events          # tokens/cost + Free limit enforcement
preference_events        # swaps, favorites, skips for learning

subscriptions            # Stripe tier + status
```

### Selected fields

| Table | Key fields |
|-------|------------|
| `profiles` | `id`, `display_name`, `location` (city/region for seasonal), `timezone`, `stripe_customer_id` |
| `households` | `id`, `owner_id`, `name` |
| `household_members` | `household_id`, `name`, `allergies[]`, `diet`, `calorie_target`, `macro_targets` jsonb |
| `preference_profiles` | `household_id`, `disliked_ingredients[]`, `cuisines[]`, `spice_level`, `cooking_style`, `budget_cents_week`, `max_cook_minutes`, `goals[]`, `learned_weights` jsonb |
| `meal_plans` | `household_id`, `week_start`, `status` (`draft` \| `generating` \| `ready` \| `archived` \| `failed`), `total_est_cents`, `persona_emphasis` |
| `meals` | `meal_plan_id`, `day_of_week`, `meal_type` (`breakfast` \| `lunch` \| `dinner` \| `snack`), `recipe_id`, `servings` |
| `recipes` | `title`, `instructions` jsonb, `prep_min`, `cook_min`, `servings`, `nutrition` jsonb, `image_url`, `source` (`ai` \| `user`) |
| `recipe_ingredients` | `recipe_id`, `name`, `quantity`, `unit`, `optional` |
| `shopping_list_items` | `list_id`, `name`, `quantity`, `unit`, `section`, `est_cents`, `checked`, `have_at_home`, `cheaper_alt` jsonb |
| `pantry_items` | `household_id`, `name`, `quantity`, `unit`, `expires_on`, `source` (`manual` \| `photo`) |
| `ai_jobs` | `type`, `status`, `progress` (0–100), `payload` jsonb, `result_ref`, `error`, `provider`, `model`, `household_id`, `created_by` |
| `ai_usage_events` | `user_id`, `job_type`, `tokens_in`, `tokens_out`, `est_cost_cents`, `created_at` |
| `preference_events` | `household_id`, `event_type`, `recipe_id`, `payload` jsonb |
| `subscriptions` | `user_id`, `tier` (`free` \| `pro`), `status`, `stripe_subscription_id`, `current_period_end` |

### Security

- **RLS** on all user data: access via `auth.uid()` and household membership.  
- Worker uses **service role** only server-side.  
- Storage buckets `fridge-photos` and `recipe-images` are private; access via signed URLs.

### Indexes (minimum)

- `meal_plans(household_id, week_start)`  
- `ai_jobs(status, created_at)` for claiming  
- `ai_usage_events(user_id, created_at)` for weekly quotas  
- `shopping_list_items(list_id, section)`  

---

## 5. Free vs Pro

| Capability | Free | Pro ($15/mo) |
|------------|------|----------------|
| Onboarding + preference profile | Yes | Yes |
| Full weekly plan generation | **1 per week** | Unlimited |
| Swap / regenerate / variations | **3 swaps per week** | Unlimited |
| Recipes + nutrition | Yes | Yes |
| Smart shopping list + deep links | Yes | Yes |
| Check off / “I have this” | Yes | Yes |
| Plan history | Last **2** plans | Full history |
| Basic pantry (manual) | Yes (cap e.g. **30** items) | Unlimited |
| Fridge photo → meals | **1 trial** total | Unlimited |
| Voice onboarding | No | Yes |
| AI recipe images | Placeholder / stock | Yes |
| Leftover optimizer | No | Yes |
| Family member profiles | **1** (self) | Multiple |
| Preference learning | Light (session-only signals) | Persistent `learned_weights` |
| Cheaper / bulk suggestions | Basic | Full |
| Macro / goal-based planning | Basic targets | Full multi-member macros |

**Enforcement:** server-side on job enqueue and API routes using `subscriptions` + `ai_usage_events`. UI hiding alone is insufficient.

**Stripe:** Checkout + Customer Portal; webhooks update `subscriptions`; annual option ≈ 20% off.

---

## 6. Product flows

### Primary journey

1. Landing → sign up (Supabase email / OAuth).  
2. Onboarding wizard (mobile-first): household, allergies, dislikes, cuisines, spice, cooking style, budget, cook time, goals, location, optional pantry starter; voice fills same fields on Pro.  
3. Generate week → job progress → meal plan board.  
4. Tweak: swap, regenerate slot, variations (cheaper / faster / higher protein).  
5. Recipe detail: ingredients, instructions, times, nutrition, image.  
6. Shopping list: plan − pantry; store sections; checkoffs; cost estimate; cheaper alternatives; Shop at Walmart / Amazon / Instacart deep links.  
7. Dashboard: this week, pantry snapshot, history, upgrade CTAs at limits.  
8. Billing: Stripe Checkout / Portal.

### Advanced flows

| Feature | Behavior |
|---------|----------|
| **Pantry** | CRUD; constraints for planning; subtract from shopping list |
| **What’s in my fridge?** | Photo upload → vision job → editable ingredients → meal suggestions or next-plan input |
| **Leftovers** | Mark cooked portions → optimizer suggests reuse / plan patches; food-safety caveats, not medical advice |
| **Preference learning** | Favorites, swaps, “never again” → `preference_events` → periodic job updates `learned_weights` |
| **Family profiles** | Union of allergies; weighted goals; dinner for household with member notes when needed |
| **Seasonal / location** | `profiles.location` + current season in prompts; prefer in-season produce |
| **AI recipe images** | Post-recipe image job; Free gets non-AI placeholder |

---

## 7. AI design

### Provider interface

```ts
interface AIProvider {
  generateStructured<T>(schema: ZodSchema<T>, messages: Message[]): Promise<T>
  streamText(messages: Message[]): AsyncIterable<string>
  analyzeImage<T>(image: Blob | url, prompt: string, schema: ZodSchema<T>): Promise<T>
  generateImage?(prompt: string): Promise<{ url: string }>
}
```

- Default: **Gemini Flash**  
- Switch: `AI_PROVIDER=gemini|openai|anthropic|xai`  
- Structured outputs validated with **Zod** before DB write  

### Versioned prompts (in `packages/ai`)

- `system/meal-planner` — allergens hard rules, persona emphasis, waste reduction, budget, time  
- `system/shopping-list` — unit consolidation, store sections, cost bands, cheaper alts  
- `system/fridge-vision` — conservative extraction; user confirms before use  
- `system/leftovers` — reuse ideas + safety disclaimers  

User payload = preference profile snapshot + pantry + household members + constraints + variation flags.

### Job types

`weekly_plan` · `meal_swap` · `meal_variation` · `shopping_rebuild` · `fridge_vision` · `recipe_image` · `leftover_optimize` · `preference_update`

### Safety and quality

- Post-parse **allergen filter**; reject/regenerate on violation  
- Nutrition labeled as **estimates**, not medical advice  
- Idempotent jobs; retries with backoff; partial failure → plan `failed` + retry  
- Free quotas checked **before** enqueue  
- No live paid AI in CI — fixtures and mocks  

---

## 8. UI / UX

**Feel:** premium editorial food brand — calm, spacious, warm neutrals, one deep accent (forest / ink / terracotta). Subtle micro-interactions. Not neon AI-startup chrome.

| Surface | Direction |
|---------|-----------|
| Typography | Distinctive display face for headlines; clean sans for UI |
| Mobile | Bottom nav: Home, Plan, List, Pantry, Account |
| Desktop | 7-day meal board; recipe side drawer |
| Components | shadcn/ui + `MealCard`, `JobProgress`, `QuotaBadge`, `StoreShopButtons`, `PantryChip` |

### Key screens

1. Marketing landing  
2. Auth  
3. Onboarding wizard  
4. Dashboard  
5. Meal plan board + actions  
6. Recipe detail  
7. Shopping list + store CTAs  
8. Pantry + fridge upload  
9. Family / preferences settings  
10. Pricing + Stripe success/cancel  
11. Job progress overlay  

---

## 9. Project structure

```
mealprepai/
├── apps/
│   ├── web/                 # Next.js 15 App Router + TS + Tailwind + shadcn
│   └── worker/              # AI worker (Inngest/Trigger + providers)
├── packages/
│   ├── db/                  # Supabase migrations, generated types
│   ├── ai/                  # Provider adapter, Zod schemas, prompts
│   ├── shared/              # types, Free/Pro limits, constants
│   └── config/              # eslint, tsconfig baselines
├── docs/superpowers/specs/  # this design + future plans
└── README.md
```

Monorepo tooling (pnpm workspaces + Turborepo optional). Same boundaries as folders if tooling is deferred — architecture does not change.

### Web routes (sketch)

`/` · `/login` · `/onboarding` · `/dashboard` · `/plans/[id]` · `/plans/[id]/list` · `/recipes/[id]` · `/pantry` · `/settings` · `/pricing` · `/api/*` (Stripe, enqueue, short AI stream)

---

## 10. Integrations

| Integration | v1 behavior |
|-------------|-------------|
| Gemini | Default structured generation + vision |
| Other LLMs | Adapter only; env-selected |
| Stripe | Checkout, portal, webhooks |
| Walmart / Amazon / Instacart | Deep links from shopping items (search / list URL patterns) |
| Voice | Web Speech API → onboarding fields (Pro) |
| Recipe images | Worker generation or graceful placeholders |

---

## 11. Testing

| Layer | Coverage |
|-------|----------|
| Unit | Zod schemas, quota math, shopping consolidation, allergen filter |
| Integration | Enqueue → mock provider → DB rows; Stripe webhook → subscription |
| E2E (Playwright) | Onboard → generate (mocked AI) → list → upgrade path |
| Manual | Real Gemini quality, mobile UX, deep links on devices |

---

## 12. Rollout phases (quality-gated kitchen sink)

| Phase | Ships |
|-------|--------|
| **P0 Foundation** | Monorepo layout, Supabase schema/RLS, auth, design system shell, AI provider + worker skeleton, Stripe scaffolding, env docs |
| **P1 Magical core** | Onboarding, weekly plan job, plan UI, swap/variation, recipes, shopping list + deep links, Free limit enforcement |
| **P2 Account & money** | History, dashboard polish, live Stripe Free/Pro, billing portal |
| **P3 Intelligence** | Pantry depth, fridge vision, leftovers, preference learning, multi-member, seasonal, AI images, voice |

Feature flags: `fridge_vision`, `voice_onboarding`, `recipe_images`, `leftover_optimizer`, `preference_learning` — incomplete modules stay off in production.

---

## 13. Success criteria

- User completes onboarding and receives a full week plan that **respects allergies**.  
- Shopping list is usable the same day (sections, checkoffs, store buttons).  
- Free users hit a **clear, fair** upgrade moment.  
- Pro at $15 feels worth it for unlimited planning + advanced tools.  
- AI failures are recoverable (retry; no silent data loss).  
- Mobile UX is first-class; key screens feel premium.  

---

## 14. Explicit non-goals (v1)

- Native iOS / Android apps  
- Real retailer cart APIs  
- Dietitian or medical claims  
- Social feed / community recipe marketplace  
- Multi-tenant B2B / white-label  

---

## 15. Stack summary

| Layer | Technology |
|-------|------------|
| App | Next.js 15 App Router, TypeScript, Tailwind CSS, shadcn/ui |
| Auth / DB / Storage | Supabase |
| AI | Gemini Flash default; Vercel AI SDK for streaming; provider adapter |
| Worker | Dedicated AI worker + Inngest (or Trigger.dev) |
| Payments | Stripe |
| Hosting | Vercel (web); worker per chosen platform |

---

## 16. Open implementation choices (non-blocking)

These do not change product intent; resolve during P0:

1. Exact monorepo tool (pnpm + Turborepo vs simple npm workspaces).  
2. Inngest vs Trigger.dev vs self-hosted poller.  
3. Recipe image model/API (Gemini image vs secondary).  
4. Exact deep-link URL templates per retailer (may differ by region).  
5. OAuth providers beyond email (Google recommended day one).  

---

## 17. Document history

| Date | Change |
|------|--------|
| 2026-07-08 | Initial design from brainstorming dialogue; sections 1–4 approved by product owner |

---

## 18. Spec self-review (2026-07-08)

| Check | Result |
|-------|--------|
| Placeholders | None blocking. Section 16 lists deferred implementation choices only. |
| Internal consistency | Architecture (app + worker), Free/Pro gates, and P0–P3 phases align. Kitchen-sink features are in scope but gated by flags and phases. |
| Scope | Single product; large surface is decomposed into P0–P3 for implementation planning. |
| Ambiguity | Quotas, deep-link-only retail, Gemini default, and $15 Pro are explicit. |

No content changes required after self-review.
