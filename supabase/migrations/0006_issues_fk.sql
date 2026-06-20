-- =============================================================
-- add project_id and cycle_id to issues
-- =============================================================

alter table public.issues
  add column project_id uuid references public.projects (id) on delete set null,
  add column cycle_id uuid references public.cycles (id) on delete set null;

create index idx_issues_project on public.issues (project_id);
create index idx_issues_cycle on public.issues (cycle_id);
