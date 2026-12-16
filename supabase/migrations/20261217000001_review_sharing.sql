-- Review sharing (all plans): owners share a customer's review to social media
-- through a public card page (/s/<token>) and a downloadable image.
--
-- Integrity and privacy rules enforced here, not only in the app:
--   * a review can only be shared if the CUSTOMER ticked "you can share my
--     feedback publicly" when submitting (reviews.share_consent);
--   * the shared quote must be a verbatim excerpt of what the customer wrote;
--   * the name shown is derived from the review (first name or anonymous),
--     never typed by the business;
--   * the public page reads through a service_role-only function and only
--     sees live (not revoked) shares.

-- ----------------------------------------------------------------- consent
alter table public.reviews
  add column share_consent boolean not null default false,
  add column share_consent_at timestamptz;
-- Consent is recorded by the server when the customer submits; members
-- cannot set it (no column grant), so it can't be faked from the dashboard.

-- ----------------------------------------------------------------- shares
create table public.review_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default app.random_slug(12),
  business_id uuid not null references public.businesses (id) on delete cascade,
  review_id uuid not null unique references public.reviews (id) on delete cascade,
  quote text not null check (char_length(quote) between 3 and 600),
  attribution text not null default 'first_name' check (attribution in ('first_name', 'anonymous')),
  display_name text,
  rating smallint check (rating between 1 and 5),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index review_shares_business_idx on public.review_shares (business_id, created_at desc);

create trigger review_shares_updated_at before update on public.review_shares
  for each row execute function app.set_updated_at();

create or replace function app.review_share_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.reviews;
  v_first text;
begin
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.token := old.token;
    new.review_id := old.review_id;
    new.business_id := old.business_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  select * into v_r from public.reviews where id = new.review_id;
  if v_r.id is null or v_r.business_id <> new.business_id then
    raise exception 'Review not found.';
  end if;
  if not v_r.share_consent then
    raise exception 'This customer did not agree to their feedback being shared publicly.';
  end if;

  new.quote := btrim(regexp_replace(new.quote, '\s+', ' ', 'g'));
  if char_length(new.quote) < 3
     or position(lower(new.quote) in lower(regexp_replace(v_r.content, '\s+', ' ', 'g'))) = 0 then
    raise exception 'The shared text must be the customer''s exact words, copied from the review.';
  end if;

  v_first := split_part(btrim(coalesce(v_r.customer_name, '')), ' ', 1);
  new.display_name := case when new.attribution = 'first_name' and v_first <> '' then left(v_first, 40) end;
  new.rating := v_r.rating;
  return new;
end $$;

create trigger review_shares_guard before insert or update on public.review_shares
  for each row execute function app.review_share_guard();

-- ----------------------------------------------------------------- public read
create or replace function public.public_review_share(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_s public.review_shares;
  v_b public.businesses;
  v_r public.reviews;
  v_c public.campaigns;
  v_plan public.subscription_plans;
begin
  select * into v_s from public.review_shares where token = lower(p_token) and revoked_at is null;
  if v_s.id is null then return null; end if;
  select * into v_r from public.reviews where id = v_s.review_id;
  if not v_r.share_consent then return null; end if;
  select * into v_b from public.businesses where id = v_s.business_id;
  select * into v_c from public.campaigns where id = v_r.campaign_id;
  v_plan := app.effective_plan(v_s.business_id);
  return jsonb_build_object(
    'token', v_s.token,
    'business_name', v_b.name,
    'logo_path', case when 'branding' = any (v_plan.features) then v_b.logo_path end,
    'brand_color', case when 'branding' = any (v_plan.features) then v_b.brand_color end,
    'quote', v_s.quote,
    'display_name', v_s.display_name,
    'rating', v_s.rating,
    'submitted_at', v_r.created_at,
    'campaign_slug', case when v_c.id is not null and app.campaign_accepting(v_c) then v_c.slug end
  );
end $$;

-- ----------------------------------------------------------------- privileges
revoke all on public.review_shares from anon, authenticated;
grant all on public.review_shares to service_role;
grant select, delete on public.review_shares to authenticated;
grant insert (business_id, review_id, quote, attribution) on public.review_shares to authenticated;
grant update (quote, attribution, revoked_at) on public.review_shares to authenticated;

alter table public.review_shares enable row level security;
create policy review_shares_select on public.review_shares for select to authenticated
  using (app.is_member(business_id));
create policy review_shares_insert on public.review_shares for insert to authenticated
  with check (app.has_role(business_id, array['owner', 'admin']) and app.has_feature(business_id, 'review_sharing'));
create policy review_shares_update on public.review_shares for update to authenticated
  using (app.has_role(business_id, array['owner', 'admin']))
  with check (app.has_role(business_id, array['owner', 'admin']));
create policy review_shares_delete on public.review_shares for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

revoke all on function app.review_share_guard() from public, anon, authenticated;
revoke all on function public.public_review_share(text) from public, anon, authenticated;
grant execute on function public.public_review_share(text) to service_role;

-- ----------------------------------------------------------------- plans
-- Available on every plan, Free included (configurable like any feature).
update public.subscription_plans
  set features = array_append(features, 'review_sharing')
  where not ('review_sharing' = any (features));
