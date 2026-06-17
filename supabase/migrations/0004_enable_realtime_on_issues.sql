-- =============================================================
-- Enable Supabase Realtime for the issues table so the Kanban
-- board receives INSERT/UPDATE/DELETE events. Realtime still
-- enforces RLS, so subscribers only receive changes for rows
-- they are allowed to see.
-- =============================================================

alter publication supabase_realtime add table public.issues;

-- Include the full previous row on UPDATE/DELETE so Realtime can
-- evaluate RLS against old values and clients can react to moves.
alter table public.issues replica identity full;
