-- Staging only. One delivery request gets exactly one REDLINE entry ID.
begin;
create table bc_pin.send_requests (
 sender_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 board_id uuid not null references bc_pin.boards(id) on delete restrict,
 pin_id uuid not null references bc_pin.pins(id) on delete restrict,
 room_id uuid not null,
 entry_id uuid not null unique default gen_random_uuid(),
 image_path text not null default '',
 created_at timestamptz not null default now(),
 primary key(sender_id,request_id)
);
alter table bc_pin.send_requests enable row level security;
revoke all on bc_pin.send_requests from public,anon,authenticated;
grant select,insert,update on bc_pin.send_requests to service_role;

create function public.bc_pin_confirm_send(p_actor uuid,p_board uuid,p_pin uuid,p_request uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s bc_pin.send_requests%rowtype;
begin
 if not bc_pin.can_read(p_actor,p_board) then raise exception 'PIN denied' using errcode='42501'; end if;
 select * into s from bc_pin.send_requests
 where sender_id=p_actor and request_id=p_request and board_id=p_board and pin_id=p_pin for update;
 if not found then raise exception 'PIN request denied' using errcode='42501'; end if;
 if not exists(select 1 from bc_pin.deliveries d where d.sender_id=p_actor and d.request_id=p_request) then
  if not exists(select 1 from public.corp_private_photo_entries e
    where e.id=s.entry_id and e.room_id=s.room_id and e.uploaded_by=p_actor and e.image_path=s.image_path)
  then return jsonb_build_object('status','pending'); end if;
  insert into bc_pin.deliveries(pin_id,sender_id,room_id,redline_entry_id,request_id)
  values(s.pin_id,p_actor,s.room_id,s.entry_id,p_request) on conflict(sender_id,request_id) do nothing;
 end if;
 return jsonb_build_object('status','sent','entryId',s.entry_id);
end
$$;

create function public.bc_pin_begin_send(p_actor uuid,p_board uuid,p_pin uuid,p_request uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b bc_pin.boards%rowtype; s bc_pin.send_requests%rowtype;
 u bc_pin.retained_uploads%rowtype; peer uuid; room uuid; rooms integer; suffix text;
begin
 select * into b from bc_pin.boards where id=p_board for update;
 if not bc_pin.can_read(p_actor,p_board) or p_request is null then raise exception 'PIN denied' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pin-send:'||p_actor::text||':'||p_request::text,0));
 select * into s from bc_pin.send_requests where sender_id=p_actor and request_id=p_request;
 if found then
  if s.board_id<>p_board or s.pin_id<>p_pin then raise exception 'Request mismatch' using errcode='42501'; end if;
  -- No second writer after an ambiguous outcome. Confirm existing entry only.
  return public.bc_pin_confirm_send(p_actor,p_board,p_pin,p_request);
 end if;
 -- A new browser request must not bypass an unresolved older reservation.
 select q.* into s from bc_pin.send_requests q
 where q.sender_id=p_actor and q.board_id=p_board and q.pin_id=p_pin
 and not exists(select 1 from bc_pin.deliveries d
 where d.sender_id=q.sender_id and d.request_id=q.request_id)
 order by q.created_at desc limit 1;
 if found then
  return public.bc_pin_confirm_send(p_actor,p_board,p_pin,s.request_id);
 end if;
 select u0.* into u from bc_pin.pins p join bc_pin.assets a on a.id=p.asset_id
 join bc_pin.retained_uploads u0 on u0.id=a.storage_object_id
 where p.id=p_pin and p.board_id=p_board and u0.state='ready';
 if not found then raise exception 'PIN denied' using errcode='42501'; end if;
 peer:=case when b.creator_id=p_actor then b.invited_id else b.creator_id end;
 if not exists(select 1 from public.corp_access_members where user_id=p_actor and role='employee' and active is true)
 then return jsonb_build_object('status','sender_required'); end if;
 select count(*),(array_agg(r.id))[1] into rooms,room from public.corp_private_photo_rooms r
 where r.member_id=p_actor and r.owner_id=peer and r.active is true;
 if rooms<>1 then return jsonb_build_object('status','room_required'); end if;
 if not exists(select 1 from public.corp_private_photo_rooms r where r.id=room and r.photo_sending_paused is false)
 then return jsonb_build_object('status','paused'); end if;
 suffix:=case u.mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
 when 'image/webp' then 'webp' when 'image/heic' then 'heic' when 'image/heif' then 'heif' end;
 insert into bc_pin.send_requests(sender_id,request_id,board_id,pin_id,room_id)
 values(p_actor,p_request,p_board,p_pin,room) returning * into s;
 s.image_path:='redline/v1/'||room::text||'/'||p_actor::text||'/'||s.entry_id::text||'.'||suffix;
 update bc_pin.send_requests set image_path=s.image_path where sender_id=p_actor and request_id=p_request;
 return jsonb_build_object('status','reserved','roomId',room,'entryId',s.entry_id,
 'path',s.image_path,'objectId',u.id,'key',u.key_hex,'mime',u.mime,'bytes',u.bytes,'name',u.name);
end
$$;
revoke all on function public.bc_pin_begin_send(uuid,uuid,uuid,uuid),public.bc_pin_confirm_send(uuid,uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.bc_pin_begin_send(uuid,uuid,uuid,uuid),public.bc_pin_confirm_send(uuid,uuid,uuid,uuid) to service_role;
commit;
