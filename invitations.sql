-- Invite-only team membership: invitation secrets are hashed and expire.
create table if not exists public.team_invites (
 id uuid primary key default gen_random_uuid(),
 team_id uuid not null references public.teams(id) on delete cascade,
 code_digest text not null unique,
 created_by uuid not null references auth.users(id),
 expires_at timestamptz not null,
 max_uses integer not null default 10 check(max_uses between 1 and 100),
 use_count integer not null default 0 check(use_count >= 0),
 created_at timestamptz not null default now()
);
alter table public.team_invites enable row level security;
revoke all on public.team_invites from anon,authenticated;
create policy invites_owner_read on public.team_invites for select to authenticated using (
 exists(select 1 from public.teams t where t.id=team_id and t.owner_user_id=(select auth.uid()))
);
create policy team_member_owner_read on public.team_members for select to authenticated using (
 exists(select 1 from public.teams t where t.id=team_id and t.owner_user_id=(select auth.uid()))
);
create or replace function public.create_team_invite(p_team_id uuid,p_days int default 7,p_max_uses int default 10)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
 if (select auth.uid()) is null or not exists(select 1 from public.teams t where t.id=p_team_id and t.owner_user_id=(select auth.uid()))
 then raise exception 'Not the team owner'; end if;
 if p_days not between 1 and 30 or p_max_uses not between 1 and 100 then raise exception 'Invalid invitation lifetime or uses';end if;
 v_code:=encode(extensions.gen_random_bytes(24),'hex');
 insert into public.team_invites(team_id,code_digest,created_by,expires_at,max_uses)
 values(p_team_id,encode(extensions.digest(v_code,'sha256'),'hex'),(select auth.uid()),now()+make_interval(days=>p_days),p_max_uses);
 return v_code;
end $$;
create or replace function public.join_team_with_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_invite public.team_invites%rowtype;
begin
 if (select auth.uid()) is null then raise exception 'Sign in first';end if;
 if length(p_code)!=48 then raise exception 'Invalid invitation code';end if;
 select * into v_invite from public.team_invites
 where code_digest=encode(extensions.digest(p_code,'sha256'),'hex')
 and expires_at>now() and use_count<max_uses for update;
 if not found then raise exception 'Invitation is expired or invalid';end if;
 insert into public.team_members(team_id,user_id,role) values(v_invite.team_id,(select auth.uid()),'coach') on conflict do nothing;
 if found then update public.team_invites set use_count=use_count+1 where id=v_invite.id;end if;
 return v_invite.team_id;
end $$;
revoke all on function public.create_team_invite(uuid,int,int) from public,anon;
revoke all on function public.join_team_with_invite(text) from public,anon;
grant execute on function public.create_team_invite(uuid,int,int) to authenticated;
grant execute on function public.join_team_with_invite(text) to authenticated;
