-- REDLINE optional session extension timer. Installed in production by the redline_edge_timer_custom_duration migration on 2026-12-07.
-- No changes to existing payment, chat, photo timer, or room permissions.
-- Server owns clock, consent, and awards. Private tables are inaccessible
-- directly; the authenticated wrapper calls a room-authorized implementation.
begin;
create table if not exists corp_private.redline_edge_runs (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.corp_private_photo_rooms(id) on delete cascade,
 session_start timestamptz not null,
 proposer uuid not null,
 status text not null check(status in ('invited','active','ended')),
 base_seconds integer not null check(base_seconds between 1 and 7200),
 created_at timestamptz not null default clock_timestamp(),
 started_at timestamptz,
 ended_at timestamptz,
 request_id uuid,
 requester uuid,
 requested_seconds integer check(requested_seconds in (30,60,300)),
 requested_at timestamptz
);
create unique index if not exists redline_edge_one_open on corp_private.redline_edge_runs(room_id,session_start) where status in ('invited','active');
create index if not exists redline_edge_latest on corp_private.redline_edge_runs(room_id,session_start,created_at desc);
create table if not exists corp_private.redline_edge_awards (
 run_id uuid not null references corp_private.redline_edge_runs(id) on delete cascade,
 kind text not null check(kind in ('photo','rating','trigger','manual')),
 source_id text not null,
 event_at timestamptz not null,
 seconds integer not null check(seconds between 1 and 300),
 primary key(run_id,kind,source_id)
);
alter table corp_private.redline_edge_runs enable row level security;
alter table corp_private.redline_edge_awards enable row level security;
revoke all on corp_private.redline_edge_runs,corp_private.redline_edge_awards from public,anon,authenticated;
create or replace function corp_private.redline_edge_timer_impl(
 p_room_id uuid,p_action text,p_run_id uuid,p_seconds integer,p_request_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); r public.corp_private_photo_rooms%rowtype;
 e corp_private.redline_edge_runs%rowtype;
 t timestamptz; session_key timestamptz; cursor_at timestamptz;
 ev record; remaining numeric:=0; viewing numeric:=0; elapsed numeric;
 photo_total integer:=0; rating_total integer:=0; trigger_total integer:=0; manual_total integer:=0;
 active_viewers integer:=0; found_run boolean;
begin
 if u is null or p_room_id is null or not coalesce((select corp_private.photo_ledger_verified()),false) then
  return jsonb_build_object('ok',false,'reason','verified_room_required');
 end if;
 if p_action is null or p_action not in ('status','invite','accept','stop','request','approve','decline') then
  return jsonb_build_object('ok',false,'reason','invalid_action');
 end if;
 -- Serialize only this feature, not the paid timer or existing room writes.
 perform pg_advisory_xact_lock(hashtextextended('redline-edge:'||p_room_id::text,0));
 t:=clock_timestamp();
 select * into r from public.corp_private_photo_rooms where id=p_room_id and (owner_id=u or member_id=u);
 if not found then return jsonb_build_object('ok',false,'reason','room_not_authorized'); end if;
 session_key:=coalesce(r.current_session_started_at,r.created_at);
 select * into e from corp_private.redline_edge_runs where room_id=r.id and session_start=session_key order by created_at desc,id desc limit 1 for update;
 found_run:=found;
 if not r.active then
  if found_run and e.status<>'ended' then update corp_private.redline_edge_runs set status='ended',ended_at=t,request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id;end if;
  return jsonb_build_object('ok',true,'status','ended','server_now',t);
 end if;
 if found_run and e.status='invited' and e.created_at<t-interval '5 minutes' then
  update corp_private.redline_edge_runs set status='ended',ended_at=t where id=e.id returning * into e;
 end if;
 if found_run and e.request_id is not null and e.requested_at<t-interval '2 minutes' then
  update corp_private.redline_edge_runs set request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;
 end if;
 if p_action='invite' then
  if p_seconds is null or p_seconds not between 1 and 7200 then return jsonb_build_object('ok',false,'reason','invalid_initial_duration');end if;
  if found_run and e.status in ('invited','active') then return jsonb_build_object('ok',false,'reason','timer_already_open');end if;
  insert into corp_private.redline_edge_runs(room_id,session_start,proposer,status,base_seconds,created_at)
   values(r.id,session_key,u,'invited',p_seconds,t) returning * into e;
  found_run:=true;
 elsif p_action<>'status' then
  if not found_run or p_run_id is distinct from e.id then return jsonb_build_object('ok',false,'reason','timer_changed_refresh');end if;
  if p_action='stop' then
   -- Unconditional withdrawal for either verified participant, even at nonzero time.
   if e.status<>'ended' then update corp_private.redline_edge_runs set status='ended',ended_at=t,request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;end if;
  elsif p_action='accept' then
   if e.status<>'invited' or e.proposer=u then return jsonb_build_object('ok',false,'reason','other_participant_must_accept');end if;
   update corp_private.redline_edge_runs set status='active',started_at=t where id=e.id returning * into e;
  elsif e.status<>'active' then return jsonb_build_object('ok',false,'reason','active_timer_required');
  elsif p_action='request' then
   if e.request_id is not null or p_seconds is null or p_seconds not in (30,60,300) then return jsonb_build_object('ok',false,'reason','invalid_or_pending_extension');end if;
   update corp_private.redline_edge_runs set request_id=gen_random_uuid(),requester=u,requested_seconds=p_seconds,requested_at=t where id=e.id returning * into e;
  elsif p_action in ('approve','decline') then
   if e.request_id is null or p_request_id is distinct from e.request_id then return jsonb_build_object('ok',false,'reason','extension_changed_refresh');end if;
   if p_action='approve' then
    if e.requester=u then return jsonb_build_object('ok',false,'reason','other_participant_must_accept');end if;
    insert into corp_private.redline_edge_awards values(e.id,'manual',e.request_id::text,t,e.requested_seconds) on conflict do nothing;
   end if;
   update corp_private.redline_edge_runs set request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;
  end if;
 end if;
 if not found_run then return jsonb_build_object('ok',true,'status','idle','server_now',t);end if;
 if e.status='active' then
  -- Collect only persisted, room-scoped events after mutual consent. Each award
  -- is immutable. Repeated polling cannot award a submission or trigger twice.
  insert into corp_private.redline_edge_awards
   select e.id,'photo',p.id::text,p.created_at,30 from public.corp_private_photo_entries p
   where p.room_id=r.id and p.uploaded_by=r.member_id and p.created_at>=e.started_at and p.created_at<=t on conflict do nothing;
  -- A photo can earn 15s at 4 stars and a further 15s at 5 stars, never more
  -- than 30s per submission, even if its rating is edited.
  insert into corp_private.redline_edge_awards
   select e.id,'rating',p.id::text||':'||v.level::text,g.rated_at,15
   from public.corp_redline_photo_ratings g join public.corp_private_photo_entries p on p.id=g.photo_id
   cross join (values(4),(5)) v(level)
   where p.room_id=r.id and p.uploaded_by=r.member_id and g.stars>=v.level and g.rated_at>=e.started_at and g.rated_at<=t on conflict do nothing;
  insert into corp_private.redline_edge_awards
   select e.id,'trigger',h.id::text,h.recorded_at,30 from corp_private.redline_trigger_hits h
   where h.room_id=r.id and h.recorded_at>=e.started_at and h.recorded_at<=t on conflict do nothing;
  -- Replay the authoritative timeline. Count down only outside viewing.
  -- Paid viewing is clipped to consent and the existing 45-second heartbeat lease.
  -- Interval replay avoids counting the same running timer again on stop.
  remaining:=e.base_seconds;cursor_at:=e.started_at;
  for ev in
   with intervals as (
    select greatest(p.started_at,e.started_at) as lo,
     least(t,coalesce(p.stopped_at,p.heartbeat_at+interval '45 seconds')) as hi,
     p.stopped_at is null and p.heartbeat_at+interval '45 seconds'>t as live
    from public.corp_private_photo_timers p
    where p.room_id=r.id and p.started_at<=t and coalesce(p.stopped_at,p.heartbeat_at+interval '45 seconds')>e.started_at
   ), events as (
    select a.event_at at_time,0 as delta,a.seconds as add_seconds,1 as priority from corp_private.redline_edge_awards a where a.run_id=e.id
    union all select lo,1,0,0 from intervals where hi>lo or (live and hi=lo)
    union all select hi,-1,0,2 from intervals where hi>lo and not live
   )
   select * from events where at_time>=e.started_at and at_time<=t order by at_time,priority
  loop
   elapsed:=greatest(0,extract(epoch from ev.at_time-cursor_at));
   if active_viewers>0 then remaining:=remaining+elapsed;viewing:=viewing+elapsed;
   else remaining:=greatest(0,remaining-elapsed);end if;
   remaining:=remaining+ev.add_seconds;active_viewers:=greatest(0,active_viewers+ev.delta);cursor_at:=ev.at_time;
  end loop;
  elapsed:=greatest(0,extract(epoch from t-cursor_at));
  if active_viewers>0 then remaining:=remaining+elapsed;viewing:=viewing+elapsed;
  else remaining:=greatest(0,remaining-elapsed);end if;
  select coalesce(sum(seconds) filter(where kind='photo'),0),coalesce(sum(seconds) filter(where kind='rating'),0),coalesce(sum(seconds) filter(where kind='trigger'),0),coalesce(sum(seconds) filter(where kind='manual'),0)
   into photo_total,rating_total,trigger_total,manual_total from corp_private.redline_edge_awards where run_id=e.id;
 end if;
 return jsonb_build_object('ok',true,'status',e.status,'run_id',e.id,'proposer',e.proposer,'base_seconds',e.base_seconds,
  'server_now',t,'remaining_seconds',remaining,'photo_active',active_viewers>0,
  'request_id',e.request_id,'requester',e.requester,'requested_seconds',e.requested_seconds,
  'total_added_seconds',photo_total+rating_total+trigger_total+manual_total+viewing,
  'breakdown',jsonb_build_object('photo',photo_total,'rating',rating_total,'trigger',trigger_total,'manual',manual_total,'viewing',viewing));
end;
$fn$;
revoke all on function corp_private.redline_edge_timer_impl(uuid,text,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function corp_private.redline_edge_timer_impl(uuid,text,uuid,integer,uuid) to authenticated;
create or replace function public.corp_redline_edge_timer(p_room_id uuid,p_action text default 'status',p_run_id uuid default null,p_seconds integer default null,p_request_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select corp_private.redline_edge_timer_impl(p_room_id,p_action,p_run_id,p_seconds,p_request_id);
$$;
revoke all on function public.corp_redline_edge_timer(uuid,text,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.corp_redline_edge_timer(uuid,text,uuid,integer,uuid) to authenticated;
do $check$ begin
 if has_table_privilege('authenticated','corp_private.redline_edge_runs','SELECT') or has_table_privilege('authenticated','corp_private.redline_edge_awards','INSERT') or has_function_privilege('anon','public.corp_redline_edge_timer(uuid,text,uuid,integer,uuid)','EXECUTE') or not has_function_privilege('authenticated','public.corp_redline_edge_timer(uuid,text,uuid,integer,uuid)','EXECUTE') then raise exception 'Edge timer grant check failed'; end if;
 if public.corp_redline_edge_timer('00000000-0000-0000-0000-000000000000'::uuid)->>'reason' is distinct from 'verified_room_required' then raise exception 'Edge timer unauthenticated check failed';end if;
end $check$;
notify pgrst,'reload schema';
commit;
