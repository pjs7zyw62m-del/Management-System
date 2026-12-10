-- BLACKCELL Adult Network v1. Manual private-server deployment after review.
-- No existing corporate tables, media permissions or payment services changed.
-- Run as database administrator; no members automatically approved.
begin;
create schema bc_adult_private;
revoke all on schema bc_adult_private from public,anon,authenticated;
create table bc_adult_private.members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 verified_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>verified_at),
 revoked_at timestamptz,
 consent_at timestamptz,
 consent_version integer not null default 0
);
create table bc_adult_private.profiles (
 id uuid primary key default gen_random_uuid(),
 user_id uuid unique not null references bc_adult_private.members(user_id) on delete cascade,
 alias text not null check(char_length(btrim(alias)) between 2 and 40),
 bio text not null default '' check(char_length(bio)<=1000),
 interests text[] not null default '{}' check(cardinality(interests)<=8),
 listed boolean not null default false,
 approved boolean not null default false,
 updated_at timestamptz not null default now()
);
create unique index bc_adult_alias_unique on bc_adult_private.profiles(lower(alias));
create table bc_adult_private.posts (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references bc_adult_private.profiles(id) on delete cascade,
 room text not null check(room in ('feed','uniforms','leather','smoking','fitness','lounge')),
 body text not null check(char_length(btrim(body)) between 1 and 1500),
 approved boolean not null default false,
 created_at timestamptz not null default now()
);
create index on bc_adult_private.posts(room,created_at desc);
create table bc_adult_private.blocks (
 blocker uuid not null references bc_adult_private.profiles(id) on delete cascade,
 blocked uuid not null references bc_adult_private.profiles(id) on delete cascade,
 primary key(blocker,blocked),check(blocker<>blocked)
);
create table bc_adult_private.reports (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null references bc_adult_private.profiles(id) on delete cascade,
 target uuid not null references bc_adult_private.profiles(id) on delete cascade,
 reason text not null check(char_length(btrim(reason)) between 1 and 500),
 created_at timestamptz not null default now(),check(reporter<>target)
);
alter table bc_adult_private.members enable row level security;
alter table bc_adult_private.profiles enable row level security;
alter table bc_adult_private.posts enable row level security;
alter table bc_adult_private.blocks enable row level security;
alter table bc_adult_private.reports enable row level security;
revoke all on all tables in schema bc_adult_private from public,anon,authenticated;
-- Only this narrowly scoped function accesses internal tables. No raw IDs from auth.users
-- leave the function. Age evidence is reviewed separately; never store ID documents here.
create function bc_adult_private.api(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); m bc_adult_private.members%rowtype;
 me bc_adult_private.profiles%rowtype; dest uuid; room_name text;
 alias_name text; bio_text text; tags text[]; response jsonb; auth_status jsonb;
 is_owner boolean; is_employee boolean;
begin
 if u is null then raise exception 'Sign in required' using errcode='42501';end if;
 select exists(select 1 from public.corp_access_members c where c.user_id=u and c.active and c.role='owner' and c.clearance_level=7),
 exists(select 1 from public.corp_access_members c where c.user_id=u and c.active and c.role='employee' and c.password_activated_at is not null and c.clearance_level between 1 and 7 and c.access_scope is distinct from 'ledger_only')
 into is_owner,is_employee;
 if is_owner then auth_status:=public.corp_code_status();
 elsif is_employee then auth_status:=public.corp_employee_code_status();
 else raise exception 'Corporate access denied' using errcode='42501';end if;
 if not coalesce((auth_status->>'ok')::boolean,false) or not coalesce((auth_status->>'verified')::boolean,false) then raise exception 'Verified corporate session required' using errcode='42501';end if;
 if p_data is null or pg_column_size(p_data)>16000 or jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Invalid request';end if;
 select * into m from bc_adult_private.members where user_id=u and revoked_at is null and verified_at<=now() and expires_at>now();
 if not found then return jsonb_build_object('ok',false,'code','AGE_APPROVAL_REQUIRED');end if;
 if p_action='status' then return jsonb_build_object('ok',true,'consent',m.consent_at is not null and m.consent_version=1);end if;
 if p_action='consent' then
  if p_data->>'accepted' is distinct from 'true' then raise exception 'Explicit consent required';end if;
  update bc_adult_private.members set consent_at=now(),consent_version=1 where user_id=u;
  return jsonb_build_object('ok',true);
 end if;
 if m.consent_at is null or m.consent_version<>1 then return jsonb_build_object('ok',false,'code','CONSENT_REQUIRED');end if;
 select * into me from bc_adult_private.profiles where user_id=u;
 if p_action='profile' then
  return jsonb_build_object('ok',true,'profile',case when me.id is null then null else jsonb_build_object('id',me.id,'alias',me.alias,'bio',me.bio,'interests',me.interests,'listed',me.listed,'approved',me.approved) end);
 elsif p_action='save_profile' then
  alias_name:=btrim(coalesce(p_data->>'alias',''));bio_text:=btrim(coalesce(p_data->>'bio',''));
  if jsonb_typeof(p_data->'interests') is distinct from 'array' then raise exception 'Choose valid interests';end if;
  select coalesce(array_agg(distinct t),'{}') into tags from jsonb_array_elements_text(p_data->'interests') t where t in ('Uniforms','Military','Leather','Smoking','Fitness','Fashion','Lifestyle','Social');
  if char_length(alias_name) not between 2 and 40 or char_length(bio_text)>1000 then raise exception 'Invalid profile length';end if;
  insert into bc_adult_private.profiles(user_id,alias,bio,interests,listed) values(u,alias_name,bio_text,tags,coalesce((p_data->>'listed')::boolean,false))
  on conflict(user_id) do update set alias=excluded.alias,bio=excluded.bio,interests=excluded.interests,listed=excluded.listed,approved=false,updated_at=now();
  return jsonb_build_object('ok',true,'pending',true);
 elsif p_action='discover' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into response from (
   select p.id,p.alias,p.bio,p.interests from bc_adult_private.profiles p join bc_adult_private.members a on a.user_id=p.user_id
   where p.approved and p.listed and a.revoked_at is null and a.expires_at>now() and a.verified_at<=now() and a.consent_at is not null and a.consent_version=1
   and exists(select 1 from public.corp_access_members c where c.user_id=p.user_id and c.active and ((c.role='owner' and c.clearance_level=7) or (c.role='employee' and c.password_activated_at is not null and c.clearance_level between 1 and 7 and c.access_scope is distinct from 'ledger_only')))
   and not exists(select 1 from bc_adult_private.blocks b where (b.blocker=me.id and b.blocked=p.id) or (b.blocker=p.id and b.blocked=me.id))
   order by p.updated_at desc limit 100
  ) x;return jsonb_build_object('ok',true,'rows',response);
 elsif p_action in ('feed','post') then
  room_name:=coalesce(p_data->>'room','feed');
  if room_name not in ('feed','uniforms','leather','smoking','fitness','lounge') then raise exception 'Unknown room';end if;
  if p_action='post' then
   if me.id is null or not me.approved or not me.listed then raise exception 'An approved, listed adult profile is required';end if;
   if (select count(*) from bc_adult_private.posts where author_id=me.id and created_at>now()-interval '1 minute')>=5 then raise exception 'Please slow down';end if;
   insert into bc_adult_private.posts(author_id,room,body) values(me.id,room_name,btrim(coalesce(p_data->>'body','')));
   return jsonb_build_object('ok',true,'pending',true);
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) into response from (
   select s.id,s.author_id,p.alias,s.body,s.created_at,s.approved from bc_adult_private.posts s join bc_adult_private.profiles p on p.id=s.author_id join bc_adult_private.members a on a.user_id=p.user_id
   where s.room=room_name and (s.author_id=me.id or (s.approved and p.approved and p.listed and a.revoked_at is null and a.expires_at>now() and a.verified_at<=now() and a.consent_at is not null and a.consent_version=1 and exists(select 1 from public.corp_access_members c where c.user_id=p.user_id and c.active and ((c.role='owner' and c.clearance_level=7) or (c.role='employee' and c.password_activated_at is not null and c.clearance_level between 1 and 7 and c.access_scope is distinct from 'ledger_only')))))
   and not exists(select 1 from bc_adult_private.blocks b where (b.blocker=me.id and b.blocked=p.id) or (b.blocker=p.id and b.blocked=me.id))
   order by s.created_at desc limit 100
  ) x;return jsonb_build_object('ok',true,'rows',response);
 elsif p_action in ('block','report','unblock') then
  if me.id is null then raise exception 'Create your adult profile first';end if;
  dest:=(p_data->>'target')::uuid;
  if dest is null or dest=me.id or not exists(select 1 from bc_adult_private.profiles where id=dest) then raise exception 'Invalid member';end if;
  if p_action='block' then insert into bc_adult_private.blocks values(me.id,dest) on conflict do nothing;
  elsif p_action='unblock' then delete from bc_adult_private.blocks where blocker=me.id and blocked=dest;
  else
   if (select count(*) from bc_adult_private.reports where reporter=me.id and created_at>now()-interval '1 hour')>=10 then raise exception 'Report limit reached';end if;
   insert into bc_adult_private.reports(reporter,target,reason) values(me.id,dest,btrim(coalesce(p_data->>'reason','')));
  end if;return jsonb_build_object('ok',true);
 elsif p_action='blocks' then
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'alias',p.alias)),'[]'::jsonb) into response from bc_adult_private.blocks b join bc_adult_private.profiles p on p.id=b.blocked where b.blocker=me.id;
  return jsonb_build_object('ok',true,'rows',response);
 else raise exception 'Unsupported action';end if;
end $$;
revoke all on function bc_adult_private.api(text,jsonb) from public,anon,authenticated;
grant usage on schema bc_adult_private to authenticated;
grant execute on function bc_adult_private.api(text,jsonb) to authenticated;
create function public.bc_adult_network_v1(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select bc_adult_private.api(p_action,p_data)
$$;
revoke all on function public.bc_adult_network_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.bc_adult_network_v1(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
