-- REDLINE individual webcam: disabled by default; room-scoped consent and signaling.
begin;
alter table public.corp_private_photo_rooms add column if not exists webcam_mode text not null default 'off' check (webcam_mode in ('off','sender','receiver','both'));
create table redline_group_private.direct_streams(
 room_id uuid not null references public.corp_private_photo_rooms(id) on delete cascade,
 publisher uuid not null references auth.users(id) on delete cascade,
 publisher_session uuid not null, publisher_device uuid not null,
 stream_id uuid not null default gen_random_uuid(), started_at timestamptz not null default clock_timestamp(),
 publisher_seen timestamptz not null default clock_timestamp(),
 viewer_session uuid, viewer_device uuid, watch_id uuid, viewer_seen timestamptz,
 offer text, answer text,
 primary key(room_id,publisher)
);
alter table redline_group_private.direct_streams enable row level security;
revoke all on redline_group_private.direct_streams from public,anon,authenticated;
create function redline_group_private.direct_live(p_action text,p_room uuid,p_device uuid,p_watch uuid,p_sdp text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); sid_text text:=auth.jwt()->>'session_id'; sid uuid; room public.corp_private_photo_rooms%rowtype; other_id uuid; owner boolean; may_send boolean; may_watch boolean; rows jsonb; req integer;
begin
 if u is null or sid_text is null or sid_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Verified session required' using errcode='42501'; end if;
 sid:=sid_text::uuid;
 if not exists(select 1 from auth.sessions where id=sid and user_id=u) or not coalesce(corp_private.photo_ledger_verified(),false) then raise exception 'Verified session required' using errcode='42501'; end if;
 select * into room from public.corp_private_photo_rooms where id=p_room and active and webcam_mode<>'off';
 if not found or u not in (room.owner_id,room.member_id) then raise exception 'Webcam room unavailable' using errcode='42501'; end if;
 owner:=u=room.owner_id; other_id:=case when owner then room.member_id else room.owner_id end;
 if not exists(select 1 from public.corp_access_members where user_id=room.owner_id and active and role='owner' and clearance_level=7)
 or not exists(select 1 from public.corp_access_members where user_id=room.member_id and active and role='employee' and password_activated_at is not null) then raise exception 'Room unavailable' using errcode='42501'; end if;
 if owner then
  if not coalesce((public.corp_code_status()->>'verified')::boolean,false) then raise exception 'Verified owner required' using errcode='42501'; end if;
 else
  if not coalesce((public.corp_employee_code_status()->>'verified')::boolean,false) then raise exception 'Verified sender required' using errcode='42501'; end if;
 end if;
 may_send:=room.webcam_mode='both' or (owner and room.webcam_mode='receiver') or (not owner and room.webcam_mode='sender');
 may_watch:=room.webcam_mode='both' or (owner and room.webcam_mode='sender') or (not owner and room.webcam_mode='receiver');
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,673));
 delete from redline_group_private.direct_streams s where s.room_id=p_room and (s.publisher_seen<now()-interval '55 seconds' or s.started_at<now()-interval '4 hours' or s.publisher not in (room.owner_id,room.member_id) or (room.webcam_mode='sender' and s.publisher<>room.member_id) or (room.webcam_mode='receiver' and s.publisher<>room.owner_id) or not exists(select 1 from auth.sessions a where a.id=s.publisher_session and a.user_id=s.publisher));
 update redline_group_private.direct_streams s set viewer_session=null,viewer_device=null,watch_id=null,offer=null,answer=null,viewer_seen=null where s.room_id=p_room and s.viewer_session is not null and (s.viewer_seen<now()-interval '55 seconds' or not exists(select 1 from auth.sessions a where a.id=s.viewer_session and a.user_id=case when s.publisher=room.owner_id then room.member_id else room.owner_id end));
 if p_action='turn' then
  insert into redline_group_private.turn_requests(user_id,window_start,requests) values(u,now(),1)
  on conflict(user_id) do update set requests=case when redline_group_private.turn_requests.window_start<now()-interval '15 minutes' then 1 else redline_group_private.turn_requests.requests+1 end,window_start=case when redline_group_private.turn_requests.window_start<now()-interval '15 minutes' then now() else redline_group_private.turn_requests.window_start end returning requests into req;
  return jsonb_build_object('ok',req<=8);
 end if;
 if p_device is null then raise exception 'Device required'; end if;
 if p_action='start' then
  if not may_send then raise exception 'Camera not enabled for this participant'; end if;
  if exists(select 1 from redline_group_private.direct_streams where room_id=p_room and publisher=u and (publisher_session<>sid or publisher_device<>p_device)) then raise exception 'Another device is broadcasting'; end if;
  insert into redline_group_private.direct_streams(room_id,publisher,publisher_session,publisher_device) values(p_room,u,sid,p_device)
  on conflict(room_id,publisher) do update set publisher_seen=clock_timestamp();
 elsif p_action='stop' then
  delete from redline_group_private.direct_streams where room_id=p_room and publisher=u and publisher_session=sid and publisher_device=p_device;
 elsif p_action='offer' then
  if not may_watch or p_watch is null or p_sdp is null or length(p_sdp)>64000 or left(p_sdp,3)<>'v=0' then raise exception 'Invalid watch request'; end if;
  update redline_group_private.direct_streams s set viewer_session=sid,viewer_device=p_device,watch_id=p_watch,offer=p_sdp,answer=null,viewer_seen=clock_timestamp()
  where s.room_id=p_room and s.publisher=other_id and (s.viewer_session is null or (s.viewer_session=sid and s.viewer_device=p_device));
  if not found then raise exception 'Camera unavailable or already being watched'; end if;
 elsif p_action='answer' then
  if not may_send or p_watch is null or p_sdp is null or length(p_sdp)>64000 or left(p_sdp,3)<>'v=0' then raise exception 'Invalid camera response'; end if;
  update redline_group_private.direct_streams s set answer=p_sdp,publisher_seen=clock_timestamp() where s.room_id=p_room and s.publisher=u and s.publisher_session=sid and s.publisher_device=p_device and s.watch_id=p_watch and s.offer is not null;
  if not found then raise exception 'Watch request expired'; end if;
 elsif p_action='unwatch' then
  update redline_group_private.direct_streams s set viewer_session=null,viewer_device=null,watch_id=null,offer=null,answer=null,viewer_seen=null where s.room_id=p_room and s.publisher=other_id and s.viewer_session=sid and s.viewer_device=p_device and s.watch_id=p_watch;
 elsif p_action='poll' then
  update redline_group_private.direct_streams s set publisher_seen=clock_timestamp() where s.room_id=p_room and s.publisher=u and s.publisher_session=sid and s.publisher_device=p_device;
  update redline_group_private.direct_streams s set viewer_seen=clock_timestamp() where s.room_id=p_room and s.publisher=other_id and s.viewer_session=sid and s.viewer_device=p_device;
 else raise exception 'Unsupported action'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('mine',s.publisher=u,'stream',s.stream_id,
 'owned',s.publisher=u and s.publisher_session=sid and s.publisher_device=p_device,
 'watch',case when (s.publisher=u and s.publisher_session=sid and s.publisher_device=p_device) or (s.publisher=other_id and s.viewer_session=sid and s.viewer_device=p_device) then s.watch_id end,
 'offer',case when s.publisher=u and s.publisher_session=sid and s.publisher_device=p_device then s.offer end,
 'answer',case when s.publisher=other_id and s.viewer_session=sid and s.viewer_device=p_device then s.answer end,
 'watching',s.viewer_session is not null)),'[]'::jsonb) into rows
 from redline_group_private.direct_streams s where s.room_id=p_room and s.publisher in (u,other_id);
 return jsonb_build_object('ok',true,'streams',rows);
end $$;
revoke all on function redline_group_private.direct_live(text,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function redline_group_private.direct_live(text,uuid,uuid,uuid,text) to authenticated;
create function public.corp_redline_direct_live(p_action text,p_room uuid,p_device uuid default null,p_watch uuid default null,p_sdp text default null)
returns jsonb language sql security invoker set search_path='' as $$ select redline_group_private.direct_live(p_action,p_room,p_device,p_watch,p_sdp); $$;
revoke all on function public.corp_redline_direct_live(text,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.corp_redline_direct_live(text,uuid,uuid,uuid,text) to authenticated;
select cron.schedule('redline-direct-live-expiry','* * * * *',$job$
delete from redline_group_private.direct_streams s where publisher_seen<now()-interval '55 seconds' or started_at<now()-interval '4 hours' or not exists(select 1 from public.corp_private_photo_rooms r where r.id=s.room_id and r.active and r.webcam_mode<>'off');
update redline_group_private.direct_streams set viewer_session=null,viewer_device=null,watch_id=null,offer=null,answer=null,viewer_seen=null where viewer_seen<now()-interval '55 seconds';
$job$);
commit;
