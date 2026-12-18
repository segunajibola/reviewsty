-- AI cost controls (see src/lib/ai/cost-policy.ts).
-- 1. Voice-note reviews become a Business-plan feature (transcription is the
--    largest variable AI cost). Pro feedback pages stop offering voice notes
--    straight away, because the public page reads the plan's features live.
-- 2. Record prompt-cache hits so real AI cost can be measured.

update public.subscription_plans
  set features = array_remove(features, 'voice_reviews')
  where code = 'pro';

alter table public.ai_usage_logs
  add column if not exists cached_tokens integer not null default 0 check (cached_tokens >= 0);
