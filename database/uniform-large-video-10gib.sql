-- Deploy with the matching private media gateway and range player.
begin;
alter table public.bc_os_private_objects drop constraint bc_os_private_objects_size_bytes_check;
alter table public.bc_os_private_objects add constraint bc_os_private_objects_size_bytes_check check(size_bytes between 1 and 10737418240::bigint);
CREATE OR REPLACE FUNCTION public.bc_os_private_reserve(p_uid uuid,p_path text,p_size bigint,p_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $function$
declare rid uuid; used bigint; quota bigint; max_size bigint; is_owner boolean;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_uid::text,34272));
 select exists(select 1 from public.corp_access_members where user_id=p_uid and role='owner' and active is true and clearance_level=7) into is_owner;
 quota:=case when is_owner then 1000000000000::bigint else 2147483648::bigint end;
 max_size:=case when is_owner and left(p_path,length('Global Force of Uniform/'))='Global Force of Uniform/' and p_path ~* '[.](mp4|m4v|mov|webm)$' then 10737418240::bigint else 268435456::bigint end;
 if p_size<1 or p_size>max_size or length(p_path)>4000 or p_path='' then raise exception 'Invalid file size or path'; end if;
 select coalesce(sum(size_bytes),0) into used from public.bc_os_private_objects where user_id=p_uid;
 if used+p_size>quota then raise exception 'Private drive quota reached'; end if;
 if (select count(*) from public.bc_os_private_objects where user_id=p_uid)>=5000 then raise exception 'Private drive file-count limit reached'; end if;
 if exists(select 1 from public.bc_os_private_objects where user_id=p_uid and (path=p_path or left(path,length(p_path)+1)=p_path||'/' or left(p_path,length(path)+1)=path||'/')) then raise exception 'File or folder already exists'; end if;
 if exists(select 1 from storage.objects where bucket_id='blackcell-os-files' and (name=p_uid::text||'/'||p_path or left(name,length(p_uid::text||'/'||p_path)+1)=p_uid::text||'/'||p_path||'/' or left(p_uid::text||'/'||p_path,length(name)+1)=name||'/')) then raise exception 'File or folder already exists in legacy storage'; end if;
 insert into public.bc_os_private_objects(user_id,path,size_bytes,key_hex) values(p_uid,p_path,p_size,p_key) returning id into rid;
 return rid;
end $function$;
CREATE OR REPLACE FUNCTION public.bc_os_private_usage(p_uid uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $function$
 select jsonb_build_object(
 'usedBytes',coalesce(sum(size_bytes) filter(where state='ready'),0),
 'reservedBytes',coalesce(sum(size_bytes) filter(where state<>'ready'),0),
 'fileCount',count(*) filter(where state='ready'),
 'quotaBytes',case when exists(select 1 from public.corp_access_members where user_id=p_uid and role='owner' and active is true and clearance_level=7) then 1000000000000::bigint else 2147483648::bigint end,
 'maxBytes',268435456,
 'uniformVideoMaxBytes',case when exists(select 1 from public.corp_access_members where user_id=p_uid and role='owner' and active is true and clearance_level=7) then 10737418240::bigint else 268435456::bigint end,
 'legacyBytes',(select coalesce(sum(case when (metadata->>'size') ~ '^[0-9]{1,15}$' then (metadata->>'size')::bigint else 0 end),0) from storage.objects where bucket_id='blackcell-os-files' and left(name,length(p_uid::text)+1)=p_uid::text||'/' and right(name,18)<>'/.blackcell-folder')
 ) from public.bc_os_private_objects where user_id=p_uid
 $function$;
notify pgrst, 'reload schema';
commit;
