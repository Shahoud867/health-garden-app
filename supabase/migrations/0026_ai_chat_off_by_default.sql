-- 0026: the coach's outside AI is off until the owner chooses a provider
-- (master prompt 9.6). Real users' messages must not go to an unpaid AI
-- tier, whose terms allow the provider to use the data. The rule-based
-- coach (supabase/functions/_shared/coach) keeps working with this off:
-- profile changes, pains, logging proposals, calorie answers and every
-- safety reply need no AI. The code default is also false
-- (ai-chat/store.ts), so a missing row means off, not on.
--
-- Turning it on later is one UPDATE, after the owner's decision is logged.

INSERT INTO app_config (key, value) VALUES ('ai_chat_enabled', 'false'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = 'false'::jsonb;
