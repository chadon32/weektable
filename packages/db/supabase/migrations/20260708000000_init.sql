-- Weektable initial schema
create extension if not exists "pgcrypto";

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  location text,
  timezone text default 'UTC',
  stripe_customer_id text,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default 'My kitchen',
  created_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  allergies text[] not null default '{}',
  diet text,
  calorie_target int,
  macro_targets jsonb,
  is_self boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.preference_profiles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null unique references public.households (id) on delete cascade,
  disliked_ingredients text[] not null default '{}',
  cuisines text[] not null default '{}',
  spice_level int not null default 2,
  cooking_style text,
  budget_cents_week int not null default 10000,
  max_cook_minutes int not null default 30,
  goals text[] not null default '{}',
  learned_weights jsonb not null default '{}',
  household_size int not null default 2,
  updated_at timestamptz not null default now()
);

create table public.onboarding_responses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  week_start date not null,
  status text not null default 'draft'
    check (status in ('draft', 'generating', 'ready', 'archived', 'failed')),
  total_est_cents int,
  persona_emphasis text,
  week_summary text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete cascade,
  title text not null,
  instructions jsonb not null default '[]',
  prep_min int not null default 0,
  cook_min int not null default 0,
  servings int not null default 2,
  nutrition jsonb not null default '{}',
  image_url text,
  source text not null default 'ai' check (source in ('ai', 'user')),
  created_at timestamptz not null default now()
);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  name text not null,
  quantity numeric not null default 0,
  unit text not null default '',
  optional boolean not null default false
);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans (id) on delete cascade,
  day_of_week int not null check (day_of_week between 0 and 6),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id uuid not null references public.recipes (id) on delete restrict,
  servings int not null default 2
);

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  quantity numeric,
  unit text,
  expires_on date,
  source text not null default 'manual' check (source in ('manual', 'photo')),
  created_at timestamptz not null default now()
);

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null unique references public.meal_plans (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  name text not null,
  quantity numeric not null default 1,
  unit text not null default '',
  section text not null default 'other',
  est_cents int,
  checked boolean not null default false,
  have_at_home boolean not null default false,
  cheaper_alt jsonb
);

create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'failed')),
  progress int not null default 0,
  payload jsonb not null default '{}',
  result_ref text,
  error text,
  provider text,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_type text not null,
  tokens_in int,
  tokens_out int,
  est_cost_cents int,
  created_at timestamptz not null default now()
);

create table public.preference_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  event_type text not null,
  recipe_id uuid references public.recipes (id) on delete set null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'pro')),
  status text not null default 'active',
  stripe_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meal_plans_household_week_idx on public.meal_plans (household_id, week_start);
create index ai_jobs_status_created_idx on public.ai_jobs (status, created_at);
create index ai_usage_user_created_idx on public.ai_usage_events (user_id, created_at);
create index shopping_list_items_list_section_idx on public.shopping_list_items (list_id, section);

-- Bootstrap profile + household + free subscription on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));

  insert into public.households (owner_id, name)
  values (new.id, 'My kitchen')
  returning id into hid;

  insert into public.household_members (household_id, name, is_self)
  values (hid, coalesce(new.raw_user_meta_data->>'display_name', 'Me'), true);

  insert into public.subscriptions (user_id, tier, status)
  values (new.id, 'free', 'active');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.preference_profiles enable row level security;
alter table public.onboarding_responses enable row level security;
alter table public.meal_plans enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.meals enable row level security;
alter table public.pantry_items enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;
alter table public.ai_jobs enable row level security;
alter table public.ai_usage_events enable row level security;
alter table public.preference_events enable row level security;
alter table public.subscriptions enable row level security;

create or replace function public.is_household_owner(hid uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.households h
    where h.id = hid and h.owner_id = auth.uid()
  );
$$;

create policy "profiles self" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

create policy "households owner" on public.households
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "members owner" on public.household_members
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "prefs owner" on public.preference_profiles
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "onboarding owner" on public.onboarding_responses
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "plans owner" on public.meal_plans
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "recipes owner" on public.recipes
  for all using (household_id is null or public.is_household_owner(household_id))
  with check (household_id is null or public.is_household_owner(household_id));

create policy "recipe ingredients via recipe" on public.recipe_ingredients
  for all using (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_id
        and (r.household_id is null or public.is_household_owner(r.household_id))
    )
  )
  with check (
    exists (
      select 1 from public.recipes r
      where r.id = recipe_id
        and (r.household_id is null or public.is_household_owner(r.household_id))
    )
  );

create policy "meals via plan" on public.meals
  for all using (
    exists (
      select 1 from public.meal_plans mp
      where mp.id = meal_plan_id and public.is_household_owner(mp.household_id)
    )
  )
  with check (
    exists (
      select 1 from public.meal_plans mp
      where mp.id = meal_plan_id and public.is_household_owner(mp.household_id)
    )
  );

create policy "pantry owner" on public.pantry_items
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "lists owner" on public.shopping_lists
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "list items via list" on public.shopping_list_items
  for all using (
    exists (
      select 1 from public.shopping_lists sl
      where sl.id = list_id and public.is_household_owner(sl.household_id)
    )
  )
  with check (
    exists (
      select 1 from public.shopping_lists sl
      where sl.id = list_id and public.is_household_owner(sl.household_id)
    )
  );

create policy "jobs owner" on public.ai_jobs
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "usage self" on public.ai_usage_events
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "pref events owner" on public.preference_events
  for all using (public.is_household_owner(household_id))
  with check (public.is_household_owner(household_id));

create policy "subs self" on public.subscriptions
  for select using (user_id = auth.uid());

create policy "subs self update" on public.subscriptions
  for update using (user_id = auth.uid());
