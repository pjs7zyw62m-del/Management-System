-- Staging only: requests survive deletion of the previous room.
begin;
create table bc_pin.room_requests(
 board_id uuid primary key references bc_pin.boards(id) on delete restrict,
 requested_by uuid not null references auth.users(id) on delete restrict,
 requested_at timestamptz not null default now()
);
alter table bc_pin.room_requests enable row level security;
revoke all on bc_pin.room_requests from public,anon,authenticated;
grant select,insert,update,delete on bc_pin.room_requests to service_role;
create function public.bc_pin_room_route(p_actor uuid,p_action text,p_board uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b bc_pin.boards%rowtype; peer uuid; room uuid; cnt integer; requested boolean; result jsonb;
begin
 if not bc_pin.active_member(p_actor) then raise exception 'PIN denied' using errcode='42501'; end if;
 if p_action='peers' then
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) order by t.name),'[]'::jsonb)
  into result from (
   select distinct m.user_id as id,m.display_name as name
   from public.corp_private_photo_rooms r join public.corp_access_members m
   on m.user_id=case when r.owner_id=p_actor then r.member_id else r.owner_id end
   where p_actor in (r.owner_id,r.member_id) and m.user_id<>p_actor
    and bc_pin.active_member(m.user_id)
   order by name,id limit 100
  ) t;
  return result;
 end if;
 if p_action not in ('route','request','cancel') then raise exception 'Invalid route action' using errcode='22023'; end if;
 select * into b from bc_pin.boards where id=p_board for update;
 if not bc_pin.can_read(p_actor,p_board) then raise exception 'PIN denied' using errcode='42501'; end if;
 peer:=case when b.creator_id=p_actor then b.invited_id else b.creator_id end;
 select count(*),(array_agg(r.id))[1] into cnt,room
 from public.corp_private_photo_rooms r where r.active is true and
 ((r.owner_id=p_actor and r.member_id=peer) or (r.owner_id=peer and r.member_id=p_actor));
 if cnt>1 then return jsonb_build_object('status','ambiguous'); end if;
 if cnt=1 then
  delete from bc_pin.room_requests where board_id=p_board;
  return jsonb_build_object('status','active','roomId',room);
 end if;
 if p_action='request' then
  insert into bc_pin.room_requests(board_id,requested_by) values(p_board,p_actor)
  on conflict(board_id) do nothing;
 elsif p_action='cancel' then
  delete from bc_pin.room_requests where board_id=p_board and requested_by=p_actor;
 end if;
 select exists(select 1 from bc_pin.room_requests where board_id=p_board) into requested;
 return jsonb_build_object('status',case when requested then 'requested' else 'room_required' end,
 'owner',exists(select 1 from public.corp_access_members where user_id=p_actor and role='owner' and clearance_level=7),
 'peerId',peer);
end
$$;
revoke all on function public.bc_pin_room_route(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_pin_room_route(uuid,text,uuid) to service_role;
commit;
