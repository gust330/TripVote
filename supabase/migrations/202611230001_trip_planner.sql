begin;

create schema if not exists tripvote_private;
revoke all on schema tripvote_private from public, anon, authenticated;

create table tripvote_private.rooms (
  code uuid primary key,
  name text not null check (char_length(name) between 1 and 64),
  host uuid not null,
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  plan jsonb not null default '{"destination":null,"start":"","end":"","budget":0,"options":{},"choices":{},"preferences":{},"items":{}}'
);

create table tripvote_private.members (
  room_code uuid not null references tripvote_private.rooms(code) on delete cascade,
  credential_hash bytea not null,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (room_code, credential_hash),
  unique (room_code, id)
);

alter table tripvote_private.rooms enable row level security;
alter table tripvote_private.members enable row level security;
revoke all on all tables in schema tripvote_private from public, anon, authenticated;

create function tripvote_private.snapshot(p_code uuid, p_me uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'code', r.code, 'name', r.name, 'host', r.host, 'me', p_me,
    'revision', r.revision, 'plan', r.plan,
    'members', (
      select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.joined_at, m.id)
      from tripvote_private.members m where m.room_code = r.code
    )
  ) from tripvote_private.rooms r where r.code = p_code
$$;

create function tripvote_private.clean_text(p_value text, p_max integer, p_required boolean default false)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := trim(coalesce(p_value, ''));
begin
  if char_length(v) > p_max or (p_required and v = '') then raise exception 'invalid'; end if;
  return v;
end;
$$;

create function tripvote_private.clean_date(p_value text)
returns text language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(p_value, '') = '' then return ''; end if;
  if p_value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'invalid'; end if;
  perform p_value::date;
  return p_value;
end;
$$;

create function tripvote_private.preference_array(p_value jsonb, p_allowed text[])
returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p_value) is distinct from 'array' or jsonb_array_length(p_value) > cardinality(p_allowed) then
    raise exception 'invalid';
  end if;
  if exists (select from jsonb_array_elements_text(p_value) as e(value) where not coalesce(e.value = any(p_allowed), false)) then
    raise exception 'invalid';
  end if;
  return coalesce((select jsonb_agg(v order by v) from (select distinct value as v from jsonb_array_elements_text(p_value)) choices), '[]');
end;
$$;

-- The invite UUID and the per-browser member credential are separate secrets.
-- All writes serialize on a single trip, with per-entry revisions for editable records.
create function public.tripvote_room(p_code uuid, p_credential uuid, p_action text, p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r tripvote_private.rooms;
  member_id uuid;
  digest bytea;
  payload jsonb;
  previous jsonb;
  record_id text;
  kind text;
  title text;
  first_day text;
  last_day text;
  entry_date text;
  entry_time text;
  link text;
  category text;
  payer text;
  people jsonb;
  amount integer;
  item_revision integer;
begin
  if p_code is null or p_credential is null
     or substring(p_code::text, 15, 1) <> '4' or substring(p_code::text, 20, 1) not in ('8','9','a','b')
     or substring(p_credential::text, 15, 1) <> '4' or substring(p_credential::text, 20, 1) not in ('8','9','a','b')
     or jsonb_typeof(p_data) is distinct from 'object'
     or pg_column_size(p_data) > 12000 then raise exception 'invalid'; end if;
  digest := sha256(convert_to(p_credential::text, 'UTF8'));

  if p_action = 'create' then
    member_id := gen_random_uuid();
    insert into tripvote_private.rooms(code, name, host)
    values (p_code, tripvote_private.clean_text(p_data->>'name', 64, true), member_id)
    on conflict (code) do nothing;
    if found then
      insert into tripvote_private.members(room_code, credential_hash, id, name)
      values (p_code, digest, member_id, tripvote_private.clean_text(p_data->>'person', 40, true));
      return tripvote_private.snapshot(p_code, member_id);
    end if;
  end if;

  if p_action = 'read' then
    select id into member_id from tripvote_private.members where room_code = p_code and credential_hash = digest;
    if not found then raise exception 'membership'; end if;
    return tripvote_private.snapshot(p_code, member_id);
  end if;

  select * into r from tripvote_private.rooms where code = p_code for update;
  if not found then raise exception 'not_found'; end if;
  select id into member_id from tripvote_private.members where room_code = p_code and credential_hash = digest;

  if p_action = 'join' then
    if member_id is null then
      if (select count(*) from tripvote_private.members where room_code = p_code) >= 32 then raise exception 'room_full'; end if;
      insert into tripvote_private.members(room_code, credential_hash, name)
      values (p_code, digest, tripvote_private.clean_text(p_data->>'person', 40, true))
      returning id into member_id;
      update tripvote_private.rooms set revision = revision + 1 where code = p_code;
    end if;
    return tripvote_private.snapshot(p_code, member_id);
  end if;

  if member_id is null then raise exception 'membership'; end if;
  if p_action = 'create' and r.host = member_id then return tripvote_private.snapshot(p_code, member_id); end if;

  if p_action in ('suggest', 'remove_option', 'choose', 'preferences') and r.plan->>'destination' is not null then
    raise exception 'decided';
  end if;

  if p_action in ('suggest', 'remove_option', 'choose', 'confirm') then
    record_id := (p_data->>'id')::uuid::text;
    if record_id is null then raise exception 'invalid'; end if;
    previous := r.plan #> array['options', record_id];
  end if;

  case p_action
    when 'suggest' then
      if previous is not null then
        if previous->>'author' = member_id::text then return tripvote_private.snapshot(p_code, member_id); end if;
        raise exception 'forbidden';
      end if;
      if (select count(*) from jsonb_object_keys(r.plan->'options')) >= 32 then raise exception 'limit_reached'; end if;
      title := tripvote_private.clean_text(p_data->>'title', 80, true);
      if exists (select from jsonb_each(r.plan->'options') where lower(value->>'title') = lower(title)) then
        raise exception 'duplicate_option';
      end if;
      payload := jsonb_build_object(
        'id', record_id, 'title', title, 'author', member_id,
        'notes', tripvote_private.clean_text(p_data->>'notes', 240), 'added', now()
      );
      r.plan := jsonb_set(r.plan, array['options', record_id], payload);
    when 'remove_option' then
      if previous is null then return tripvote_private.snapshot(p_code, member_id); end if;
      if r.host <> member_id and previous->>'author' <> member_id::text then raise exception 'forbidden'; end if;
      r.plan := r.plan #- array['options', record_id];
      r.plan := jsonb_set(r.plan, '{choices}', (
        select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each_text(r.plan->'choices') where value <> record_id
      ));
    when 'choose' then
      if previous is null then raise exception 'not_found'; end if;
      if (p_data->>'active')::boolean is true then
        r.plan := jsonb_set(r.plan, array['choices', member_id::text], to_jsonb(record_id));
      elsif r.plan #>> array['choices', member_id::text] = record_id then
        r.plan := r.plan #- array['choices', member_id::text];
      end if;
    when 'preferences' then
      title := p_data->>'budget';
      if coalesce(title, '') not in ('low', 'mid', 'high', 'flex') then raise exception 'invalid'; end if;
      payload := jsonb_build_object(
        'types', tripvote_private.preference_array(p_data->'types', array['praia','cidade','montanha','parque','festival','roadtrip']),
        'months', tripvote_private.preference_array(p_data->'months', array['1','2','3','4','5','6','7','8','9','10','11','12']),
        'duration', tripvote_private.preference_array(p_data->'duration', array['3d','5d','7d','10d']),
        'activities', tripvote_private.preference_array(p_data->'activities', array['praia_act','hiking','noitada','gastronomia','museus','compras','relaxar','aventura','fotos','festas']),
        'budget', title
      );
      if jsonb_array_length(payload->'types') = 0 or jsonb_array_length(payload->'months') = 0 or jsonb_array_length(payload->'duration') = 0 then
        raise exception 'invalid';
      end if;
      r.plan := jsonb_set(r.plan, array['preferences', member_id::text], payload);
    when 'confirm' then
      if r.host <> member_id then raise exception 'forbidden'; end if;
      if r.plan->>'destination' = record_id then return tripvote_private.snapshot(p_code, member_id); end if;
      if r.plan->>'destination' is not null then raise exception 'decided'; end if;
      if previous is null then raise exception 'not_found'; end if;
      r.plan := jsonb_set(r.plan, '{destination}', to_jsonb(record_id));
    when 'reopen' then
      if r.host <> member_id then raise exception 'forbidden'; end if;
      if r.plan->>'destination' is null then return tripvote_private.snapshot(p_code, member_id); end if;
      if (p_data->>'destination') is distinct from (r.plan->>'destination') then raise exception 'conflict'; end if;
      r.plan := jsonb_set(r.plan, '{destination}', 'null');
    when 'details' then
      if r.host <> member_id then raise exception 'forbidden'; end if;
      if r.plan->>'destination' is null then raise exception 'decide_first'; end if;
      if (p_data->>'revision')::integer is distinct from coalesce((r.plan->>'details_revision')::integer, 0) then
        raise exception 'conflict';
      end if;
      first_day := tripvote_private.clean_date(p_data->>'start');
      last_day := tripvote_private.clean_date(p_data->>'end');
      amount := (p_data->>'budget')::integer;
      if (first_day = '') <> (last_day = '') or first_day > last_day or amount is null or amount not between 0 and 100000000 then
        raise exception 'invalid';
      end if;
      r.plan := r.plan || jsonb_build_object('start', first_day, 'end', last_day, 'budget', amount,
        'details_revision', coalesce((r.plan->>'details_revision')::integer, 0) + 1);
    when 'save_item', 'delete_item', 'task_status' then
      if r.plan->>'destination' is null then raise exception 'decide_first'; end if;
      record_id := (p_data->>'id')::uuid::text;
      if record_id is null then raise exception 'invalid'; end if;
      previous := r.plan #> array['items', record_id];
      if p_action <> 'save_item' and previous is null then raise exception 'not_found'; end if;
      if previous is not null then
        if p_action = 'save_item' and p_data->>'revision' is null and previous->>'author' = member_id::text then
          return tripvote_private.snapshot(p_code, member_id);
        end if;
        if r.host <> member_id and previous->>'author' <> member_id::text
            and (p_action <> 'task_status' or previous->>'person' is distinct from member_id::text) then
          raise exception 'forbidden';
        end if;
        if (p_data->>'revision')::integer is distinct from (previous->>'revision')::integer then raise exception 'conflict'; end if;
      elsif p_data->>'revision' is not null then
        raise exception 'conflict';
      end if;
      item_revision := coalesce((previous->>'revision')::integer, 0) + 1;

      if p_action = 'delete_item' then
        r.plan := r.plan #- array['items', record_id];
      elsif p_action = 'task_status' then
        if previous->>'kind' <> 'task' or jsonb_typeof(p_data->'done') is distinct from 'boolean' then raise exception 'invalid'; end if;
        payload := previous || jsonb_build_object('done', p_data->'done', 'revision', item_revision);
        r.plan := jsonb_set(r.plan, array['items', record_id], payload);
      else
        kind := p_data->>'kind';
        if coalesce(kind, '') not in ('activity', 'booking', 'task', 'expense')
           or (previous is not null and previous->>'kind' <> kind) then raise exception 'invalid'; end if;
        if previous is null and (select count(*) from jsonb_object_keys(r.plan->'items')) >= 240 then raise exception 'limit_reached'; end if;
        payload := jsonb_build_object('id', record_id, 'kind', kind, 'revision', item_revision,
          'author', coalesce(previous->>'author', member_id::text), 'added', coalesce(previous->>'added', now()::text),
          'title', tripvote_private.clean_text(p_data->>'title', 100, true),
          'notes', tripvote_private.clean_text(p_data->>'notes', 500));

        if kind in ('activity', 'booking', 'task') then
          entry_date := tripvote_private.clean_date(p_data->>'date');
          if kind = 'activity' and entry_date = '' then raise exception 'invalid'; end if;
          payload := payload || jsonb_build_object('date', entry_date);
        end if;
        if kind = 'activity' then
          entry_time := tripvote_private.clean_text(p_data->>'time', 5);
          if entry_time <> '' and entry_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'invalid'; end if;
          payload := payload || jsonb_build_object('time', entry_time, 'place', tripvote_private.clean_text(p_data->>'place', 120));
        elsif kind = 'booking' then
          category := p_data->>'category';
          link := tripvote_private.clean_text(p_data->>'link', 600);
          if coalesce(category, '') not in ('stay','transport','other')
             or (link <> '' and link !~* '^https?://[^[:space:]/]') then raise exception 'invalid'; end if;
          if jsonb_typeof(p_data->'done') is distinct from 'boolean' then raise exception 'invalid'; end if;
          payload := payload || jsonb_build_object('category', category, 'link', link, 'done', p_data->'done');
        elsif kind = 'task' then
          payer := nullif(p_data->>'person', '')::uuid::text;
          if payer is not null and not exists (select from tripvote_private.members where room_code = p_code and id = payer::uuid) then
            raise exception 'invalid';
          end if;
          payload := payload || jsonb_build_object('person', coalesce(payer, ''), 'done', coalesce(previous->'done', 'false'));
        elsif kind = 'expense' then
          amount := (p_data->>'amount')::integer;
          payer := (p_data->>'person')::uuid::text;
          people := p_data->'people';
          if amount is null or amount not between 1 and 10000000 or payer is null
             or not exists (select from tripvote_private.members where room_code = p_code and id = payer::uuid)
             or jsonb_typeof(people) is distinct from 'array' or jsonb_array_length(people) not between 1 and 32 then raise exception 'invalid'; end if;
          if exists (select from jsonb_array_elements_text(people) e(value) where not exists (
            select from tripvote_private.members where room_code = p_code and id::text = e.value
          )) then raise exception 'invalid'; end if;
          select jsonb_agg(v order by v) into people from (select distinct value v from jsonb_array_elements_text(people)) ids;
          payload := payload || jsonb_build_object('amount', amount, 'person', payer, 'people', people);
        end if;
        r.plan := jsonb_set(r.plan, array['items', record_id], payload);
      end if;
    else raise exception 'invalid';
  end case;

  update tripvote_private.rooms set plan = r.plan, revision = revision + 1 where code = p_code;
  return tripvote_private.snapshot(p_code, member_id);
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then
  raise exception 'invalid';
end;
$$;

-- Keep older room links readable while removing public table enumeration and writes.
create table if not exists public.rooms (
  id bigint generated always as identity primary key,
  code text unique not null,
  name text,
  created_at timestamptz default now()
);
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  room_code text not null references public.rooms(code),
  name text not null,
  destination text[],
  duration text[],
  months text[],
  budget text,
  activities text[],
  created_at timestamptz default now()
);

alter table public.rooms add column if not exists name text;
create index if not exists tripvote_legacy_votes_room_idx on public.votes(room_code, id);
revoke all on all functions in schema tripvote_private from public, anon, authenticated;
alter table public.rooms enable row level security;
alter table public.votes enable row level security;
revoke all on public.rooms, public.votes from public, anon, authenticated;

create function public.tripvote_archive(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', coalesce(r.name, 'Viagem arquivada'), 'votes', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'types', v.destination, 'duration', v.duration, 'months', v.months,
      'budget', v.budget, 'activities', v.activities
    ) order by v.id), '[]')
    from public.votes v where v.room_code = r.code
  )) from public.rooms r where p_code ~ '^[A-Z0-9]{6}$' and r.code = p_code
$$;

revoke all on function public.tripvote_room(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.tripvote_archive(text) from public, anon, authenticated;
grant execute on function public.tripvote_room(uuid, uuid, text, jsonb), public.tripvote_archive(text) to anon, authenticated;

commit;
