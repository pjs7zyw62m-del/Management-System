-- BLACKCELL Device Intelligence: staged, opt-in report inbox.
-- Install only on verified self-hosted staging database; not an automatic migration.
BEGIN;
CREATE TABLE public.corp_device_diagnostic_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL DEFAULT auth.uid(),
 client_report_id uuid NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 payload jsonb NOT NULL CHECK (
   jsonb_typeof(payload)='object' AND
   COALESCE(payload->>'schema' IN ('blackcell-device-diagnostics','blackcell-site-device-test'),false) AND
   (payload->>'schema'<>'blackcell-site-device-test' OR COALESCE(jsonb_typeof(payload->'reports')='array',false)) AND
   jsonb_typeof(payload->'device')='object' AND payload->>'version' IS NOT NULL AND
   octet_length(payload::text)<=262144
 ),
 UNIQUE(user_id,client_report_id)
);
ALTER TABLE public.corp_device_diagnostic_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.corp_device_diagnostic_reports FROM PUBLIC,anon,authenticated;
GRANT INSERT(client_report_id,payload) ON public.corp_device_diagnostic_reports TO authenticated;
GRANT SELECT ON public.corp_device_diagnostic_reports TO authenticated;
GRANT UPDATE(reviewed_at) ON public.corp_device_diagnostic_reports TO authenticated;
GRANT DELETE ON public.corp_device_diagnostic_reports TO authenticated;
CREATE INDEX corp_device_diagnostic_reports_received_idx ON public.corp_device_diagnostic_reports(received_at DESC);
CREATE INDEX corp_device_diagnostic_reports_unread_idx ON public.corp_device_diagnostic_reports(received_at DESC) WHERE reviewed_at IS NULL;
CREATE POLICY diagnostics_insert_own ON public.corp_device_diagnostic_reports FOR INSERT TO authenticated
 WITH CHECK (user_id=(SELECT auth.uid()) AND reviewed_at IS NULL AND EXISTS (
 SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active));
CREATE POLICY diagnostics_read ON public.corp_device_diagnostic_reports FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active AND (m.role='owner' OR corp_device_diagnostic_reports.user_id=m.user_id)));
CREATE POLICY diagnostics_owner_review ON public.corp_device_diagnostic_reports FOR UPDATE TO authenticated
 USING (EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active AND m.role='owner'))
 WITH CHECK (EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active AND m.role='owner'));
CREATE POLICY diagnostics_owner_delete ON public.corp_device_diagnostic_reports FOR DELETE TO authenticated
 USING (EXISTS (SELECT 1 FROM public.corp_access_members m WHERE m.user_id=(SELECT auth.uid()) AND m.active AND m.role='owner'));
-- Per-account quota; caller can read own rows under RLS. Serialize concurrent submissions.
CREATE FUNCTION public.corp_device_diagnostic_quota() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.user_id IS DISTINCT FROM (SELECT auth.uid()) THEN RAISE EXCEPTION 'diagnostic_owner_required'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.user_id::text,512));
 IF (SELECT count(*) FROM public.corp_device_diagnostic_reports r WHERE r.user_id=NEW.user_id AND r.received_at>now()-interval '1 day')>=10 THEN
   RAISE EXCEPTION 'diagnostic_daily_limit';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.corp_device_diagnostic_quota() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER corp_device_diagnostic_quota BEFORE INSERT ON public.corp_device_diagnostic_reports FOR EACH ROW EXECUTE FUNCTION public.corp_device_diagnostic_quota();
NOTIFY pgrst,'reload schema';
COMMIT;
