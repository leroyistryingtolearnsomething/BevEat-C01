-- =============================================================================
-- KiddyEats migration 010: weekly star spend limit (Leslie, 6 Dec 2026)
-- Jira: CB69-81 "Parent can set ... the most stars a child can spend per week".
-- NULL = no limit (the default, so nothing changes for kids whose parent hasn't set one).
-- Counts every star spent Monday to Sunday (Singapore): Star Shop, stickers, treats, Share-a-Meal.
-- Birthday treats cost no stars, so they never count.
-- Safe to run more than once. Needs migration 009 first.
-- =============================================================================

BEGIN;

ALTER TABLE public.child_star_rules
  ADD COLUMN IF NOT EXISTS weekly_spend_cap integer
  CHECK (weekly_spend_cap IS NULL OR weekly_spend_cap BETWEEN 0 AND 5000);

COMMIT;
