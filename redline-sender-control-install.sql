-- Sender Control Mode, phase 1. Explicit consent and capped photo prices.
-- Paid sender-started timers intentionally NOT enabled until hard expiry and
-- every existing settlement/heartbeat/stop path are integrated and tested.
create table if not exists corp_private.redline_sender_control_runs(
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.corp_private_photo_rooms(id) on delete cascade,
 session_start timestamptz not null,
 status text not null check(status in ('invited','active','ended')),
 budget_cents integer not null check(budget_cents between 1 and 100000),
 spent_cents integer not null default 0 check(spent_cents>=0 and spent_cents<=budget_cents),
 created_at timestamptz not null default clock_timestamp(),
 activated_at timestamptz,expires_at timestamptz,ended_at timestamptz,
 extension_id uuid,extension_by uuid,extension_seconds integer check(extension_seconds in (60,300,600)),
 extension_at timestamptz
);
create unique index if not exists redline_sender_control_one_open on corp_private.redline_sender_control_runs(room_id,session_start) where status in ('invited','active');
create table if not exists corp_private.redline_sender_control_prices(
 id uuid primary key default gen_random_uuid(),
 run_id uuid not null references corp_private.redline_sender_control_runs(id) on delete cascade,
 photo_id uuid not null references public.corp_private_photo_entries(id) on delete cascade,
 amount_cents integer not null check(amount_cents between 0 and 100000),
 status text not null check(status in ('pending','approved','declined')),
 created_at timestamptz not null default clock_timestamp(),
 decided_at timestamptz,
 unique(run_id,photo_id)
);
alter table corp_private.redline_sender_control_runs enable row level security;
alter table corp_private.redline_sender_control_prices enable row level security;
revoke all on corp_private.redline_sender_control_runs,corp_private.redline_sender_control_prices from public,anon,authenticated;
create or replace function corp_private.redline_sender_control_impl(p_room uuid,p_action text,p_run uuid,p_photo uuid,p_value integer,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid();r public.corp_private_photo_rooms%rowtype;m corp_private.redline_sender_control_runs%rowtype;
 q corp_private.redline_sender_control_prices%rowtype;
 f public.corp_private_photo_entries%rowtype;
 t timestamptz;sk timestamptz;owner boolean;has_run boolean;amount integer;
 pending jsonb:='[]'::jsonb;photos jsonb:='[]'::jsonb;
begin
 if u is null or p_room is null or not coalesce((select corp_private.photo_ledger_verified()),false) then
  return jsonb_build_object('ok',false,'reason','verified_room_required');end if;
 if p_action is null or p_action not in ('status','invite','accept','stop','extend','approve_extension','decline_extension','price','approve_price','decline_price') then
  return jsonb_build_object('ok',false,'reason','invalid_action');end if;
 select * into r from public.corp_private_photo_rooms where id=p_room and (owner_id=u or member_id=u) for update;
 if not found then return jsonb_build_object('ok',false,'reason','room_not_authorized');end if;
 owner:=r.owner_id=u;sk:=coalesce(r.current_session_started_at,r.created_at);t:=clock_timestamp();
 select * into m from corp_private.redline_sender_control_runs where room_id=r.id and session_start=sk order by created_at desc,id desc limit 1 for update;
 has_run:=found;
 if has_run and ((m.status='invited' and m.created_at<=t-interval '2 minutes') or (m.status='active' and m.expires_at<=t) or not r.active) then
  update corp_private.redline_sender_control_runs set status='ended',ended_at=coalesce(ended_at,least(t,coalesce(expires_at,t))),extension_id=null,extension_by=null,extension_seconds=null,extension_at=null where id=m.id returning * into m;
 end if;
 if has_run and m.status='ended' then
  update corp_private.redline_sender_control_prices set status='declined',decided_at=t where run_id=m.id and status='pending';
 end if;
 if not r.active then return jsonb_build_object('ok',true,'status','ended','server_now',t);end if;
 if p_action='invite' then
  if not owner or p_value is null or p_value not between 1 and 100000 then return jsonb_build_object('ok',false,'reason','receiver_budget_required');end if;
  if has_run and m.status in ('invited','active') then return jsonb_build_object('ok',false,'reason','mode_already_open');end if;
  insert into corp_private.redline_sender_control_runs(room_id,session_start,status,budget_cents,created_at)
   values(r.id,sk,'invited',p_value,t) returning * into m;has_run:=true;
 elsif p_action<>'status' then
  if not has_run or p_run is distinct from m.id then return jsonb_build_object('ok',false,'reason','mode_changed_refresh');end if;
  if p_action='stop' then
   if m.status<>'ended' then
    update corp_private.redline_sender_control_runs set status='ended',ended_at=t,extension_id=null,extension_by=null,extension_seconds=null,extension_at=null where id=m.id returning * into m;
    update corp_private.redline_sender_control_prices set status='declined',decided_at=t where run_id=m.id and status='pending';
   end if;
  elsif p_action='accept' then
   if owner or m.status<>'invited' then return jsonb_build_object('ok',false,'reason','sender_confirmation_required');end if;
   update corp_private.redline_sender_control_runs set status='active',activated_at=t,expires_at=t+interval '5 minutes' where id=m.id returning * into m;
  elsif m.status<>'active' then return jsonb_build_object('ok',false,'reason','active_mode_required');
  elsif p_action='extend' then
   if m.extension_id is not null or p_value is null or p_value not in (60,300,600) or m.expires_at+make_interval(secs=>p_value)>m.activated_at+interval '30 minutes' then return jsonb_build_object('ok',false,'reason','extension_unavailable');end if;
   update corp_private.redline_sender_control_runs set extension_id=gen_random_uuid(),extension_by=u,extension_seconds=p_value,extension_at=t where id=m.id returning * into m;
  elsif p_action in ('approve_extension','decline_extension') then
   if m.extension_id is null or p_request is distinct from m.extension_id then return jsonb_build_object('ok',false,'reason','extension_changed');end if;
   if p_action='approve_extension' and m.extension_by=u then return jsonb_build_object('ok',false,'reason','other_participant_must_approve');end if;
   update corp_private.redline_sender_control_runs set expires_at=case when p_action='approve_extension' then expires_at+make_interval(secs=>extension_seconds) else expires_at end,extension_id=null,extension_by=null,extension_seconds=null,extension_at=null where id=m.id returning * into m;
  elsif p_action in ('price','approve_price','decline_price') then
   if p_action='price' then
    if owner or p_value is null or p_value not between 0 and 100000 then return jsonb_build_object('ok',false,'reason','sender_valid_price_required');end if;
    amount:=p_value;
   else
    if not owner then return jsonb_build_object('ok',false,'reason','receiver_required');end if;
    select * into q from corp_private.redline_sender_control_prices where id=p_request and run_id=m.id and status='pending' for update;
    if not found then return jsonb_build_object('ok',false,'reason','price_request_changed');end if;
    if p_action='decline_price' then
     update corp_private.redline_sender_control_prices set status='declined',decided_at=t where id=q.id;
    end if;
    amount:=q.amount_cents;p_photo:=q.photo_id;
   end if;
   if p_action<>'decline_price' then
    if amount>m.budget_cents-m.spent_cents then return jsonb_build_object('ok',false,'reason','agreed_budget_exceeded');end if;
    select * into f from public.corp_private_photo_entries where id=p_photo and room_id=r.id and uploaded_by=r.member_id and (r.current_session_started_at is null or created_at>=r.current_session_started_at) and decision_status='pending' and amount_cents is null for update;
    if not found or exists(select 1 from corp_private.redline_photo_removals where photo_id=p_photo) or exists(select 1 from public.corp_private_photo_timers where photo_id=p_photo and stopped_at is null) then return jsonb_build_object('ok',false,'reason','photo_unavailable_for_pricing');end if;
    if p_action='price' then
     if exists(select 1 from corp_private.redline_sender_control_prices where run_id=m.id and photo_id=p_photo) then return jsonb_build_object('ok',false,'reason','price_already_submitted');end if;
     insert into corp_private.redline_sender_control_prices(run_id,photo_id,amount_cents,status) values(m.id,p_photo,amount,'pending') returning * into q;
    end if;
    if amount<=50 or p_action='approve_price' then
     update public.corp_private_photo_entries set decision_status='accepted',amount_cents=amount where id=f.id and decision_status='pending';
     if not found then raise exception 'Photo changed before approval';end if;
     update corp_private.redline_sender_control_prices set status='approved',decided_at=t where id=q.id;
     update corp_private.redline_sender_control_runs set spent_cents=spent_cents+amount where id=m.id returning * into m;
    end if;
   end if;
  end if;
 end if;
 if not has_run then return jsonb_build_object('ok',true,'status','idle','server_now',t);end if;
 if m.status='active' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]'::jsonb) into pending from (
   select z.id,z.photo_id,z.amount_cents,z.created_at from corp_private.redline_sender_control_prices z
   join public.corp_private_photo_entries e on e.id=z.photo_id and e.room_id=r.id and e.uploaded_by=r.member_id
   where z.run_id=m.id and z.status='pending' and e.decision_status='pending' and e.amount_cents is null
    and (r.current_session_started_at is null or e.created_at>=r.current_session_started_at)
    and not exists(select 1 from corp_private.redline_photo_removals rm where rm.photo_id=e.id)
    and not exists(select 1 from public.corp_private_photo_timers tt where tt.photo_id=e.id and tt.stopped_at is null)
   order by z.created_at,z.id limit 100
  ) x;
  -- Both verified participants receive the same current-session pricing queue.
   select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) into photos from (
    select e.id,e.created_at from public.corp_private_photo_entries e where e.room_id=r.id and e.uploaded_by=r.member_id and (r.current_session_started_at is null or e.created_at>=r.current_session_started_at) and e.decision_status='pending' and e.amount_cents is null
     and not exists(select 1 from corp_private.redline_sender_control_prices z where z.run_id=m.id and z.photo_id=e.id)
     and not exists(select 1 from corp_private.redline_photo_removals z where z.photo_id=e.id)
     and not exists(select 1 from public.corp_private_photo_timers z where z.photo_id=e.id and z.stopped_at is null)
    order by e.created_at,e.id limit 100
   ) x;
 end if;
 return jsonb_build_object('ok',true,'status',m.status,'run_id',m.id,'server_now',t,'expires_at',m.expires_at,'budget_cents',m.budget_cents,'spent_cents',m.spent_cents,'extension_id',m.extension_id,'extension_by',m.extension_by,'extension_seconds',m.extension_seconds,'pending_prices',pending,'photos',photos,'sender_paid_timers_enabled',false);
end;
$fn$;
revoke all on function corp_private.redline_sender_control_impl(uuid,text,uuid,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function corp_private.redline_sender_control_impl(uuid,text,uuid,uuid,integer,uuid) to authenticated;
create or replace function public.corp_redline_sender_control(p_room uuid,p_action text default 'status',p_run uuid default null,p_photo uuid default null,p_value integer default null,p_request uuid default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select corp_private.redline_sender_control_impl(p_room,p_action,p_run,p_photo,p_value,p_request);
$fn$;
revoke all on function public.corp_redline_sender_control(uuid,text,uuid,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.corp_redline_sender_control(uuid,text,uuid,uuid,integer,uuid) to authenticated;
notify pgrst,'reload schema';
