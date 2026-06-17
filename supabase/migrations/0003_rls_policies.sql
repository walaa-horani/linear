-- =============================================================
-- Multi-tenant RLS policies for the Linear clone.
--
-- Strategy:
--   * Membership checks live in SECURITY DEFINER helper functions
--     so RLS policies never recurse on organization_members.
--   * Helpers live in a dedicated `private` schema that PostgREST
--     does NOT expose, so they can't be called as REST RPCs.
--     `authenticated` is granted USAGE so policy evaluation works.
--   * A trigger auto-enrolls an org's creator as 'owner', avoiding
--     the bootstrap chicken-and-egg on organization_members inserts.
-- =============================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------- Helper functions (bypass RLS, no recursion, not API-exposed) ----------
create or replace function private.is_org_member(org_id uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org_id and m.profile_id = auth.uid()
  );
$$;

create or replace function private.is_org_admin(org_id uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = org_id
      and m.profile_id = auth.uid()
      and m.role in ('owner', 'admin')
  );
$$;

create or replace function private.can_access_team(t_id uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.teams t
    join public.organization_members m on m.organization_id = t.organization_id
    where t.id = t_id and m.profile_id = auth.uid()
  );
$$;

create or replace function private.can_access_issue(i_id uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.issues i
    join public.teams t on t.id = i.team_id
    join public.organization_members m on m.organization_id = t.organization_id
    where i.id = i_id and m.profile_id = auth.uid()
  );
$$;

create or replace function private.shares_organization(target uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members other on other.organization_id = me.organization_id
    where me.profile_id = auth.uid() and other.profile_id = target
  );
$$;

-- ---------- Bootstrap: org creator becomes 'owner' member ----------
create or replace function private.handle_new_organization()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.organization_members (organization_id, profile_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (organization_id, profile_id) do nothing;
  return new;
end;
$$;

create trigger trg_organizations_add_owner
  after insert on public.organizations
  for each row execute function private.handle_new_organization();

-- =============================================================
-- profiles
-- =============================================================
create policy "Profiles viewable by self and org co-members"
  on public.profiles for select to authenticated
  using ( id = auth.uid() or private.shares_organization(id) );
create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check ( id = auth.uid() );
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ( id = auth.uid() ) with check ( id = auth.uid() );

-- =============================================================
-- organizations
-- =============================================================
create policy "Members can view their organizations"
  on public.organizations for select to authenticated
  using ( private.is_org_member(id) );
create policy "Authenticated users can create organizations"
  on public.organizations for insert to authenticated
  with check ( owner_id = auth.uid() );
create policy "Admins can update their organization"
  on public.organizations for update to authenticated
  using ( private.is_org_admin(id) ) with check ( private.is_org_admin(id) );
create policy "Owners can delete their organization"
  on public.organizations for delete to authenticated
  using ( owner_id = auth.uid() );

-- =============================================================
-- organization_members
-- =============================================================
create policy "Members can view co-members"
  on public.organization_members for select to authenticated
  using ( private.is_org_member(organization_id) );
create policy "Admins can add members"
  on public.organization_members for insert to authenticated
  with check ( private.is_org_admin(organization_id) );
create policy "Admins can update members"
  on public.organization_members for update to authenticated
  using ( private.is_org_admin(organization_id) )
  with check ( private.is_org_admin(organization_id) );
create policy "Admins can remove members or members can leave"
  on public.organization_members for delete to authenticated
  using ( private.is_org_admin(organization_id) or profile_id = auth.uid() );

-- =============================================================
-- teams
-- =============================================================
create policy "Members can view teams"
  on public.teams for select to authenticated
  using ( private.is_org_member(organization_id) );
create policy "Admins can create teams"
  on public.teams for insert to authenticated
  with check ( private.is_org_admin(organization_id) );
create policy "Admins can update teams"
  on public.teams for update to authenticated
  using ( private.is_org_admin(organization_id) )
  with check ( private.is_org_admin(organization_id) );
create policy "Admins can delete teams"
  on public.teams for delete to authenticated
  using ( private.is_org_admin(organization_id) );

-- =============================================================
-- issues
-- =============================================================
create policy "Team members can view issues"
  on public.issues for select to authenticated
  using ( private.can_access_team(team_id) );
create policy "Team members can create issues"
  on public.issues for insert to authenticated
  with check ( private.can_access_team(team_id) and creator_id = auth.uid() );
create policy "Team members can update issues"
  on public.issues for update to authenticated
  using ( private.can_access_team(team_id) )
  with check ( private.can_access_team(team_id) );
create policy "Team members can delete issues"
  on public.issues for delete to authenticated
  using ( private.can_access_team(team_id) );

-- =============================================================
-- comments
-- =============================================================
create policy "Members can view comments"
  on public.comments for select to authenticated
  using ( private.can_access_issue(issue_id) );
create policy "Members can add comments"
  on public.comments for insert to authenticated
  with check ( private.can_access_issue(issue_id) and author_id = auth.uid() );
create policy "Authors can update their comments"
  on public.comments for update to authenticated
  using ( author_id = auth.uid() )
  with check ( author_id = auth.uid() and private.can_access_issue(issue_id) );
create policy "Authors can delete their comments"
  on public.comments for delete to authenticated
  using ( author_id = auth.uid() );
