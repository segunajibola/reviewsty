-- =============================================================================
-- InsightLoop — 0003 AI analysis, insights, improvement tracking, learning,
-- testimonials, analytics/scorecard functions.
--
-- AI output tables are written only by the server (service_role) after it has
-- validated the model output with Zod and checked the business's plan.
-- Members can read them and change workflow columns (status) only.
-- =============================================================================

-- Fixed scorecard categories (shared by AI prompts, fallback and SQL).
create or replace function app.scorecard_categories() returns text[]
language sql immutable as $$
  select array['customer_service', 'communication', 'quality', 'pricing_value', 'delivery']::text[]
$$;

-- ----------------------------------------------------------------- per-review analysis
create table public.review_ai_analyses (
  review_id uuid primary key references public.reviews (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  provider text not null check (provider in ('openai', 'fallback')),
  model text not null,
  sentiment text not null check (sentiment in ('positive', 'neutral', 'negative', 'mixed')),
  confidence text not null default 'medium' check (confidence in ('low', 'medium', 'high')),
  summary text not null default '',
  topics jsonb not null default '[]'::jsonb,          -- [{name, sentiment}]
  compliments jsonb not null default '[]'::jsonb,     -- [text]
  complaints jsonb not null default '[]'::jsonb,      -- [text]
  experience_issues jsonb not null default '[]'::jsonb,
  opportunities jsonb not null default '[]'::jsonb,
  categories jsonb not null default '[]'::jsonb,      -- [{category, sentiment}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index review_ai_analyses_business_idx on public.review_ai_analyses (business_id);
create trigger review_ai_analyses_updated_at before update on public.review_ai_analyses
  for each row execute function app.set_updated_at();

-- ----------------------------------------------------------------- business insights
create table public.business_insights (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('problem', 'opportunity', 'strength')),
  scope text not null check (scope in ('trend', 'observation')), -- observation = 1-2 reviews, not a trend
  title text not null check (char_length(title) <= 200),
  explanation text not null default '',
  assumptions text not null default '',      -- what the AI inferred beyond the evidence
  suggested_next_step text not null default '',
  priority text not null check (priority in ('high', 'medium', 'low')),
  category text check (category is null or category = any (app.scorecard_categories())),
  evidence_count integer not null default 0 check (evidence_count >= 0), -- counted by the server, never by the model
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved', 'dismissed')),
  provider text not null check (provider in ('openai', 'fallback')),
  model text not null,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_insights_business_idx on public.business_insights (business_id, status, priority);
create trigger business_insights_updated_at before update on public.business_insights
  for each row execute function app.set_updated_at();

create table public.insight_reviews (
  insight_id uuid not null references public.business_insights (id) on delete cascade,
  review_id uuid not null references public.reviews (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  quote text check (char_length(quote) <= 600),   -- verified to appear in the review text
  primary key (insight_id, review_id)
);
create index insight_reviews_review_idx on public.insight_reviews (review_id);

-- ----------------------------------------------------------------- recommendations
create table public.improvement_recommendations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  insight_id uuid not null unique references public.business_insights (id) on delete cascade,
  problem text not null,
  why_it_matters text not null,
  actions jsonb not null default '[]'::jsonb,              -- [{title, detail}]
  resource_suggestions jsonb not null default '[]'::jsonb, -- [{type, topic, search_query, why}] — search topics, NOT verified resources
  success_metrics jsonb not null default '[]'::jsonb,      -- [text]
  priority text not null check (priority in ('high', 'medium', 'low')),
  difficulty text not null check (difficulty in ('easy', 'moderate', 'difficult')),
  status text not null default 'new' check (status in ('new', 'planned', 'dismissed')),
  provider text not null check (provider in ('openai', 'fallback')),
  model text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index improvement_recommendations_business_idx on public.improvement_recommendations (business_id, created_at desc);
create trigger improvement_recommendations_updated_at before update on public.improvement_recommendations
  for each row execute function app.set_updated_at();

-- ----------------------------------------------------------------- improvement plans
create table public.improvement_plans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  insight_id uuid references public.business_insights (id) on delete set null,
  recommendation_id uuid references public.improvement_recommendations (id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 160),
  problem text not null default '' check (char_length(problem) <= 1000),
  description text not null default '' check (char_length(description) <= 3000),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  assignee_name text check (char_length(assignee_name) <= 80),
  start_date date,
  target_date date,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed', 'cancelled')),
  completed_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (target_date is null or start_date is null or target_date >= start_date)
);
create index improvement_plans_business_idx on public.improvement_plans (business_id, status);
create trigger improvement_plans_updated_at before update on public.improvement_plans
  for each row execute function app.set_updated_at();

create table public.improvement_actions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.improvement_plans (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 200),
  detail text not null default '' check (char_length(detail) <= 1000),
  position smallint not null default 0,
  source text not null default 'custom' check (source in ('ai', 'custom')),
  is_done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index improvement_actions_plan_idx on public.improvement_actions (plan_id, position);
create index improvement_actions_business_open_idx on public.improvement_actions (business_id) where not is_done;
create trigger improvement_actions_updated_at before update on public.improvement_actions
  for each row execute function app.set_updated_at();

create or replace function app.action_business_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.improvement_plans p where p.id = new.plan_id and p.business_id = new.business_id) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  new.done_at := case when new.is_done then coalesce(new.done_at, now()) else null end;
  return new;
end $$;
create trigger improvement_actions_business_check before insert or update on public.improvement_actions
  for each row execute function app.action_business_matches();

create or replace function app.plan_links_match() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.insight_id is not null and not exists (select 1 from public.business_insights i where i.id = new.insight_id and i.business_id = new.business_id) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  if new.recommendation_id is not null and not exists (select 1 from public.improvement_recommendations r where r.id = new.recommendation_id and r.business_id = new.business_id) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  new.completed_at := case when new.status = 'completed' then coalesce(new.completed_at, now()) else null end;
  return new;
end $$;
create trigger improvement_plans_links_check before insert or update on public.improvement_plans
  for each row execute function app.plan_links_match();

-- ----------------------------------------------------------------- learning resources
-- Curated catalogue, kept separate from AI suggestions. business_id null = global.
create table public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete cascade,
  section text not null check (section in ('do', 'read', 'watch', 'learn')),
  resource_type text not null check (resource_type in ('guide', 'article', 'book', 'video', 'course', 'tutorial')),
  title text not null check (char_length(title) <= 200),
  author text check (char_length(author) <= 200),
  description text not null default '' check (char_length(description) <= 1000),
  body text check (char_length(body) <= 20000),       -- markdown for in-app guides
  url text check (url is null or url ~* '^https://'),
  topics text[] not null default '{}',
  verification text not null check (verification in ('platform_guide', 'curated', 'search_suggestion')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index learning_resources_topics_idx on public.learning_resources using gin (topics);
create index learning_resources_section_idx on public.learning_resources (section) where is_active;

create table public.saved_resources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  resource_id uuid not null references public.learning_resources (id) on delete cascade,
  plan_id uuid references public.improvement_plans (id) on delete set null,
  status text not null default 'saved' check (status in ('saved', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, resource_id)
);
create index saved_resources_plan_idx on public.saved_resources (plan_id);
create trigger saved_resources_updated_at before update on public.saved_resources
  for each row execute function app.set_updated_at();

create or replace function app.saved_resource_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.plan_id is not null and not exists (select 1 from public.improvement_plans p where p.id = new.plan_id and p.business_id = new.business_id) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  if not exists (select 1 from public.learning_resources r where r.id = new.resource_id and (r.business_id is null or r.business_id = new.business_id)) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  new.completed_at := case when new.status = 'completed' then coalesce(new.completed_at, now()) else null end;
  return new;
end $$;
create trigger saved_resources_check before insert or update on public.saved_resources
  for each row execute function app.saved_resource_matches();

-- ----------------------------------------------------------------- testimonials
create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_id uuid not null unique references public.reviews (id) on delete cascade,
  original_text text not null,                -- exact customer words (never edited)
  draft_text text,                            -- AI-polished suggestion
  final_text text check (char_length(final_text) <= 2000), -- business-edited version
  attribution text check (char_length(attribution) <= 120),
  status text not null default 'draft' check (status in ('draft', 'awaiting_approval', 'approved', 'rejected')),
  approval_note text check (char_length(approval_note) <= 500),
  approved_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index testimonials_business_idx on public.testimonials (business_id, status);
create trigger testimonials_updated_at before update on public.testimonials
  for each row execute function app.set_updated_at();

create or replace function app.testimonial_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.reviews r where r.id = new.review_id and r.business_id = new.business_id) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.original_text is distinct from old.original_text then
    raise exception 'The original customer feedback cannot be changed.';
  end if;
  new.approved_at := case when new.status = 'approved' then coalesce(new.approved_at, now()) else null end;
  return new;
end $$;
create trigger testimonials_check before insert or update on public.testimonials
  for each row execute function app.testimonial_matches();

-- =============================================================================
-- Analytics (SECURITY INVOKER: RLS applies; plus an explicit member check).
-- All counts come from real rows. The UI hides ratios below a minimum sample.
-- =============================================================================
create or replace function app.assert_member(p_business uuid) returns void
language plpgsql stable as $$
begin
  if auth.role() is distinct from 'service_role' and not app.is_member(p_business) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
end $$;

create or replace function public.analytics_overview(p_business uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return (
    select jsonb_build_object(
      'total', count(*),
      'rated', count(rating),
      'avg_rating', round(avg(rating)::numeric, 2),
      'analyzed', count(*) filter (where sentiment is not null),
      'positive', count(*) filter (where sentiment = 'positive'),
      'neutral', count(*) filter (where sentiment = 'neutral'),
      'negative', count(*) filter (where sentiment = 'negative'),
      'mixed', count(*) filter (where sentiment = 'mixed'),
      'pending', count(*) filter (where analysis_status = 'pending')
    )
    from public.reviews
    where business_id = p_business and created_at >= p_from and created_at < p_to
  );
end $$;

create or replace function public.analytics_monthly(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (month date, reviews bigint, rated bigint, avg_rating numeric, positive bigint, negative bigint, neutral bigint, mixed bigint)
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select date_trunc('month', r.created_at at time zone app.usage_timezone())::date as month,
           count(*), count(r.rating), round(avg(r.rating)::numeric, 2),
           count(*) filter (where r.sentiment = 'positive'),
           count(*) filter (where r.sentiment = 'negative'),
           count(*) filter (where r.sentiment = 'neutral'),
           count(*) filter (where r.sentiment = 'mixed')
    from public.reviews r
    where r.business_id = p_business and r.created_at >= p_from and r.created_at < p_to
    group by 1 order by 1;
end $$;

create or replace function public.analytics_daily(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (day date, reviews bigint)
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select (r.created_at at time zone app.usage_timezone())::date, count(*)
    from public.reviews r
    where r.business_id = p_business and r.created_at >= p_from and r.created_at < p_to
    group by 1 order by 1;
end $$;

-- Most frequent topic labels by sentiment ('negative' = complaints, 'positive' = compliments).
create or replace function public.analytics_topics(p_business uuid, p_from timestamptz, p_to timestamptz, p_sentiment text, p_limit integer default 8)
returns table (topic text, mentions bigint, review_ids uuid[])
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select lower(t ->> 'name') as topic, count(distinct a.review_id), (array_agg(distinct a.review_id))[1:20]
    from public.review_ai_analyses a
    join public.reviews r on r.id = a.review_id
    cross join lateral jsonb_array_elements(a.topics) t
    where a.business_id = p_business and r.created_at >= p_from and r.created_at < p_to
      and t ->> 'sentiment' = p_sentiment and coalesce(t ->> 'name', '') <> ''
    group by 1
    order by 2 desc, 1
    limit least(greatest(p_limit, 1), 50);
end $$;

create or replace function public.analytics_campaigns(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (campaign_id uuid, name text, status text, created_at timestamptz, visits bigint, submissions bigint, avg_rating numeric)
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select c.id, c.name, c.status, c.created_at,
      (select count(*) from public.campaign_visits v where v.campaign_id = c.id and v.created_at >= p_from and v.created_at < p_to),
      (select count(*) from public.reviews r where r.campaign_id = c.id and r.created_at >= p_from and r.created_at < p_to),
      (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.campaign_id = c.id and r.created_at >= p_from and r.created_at < p_to)
    from public.campaigns c
    where c.business_id = p_business
    order by c.created_at desc;
end $$;

-- Scorecard: per-category mention counts from analysed reviews. Scores are
-- computed in the app ONLY when mentions >= the minimum sample.
create or replace function public.scorecard_counts(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (category text, positive bigint, neutral bigint, negative bigint, mentions bigint)
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select cat, count(*) filter (where s = 'positive'), count(*) filter (where s in ('neutral', 'mixed')), count(*) filter (where s = 'negative'), count(*)
    from (
      select distinct on (a.review_id, c ->> 'category') a.review_id, c ->> 'category' as cat, c ->> 'sentiment' as s
      from public.review_ai_analyses a
      join public.reviews r on r.id = a.review_id
      cross join lateral jsonb_array_elements(a.categories) c
      where a.business_id = p_business and r.created_at >= p_from and r.created_at < p_to
        and c ->> 'category' = any (app.scorecard_categories())
    ) x
    group by cat;
end $$;

create or replace function public.scorecard_monthly(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (month date, category text, positive bigint, neutral bigint, negative bigint, mentions bigint)
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select m, cat, count(*) filter (where s = 'positive'), count(*) filter (where s in ('neutral', 'mixed')), count(*) filter (where s = 'negative'), count(*)
    from (
      select distinct on (a.review_id, c ->> 'category')
        date_trunc('month', r.created_at at time zone app.usage_timezone())::date as m,
        c ->> 'category' as cat, c ->> 'sentiment' as s
      from public.review_ai_analyses a
      join public.reviews r on r.id = a.review_id
      cross join lateral jsonb_array_elements(a.categories) c
      where a.business_id = p_business and r.created_at >= p_from and r.created_at < p_to
        and c ->> 'category' = any (app.scorecard_categories())
    ) x
    group by m, cat order by m, cat;
end $$;

-- Reviews behind a scorecard category (for "view the feedback behind each score").
create or replace function public.scorecard_reviews(p_business uuid, p_category text, p_from timestamptz, p_to timestamptz)
returns table (review_id uuid, sentiment text, created_at timestamptz, summary text)
language plpgsql stable as $$
begin
  perform app.assert_member(p_business);
  return query
    select distinct on (a.review_id) a.review_id, c ->> 'sentiment', r.created_at, a.summary
    from public.review_ai_analyses a
    join public.reviews r on r.id = a.review_id
    cross join lateral jsonb_array_elements(a.categories) c
    where a.business_id = p_business and c ->> 'category' = p_category
      and r.created_at >= p_from and r.created_at < p_to
    order by a.review_id, r.created_at desc
    limit 200;
end $$;
