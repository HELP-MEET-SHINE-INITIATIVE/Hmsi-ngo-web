-- HMSI Assistant hardening: lock the assistant tables to the server-side service role.
-- Apply after hmsi_assistant_patch.sql and hmsi_news_worker_assistant_patch.sql.
-- Safe to re-run (idempotent). Does not store any secret; the Gemini API key belongs in
-- Supabase secrets / the server environment, never in SQL.
--
-- Access model: every assistant read/write goes through the server-side admin client
-- (service role). Browsers, anon, and signed-in end users must have no direct access.

-- 1. Make sure the columns the worker assistant relies on exist.
alter table public.hmsi_assistant_tasks
  add column if not exists actor_role varchar(32) not null default 'admin',
  add column if not exists worker_id uuid;

alter table public.hmsi_assistant_tasks drop constraint if exists hmsi_assistant_tasks_actor_role_check;
alter table public.hmsi_assistant_tasks add constraint hmsi_assistant_tasks_actor_role_check
  check (actor_role in ('admin', 'worker'));

alter table public.hmsi_assistant_audit_logs drop constraint if exists hmsi_assistant_audit_logs_actor_role_check;
alter table public.hmsi_assistant_audit_logs add constraint hmsi_assistant_audit_logs_actor_role_check
  check (actor_role in ('admin', 'worker'));

-- 2. Turn on RLS everywhere (no-op if already on).
alter table public.hmsi_assistant_documents enable row level security;
alter table public.hmsi_assistant_document_versions enable row level security;
alter table public.hmsi_assistant_tasks enable row level security;
alter table public.hmsi_assistant_audit_logs enable row level security;

-- 3. Remove direct table privileges from browser-facing and public roles.
revoke all on table public.hmsi_assistant_documents from public, anon, authenticated;
revoke all on table public.hmsi_assistant_document_versions from public, anon, authenticated;
revoke all on table public.hmsi_assistant_tasks from public, anon, authenticated;
revoke all on table public.hmsi_assistant_audit_logs from public, anon, authenticated;

-- 4. Service role keeps full access, expressed explicitly as a policy for each table.
grant select, insert, update, delete on table public.hmsi_assistant_documents to service_role;
grant select, insert, update, delete on table public.hmsi_assistant_document_versions to service_role;
grant select, insert, update, delete on table public.hmsi_assistant_tasks to service_role;
grant select, insert on table public.hmsi_assistant_audit_logs to service_role;

drop policy if exists "Service role manages assistant documents" on public.hmsi_assistant_documents;
create policy "Service role manages assistant documents"
  on public.hmsi_assistant_documents for all to service_role using (true) with check (true);

drop policy if exists "Service role manages assistant document versions" on public.hmsi_assistant_document_versions;
create policy "Service role manages assistant document versions"
  on public.hmsi_assistant_document_versions for all to service_role using (true) with check (true);

drop policy if exists "Service role manages assistant tasks" on public.hmsi_assistant_tasks;
create policy "Service role manages assistant tasks"
  on public.hmsi_assistant_tasks for all to service_role using (true) with check (true);

-- 5. Audit logs are append-only: the service role can read and insert, but never update or delete.
drop policy if exists "Service role manages assistant audit logs" on public.hmsi_assistant_audit_logs;
drop policy if exists "Service role reads assistant audit logs" on public.hmsi_assistant_audit_logs;
create policy "Service role reads assistant audit logs"
  on public.hmsi_assistant_audit_logs for select to service_role using (true);
drop policy if exists "Service role inserts assistant audit logs" on public.hmsi_assistant_audit_logs;
create policy "Service role inserts assistant audit logs"
  on public.hmsi_assistant_audit_logs for insert to service_role with check (true);
