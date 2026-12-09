-- Read-only migration preflight. Run through a trusted database management connection.
-- Output contains schema metadata and aggregate counts only. Never export secrets into Git.
BEGIN READ ONLY;
SELECT n.nspname AS schema_name,
       count(*) FILTER (WHERE c.relkind IN ('r','p')) AS tables,
       count(*) FILTER (WHERE c.relkind IN ('v','m')) AS views
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','auth','storage','realtime')
GROUP BY n.nspname ORDER BY n.nspname;
SELECT c.relname AS table_name, greatest(0,c.reltuples)::bigint AS estimated_rows,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname;
SELECT count(*) AS account_count FROM auth.users;
SELECT count(*) AS membership_count FROM public.corp_access_members;
SELECT count(*) AS legacy_object_count FROM storage.objects;
SELECT count(*) AS public_functions FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind IN ('f','p');
SELECT count(*) AS public_policies FROM pg_policies WHERE schemaname='public';
SELECT count(*) AS public_triggers FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal;
SELECT extname, extversion FROM pg_extension ORDER BY extname;
ROLLBACK;
