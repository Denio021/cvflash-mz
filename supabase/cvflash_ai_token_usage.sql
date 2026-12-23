-- Executar no SQL Editor do projecto Supabase do CVFLASH.
-- Colunas para guardar o consumo real reportado pela Gemini.
alter table public.cvflash_ai_events
  add column if not exists prompt_tokens bigint not null default 0,
  add column if not exists completion_tokens bigint not null default 0,
  add column if not exists total_tokens bigint not null default 0;
