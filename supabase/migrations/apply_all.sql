-- =============================================================
-- projects
-- =============================================================

create table public.projects (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null,
  slug             text not null,
  description      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

alter table public.projects enable row level security;

-- Projects mirror the RLS of teams
create policy "Members can view projects"
  on public.projects for select to authenticated
  using ( private.is_org_member(organization_id) );
create policy "Admins can create projects"
  on public.projects for insert to authenticated
  with check ( private.is_org_admin(organization_id) );
create policy "Admins can update projects"
  on public.projects for update to authenticated
  using ( private.is_org_admin(organization_id) )
  with check ( private.is_org_admin(organization_id) );
create policy "Admins can delete projects"
  on public.projects for delete to authenticated
  using ( private.is_org_admin(organization_id) );
-- =============================================================
-- cycles
-- =============================================================

create table public.cycles (
  id               uuid primary key default gen_random_uuid(),
  team_id          uuid not null references public.teams (id) on delete cascade,
  name             text not null,
  number           integer not null,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger trg_cycles_updated_at
  before update on public.cycles
  for each row execute function public.set_updated_at();

alter table public.cycles enable row level security;

-- Cycles mirror the RLS of issues (team members can view/manage)
create policy "Team members can view cycles"
  on public.cycles for select to authenticated
  using ( private.can_access_team(team_id) );
create policy "Team members can create cycles"
  on public.cycles for insert to authenticated
  with check ( private.can_access_team(team_id) );
create policy "Team members can update cycles"
  on public.cycles for update to authenticated
  using ( private.can_access_team(team_id) )
  with check ( private.can_access_team(team_id) );
create policy "Team members can delete cycles"
  on public.cycles for delete to authenticated
  using ( private.can_access_team(team_id) );
-- =============================================================
-- add project_id and cycle_id to issues
-- =============================================================

alter table public.issues
  add column project_id uuid references public.projects (id) on delete set null,
  add column cycle_id uuid references public.cycles (id) on delete set null;

create index idx_issues_project on public.issues (project_id);
create index idx_issues_cycle on public.issues (cycle_id);
