-- =============================================================================
-- InsightLoop — 0002 Campaigns, reviews and the public submission path
--
-- Public visitors never touch these tables directly. The Next.js server calls
-- public_campaign(), record_campaign_visit() and submit_review() with the
-- service role (granted in 0004) after rate-limiting by IP. submit_review()
-- validates, enforces the monthly allowance atomically and saves the review
-- in ONE transaction, so only successful submissions are ever counted.
-- =============================================================================

create or replace function app.random_slug(p_len integer default 10) returns text
language sql volatile as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, p_len)
$$;

-- ----------------------------------------------------------------- campaigns
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  location_id uuid references public.business_locations (id) on delete set null,
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique default app.random_slug(10) check (slug ~ '^[a-z0-9-]{6,64}$'),
  purpose text not null default 'general' check (purpose in ('general', 'post_purchase', 'service_quality', 'product_feedback', 'event', 'support', 'other')),
  description text not null default '' check (char_length(description) <= 600),
  thank_you_message text check (char_length(thank_you_message) <= 400),
  status text not null default 'active' check (status in ('active', 'paused')),
  ask_rating boolean not null default true,
  allow_conversation boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index campaigns_business_idx on public.campaigns (business_id, created_at desc);
create index campaigns_business_status_idx on public.campaigns (business_id, status);
create trigger campaigns_updated_at before update on public.campaigns
  for each row execute function app.set_updated_at();

create table public.campaign_questions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  position smallint not null default 0 check (position between 0 and 50),
  prompt text not null check (char_length(trim(prompt)) between 3 and 300),
  kind text not null default 'long_text' check (kind in ('short_text', 'long_text', 'yes_no')),
  required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index campaign_questions_campaign_idx on public.campaign_questions (campaign_id, position);
create trigger campaign_questions_updated_at before update on public.campaign_questions
  for each row execute function app.set_updated_at();

-- A question's business_id must match its campaign's (no cross-tenant links).
create or replace function app.question_business_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.business_id = new.business_id) then
    raise exception 'Question does not belong to this business' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger campaign_questions_business_check before insert or update on public.campaign_questions
  for each row execute function app.question_business_matches();

-- Active-campaign limit per plan (Free: 1). Enforced in the database.
create or replace function app.enforce_campaign_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
  v_active integer;
begin
  if new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' then return new; end if;
  v_limit := (app.effective_plan(new.business_id)).campaign_limit;
  if v_limit is null then return new; end if;
  select count(*) into v_active from public.campaigns
    where business_id = new.business_id and status = 'active' and id <> new.id;
  if v_active >= v_limit then
    raise exception 'Your plan allows % active campaign(s). Pause another campaign or upgrade.', v_limit;
  end if;
  return new;
end $$;
create trigger campaigns_limit before insert or update of status on public.campaigns
  for each row execute function app.enforce_campaign_limit();

-- Location must belong to the same business.
create or replace function app.campaign_location_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.location_id is not null and not exists (
    select 1 from public.business_locations l where l.id = new.location_id and l.business_id = new.business_id
  ) then
    raise exception 'Location does not belong to this business' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger campaigns_location_check before insert or update of location_id on public.campaigns
  for each row execute function app.campaign_location_matches();

-- Unique visitors per campaign per day (never counted as reviews).
create table public.campaign_visits (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  visitor_hash text not null check (char_length(visitor_hash) between 16 and 128),
  visit_date date not null default (now() at time zone 'Africa/Lagos')::date,
  source text check (source in ('link', 'qr', 'whatsapp')),
  created_at timestamptz not null default now(),
  unique (campaign_id, visitor_hash, visit_date)
);
create index campaign_visits_business_idx on public.campaign_visits (business_id, created_at);

-- ----------------------------------------------------------------- reviews
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  location_id uuid references public.business_locations (id) on delete set null,
  client_submission_id uuid not null,
  fingerprint text,
  customer_name text check (char_length(customer_name) <= 80),
  rating smallint check (rating between 1 and 5),
  content text not null default '' check (char_length(content) <= 12000),
  mode text not null default 'form' check (mode in ('form', 'conversation')),
  sentiment text check (sentiment in ('positive', 'neutral', 'negative', 'mixed')),
  analysis_status text not null default 'pending' check (analysis_status in ('pending', 'done', 'failed')),
  internal_note text check (char_length(internal_note) <= 2000),
  is_archived boolean not null default false,
  search tsvector generated always as (to_tsvector('simple', coalesce(customer_name, '') || ' ' || content)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, client_submission_id)
);
create index reviews_business_created_idx on public.reviews (business_id, created_at desc);
create index reviews_campaign_idx on public.reviews (campaign_id, created_at desc);
create index reviews_business_sentiment_idx on public.reviews (business_id, sentiment);
create index reviews_business_rating_idx on public.reviews (business_id, rating);
create index reviews_pending_idx on public.reviews (business_id) where analysis_status = 'pending';
create index reviews_fingerprint_idx on public.reviews (fingerprint, created_at desc);
create index reviews_search_idx on public.reviews using gin (search);
create trigger reviews_updated_at before update on public.reviews
  for each row execute function app.set_updated_at();

create table public.review_answers (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  question_id uuid references public.campaign_questions (id) on delete set null,
  question_prompt text not null,        -- snapshot: questions can be edited later
  question_kind text not null,
  position smallint not null default 0,
  answer text not null check (char_length(answer) <= 2000),
  created_at timestamptz not null default now()
);
create index review_answers_review_idx on public.review_answers (review_id, position);

create table public.review_conversations (
  review_id uuid primary key references public.reviews (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  messages jsonb not null check (jsonb_typeof(messages) = 'array'),
  created_at timestamptz not null default now()
);
create index review_conversations_business_idx on public.review_conversations (business_id);

create table public.review_responses (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  tone text not null check (tone in ('professional', 'friendly', 'apologetic', 'appreciative', 'custom')),
  content text not null check (char_length(trim(content)) between 1 and 3000),
  source text not null default 'ai' check (source in ('ai', 'manual')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index review_responses_review_idx on public.review_responses (review_id, created_at desc);
create trigger review_responses_updated_at before update on public.review_responses
  for each row execute function app.set_updated_at();

create or replace function app.child_business_matches_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.reviews r where r.id = new.review_id and r.business_id = new.business_id) then
    raise exception 'Record does not belong to this business' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger review_responses_business_check before insert or update on public.review_responses
  for each row execute function app.child_business_matches_review();

-- ----------------------------------------------------------------- public RPCs
-- Whether a campaign may accept submissions right now (status + plan limit
-- on active campaigns: after a downgrade only the oldest N stay open).
create or replace function app.campaign_accepting(p_campaign public.campaigns) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer;
  v_rank integer;
begin
  if p_campaign.status <> 'active' then return false; end if;
  v_limit := (app.effective_plan(p_campaign.business_id)).campaign_limit;
  if v_limit is null then return true; end if;
  select count(*) into v_rank from public.campaigns
    where business_id = p_campaign.business_id and status = 'active'
      and (created_at, id) < (p_campaign.created_at, p_campaign.id);
  return v_rank < v_limit;
end $$;

-- Safe public view of a campaign. Contains no internal business data beyond
-- what the review page displays. business_id is for server-side use (AI
-- usage logging) and is stripped before anything reaches the browser.
create or replace function public.public_campaign(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_b public.businesses;
  v_plan public.subscription_plans;
  v_used integer;
begin
  select * into v_c from public.campaigns where slug = lower(p_slug);
  if v_c.id is null then return null; end if;
  select * into v_b from public.businesses where id = v_c.business_id;
  v_plan := app.effective_plan(v_c.business_id);
  select reviews_count into v_used from public.usage_records
    where business_id = v_c.business_id and period_start = app.current_period_start();

  return jsonb_build_object(
    'campaign_id', v_c.id,
    'business_id', v_c.business_id,
    'slug', v_c.slug,
    'business_name', v_b.name,
    'logo_path', case when 'branding' = any (v_plan.features) then v_b.logo_path end,
    'brand_color', case when 'branding' = any (v_plan.features) then v_b.brand_color end,
    'title', v_c.name,
    'description', v_c.description,
    'thank_you_message', v_c.thank_you_message,
    'ask_rating', v_c.ask_rating,
    'conversation_enabled', v_c.allow_conversation and 'ai_conversation' = any (v_plan.features),
    'accepting', app.campaign_accepting(v_c),
    'limit_reached', coalesce(v_used, 0) >= v_plan.review_limit,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'prompt', q.prompt, 'kind', q.kind, 'required', q.required) order by q.position, q.created_at)
      from public.campaign_questions q where q.campaign_id = v_c.id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.record_campaign_visit(p_slug text, p_visitor_hash text, p_source text default 'link')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
begin
  select * into v_c from public.campaigns where slug = lower(p_slug);
  if v_c.id is null then return; end if;
  insert into public.campaign_visits (campaign_id, business_id, visitor_hash, source)
  values (v_c.id, v_c.business_id, p_visitor_hash, case when p_source in ('link', 'qr', 'whatsapp') then p_source else 'link' end)
  on conflict (campaign_id, visitor_hash, visit_date) do nothing;
end $$;

-- Error messages are stable codes; the API maps them to friendly text.
--   CAMPAIGN_NOT_FOUND, CAMPAIGN_INACTIVE, LIMIT_REACHED, RATE_LIMITED,
--   DUPLICATE, INVALID:<detail>
create or replace function public.submit_review(p_slug text, p_payload jsonb, p_fingerprint text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_plan public.subscription_plans;
  v_submission uuid;
  v_existing uuid;
  v_rating smallint;
  v_name text;
  v_mode text;
  v_answers jsonb := coalesce(p_payload -> 'answers', '[]'::jsonb);
  v_messages jsonb := p_payload -> 'conversation';
  v_content text := '';
  v_answer record;
  v_q public.campaign_questions;
  v_text text;
  v_review uuid;
  v_count integer;
  v_pos integer := 0;
begin
  select * into v_c from public.campaigns where slug = lower(p_slug);
  if v_c.id is null then raise exception 'CAMPAIGN_NOT_FOUND'; end if;
  if not app.campaign_accepting(v_c) then raise exception 'CAMPAIGN_INACTIVE'; end if;

  begin
    v_submission := (p_payload ->> 'submission_id')::uuid;
  exception when others then
    raise exception 'INVALID:submission_id';
  end;
  if v_submission is null then raise exception 'INVALID:submission_id'; end if;

  -- Idempotent retries (double taps, flaky networks) return the same review.
  select id into v_existing from public.reviews
    where business_id = v_c.business_id and client_submission_id = v_submission;
  if v_existing is not null then
    return jsonb_build_object('review_id', v_existing, 'duplicate', true);
  end if;

  -- Spam: at most 5 submissions per hour from one fingerprint per campaign.
  if p_fingerprint is not null then
    select count(*) into v_count from public.reviews
      where fingerprint = p_fingerprint and campaign_id = v_c.id and created_at > now() - interval '1 hour';
    if v_count >= 5 then raise exception 'RATE_LIMITED'; end if;
  end if;

  v_mode := coalesce(p_payload ->> 'mode', 'form');
  if v_mode not in ('form', 'conversation') then raise exception 'INVALID:mode'; end if;
  if v_mode = 'conversation' and not (v_c.allow_conversation and app.has_feature(v_c.business_id, 'ai_conversation')) then
    raise exception 'INVALID:mode';
  end if;

  v_name := nullif(left(trim(coalesce(p_payload ->> 'customer_name', '')), 80), '');

  if p_payload ? 'rating' and jsonb_typeof(p_payload -> 'rating') = 'number' then
    v_rating := (p_payload ->> 'rating')::numeric::smallint;
    if v_rating not between 1 and 5 then raise exception 'INVALID:rating'; end if;
  end if;
  if not v_c.ask_rating then v_rating := null; end if;
  if v_c.ask_rating and v_rating is null then raise exception 'INVALID:rating_required'; end if;

  if jsonb_typeof(v_answers) <> 'array' or jsonb_array_length(v_answers) > 50 then raise exception 'INVALID:answers'; end if;

  -- Build content from the CUSTOMER'S words only.
  if v_mode = 'form' then
    for v_q in select * from public.campaign_questions where campaign_id = v_c.id order by position, created_at loop
      select trim(a ->> 'answer') into v_text from jsonb_array_elements(v_answers) a
        where a ->> 'question_id' = v_q.id::text limit 1;
      if v_q.required and coalesce(v_text, '') = '' then raise exception 'INVALID:required:%', v_q.id; end if;
      if v_text is not null and v_text <> '' then
        if char_length(v_text) > 2000 then raise exception 'INVALID:too_long:%', v_q.id; end if;
        if v_q.kind = 'yes_no' and lower(v_text) not in ('yes', 'no') then raise exception 'INVALID:yes_no:%', v_q.id; end if;
        v_content := v_content || v_q.prompt || E'\n' || v_text || E'\n\n';
      end if;
    end loop;
    -- Reject answers to questions that are not part of this campaign.
    if exists (
      select 1 from jsonb_array_elements(v_answers) a
      where not exists (select 1 from public.campaign_questions q where q.campaign_id = v_c.id and q.id::text = a ->> 'question_id')
    ) then raise exception 'INVALID:unknown_question'; end if;
  else
    if v_messages is null or jsonb_typeof(v_messages) <> 'array' or jsonb_array_length(v_messages) > 10 then
      raise exception 'INVALID:conversation';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_messages) m
      where m ->> 'role' not in ('assistant', 'customer')
         or char_length(coalesce(m ->> 'content', '')) > 2000
    ) then raise exception 'INVALID:conversation'; end if;
    select coalesce(string_agg(trim(m ->> 'content'), E'\n\n'), '') into v_content
      from jsonb_array_elements(v_messages) m
      where m ->> 'role' = 'customer' and trim(coalesce(m ->> 'content', '')) <> '';
  end if;

  v_content := trim(v_content);
  if v_content = '' and v_rating is null then raise exception 'INVALID:empty'; end if;

  -- Same text from the same visitor within 24 hours = duplicate.
  if p_fingerprint is not null and v_content <> '' and exists (
    select 1 from public.reviews
    where business_id = v_c.business_id and fingerprint = p_fingerprint
      and content = v_content and created_at > now() - interval '24 hours'
  ) then raise exception 'DUPLICATE'; end if;

  -- Atomic allowance check + increment (per business, per month).
  v_plan := app.effective_plan(v_c.business_id);
  if v_plan.review_limit <= 0 then raise exception 'LIMIT_REACHED'; end if;
  insert into public.usage_records as u (business_id, period_start, reviews_count, updated_at)
  values (v_c.business_id, app.current_period_start(), 1, now())
  on conflict (business_id, period_start) do update
    set reviews_count = u.reviews_count + 1, updated_at = now()
    where u.reviews_count < v_plan.review_limit
  returning reviews_count into v_count;
  if v_count is null then raise exception 'LIMIT_REACHED'; end if;

  insert into public.reviews (business_id, campaign_id, location_id, client_submission_id, fingerprint, customer_name, rating, content, mode)
  values (v_c.business_id, v_c.id, v_c.location_id, v_submission, p_fingerprint, v_name, v_rating, v_content, v_mode)
  returning id into v_review;

  if v_mode = 'form' then
    for v_q in select * from public.campaign_questions where campaign_id = v_c.id order by position, created_at loop
      select trim(a ->> 'answer') into v_text from jsonb_array_elements(v_answers) a
        where a ->> 'question_id' = v_q.id::text limit 1;
      if v_text is not null and v_text <> '' then
        insert into public.review_answers (review_id, business_id, question_id, question_prompt, question_kind, position, answer)
        values (v_review, v_c.business_id, v_q.id, v_q.prompt, v_q.kind, v_pos, v_text);
        v_pos := v_pos + 1;
      end if;
    end loop;
  else
    insert into public.review_conversations (review_id, business_id, messages)
    values (v_review, v_c.business_id, (
      select jsonb_agg(jsonb_build_object('role', m ->> 'role', 'content', left(trim(m ->> 'content'), 2000)))
      from jsonb_array_elements(v_messages) m where trim(coalesce(m ->> 'content', '')) <> ''
    ));
  end if;

  return jsonb_build_object('review_id', v_review, 'business_id', v_c.business_id, 'duplicate', false, 'reviews_used', v_count);
end $$;
