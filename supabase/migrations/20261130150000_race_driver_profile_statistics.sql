CREATE OR REPLACE FUNCTION public.blackcell_work_guest_access_v2(p_hash text, p_action text, p_date date DEFAULT NULL::date, p_minutes integer DEFAULT NULL::integer, p_break integer DEFAULT 0, p_id uuid DEFAULT NULL::uuid, p_person text DEFAULT 'friend'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare owner_id uuid; rec public.blackcell_work_challenge%rowtype; entries jsonb; found_entry jsonb; new_entry jsonb; guest_rows jsonb; my_total bigint; friend_total bigint; profiles jsonb; deadline constant timestamptz := timestamptz '2027-01-02 00:00:00-08'; today date := (clock_timestamp() at time zone 'America/Los_Angeles')::date;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid invitation'; end if;
 select l.user_id into owner_id from public.blackcell_work_guest_links l join public.corp_access_members m on m.user_id=l.user_id and m.active and coalesce(m.access_scope,'')<>'ledger_only' where l.token_hash=p_hash for update of l;
 if owner_id is null then raise exception 'Invalid or revoked invitation'; end if;
 select * into rec from public.blackcell_work_challenge where user_id=owner_id for update;
 entries:=coalesce(rec.payload->'entries','[]'::jsonb);
 if p_action not in ('view','add','edit','delete') or p_action is null then raise exception 'Invalid action'; end if;
 if p_action <> 'view' then
  if clock_timestamp()>=deadline then raise exception 'Competition is closed'; end if;
  if p_action in ('add','edit') and (p_person is null or p_person not in ('me','friend')) then raise exception 'Select a valid driver'; end if;
  if p_action in ('edit','delete') then
   select e into found_entry from jsonb_array_elements(entries) e where e->>'id'=p_id::text and e->>'person' in ('me','friend') and e->>'guest'='true';
   if found_entry is null then raise exception 'Entry not found or not editable'; end if;
   if p_action='edit' and p_person is distinct from found_entry->>'person' then raise exception 'Driver cannot be changed when editing'; end if;
   select coalesce(jsonb_agg(e),'[]'::jsonb) into entries from jsonb_array_elements(entries) e where e->>'id'<>p_id::text;
  end if;
  if p_action in ('add','edit') then
   if p_date is null or p_date>today or p_date>=date '2027-01-02' or p_date<date '2000-01-01' or p_minutes is null or p_minutes<1 or p_minutes>1440 or p_break is null or p_break<0 or p_minutes+p_break>1440 then raise exception 'Invalid work date or hours'; end if;
   if exists(select 1 from jsonb_array_elements(entries) e where e->>'person'=p_person and e->>'date'=p_date::text group by e->>'date' having sum(case when e->>'minutes' ~ '^[0-9]{1,4}$' then (e->>'minutes')::int else 0 end)+p_minutes>1440) then raise exception 'Daily hours cannot exceed 24'; end if;
   if p_action='add' and p_id is not null and exists(select 1 from jsonb_array_elements(entries) e where e->>'id'=p_id::text) then raise exception 'Entry already submitted; refresh'; end if;
   new_entry:=jsonb_build_object('id',coalesce(p_id,gen_random_uuid()),'person',p_person,'date',p_date,'minutes',p_minutes,'breakMinutes',p_break,'label','','sourceId',null,'guest',true);
   entries:=entries||jsonb_build_array(new_entry);
  end if;
  if jsonb_array_length(entries)>10000 then raise exception 'Record limit reached'; end if;
  insert into public.blackcell_work_challenge(user_id,revision,payload) values(owner_id,1,jsonb_set(coalesce(rec.payload,'{"friend":"Friend","entries":[]}'::jsonb),'{entries}',entries))
   on conflict(user_id) do update set revision=public.blackcell_work_challenge.revision+1,payload=excluded.payload
   where public.blackcell_work_challenge.revision=rec.revision;
  if not found then raise exception 'Competition changed; refresh and retry'; end if;
 end if;
 select coalesce(sum(case when e->>'person'='me' and e->>'minutes' ~ '^[0-9]{1,4}$' then (e->>'minutes')::int else 0 end),0),coalesce(sum(case when e->>'person'='friend' and e->>'minutes' ~ '^[0-9]{1,4}$' then (e->>'minutes')::int else 0 end),0) into my_total,friend_total from jsonb_array_elements(entries) e where e->>'date'<'2027-01-02';
 select coalesce(jsonb_agg(jsonb_build_object('id',e->>'id','person',e->>'person','date',e->>'date','minutes',e->'minutes','breakMinutes',coalesce(e->'breakMinutes','0'::jsonb),'editable',e->>'guest'='true') order by e->>'date' desc),'[]'::jsonb) into guest_rows from jsonb_array_elements(entries) e where (e->>'person'='friend' or (e->>'person'='me' and e->>'guest'='true')) and e->>'date'<'2027-01-02';
 select jsonb_object_agg(person,jsonb_build_object('entryCount',entry_count,'averageMinutes',average_minutes,'longestMinutes',longest_minutes)) into profiles from (
 select d.person,count(e.minutes) as entry_count,coalesce(avg(e.minutes),0) as average_minutes,coalesce(max(e.minutes),0) as longest_minutes
 from (values ('me'),('friend')) d(person) left join lateral (
 select case when x->>'minutes' ~ '^[0-9]{1,4}$' then (x->>'minutes')::int end as minutes
 from jsonb_array_elements(entries) x where x->>'person'=d.person and x->>'date'<'2027-01-02'
 ) e on true group by d.person
 ) stats;
 return jsonb_build_object('profiles',profiles,'friend',coalesce(rec.payload->>'friend','Friend'),'meMinutes',my_total,'friendMinutes',friend_total,'entries',guest_rows,'deadline',deadline,'closed',clock_timestamp()>=deadline,'today',today,'serverNow',clock_timestamp());
end $function$;
