-- Staging only; apply after staging-schema.sql and staging-retention.sql.
begin;
create function public.bc_pin_gallery(p_actor uuid,p_board uuid,p_filter text default 'all',
 p_before_time timestamptz default null,p_before_id uuid default null,p_limit integer default 24)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; n integer;
begin
 if not bc_pin.can_read(p_actor,p_board) then raise exception 'PIN denied' using errcode='42501'; end if;
 if p_filter is null or p_filter not in ('all','favorites','sent','unsent')
 or (p_before_time is null) <> (p_before_id is null)
 or p_limit is null or p_limit not between 1 and 48
 then raise exception 'Invalid gallery page' using errcode='22023'; end if;
 n:=p_limit;
 with page as (
  select p.id,p.created_at,a.name,a.mime,a.bytes,
   exists(select 1 from bc_pin.favorites f where f.pin_id=p.id and f.user_id=p_actor) as favorite,
   exists(select 1 from bc_pin.deliveries d where d.pin_id=p.id) as sent
  from bc_pin.pins p join bc_pin.assets a on a.id=p.asset_id
  join bc_pin.retained_uploads u on u.id=a.storage_object_id and u.state='ready'
  where p.board_id=p_board
   and (p_before_time is null or (p.created_at,p.id)<(p_before_time,p_before_id))
   and (p_filter<>'favorites' or exists(select 1 from bc_pin.favorites f where f.pin_id=p.id and f.user_id=p_actor))
   and (p_filter not in ('sent','unsent') or
    (p_filter='sent')=exists(select 1 from bc_pin.deliveries d where d.pin_id=p.id))
  order by p.created_at desc,p.id desc limit n+1
 ), numbered as (
  select *,row_number() over(order by created_at desc,id desc) as rn from page
 )
 select jsonb_build_object(
  'items',coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'mime',mime,'bytes',bytes,'favorite',favorite,'sent',sent)
    order by rn) filter(where rn<=n),'[]'::jsonb),
  'nextCursor',case when count(*)>n then
    (jsonb_agg(jsonb_build_object('time',created_at,'id',id)) filter(where rn=n))->0
    else null end)
 into result from numbered;
 return result;
end
$$;

create function public.bc_pin_set_favorite(p_actor uuid,p_board uuid,p_pin uuid,p_value boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from bc_pin.boards where id=p_board for update;
 if p_value is null or not bc_pin.can_read(p_actor,p_board)
 or not exists(select 1 from bc_pin.pins p where p.id=p_pin and p.board_id=p_board)
 then raise exception 'PIN denied' using errcode='42501'; end if;
 if p_value then
  insert into bc_pin.favorites(pin_id,user_id) values(p_pin,p_actor) on conflict do nothing;
 else
  delete from bc_pin.favorites where pin_id=p_pin and user_id=p_actor;
 end if;
 return p_value;
end
$$;
revoke all on function public.bc_pin_gallery(uuid,uuid,text,timestamptz,uuid,integer),
 public.bc_pin_set_favorite(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.bc_pin_gallery(uuid,uuid,text,timestamptz,uuid,integer),
 public.bc_pin_set_favorite(uuid,uuid,uuid,boolean) to service_role;
commit;
