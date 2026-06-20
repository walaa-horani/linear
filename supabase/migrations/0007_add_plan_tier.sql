-- =============================================================
-- SaaS plan tiers (Free vs Pro) on organizations.
-- Limits are enforced in application server actions; this column is the
-- source of truth for which tier an org is on. New orgs start on 'free'.
-- =============================================================

create type public.plan_tier as enum ('free', 'pro');

alter table public.organizations
  add column plan public.plan_tier not null default 'free';
