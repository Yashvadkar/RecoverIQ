-- Serialise contact logging per case so the daily cap cannot be beaten by simultaneous requests.
create or replace function private.assert_contact_allowed(p_case uuid, p_agent uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_case public.cases; v_q jsonb; v_start time; v_end time; v_tz text;
  v_local timestamp; v_t time; v_quiet boolean; v_cap int; v_n int; v_max int;
begin
  select * into v_case from public.cases where id = p_case for update;  -- lock: one contact at a time per case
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

-- Scheduled-job health for the preflight check (server only).
create function public.cron_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', j.jobname, 'schedule', j.schedule, 'active', j.active,
      'last_status', (select d.status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
      'last_run', (select d.start_time from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1)))
    from cron.job j), '[]'::jsonb);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end $$;
revoke all on function public.cron_status() from public, anon, authenticated;
grant execute on function public.cron_status() to service_role;