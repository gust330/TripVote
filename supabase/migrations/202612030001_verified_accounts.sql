begin;

-- Keep the existing planner and editor checks behind an account-only entry point.
alter function public.tripvote_room(uuid, uuid, text, jsonb) set schema tripvote_private;
revoke all on function tripvote_private.tripvote_room(uuid, uuid, text, jsonb) from public, anon, authenticated;

create table tripvote_private.account_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credential uuid not null unique default gen_random_uuid()
);
alter table tripvote_private.account_credentials enable row level security;
revoke all on tripvote_private.account_credentials from public, anon, authenticated;

create function tripvote_private.verified_account()
returns uuid language plpgsql stable set search_path = '' as $$
declare account_id uuid := auth.uid();
begin
  if account_id is null or not exists (
    select from auth.users
    where id = account_id and email is not null and email_confirmed_at is not null
  ) then raise exception 'sign_in'; end if;
  return account_id;
end;
$$;
revoke all on function tripvote_private.verified_account() from public, anon, authenticated;

create function public.tripvote_room(
  p_code uuid, p_action text, p_data jsonb default '{}', p_legacy_credential uuid default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := tripvote_private.verified_account();
  account_credential uuid;
  account_digest bytea;
  linked_legacy boolean := false;
  snapshot jsonb;
begin
  select credential into account_credential from tripvote_private.account_credentials where user_id = account_id;
  if account_credential is null then
    insert into tripvote_private.account_credentials (user_id)
    values (account_id) on conflict (user_id) do nothing;
    select credential into account_credential from tripvote_private.account_credentials where user_id = account_id;
  end if;

  -- Adopt a legacy membership only with its original browser secret and keep its existing member ID.
  if p_action = 'read' and p_legacy_credential is not null then
    perform 1 from tripvote_private.rooms where code = p_code for update;
    if found then
      account_digest := sha256(convert_to(account_credential::text, 'UTF8'));
      update tripvote_private.members
      set credential_hash = account_digest
      where room_code = p_code
        and credential_hash = sha256(convert_to(p_legacy_credential::text, 'UTF8'))
        and not exists (select from tripvote_private.account_credentials where credential = p_legacy_credential)
        and not exists (
          select from tripvote_private.members where room_code = p_code and credential_hash = account_digest
        );
      linked_legacy := found;
    end if;
  end if;

  snapshot := tripvote_private.tripvote_room(p_code, account_credential, p_action, p_data);
  if linked_legacy then return snapshot || '{"linkedLegacy":true}'; end if;
  return snapshot;
end;
$$;

revoke all on function public.tripvote_room(uuid, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.tripvote_room(uuid, text, jsonb, uuid) to authenticated;

alter function public.tripvote_archive(text) set schema tripvote_private;
revoke all on function tripvote_private.tripvote_archive(text) from public, anon, authenticated;
create function public.tripvote_archive(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform tripvote_private.verified_account();
  return tripvote_private.tripvote_archive(p_code);
end;
$$;
revoke all on function public.tripvote_archive(text) from public, anon, authenticated;
grant execute on function public.tripvote_archive(text) to authenticated;

commit;
