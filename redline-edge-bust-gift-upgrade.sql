-- Explicit receiver-authorized BUST gift; no automatic or stop-related fee.
ALTER TABLE corp_private.redline_edge_runs ADD COLUMN IF NOT EXISTS bust_bonus_cents integer NOT NULL DEFAULT 0 CHECK (bust_bonus_cents IN (0,500));
CREATE OR REPLACE FUNCTION corp_private.redline_edge_timer_impl(p_room_id uuid, p_action text, p_run_id uuid, p_seconds integer, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); r public.corp_private_photo_rooms%rowtype;
 e corp_private.redline_edge_runs%rowtype;
 t timestamptz; session_key timestamptz; cursor_at timestamptz;
 ev record; remaining numeric:=0; viewing numeric:=0; elapsed numeric;
 photo_total integer:=0; rating_total integer:=0; trigger_total integer:=0; manual_total integer:=0;
 active_viewers integer:=0; found_run boolean;
begin
 if u is null or p_room_id is null or not coalesce((select corp_private.photo_ledger_verified()),false) then
  return jsonb_build_object('ok',false,'reason','verified_room_required');
 end if;
 if p_action is null or p_action not in ('status','invite','accept','stop','request','approve','decline','bust') then
  return jsonb_build_object('ok',false,'reason','invalid_action');
 end if;
 -- Serialize only this feature, not the paid timer or existing room writes.
 perform pg_advisory_xact_lock(hashtextextended('redline-edge:'||p_room_id::text,0));
 t:=clock_timestamp();
 select * into r from public.corp_private_photo_rooms where id=p_room_id and (owner_id=u or member_id=u);
 if not found then return jsonb_build_object('ok',false,'reason','room_not_authorized'); end if;
 session_key:=coalesce(r.current_session_started_at,r.created_at);
 select * into e from corp_private.redline_edge_runs where room_id=r.id and session_start=session_key order by created_at desc,id desc limit 1 for update;
 found_run:=found;
 if not r.active then
  if found_run and e.status<>'ended' then update corp_private.redline_edge_runs set status='ended',ended_at=t,request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id;end if;
  return jsonb_build_object('ok',true,'status','ended','server_now',t);
 end if;
 if found_run and e.status='invited' and e.created_at<t-interval '5 minutes' then
  update corp_private.redline_edge_runs set status='ended',ended_at=t where id=e.id returning * into e;
 end if;
 if found_run and e.request_id is not null and e.requested_at<t-interval '2 minutes' then
  update corp_private.redline_edge_runs set request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;
 end if;
 if p_action='invite' then
  if p_seconds is null or p_seconds not between 1 and 7200 then return jsonb_build_object('ok',false,'reason','invalid_initial_duration');end if;
  if found_run and e.status in ('invited','active') then return jsonb_build_object('ok',false,'reason','timer_already_open');end if;
  insert into corp_private.redline_edge_runs(room_id,session_start,proposer,status,base_seconds,created_at)
   values(r.id,session_key,u,'invited',p_seconds,t) returning * into e;
  found_run:=true;
 elsif p_action<>'status' then
  if not found_run or p_run_id is distinct from e.id then return jsonb_build_object('ok',false,'reason','timer_changed_refresh');end if;
  if p_action='stop' then
   -- Unconditional withdrawal for either verified participant, even at nonzero time.
   if e.status<>'ended' then update corp_private.redline_edge_runs set status='ended',ended_at=t,request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;end if;
  elsif p_action='bust' then
   -- Explicit receiver gift, not a stop fee. Serialize with payment/reset.
   if u is distinct from r.owner_id then return jsonb_build_object('ok',false,'reason','receiver_required');end if;
   perform 1 from public.corp_private_photo_rooms where id=r.id and owner_id=u and active and coalesce(current_session_started_at,created_at)=session_key for update;
   if not found then return jsonb_build_object('ok',false,'reason','room_changed');end if;
   if e.status='ended' and e.bust_bonus_cents=500 then
    null; -- Safe retry of the same recorded bonus.
   elsif e.status='active' then
    update corp_private.redline_edge_runs set status='ended',ended_at=t,bust_bonus_cents=500,request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;
   else return jsonb_build_object('ok',false,'reason','active_timer_required');end if;
  elsif p_action='accept' then
   if e.status<>'invited' or e.proposer=u then return jsonb_build_object('ok',false,'reason','other_participant_must_accept');end if;
   update corp_private.redline_edge_runs set status='active',started_at=t where id=e.id returning * into e;
  elsif e.status<>'active' then return jsonb_build_object('ok',false,'reason','active_timer_required');
  elsif p_action='request' then
   if e.request_id is not null or p_seconds is null or p_seconds not in (30,60,300) then return jsonb_build_object('ok',false,'reason','invalid_or_pending_extension');end if;
   update corp_private.redline_edge_runs set request_id=gen_random_uuid(),requester=u,requested_seconds=p_seconds,requested_at=t where id=e.id returning * into e;
  elsif p_action in ('approve','decline') then
   if e.request_id is null or p_request_id is distinct from e.request_id then return jsonb_build_object('ok',false,'reason','extension_changed_refresh');end if;
   if p_action='approve' then
    if e.requester=u then return jsonb_build_object('ok',false,'reason','other_participant_must_accept');end if;
    insert into corp_private.redline_edge_awards values(e.id,'manual',e.request_id::text,t,e.requested_seconds) on conflict do nothing;
   end if;
   update corp_private.redline_edge_runs set request_id=null,requester=null,requested_seconds=null,requested_at=null where id=e.id returning * into e;
  end if;
 end if;
 if not found_run then return jsonb_build_object('ok',true,'status','idle','server_now',t);end if;
 if e.status='active' then
  -- Collect only persisted, room-scoped events after mutual consent. Each award
  -- is immutable. Repeated polling cannot award a submission or trigger twice.
  insert into corp_private.redline_edge_awards
   select e.id,'photo',p.id::text,p.created_at,30 from public.corp_private_photo_entries p
   where p.room_id=r.id and p.uploaded_by=r.member_id and p.created_at>=e.started_at and p.created_at<=t on conflict do nothing;
  -- A photo can earn 15s at 4 stars and a further 15s at 5 stars, never more
  -- than 30s per submission, even if its rating is edited.
  insert into corp_private.redline_edge_awards
   select e.id,'rating',p.id::text||':'||v.level::text,g.rated_at,15
   from public.corp_redline_photo_ratings g join public.corp_private_photo_entries p on p.id=g.photo_id
   cross join (values(4),(5)) v(level)
   where p.room_id=r.id and p.uploaded_by=r.member_id and g.stars>=v.level and g.rated_at>=e.started_at and g.rated_at<=t on conflict do nothing;
  insert into corp_private.redline_edge_awards
   select e.id,'trigger',h.id::text,h.recorded_at,30 from corp_private.redline_trigger_hits h
   where h.room_id=r.id and h.recorded_at>=e.started_at and h.recorded_at<=t on conflict do nothing;
  -- Replay the authoritative timeline. Count down only outside viewing.
  -- Paid viewing is clipped to consent and the existing 45-second heartbeat lease.
  -- Interval replay avoids counting the same running timer again on stop.
  remaining:=e.base_seconds;cursor_at:=e.started_at;
  for ev in
   with intervals as (
    select greatest(p.started_at,e.started_at) as lo,
     least(t,coalesce(p.stopped_at,p.heartbeat_at+interval '45 seconds')) as hi,
     p.stopped_at is null and p.heartbeat_at+interval '45 seconds'>t as live
    from public.corp_private_photo_timers p
    where p.room_id=r.id and p.started_at<=t and coalesce(p.stopped_at,p.heartbeat_at+interval '45 seconds')>e.started_at
   ), events as (
    select a.event_at at_time,0 as delta,a.seconds as add_seconds,1 as priority from corp_private.redline_edge_awards a where a.run_id=e.id
    union all select lo,1,0,0 from intervals where hi>lo or (live and hi=lo)
    union all select hi,-1,0,2 from intervals where hi>lo and not live
   )
   select * from events where at_time>=e.started_at and at_time<=t order by at_time,priority
  loop
   elapsed:=greatest(0,extract(epoch from ev.at_time-cursor_at));
   if active_viewers>0 then remaining:=remaining+elapsed;viewing:=viewing+elapsed;
   else remaining:=greatest(0,remaining-elapsed);end if;
   remaining:=remaining+ev.add_seconds;active_viewers:=greatest(0,active_viewers+ev.delta);cursor_at:=ev.at_time;
  end loop;
  elapsed:=greatest(0,extract(epoch from t-cursor_at));
  if active_viewers>0 then remaining:=remaining+elapsed;viewing:=viewing+elapsed;
  else remaining:=greatest(0,remaining-elapsed);end if;
  select coalesce(sum(seconds) filter(where kind='photo'),0),coalesce(sum(seconds) filter(where kind='rating'),0),coalesce(sum(seconds) filter(where kind='trigger'),0),coalesce(sum(seconds) filter(where kind='manual'),0)
   into photo_total,rating_total,trigger_total,manual_total from corp_private.redline_edge_awards where run_id=e.id;
 end if;
 return jsonb_build_object('ok',true,'status',e.status,'run_id',e.id,'proposer',e.proposer,'base_seconds',e.base_seconds,
  'server_now',t,'bust_bonus_cents',e.bust_bonus_cents,'ended_at',e.ended_at,'remaining_seconds',remaining,'photo_active',active_viewers>0,
  'request_id',e.request_id,'requester',e.requester,'requested_seconds',e.requested_seconds,
  'total_added_seconds',photo_total+rating_total+trigger_total+manual_total+viewing,
  'breakdown',jsonb_build_object('photo',photo_total,'rating',rating_total,'trigger',trigger_total,'manual',manual_total,'viewing',viewing));
end;
$function$;
CREATE OR REPLACE FUNCTION public.corp_redline_room_payment_status_without_triggers(p_room_id uuid, p_archive boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_base jsonb;
 v_award_status jsonb;
 v_room public.corp_private_photo_rooms%ROWTYPE;
 v_bonus_all numeric:=0;
 v_edge_all numeric:=0;
 v_edge_history jsonb:='[]'::jsonb;
 v_bonus_paid numeric:=0;
 v_bonus_unpaid numeric:=0;
 v_legacy_photo_unpaid numeric:=0;
 v_legacy_timer_unpaid numeric:=0;
 v_credits numeric:=0;
 v_bonus_credit numeric:=0;
 v_bonus_remaining numeric:=0;
 v_total numeric:=0;
 v_paid numeric:=0;
 v_remaining numeric:=0;
BEGIN
 v_base:=public.corp_redline_room_payment_status_without_bonuses(p_room_id,p_archive);
 IF v_base->>'ok' IS DISTINCT FROM 'true' THEN RETURN v_base; END IF;
 SELECT * INTO v_room FROM public.corp_private_photo_rooms WHERE id=p_room_id;
 -- Only a verified participant in an active current room can create awards.
 -- Status in archive mode is strictly read-only.
 IF NOT p_archive AND v_room.active THEN
  v_award_status:=public.corp_redline_repeat_bonus_status(p_room_id);
  IF v_award_status->>'ok' IS DISTINCT FROM 'true' THEN
   RETURN v_award_status;
  END IF;
 END IF;
 SELECT coalesce(sum(b.bonus_cents),0),
        coalesce(sum(b.bonus_cents) FILTER (WHERE b.settled_at IS NOT NULL),0)
 INTO v_bonus_all,v_bonus_paid
 FROM corp_private.redline_repeat_photo_bonuses b
 WHERE b.room_id=p_room_id AND (
  (NOT p_archive AND (v_room.current_session_started_at IS NULL
                      OR b.earned_at>=v_room.current_session_started_at))
  OR (p_archive AND v_room.current_session_started_at IS NOT NULL
      AND b.earned_at<v_room.current_session_started_at)
 );
 -- Explicit gifts use the existing bonus payment allocation, not photo rows.
 SELECT coalesce(sum(e.bust_bonus_cents),0) INTO v_edge_all
 FROM corp_private.redline_edge_runs e
 WHERE e.room_id=p_room_id AND e.bust_bonus_cents=500
 AND ((NOT p_archive AND e.session_start=coalesce(v_room.current_session_started_at,v_room.created_at))
 OR (p_archive AND e.session_start<coalesce(v_room.current_session_started_at,v_room.created_at)));
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) INTO v_edge_history
 FROM (SELECT e.id as run_id,e.ended_at as created_at,e.bust_bonus_cents as amount_cents
 FROM corp_private.redline_edge_runs e WHERE e.room_id=p_room_id AND e.bust_bonus_cents=500
 AND ((NOT p_archive AND e.session_start=coalesce(v_room.current_session_started_at,v_room.created_at))
 OR (p_archive AND e.session_start<coalesce(v_room.current_session_started_at,v_room.created_at)))
 ORDER BY e.ended_at DESC,e.id DESC LIMIT 100) x;
 v_bonus_all:=v_bonus_all+v_edge_all;
 v_bonus_unpaid:=v_bonus_all-v_bonus_paid;

 -- The original ledger allocates room-level credits to unsettled photo
 -- prices before uncredited timers. Only surplus can pay a repeat bonus.
 SELECT coalesce(sum(e.amount_cents),0) INTO v_legacy_photo_unpaid
 FROM public.corp_private_photo_entries e
 LEFT JOIN public.corp_private_photo_timers t
   ON t.id=e.auto_timer_session_id AND t.room_id=e.room_id
 WHERE e.room_id=p_room_id AND e.decision_status='accepted' AND e.amount_cents>0
   AND e.settled_at IS NULL AND t.settled_at IS NULL
   AND ((NOT p_archive AND (v_room.current_session_started_at IS NULL
          OR e.created_at>=v_room.current_session_started_at))
      OR (p_archive AND v_room.current_session_started_at IS NOT NULL
          AND e.created_at<v_room.current_session_started_at));

 SELECT coalesce(sum(t.earned_cents),0) INTO v_legacy_timer_unpaid
 FROM public.corp_private_photo_timers t
 WHERE t.room_id=p_room_id AND t.stopped_at IS NOT NULL AND t.earned_cents>0
   AND t.settled_at IS NULL
   AND ((NOT p_archive AND (v_room.current_session_started_at IS NULL
          OR t.started_at>=v_room.current_session_started_at))
      OR (p_archive AND v_room.current_session_started_at IS NOT NULL
          AND t.started_at<v_room.current_session_started_at))
   AND NOT EXISTS (
     SELECT 1 FROM public.corp_private_photo_entries e
     WHERE e.room_id=p_room_id AND e.auto_timer_session_id=t.id
       AND e.decision_status='accepted' AND e.amount_cents>0
   );
 v_credits:=coalesce((v_base->>'payment_credit_cents')::numeric,0);
 v_bonus_credit:=least(v_bonus_unpaid,
      greatest(v_credits-v_legacy_photo_unpaid-v_legacy_timer_unpaid,0));
 v_bonus_remaining:=greatest(v_bonus_unpaid-v_bonus_credit,0);
 v_total:=(v_base->>'assigned_cents')::numeric+v_bonus_all;
 v_paid:=least(v_total,(v_base->>'paid_cents')::numeric+v_bonus_paid+v_bonus_credit);
 v_remaining:=(v_base->>'remaining_cents')::numeric+v_bonus_remaining;
 RETURN v_base||jsonb_build_object(
   'assigned_cents',v_total,
   'paid_cents',v_paid,
   'remaining_cents',v_remaining,
   'bonus_assigned_cents',v_bonus_all,
   'edge_bust_bonus_cents',v_edge_all,
   'edge_bust_bonus_history',v_edge_history,
   'bonus_paid_cents',v_bonus_paid+v_bonus_credit,
   'bonus_owed_cents',v_bonus_remaining,
   'bonus_payment_credit_cents',v_bonus_credit
 );
END $function$;
notify pgrst,'reload schema';
