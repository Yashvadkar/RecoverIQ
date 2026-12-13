-- ============ CONFIG ============
-- ============ CONFIG ============
delete from public.config where key = 'quiet_hours';

insert into public.config (key, value, description)
values
  ('quiet_hours', '{"start":"19:00","end":"08:00","tz":"Asia/Kolkata"}', 'No recovery contact (calls, visits, nudges) between start and end. Permitted window: 08:00 to 19:00.'),
  ('agent_contact_caps', '{"per_day":3}', 'Max calls + visits per case per day'),
  ('offline_max_age_hours', '72', 'Offline-recorded activity older than this is rejected')
on conflict (key) do nothing;
-- ============ CALL LOGS ============
create table public.call_logs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  agent_id uuid not null references public.profiles(id),
  called_at timestamptz not null default now(),
  duration_s int not null default 0 check (duration_s between 0 and 7200),
  outcome text not null check (outcome in ('connected','no_answer','busy','switched_off','wrong_number','refused')),
  created_at timestamptz not null default now()
);
create index on public.call_logs (case_id, called_at desc);
alter table public.call_logs enable row level security;

create policy call_logs_select on public.call_logs for select to authenticated using (
  exists (select 1 from public.cases c where c.id = call_logs.case_id)
);
create policy call_logs_insert on public.call_logs for insert to authenticated with check (
  agent_id = (select auth.uid())
  and exists (select 1 from public.cases c where c.id = call_logs.case_id)
);
create trigger audit_call_logs after insert or update or delete on public.call_logs
  for each row execute function private.log_audit();

-- ============ COLUMN CHANGES ============
alter table public.visits add constraint visits_outcome_chk
  check (outcome is null or outcome in ('met_borrower','not_home','address_not_found','refused','promise_made','paid_on_spot'));

alter table public.borrower_notes add column recorded_at timestamptz not null default now();
alter table public.borrower_notes add constraint notes_language_chk
  check (language ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$');

alter table public.disputes add column resolution_note text;
alter table public.disputes add constraint disputes_reason_len check (length(trim(reason)) >= 5);

create unique index promises_one_open on public.promises_to_pay (case_id) where status = 'open';
create unique index disputes_one_open on public.disputes (case_id) where status in ('open','under_review');

-- ============ NARROW CLIENT INSERT GRANTS ============
-- Clients may only set these columns; status, owner, sentiment etc. are server-controlled.
revoke insert on public.visits, public.borrower_notes, public.promises_to_pay, public.disputes from authenticated;
grant insert (id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome) on public.visits to authenticated;
grant insert (id, case_id, agent_id, body, language, source, recorded_at) on public.borrower_notes to authenticated;
grant insert (id, case_id, promised_date, promised_amount, created_by) on public.promises_to_pay to authenticated;
grant insert (id, case_id, raised_by, reason) on public.disputes to authenticated;
grant select on public.call_logs to authenticated;
grant insert (id, case_id, agent_id, called_at, duration_s, outcome) on public.call_logs to authenticated;

-- ============ CONTACT RULES (shared by visits and calls) ============
create function private.assert_contact_allowed(p_case uuid, p_agent uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_case public.cases; v_q jsonb; v_start time; v_end time; v_tz text;
  v_local timestamp; v_t time; v_quiet boolean; v_cap int; v_n int; v_max int;
begin
  select * into v_case from public.cases where id = p_case;
  if not found then raise exception 'case not found' using errcode = '23514'; end if;
  if v_case.status in ('paid','closed') then
    raise exception 'case is already %', v_case.status using errcode = '23514';
  end if;
  if v_case.assigned_agent_id is distinct from p_agent then
    raise exception 'only the assigned agent can log activity on this case' using errcode = '23514';
  end if;

  select (value #>> '{}')::int into v_max from public.config where key = 'offline_max_age_hours';
  v_max := coalesce(v_max, 72);
  if p_at > now() + interval '5 minutes' then
    raise exception 'activity time is in the future' using errcode = '23514';
  end if;
  if p_at < now() - make_interval(hours => v_max) then
    raise exception 'activity is older than % hours and can no longer be synced', v_max using errcode = '23514';
  end if;

  select value into v_q from public.config where key = 'quiet_hours';
  v_start := coalesce((v_q->>'start')::time, time '19:00');
  v_end := coalesce((v_q->>'end')::time, time '08:00');
  v_tz := coalesce(v_q->>'tz', 'Asia/Kolkata');
  v_local := p_at at time zone v_tz;
  v_t := v_local::time;
  v_quiet := case when v_start > v_end then (v_t >= v_start or v_t < v_end)
                  else (v_t >= v_start and v_t < v_end) end;
  if v_quiet then
    raise exception 'Contact is not permitted between % and % (%)',
      left(v_start::text, 5), left(v_end::text, 5), v_tz using errcode = '23514';
  end if;

  select (value->>'per_day')::int into v_cap from public.config where key = 'agent_contact_caps';
  v_cap := coalesce(v_cap, 3);
  select (select count(*) from public.visits v
           where v.case_id = p_case and (v.checked_in_at at time zone v_tz)::date = v_local::date)
       + (select count(*) from public.call_logs c
           where c.case_id = p_case and (c.called_at at time zone v_tz)::date = v_local::date)
    into v_n;
  if v_n >= v_cap then
    raise exception 'Daily contact limit (%) reached for this case', v_cap using errcode = '23514';
  end if;
end $$;

-- If the id already exists the insert is an idempotent retry (ON CONFLICT DO NOTHING), so skip the checks.
create function private.guard_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.visits where id = new.id) then return new; end if;
  perform private.assert_contact_allowed(new.case_id, new.agent_id, new.checked_in_at);
  return new;
end $$;

create function private.guard_call() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.call_logs where id = new.id) then return new; end if;
  perform private.assert_contact_allowed(new.case_id, new.agent_id, new.called_at);
  return new;
end $$;

create function private.after_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cases
     set contact_attempts = contact_attempts + 1,
         status = case when status = 'assigned' then 'in_progress'::public.case_status else status end
   where id = new.case_id;
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (new.case_id, new.agent_id, 'visit_logged',
          jsonb_build_object('outcome', new.outcome, 'lat', new.lat, 'lng', new.lng, 'at', new.checked_in_at));
  return null;
end $$;

create function private.after_call() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cases
     set contact_attempts = contact_attempts + 1,
         status = case when status = 'assigned' then 'in_progress'::public.case_status else status end
   where id = new.case_id;
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (new.case_id, new.agent_id, 'call_logged',
          jsonb_build_object('outcome', new.outcome, 'duration_s', new.duration_s, 'at', new.called_at));
  return null;
end $$;

create trigger visits_guard before insert on public.visits for each row execute function private.guard_visit();
create trigger visits_after after insert on public.visits for each row execute function private.after_visit();
create trigger calls_guard before insert on public.call_logs for each row execute function private.guard_call();
create trigger calls_after after insert on public.call_logs for each row execute function private.after_call();

-- ============ NOTES ============
create function private.guard_note() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case public.cases; v_max int;
begin
  if exists (select 1 from public.borrower_notes where id = new.id) then return new; end if;
  select * into v_case from public.cases where id = new.case_id;
  if not found then raise exception 'case not found' using errcode = '23514'; end if;
  if v_case.assigned_agent_id is distinct from new.agent_id then
    raise exception 'only the assigned agent can add notes to this case' using errcode = '23514';
  end if;
  select (value #>> '{}')::int into v_max from public.config where key = 'offline_max_age_hours';
  v_max := coalesce(v_max, 72);
  if new.recorded_at > now() + interval '5 minutes' then
    raise exception 'note time is in the future' using errcode = '23514';
  end if;
  if new.recorded_at < now() - make_interval(hours => v_max) then
    raise exception 'note is older than % hours and can no longer be synced', v_max using errcode = '23514';
  end if;
  return new;
end $$;

create function private.after_note() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (new.case_id, new.agent_id, 'note_added',
          jsonb_build_object('source', new.source, 'language', new.language));
  return null;
end $$;

create trigger notes_guard before insert on public.borrower_notes for each row execute function private.guard_note();
create trigger notes_after after insert on public.borrower_notes for each row execute function private.after_note();

-- ============ PROMISES TO PAY ============
create function private.guard_promise() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_case public.cases; v_role public.user_role;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if exists (select 1 from public.promises_to_pay where id = new.id) then return new; end if;
  select * into v_case from public.cases where id = new.case_id;
  if not found then raise exception 'case not found' using errcode = '23514'; end if;
  if v_case.status in ('paid','closed') then
    raise exception 'case is already %', v_case.status using errcode = '23514';
  end if;
  if new.promised_date < v_today then
    raise exception 'promised date cannot be in the past' using errcode = '23514';
  end if;
  if new.promised_date > v_today + 60 then
    raise exception 'promised date must be within 60 days' using errcode = '23514';
  end if;
  if new.promised_amount > v_case.overdue_amount then
    raise exception 'promised amount cannot exceed the overdue amount' using errcode = '23514';
  end if;
  select role into v_role from public.profiles where id = new.created_by;
  if v_role = 'agent' and v_case.assigned_agent_id is distinct from new.created_by then
    raise exception 'only the assigned agent can record a promise on this case' using errcode = '23514';
  end if;
  if exists (select 1 from public.promises_to_pay where case_id = new.case_id and status = 'open') then
    raise exception 'this case already has an open promise to pay' using errcode = '23514';
  end if;
  new.status := 'open';
  new.resolved_at := null;
  return new;
end $$;

create function private.after_promise() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cases set status = 'promise_made'
   where id = new.case_id and status in ('new','assigned','in_progress','digital_nudged');
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (new.case_id, new.created_by, 'promise_created',
          jsonb_build_object('promise_id', new.id, 'promised_date', new.promised_date, 'promised_amount', new.promised_amount));
  return null;
end $$;

create trigger promises_guard before insert on public.promises_to_pay for each row execute function private.guard_promise();
create trigger promises_after after insert on public.promises_to_pay for each row execute function private.after_promise();

-- Marks promises kept or broken, escalates, and rescores. Run on a schedule.
create function public.sweep_promises(p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p record; v_case public.cases;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_paid numeric; v_n_broken int; v_next text;
  v_kept int := 0; v_broken int := 0; v_ids uuid[] := '{}';
begin
  if p_actor is not null then perform set_config('app.actor_id', p_actor::text, true); end if;
  perform pg_advisory_xact_lock(727003);

  for p in select * from public.promises_to_pay where status = 'open' order by created_at loop
    select coalesce(sum(pay.amount), 0) into v_paid
      from public.payments pay
     where pay.case_id = p.case_id and pay.status = 'confirmed'
       and pay.confirmed_at >= p.created_at
       and pay.confirmed_at < ((p.promised_date + 1)::timestamp at time zone 'Asia/Kolkata');
    select * into v_case from public.cases where id = p.case_id for update;

    if v_paid >= p.promised_amount or v_case.status in ('paid','closed') then
      update public.promises_to_pay set status = 'kept', resolved_at = now() where id = p.id;
      update public.cases set status = 'in_progress' where id = p.case_id and status = 'promise_made';
      insert into public.case_events (case_id, actor_id, event_type, payload)
      values (p.case_id, p_actor, 'promise_kept', jsonb_build_object('promise_id', p.id));
      v_kept := v_kept + 1;

    elsif p.promised_date < v_today then
      update public.promises_to_pay set status = 'broken', resolved_at = now() where id = p.id;
      select count(*) into v_n_broken from public.promises_to_pay
       where case_id = p.case_id and status = 'broken';
      if v_case.assigned_agent_id is null or v_n_broken >= 2 then
        v_next := 'manager_escalation';
        update public.cases set status = 'escalated' where id = p.case_id;
      else
        v_next := 'follow_up_visit';
        update public.cases set status = 'in_progress' where id = p.case_id;
      end if;
      insert into public.case_events (case_id, actor_id, event_type, payload)
      values (p.case_id, p_actor, 'promise_broken',
              jsonb_build_object('promise_id', p.id, 'promised_date', p.promised_date,
                                 'promised_amount', p.promised_amount,
                                 'broken_count', v_n_broken, 'next_action', v_next));
      v_broken := v_broken + 1;
      v_ids := v_ids || p.case_id;
    end if;
  end loop;

  if cardinality(v_ids) > 0 then perform public.score_cases(v_ids, p_actor); end if;
  return jsonb_build_object('kept', v_kept, 'broken', v_broken);
end $$;

-- ============ DISPUTES ============
create function private.route_dispute() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_case public.cases; v_owner uuid;
begin
  if exists (select 1 from public.disputes where id = new.id) then return new; end if;
  select * into v_case from public.cases where id = new.case_id;
  if not found then raise exception 'case not found' using errcode = '23514'; end if;
  if v_case.status in ('paid','closed') then
    raise exception 'case is already %', v_case.status using errcode = '23514';
  end if;

  select p.id into v_owner from public.profiles p
   where p.role = 'l2_manager' and p.is_active and p.branch_id = v_case.branch_id
   order by (select count(*) from public.disputes d
              where d.owner_id = p.id and d.status in ('open','under_review')), p.id
   limit 1;
  if v_owner is null then
    select p.id into v_owner from public.profiles p
     where p.role = 'l1_manager' and p.is_active and p.region_id = v_case.region_id
     order by p.id limit 1;
  end if;
  if v_owner is null then raise exception 'no manager is available to own this dispute'; end if;

  new.owner_id := v_owner;
  new.status := 'open';
  new.resolved_at := null;
  return new;
end $$;

create function private.after_dispute() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cases set status = 'dispute' where id = new.case_id;
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (new.case_id, new.raised_by, 'dispute_raised',
          jsonb_build_object('dispute_id', new.id, 'owner_id', new.owner_id));
  return null;
end $$;

create trigger disputes_guard before insert on public.disputes for each row execute function private.route_dispute();
create trigger disputes_after after insert on public.disputes for each row execute function private.after_dispute();

create function public.resolve_dispute(p_dispute_id uuid, p_outcome text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_role public.user_role := private.app_role();
  v_d public.disputes; v_case public.cases;
begin
  if v_role is null or v_role = 'agent' then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_outcome not in ('resolved','rejected') then raise exception 'outcome must be resolved or rejected'; end if;
  if p_note is null or length(trim(p_note)) < 3 then raise exception 'a resolution note is required'; end if;

  select * into v_d from public.disputes where id = p_dispute_id for update;
  if not found then raise exception 'dispute not found'; end if;
  if v_d.status not in ('open','under_review') then raise exception 'dispute is already %', v_d.status; end if;

  select * into v_case from public.cases where id = v_d.case_id for update;
  if not (case v_role
            when 'executive'  then true
            when 'l1_manager' then v_case.region_id = private.app_region()
            when 'l2_manager' then v_case.branch_id = private.app_branch()
            else false end) then
    raise exception 'dispute is outside your scope' using errcode = '42501';
  end if;

  update public.disputes
     set status = p_outcome::public.dispute_status, resolved_at = now(), resolution_note = trim(p_note)
   where id = p_dispute_id;
  update public.cases
     set status = case when v_case.assigned_agent_id is null then 'new'::public.case_status
                       else 'in_progress'::public.case_status end
   where id = v_case.id and status = 'dispute';
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (v_case.id, auth.uid(), 'dispute_' || p_outcome, jsonb_build_object('dispute_id', p_dispute_id));
end $$;

-- ============ REASSIGN: an escalated case returns to 'assigned' once a manager acts ============
create or replace function public.reassign_case(p_case_id uuid, p_agent_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_role public.user_role := private.app_role();
  v_case public.cases; v_agent public.profiles; v_ap public.agent_profiles; v_active int;
begin
  if v_role is null or v_role = 'agent' then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'a reason is required'; end if;

  select * into v_case from public.cases where id = p_case_id for update;
  if not found then raise exception 'case not found'; end if;
  if not (case v_role
            when 'executive'  then true
            when 'l1_manager' then v_case.region_id = private.app_region()
            when 'l2_manager' then v_case.branch_id = private.app_branch()
            else false end) then
    raise exception 'case is outside your scope' using errcode = '42501';
  end if;
  if v_case.status in ('paid','closed') then raise exception 'case is already %', v_case.status; end if;

  select * into v_agent from public.profiles where id = p_agent_id and role = 'agent' and is_active;
  if not found or v_agent.branch_id is distinct from v_case.branch_id then
    raise exception 'agent must be an active agent of the same branch';
  end if;
  select * into v_ap from public.agent_profiles where agent_id = p_agent_id;
  select count(*) into v_active from public.cases
   where assigned_agent_id = p_agent_id and status not in ('paid','closed');
  if v_active >= v_ap.max_active_cases then raise exception 'agent is at capacity'; end if;

  update public.cases
     set assigned_agent_id = p_agent_id, channel = 'field',
         status = case when status in ('new','digital_nudged','assigned','escalated')
                       then 'assigned'::public.case_status else status end
   where id = p_case_id;

  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'reassigned',
          jsonb_build_object('from', v_case.assigned_agent_id, 'to', p_agent_id, 'reason', trim(p_reason)));
end $$;

-- ============ OFFLINE SYNC (runs as the caller: grants, RLS and triggers all apply) ============
create function public.sync_agent_batch(p_items jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare it jsonb; v_res jsonb := '[]'::jsonb; v_n int; v_kind text;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'p_items must be a JSON array'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'at most 200 items per batch'; end if;

  for it in select value from jsonb_array_elements(p_items) loop
    v_kind := it->>'kind';
    begin
      if v_kind = 'visit' then
        insert into public.visits (id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome)
        values ((it->>'id')::uuid, (it->>'case_id')::uuid, auth.uid(),
                (it->>'checked_in_at')::timestamptz, (it->>'lat')::numeric, (it->>'lng')::numeric,
                (it->>'accuracy_m')::numeric, it->>'outcome')
        on conflict (id) do nothing;
      elsif v_kind = 'call' then
        insert into public.call_logs (id, case_id, agent_id, called_at, duration_s, outcome)
        values ((it->>'id')::uuid, (it->>'case_id')::uuid, auth.uid(),
                (it->>'called_at')::timestamptz, coalesce((it->>'duration_s')::int, 0), it->>'outcome')
        on conflict (id) do nothing;
      elsif v_kind = 'note' then
        insert into public.borrower_notes (id, case_id, agent_id, body, language, source, recorded_at)
        values ((it->>'id')::uuid, (it->>'case_id')::uuid, auth.uid(), it->>'body',
                coalesce(it->>'language', 'en'), it->>'source',
                coalesce((it->>'recorded_at')::timestamptz, now()))
        on conflict (id) do nothing;
      elsif v_kind = 'promise' then
        insert into public.promises_to_pay (id, case_id, promised_date, promised_amount, created_by)
        values ((it->>'id')::uuid, (it->>'case_id')::uuid, (it->>'promised_date')::date,
                (it->>'promised_amount')::numeric, auth.uid())
        on conflict (id) do nothing;
      else
        raise exception 'unknown item kind: %', coalesce(v_kind, '(none)');
      end if;
      get diagnostics v_n = row_count;
      v_res := v_res || jsonb_build_object('id', it->>'id', 'kind', v_kind,
                 'status', case when v_n = 1 then 'accepted' else 'duplicate' end);
    exception when others then
      v_res := v_res || jsonb_build_object('id', it->>'id', 'kind', v_kind, 'status', 'rejected', 'error', sqlerrm);
    end;
  end loop;
  return v_res;
end $$;

-- ============ WORKLIST VIEW ============
create view public.case_worklist with (security_invoker = true) as
select o.*,
       lc.last_contact_at,
       pp.promised_date as open_promise_date,
       pp.promised_amount as open_promise_amount,
       case
         when o.status in ('paid','closed') then null
         when o.status = 'dispute' then 'resolve_dispute'
         when pp.promised_date is not null
              and pp.promised_date <= (now() at time zone 'Asia/Kolkata')::date then 'follow_up_promise'
         when lc.last_contact_at is null then 'first_contact'
         when lc.last_contact_at < now() - interval '3 days' then 'revisit'
         else 'monitor'
       end as next_action
from public.case_overview o
left join lateral (
  select max(x.t) as last_contact_at from (
    select v.checked_in_at as t from public.visits v where v.case_id = o.id
    union all
    select c.called_at from public.call_logs c where c.case_id = o.id
  ) x
) lc on true
left join lateral (
  select p.promised_date, p.promised_amount from public.promises_to_pay p
   where p.case_id = o.id and p.status = 'open' limit 1
) pp on true;
grant select on public.case_worklist to authenticated;

-- ============ PERMISSIONS ============
revoke all on function public.sweep_promises(uuid) from public, anon, authenticated;
grant execute on function public.sweep_promises(uuid) to service_role;
revoke all on function public.resolve_dispute(uuid, text, text) from public, anon;
grant execute on function public.resolve_dispute(uuid, text, text) to authenticated;
revoke all on function public.sync_agent_batch(jsonb) from public, anon;
grant execute on function public.sync_agent_batch(jsonb) to authenticated;