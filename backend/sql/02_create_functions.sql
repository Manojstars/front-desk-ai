-- AI Front Desk — Paste 2 of 2 (from The AI Front Desk guide, Angus Sewell)
-- Same SQL editor, new query, run it.
-- Consent gate lives HERE, not in the prompt: both write functions refuse
-- to store anything if consent is not true/yes.

create or replace function front_desk_save(
  p_phone text,
  p_consent text,
  p_name text default null,
  p_notes text default null,
  p_problem text default null,
  p_what_tried text default null,
  p_urgency text default null,
  p_needed_by text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v bigint;
begin
  if lower(coalesce(p_consent,'')) not in ('true','yes','y','1') then
    return json_build_object('saved', false, 'reason', 'no consent, nothing stored');
  end if;

  insert into callers (phone, name, notes, consent, consent_at)
  values (p_phone, p_name, p_notes, true, now())
  on conflict (phone) do update set
    name = coalesce(excluded.name, callers.name),
    notes = coalesce(excluded.notes, callers.notes),
    consent = true,
    consent_at = coalesce(callers.consent_at, now());

  select id into v from cases
  where phone = p_phone and status <> 'resolved'
  order by created_at desc limit 1;

  if v is null then
    insert into cases (phone, problem, what_tried, urgency, needed_by)
    values (p_phone, p_problem, p_what_tried, p_urgency, p_needed_by)
    returning id into v;
  else
    update cases set
      problem = coalesce(p_problem, problem),
      what_tried = coalesce(p_what_tried, what_tried),
      urgency = coalesce(p_urgency, urgency),
      needed_by = coalesce(p_needed_by, needed_by)
    where id = v;
  end if;

  return json_build_object('saved', true, 'case_id', v);
end
$fn$;

create or replace function front_desk_close(
  p_phone text,
  p_summary text default null,
  p_outcome text default null,
  p_handed_off text default 'no'
)
returns json
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v bigint;
  c bigint;
  h boolean;
begin
  if not exists (select 1 from callers where phone = p_phone and consent) then
    return json_build_object('saved', false, 'reason', 'no consent, nothing stored');
  end if;

  h := lower(coalesce(p_handed_off,'')) in ('true','yes','y','1');

  select id into v from cases
  where phone = p_phone and status <> 'resolved'
  order by created_at desc limit 1;

  select id into c from calls
  where phone = p_phone and ended_at > now() - interval '5 minutes'
  order by ended_at desc limit 1;

  if c is null then
    insert into calls (phone, case_id, summary, outcome, handed_off)
    values (p_phone, v, p_summary, p_outcome, h);
  else
    update calls set summary = p_summary, outcome = p_outcome, handed_off = h
    where id = c;
  end if;

  if h and v is not null then
    update cases set status = 'handed_off' where id = v and status = 'open';
  end if;

  return json_build_object('saved', true, 'case_id', v);
end
$fn$;
