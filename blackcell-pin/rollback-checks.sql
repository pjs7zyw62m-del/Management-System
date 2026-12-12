-- Execute inside the same rollback-only transaction as the staging SQL.
-- Never execute standalone against production PIN tables.
do $$
declare actor uuid; peer uuid; board uuid; page jsonb; outsider uuid;
begin
 select r.owner_id,r.member_id into actor,peer
 from public.corp_private_photo_rooms r
 where r.owner_id<>r.member_id and bc_pin.active_member(r.owner_id) and bc_pin.active_member(r.member_id)
 limit 1;
 if actor is null then raise exception 'No eligible REDLINE pair for rollback test'; end if;
 if has_function_privilege('authenticated','public.bc_pin_gallery(uuid,uuid,text,timestamptz,uuid,integer)','EXECUTE')
 or has_function_privilege('anon','public.bc_pin_board_gateway(uuid,text,uuid,uuid,text,boolean)','EXECUTE')
 or has_function_privilege('authenticated','public.bc_pin_read_original(uuid,uuid,uuid)','EXECUTE')
 then raise exception 'PIN gateway exposed'; end if;
 board:=(public.bc_pin_board_gateway(actor,'invite',null,peer,'Rollback compatibility test',null)->>'id')::uuid;
 if bc_pin.can_read(actor,board) then raise exception 'Pending invitation grants access'; end if;
 begin
  perform public.bc_pin_board_gateway(actor,'respond',board,null,null,true);
  raise exception 'Creator incorrectly accepted own invitation';
 exception when insufficient_privilege then null; end;
 perform public.bc_pin_board_gateway(peer,'respond',board,null,null,true);
 if not bc_pin.can_read(actor,board) or not bc_pin.can_read(peer,board) then raise exception 'Accepted invitation failed'; end if;
 page:=public.bc_pin_gallery(actor,board,'all',null,null,24);
 if page->'items' <> '[]'::jsonb or page->'nextCursor' <> 'null'::jsonb then raise exception 'Empty gallery failed'; end if;
 select gen_random_uuid() into outsider;
 begin
  perform public.bc_pin_gallery(outsider,board,'all',null,null,24);
  raise exception 'Outsider gallery read allowed';
 exception when insufficient_privilege then null; end;
 perform public.bc_pin_board_gateway(peer,'revoke',board,null,null,null);
 if bc_pin.can_read(actor,board) or bc_pin.can_read(peer,board) then raise exception 'Revoked board accessible'; end if;
 raise notice 'PIN invitation, membership, gallery and revocation checks: PASS';
end $$;
