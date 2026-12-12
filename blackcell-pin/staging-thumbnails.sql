-- Staging only. Private thumbnail metadata; no thumbnail bytes in PostgreSQL.
begin;
create function public.bc_pin_thumbnail_access(p_actor uuid,p_board uuid,p_pin uuid,p_write boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_write is null or not bc_pin.can_read(p_actor,p_board) then
  raise exception 'PIN denied' using errcode='42501';
 end if;
 select jsonb_build_object('id',u.id,'key',u.key_hex) into result
 from bc_pin.pins p join bc_pin.assets a on a.id=p.asset_id
 join bc_pin.retained_uploads u on u.id=a.storage_object_id
 where p.id=p_pin and p.board_id=p_board and u.state='ready'
 and (not p_write or u.owner_id=p_actor);
 if result is null then raise exception 'PIN denied' using errcode='42501'; end if;
 return result;
end
$$;
revoke all on function public.bc_pin_thumbnail_access(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.bc_pin_thumbnail_access(uuid,uuid,uuid,boolean) to service_role;
commit;
