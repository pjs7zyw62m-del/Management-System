-- Additive PIN five-star import. No REDLINE tables, financial rows or existing functions changed.
begin;
create table bc_pin.rating_imports (
 entry_id uuid primary key,
 board_id uuid not null references bc_pin.boards(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 upload_id uuid not null unique references bc_pin.retained_uploads(id) on delete restrict,
 source_path text not null,
 lease uuid not null,
 lease_until timestamptz not null,
 pin_id uuid references bc_pin.pins(id) on delete restrict,
 created_at timestamptz not null default now()
);
alter table bc_pin.rating_imports enable row level security;
revoke all on bc_pin.rating_imports from public,anon,authenticated;
grant select,insert,update on bc_pin.rating_imports to service_role;

create function public.bc_pin_rating_import(p_actor uuid,p_entry uuid,p_action text,
 p_bytes bigint default null,p_key text default null,p_lease uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare e record; b uuid; existing_pin uuid; q bc_pin.rating_imports%rowtype;
 u bc_pin.retained_uploads%rowtype; mime text; ext text; original_name text;
begin
 if p_action not in ('lookup','reserve','finish') or p_entry is null
 or not public.bc_pin_pilot_enabled(p_actor)
 or not exists(select 1 from public.corp_access_members m where m.user_id=p_actor
 and m.active is true and m.role='owner' and m.clearance_level=7)
 then raise exception 'PIN rating import denied' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pin-rating:'||p_entry::text,0));
 select x.id,x.room_id,x.uploaded_by,x.image_path,x.file_name,r.member_id
 into e from public.corp_private_photo_entries x
 join public.corp_private_photo_rooms r on r.id=x.room_id
 join public.corp_redline_photo_ratings t on t.photo_id=x.id
 where x.id=p_entry and r.owner_id=p_actor and r.member_id=x.uploaded_by
 and coalesce(x.photo_removal_status::text,'')='' and x.decision_status<>'rejected' and t.stars=5;
 if not found or not bc_pin.active_member(e.member_id) then
 raise exception 'Five-star source denied' using errcode='42501'; end if;
 -- Prefer the original PIN if this photo was delivered from a board.
 select d.pin_id,p.board_id into existing_pin,b
 from bc_pin.deliveries d join bc_pin.pins p on p.id=d.pin_id
 join bc_pin.boards board on board.id=p.board_id
 where d.redline_entry_id=p_entry and d.sender_id=e.member_id and d.room_id=e.room_id
 and ((board.creator_id=p_actor and board.invited_id=e.member_id) or
 (board.invited_id=p_actor and board.creator_id=e.member_id))
 and bc_pin.can_read(p_actor,p.board_id);
 if found then
  perform public.bc_pin_set_favorite(p_actor,b,existing_pin,true);
  return jsonb_build_object('status','saved','boardId',b,'pinId',existing_pin,'reused',true);
 end if;
 select * into q from bc_pin.rating_imports where entry_id=p_entry;
 if found then
  b:=q.board_id;
  if q.actor_id<>p_actor or q.source_path<>e.image_path then raise exception 'Source changed' using errcode='42501'; end if;
 else
  -- A single default: earliest accepted board for this exact participant pair.
  select board.id into b from bc_pin.boards board where
  ((board.creator_id=p_actor and board.invited_id=e.member_id) or
   (board.invited_id=p_actor and board.creator_id=e.member_id))
  and bc_pin.can_read(p_actor,board.id)
  order by board.created_at,board.id limit 1;
 end if;
 if b is null then return jsonb_build_object('status','no_board'); end if;
 perform 1 from bc_pin.boards where id=b for update;
 if not bc_pin.can_read(p_actor,b) then raise exception 'Board denied' using errcode='42501'; end if;
 if q.pin_id is not null then
  perform public.bc_pin_set_favorite(p_actor,b,q.pin_id,true);
  return jsonb_build_object('status','saved','boardId',b,'pinId',q.pin_id,'reused',true);
 end if;
 ext:=lower(substring(e.image_path from '\.([a-zA-Z]+)$'));
 mime:=case ext when 'jpg' then 'image/jpeg' when 'png' then 'image/png'
 when 'webp' then 'image/webp' when 'heic' then 'image/heic' when 'heif' then 'image/heif' end;
 if mime is null or e.image_path is distinct from
 ('redline/v1/'||e.room_id::text||'/'||e.member_id::text||'/'||p_entry::text||'.'||ext)
 then return jsonb_build_object('status','unsupported_source'); end if;
 original_name:=left(regexp_replace(coalesce(nullif(e.file_name,''),'REDLINE-'||p_entry::text||'.'||ext),'[[:cntrl:]]','','g'),180);
 if original_name='' then original_name:='REDLINE.'||ext; end if;
 if p_action='lookup' then
  if q.upload_id is not null and q.lease_until>clock_timestamp() then return jsonb_build_object('status','pending'); end if;
  return jsonb_build_object('status','source','path',e.image_path,'mime',mime);
 end if;
 if p_action='reserve' then
  if p_bytes is null or p_bytes not between 1 and 12582912 or p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_lease is null
  then raise exception 'Invalid import reservation' using errcode='22023'; end if;
  if q.upload_id is not null then
   if q.lease_until>clock_timestamp() then return jsonb_build_object('status','pending'); end if;
   select * into u from bc_pin.retained_uploads where id=q.upload_id and owner_id=p_actor and board_id=b for update;
   if not found or u.bytes<>p_bytes or u.mime<>mime or u.state<>'reserved'
   then raise exception 'Import reservation changed' using errcode='42501'; end if;
   update bc_pin.rating_imports set lease=p_lease,lease_until=clock_timestamp()+interval '5 minutes' where entry_id=p_entry;
  else
   q.upload_id:=public.bc_pin_reserve_upload(p_actor,b,original_name,mime,p_bytes,p_key);
   select * into u from bc_pin.retained_uploads where id=q.upload_id;
   -- The reserve function writes the row; retrieve in a new statement if necessary.
   if not found then raise exception 'Import reservation unavailable'; end if;
   insert into bc_pin.rating_imports(entry_id,board_id,actor_id,upload_id,source_path,lease,lease_until)
   values(p_entry,b,p_actor,u.id,e.image_path,p_lease,clock_timestamp()+interval '5 minutes');
  end if;
  return jsonb_build_object('status','reserved','id',u.id,'key',u.key_hex,'boardId',b);
 end if;
 if q.upload_id is null or q.lease is distinct from p_lease or q.lease_until<=clock_timestamp() then
 raise exception 'Import lease expired' using errcode='42501'; end if;
 existing_pin:=public.bc_pin_finish_upload(p_actor,b,q.upload_id);
 perform public.bc_pin_set_favorite(p_actor,b,existing_pin,true);
 update bc_pin.rating_imports set pin_id=existing_pin where entry_id=p_entry;
 return jsonb_build_object('status','saved','boardId',b,'pinId',existing_pin,'reused',false);
end
$$;
revoke all on function public.bc_pin_rating_import(uuid,uuid,text,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_pin_rating_import(uuid,uuid,text,bigint,text,uuid) to service_role;
commit;
