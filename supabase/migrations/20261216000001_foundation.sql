-- =============================================================================
-- InsightLoop — 0001 Foundation
-- Profiles, business workspaces, membership, plans, subscriptions, usage.
--
-- Security model (see 0004 for RLS):
--   * Every business-owned row carries business_id; access = membership.
--   * Subscriptions, payments, usage and AI logs are written ONLY by the
--     server (service_role) or SECURITY DEFINER functions, never by users.
--   * Monthly review allowance is counted per business, per calendar month in
--     the Africa/Lagos timezone (app.usage_timezone()).
-- =============================================================================

create schema if not exists app;
grant usage on schema app to anon, authenticated, service_role;

-- ----------------------------------------------------------------- helpers
create or replace function app.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Single source of truth for the usage-reset timezone.
create or replace function app.usage_timezone() returns text
language sql immutable as $$ select 'Africa/Lagos'::text $$;

-- First day (date) of the current usage month in the usage timezone.
create or replace function app.current_period_start() returns date
language sql stable as $$
  select date_trunc('month', now() at time zone app.usage_timezone())::date
$$;

-- When the current usage month ends (as a timestamptz).
create or replace function app.current_period_reset_at() returns timestamptz
language sql stable as $$
  select ((app.current_period_start() + interval '1 month')::timestamp at time zone app.usage_timezone())
$$;

-- ----------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function app.set_updated_at();

create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- ----------------------------------------------------------------- plans
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,32}$'),
  name text not null,
  description text not null default '',
  price_kobo integer not null default 0 check (price_kobo >= 0), -- smallest currency unit
  currency text not null default 'NGN' check (currency ~ '^[A-Z]{3}$'),
  billing_interval text not null default 'monthly' check (billing_interval in ('monthly')),
  review_limit integer not null check (review_limit >= 0),        -- successful reviews / month
  campaign_limit integer check (campaign_limit is null or campaign_limit >= 0), -- active campaigns; null = unlimited
  location_limit integer not null default 1 check (location_limit >= 0),
  member_limit integer not null default 1 check (member_limit >= 1),
  features text[] not null default '{}',
  paystack_plan_code text,                                        -- optional: recurring billing
  is_active boolean not null default true,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index subscription_plans_one_default on public.subscription_plans (is_default) where is_default;
create trigger subscription_plans_updated_at before update on public.subscription_plans
  for each row execute function app.set_updated_at();

-- ----------------------------------------------------------------- businesses
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 120),
  business_type text not null check (business_type in ('business', 'freelancer', 'consultant', 'professional', 'nonprofit', 'other')),
  industry text not null check (char_length(industry) between 2 and 60),
  description text not null default '' check (char_length(description) <= 1000),
  website text check (website is null or (website ~* '^https?://' and char_length(website) <= 300)),
  location text check (char_length(location) <= 160),
  contact_email text check (contact_email is null or (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 200)),
  contact_phone text check (char_length(contact_phone) <= 40),
  brand_color text check (brand_color is null or brand_color ~* '^#[0-9a-f]{6}$'),
  logo_path text check (char_length(logo_path) <= 300),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Initial release: one owned workspace per user (Free plan: 1 business profile).
create unique index businesses_one_per_owner on public.businesses (owner_id);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function app.set_updated_at();

create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_user_idx on public.business_members (user_id);

create table public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  role text not null default 'member' check (role in ('admin', 'member')),
  note text check (char_length(note) <= 120),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index business_invitations_business_idx on public.business_invitations (business_id);

create table public.business_locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  address text check (char_length(address) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_locations_business_idx on public.business_locations (business_id);
create trigger business_locations_updated_at before update on public.business_locations
  for each row execute function app.set_updated_at();

-- ----------------------------------------------------------------- subscriptions
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses (id) on delete cascade,
  plan_id uuid not null references public.subscription_plans (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'past_due', 'cancelled', 'expired')),
  provider text check (provider in ('paystack', 'flutterwave', 'demo')),
  provider_customer_code text,
  provider_subscription_code text,
  provider_email_token text,
  current_period_start timestamptz,
  current_period_end timestamptz,   -- null for the free plan (never expires)
  cancel_at_period_end boolean not null default false,
  scheduled_plan_id uuid references public.subscription_plans (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_period_end_idx on public.subscriptions (current_period_end);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function app.set_updated_at();

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  plan_id uuid references public.subscription_plans (id) on delete set null,
  provider text not null check (provider in ('paystack', 'flutterwave', 'demo')),
  reference text not null unique,
  amount_kobo integer not null check (amount_kobo >= 0),
  currency text not null default 'NGN',
  status text not null default 'pending' check (status in ('pending', 'success', 'failed', 'abandoned', 'refunded')),
  purpose text not null default 'subscription' check (purpose in ('subscription', 'renewal')),
  provider_response jsonb,
  initiated_by uuid references auth.users (id) on delete set null,
  paid_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_transactions_business_idx on public.payment_transactions (business_id, created_at desc);
create trigger payment_transactions_updated_at before update on public.payment_transactions
  for each row execute function app.set_updated_at();

-- Webhook events we have already processed (idempotency).
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_key text not null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now(),
  unique (provider, event_key)
);

create table public.usage_records (
  business_id uuid not null references public.businesses (id) on delete cascade,
  period_start date not null,
  reviews_count integer not null default 0 check (reviews_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (business_id, period_start)
);

create table public.ai_usage_logs (
  id bigint generated always as identity primary key,
  business_id uuid references public.businesses (id) on delete cascade,
  feature text not null,
  model text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  success boolean not null default true,
  error_code text,
  created_at timestamptz not null default now()
);
create index ai_usage_logs_business_feature_idx on public.ai_usage_logs (business_id, feature, created_at desc);

-- ----------------------------------------------------------------- membership helpers
-- SECURITY DEFINER so RLS policies can call them without recursion.
create or replace function app.is_member(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business and m.user_id = auth.uid()
  )
$$;

create or replace function app.has_role(p_business uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business and m.user_id = auth.uid() and m.role = any (p_roles)
  )
$$;

create or replace function app.shares_business(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members a
    join public.business_members b on a.business_id = b.business_id
    where a.user_id = auth.uid() and b.user_id = p_user
  )
$$;

-- ----------------------------------------------------------------- entitlements
-- The plan a business is ENTITLED to right now. A paid plan applies only while
-- its period is running; expired / lapsed subscriptions fall back to the
-- default (free) plan. Cancelled subscriptions keep access until period end.
create or replace function app.effective_plan(p_business uuid) returns public.subscription_plans
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (
      select p from public.subscriptions s
      join public.subscription_plans p on p.id = s.plan_id
      where s.business_id = p_business
        and s.status in ('active', 'cancelled', 'past_due')
        and (s.current_period_end is null or s.current_period_end > now())
    ),
    (select p from public.subscription_plans p where p.is_default limit 1)
  )
$$;

create or replace function app.has_feature(p_business uuid, p_feature text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_feature = any ((app.effective_plan(p_business)).features)
$$;

-- Everything the app needs to render plan/usage UI and gate actions.
-- Callable by members (checked) and service_role.
create or replace function public.business_entitlements(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_plan public.subscription_plans;
  v_used integer;
  v_active_campaigns integer;
  v_sub public.subscriptions;
begin
  if auth.role() is distinct from 'service_role' and not app.is_member(p_business) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_plan := app.effective_plan(p_business);
  select coalesce(reviews_count, 0) into v_used from public.usage_records
    where business_id = p_business and period_start = app.current_period_start();
  select count(*) into v_active_campaigns from public.campaigns
    where business_id = p_business and status = 'active';
  select * into v_sub from public.subscriptions where business_id = p_business;
  return jsonb_build_object(
    'plan_code', v_plan.code,
    'plan_name', v_plan.name,
    'features', to_jsonb(v_plan.features),
    'review_limit', v_plan.review_limit,
    'reviews_used', coalesce(v_used, 0),
    'campaign_limit', v_plan.campaign_limit,
    'active_campaigns', v_active_campaigns,
    'location_limit', v_plan.location_limit,
    'member_limit', v_plan.member_limit,
    'period_start', app.current_period_start(),
    'resets_at', app.current_period_reset_at(),
    'subscription', case when v_sub.id is null then null else jsonb_build_object(
      'status', v_sub.status,
      'plan_id', v_sub.plan_id,
      'current_period_end', v_sub.current_period_end,
      'cancel_at_period_end', v_sub.cancel_at_period_end,
      'scheduled_plan_id', v_sub.scheduled_plan_id,
      'provider', v_sub.provider,
      'recurring', v_sub.provider_subscription_code is not null
    ) end
  );
end $$;

-- ----------------------------------------------------------------- onboarding
-- Creates the workspace, owner membership and free subscription atomically.
create or replace function public.create_business(
  p_name text,
  p_business_type text,
  p_industry text,
  p_description text default '',
  p_website text default null,
  p_location text default null,
  p_contact_email text default null,
  p_contact_phone text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_free uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from public.businesses where owner_id = v_uid) then
    raise exception 'You already have a business workspace.';
  end if;
  select id into v_free from public.subscription_plans where is_default limit 1;
  if v_free is null then raise exception 'No default plan configured.'; end if;

  insert into public.businesses (owner_id, name, business_type, industry, description, website, location, contact_email, contact_phone, onboarded_at)
  values (v_uid, trim(p_name), p_business_type, trim(p_industry), coalesce(trim(p_description), ''),
          nullif(trim(p_website), ''), nullif(trim(p_location), ''), nullif(trim(p_contact_email), ''), nullif(trim(p_contact_phone), ''), now())
  returning id into v_id;

  insert into public.business_members (business_id, user_id, role) values (v_id, v_uid, 'owner');
  insert into public.subscriptions (business_id, plan_id, status) values (v_id, v_free, 'active');
  return v_id;
end $$;

-- Team invitations (Business plan feature, enforced here).
create or replace function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.business_invitations;
  v_members integer;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from public.business_invitations where token = p_token for update;
  if v_inv.id is not null and exists (select 1 from public.business_members where business_id = v_inv.business_id and user_id = v_uid) then
    return v_inv.business_id;  -- already a member (e.g. reopened the link)
  end if;
  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.expires_at < now() then
    raise exception 'This invitation link is invalid or has expired.';
  end if;
  if not app.has_feature(v_inv.business_id, 'team') then
    raise exception 'This workspace''s plan does not include team members.';
  end if;
  select count(*) into v_members from public.business_members where business_id = v_inv.business_id;
  if v_members >= (app.effective_plan(v_inv.business_id)).member_limit then
    raise exception 'This workspace has reached its team member limit.';
  end if;
  insert into public.business_members (business_id, user_id, role) values (v_inv.business_id, v_uid, v_inv.role);
  update public.business_invitations set accepted_by = v_uid, accepted_at = now() where id = v_inv.id;
  return v_inv.business_id;
end $$;

-- Location limit per plan.
create or replace function app.enforce_location_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.business_locations where business_id = new.business_id)
     >= (app.effective_plan(new.business_id)).location_limit then
    raise exception 'Your plan allows % location(s). Upgrade to add more.', (app.effective_plan(new.business_id)).location_limit;
  end if;
  return new;
end $$;
create trigger business_locations_limit before insert on public.business_locations
  for each row execute function app.enforce_location_limit();
