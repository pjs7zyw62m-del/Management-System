-- Independent Tactical Messaging. Install on the private BLACKCELL PostgreSQL server.
-- No iMessage rows are read, copied, modified or deleted.
begin;
create schema if not exists dominion_comms_private;
revoke all on schema dominion_comms_private from public,anon,authenticated;
grant usage on schema dominion_comms_private to authenticated;

create table if not exists public.corp_dominion_comms_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(char_length(display_name) between 1 and 120),
 joined_at timestamptz not null default now()
);
create table if not exists public.corp_dominion_comms_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.corp_dominion_comms_members(user_id),
 recipient_id uuid references public.corp_dominion_comms_members(user_id),
 channel text,
 body text not null check(char_length(btrim(body)) between 1 and 4000),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 check ((recipient_id is not null and recipient_id<>sender_id and channel is null)
 or (recipient_id is null and channel in ('military','law-enforcement','fire-rescue','corrections','ems','aviation','archive-team','intelligence') and channel is not null))
);
create table if not exists public.corp_dominion_comms_blocks (
 user_id uuid not null references public.corp_dominion_comms_members(user_id) on delete cascade,
 blocked_id uuid not null references public.corp_dominion_comms_members(user_id) on delete cascade,
 primary key(user_id,blocked_id), check(user_id<>blocked_id)
);
-- Helpers are in a non-exposed schema. The caller must be an eligible corporate member.
create or replace function dominion_comms_private.eligible(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from public.corp_access_members m where m.user_id=auth.uid() and m.active
 and m.clearance_level between 1 and 7 and m.access_scope is distinct from 'ledger_only'
 and (m.role='owner' and m.clearance_level=7 or m.role='employee' and m.password_activated_at is not null))
 and exists(select 1 from public.corp_access_members m where m.user_id=target and m.active
 and m.clearance_level between 1 and 7 and m.access_scope is distinct from 'ledger_only'
 and (m.role='owner' and m.clearance_level=7 or m.role='employee' and m.password_activated_at is not null));
$$;
create or replace function dominion_comms_private.verified()
returns boolean language plpgsql security definer set search_path='' as $$
declare r text; result jsonb;
begin
 if not dominion_comms_private.eligible(auth.uid()) then return false; end if;
 select role into r from public.corp_access_members where user_id=auth.uid();
 if r='owner' then result:=to_jsonb(public.corp_code_status());
 elsif r='employee' then result:=to_jsonb(public.corp_employee_code_status());
 else return false; end if;
 return coalesce((result->>'ok')::boolean,false) and coalesce((result->>'verified')::boolean,false);
end;
$$;
create or replace function dominion_comms_private.enrolled()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.corp_dominion_comms_members where user_id=auth.uid());
$$;
create or replace function dominion_comms_private.can_direct(target uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select dominion_comms_private.eligible(target) and not exists(
 select 1 from public.corp_dominion_comms_blocks b where
 (b.user_id=auth.uid() and b.blocked_id=target) or (b.user_id=target and b.blocked_id=auth.uid()));
$$;
revoke all on function dominion_comms_private.eligible(uuid),dominion_comms_private.verified(),dominion_comms_private.enrolled(),dominion_comms_private.can_direct(uuid) from public,anon,authenticated;
grant execute on function dominion_comms_private.eligible(uuid),dominion_comms_private.verified(),dominion_comms_private.enrolled(),dominion_comms_private.can_direct(uuid) to authenticated;

alter table public.corp_dominion_comms_members enable row level security;
alter table public.corp_dominion_comms_messages enable row level security;
alter table public.corp_dominion_comms_blocks enable row level security;
revoke all on public.corp_dominion_comms_members,public.corp_dominion_comms_messages,public.corp_dominion_comms_blocks from public,anon,authenticated;
grant select on public.corp_dominion_comms_members to authenticated;
grant insert(user_id,display_name),update(display_name) on public.corp_dominion_comms_members to authenticated;
grant select on public.corp_dominion_comms_messages to authenticated;
grant insert(sender_id,recipient_id,channel,body),update(read_at) on public.corp_dominion_comms_messages to authenticated;
grant select,insert,delete on public.corp_dominion_comms_blocks to authenticated;

drop policy if exists tactical_directory_read on public.corp_dominion_comms_members;
create policy tactical_directory_read on public.corp_dominion_comms_members for select to authenticated
 using ((select dominion_comms_private.verified()) and dominion_comms_private.eligible(user_id) and (user_id=(select auth.uid()) or (select dominion_comms_private.enrolled())));
drop policy if exists tactical_join on public.corp_dominion_comms_members;
create policy tactical_join on public.corp_dominion_comms_members for insert to authenticated
 with check (user_id=(select auth.uid()) and (select dominion_comms_private.verified()) and exists(select 1 from public.corp_access_members m where m.user_id=(select auth.uid()) and m.display_name=corp_dominion_comms_members.display_name));
drop policy if exists tactical_name on public.corp_dominion_comms_members;
create policy tactical_name on public.corp_dominion_comms_members for update to authenticated
 using (user_id=(select auth.uid()) and (select dominion_comms_private.verified()))
 with check (user_id=(select auth.uid()) and (select dominion_comms_private.verified()) and exists(select 1 from public.corp_access_members m where m.user_id=(select auth.uid()) and m.display_name=corp_dominion_comms_members.display_name));

drop policy if exists tactical_message_read on public.corp_dominion_comms_messages;
create policy tactical_message_read on public.corp_dominion_comms_messages for select to authenticated
 using ((select dominion_comms_private.verified()) and (select dominion_comms_private.enrolled())
 and (channel is not null or sender_id=(select auth.uid()) or recipient_id=(select auth.uid())));
drop policy if exists tactical_message_send on public.corp_dominion_comms_messages;
create policy tactical_message_send on public.corp_dominion_comms_messages for insert to authenticated
 with check (sender_id=(select auth.uid()) and (select dominion_comms_private.verified()) and (select dominion_comms_private.enrolled())
 and (channel is not null or dominion_comms_private.can_direct(recipient_id)));
drop policy if exists tactical_read_receipt on public.corp_dominion_comms_messages;
create policy tactical_read_receipt on public.corp_dominion_comms_messages for update to authenticated
 using (recipient_id=(select auth.uid()) and (select dominion_comms_private.verified()) and (select dominion_comms_private.enrolled()))
 with check (recipient_id=(select auth.uid()) and (select dominion_comms_private.verified()) and (select dominion_comms_private.enrolled()) and read_at is not null);
drop policy if exists tactical_block_own on public.corp_dominion_comms_blocks;
create policy tactical_block_own on public.corp_dominion_comms_blocks for all to authenticated
 using (user_id=(select auth.uid()) and (select dominion_comms_private.verified()) and (select dominion_comms_private.enrolled()))
 with check (user_id=(select auth.uid()) and (select dominion_comms_private.verified()) and (select dominion_comms_private.enrolled()));
create index if not exists tactical_direct_sender_recent on public.corp_dominion_comms_messages(sender_id,recipient_id,created_at desc);
create index if not exists tactical_direct_recipient_recent on public.corp_dominion_comms_messages(recipient_id,sender_id,created_at desc);
create index if not exists tactical_channel_recent on public.corp_dominion_comms_messages(channel,created_at desc);
notify pgrst,'reload schema';
commit;
