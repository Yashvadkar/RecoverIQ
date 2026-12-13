-- ============ COLUMNS & CONFIG ============
alter table public.nudges
  add column kind text not null default 'payment_link' check (kind in ('payment_link','receipt')),
  add column payment_id uuid references public.payments(id) on delete set null,
  add column idempotency_key text unique,
  add column claimed_at timestamptz,
  add column attempts int not null default 0,
  add column error text;
create index on public.nudges (status, created_at) where status = 'queued';

insert into public.config (key, value, description) values
  ('lender_name', '"RecoverIQ Demo Bank"', 'Name shown in borrower messages')
on conflict (key) do nothing;

-- ============ RULES THAT MUST HOLD AT ENQUEUE AND AGAIN AT SEND ============
create function private.nudge_static_block(p_case uuid, p_kind text, p_at timestamptz)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_case public.cases; v_consent boolean;
  v_q jsonb; v_start time; v_end time; v_tz text; v_t time; v_quiet boolean;
begin
  select * into v_case from public.cases where id = p_case;
  if not found then return 'case_not_found'; end if;
  if p_kind = 'receipt' then return null; end if;  -- receipts are transactional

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
  return null;
end $$;

create function private.nudge_block_reason(
  p_case uuid, p_channel text, p_kind text, p_payment uuid, p_at timestamptz, p_check_payment boolean
) returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_r text; v_case public.cases; v_pii public.borrower_pii;
  v_tz text; v_day int; v_week int; v_today int; v_7d int;
begin
  v_r := private.nudge_static_block(p_case, p_kind, p_at);
  if v_r is not null then return v_r; end if;
  if p_kind not in ('payment_link','receipt') then return 'unknown_kind'; end if;
  if p_channel not in ('sms','email') then return 'channel_unavailable'; end if;

  select * into v_case from public.cases where id = p_case;
  select * into v_pii from public.borrower_pii where borrower_id = v_case.borrower_id;
  if p_channel = 'sms' and coalesce(v_pii.phone, '') = '' then return 'no_contact_channel'; end if;
  if p_channel = 'email' and coalesce(v_pii.email, '') = '' then return 'no_contact_channel'; end if;

  if p_check_payment then
    if p_kind = 'payment_link' and not exists (
      select 1 from public.payments pay
       where pay.id = p_payment and pay.case_id = p_case and pay.status = 'initiated' and pay.short_url is not null
    ) then return 'no_payment_link'; end if;
    if p_kind = 'receipt' and not exists (
      select 1 from public.payments pay
       where pay.id = p_payment and pay.case_id = p_case and pay.status = 'confirmed' and pay.receipt_no is not null
    ) then return 'no_receipt'; end if;
  end if;
  if p_kind = 'receipt' then return null; end if;

  select value->>'tz' into v_tz from public.config where key = 'quiet_hours';
  v_tz := coalesce(v_tz, 'Asia/Kolkata');
  select (value->>'per_day')::int, (value->>'per_week')::int into v_day, v_week
    from public.config where key = 'nudge_caps';
  v_day := coalesce(v_day, 1);
  v_week := coalesce(v_week, 3);

  -- Per borrower (all their accounts). Only nudges that count: queued, sent, delivered.
  select count(*) filter (where (n.created_at at time zone v_tz)::date = (now() at time zone v_tz)::date),
         count(*) filter (where n.created_at > now() - interval '7 days')
    into v_today, v_7d
    from public.nudges n join public.cases c on c.id = n.case_id
   where c.borrower_id = v_case.borrower_id and n.kind <> 'receipt'
     and n.status in ('queued','sent','delivered');
  if v_today >= v_day then return 'daily_cap'; end if;
  if v_7d >= v_week then return 'weekly_cap'; end if;
  return null;
end $$;

-- Pre-check used before creating a payment link (no link required yet).
create function public.can_nudge(p_case_id uuid, p_channel text, p_kind text default 'payment_link', p_at timestamptz default now())
returns text language sql stable security definer set search_path = '' as $$
  select private.nudge_block_reason(p_case_id, p_channel, p_kind, null, p_at, false)
$$;

-- ============ ENQUEUE (all rules checked; blocked attempts are logged) ============
create function public.enqueue_nudge(
  p_case_id uuid, p_channel text, p_kind text, p_payment_id uuid default null,
  p_idempotency_key text default null, p_actor uuid default null, p_at timestamptz default now()
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_case public.cases; v_ex public.nudges; v_reason text; v_id uuid; v_status public.nudge_status;
begin
  if p_actor is not null then perform set_config('app.actor_id', p_actor::text, true); end if;
  if p_kind not in ('payment_link','receipt') then raise exception 'unknown nudge kind'; end if;
  if p_channel not in ('sms','email','whatsapp') then raise exception 'unknown channel'; end if;

  select * into v_case from public.cases where id = p_case_id;
  if not found then raise exception 'case not found'; end if;
  -- One borrower at a time, so concurrent runs cannot slip past the cap.
  perform pg_advisory_xact_lock(hashtextextended(v_case.borrower_id::text, 0));

  if p_idempotency_key is not null then
    select * into v_ex from public.nudges where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object('nudge_id', v_ex.id, 'status', v_ex.status, 'reason', v_ex.blocked_reason, 'reused', true);
    end if;
  end if;

  v_reason := private.nudge_block_reason(p_case_id, p_channel, p_kind, p_payment_id, p_at, true);
  v_status := (case when v_reason is null then 'queued' else 'blocked' end)::public.nudge_status;

  insert into public.nudges (case_id, channel, kind, payment_id, status, blocked_reason, idempotency_key)
  values (p_case_id, p_channel::public.nudge_channel, p_kind, p_payment_id, v_status, v_reason, p_idempotency_key)
  returning id into v_id;

  if v_reason is not null then
    insert into public.case_events (case_id, actor_id, event_type, payload)
    values (p_case_id, p_actor, 'nudge_blocked',
            jsonb_build_object('nudge_id', v_id, 'channel', p_channel, 'kind', p_kind, 'reason', v_reason));
  end if;
  return jsonb_build_object('nudge_id', v_id, 'status', v_status, 'reason', v_reason, 'reused', false);
end $$;

-- ============ CLAIM FOR SENDING (re-checks the rules; returns what the server needs to send) ============
create function public.claim_nudges(p_limit int default 10, p_at timestamptz default now(), p_case_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.nudges; v_reason text; v_out jsonb := '[]'::jsonb; v_item jsonb; v_lender text;
begin
  select value #>> '{}' into v_lender from public.config where key = 'lender_name';
  v_lender := coalesce(v_lender, 'RecoverIQ');

  for r in
    select n.* from public.nudges n
     where n.status = 'queued'
       and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
       and (p_case_ids is null or n.case_id = any (p_case_ids))
     order by n.created_at
     limit greatest(p_limit, 1)
     for update skip locked
  loop
    v_reason := private.nudge_static_block(r.case_id, r.kind, p_at);
    if v_reason is null and r.kind = 'payment_link' and not exists (
      select 1 from public.payments p where p.id = r.payment_id and p.status = 'initiated'
    ) then v_reason := 'link_unavailable'; end if;

    if v_reason is not null then
      update public.nudges set status = 'blocked', blocked_reason = v_reason, claimed_at = null where id = r.id;
      insert into public.case_events (case_id, event_type, payload)
      values (r.case_id, 'nudge_blocked', jsonb_build_object('nudge_id', r.id, 'channel', r.channel, 'kind', r.kind, 'reason', v_reason));
      continue;
    end if;

    select jsonb_build_object(
             'id', r.id, 'channel', r.channel, 'kind', r.kind,
             'language', coalesce(b.preferred_language, 'en'),
             'to', case r.channel when 'sms' then pii.phone when 'email' then pii.email end,
             'name', split_part(trim(pii.full_name), ' ', 1),
             'account', c.account_masked,
             'amount', coalesce(pay.amount, c.overdue_amount - c.amount_recovered),
             'link', pay.short_url, 'receipt', pay.receipt_no,
             'lender', v_lender, 'attempt', r.attempts)
      into v_item
      from public.cases c
      join public.borrowers b on b.id = c.borrower_id
      left join public.borrower_pii pii on pii.borrower_id = c.borrower_id
      left join public.payments pay on pay.id = r.payment_id
     where c.id = r.case_id;

    if coalesce(v_item->>'to', '') = '' then
      update public.nudges set status = 'blocked', blocked_reason = 'no_contact_channel', claimed_at = null where id = r.id;
      continue;
    end if;

    update public.nudges set claimed_at = now() where id = r.id;
    v_out := v_out || jsonb_build_array(v_item);
  end loop;
  return v_out;
end $$;

-- ============ RECORD THE OUTCOME OF A SEND ============
create function public.mark_nudge(p_id uuid, p_status text, p_provider_id text default null, p_detail text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.nudges;
begin
  select * into r from public.nudges where id = p_id for update;
  if not found then raise exception 'nudge not found'; end if;
  if r.status <> 'queued' then return; end if;  -- only queued nudges move; repeats are harmless

  if p_status = 'sent' then
    update public.nudges
       set status = 'sent', sent_at = now(), provider_message_id = p_provider_id, claimed_at = null, error = null
     where id = p_id;
    update public.cases set status = 'digital_nudged'
     where id = r.case_id and status = 'new' and channel = 'digital' and r.kind = 'payment_link';
    insert into public.case_events (case_id, event_type, payload)
    values (r.case_id, 'nudge_sent', jsonb_build_object('nudge_id', p_id, 'channel', r.channel, 'kind', r.kind));

  elsif p_status = 'retry' then
    if r.attempts + 1 >= 3 then
      update public.nudges set status = 'failed', attempts = r.attempts + 1, error = left(p_detail, 300), claimed_at = null where id = p_id;
      insert into public.case_events (case_id, event_type, payload)
      values (r.case_id, 'nudge_failed', jsonb_build_object('nudge_id', p_id, 'channel', r.channel, 'kind', r.kind, 'error', left(p_detail, 100)));
    else
      update public.nudges set attempts = r.attempts + 1, error = left(p_detail, 300), claimed_at = null where id = p_id;
    end if;

  elsif p_status = 'failed' then
    update public.nudges set status = 'failed', error = left(p_detail, 300), claimed_at = null where id = p_id;
    insert into public.case_events (case_id, event_type, payload)
    values (r.case_id, 'nudge_failed', jsonb_build_object('nudge_id', p_id, 'channel', r.channel, 'kind', r.kind, 'error', left(p_detail, 100)));

  elsif p_status = 'blocked' then
    update public.nudges set status = 'blocked', blocked_reason = p_detail, claimed_at = null where id = p_id;
    insert into public.case_events (case_id, event_type, payload)
    values (r.case_id, 'nudge_blocked', jsonb_build_object('nudge_id', p_id, 'channel', r.channel, 'kind', r.kind, 'reason', p_detail));

  else
    raise exception 'unknown status %', p_status;
  end if;
end $$;

-- ============ SYSTEM-CREATED PAYMENT FOR DIGITAL SELF-CURE ============
create function public.begin_system_payment(p_payment_id uuid, p_case_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_case public.cases; v_remaining numeric; v_existing public.payments;
begin
  select * into v_case from public.cases where id = p_case_id for update;
  if not found then raise exception 'case not found'; end if;
  if v_case.status in ('paid','closed') then raise exception 'case is already %', v_case.status; end if;
  v_remaining := v_case.overdue_amount - v_case.amount_recovered;
  if v_remaining <= 0 then raise exception 'nothing left to collect'; end if;

  select * into v_existing from public.payments
   where case_id = p_case_id and status = 'initiated' and amount = v_remaining
     and created_at > now() - interval '24 hours'
   order by created_at desc limit 1;
  if found then
    return jsonb_build_object('payment_id', v_existing.id, 'short_url', v_existing.short_url, 'amount', v_remaining, 'reused', true);
  end if;

  insert into public.payments (id, case_id, amount, method, status, gateway_order_id)
  values (p_payment_id, p_case_id, v_remaining, 'payment_link', 'initiated', 'pending:' || p_payment_id::text);
  return jsonb_build_object('payment_id', p_payment_id, 'amount', v_remaining, 'reused', false);
end $$;

-- ============ PERMISSIONS: server only ============
revoke all on function public.can_nudge(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.can_nudge(uuid, text, text, timestamptz) to service_role;
revoke all on function public.enqueue_nudge(uuid, text, text, uuid, text, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.enqueue_nudge(uuid, text, text, uuid, text, uuid, timestamptz) to service_role;
revoke all on function public.claim_nudges(int, timestamptz, uuid[]) from public, anon, authenticated;
grant execute on function public.claim_nudges(int, timestamptz, uuid[]) to service_role;
revoke all on function public.mark_nudge(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.mark_nudge(uuid, text, text, text) to service_role;
revoke all on function public.begin_system_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.begin_system_payment(uuid, uuid) to service_role;