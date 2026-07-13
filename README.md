# Weektable

**Your week, set.** Premium AI meal planning and smart grocery lists.

This monorepo implements **P0 + P1** of the product design:

- Onboarding questionnaire (persona-aware)
- Weekly meal plan generation (Gemini or demo provider)
- Meal swap / cheaper / faster / higher-protein variations
- Recipe detail with nutrition estimates
- Smart shopping list by store section + Walmart / Amazon / Instacart deep links
- Free tier quotas (1 plan/week, 3 swaps/week) + Pro simulation ($15/mo target)
- Pantry page (Free cap 30) feeding "have at home" on lists
- Five-tab app nav (Home · Plan · List · Pantry · Account) + Account page
- Free history limit (last 2 plans) with locked archive rows
- Staged generation overlay; seeded 32-meal demo bank with persona-aware variety and honest cheaper/faster/protein swaps

## Quick start (demo — no keys required)

```bash
pnpm install
pnpm --filter @weektable/shared build
pnpm --filter @weektable/ai build
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000)

1. **Sign in** (demo session — any email)
2. Complete **onboarding**
3. **Generate this week**
4. Open meals → swap / recipe → **shopping list** → store buttons

Use **Simulate Pro** on the dashboard to remove Free limits.

## Stack

| Layer | Tech |
|-------|------|
| App | Next.js 15, TypeScript, Tailwind 4 |
| Packages | `@weektable/shared`, `@weektable/ai` |
| DB | Supabase SQL migration (production path) |
| AI | Gemini Flash (default) + demo fallback |
| Payments | Stripe scaffold (P2) |

## Environment

Copy `.env.example` to `apps/web/.env.local`.

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_DEMO_MODE=true` | In-memory session store (default for local) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Live Gemini plans when demo mode off |
| `AI_PROVIDER` | `gemini` \| `demo` |
| `AI_MODEL` | e.g. `gemini-2.0-flash` |
| `NEXT_PUBLIC_SUPABASE_*` | Real auth/DB (when leaving demo mode) |

## Database

Apply the migration in Supabase SQL editor or CLI:

`packages/db/supabase/migrations/20260708000000_init.sql`

## Scripts

```bash
pnpm test          # unit tests (shared, ai, web)
pnpm build         # production build
pnpm dev           # Next.js dev server
```

## Docs

- Design: `docs/superpowers/specs/2026-07-08-weektable-design.md`
- Plan: `docs/superpowers/plans/2026-07-08-weektable-p0-p1-implementation.md`

## P2 / P3 (not in this build)

- Live Stripe Checkout / webhooks
- Fridge photo vision, leftovers, preference learning, multi-member UI, voice, AI recipe images
- Full Inngest worker process (job logic runs inline in API routes for demo reliability)

## License

Private — all rights reserved.
