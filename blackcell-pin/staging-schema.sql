-- BLACKCELL PIN: staging-only database foundation for self-hosted PostgreSQL.
-- Do not apply to production until the authenticated media gateway and retention
-- integration have been reviewed and tested. No dependency on a REDLINE room.
begin;
create schema if not exists bc_pin;
revoke all on schema bc_pin from public, anon, authenticated;
grant usage on schema bc_pin to service_role;

create table bc_pin.boards (
 id uuid primary key default gen_random_uuid(),
 creator_id uuid not null references auth.users(id) on delete restrict,
 invited_id uuid not null references auth.users(id) on delete restrict,
 title text not null check (char_length(btrim(title)) between 1 and 100),
 status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
 created_at timestamptz not null default now(),
 accepted_at timestamptz,
 check (creator_id <> invited_id),
 check ((status <> 'accepted') or accepted_at is not null)
);
create index pin_boards_creator on bc_pin.boards(creator_id,created_at desc);
create index pin_boards_invited on bc_pin.boards(invited_id,created_at desc);

-- The gateway assigns this ID after validating ownership, MIME and retention.
-- This is NOT a client-writable private-drive object ID or Bunny storage path.
create table bc_pin.assets (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete restrict,
 storage_object_id uuid not null unique,
 name text not null check (char_length(name) between 1 and 180),
 mime text not null check (mime in ('image/jpeg','image/png','image/webp','image/heic','image/heif')),
 bytes bigint not null check (bytes between 1 and 12582912),
 created_at timestamptz not null default now()
);
create table bc_pin.pins (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references bc_pin.boards(id) on delete restrict,
 asset_id uuid not null references bc_pin.assets(id) on delete restrict,
 added_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 unique(board_id,asset_id)
);
create index pin_board_page on bc_pin.pins(board_id,created_at desc,id desc);
create table bc_pin.favorites (
 pin_id uuid not null references bc_pin.pins(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete restrict,
 primary key(pin_id,user_id)
);
-- Deliberately not a foreign key into disposable REDLINE rooms or entries.
-- Record only after an existing REDLINE delivery has been confirmed server-side.
create table bc_pin.deliveries (
 id uuid primary key default gen_random_uuid(),
 pin_id uuid not null references bc_pin.pins(id) on delete restrict,
 sender_id uuid not null references auth.users(id) on delete restrict,
 room_id uuid not null,
 redline_entry_id uuid not null unique,
 request_id uuid not null,
 sent_at timestamptz not null default now(),
 unique(sender_id,request_id)
);
create index pin_delivery_lookup on bc_pin.deliveries(pin_id,sent_at desc);
alter table bc_pin.boards enable row level security;
alter table bc_pin.assets enable row level security;
alter table bc_pin.pins enable row level security;
alter table bc_pin.favorites enable row level security;
alter table bc_pin.deliveries enable row level security;
revoke all on all tables in schema bc_pin from public, anon, authenticated;
grant select,insert,update,delete on all tables in schema bc_pin to service_role;

-- All functions below are service-only, security invoker. The authenticated
-- gateway must derive actor from a verified session, never from request JSON.
create function bc_pin.active_member(actor uuid) returns boolean
language sql stable security invoker set search_path = ''
as $$
 select actor is not null and exists (
   select 1 from public.corp_access_members m
   where m.user_id=actor and m.active is true
   and (m.role='owner' or (m.role='employee' and m.password_activated_at is not null))
 )
$$;
create function bc_pin.can_read(actor uuid, board uuid) returns boolean
language sql stable security invoker set search_path = ''
as $$
 select bc_pin.active_member(actor) and exists (
  select 1 from bc_pin.boards b
  where b.id=board and b.status='accepted'
    and actor in (b.creator_id,b.invited_id)
    and bc_pin.active_member(b.creator_id) and bc_pin.active_member(b.invited_id)
 )
$$;
create function bc_pin.invite(actor uuid, peer uuid, board_title text) returns uuid
language plpgsql security invoker set search_path = ''
as $$
 declare board uuid;
 begin
  if not bc_pin.active_member(actor) or not bc_pin.active_member(peer) or actor=peer then
   raise exception 'PIN invitation denied' using errcode='42501';
  end if;
  insert into bc_pin.boards(creator_id,invited_id,title)
  values(actor,peer,btrim(board_title)) returning id into board;
  return board;
 end
$$;
create function bc_pin.respond(actor uuid, board uuid, accept boolean) returns boolean
language plpgsql security invoker set search_path = ''
as $$
 begin
  if not bc_pin.active_member(actor) or accept is null then
   raise exception 'PIN invitation denied' using errcode='42501';
  end if;
  update bc_pin.boards b set status=case when accept then 'accepted' else 'declined' end,
    accepted_at=case when accept then now() else null end
  where b.id=board and b.invited_id=actor and b.status='pending'
    and bc_pin.active_member(b.creator_id);
  return found;
 end
$$;
create function bc_pin.revoke_board(actor uuid, board uuid) returns boolean
language plpgsql security invoker set search_path = ''
as $$
 begin
  if not bc_pin.active_member(actor) then raise exception 'PIN access denied' using errcode='42501'; end if;
  update bc_pin.boards b set status='revoked'
    where b.id=board and actor in (b.creator_id,b.invited_id)
      and b.status in ('pending','accepted');
  return found;
 end
$$;
create function bc_pin.add_pin(actor uuid, board uuid, asset uuid) returns uuid
language plpgsql security invoker set search_path = ''
as $$
 declare pin uuid;
 begin
  -- Lock the board to serialize against invitation revocation.
  perform 1 from bc_pin.boards b where b.id=board for update;
  if not bc_pin.can_read(actor,board) or not exists(
    select 1 from bc_pin.assets a where a.id=asset and a.owner_id=actor
  ) then raise exception 'PIN access denied' using errcode='42501'; end if;
  insert into bc_pin.pins(board_id,asset_id,added_by) values(board,asset,actor)
    on conflict(board_id,asset_id) do nothing returning id into pin;
  if pin is null then
   select p.id into pin from bc_pin.pins p where p.board_id=board and p.asset_id=asset;
  end if;
  return pin;
 end
$$;
revoke all on all functions in schema bc_pin from public, anon, authenticated;
grant execute on all functions in schema bc_pin to service_role;
commit;
