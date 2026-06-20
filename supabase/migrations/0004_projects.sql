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
