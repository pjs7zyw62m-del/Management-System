-- Staging only; install after device-diagnostics-report-inbox-install.sql.
BEGIN;
CREATE TABLE public.corp_device_diagnostic_status (
 user_id uuid PRIMARY KEY DEFAULT auth.uid(),
 test_id uuid NOT NULL,
 phase text NOT NULL CHECK (phase IN ('opened','ready','starting','running','finished','submitting','submitted','error','canceled')),
 app text NOT NULL CHECK (app IN ('diagnostics','os','redline','imessage','browser','other')),
 error_code text CHECK (error_code IN ('recorder_unavailable','startup_failed','storage_failed','report_unavailable','submission_failed','connection_lost','app_recorder_failed')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.corp_device_diagnostic_status ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.corp_device_diagnostic_status FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.corp_device_diagnostic_status TO authenticated;
GRANT INSERT(user_id,test_id,phase,app,error_code) ON public.corp_device_diagnostic_status TO authenticated;
GRANT UPDATE(test_id,phase,app,error_code) ON public.corp_device_diagnostic_status TO authenticated;
CREATE POLICY diag_status_read ON public.corp_device_diagnostic_status FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active AND (m.role='owner' OR m.user_id=corp_device_diagnostic_status.user_id)));
CREATE POLICY diag_status_insert ON public.corp_device_diagnostic_status FOR INSERT TO authenticated
 WITH CHECK (user_id=(SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active));
CREATE POLICY diag_status_update ON public.corp_device_diagnostic_status FOR UPDATE TO authenticated
 USING (user_id=(SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active))
 WITH CHECK (user_id=(SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active));
CREATE FUNCTION public.corp_device_diagnostic_status_clock() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.user_id IS DISTINCT FROM (SELECT auth.uid()) THEN RAISE EXCEPTION 'diagnostic_owner_required'; END IF;
 IF TG_OP='UPDATE' THEN
  -- A late heartbeat must not replace a terminal or error status for this test.
  IF OLD.test_id=NEW.test_id AND OLD.phase IN ('finished','submitting','submitted','error','canceled') AND NEW.phase IN ('opened','ready','starting','running') THEN RETURN NULL; END IF;
  IF OLD.test_id=NEW.test_id AND OLD.phase='submitted' AND NEW.phase<>'submitted' THEN RETURN NULL; END IF;
  NEW.started_at=CASE WHEN OLD.test_id=NEW.test_id THEN OLD.started_at ELSE now() END;
  IF OLD.test_id=NEW.test_id AND OLD.phase=NEW.phase AND OLD.app=NEW.app AND OLD.error_code IS NOT DISTINCT FROM NEW.error_code AND OLD.updated_at>now()-interval '15 seconds' THEN RETURN NULL; END IF;
 END IF;
 NEW.updated_at=now();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.corp_device_diagnostic_status_clock() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER diag_status_clock BEFORE INSERT OR UPDATE ON public.corp_device_diagnostic_status FOR EACH ROW EXECUTE FUNCTION public.corp_device_diagnostic_status_clock();
NOTIFY pgrst,'reload schema';
COMMIT;