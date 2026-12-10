-- 30-minute invitation expiry + workspace chat messages

alter table public.research_map_invitations
  alter column expires_at set default (now() + interval '30 minutes');

create or replace function public.create_research_map_invitation(
  p_map_id uuid,
  p_email text,
  p_role text default 'collaborator'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_owner_email text;
  v_invitation_id uuid;
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash text := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');
begin
  if auth.uid() is null then
    return jsonb_build_object('success', false, 'code', 'unauthenticated');
  end if;
  if p_role is distinct from 'collaborator' then
    return jsonb_build_object('success', false, 'code', 'invalid_role');
  end if;
  if length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+(\\.[^@[:space:]]+)+$' then
    return jsonb_build_object('success', false, 'code', 'invalid_email');
  end if;
  if not public.is_research_map_owner(p_map_id) then
    return jsonb_build_object('success', false, 'code', 'owner_required');
  end if;

  select lower(u.email) into v_owner_email
    from auth.users u
   where u.id = auth.uid();
  if v_email = v_owner_email then
    return jsonb_build_object('success', false, 'code', 'self_invite');
  end if;

  update public.research_map_invitations
     set status = 'expired'
   where map_id = p_map_id
     and lower(email) = v_email
     and status = 'pending'
     and expires_at <= now();

  if exists (
    select 1
      from public.research_map_members m
      left join auth.users u on u.id = m.user_id
     where m.map_id = p_map_id
       and lower(coalesce(u.email, m.email, '')) = v_email
  ) then
    return jsonb_build_object('success', false, 'code', 'already_member');
  end if;

  begin
    insert into public.research_map_invitations(
      map_id, email, invited_by, role, token_hash, status, expires_at
    ) values (
      p_map_id, v_email, auth.uid(), 'collaborator', v_token_hash,
      'pending', now() + interval '30 minutes'
    ) returning id into v_invitation_id;
  exception when unique_violation then
    return jsonb_build_object('success', false, 'code', 'already_pending');
  end;

  return jsonb_build_object(
    'success', true,
    'invitation', jsonb_build_object(
      'id', v_invitation_id,
      'email', v_email,
      'role', 'collaborator',
      'status', 'pending',
      'expires_at', now() + interval '30 minutes',
      'token', v_token
    )
  );
end;
$$;

create table if not exists public.research_map_messages (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.research_maps(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists research_map_messages_map_created_idx
  on public.research_map_messages (map_id, created_at desc);

alter table public.research_map_messages enable row level security;

drop policy if exists "Members can read map messages" on public.research_map_messages;
create policy "Members can read map messages"
  on public.research_map_messages for select
  using (
    exists (
      select 1 from public.research_maps m
      where m.id = map_id and m.user_id = auth.uid()
    )
    or exists (
      select 1 from public.research_map_members mem
      where mem.map_id = research_map_messages.map_id and mem.user_id = auth.uid()
    )
  );

drop policy if exists "Members can insert map messages" on public.research_map_messages;
create policy "Members can insert map messages"
  on public.research_map_messages for insert
  with check (
    user_id = auth.uid()
    and (
      exists (
        select 1 from public.research_maps m
        where m.id = map_id and m.user_id = auth.uid()
      )
      or exists (
        select 1 from public.research_map_members mem
        where mem.map_id = research_map_messages.map_id and mem.user_id = auth.uid()
      )
    )
  );
