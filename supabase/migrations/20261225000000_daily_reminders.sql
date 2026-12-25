-- Opt-in daily study reminder preference on user_plans
alter table public.user_plans
  add column if not exists daily_reminder_enabled boolean not null default false;

comment on column public.user_plans.daily_reminder_enabled is
  'When true, user receives one daily study reminder email (opt-in).';

-- Allow users to insert/update their own plan row (needed for preference toggle)
drop policy if exists "Users can insert own plan" on public.user_plans;
create policy "Users can insert own plan"
  on public.user_plans
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own plan" on public.user_plans;
create policy "Users can update own plan"
  on public.user_plans
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
