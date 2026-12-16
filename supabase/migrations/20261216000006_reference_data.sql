-- =============================================================================
-- InsightLoop — 0006 Reference data: plans and the curated learning catalogue.
--
-- PRICES ARE INITIAL ASSUMPTIONS (not market-validated). Change them here or
-- directly in subscription_plans; the app reads everything from the table.
-- Amounts are in kobo (₦1 = 100 kobo).
--
-- Learning catalogue integrity rules:
--   * platform_guide   = original guidance written for this product (in-app).
--   * curated          = well-known books, title + author only. No URLs are
--                        stored; the app links to a search for the title.
--                        Operators should review this list before launch.
--   * search_suggestion = a labelled search link (YouTube / Coursera), never a
--                        claimed specific video or course.
-- =============================================================================

insert into public.subscription_plans
  (code, name, description, price_kobo, review_limit, campaign_limit, location_limit, member_limit, features, is_default, sort_order)
values
  ('free', 'Free', 'Collect feedback with links, QR codes and WhatsApp sharing.', 0, 30, 1, 1, 1,
   array['basic_analytics'], true, 0),
  ('pro', 'Pro', 'AI analysis, insights and improvement plans for growing businesses.', 500000, 500, null, 1, 1,
   array['basic_analytics', 'advanced_analytics', 'ai_conversation', 'ai_analysis', 'ai_summaries', 'ai_responses',
         'insights', 'recommendations', 'learning', 'improvement_plans', 'testimonials', 'export'], false, 1),
  ('business', 'Business', 'Advanced insights, scorecard, trends, branding, locations and teams.', 1500000, 2000, null, 10, 10,
   array['basic_analytics', 'advanced_analytics', 'ai_conversation', 'ai_analysis', 'ai_summaries', 'ai_responses',
         'insights', 'recommendations', 'learning', 'improvement_plans', 'testimonials', 'export',
         'advanced_insights', 'scorecard', 'trends', 'branding', 'team', 'locations', 'priority_support'], false, 2)
on conflict (code) do nothing;

-- ----------------------------------------------------------------- platform guides ("What to Do")
insert into public.learning_resources (section, resource_type, title, description, body, topics, verification) values
('do', 'guide', 'Respond to negative feedback in 24 hours',
 'A simple, repeatable way to answer unhappy customers without getting defensive.',
 $g$## Why it matters
Unhappy customers who get a quick, sincere reply are more likely to give you another chance than customers who hear nothing.

## Steps
- Read the full feedback twice before replying. Note the specific problem.
- Thank the customer for telling you. They could have just left.
- Acknowledge the specific issue in your own words. Avoid generic apologies.
- Explain briefly what you will do (or have done) to fix it. Do not make excuses.
- Offer a direct way to continue the conversation (phone, WhatsApp, email).
- Record the issue so you can spot if it happens again.

## Measure it
- Share of negative reviews that received a reply within 24 hours.
- Number of repeat complaints about the same issue.$g$,
 array['customer_service', 'communication'], 'platform_guide'),

('do', 'guide', 'Set a response-time standard for enquiries',
 'Decide how fast you reply, make someone responsible, and track it.',
 $g$## Steps
- Pick a realistic target, for example: reply to every message within 2 working hours.
- Name one person responsible for each channel (WhatsApp, phone, email, social).
- Block two or three fixed times each day to clear the inbox.
- Use an "away" message outside working hours that says when you will reply.
- Keep a simple log of enquiries that are still open at the end of the day.

## Measure it
- Average time to first reply.
- Number of unresolved enquiries at the end of each week.
- Customer comments about communication in your reviews.$g$,
 array['communication', 'customer_service', 'operations'], 'platform_guide'),

('do', 'guide', 'Build saved replies for frequent questions',
 'Answer the same questions faster and more consistently.',
 $g$## Steps
- List the 10 questions customers ask most often (prices, delivery, opening hours, payment).
- Write one clear, friendly answer for each. Keep them short.
- Save them as quick replies in WhatsApp Business or your email tool.
- Review them every month and update anything that changed.
- Personalise the first line so replies never feel robotic.

## Measure it
- Time spent on routine replies per day.
- Number of follow-up questions after a saved reply.$g$,
 array['communication', 'operations'], 'platform_guide'),

('do', 'guide', 'Set clear delivery expectations',
 'Most delivery complaints are about surprises, not just speed.',
 $g$## Steps
- Tell customers the realistic delivery window before they pay, not after.
- Add a buffer to your estimate. Arriving early beats arriving late.
- Send a short update when the order is dispatched and if anything changes.
- If there is a delay, tell the customer before they have to ask.
- Track which step causes most delays (preparation, dispatch, rider, location).

## Measure it
- Share of orders delivered within the promised window.
- Number of "where is my order?" messages.
- Delivery-related complaints in your reviews.$g$,
 array['delivery', 'communication', 'operations'], 'platform_guide'),

('do', 'guide', 'Check your pricing against perceived value',
 'When customers say "too expensive", they often mean "I did not see the value".',
 $g$## Steps
- Read every pricing-related comment and note what customers compared you with.
- List what is included in your price that customers might not notice.
- Make that value visible: on your price list, quotes and conversations.
- Consider a simpler entry option instead of cutting your main price.
- Test any price change on a small group before changing everything.

## Measure it
- Pricing-related complaints per month.
- Quote-to-sale conversion rate.$g$,
 array['pricing_value', 'sales'], 'platform_guide'),

('do', 'guide', 'Use a quality checklist before every handover',
 'A short checklist catches most avoidable mistakes.',
 $g$## Steps
- Write down the 5–10 things that most often go wrong, from your reviews.
- Turn them into a checklist used before every delivery or service completion.
- Keep it short enough to finish in two minutes.
- Ask whoever does the work to tick it, and spot-check regularly.
- Update the checklist whenever a new type of complaint appears.

## Measure it
- Quality-related complaints per month.
- Number of re-dos, returns or refunds.$g$,
 array['quality', 'operations'], 'platform_guide'),

('do', 'guide', 'Follow up after every sale',
 'A short follow-up message builds loyalty and brings in honest feedback.',
 $g$## Steps
- Send a thank-you message within a day of delivery or service.
- Include your feedback link so customers can tell you how it went.
- Fix any problem they mention before asking for anything else.
- Remind happy customers how to order again or refer a friend.
- Keep a simple list of repeat customers and contact them occasionally with useful updates.

## Measure it
- Share of customers who buy again within 90 days.
- Number of reviews collected per 10 sales.$g$,
 array['retention', 'marketing', 'customer_experience'], 'platform_guide'),

('do', 'guide', 'Turn compliments into testimonials the right way',
 'Use real praise with permission. Never invent or exaggerate it.',
 $g$## Steps
- Only use feedback a real customer actually gave.
- If you tidy up spelling or length, keep the meaning exactly the same.
- Ask the customer for permission before publishing, and say where it will appear.
- Let them choose how they are named (full name, first name, or anonymous).
- Keep a record of who approved what and when.

## Measure it
- Number of approved testimonials.
- Enquiries mentioning that they saw a testimonial.$g$,
 array['marketing', 'customer_experience'], 'platform_guide'),

('do', 'guide', 'Run a weekly 20-minute feedback review',
 'A small regular habit that turns feedback into action.',
 $g$## Steps
- Pick a fixed weekly time. Keep it to 20 minutes.
- Read all new negative and mixed feedback first.
- Choose one problem to work on this week and assign an owner.
- Check progress on last week's action.
- Share one compliment with your team. It matters too.

## Measure it
- Number of improvement actions completed per month.
- Change in negative feedback share over three months.$g$,
 array['operations', 'customer_experience', 'customer_service'], 'platform_guide');

-- ----------------------------------------------------------------- curated books ("What to Read")
insert into public.learning_resources (section, resource_type, title, author, description, topics, verification) values
('read', 'book', 'Setting the Table', 'Danny Meyer', 'Hospitality as a business strategy: how caring for customers and staff builds loyalty.', array['customer_service', 'customer_experience'], 'curated'),
('read', 'book', 'Unreasonable Hospitality', 'Will Guidara', 'Creating memorable experiences for customers through small, personal gestures.', array['customer_service', 'customer_experience'], 'curated'),
('read', 'book', 'The Effortless Experience', 'Matthew Dixon, Nick Toman, Rick DeLisi', 'Why reducing customer effort matters more than "delighting" customers.', array['customer_service', 'retention'], 'curated'),
('read', 'book', 'Hug Your Haters', 'Jay Baer', 'How to handle complaints and negative feedback, online and offline.', array['customer_service', 'communication'], 'curated'),
('read', 'book', 'Never Lose a Customer Again', 'Joey Coleman', 'Keeping customers after the first sale through a deliberate experience.', array['retention', 'customer_experience'], 'curated'),
('read', 'book', 'Crucial Conversations', 'Kerry Patterson, Joseph Grenny, Ron McMillan, Al Switzler', 'Handling high-stakes, emotional conversations calmly and clearly.', array['communication'], 'curated'),
('read', 'book', 'Building a StoryBrand', 'Donald Miller', 'Clarifying your message so customers understand what you offer.', array['marketing', 'communication'], 'curated'),
('read', 'book', 'The Mom Test', 'Rob Fitzpatrick', 'How to ask customers questions that produce honest, useful answers.', array['customer_experience', 'sales'], 'curated'),
('read', 'book', 'Monetizing Innovation', 'Madhavan Ramanujam, Georg Tacke', 'Designing offers and prices around what customers value and will pay for.', array['pricing_value'], 'curated'),
('read', 'book', 'The E-Myth Revisited', 'Michael E. Gerber', 'Building systems so a small business runs consistently.', array['operations'], 'curated'),
('read', 'book', 'The Checklist Manifesto', 'Atul Gawande', 'How simple checklists reduce avoidable mistakes.', array['quality', 'operations'], 'curated'),
('read', 'book', 'Made to Stick', 'Chip Heath, Dan Heath', 'Making ideas and messages clear and memorable.', array['communication', 'marketing'], 'curated'),
('read', 'book', 'Influence', 'Robert B. Cialdini', 'The psychology of persuasion, useful for ethical selling and marketing.', array['sales', 'marketing'], 'curated'),
('read', 'book', 'SPIN Selling', 'Neil Rackham', 'A research-based approach to consultative selling.', array['sales'], 'curated');

-- ----------------------------------------------------------------- search suggestions ("What to Watch" / "What to Learn")
insert into public.learning_resources (section, resource_type, title, description, url, topics, verification) values
('watch', 'video', 'Responding to negative customer reviews', 'Search YouTube for practical examples of replying to complaints.', 'https://www.youtube.com/results?search_query=how+to+respond+to+negative+customer+reviews', array['customer_service', 'communication'], 'search_suggestion'),
('watch', 'video', 'Customer service skills for small teams', 'Search YouTube for customer service training videos.', 'https://www.youtube.com/results?search_query=customer+service+skills+training+small+business', array['customer_service'], 'search_suggestion'),
('watch', 'video', 'Improving delivery and fulfilment', 'Search YouTube for small-business delivery and logistics tips.', 'https://www.youtube.com/results?search_query=small+business+delivery+fulfilment+tips', array['delivery', 'operations'], 'search_suggestion'),
('watch', 'video', 'How to price your services', 'Search YouTube for pricing strategy talks for service businesses.', 'https://www.youtube.com/results?search_query=how+to+price+your+services+small+business', array['pricing_value', 'sales'], 'search_suggestion'),
('watch', 'video', 'Customer retention strategies', 'Search YouTube for ways to keep customers coming back.', 'https://www.youtube.com/results?search_query=customer+retention+strategies+small+business', array['retention', 'marketing'], 'search_suggestion'),
('watch', 'video', 'Writing standard operating procedures', 'Search YouTube for guides on documenting how work is done.', 'https://www.youtube.com/results?search_query=how+to+write+standard+operating+procedures+small+business', array['operations', 'quality'], 'search_suggestion'),
('learn', 'course', 'Customer service courses', 'Search Coursera for customer service courses.', 'https://www.coursera.org/search?query=customer%20service', array['customer_service', 'customer_experience'], 'search_suggestion'),
('learn', 'course', 'Business communication courses', 'Search Coursera for communication skills courses.', 'https://www.coursera.org/search?query=business%20communication', array['communication'], 'search_suggestion'),
('learn', 'course', 'Pricing strategy courses', 'Search Coursera for pricing strategy courses.', 'https://www.coursera.org/search?query=pricing%20strategy', array['pricing_value'], 'search_suggestion'),
('learn', 'course', 'Digital marketing courses', 'Search Coursera for digital marketing courses.', 'https://www.coursera.org/search?query=digital%20marketing', array['marketing', 'retention'], 'search_suggestion'),
('learn', 'course', 'Operations management courses', 'Search Coursera for operations management courses.', 'https://www.coursera.org/search?query=operations%20management', array['operations', 'delivery', 'quality'], 'search_suggestion'),
('learn', 'course', 'Sales skills courses', 'Search Coursera for sales courses.', 'https://www.coursera.org/search?query=sales%20skills', array['sales'], 'search_suggestion');
