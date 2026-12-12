-- Run only inside the combined rollback transaction.
do $$
declare a uuid; b uuid; board uuid; asset uuid; pin uuid; req uuid; first jsonb; second jsonb; third jsonb;
begin
 select r.member_id,r.owner_id into a,b from public.corp_private_photo_rooms r
 where bc_pin.active_member(r.member_id) and bc_pin.active_member(r.owner_id)
 order by r.active desc nulls last limit 1;
 if a is null then raise exception 'No eligible REDLINE pair'; end if;
 if has_function_privilege('authenticated','public.bc_pin_begin_send(uuid,uuid,uuid,uuid)','EXECUTE')
 or has_function_privilege('anon','public.bc_pin_thumbnail_access(uuid,uuid,uuid,boolean)','EXECUTE')
 then raise exception 'PIN media gateway exposed'; end if;
 board:=bc_pin.invite(b,a,'Rollback delivery test');
 perform bc_pin.respond(a,board,true);
 -- Synthetic metadata only. No Bunny operations or real REDLINE entries.
 asset:=public.bc_pin_reserve_upload(b,board,'test.jpg','image/jpeg',100,repeat('a',64));
 pin:=public.bc_pin_finish_upload(b,board,asset);
 req:=gen_random_uuid();
 first:=public.bc_pin_begin_send(a,board,pin,req);
 if first->>'status'='reserved' then
  second:=public.bc_pin_begin_send(a,board,pin,req);
  third:=public.bc_pin_begin_send(a,board,pin,gen_random_uuid());
  if second->>'status'<>'pending' or third->>'status'<>'pending'
   or (select count(*) from bc_pin.send_requests where board_id=board)<>1
  then raise exception 'Duplicate delivery reservation'; end if;
  raise notice 'Delivery reservation and duplicate-request protection: PASS';
 elsif first->>'status' in ('paused','room_required','sender_required') then
  raise notice 'Delivery correctly gated: %; active-send test still required',first->>'status';
 else raise exception 'Unexpected delivery result'; end if;
 begin
  perform public.bc_pin_thumbnail_access(a,board,pin,true);
  raise exception 'Non-uploader could overwrite thumbnail';
 exception when insufficient_privilege then null; end;
 perform public.bc_pin_thumbnail_access(a,board,pin,false);
 perform bc_pin.revoke_board(b,board);
 begin
  perform public.bc_pin_begin_send(a,board,pin,gen_random_uuid());
  raise exception 'Revoked board could send';
 exception when insufficient_privilege then null; end;
 raise notice 'PIN thumbnail authorization and revoked-send checks: PASS';
end $$;
