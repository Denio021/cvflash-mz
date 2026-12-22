-- CVFLASH: acesso ao PDF durante 72 horas após confirmação do pagamento.
-- Executar uma única vez no SQL Editor do Supabase antes de activar esta versão.
alter table public.cvflash_payments
  add column if not exists cv_model text;

alter table public.cvflash_payments
  drop constraint if exists cvflash_payments_cv_model_check;

alter table public.cvflash_payments
  add constraint cvflash_payments_cv_model_check
  check (cv_model is null or cv_model in ('classic', 'executive', 'corporate'));

create index if not exists cvflash_payments_paid_model_idx
  on public.cvflash_payments (reference, cv_model, status, paid_at);
