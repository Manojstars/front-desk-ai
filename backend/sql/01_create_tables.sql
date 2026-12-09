-- AI Front Desk — Paste 1 of 2 (from The AI Front Desk guide, Angus Sewell)
-- Run in your Postgres SQL editor (Supabase / Nile / Neon / etc.), one shot, top to bottom.

create table if not exists callers (
  phone text primary key,
  name text,
  notes text,
  consent boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists cases (
  id bigint generated always as identity primary key,
  phone text not null references callers(phone) on delete cascade,
  problem text,
  what_tried text,
  urgency text,
  needed_by text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists calls (
  id bigint generated always as identity primary key,
  phone text not null,
  case_id bigint references cases(id),
  summary text,
  outcome text,
  handed_off boolean not null default false,
  ended_at timestamptz not null default now()
);

create or replace function front_desk_lookup(p_phone text)
returns json
language sql
security definer
set search_path = public
as $fn$
  select json_build_object(
    'known', exists (select 1 from callers where phone = p_phone),
    'name', (select name from callers where phone = p_phone),
    'consent', coalesce((select consent from callers where phone = p_phone), false),
    'notes', (select notes from callers where phone = p_phone),
    'open_case', (
      select json_build_object(
        'problem', problem,
        'what_tried', what_tried,
        'needed_by', needed_by,
        'opened', created_at::date
      )
      from cases
      where phone = p_phone and status <> 'resolved'
      order by created_at desc
      limit 1
    )
  );
$fn$;
