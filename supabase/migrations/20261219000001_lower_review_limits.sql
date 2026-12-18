-- Lower monthly review allowances so AI cost per plan stays below its price.
-- Pro: 500 -> 300. Business: 2,000 -> 1,000. Free stays at 30.
-- Limits are read live through app.effective_plan(), so this applies to every
-- business on these plans from the moment it runs (including this month's count).

update public.subscription_plans set review_limit = 300 where code = 'pro';
update public.subscription_plans set review_limit = 1000 where code = 'business';
