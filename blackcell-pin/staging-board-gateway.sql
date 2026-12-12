-- Staging-only companion to staging-schema.sql. No media actions enabled.
begin;
create function public.bc_pin_board_gateway(p_actor uuid, p_action text,
 p_board uuid default null, p_peer uuid default null, p_title text default null,
 p_accept boolean default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare result jsonb; new_id uuid;
begin
 if not bc_pin.active_member(p_actor) then
  raise exception 'PIN access denied' using errcode='42501';
 end if;
 case p_action
 when 'boards' then
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into result from (
   select b.id,b.title,b.status,(b.invited_id=p_actor) as incoming,b.created_at
   from bc_pin.boards b where p_actor in (b.creator_id,b.invited_id)
   and b.status in ('pending','accepted')
   and bc_pin.active_member(b.creator_id) and bc_pin.active_member(b.invited_id)
   order by b.created_at desc,b.id desc limit 100
  ) t;
  return result;
 when 'invite' then
  -- Limit initial invitations to an existing REDLINE participant pair.
  -- Boards remain independent after the room is deleted.
  if p_title is null or char_length(btrim(p_title)) not between 1 and 100
    or p_peer is null or not exists (
     select 1 from public.corp_private_photo_rooms r
     where (r.owner_id=p_actor and r.member_id=p_peer)
        or (r.member_id=p_actor and r.owner_id=p_peer)
    ) then raise exception 'PIN invitation denied' using errcode='42501'; end if;
  -- Serialize invitation creation for this pair; cap pending requests.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    least(p_actor,p_peer)::text || greatest(p_actor,p_peer)::text,0));
  if (select count(*) from bc_pin.boards b where b.status='pending'
   and ((b.creator_id=p_actor and b.invited_id=p_peer)
     or (b.creator_id=p_peer and b.invited_id=p_actor))) >= 10 then
    raise exception 'Pending PIN invitation limit' using errcode='22023';
  end if;
  new_id:=bc_pin.invite(p_actor,p_peer,p_title);
  return jsonb_build_object('id',new_id);
 when 'respond' then
  if not bc_pin.respond(p_actor,p_board,p_accept) then
   raise exception 'PIN invitation unavailable' using errcode='42501';
  end if;
  return jsonb_build_object('ok',true);
 when 'revoke' then
  if not bc_pin.revoke_board(p_actor,p_board) then
   raise exception 'PIN board unavailable' using errcode='42501';
  end if;
  return jsonb_build_object('ok',true);
 else raise exception 'Unsupported PIN action' using errcode='22023';
 end case;
end
$$;
revoke all on function public.bc_pin_board_gateway(uuid,text,uuid,uuid,text,boolean)
 from public,anon,authenticated;
grant execute on function public.bc_pin_board_gateway(uuid,text,uuid,uuid,text,boolean)
 to service_role;
commit;
