-- =============================================================================
-- InsightLoop — 0004 Row Level Security and privileges
--
-- Principle: revoke everything from the API roles, then grant back only what
-- each role needs. Users act through RLS; column-level UPDATE grants stop
-- users editing system columns (owner_id, evidence_count, plan, ...).
-- Paid features are also enforced here for direct API writes.
-- =============================================================================

-- ----------------------------------------------------------------- revoke defaults
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema app from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema app to service_role;

-- Helpers used inside RLS policies, column defaults and invoker functions.
grant execute on function
  app.is_member(uuid), app.has_role(uuid, text[]), app.shares_business(uuid),
  app.has_feature(uuid, text), app.effective_plan(uuid), app.assert_member(uuid),
  app.usage_timezone(), app.current_period_start(), app.current_period_reset_at(),
  app.scorecard_categories(), app.random_slug(integer)
to authenticated;

-- RPCs for signed-in users.
grant execute on function
  public.create_business(text, text, text, text, text, text, text, text),
  public.accept_invitation(text),
  public.business_entitlements(uuid),
  public.analytics_overview(uuid, timestamptz, timestamptz),
  public.analytics_monthly(uuid, timestamptz, timestamptz),
  public.analytics_daily(uuid, timestamptz, timestamptz),
  public.analytics_topics(uuid, timestamptz, timestamptz, text, integer),
  public.analytics_campaigns(uuid, timestamptz, timestamptz),
  public.scorecard_counts(uuid, timestamptz, timestamptz),
  public.scorecard_monthly(uuid, timestamptz, timestamptz),
  public.scorecard_reviews(uuid, text, timestamptz, timestamptz)
to authenticated;
-- public_campaign / record_campaign_visit / submit_review: service_role ONLY
-- (called by the rate-limited Next.js public API, never from the browser).

-- ----------------------------------------------------------------- enable RLS
alter table public.profiles enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invitations enable row level security;
alter table public.business_locations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payment_events enable row level security;
alter table public.usage_records enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_questions enable row level security;
alter table public.campaign_visits enable row level security;
alter table public.reviews enable row level security;
alter table public.review_answers enable row level security;
alter table public.review_conversations enable row level security;
alter table public.review_responses enable row level security;
alter table public.review_ai_analyses enable row level security;
alter table public.business_insights enable row level security;
alter table public.insight_reviews enable row level security;
alter table public.improvement_recommendations enable row level security;
alter table public.improvement_plans enable row level security;
alter table public.improvement_actions enable row level security;
alter table public.learning_resources enable row level security;
alter table public.saved_resources enable row level security;
alter table public.testimonials enable row level security;

-- ----------------------------------------------------------------- profiles
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or app.shares_business(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ----------------------------------------------------------------- plans (public catalogue)
grant select on public.subscription_plans to anon, authenticated;
create policy plans_select on public.subscription_plans for select to anon, authenticated
  using (is_active);

-- ----------------------------------------------------------------- businesses
grant select on public.businesses to authenticated;
grant update (name, business_type, industry, description, website, location, contact_email, contact_phone, brand_color, logo_path)
  on public.businesses to authenticated;
create policy businesses_select on public.businesses for select to authenticated
  using (app.is_member(id));
create policy businesses_update on public.businesses for update to authenticated
  using (app.has_role(id, array['owner', 'admin'])) with check (app.has_role(id, array['owner', 'admin']));

grant select, delete on public.business_members to authenticated;
grant update (role) on public.business_members to authenticated;
create policy members_select on public.business_members for select to authenticated
  using (app.is_member(business_id));
create policy members_update on public.business_members for update to authenticated
  using (app.has_role(business_id, array['owner']) and role <> 'owner')
  with check (app.has_role(business_id, array['owner']) and role in ('admin', 'member'));
create policy members_delete on public.business_members for delete to authenticated
  using (role <> 'owner' and (app.has_role(business_id, array['owner', 'admin']) or user_id = auth.uid()));

grant select, delete on public.business_invitations to authenticated;
grant insert (business_id, role, note) on public.business_invitations to authenticated;
create policy invitations_select on public.business_invitations for select to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));
create policy invitations_insert on public.business_invitations for insert to authenticated
  with check (app.has_role(business_id, array['owner', 'admin']) and app.has_feature(business_id, 'team'));
create policy invitations_delete on public.business_invitations for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

grant select, delete on public.business_locations to authenticated;
grant insert (business_id, name, address) on public.business_locations to authenticated;
grant update (name, address) on public.business_locations to authenticated;
create policy locations_select on public.business_locations for select to authenticated
  using (app.is_member(business_id));
create policy locations_insert on public.business_locations for insert to authenticated
  with check (app.has_role(business_id, array['owner', 'admin']));
create policy locations_update on public.business_locations for update to authenticated
  using (app.has_role(business_id, array['owner', 'admin'])) with check (app.has_role(business_id, array['owner', 'admin']));
create policy locations_delete on public.business_locations for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

-- ----------------------------------------------------------------- billing (read-only for users)
grant select on public.subscriptions, public.usage_records, public.ai_usage_logs to authenticated;
grant select on public.payment_transactions to authenticated;
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (app.is_member(business_id));
create policy usage_select on public.usage_records for select to authenticated
  using (app.is_member(business_id));
create policy ai_usage_select on public.ai_usage_logs for select to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));
create policy payments_select on public.payment_transactions for select to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));
-- payment_events: no user access at all.

-- ----------------------------------------------------------------- campaigns
grant select, delete on public.campaigns to authenticated;
grant insert (business_id, location_id, name, purpose, description, thank_you_message, status, ask_rating, allow_conversation)
  on public.campaigns to authenticated;
grant update (location_id, name, purpose, description, thank_you_message, status, ask_rating, allow_conversation)
  on public.campaigns to authenticated;
create policy campaigns_select on public.campaigns for select to authenticated using (app.is_member(business_id));
create policy campaigns_insert on public.campaigns for insert to authenticated with check (app.is_member(business_id));
create policy campaigns_update on public.campaigns for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));
create policy campaigns_delete on public.campaigns for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

grant select, delete on public.campaign_questions to authenticated;
grant insert (campaign_id, business_id, position, prompt, kind, required) on public.campaign_questions to authenticated;
grant update (position, prompt, kind, required) on public.campaign_questions to authenticated;
create policy questions_select on public.campaign_questions for select to authenticated using (app.is_member(business_id));
create policy questions_insert on public.campaign_questions for insert to authenticated with check (app.is_member(business_id));
create policy questions_update on public.campaign_questions for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));
create policy questions_delete on public.campaign_questions for delete to authenticated using (app.is_member(business_id));

grant select on public.campaign_visits to authenticated;
create policy visits_select on public.campaign_visits for select to authenticated using (app.is_member(business_id));

-- ----------------------------------------------------------------- reviews (inserted only via submit_review)
grant select, delete on public.reviews to authenticated;
grant update (internal_note, is_archived) on public.reviews to authenticated;
create policy reviews_select on public.reviews for select to authenticated using (app.is_member(business_id));
create policy reviews_update on public.reviews for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));
create policy reviews_delete on public.reviews for delete to authenticated
  using (app.has_role(business_id, array['owner', 'admin']));

grant select on public.review_answers, public.review_conversations to authenticated;
create policy answers_select on public.review_answers for select to authenticated using (app.is_member(business_id));
create policy conversations_select on public.review_conversations for select to authenticated using (app.is_member(business_id));

grant select, delete on public.review_responses to authenticated;
grant insert (review_id, business_id, tone, content, source) on public.review_responses to authenticated;
grant update (tone, content) on public.review_responses to authenticated;
create policy responses_select on public.review_responses for select to authenticated using (app.is_member(business_id));
create policy responses_insert on public.review_responses for insert to authenticated with check (app.is_member(business_id));
create policy responses_update on public.review_responses for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));
create policy responses_delete on public.review_responses for delete to authenticated using (app.is_member(business_id));

-- ----------------------------------------------------------------- AI output (server-written)
grant select on public.review_ai_analyses, public.insight_reviews to authenticated;
create policy analyses_select on public.review_ai_analyses for select to authenticated using (app.is_member(business_id));
create policy insight_reviews_select on public.insight_reviews for select to authenticated using (app.is_member(business_id));

grant select on public.business_insights to authenticated;
grant update (status) on public.business_insights to authenticated;
create policy insights_select on public.business_insights for select to authenticated using (app.is_member(business_id));
create policy insights_update on public.business_insights for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));

grant select on public.improvement_recommendations to authenticated;
grant update (status) on public.improvement_recommendations to authenticated;
create policy recs_select on public.improvement_recommendations for select to authenticated using (app.is_member(business_id));
create policy recs_update on public.improvement_recommendations for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));

-- ----------------------------------------------------------------- improvement plans (Pro)
grant select, delete on public.improvement_plans to authenticated;
grant insert (business_id, insight_id, recommendation_id, title, problem, description, priority, assignee_name, start_date, target_date, status)
  on public.improvement_plans to authenticated;
grant update (title, problem, description, priority, assignee_name, start_date, target_date, status)
  on public.improvement_plans to authenticated;
create policy plans_select on public.improvement_plans for select to authenticated using (app.is_member(business_id));
create policy plans_insert on public.improvement_plans for insert to authenticated
  with check (app.is_member(business_id) and app.has_feature(business_id, 'improvement_plans'));
create policy plans_update on public.improvement_plans for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id) and app.has_feature(business_id, 'improvement_plans'));
create policy plans_delete on public.improvement_plans for delete to authenticated using (app.is_member(business_id));

grant select, delete on public.improvement_actions to authenticated;
grant insert (plan_id, business_id, title, detail, position, source, is_done) on public.improvement_actions to authenticated;
grant update (title, detail, position, is_done) on public.improvement_actions to authenticated;
create policy actions_select on public.improvement_actions for select to authenticated using (app.is_member(business_id));
create policy actions_insert on public.improvement_actions for insert to authenticated
  with check (app.is_member(business_id) and app.has_feature(business_id, 'improvement_plans'));
create policy actions_update on public.improvement_actions for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id) and app.has_feature(business_id, 'improvement_plans'));
create policy actions_delete on public.improvement_actions for delete to authenticated using (app.is_member(business_id));

-- ----------------------------------------------------------------- learning (Pro)
grant select on public.learning_resources to authenticated;
create policy resources_select on public.learning_resources for select to authenticated
  using (is_active and (business_id is null or app.is_member(business_id)));

grant select, delete on public.saved_resources to authenticated;
grant insert (business_id, resource_id, plan_id, status) on public.saved_resources to authenticated;
grant update (plan_id, status) on public.saved_resources to authenticated;
create policy saved_select on public.saved_resources for select to authenticated using (app.is_member(business_id));
create policy saved_insert on public.saved_resources for insert to authenticated
  with check (app.is_member(business_id) and app.has_feature(business_id, 'learning'));
create policy saved_update on public.saved_resources for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id) and app.has_feature(business_id, 'learning'));
create policy saved_delete on public.saved_resources for delete to authenticated using (app.is_member(business_id));

-- ----------------------------------------------------------------- testimonials (Pro)
grant select, delete on public.testimonials to authenticated;
grant insert (business_id, review_id, original_text, final_text, attribution, status) on public.testimonials to authenticated;
grant update (final_text, attribution, status, approval_note) on public.testimonials to authenticated;
create policy testimonials_select on public.testimonials for select to authenticated using (app.is_member(business_id));
create policy testimonials_insert on public.testimonials for insert to authenticated
  with check (app.is_member(business_id) and app.has_feature(business_id, 'testimonials'));
create policy testimonials_update on public.testimonials for update to authenticated
  using (app.is_member(business_id)) with check (app.is_member(business_id));
create policy testimonials_delete on public.testimonials for delete to authenticated using (app.is_member(business_id));

-- original_text must be the customer's real words: either the whole review or
-- an excerpt that appears in it verbatim. Anything else is replaced.
create or replace function app.testimonial_original_is_real() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_content text;
begin
  if tg_op = 'INSERT' and auth.role() is distinct from 'service_role' then
    select r.content into v_content from public.reviews r where r.id = new.review_id;
    if coalesce(trim(new.original_text), '') = '' or position(trim(new.original_text) in v_content) = 0 then
      new.original_text := v_content;
    else
      new.original_text := trim(new.original_text);
    end if;
    new.draft_text := null;
  end if;
  return new;
end $$;
create trigger testimonials_original_real before insert on public.testimonials
  for each row execute function app.testimonial_original_is_real();
