-- =============================================================
-- Linear Clone — Initial Schema
-- Tables: profiles, organizations, teams, issues, comments
-- Stack: Supabase (Postgres + Auth + RLS)
-- =============================================================

-- ---------- Extensions ----------
create extension if not exists "pgcrypto";  -- for gen_random_uuid()

-- ---------- Enums ----------
create type issue_status as enum (
  'backlog',
  'todo',
  'in_progress',
  'in_review',
  'done',
  'canceled'
);

create type issue_priority as enum (
  'no_priority',
  'urgent',
  'high',
  'medium',
  'low'
);

-- ---------- Shared: auto-update updated_at ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''   -- pin search_path (security advisor 0011)
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================
-- 1. profiles  (1:1 with auth.users)
-- =============================================================
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- =============================================================
-- 2. organizations
-- =============================================================
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  owner_id    uuid not null references public.profiles (id) on delete restrict,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_organizations_owner on public.organizations (owner_id);

create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- =============================================================
-- 3. teams  (belong to an organization)
-- =============================================================
create table public.teams (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null,
  key              text not null,   -- short prefix shown on issues, e.g. "ENG"
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, key)
);

create index idx_teams_organization on public.teams (organization_id);

create trigger trg_teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

-- =============================================================
-- 4. issues  (belong to a team)
-- =============================================================
create table public.issues (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references public.teams (id) on delete cascade,
  title         text not null,
  description   text,
  status        issue_status   not null default 'backlog',
  priority      issue_priority not null default 'no_priority',
  creator_id    uuid not null references public.profiles (id) on delete restrict,
  assignee_id   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index idx_issues_team     on public.issues (team_id);
create index idx_issues_assignee on public.issues (assignee_id);
create index idx_issues_status   on public.issues (status);

create trigger trg_issues_updated_at
  before update on public.issues
  for each row execute function public.set_updated_at();

-- =============================================================
-- 5. comments  (belong to an issue)
-- =============================================================
create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  issue_id    uuid not null references public.issues (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete restrict,
  body        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_comments_issue  on public.comments (issue_id);
create index idx_comments_author on public.comments (author_id);

create trigger trg_comments_updated_at
  before update on public.comments
  for each row execute function public.set_updated_at();

-- =============================================================
-- Row Level Security (Rule 1: enforce logic server-side)
-- Enabled on every table. With RLS on and no policies, all
-- access is denied by default until policies are added in a
-- later migration (once org/team membership is modeled).
-- =============================================================
alter table public.profiles      enable row level security;
alter table public.organizations enable row level security;
alter table public.teams         enable row level security;
alter table public.issues        enable row level security;
alter table public.comments      enable row level security;
