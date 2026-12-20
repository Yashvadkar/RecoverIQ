-- ============ POLICY: exclusions, change history, import history ============
insert into public.config (key, value, description) values
  ('contact_exclusions', '{"dates":[],"weekdays":[]}',
   'No contact on listed dates (YYYY-MM-DD) or weekdays (0=Sunday to 6=Saturday): festivals, borrower requests, local rules')
on conflict (key) do nothing;

create table public.policy_changes (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  old_value jsonb,
  new_value jsonb not null,
  reason text not null,
  changed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.policy_changes enable row level security;
create policy policy_changes_select on public.policy_changes for select to authenticated
  using ((select private.app_role()) in ('l1_manager','executive'));
grant select on public.policy_changes to authenticated;
create trigger audit_policy_changes after insert or update or delete on public.policy_changes
  for each row execute function private.log_audit();

create table public.import_runs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  filename text,
  rows_total int not null,
  inserted int not null default 0,
  updated int not null default 0,
  unchanged int not null default 0,
  rejected int not null default 0,
  skipped_invalid int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.import_runs enable row level security;
create policy import_runs_select on public.import_runs for select to authenticated
  using ((select private.app_role()) = 'executive'
         or ((select private.app_role()) = 'l1_manager' and actor_id = (select auth.uid())));
grant select on public.import_runs to authenticated;
create trigger audit_import_runs after insert or update or delete on public.import_runs
  for each row execute function private.log_audit();

-- ============ EXCLUDED DAYS ENFORCED EVERYWHERE CONTACT HAPPENS ============
create function private.contact_day_block(p_at timestamptz) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_cfg jsonb; v_tz text; v_day date; v_dow int;
begin
  select value into v_cfg from public.config where key = 'contact_exclusions';
  if v_cfg is null then return null; end if;
  select value->>'tz' into v_tz from public.config where key = 'quiet_hours';
  v_tz := coalesce(v_tz, 'Asia/Kolkata');
  v_day := (p_at at time zone v_tz)::date;
  v_dow := extract(dow from v_day)::int;
  if (v_cfg->'dates') ? v_day::text then return 'excluded_date'; end if;
  if (v_cfg->'weekdays') @> to_jsonb(v_dow) then return 'excluded_weekday'; end if;
  return null;
end $$;

create or replace function private.assert_contact_allowed(p_case uuid, p_agent uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_case public.cases; v_q jsonb; v_start time; v_end time; v_tz text;
  v_local timestamp; v_t time; v_quiet boolean; v_cap int; v_n int; v_max int; v_ex text;
begin
  select * into v_case from public.cases where id = p_case for update;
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

  v_ex := private.contact_day_block(p_at);
  if v_ex is not null then
    raise exception 'Contact is not permitted on % (policy exclusion: %)', v_local::date, v_ex using errcode = '23514';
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

create or replace function private.nudge_static_block(p_case uuid, p_kind text, p_at timestamptz)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_case public.cases; v_consent boolean;
  v_q jsonb; v_start time; v_end time; v_tz text; v_t time; v_quiet boolean; v_ex text;
begin
  select * into v_case from public.cases where id = p_case;
  if not found then return 'case_not_found'; end if;
  if p_kind = 'receipt' then return null; end if;

  if v_case.status in ('paid','closed') then return 'case_closed'; end if;
  if v_case.status = 'dispute' then return 'dispute_open'; end if;

  select nudge_consent into v_consent from public.borrowers where id = v_case.borrower_id;
  if not coalesce(v_consent, false) then return 'no_consent'; end if;

  select value into v_q from public.config where key = 'quiet_hours';
  v_start := coalesce((v_q->>'start')::time, time '19:00');
  v_end := coalesce((v_q->>'end')::time, time '08:00');
  v_tz := coalesce(v_q->>'tz', 'Asia/Kolkata');
  v_t := (p_at at time zone v_tz)::time;
  v_quiet := case when v_start > v_end then (v_t >= v_start or v_t < v_end)
                  else (v_t >= v_start and v_t < v_end) end;
  if v_quiet then return 'quiet_hours'; end if;

  v_ex := private.contact_day_block(p_at);
  if v_ex is not null then return v_ex; end if;
  return null;
end $$;

-- ============ POLICY EDITING (Executive only, validated, with reason and history) ============
create function private.policy_num(p_label text, p_val jsonb, p_lo numeric, p_hi numeric, p_whole boolean default false)
returns numeric language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if p_val is null or jsonb_typeof(p_val) is distinct from 'number' then
    raise exception '% must be a number', p_label;
  end if;
  v := (p_val #>> '{}')::numeric;
  if v < p_lo or v > p_hi then raise exception '% must be between % and %', p_label, p_lo, p_hi; end if;
  if p_whole and v <> trunc(v) then raise exception '% must be a whole number', p_label; end if;
  return v;
end $$;

create function public.update_policy(p_key text, p_value jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_a numeric; v_start time; v_end time; v_s text; v_item text;
begin
  if private.app_role() is distinct from 'executive' then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'a reason is required'; end if;
  if p_key not in ('field_risk_threshold','default_missed_emis','nudge_caps','agent_contact_caps','quiet_hours',
                   'offline_max_age_hours','retention','cost_model','sentiment_thresholds','lender_name','contact_exclusions') then
    raise exception 'this setting cannot be changed here';
  end if;
  select value into v_old from public.config where key = p_key;
  if v_old is null then raise exception 'unknown setting'; end if;

  if p_key = 'field_risk_threshold' then
    perform private.policy_num('field_risk_threshold', p_value, 1, 100, true);
  elsif p_key = 'default_missed_emis' then
    perform private.policy_num('default_missed_emis', p_value, 1, 12, true);
  elsif p_key = 'offline_max_age_hours' then
    perform private.policy_num('offline_max_age_hours', p_value, 1, 168, true);
  elsif p_key = 'nudge_caps' then
    v_a := private.policy_num('per_day', p_value->'per_day', 1, 5, true);
    perform private.policy_num('per_week', p_value->'per_week', v_a, 14, true);
  elsif p_key = 'agent_contact_caps' then
    perform private.policy_num('per_day', p_value->'per_day', 1, 10, true);
  elsif p_key = 'quiet_hours' then
    if jsonb_typeof(p_value) is distinct from 'object' then raise exception 'quiet_hours must be an object'; end if;
    if coalesce(p_value->>'tz', '') <> 'Asia/Kolkata' then raise exception 'the timezone must be Asia/Kolkata'; end if;
    if coalesce(p_value->>'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(p_value->>'end', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'start and end must be HH:MM';
    end if;
    v_start := (p_value->>'start')::time;
    v_end := (p_value->>'end')::time;
    if v_end < time '08:00' or v_start > time '19:00' or v_end >= v_start then
      raise exception 'the contact window must stay within 08:00 to 19:00';
    end if;
  elsif p_key = 'retention' then
    perform private.policy_num('closed_case_days', p_value->'closed_case_days', 30, 3650, true);
    perform private.policy_num('gateway_payload_days', p_value->'gateway_payload_days', 7, 365, true);
    perform private.policy_num('transcription_log_days', p_value->'transcription_log_days', 7, 365, true);
  elsif p_key = 'cost_model' then
    for v_s in select unnest(array['visit','call','sms','email']) loop
      perform private.policy_num(v_s, p_value->v_s, 0, 10000, false);
    end loop;
  elsif p_key = 'sentiment_thresholds' then
    perform private.policy_num('positive', p_value->'positive', 0.05, 0.9);
    perform private.policy_num('negative', p_value->'negative', -0.9, -0.05);
    perform private.policy_num('min_borrowers', p_value->'min_borrowers', 1, 50, true);
  elsif p_key = 'lender_name' then
    if jsonb_typeof(p_value) is distinct from 'string' then raise exception 'lender_name must be text'; end if;
    v_s := trim(p_value #>> '{}');
    if length(v_s) < 2 or length(v_s) > 60 or v_s !~ '^[A-Za-z0-9 .&''()-]+$' then
      raise exception 'lender_name must be 2 to 60 characters: letters, numbers, spaces and . & ( ) - only';
    end if;
  elsif p_key = 'contact_exclusions' then
    if jsonb_typeof(p_value) is distinct from 'object'
       or jsonb_typeof(p_value->'dates') is distinct from 'array'
       or jsonb_typeof(p_value->'weekdays') is distinct from 'array' then
      raise exception 'contact_exclusions needs a dates array and a weekdays array';
    end if;
    if jsonb_array_length(p_value->'dates') > 100 then raise exception 'at most 100 excluded dates'; end if;
    if jsonb_array_length(p_value->'weekdays') > 6 then raise exception 'at least one weekday must stay open'; end if;
    for v_item in select jsonb_array_elements_text(p_value->'dates') loop
      if v_item !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid date %', v_item; end if;
      begin
        perform v_item::date;
      exception when others then
        raise exception 'invalid date %', v_item;
      end;
    end loop;
    for v_item in select jsonb_array_elements_text(p_value->'weekdays') loop
      if v_item !~ '^[0-6]$' then raise exception 'weekdays must be 0 (Sunday) to 6 (Saturday)'; end if;
    end loop;
  end if;

  update public.config set value = p_value, updated_by = auth.uid(), updated_at = now() where key = p_key;
  insert into public.policy_changes (key, old_value, new_value, reason, changed_by)
  values (p_key, v_old, p_value, trim(p_reason), auth.uid());

  if p_key = 'field_risk_threshold' then  -- re-route and allocate under the new threshold
    perform public.score_cases(null, auth.uid());
    perform public.allocate_cases(null, auth.uid());
  end if;
  return jsonb_build_object('key', p_key, 'old', v_old, 'new', p_value);
end $$;
revoke all on function public.update_policy(text, jsonb, text) from public, anon;
grant execute on function public.update_policy(text, jsonb, text) to authenticated;

-- ============ RECONCILIATION ============
create view public.reconciliation_exceptions with (security_invoker = true) as
select 'amount_mismatch'::text as kind, 'high'::text as severity, e.case_id,
       null::uuid as payment_id, null::numeric as amount, e.created_at as detected_at, e.payload as detail
  from public.case_events e where e.event_type = 'payment_amount_mismatch'
union all
select 'stale_pending', 'medium', p.case_id, p.id, p.amount, p.created_at,
       jsonb_build_object('age_days', (current_date - p.created_at::date))
  from public.payments p where p.status = 'initiated' and p.created_at < now() - interval '3 days'
union all
select 'failed_link', 'low', p.case_id, p.id, p.amount, p.created_at,
       jsonb_build_object('reason', p.failure_reason)
  from public.payments p where p.status = 'failed' and p.created_at > now() - interval '30 days'
union all
select 'recovered_drift', 'high', c.id, null, c.amount_recovered, c.updated_at,
       jsonb_build_object('recorded', c.amount_recovered, 'confirmed_payments', coalesce(s.total, 0))
  from public.cases c
  left join (select case_id, sum(amount) as total from public.payments where status = 'confirmed' group by case_id) s
         on s.case_id = c.id
 where abs(coalesce(s.total, 0) - c.amount_recovered) > 0.01
union all
select 'paid_without_payment', 'high', c.id, null, c.overdue_amount, c.updated_at, '{}'::jsonb
  from public.cases c
 where c.status in ('paid','closed')
   and not exists (select 1 from public.payments p where p.case_id = c.id and p.status = 'confirmed');

create view public.reconciliation_summary with (security_invoker = true) as
select count(*) filter (where status = 'confirmed')::int as confirmed_count,
       coalesce(sum(amount) filter (where status = 'confirmed'), 0) as confirmed_amount,
       count(*) filter (where status = 'initiated')::int as pending_count,
       coalesce(sum(amount) filter (where status = 'initiated'), 0) as pending_amount,
       count(*) filter (where status = 'failed')::int as failed_count,
       (select count(*) from public.reconciliation_exceptions)::int as exception_count
  from public.payments;

-- ============ OUTREACH PERFORMANCE ============
create view public.outreach_by_day with (security_invoker = true) as
select (n.created_at at time zone 'Asia/Kolkata')::date as day, n.channel, n.kind,
       count(*) filter (where n.status in ('sent','delivered'))::int as sent,
       count(*) filter (where n.status = 'failed')::int as failed,
       count(*) filter (where n.status = 'blocked')::int as blocked,
       count(*) filter (where n.status = 'queued')::int as queued
  from public.nudges n group by 1, 2, 3;

create view public.outreach_blocked_reasons with (security_invoker = true) as
select n.blocked_reason as reason, count(*)::int as nudges
  from public.nudges n
 where n.status = 'blocked' and n.blocked_reason is not null and n.created_at > now() - interval '30 days'
 group by 1;

-- Correlation, not causation: payments confirmed within 7 days after a sent payment-link reminder.
create view public.outreach_conversion with (security_invoker = true) as
select count(*)::int as reminders_sent,
       count(*) filter (where exists (
         select 1 from public.payments p
          where p.case_id = n.case_id and p.status = 'confirmed'
            and p.confirmed_at >= n.sent_at and p.confirmed_at < n.sent_at + interval '7 days'))::int as paid_within_7_days
  from public.nudges n
 where n.kind = 'payment_link' and n.status in ('sent','delivered') and n.sent_at is not null;

-- ============ RULE-BASED SEGMENTS ============
create view public.portfolio_segments with (security_invoker = true) as
select o.dpd_bucket,
       coalesce(o.risk_band::text, 'unscored') as risk_band,
       case when o.status = 'dispute' then 'dispute'
            when exists (select 1 from public.promises_to_pay p where p.case_id = o.id and p.status = 'broken') then 'broken_promise'
            when exists (select 1 from public.promises_to_pay p where p.case_id = o.id and p.status = 'open') then 'promise_open'
            when o.contact_attempts > 0 then 'contacted'
            else 'not_contacted' end as behaviour,
       count(*)::int as cases,
       coalesce(sum(o.amount_remaining), 0) as amount_remaining,
       round(avg(o.risk_score), 1) as avg_score
  from public.case_overview o
 where o.status not in ('paid','closed')
 group by 1, 2, 3;

grant select on public.reconciliation_exceptions, public.reconciliation_summary, public.outreach_by_day,
  public.outreach_blocked_reasons, public.outreach_conversion, public.portfolio_segments to authenticated;