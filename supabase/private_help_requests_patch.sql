-- Private support-request intake, separate from public fundraising campaigns.
-- Run this migration in the Supabase SQL editor before enabling /get-help.
-- No browser role receives table access; application access is server-only.

create table if not exists public.private_help_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  requester_name text not null check (char_length(requester_name) between 2 and 120),
  contact_email text not null check (char_length(contact_email) between 5 and 320),
  contact_phone text,
  preferred_contact text not null check (preferred_contact in ('email', 'phone', 'whatsapp')),
  safe_to_leave_message boolean not null default false,
  location text not null check (char_length(location) between 2 and 160),
  category text not null check (category in ('medical', 'education', 'housing', 'food', 'emergency', 'other')),
  request_summary text not null check (char_length(request_summary) between 20 and 4000),
  proof_image_path text not null,
  public_image_path text,
  public_photo_consent boolean not null default false,
  public_media_status text not null default 'not_submitted' check (public_media_status in ('not_submitted', 'pending_review', 'approved_for_campaign', 'rejected', 'published')),
  linked_fundraiser_id text unique references public.fundraisers(id) on delete set null,
  campaign_draft_created_by text,
  campaign_draft_created_at timestamptz,
  campaign_published_by text,
  campaign_published_at timestamptz,
  consented_at timestamptz not null,
  triage_status text not null default 'submitted' check (triage_status in ('submitted', 'reviewing', 'referred', 'resolved', 'closed')),
  triage_owner text not null default 'Godspower Folorunsho Adebusoye',
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.private_help_requests
  add column if not exists triage_owner text not null default 'Godspower Folorunsho Adebusoye',
  add column if not exists linked_fundraiser_id text unique references public.fundraisers(id) on delete set null,
  add column if not exists campaign_draft_created_by text,
  add column if not exists campaign_draft_created_at timestamptz,
  add column if not exists campaign_published_by text,
  add column if not exists campaign_published_at timestamptz;

alter table public.private_help_requests drop constraint if exists private_help_requests_public_media_status_check;
alter table public.private_help_requests add constraint private_help_requests_public_media_status_check check (public_media_status in ('not_submitted', 'pending_review', 'approved_for_campaign', 'rejected', 'draft_created', 'published'));

create index if not exists private_help_requests_status_created_idx
  on public.private_help_requests (triage_status, created_at desc);

create index if not exists private_help_requests_email_created_idx
  on public.private_help_requests (contact_email, created_at desc);

alter table public.private_help_requests enable row level security;
revoke all on table public.private_help_requests from anon, authenticated;
grant select, insert, update on table public.private_help_requests to service_role;

drop policy if exists "Service role manages private help requests" on public.private_help_requests;
create policy "Service role manages private help requests"
  on public.private_help_requests for all to service_role using (true) with check (true);

comment on table public.private_help_requests is
  'Restricted support intake. Evidence photos are private. Public-safe candidate photos require distinct consent and HMSI approval, then a separate campaign publication step. Apply an HMSI-approved retention schedule before production use.';
comment on column public.private_help_requests.request_summary is
  'Initial summary only. Do not solicit medical records, identity documents, or other sensitive attachments in this public intake.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hmsi-private-help-evidence',
  'hmsi-private-help-evidence',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Do not add anon/authenticated object policies for this bucket. Only server-side
-- service-role operations and short-lived admin-only signed URLs may access it.
