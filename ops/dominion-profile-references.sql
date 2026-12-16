-- BLACKCELL Uniform Dominion: personal archive references (no public grants).
-- Install on BLACKCELL's private Supabase PostgreSQL instance only.
-- Does not alter existing media, social profiles, storage or permissions.
begin;
create table if not exists public.corp_dominion_profile_refs (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_id text not null check (char_length(media_id) between 1 and 160),
  kind text not null check (kind in ('saved','featured','album','viewed')),
  album_name text not null default '' check (char_length(album_name) <= 80),
  updated_at timestamptz not null default now(),
  primary key (user_id, media_id, kind, album_name),
  check ((kind = 'album' and char_length(btrim(album_name)) > 0) or (kind <> 'album' and album_name = ''))
);
alter table public.corp_dominion_profile_refs enable row level security;
revoke all on table public.corp_dominion_profile_refs from public, anon, authenticated;
grant select, insert, update, delete on table public.corp_dominion_profile_refs to authenticated;
drop policy if exists dominion_personal_refs on public.corp_dominion_profile_refs;
create policy dominion_personal_refs on public.corp_dominion_profile_refs
  for all to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.corp_access_members m
      where m.user_id = (select auth.uid()) and m.active = true
      and m.role in ('owner','employee') and m.clearance_level >= 1
      and m.access_scope is distinct from 'ledger_only'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.corp_access_members m
      where m.user_id = (select auth.uid()) and m.active = true
      and m.role in ('owner','employee') and m.clearance_level >= 1
      and m.access_scope is distinct from 'ledger_only'
    )
  );
create index if not exists corp_dominion_profile_refs_recent
  on public.corp_dominion_profile_refs(user_id, kind, updated_at desc);
notify pgrst, 'reload schema';
commit;
