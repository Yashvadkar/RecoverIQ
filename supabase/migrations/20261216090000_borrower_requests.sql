-- Borrower-raised disputes and help requests (callback, hardship, extension, settlement) from the portal.

-- 1) A dispute can now be raised by a borrower through the portal (no staff user behind it).
alter table public.disputes alter column raised_by drop not null;
alter table public.disputes add column if not exists source text not null default 'staff';
alter table public.disputes drop constraint if exists disputes_source_check;
alter table public.disputes add constraint disputes_source_check
  check (source in ('staff', 'borrower') and (source = 'borrower' or raised_by is not null));
-- staff inserts stay exactly as before and can never claim to be borrower-raised
alter policy disputes_insert on public.disputes
  with check (raised_by = (select auth.uid()) and source = 'staff'
              and exists (select 1 from public.cases c where c.id = disputes.case_id));

-- 2) Help requests. Staff can read them (agents and L2 managers); all writes go through the functions below.
create table if not exists public.assistance_requests (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  kind text not null check (kind in ('callback', 'hardship', 'extension', 'settlement')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'declined')),
  note text check (note is null or length(note) <= 300),
  preferred_window text check (preferred_window is null or preferred_window in ('morning', 'afternoon', 'evening')),
  owner_id uuid references public.profiles(id),
  source text not null default 'borrower' check (source = 'borrower'),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_note text check (resolution_note is null or length(resolution_note) <= 500)
);
create unique index if not exists assistance_one_open_per_kind
  on public.assistance_requests (case_id, kind) where status in ('open', 'in_progress');
create index if not exists assistance_owner_idx on public.assistance_requests (owner_id, status);
create index if not exists assistance_case_idx on public.assistance_requests (case_id, created_at desc);

alter table public.assistance_requests enable row level security;
drop policy if exists assistance_select on public.assistance_requests;
create policy assistance_select on public.assistance_requests for select to authenticated
  using (
    exists (select 1 from public.profiles p
             where p.id = (select auth.uid()) and p.is_active and p.role::text in ('agent', 'l2_manager'))
    and exists (select 1 from public.cases c where c.id = assistance_requests.case_id)
  );
revoke all on public.assistance_requests from anon, authenticated;
grant select on public.assistance_requests to authenticated;
grant select, insert, update, delete on public.assistance_requests to service_role;

create or replace view public.assistance_worklist with (security_invoker = true) as
  select r.id, r.case_id, r.kind, r.status, r.note, r.preferred_window, r.owner_id,
         r.created_at, r.resolved_at, r.resolution_note,
         c.account_masked, c.masked_name, c.city, c.amount_remaining, c.dpd
    from public.assistance_requests r
    join public.case_overview c on c.id = r.case_id;
revoke all on public.assistance_worklist from anon;
grant select on public.assistance_worklist to authenticated;

-- 3) Borrower actions (server only, bound to a portal session)
create or replace function public.portal_raise_dispute(p_session_hash text, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; v_reason text;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  if not ctx.o_open then return jsonb_build_object('ok', false, 'reason', 'case_closed'); end if;
  v_reason := btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g'));
  if length(v_reason) < 5 or length(v_reason) > 500 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_reason'); end if;
  perform 1 from public.cases c where c.id = ctx.o_case for update;   -- one dispute at a time per case
  if exists (select 1 from public.disputes d
              where d.case_id = ctx.o_case and d.status::text in ('open', 'under_review')) then
    return jsonb_build_object('ok', false, 'reason', 'already_open'); end if;
  begin
    -- the existing triggers route it to the branch manager, set the case to 'dispute' and log the event
    insert into public.disputes (case_id, raised_by, source, reason)
      values (ctx.o_case, null, 'borrower', v_reason);
  exception
    when sqlstate '23514' then return jsonb_build_object('ok', false, 'reason', 'case_closed');
    when others then
      raise warning 'portal dispute failed: %', sqlstate;
      return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end;
  return jsonb_build_object('ok', true, 'status', 'open');
end $$;

create or replace function public.portal_request_help(p_session_hash text, p_kind text,
  p_note text default null, p_window text default null)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; cs public.cases; v_note text; v_owner uuid; n int; v_id uuid;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  if not ctx.o_open then return jsonb_build_object('ok', false, 'reason', 'case_closed'); end if;
  if p_kind is null or p_kind not in ('callback', 'hardship', 'extension', 'settlement') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_kind'); end if;
  if p_window is not null and p_window not in ('morning', 'afternoon', 'evening') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_window'); end if;
  v_note := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]', ' ', 'g')), '');
  if v_note is not null and length(v_note) > 300 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_note'); end if;

  select * into cs from public.cases where id = ctx.o_case for update;
  if exists (select 1 from public.assistance_requests r
              where r.case_id = cs.id and r.kind = p_kind and r.status in ('open', 'in_progress')) then
    return jsonb_build_object('ok', false, 'reason', 'already_open'); end if;
  select count(*) into n from public.assistance_requests r
   where r.case_id = cs.id and r.created_at > now() - interval '24 hours';
  if n >= 6 then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;

  -- owner: the branch L2 manager with the fewest open requests, else a regional L1 manager (as for disputes)
  select p.id into v_owner from public.profiles p
   where p.role::text = 'l2_manager' and p.is_active and p.branch_id = cs.branch_id
   order by (select count(*) from public.assistance_requests r
              where r.owner_id = p.id and r.status in ('open', 'in_progress')), p.id
   limit 1;
  if v_owner is null then
    select p.id into v_owner from public.profiles p
     where p.role::text = 'l1_manager' and p.is_active and p.region_id = cs.region_id
     order by p.id limit 1;
  end if;
  if v_owner is null then return jsonb_build_object('ok', false, 'reason', 'unavailable'); end if;

  insert into public.assistance_requests (case_id, kind, note, preferred_window, owner_id)
    values (cs.id, p_kind, v_note, p_window, v_owner) returning id into v_id;
  insert into public.case_events (case_id, actor_id, event_type, payload)
    values (cs.id, null, 'assistance_requested',
            jsonb_build_object('request_id', v_id, 'kind', p_kind, 'owner_id', v_owner));
  return jsonb_build_object('ok', true, 'kind', p_kind, 'status', 'open');
end $$;

-- 4) Staff: the assigned manager (or an executive) works the request
create or replace function public.resolve_assistance_request(p_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid := auth.uid(); v_role text; r public.assistance_requests; v_note text;
begin
  select p.role::text into v_role from public.profiles p where p.id = v_user and p.is_active;
  if v_role is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('in_progress', 'resolved', 'declined') then
    raise exception 'status must be in_progress, resolved or declined' using errcode = '22023'; end if;
  select * into r from public.assistance_requests where id = p_id for update;
  if not found then raise exception 'request not found' using errcode = 'P0002'; end if;
  if v_role <> 'executive' and r.owner_id is distinct from v_user then
    raise exception 'only the assigned manager can update this request' using errcode = '42501'; end if;
  if r.status in ('resolved', 'declined') then
    raise exception 'request is already closed' using errcode = '23514'; end if;
  v_note := nullif(btrim(coalesce(p_note, '')), '');
  if v_note is not null and length(v_note) > 500 then
    raise exception 'note is too long' using errcode = '22023'; end if;
  if p_status in ('resolved', 'declined') and (v_note is null or length(v_note) < 5) then
    raise exception 'a note of at least 5 characters is required' using errcode = '23514'; end if;
  update public.assistance_requests
     set status = p_status, resolution_note = coalesce(v_note, resolution_note),
         resolved_at = case when p_status in ('resolved', 'declined') then now() end
   where id = p_id;
  insert into public.case_events (case_id, actor_id, event_type, payload)
    values (r.case_id, v_user, 'assistance_updated', jsonb_build_object('request_id', p_id, 'status', p_status));
end $$;

-- 5) The borrower summary now includes the status of their requests (never the staff notes)
create or replace function public.portal_summary(p_session_hash text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; r record; qh jsonb; caps jsonb; promise jsonb; dispute jsonb; pending jsonb; reqs jsonb; lender text;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  select c.account_masked, c.overdue_amount, c.amount_recovered,
         greatest(c.overdue_amount - c.amount_recovered, 0) as remaining,
         c.missed_emis, c.overdue_since, c.status::text as st,
         b.masked_name, b.preferred_language,
         la.product, la.emi_amount, la.outstanding_amount
    into r
    from public.cases c join public.borrowers b on b.id = c.borrower_id
    left join public.loan_accounts la on la.id = c.account_id
   where c.id = ctx.o_case;
  select value into qh from public.config where key = 'quiet_hours';
  select value into caps from public.config where key = 'nudge_caps';
  select value #>> '{}' into lender from public.config where key = 'lender_name';
  select jsonb_build_object('date', promised_date, 'amount', promised_amount) into promise
    from public.promises_to_pay where case_id = ctx.o_case and status::text = 'open' limit 1;
  select jsonb_build_object('status', status::text, 'raised_at', created_at, 'resolved_at', resolved_at) into dispute
    from public.disputes where case_id = ctx.o_case order by created_at desc limit 1;
  select jsonb_build_object('amount', amount, 'created_at', created_at, 'url', short_url) into pending
    from public.payments
   where case_id = ctx.o_case and status::text = 'initiated' and short_url is not null
     and created_at > now() - interval '3 days'
   order by created_at desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('kind', t.kind, 'status', t.status,
           'created_at', t.created_at, 'resolved_at', t.resolved_at) order by t.created_at desc), '[]'::jsonb) into reqs
    from (select kind, status, created_at, resolved_at from public.assistance_requests
           where case_id = ctx.o_case order by created_at desc limit 10) t;
  return jsonb_build_object(
    'lender_name', lender,
    'status', case r.st when 'paid' then 'paid' when 'closed' then 'closed'
                        when 'dispute' then 'dispute_under_review'
                        when 'promise_made' then 'promise_recorded' else 'payment_due' end,
    'case_open', ctx.o_open,
    'account_masked', r.account_masked, 'masked_name', r.masked_name, 'language', r.preferred_language,
    'product', r.product, 'emi_amount', r.emi_amount, 'outstanding_amount', r.outstanding_amount,
    'overdue_amount', r.overdue_amount, 'amount_recovered', r.amount_recovered, 'amount_remaining', r.remaining,
    'missed_emis', r.missed_emis, 'overdue_since', r.overdue_since,
    'days_past_due', greatest(0, (now() at time zone 'Asia/Kolkata')::date - r.overdue_since),
    'open_promise', promise, 'dispute', dispute, 'pending_payment', pending, 'requests', reqs,
    'contact_window', jsonb_build_object('start', qh->>'end', 'end', qh->>'start',
                                         'tz', coalesce(qh->>'tz', 'Asia/Kolkata')),
    'reminder_limits', jsonb_build_object('per_day', caps->'per_day', 'per_week', caps->'per_week'));
end $$;

revoke all on function public.portal_raise_dispute(text, text) from public, anon, authenticated;
grant execute on function public.portal_raise_dispute(text, text) to service_role;
revoke all on function public.portal_request_help(text, text, text, text) from public, anon, authenticated;
grant execute on function public.portal_request_help(text, text, text, text) to service_role;
revoke all on function public.resolve_assistance_request(uuid, text, text) from public, anon;
grant execute on function public.resolve_assistance_request(uuid, text, text) to authenticated;
