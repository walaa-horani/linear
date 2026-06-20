-- =============================================================
-- Manual ordering of issues within a board column (drag to reorder).
-- =============================================================

alter table public.issues
  add column position double precision not null
  default extract(epoch from clock_timestamp());

-- Backfill distinct, ordered positions within each (team, status) column so
-- existing issues keep a sensible order (by creation time).
with ranked as (
  select
    id,
    row_number() over (partition by team_id, status order by created_at, id) as rn
  from public.issues
)
update public.issues i
set position = r.rn
from ranked r
where r.id = i.id;

create index idx_issues_position on public.issues (team_id, status, position);
