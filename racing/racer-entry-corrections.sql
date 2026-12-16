-- Install on the private BLACKCELL database before deploying the updated edge function.
-- The existing race RPC is used under the same row locks as its normal write path.
BEGIN;
CREATE OR REPLACE FUNCTION public.blackcell_racer_correct_entry(
 p_hash text, p_action text, p_id uuid, p_person text,
 p_date date DEFAULT NULL, p_minutes integer DEFAULT NULL, p_break integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE v_owner uuid; v_payload jsonb; v_matches bigint; v_owned bigint;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('edit','delete') OR p_person IS NULL
 OR p_person NOT IN ('me','friend') OR p_id IS NULL OR p_hash IS NULL
 OR p_hash !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'Invalid correction';
 END IF;
 -- Match the lock ordering of the existing race RPC; ownership and mutation are atomic.
 SELECT l.user_id INTO v_owner FROM public.blackcell_work_guest_links l
 WHERE l.token_hash=p_hash FOR UPDATE OF l;
 IF v_owner IS NULL THEN RAISE EXCEPTION 'Entry not editable'; END IF;
 SELECT c.payload INTO v_payload FROM public.blackcell_work_challenge c
 WHERE c.user_id=v_owner FOR UPDATE OF c;
 SELECT count(*), count(*) FILTER (WHERE e->>'person'=p_person AND e->>'guest'='true')
 INTO v_matches,v_owned FROM jsonb_array_elements(coalesce(v_payload->'entries','[]'::jsonb)) e
 WHERE e->>'id'=p_id::text;
 IF v_matches<>1 OR v_owned<>1 THEN RAISE EXCEPTION 'Entry not editable'; END IF;
 RETURN public.blackcell_work_guest_access_v2(p_hash,p_action,p_date,p_minutes,p_break,p_id,p_person);
END;
$$;
REVOKE ALL ON FUNCTION public.blackcell_racer_correct_entry(text,text,uuid,text,date,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.blackcell_racer_correct_entry(text,text,uuid,text,date,integer,integer) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
