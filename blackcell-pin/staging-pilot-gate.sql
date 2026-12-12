-- Default-off pilot. Only a server administrator can enable explicitly selected accounts.
begin;
create table bc_pin.pilot_accounts(
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false
);
alter table bc_pin.pilot_accounts enable row level security;
revoke all on bc_pin.pilot_accounts from public,anon,authenticated,service_role;
grant select on bc_pin.pilot_accounts to service_role;
create function public.bc_pin_pilot_enabled(p_actor uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select bc_pin.active_member(p_actor) and exists(
 select 1 from bc_pin.pilot_accounts p where p.user_id=p_actor and p.enabled is true)
$$;
revoke all on function public.bc_pin_pilot_enabled(uuid) from public,anon,authenticated;
grant execute on function public.bc_pin_pilot_enabled(uuid) to service_role;
commit;
