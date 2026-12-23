-- Reconcile the recorded balance on settlement even when a service sets the
-- status directly. Partial payments must never satisfy the settlement guard.
create or replace function private.guard_paid_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare total numeric;
begin
  if new.status in ('paid','closed') and
     (tg_op = 'INSERT' or old.status is distinct from new.status) then
    select sum(amount) into total from public.payments
     where case_id = new.id and status = 'confirmed';
    if total is null or total < new.overdue_amount then
      raise exception 'Confirmed payments do not cover the overdue balance' using errcode = '23514';
    end if;
    new.amount_recovered := total;
  end if;
  return new;
end $$;

-- sweep_promises owns the transition from open to broken, including payment checks.
create function public.escalate_broken_promise(p_case_id uuid, p_promise_id uuid, p_actor uuid)
returns public.cases language plpgsql security invoker set search_path = '' as $$
declare c public.cases;
begin
  select * into c from public.cases where id = p_case_id for update;
  if not found or not exists (
    select 1 from public.profiles p where p.id = p_actor and p.is_active and
      (p.role = 'executive' or (p.role = 'l1_manager' and p.region_id = c.region_id)
       or (p.role = 'l2_manager' and p.branch_id = c.branch_id))
  ) then
    raise exception 'Case unavailable' using errcode = '42501';
  end if;
  if c.status in ('paid','closed','dispute','promise_made') or c.amount_recovered >= c.overdue_amount then
    raise exception 'Case is no longer eligible for escalation' using errcode = '23514';
  end if;
  perform 1 from public.promises_to_pay p
    where p.id = p_promise_id and p.case_id = c.id and p.status = 'broken'
      and p.promised_date < (now() at time zone 'Asia/Kolkata')::date
      and not exists (select 1 from public.promises_to_pay newer
        where newer.case_id = c.id and newer.created_at > p.created_at)
    for update;
  if not found then
    raise exception 'Only the latest overdue, broken promise can be escalated' using errcode = '23514';
  end if;
  if exists (select 1 from public.case_events where case_id = c.id
    and event_type = 'broken_ptp_escalated' and payload->>'ptpId' = p_promise_id::text) then
    return c;
  end if;
  perform set_config('app.actor_id', p_actor::text, true);
  update public.cases set status = 'escalated', channel = 'field' where id = c.id returning * into c;
  insert into public.case_events (case_id, actor_id, event_type, payload)
    values (c.id, p_actor, 'broken_ptp_escalated', jsonb_build_object('ptpId', p_promise_id));
  return c;
end $$;
revoke all on function public.escalate_broken_promise(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.escalate_broken_promise(uuid,uuid,uuid) to service_role;

-- Keep one row per visible case before aggregating defaults. Use the same
-- five most recent scored notes per case as case_sentiment.
create view public.regional_city_metrics with (security_invoker = true) as
select b.state, b.city, case when count(n.score) >= coalesce(
         (select (value->>'min_borrowers')::int from public.config where key = 'sentiment_thresholds'), 3)
       then round(avg(n.score), 2) end as avg_sentiment,
       sum(n.total)::int as notes_count, sum(n.pos)::int as positive_count,
       sum(n.neg)::int as negative_count,
       round(100.0 * count(*) filter (where c.is_default) / count(*), 2) as default_rate_pct
  from public.cases c join public.borrowers b on b.id = c.borrower_id
  cross join lateral (
    select round(avg(x.sentiment)::numeric, 2) as score, count(*) as total,
           count(*) filter (where x.sentiment > 0) as pos,
           count(*) filter (where x.sentiment < 0) as neg
      from (select sentiment from public.borrower_notes
            where case_id = c.id and sentiment is not null
            order by recorded_at desc, id desc limit 5) x
  ) n
 group by b.state, b.city;
grant select on public.regional_city_metrics to authenticated;
