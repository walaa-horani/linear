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
