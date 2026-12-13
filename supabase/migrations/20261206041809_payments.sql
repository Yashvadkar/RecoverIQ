-- ============ COLUMNS ============
alter table public.payments
  add column short_url text,
  add column created_by uuid references public.profiles(id),
  add column receipt_no text unique,
  add column failure_reason text;

alter table public.cases
  add column amount_recovered numeric(14,2) not null default 0 check (amount_recovered >= 0);

create sequence public.receipt_seq;

-- ============ BEGIN A PAYMENT (validates in the database, records the real actor) ============
create function public.begin_payment(p_payment_id uuid, p_case_id uuid, p_amount numeric, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_case public.cases; v_role public.user_role; v_branch uuid; v_existing public.payments;
begin
  perform set_config('app.actor_id', p_actor::text, true);

  select role, branch_id into v_role, v_branch from public.profiles where id = p_actor and is_active;
  if v_role is null then raise exception 'not allowed' using errcode = '42501'; end if;

  select * into v_case from public.cases where id = p_case_id for update;
  if not found then raise exception 'case not found'; end if;
  if not ((v_role = 'agent' and v_case.assigned_agent_id = p_actor)
       or (v_role = 'l2_manager' and v_case.branch_id = v_branch)) then
    raise exception 'not allowed to collect a payment on this case' using errcode = '42501';
  end if;
  if v_case.status in ('paid','closed') then raise exception 'case is already %', v_case.status; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if p_amount > (v_case.overdue_amount - v_case.amount_recovered) then
    raise exception 'amount exceeds the remaining overdue amount';
  end if;

  -- A double tap returns the same payment instead of creating a second link.
  select * into v_existing from public.payments
   where case_id = p_case_id and status = 'initiated' and amount = p_amount
     and created_at > now() - interval '24 hours'
   order by created_at desc limit 1;
  if found then
    return jsonb_build_object('payment_id', v_existing.id, 'short_url', v_existing.short_url, 'reused', true);
  end if;

  insert into public.payments (id, case_id, amount, method, status, gateway_order_id, created_by)
  values (p_payment_id, p_case_id, p_amount, 'payment_link', 'initiated', 'pending:' || p_payment_id::text, p_actor);
  return jsonb_build_object('payment_id', p_payment_id, 'reused', false);
end $$;

-- ============ APPLY A VERIFIED GATEWAY EVENT (idempotent, one transaction) ============
create function public.apply_payment_event(p_event_id text, p_event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_type text := p_event->>'event';
  v_link text := p_event #>> '{payload,payment_link,entity,id}';
  v_ref text := p_event #>> '{payload,payment_link,entity,reference_id}';
  v_pay_id text := p_event #>> '{payload,payment,entity,id}';
  v_paise numeric := (p_event #>> '{payload,payment,entity,amount}')::numeric;
  v_method text := p_event #>> '{payload,payment,entity,method}';
  v_pstatus text := p_event #>> '{payload,payment,entity,status}';
  v_rows int; v_pay public.payments; v_case_id uuid;
  v_total numeric; v_due numeric; v_receipt text; v_result jsonb;
begin
  if p_event_id is null or p_event_id = '' then raise exception 'event id is required'; end if;

  insert into public.payment_events (gateway_event_id, payload) values (p_event_id, p_event)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return jsonb_build_object('result', 'duplicate'); end if;

  if v_type = 'payment_link.paid' then
    if v_link is null or v_pay_id is null or v_paise is null then
      v_result := jsonb_build_object('result', 'ignored', 'reason', 'missing fields');
    else
      select * into v_pay from public.payments
       where gateway_order_id = v_link or (v_ref is not null and id::text = v_ref)
       order by (gateway_order_id = v_link) desc
       limit 1 for update;

      if not found then
        v_result := jsonb_build_object('result', 'unmatched');
      elsif v_pay.status = 'confirmed' then
        v_result := jsonb_build_object('result', 'already_confirmed');
      elsif v_pstatus is distinct from 'captured' then
        v_result := jsonb_build_object('result', 'ignored', 'reason', 'payment not captured');
      elsif v_paise <> round(v_pay.amount * 100) then
        insert into public.case_events (case_id, event_type, payload)
        values (v_pay.case_id, 'payment_amount_mismatch',
                jsonb_build_object('payment_id', v_pay.id, 'expected_paise', round(v_pay.amount * 100),
                                   'received_paise', v_paise, 'gateway_payment_id', v_pay_id));
        v_result := jsonb_build_object('result', 'mismatch');
      else
        v_receipt := 'RIQ-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYYMMDD') || '-'
                     || lpad(nextval('public.receipt_seq')::text, 6, '0');
        update public.payments
           set status = 'confirmed', gateway_order_id = v_link, gateway_payment_id = v_pay_id,
               method = coalesce(v_method, method), confirmed_at = now(),
               receipt_no = v_receipt, failure_reason = null
         where id = v_pay.id;

        select overdue_amount into v_due from public.cases where id = v_pay.case_id for update;
        select coalesce(sum(amount), 0) into v_total from public.payments
         where case_id = v_pay.case_id and status = 'confirmed';
        update public.cases
           set amount_recovered = v_total,
               status = case when v_total >= v_due and status <> 'closed'
                             then 'paid'::public.case_status else status end
         where id = v_pay.case_id;

        insert into public.case_events (case_id, event_type, payload)
        values (v_pay.case_id, 'payment_confirmed',
                jsonb_build_object('payment_id', v_pay.id, 'amount', v_pay.amount, 'receipt_no', v_receipt,
                                   'method', v_method, 'amount_recovered', v_total,
                                   'fully_recovered', v_total >= v_due));
        v_result := jsonb_build_object('result', 'confirmed', 'receipt_no', v_receipt,
                                       'case_id', v_pay.case_id, 'fully_recovered', v_total >= v_due);
      end if;
    end if;

  elsif v_type in ('payment_link.expired', 'payment_link.cancelled') then
    update public.payments
       set status = 'failed',
           failure_reason = case v_type when 'payment_link.expired' then 'link_expired' else 'link_cancelled' end
     where (gateway_order_id = v_link or (v_ref is not null and id::text = v_ref)) and status = 'initiated'
    returning case_id into v_case_id;
    if v_case_id is not null then
      insert into public.case_events (case_id, event_type, payload)
      values (v_case_id, 'payment_failed', jsonb_build_object('reason', v_type));
    end if;
    v_result := jsonb_build_object('result', case when v_case_id is null then 'ignored' else 'failed' end);

  else
    v_result := jsonb_build_object('result', 'ignored', 'reason', 'event type not handled');
  end if;

  update public.payment_events set processed_at = now() where gateway_event_id = p_event_id;
  return v_result;
end $$;

revoke all on function public.begin_payment(uuid, uuid, numeric, uuid) from public, anon, authenticated;
grant execute on function public.begin_payment(uuid, uuid, numeric, uuid) to service_role;
revoke all on function public.apply_payment_event(text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_payment_event(text, jsonb) to service_role;

-- ============ EXPOSE THE NEW COLUMNS TO THE UI ============
create or replace view public.case_overview with (security_invoker = true) as
select
  c.id, c.account_masked, c.status, c.channel, c.risk_score, c.risk_band, c.is_default,
  c.assigned_agent_id, c.branch_id, c.region_id, c.overdue_amount, c.missed_emis,
  c.overdue_since, c.contact_attempts,
  (current_date - c.overdue_since) as dpd,
  case
    when (current_date - c.overdue_since) <= 30 then '0-30'
    when (current_date - c.overdue_since) <= 60 then '31-60'
    when (current_date - c.overdue_since) <= 90 then '61-90'
    else '90+' end as dpd_bucket,
  b.masked_name, b.masked_phone, b.city, b.state, b.pincode,
  c.amount_recovered,
  (c.overdue_amount - c.amount_recovered) as amount_remaining
from public.cases c
join public.borrowers b on b.id = c.borrower_id;

drop view public.case_worklist;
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