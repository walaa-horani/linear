-- =============================================================
-- billing_events: audit + idempotency for PayTabs notifications.
-- The unique tran_ref guarantees a given transaction is processed once.
-- Only the service-role callback writes here; members may read their history.
-- =============================================================

create table public.billing_events (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  tran_ref        text not null unique,
  status          text not null check (status in ('paid', 'failed')),
  raw_status      text,
  created_at      timestamptz not null default now()
);

create index idx_billing_events_org on public.billing_events (organization_id);

alter table public.billing_events enable row level security;

-- Members can view their org's billing history. No insert/update/delete
-- policies: writes only happen via the service-role PayTabs callback.
create policy "Members can view billing events"
  on public.billing_events for select to authenticated
  using ( private.is_org_member(organization_id) );
