-- =============================================================
-- organization_members — membership join between profiles & orgs
-- Enables multi-tenant RLS ("who belongs to which organization").
-- =============================================================

-- Role of a member within an organization
create type member_role as enum ('owner', 'admin', 'member');

create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  profile_id       uuid not null references public.profiles (id) on delete cascade,
  role             member_role not null default 'member',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, profile_id)
);

create index idx_org_members_organization on public.organization_members (organization_id);
create index idx_org_members_profile       on public.organization_members (profile_id);

create trigger trg_org_members_updated_at
  before update on public.organization_members
  for each row execute function public.set_updated_at();

alter table public.organization_members enable row level security;
