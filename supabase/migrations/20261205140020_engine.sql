-- ============ SCORING CONFIG ============
insert into public.config (key, value, description) values
  ('risk_weights', '{"dpd":30,"missed_emis":25,"amount":15,"broken_promises":15,"contact_attempts":5,"sentiment":10}',
   'Points per risk factor. Should sum to 100.'),
  ('risk_caps', '{"dpd_days":120,"missed_emis":6,"amount":200000,"broken_promises":3,"contact_attempts":5}',
   'Value at which a factor earns its full points.')
on conflict (key) do nothing;

-- ============ SCORE + ROUTE ============
create function public.score_cases(p_case_ids uuid[] default null, p_actor uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  w jsonb; caps jsonb; thr int;
  v_scored int := 0; v_updated int := 0;
begin
  if p_actor is not null then perform set_config('app.actor_id', p_actor::text, true); end if;

  select value into w from public.config where key = 'risk_weights';
  select value into caps from public.config where key = 'risk_caps';
  select (value #>> '{}')::int into thr from public.config where key = 'field_risk_threshold';
  if w is null or caps is null or thr is null then
    raise exception 'risk configuration is missing';
  end if;

  drop table if exists pg_temp._scored;
  create temp table _scored on commit drop as
  with base as (
    select c.id, c.risk_score as old_score, c.risk_band as old_band,
           c.overdue_amount, c.missed_emis, c.contact_attempts,
           (current_date - c.overdue_since) as dpd,
           (select count(*) from public.promises_to_pay p
             where p.case_id = c.id and p.status = 'broken') as broken,
           (select n.sentiment from public.borrower_notes n
             where n.case_id = c.id and n.sentiment is not null
             order by n.created_at desc limit 1) as sent
    from public.cases c
    where c.status not in ('paid','closed')
      and (p_case_ids is null or c.id = any (p_case_ids))
  ), pts as (
    select b.*,
      round(least(b.dpd::numeric / (caps->>'dpd_days')::numeric, 1) * (w->>'dpd')::numeric, 1) as p_dpd,
      round(least(b.missed_emis::numeric / (caps->>'missed_emis')::numeric, 1) * (w->>'missed_emis')::numeric, 1) as p_missed,
      round(least(b.overdue_amount / (caps->>'amount')::numeric, 1) * (w->>'amount')::numeric, 1) as p_amount,
      round(least(b.broken::numeric / (caps->>'broken_promises')::numeric, 1) * (w->>'broken_promises')::numeric, 1) as p_broken,
      round(least(b.contact_attempts::numeric / (caps->>'contact_attempts')::numeric, 1) * (w->>'contact_attempts')::numeric, 1) as p_contact,
      round((case when b.sent is null then 0.5 when b.sent < 0 then 1 when b.sent = 0 then 0.5 else 0 end)
            * (w->>'sentiment')::numeric, 1) as p_sent
    from base b
  ), fin as (
    select t.*,
      least(100, greatest(0, round(t.p_dpd + t.p_missed + t.p_amount + t.p_broken + t.p_contact + t.p_sent)))::smallint as score
    from pts t
  )
  select f.id, f.old_score, f.old_band, f.score,
    (case when f.score >= thr then 'high' when f.score >= thr - 20 then 'medium' else 'low' end)::public.risk_band as band,
    jsonb_build_array(
      jsonb_build_object('factor','dpd','points',f.p_dpd,'detail', f.dpd::text || ' days past due'),
      jsonb_build_object('factor','missed_emis','points',f.p_missed,'detail', f.missed_emis::text || ' missed EMIs'),
      jsonb_build_object('factor','amount','points',f.p_amount,'detail', 'overdue ₹' || round(f.overdue_amount)::text),
      jsonb_build_object('factor','broken_promises','points',f.p_broken,'detail', f.broken::text || ' broken promise(s)'),
      jsonb_build_object('factor','contact_attempts','points',f.p_contact,'detail', f.contact_attempts::text || ' contact attempt(s) without resolution'),
      jsonb_build_object('factor','sentiment','points',f.p_sent,'detail',
        case when f.sent is null then 'no borrower notes yet'
             when f.sent < 0 then 'latest borrower note is negative'
             when f.sent = 0 then 'latest borrower note is neutral'
             else 'latest borrower note is positive' end)
    ) as reasons
  from fin f;

  insert into public.risk_scores (case_id, score, band, reasons, model_version)
  select s.id, s.score, s.band, s.reasons, 'rules-v1'
  from _scored s where s.old_score is distinct from s.score;
  get diagnostics v_scored = row_count;

  insert into public.case_events (case_id, actor_id, event_type, payload)
  select s.id, p_actor, 'risk_scored', jsonb_build_object('score', s.score, 'band', s.band)
  from _scored s where s.old_score is null or s.old_band is distinct from s.band;

  -- Cases already with an agent keep their channel; their score still updates.
  update public.cases c
     set risk_score = s.score,
         risk_band = s.band,
         channel = case when c.status in ('new','digital_nudged')
                        then (case when s.score >= thr then 'field' else 'digital' end)::public.case_channel
                        else c.channel end
    from _scored s
   where s.id = c.id
     and (c.risk_score is distinct from s.score
          or c.channel = 'unrouted'
          or (c.status in ('new','digital_nudged')
              and c.channel is distinct from
                  (case when s.score >= thr then 'field' else 'digital' end)::public.case_channel));
  get diagnostics v_updated = row_count;

  return jsonb_build_object('scored', v_scored, 'updated', v_updated);
end $$;

-- ============ ALLOCATE ============
-- Cost = distance (pincode match) + 4 x load ratio - risk-weighted performance. Lowest cost wins.
create function public.allocate_cases(p_branch_id uuid default null, p_actor uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c record; a record;
  v_alloc int := 0; v_skipped int := 0; v_sample jsonb := '[]'::jsonb; v_bucket text;
begin
  if p_actor is not null then perform set_config('app.actor_id', p_actor::text, true); end if;
  perform pg_advisory_xact_lock(727002);  -- one allocation run at a time

  for c in
    select cs.id, cs.branch_id, cs.risk_score, b.pincode, (current_date - cs.overdue_since) as dpd
    from public.cases cs
    join public.borrowers b on b.id = cs.borrower_id
    where cs.channel = 'field' and cs.assigned_agent_id is null
      and cs.status in ('new','digital_nudged')
      and (p_branch_id is null or cs.branch_id = p_branch_id)
    order by cs.risk_score desc nulls last, cs.overdue_since
  loop
    v_bucket := case when c.dpd <= 30 then '0-30' when c.dpd <= 60 then '31-60'
                     when c.dpd <= 90 then '61-90' else '90+' end;

    select p.id as agent_id,
           (case when ap.home_pincode = c.pincode then 0
                 when left(ap.home_pincode, 4) = left(c.pincode, 4) then 1
                 when left(ap.home_pincode, 3) = left(c.pincode, 3) then 2 else 3 end) as proximity,
           l.active,
           (case when ap.home_pincode = c.pincode then 0
                 when left(ap.home_pincode, 4) = left(c.pincode, 4) then 1
                 when left(ap.home_pincode, 3) = left(c.pincode, 3) then 2 else 3 end)
             + 4 * (l.active::numeric / ap.max_active_cases)
             - (coalesce(c.risk_score, 50) / 100.0) * (ap.recovery_score / 50.0) as cost
      into a
      from public.profiles p
      join public.agent_profiles ap on ap.agent_id = p.id
      cross join lateral (
        select count(*) as active from public.cases x
        where x.assigned_agent_id = p.id and x.status not in ('paid','closed')
      ) l
     where p.role = 'agent' and p.is_active and p.branch_id = c.branch_id
       and v_bucket = any (ap.dpd_buckets)
       and l.active < ap.max_active_cases
     order by cost, p.id
     limit 1;

    if not found then
      v_skipped := v_skipped + 1;
      if jsonb_array_length(v_sample) < 20 then
        v_sample := v_sample || jsonb_build_object('case', c.id, 'reason', 'no agent with capacity for this DPD bucket');
      end if;
      continue;
    end if;

    update public.cases set assigned_agent_id = a.agent_id, status = 'assigned'
     where id = c.id and assigned_agent_id is null;

    insert into public.case_events (case_id, actor_id, event_type, payload)
    values (c.id, p_actor, 'allocated',
            jsonb_build_object('agent_id', a.agent_id, 'proximity', a.proximity,
                               'active_cases_before', a.active, 'dpd_bucket', v_bucket));
    v_alloc := v_alloc + 1;
  end loop;

  return jsonb_build_object('allocated', v_alloc, 'skipped', v_skipped, 'skipped_sample', v_sample);
end $$;

-- ============ REASSIGN (called with the manager's own session) ============
create function public.reassign_case(p_case_id uuid, p_agent_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.user_role := private.app_role();
  v_case public.cases;
  v_agent public.profiles;
  v_ap public.agent_profiles;
  v_active int;
begin
  if v_role is null or v_role = 'agent' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'a reason is required';
  end if;

  select * into v_case from public.cases where id = p_case_id for update;
  if not found then raise exception 'case not found'; end if;

  if not (case v_role
            when 'executive'  then true
            when 'l1_manager' then v_case.region_id = private.app_region()
            when 'l2_manager' then v_case.branch_id = private.app_branch()
            else false end) then
    raise exception 'case is outside your scope' using errcode = '42501';
  end if;
  if v_case.status in ('paid','closed') then
    raise exception 'case is already %', v_case.status;
  end if;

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
         status = case when status in ('new','digital_nudged','assigned')
                       then 'assigned'::public.case_status else status end
   where id = p_case_id;

  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (p_case_id, auth.uid(), 'reassigned',
          jsonb_build_object('from', v_case.assigned_agent_id, 'to', p_agent_id, 'reason', trim(p_reason)));
end $$;

-- ============ WORKLOAD VIEW ============
create view public.agent_workload with (security_invoker = true) as
select p.id as agent_id, p.full_name, p.branch_id, ap.home_pincode, ap.max_active_cases,
       count(c.id) filter (where c.status not in ('paid','closed')) as active_cases
from public.profiles p
join public.agent_profiles ap on ap.agent_id = p.id
left join public.cases c on c.assigned_agent_id = p.id
where p.role = 'agent' and p.is_active
group by p.id, p.full_name, p.branch_id, ap.home_pincode, ap.max_active_cases;
grant select on public.agent_workload to authenticated;

-- ============ PERMISSIONS ============
revoke all on function public.score_cases(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.score_cases(uuid[], uuid) to service_role;
revoke all on function public.allocate_cases(uuid, uuid) from public, anon, authenticated;
grant execute on function public.allocate_cases(uuid, uuid) to service_role;
revoke all on function public.reassign_case(uuid, uuid, text) from public, anon;
grant execute on function public.reassign_case(uuid, uuid, text) to authenticated;