-- AnswerPass online answers – run once in Supabase: SQL Editor → New query → paste → Run.
-- People who scan a QR code can only: read one open form, and add one answer to it.
-- Only the phone that created a form (it keeps a secret) can change it, read its answers or delete them.

create table if not exists public.ap_forms (
  id          uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  data        jsonb not null check (octet_length(data::text) < 3000000),
  open        boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.ap_responses (
  id         uuid primary key default gen_random_uuid(),
  form_id    uuid not null references public.ap_forms(id) on delete cascade,
  answer     jsonb not null check (octet_length(answer::text) < 2000000),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists ap_responses_form_time on public.ap_responses (form_id, created_at);

-- No direct access to the tables. Everything goes through the functions below.
alter table public.ap_forms enable row level security;
alter table public.ap_responses enable row level security;
revoke all on public.ap_forms, public.ap_responses from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.ap_forms, public.ap_responses from anon, authenticated';
  end if;
end $$;

create or replace function public.ap_hash(p text) returns text
language sql immutable set search_path = public, pg_catalog
as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

create or replace function public.ap_owner(p_id uuid, p_secret text) returns boolean
language sql stable security definer set search_path = public, pg_catalog
as $$ select exists (select 1 from ap_forms where id = p_id and secret_hash = ap_hash(coalesce(p_secret, ''))) $$;

-- Teacher's phone: put a form online. Returns the form id used in the QR code.
create or replace function public.ap_publish(p_data jsonb, p_secret text) returns uuid
language plpgsql security definer set search_path = public, pg_catalog
as $$
declare v uuid;
begin
  if p_secret is null or length(p_secret) < 32 then raise exception 'secret too short'; end if;
  insert into ap_forms (secret_hash, data) values (ap_hash(p_secret), p_data) returning id into v;
  return v;
end $$;

-- Teacher's phone: update the questions, or open/close the form.
create or replace function public.ap_update(p_id uuid, p_secret text, p_data jsonb, p_open boolean) returns boolean
language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if not ap_owner(p_id, p_secret) then raise exception 'not allowed'; end if;
  update ap_forms set data = coalesce(p_data, data), open = coalesce(p_open, open), updated_at = now() where id = p_id;
  return true;
end $$;

-- Anyone with the QR code: read the form.
create or replace function public.ap_get(p_id uuid) returns jsonb
language sql stable security definer set search_path = public, pg_catalog
as $$ select jsonb_build_object('data', data, 'open', open) from ap_forms where id = p_id $$;

-- Anyone with the QR code: send one answer.
create or replace function public.ap_submit(p_id uuid, p_answer jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_catalog
as $$
declare v uuid; n int;
begin
  if not exists (select 1 from ap_forms where id = p_id and open) then raise exception 'form closed'; end if;
  select count(*) into n from ap_responses where form_id = p_id and created_at > now() - interval '1 minute';
  if n >= 300 then raise exception 'too many answers, try again in a minute'; end if;
  select count(*) into n from ap_responses where form_id = p_id;
  if n >= 5000 then raise exception 'form full'; end if;
  insert into ap_responses (form_id, answer) values (p_id, p_answer) returning id into v;
  return v;
end $$;

-- Teacher's phone: get answers newer than p_after (500 at a time, oldest first).
create or replace function public.ap_pull(p_id uuid, p_secret text, p_after timestamptz default null)
returns table (id uuid, answer jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_catalog
as $$
begin
  if not ap_owner(p_id, p_secret) then raise exception 'not allowed'; end if;
  return query select r.id, r.answer, r.created_at from ap_responses r
    where r.form_id = p_id and (p_after is null or r.created_at > p_after)
    order by r.created_at limit 500;
end $$;

-- Teacher's phone: delete one answer, all answers, or the whole online form.
create or replace function public.ap_delr(p_id uuid, p_secret text, p_rid uuid) returns boolean
language plpgsql security definer set search_path = public, pg_catalog
as $$ begin
  if not ap_owner(p_id, p_secret) then raise exception 'not allowed'; end if;
  delete from ap_responses where form_id = p_id and id = p_rid; return true;
end $$;

create or replace function public.ap_clear(p_id uuid, p_secret text) returns boolean
language plpgsql security definer set search_path = public, pg_catalog
as $$ begin
  if not ap_owner(p_id, p_secret) then raise exception 'not allowed'; end if;
  delete from ap_responses where form_id = p_id; return true;
end $$;

create or replace function public.ap_delete(p_id uuid, p_secret text) returns boolean
language plpgsql security definer set search_path = public, pg_catalog
as $$ begin
  if not ap_owner(p_id, p_secret) then raise exception 'not allowed'; end if;
  delete from ap_forms where id = p_id; return true;
end $$;

revoke all on function public.ap_hash(text), public.ap_owner(uuid, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.ap_hash(text), public.ap_owner(uuid, text) from anon, authenticated';
    execute 'grant execute on function public.ap_publish(jsonb, text), public.ap_update(uuid, text, jsonb, boolean),
      public.ap_get(uuid), public.ap_submit(uuid, jsonb), public.ap_pull(uuid, text, timestamptz),
      public.ap_delr(uuid, text, uuid), public.ap_clear(uuid, text), public.ap_delete(uuid, text) to anon';
    execute 'revoke execute on function public.ap_publish(jsonb, text), public.ap_update(uuid, text, jsonb, boolean),
      public.ap_get(uuid), public.ap_submit(uuid, jsonb), public.ap_pull(uuid, text, timestamptz),
      public.ap_delr(uuid, text, uuid), public.ap_clear(uuid, text), public.ap_delete(uuid, text) from authenticated, public';
  end if;
end $$;
