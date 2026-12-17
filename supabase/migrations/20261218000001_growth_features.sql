-- Reviewsty — 0008 Growth features (non-destructive: only adds columns,
-- tables, functions and policies; no existing data is changed except new
-- plan feature flags and the annual price column).
--
--   * Google review link (shown to EVERY customer after submitting; never
--     gated on rating or sentiment)
--   * complaint tracking ("needs attention"), customer contact consent,
--     browser push subscriptions
--   * onboarding checklist, website widget, staff mentions
--   * multilingual feedback (language code per review), voice-note flag
--   * annual billing, referral programme, platform-admin metrics

-- ----------------------------------------------------------------- businesses
alter table public.businesses
  add column google_review_url text check (google_review_url is null or (char_length(google_review_url) <= 500 and google_review_url ~ '^https://')),
  add column checklist_dismissed_at timestamptz,
  add column onboarding jsonb not null default '{}'::jsonb,
  add column widget_enabled boolean not null default false,
  add column widget_token text not null unique default app.random_slug(16),
  add column referral_code text not null unique default upper(app.random_slug(8));

grant update (google_review_url, checklist_dismissed_at, widget_enabled) on public.businesses to authenticated;

-- Records a real onboarding action (e.g. the owner copied the link). Members only.
create or replace function public.mark_onboarding_step(p_business uuid, p_step text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_member(p_business) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_step not in ('link_copied', 'poster_downloaded', 'templates_copied') then raise exception 'Unknown step'; end if;
  update public.businesses
    set onboarding = onboarding || jsonb_build_object(p_step, coalesce(onboarding ->> p_step, now()::text))
    where id = p_business;
end $$;

-- ----------------------------------------------------------------- reviews: language, complaints
alter table public.reviews
  add column language text not null default 'en' check (language in ('en', 'pcm', 'yo', 'ig', 'ha')),
  add column input_method text not null default 'text' check (input_method in ('text', 'voice')),
  add column attention_status text check (attention_status in ('open', 'resolved')),
  add column attention_reason text,
  add column resolution_note text check (char_length(resolution_note) <= 2000),
  add column resolved_at timestamptz,
  add column resolved_by uuid references auth.users (id) on delete set null,
  add column contact_requested boolean not null default false,
  add column alerted_at timestamptz;

create index reviews_attention_idx on public.reviews (business_id, created_at desc) where attention_status = 'open';

-- Flags low ratings and negative analysis for follow-up. Never re-opens a
-- complaint the owner already resolved; resolution metadata is set here.
create or replace function app.review_attention() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.attention_status is null and (coalesce(new.rating, 5) <= 2 or new.sentiment = 'negative') then
    new.attention_status := 'open';
    new.attention_reason := case when coalesce(new.rating, 5) <= 2 then 'low_rating' else 'negative_feedback' end;
  end if;
  if tg_op = 'UPDATE' and new.attention_status is distinct from old.attention_status then
    if new.attention_status = 'resolved' then
      new.resolved_at := now();
      new.resolved_by := auth.uid();
    elsif new.attention_status = 'open' then
      new.resolved_at := null;
      new.resolved_by := null;
    end if;
  end if;
  return new;
end $$;

create trigger reviews_attention before insert or update of rating, sentiment, attention_status on public.reviews
  for each row execute function app.review_attention();

-- Members can work on complaints; language/consent/contact are server-only.
grant update (attention_status, resolution_note) on public.reviews to authenticated;

-- Contact details the CUSTOMER chose to give for follow-up. Visible to the
-- owner/admin only; written only by the server at submission time.
create table public.review_contacts (
  review_id uuid primary key references public.reviews (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  consent_text text not null,
  created_at timestamptz not null default now()
);
create index review_contacts_business_idx on public.review_contacts (business_id);

-- ----------------------------------------------------------------- push notifications
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  notify_negative boolean not null default true,
  failure_count integer not null default 0,
  last_success_at timestamptz,
  created_at timestamptz not null default now()
);
create index push_subscriptions_business_idx on public.push_subscriptions (business_id);

-- ----------------------------------------------------------------- staff mentions (Business plan)
create table public.staff_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  aliases text[] not null default '{}' check (cardinality(aliases) <= 5),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, name)
);

create table public.review_staff_mentions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_id uuid not null references public.reviews (id) on delete cascade,
  staff_member_id uuid references public.staff_members (id) on delete set null,
  name_mentioned text not null check (char_length(name_mentioned) between 2 and 60),
  sentiment text not null check (sentiment in ('positive', 'neutral', 'negative', 'mixed')),
  quote text check (char_length(quote) <= 400),
  source text not null check (source in ('ai', 'match')),
  created_at timestamptz not null default now()
);
create unique index review_staff_mentions_unique on public.review_staff_mentions (review_id, lower(name_mentioned));
create index review_staff_mentions_business_idx on public.review_staff_mentions (business_id, staff_member_id);

-- A mention is only stored if the name really appears in the customer's words.
create or replace function app.staff_mention_is_real() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_content text;
begin
  select content into v_content from public.reviews where id = new.review_id and business_id = new.business_id;
  if v_content is null or position(lower(btrim(new.name_mentioned)) in lower(v_content)) = 0 then
    raise exception 'Staff name does not appear in the review.';
  end if;
  if new.quote is not null and position(lower(btrim(new.quote)) in lower(v_content)) = 0 then
    new.quote := null;
  end if;
  return new;
end $$;
create trigger review_staff_mentions_real before insert or update on public.review_staff_mentions
  for each row execute function app.staff_mention_is_real();

-- ----------------------------------------------------------------- annual billing
alter table public.subscription_plans
  add column annual_price_kobo bigint check (annual_price_kobo is null or annual_price_kobo > 0),
  add column paystack_annual_plan_code text;
-- Two months free when paying yearly (10 x the configured monthly price).
update public.subscription_plans set annual_price_kobo = price_kobo * 10 where price_kobo > 0 and annual_price_kobo is null;

alter table public.payment_transactions
  add column billing_interval text not null default 'monthly' check (billing_interval in ('monthly', 'yearly'));
alter table public.subscriptions
  add column billing_interval text not null default 'monthly' check (billing_interval in ('monthly', 'yearly'));

-- New plan features (configurable like the others).
update public.subscription_plans set features = array_append(features, 'voice_reviews')
  where code in ('pro', 'business') and not ('voice_reviews' = any (features));
update public.subscription_plans set features = array_append(features, 'staff_mentions')
  where code = 'business' and not ('staff_mentions' = any (features));

-- ----------------------------------------------------------------- referrals
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_business_id uuid not null references public.businesses (id) on delete cascade,
  referred_business_id uuid not null unique references public.businesses (id) on delete cascade,
  code text not null,
  status text not null default 'pending' check (status in ('pending', 'qualified', 'rewarded', 'rejected')),
  reject_reason text,
  qualifying_reference text,
  qualified_at timestamptz,
  rewarded_at timestamptz,
  reward_note text,
  created_at timestamptz not null default now(),
  check (referrer_business_id <> referred_business_id)
);
create index referrals_referrer_idx on public.referrals (referrer_business_id, created_at desc);

-- Called by the server when a business is created from a referral link.
-- Self-referrals (same owner) are recorded as rejected, never rewarded.
create or replace function public.record_referral(p_code text, p_referred uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_referrer public.businesses;
  v_referred public.businesses;
begin
  select * into v_referrer from public.businesses where referral_code = upper(btrim(p_code));
  select * into v_referred from public.businesses where id = p_referred;
  if v_referrer.id is null or v_referred.id is null then return 'invalid'; end if;
  if exists (select 1 from public.referrals where referred_business_id = p_referred) then return 'exists'; end if;
  if v_referrer.id = v_referred.id then return 'rejected'; end if;
  if v_referrer.owner_id = v_referred.owner_id
     or exists (select 1 from public.business_members m where m.business_id = v_referrer.id and m.user_id = v_referred.owner_id) then
    insert into public.referrals (referrer_business_id, referred_business_id, code, status, reject_reason)
    values (v_referrer.id, p_referred, v_referrer.referral_code, 'rejected', 'self_referral');
    return 'rejected';
  end if;
  insert into public.referrals (referrer_business_id, referred_business_id, code)
  values (v_referrer.id, p_referred, v_referrer.referral_code);
  return 'pending';
end $$;

-- Called by the server after a REAL (non-demo), verified payment by the referred business.
create or replace function public.qualify_referral(p_referred uuid, p_reference text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  if not exists (
    select 1 from public.payment_transactions
    where business_id = p_referred and reference = p_reference and status = 'success' and provider <> 'demo' and amount_kobo > 0
  ) then
    return false;
  end if;
  update public.referrals set status = 'qualified', qualified_at = now(), qualifying_reference = p_reference
    where referred_business_id = p_referred and status = 'pending'
    returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

-- Applies the reward (one free month) for a qualified referral, exactly once.
--   paid plan running   -> period end + 1 month
--   free / lapsed       -> Pro for one month from now (complimentary, no payment record)
--   no end date (gift)  -> recorded as rewarded with no plan change
create or replace function public.apply_referral_reward(p_referral uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ref public.referrals;
  v_sub public.subscriptions;
  v_plan public.subscription_plans;
  v_note text;
begin
  select * into v_ref from public.referrals where id = p_referral for update;
  if v_ref.id is null then raise exception 'Referral not found'; end if;
  if v_ref.status <> 'qualified' then raise exception 'Only qualified referrals can be rewarded (status is %).', v_ref.status; end if;

  select * into v_sub from public.subscriptions where business_id = v_ref.referrer_business_id for update;
  v_plan := app.effective_plan(v_ref.referrer_business_id);
  if v_plan.price_kobo > 0 and v_sub.id is not null and v_sub.current_period_end is null then
    v_note := 'No change: the referrer already has a plan with no end date.';
  elsif v_plan.price_kobo > 0 and v_sub.current_period_end > now() then
    update public.subscriptions
      set current_period_end = current_period_end + interval '1 month'
      where id = v_sub.id;
    v_note := format('Extended %s by one month.', v_plan.name);
  else
    if v_sub.id is null then
      insert into public.subscriptions (business_id, plan_id, status, current_period_start, current_period_end)
      values (v_ref.referrer_business_id, (select id from public.subscription_plans where code = 'pro'), 'active', now(), now() + interval '1 month');
    else
      update public.subscriptions
        set plan_id = (select id from public.subscription_plans where code = 'pro'), status = 'active', provider = null,
            current_period_start = now(), current_period_end = now() + interval '1 month',
            cancel_at_period_end = true, scheduled_plan_id = null
        where id = v_sub.id;
    end if;
    v_note := 'Granted one free month of Pro.';
  end if;

  update public.referrals set status = 'rewarded', rewarded_at = now(), reward_note = v_note where id = p_referral;
  return jsonb_build_object('referral', p_referral, 'note', v_note);
end $$;

-- ----------------------------------------------------------------- public functions (service_role only)
-- Re-created to add google_review_url and voice_enabled. Same safety rules as before.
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
    'google_review_url', v_b.google_review_url,
    'title', v_c.name,
    'description', v_c.description,
    'thank_you_message', v_c.thank_you_message,
    'ask_rating', v_c.ask_rating,
    'conversation_enabled', v_c.allow_conversation and 'ai_conversation' = any (v_plan.features),
    'voice_enabled', 'voice_reviews' = any (v_plan.features),
    'accepting', app.campaign_accepting(v_c),
    'limit_reached', coalesce(v_used, 0) >= v_plan.review_limit,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'prompt', q.prompt, 'kind', q.kind, 'required', q.required) order by q.position, q.created_at)
      from public.campaign_questions q where q.campaign_id = v_c.id
    ), '[]'::jsonb)
  );
end $$;

-- Website widget: only reviews the customer agreed to share AND the owner shared.
create or replace function public.public_widget(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_b public.businesses;
  v_plan public.subscription_plans;
begin
  select * into v_b from public.businesses where widget_token = lower(p_token) and widget_enabled;
  if v_b.id is null then return null; end if;
  v_plan := app.effective_plan(v_b.id);
  return jsonb_build_object(
    'business_name', v_b.name,
    'logo_path', case when 'branding' = any (v_plan.features) then v_b.logo_path end,
    'brand_color', case when 'branding' = any (v_plan.features) then v_b.brand_color end,
    'reviews', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select s.token, s.quote, s.display_name, s.rating, r.created_at
        from public.review_shares s join public.reviews r on r.id = s.review_id
        where s.business_id = v_b.id and s.revoked_at is null and r.share_consent
        order by r.created_at desc limit 12
      ) x
    ), '[]'::jsonb)
  );
end $$;

-- Re-created to expose the billing interval.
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
      'recurring', v_sub.provider_subscription_code is not null,
      'billing_interval', v_sub.billing_interval
    ) end
  );
end $$;

-- ----------------------------------------------------------------- platform admin (service_role only)
create or replace function public.platform_metrics() returns jsonb
language sql stable security definer set search_path = '' as $$
  with eff as (
    select b.id, (app.effective_plan(b.id)).code as plan, (app.effective_plan(b.id)).review_limit as review_limit,
           (app.effective_plan(b.id)).price_kobo as price
    from public.businesses b
  ), usage as (
    select e.id, e.review_limit, coalesce(u.reviews_count, 0) as used
    from eff e left join public.usage_records u on u.business_id = e.id and u.period_start = app.current_period_start()
  )
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'businesses', (select count(*) from public.businesses),
    'active_businesses_30d', (select count(distinct business_id) from public.reviews where created_at > now() - interval '30 days'),
    'reviews_total', (select count(*) from public.reviews),
    'reviews_this_month', (select count(*) from public.reviews where created_at >= app.current_period_start()),
    'plans', (select coalesce(jsonb_object_agg(plan, n), '{}'::jsonb) from (select plan, count(*) as n from eff group by plan) p),
    'paid_subscriptions', (
      select count(*) from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
      where p.price_kobo > 0 and s.status in ('active', 'past_due') and s.current_period_end > now()
        and exists (select 1 from public.payment_transactions t where t.business_id = s.business_id and t.status = 'success' and t.provider <> 'demo')
    ),
    'complimentary_plans', (
      select count(*) from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
      where p.price_kobo > 0 and s.status in ('active', 'cancelled', 'past_due')
        and (s.current_period_end is null or s.current_period_end > now())
        and not exists (select 1 from public.payment_transactions t where t.business_id = s.business_id and t.status = 'success' and t.provider <> 'demo')
    ),
    'revenue_kobo', (select coalesce(sum(amount_kobo), 0) from public.payment_transactions where status = 'success' and provider <> 'demo'),
    'revenue_this_month_kobo', (select coalesce(sum(amount_kobo), 0) from public.payment_transactions where status = 'success' and provider <> 'demo' and paid_at >= app.current_period_start()),
    'demo_payments', (select count(*) from public.payment_transactions where status = 'success' and provider = 'demo'),
    'near_limit', (select count(*) from usage where used >= review_limit * 0.8),
    'referrals', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) as n from public.referrals group by status) r)
  )
$$;

create or replace function public.platform_businesses(p_search text default null, p_plan text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid, name text, industry text, owner_email text, created_at timestamptz, plan_code text, subscription_status text,
  current_period_end timestamptz, reviews_this_month integer, review_limit integer, reviews_total bigint, last_review_at timestamptz, revenue_kobo bigint
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, b.industry, u.email::text, b.created_at, (app.effective_plan(b.id)).code, s.status, s.current_period_end,
         coalesce(ur.reviews_count, 0), (app.effective_plan(b.id)).review_limit,
         (select count(*) from public.reviews r where r.business_id = b.id),
         (select max(r.created_at) from public.reviews r where r.business_id = b.id),
         (select coalesce(sum(t.amount_kobo), 0)::bigint from public.payment_transactions t where t.business_id = b.id and t.status = 'success' and t.provider <> 'demo')
  from public.businesses b
  join auth.users u on u.id = b.owner_id
  left join public.subscriptions s on s.business_id = b.id
  left join public.usage_records ur on ur.business_id = b.id and ur.period_start = app.current_period_start()
  where (p_search is null or b.name ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%')
    and (p_plan is null or (app.effective_plan(b.id)).code = p_plan)
  order by b.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;

-- ----------------------------------------------------------------- privileges & RLS
revoke all on public.review_contacts, public.push_subscriptions, public.staff_members, public.review_staff_mentions, public.referrals from anon, authenticated;
grant all on public.review_contacts, public.push_subscriptions, public.staff_members, public.review_staff_mentions, public.referrals to service_role;

alter table public.review_contacts enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.staff_members enable row level security;
alter table public.review_staff_mentions enable row level security;
alter table public.referrals enable row level security;

grant select, delete on public.review_contacts to authenticated;
create policy review_contacts_select on public.review_contacts for select to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));
create policy review_contacts_delete on public.review_contacts for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

-- Subscriptions are created by the server (after checks); users manage their own.
grant select, delete on public.push_subscriptions to authenticated;
grant update (notify_negative) on public.push_subscriptions to authenticated;
create policy push_subscriptions_own on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_subscriptions_update on public.push_subscriptions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

grant select, delete on public.staff_members to authenticated;
grant insert (business_id, name, aliases) on public.staff_members to authenticated;
grant update (name, aliases, is_active) on public.staff_members to authenticated;
create policy staff_members_select on public.staff_members for select to authenticated using (app.is_member(business_id));
create policy staff_members_insert on public.staff_members for insert to authenticated
  with check (app.has_role(business_id, array['owner', 'admin']) and app.has_feature(business_id, 'staff_mentions'));
create policy staff_members_update on public.staff_members for update to authenticated
  using (app.has_role(business_id, array['owner', 'admin'])) with check (app.has_role(business_id, array['owner', 'admin']));
create policy staff_members_delete on public.staff_members for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

grant select on public.review_staff_mentions to authenticated;
grant update (staff_member_id) on public.review_staff_mentions to authenticated;
create policy review_staff_mentions_select on public.review_staff_mentions for select to authenticated
  using (app.is_member(business_id) and app.has_feature(business_id, 'staff_mentions'));
create policy review_staff_mentions_update on public.review_staff_mentions for update to authenticated
  using (app.has_role(business_id, array['owner', 'admin'])) with check (app.has_role(business_id, array['owner', 'admin']));

grant select on public.referrals to authenticated;
create policy referrals_select on public.referrals for select to authenticated using (app.is_member(referrer_business_id));

revoke all on function app.review_attention() from public, anon, authenticated;
revoke all on function app.staff_mention_is_real() from public, anon, authenticated;
revoke all on function public.mark_onboarding_step(uuid, text) from public, anon;
grant execute on function public.mark_onboarding_step(uuid, text) to authenticated;
revoke all on function public.record_referral(text, uuid) from public, anon, authenticated;
revoke all on function public.qualify_referral(uuid, text) from public, anon, authenticated;
revoke all on function public.apply_referral_reward(uuid) from public, anon, authenticated;
revoke all on function public.public_campaign(text) from public, anon, authenticated;
revoke all on function public.public_widget(text) from public, anon, authenticated;
revoke all on function public.platform_metrics() from public, anon, authenticated;
revoke all on function public.platform_businesses(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.record_referral(text, uuid), public.qualify_referral(uuid, text), public.apply_referral_reward(uuid),
  public.public_campaign(text), public.public_widget(text), public.platform_metrics(), public.platform_businesses(text, text, integer, integer)
  to service_role;
revoke all on function public.business_entitlements(uuid) from public, anon;
grant execute on function public.business_entitlements(uuid) to authenticated, service_role;
