-- Opt-in daily study reminder preference on user_plans
alter table public.user_plans
  add column if not exists daily_reminder_enabled boolean not null default false;

comment on column public.user_plans.daily_reminder_enabled is
  'When true, user receives one daily study reminder email (opt-in).';
