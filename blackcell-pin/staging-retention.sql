-- Staging only. Apply after staging-schema.sql and staging-board-gateway.sql.
-- PIN originals live in a separate encrypted Bunny namespace, not a room or drive path.
begin;
create table bc_pin.retained_uploads (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references bc_pin.boards(id) on delete restrict,
 owner_id uuid not null references auth.users(id) on delete restrict,
 name text not null check(char_length(name) between 1 and 180),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp','image/heic','image/heif')),
 bytes bigint not null check(bytes between 1 and 12582912),
 key_hex text not null check(key_hex ~ '^[0-9a-f]{64}$'),
 state text not null default 'reserved' check(state in ('reserved','ready')),
 created_at timestamptz not null default now()
);
alter table bc_pin.retained_uploads enable row level security;
revoke all on bc_pin.retained_uploads from public,anon,authenticated;
grant select,insert,update on bc_pin.retained_uploads to service_role;

create function public.bc_pin_reserve_upload(p_actor uuid,p_board uuid,p_name text,p_mime text,p_bytes bigint,p_key text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare new_id uuid;
begin
 perform 1 from bc_pin.boards where id=p_board for update;
 if not bc_pin.can_read(p_actor,p_board) then raise exception 'PIN denied' using errcode='42501'; end if;
 -- Limit unfinished reservations, including ambiguous storage failures.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pin-upload:'||p_actor::text,0));
 if (select count(*) from bc_pin.retained_uploads where owner_id=p_actor and state='reserved')>=20
 then raise exception 'Pending PIN uploads require reconciliation' using errcode='22023'; end if;
 insert into bc_pin.retained_uploads(board_id,owner_id,name,mime,bytes,key_hex)
 values(p_board,p_actor,p_name,p_mime,p_bytes,p_key) returning id into new_id;
 return new_id;
end
$$;

create function public.bc_pin_finish_upload(p_actor uuid,p_board uuid,p_upload uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare u bc_pin.retained_uploads%rowtype; pin_id uuid;
begin
 perform 1 from bc_pin.boards where id=p_board for update;
 if not bc_pin.can_read(p_actor,p_board) then raise exception 'PIN denied' using errcode='42501'; end if;
 select * into u from bc_pin.retained_uploads where id=p_upload and owner_id=p_actor and board_id=p_board for update;
 if not found then raise exception 'PIN denied' using errcode='42501'; end if;
 if u.state='reserved' then
  insert into bc_pin.assets(id,owner_id,storage_object_id,name,mime,bytes)
  values(u.id,u.owner_id,u.id,u.name,u.mime,u.bytes);
  update bc_pin.retained_uploads set state='ready' where id=u.id;
 end if;
 pin_id:=bc_pin.add_pin(p_actor,p_board,u.id);
 return pin_id;
end
$$;

create function public.bc_pin_read_original(p_actor uuid,p_board uuid,p_pin uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not bc_pin.can_read(p_actor,p_board) then raise exception 'PIN denied' using errcode='42501'; end if;
 select jsonb_build_object('id',u.id,'mime',u.mime,'bytes',u.bytes,'key',u.key_hex) into result
 from bc_pin.pins p join bc_pin.assets a on a.id=p.asset_id
 join bc_pin.retained_uploads u on u.id=a.storage_object_id
 where p.id=p_pin and p.board_id=p_board and u.state='ready';
 if result is null then raise exception 'PIN denied' using errcode='42501'; end if;
 return result;
end
$$;
revoke all on function public.bc_pin_reserve_upload(uuid,uuid,text,text,bigint,text),
 public.bc_pin_finish_upload(uuid,uuid,uuid),public.bc_pin_read_original(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.bc_pin_reserve_upload(uuid,uuid,text,text,bigint,text),
 public.bc_pin_finish_upload(uuid,uuid,uuid),public.bc_pin_read_original(uuid,uuid,uuid)
 to service_role;
commit;
