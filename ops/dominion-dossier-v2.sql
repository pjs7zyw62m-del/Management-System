-- Fresh native Uniform Dominion dossier. No legacy social data imported.
-- Apply only to BLACKCELL's private production Supabase database.
begin;
create table if not exists public.corp_dominion_dossiers_v2 (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check(char_length(display_name)<=100),
 bio text not null default '' check(char_length(bio)<=600),
 location text not null default '' check(char_length(location)<=100),
 avatar_jpeg text not null default '' check(char_length(avatar_jpeg)<=250000 and (avatar_jpeg='' or avatar_jpeg ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
 updated_at timestamptz not null default now()
);
create table if not exists public.corp_dominion_dossier_refs_v2 (
 user_id uuid not null references auth.users(id) on delete cascade,
 media_id text not null check(char_length(media_id) between 1 and 160),
 collection_name text not null default '' check(char_length(collection_name)<=80),
 updated_at timestamptz not null default now(),
 primary key(user_id,media_id,collection_name)
);
alter table public.corp_dominion_dossiers_v2 enable row level security;
alter table public.corp_dominion_dossier_refs_v2 enable row level security;
revoke all on public.corp_dominion_dossiers_v2,public.corp_dominion_dossier_refs_v2 from public,anon,authenticated;
grant select,insert,update,delete on public.corp_dominion_dossiers_v2,public.corp_dominion_dossier_refs_v2 to authenticated;
drop policy if exists dossier_owner on public.corp_dominion_dossiers_v2;
create policy dossier_owner on public.corp_dominion_dossiers_v2 for all to authenticated
 using ((select auth.uid())=user_id and exists(select 1 from public.corp_access_members m where m.user_id=(select auth.uid()) and m.active=true and m.role in ('owner','employee') and m.clearance_level>=1 and m.access_scope is distinct from 'ledger_only'))
 with check ((select auth.uid())=user_id and exists(select 1 from public.corp_access_members m where m.user_id=(select auth.uid()) and m.active=true and m.role in ('owner','employee') and m.clearance_level>=1 and m.access_scope is distinct from 'ledger_only'));
drop policy if exists dossier_refs_owner on public.corp_dominion_dossier_refs_v2;
create policy dossier_refs_owner on public.corp_dominion_dossier_refs_v2 for all to authenticated
 using ((select auth.uid())=user_id and exists(select 1 from public.corp_access_members m where m.user_id=(select auth.uid()) and m.active=true and m.role in ('owner','employee') and m.clearance_level>=1 and m.access_scope is distinct from 'ledger_only'))
 with check ((select auth.uid())=user_id and exists(select 1 from public.corp_access_members m where m.user_id=(select auth.uid()) and m.active=true and m.role in ('owner','employee') and m.clearance_level>=1 and m.access_scope is distinct from 'ledger_only'));
notify pgrst,'reload schema';
commit;
