-- Executar no SQL Editor do projecto Supabase do CVFLASH.
-- Os registos são privados; apenas os endpoints server-side com service_role podem aceder.
create table if not exists public.cvflash_payments (
  id bigint generated always as identity primary key,
  reference text not null unique,
  access_token text not null,
  kivora_payment_id text unique,
  amount numeric(10,2) not null check (amount = 40),
  currency text not null check (currency = 'MZN'),
  status text not null default 'creating'
    check (status in ('creating', 'pending', 'paid', 'failed')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cvflash_payments enable row level security;
revoke all on table public.cvflash_payments from anon, authenticated;
