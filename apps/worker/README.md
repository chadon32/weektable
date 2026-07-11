# @weektable/worker

P1 ships AI job execution **inline** in `apps/web` API routes (`/api/jobs/*`) for a reliable local demo without Inngest infrastructure.

Production scale-out (design Approach 2): extract handlers to Inngest / a dedicated worker process using the same `@weektable/ai` package and Supabase service role.
