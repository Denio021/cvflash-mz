-- CVFLASH admin analytics: no customer names, phone numbers or CV contents.
alter table public.cvflash_payments
  add column if not exists model text
  check (model is null or model in ('classic', 'executive', 'corporate'));

create table if not exists public.cvflash_download_events (
  id bigint generated always as identity primary key,
  reference text not null references public.cvflash_payments(reference) on delete cascade,
  model text not null check (model in ('classic', 'executive', 'corporate')),
  created_at timestamptz not null default now()
);

alter table public.cvflash_download_events enable row level security;
revoke all on table public.cvflash_download_events from anon, authenticated;
