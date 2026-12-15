-- Executar no SQL Editor do projecto Supabase do CVFLASH.
create table if not exists public.cvflash_ai_events (
  id bigint generated always as identity primary key,
  event text not null check (event in ('assistant', 'format', 'unknown')),
  model text,
  status text not null check (status in ('success', 'error')),
  duration_ms integer,
  created_at timestamptz not null default now()
);

-- Sem acesso público: apenas a chave service_role do servidor pode inserir/consultar.
alter table public.cvflash_ai_events enable row level security;
revoke all on table public.cvflash_ai_events from anon, authenticated;
