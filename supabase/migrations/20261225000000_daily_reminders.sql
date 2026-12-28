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

grant select, insert, update on public.user_plans to authenticated;

-- Reliable toggle: does not depend on client-side RLS edge cases
create or replace function public.set_daily_reminder(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.user_plans (user_id, plan_code, status, provider, daily_reminder_enabled, updated_at)
  values (v_uid, 'free', 'active', 'manual', coalesce(p_enabled, false), now())
  on conflict (user_id) do update
    set daily_reminder_enabled = coalesce(p_enabled, false),
        updated_at = now();

  return coalesce(p_enabled, false);
end;
$$;

grant execute on function public.set_daily_reminder(boolean) to authenticated;

create or replace function public.get_daily_reminder()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    (select daily_reminder_enabled from public.user_plans where user_id = auth.uid()),
    false
  );
$$;

grant execute on function public.get_daily_reminder() to authenticated;
