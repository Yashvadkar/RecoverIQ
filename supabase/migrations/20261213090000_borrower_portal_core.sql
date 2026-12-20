create schema if not exists portal;
revoke all on schema portal from public, anon, authenticated;

create table portal.links (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_reason text,
  locked_until timestamptz,
  last_opened_at timestamptz,
  check (expires_at > created_at)
);
create index links_case_idx on portal.links (case_id, created_at desc);

create table portal.otps (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references portal.links(id) on delete cascade,
  channel text not null check (channel in ('sms','email')),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts int not null default 0,
  consumed_at timestamptz,
  voided_at timestamptz
);
create index otps_link_idx on portal.otps (link_id, created_at desc);

create table portal.sessions (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references portal.links(id) on delete cascade,
  session_hash text not null unique check (session_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  idle_seconds int not null default 900 check (idle_seconds between 1 and 3600),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index sessions_link_idx on portal.sessions (link_id);

create table portal.rate (
  key text primary key check (length(key) <= 200),
  window_start timestamptz not null,
  hits int not null
);

alter table portal.links enable row level security;
alter table portal.otps enable row level security;
alter table portal.sessions enable row level security;
alter table portal.rate enable row level security;
revoke all on all tables in schema portal from public, anon, authenticated;

-- session check used by every borrower read. Raises 28000 when the session is unusable.
create or replace function portal.auth_session(p_session_hash text, out o_link uuid, out o_case uuid, out o_open boolean)
language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare s portal.sessions; l portal.links; st text;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'portal_session_invalid' using errcode = '28000';
  end if;
  select * into s from portal.sessions where session_hash = p_session_hash;
  if not found or s.revoked_at is not null or s.expires_at <= now()
     or s.last_seen_at <= now() - make_interval(secs => s.idle_seconds) then
    raise exception 'portal_session_invalid' using errcode = '28000';
  end if;
  select * into l from portal.links where id = s.link_id;
  if not found or (l.locked_until is not null and l.locked_until > now()) then
    raise exception 'portal_session_invalid' using errcode = '28000';
  end if;
  update portal.sessions set last_seen_at = now() where id = s.id;
  select c.status::text into st from public.cases c where c.id = l.case_id;
  o_link := l.id; o_case := l.case_id; o_open := st not in ('paid','closed');
end $$;

create or replace function public.portal_issue_link(p_case_id uuid, p_token_hash text, p_ttl_seconds int default 604800)
returns uuid language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare v_status text; v_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid token hash' using errcode = '22023'; end if;
  if p_ttl_seconds is null or p_ttl_seconds not between 1 and 1209600 then
    raise exception 'ttl must be between 1 and 1209600 seconds' using errcode = '22023'; end if;
  select c.status::text into v_status from public.cases c where c.id = p_case_id;
  if not found then raise exception 'case not found' using errcode = 'P0002'; end if;
  if v_status in ('paid','closed') then
    raise exception 'Case is already paid or closed' using errcode = '23514'; end if;
  insert into portal.links(case_id, token_hash, expires_at)
    values (p_case_id, p_token_hash, now() + make_interval(secs => p_ttl_seconds))
    returning id into v_id;
  update portal.links l set revoked_at = now(), revoked_reason = 'superseded'
   where l.case_id = p_case_id and l.revoked_at is null
     and l.id not in (select k.id from portal.links k
                      where k.case_id = p_case_id and k.revoked_at is null
                      order by k.created_at desc limit 5);
  return v_id;
end $$;

create or replace function public.portal_resolve_link(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare l portal.links; v_masked text; v_has_email boolean;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('status', 'invalid'); end if;
  select * into l from portal.links where token_hash = p_token_hash;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if l.revoked_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if l.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  if l.locked_until is not null and l.locked_until > now() then
    return jsonb_build_object('status', 'locked',
      'retry_after_s', ceil(extract(epoch from (l.locked_until - now())))::int);
  end if;
  select b.masked_phone, (p.email is not null) into v_masked, v_has_email
    from public.cases c join public.borrowers b on b.id = c.borrower_id
    left join public.borrower_pii p on p.borrower_id = b.id
   where c.id = l.case_id;
  return jsonb_build_object('status', 'ok', 'link_id', l.id,
    'masked_phone', v_masked, 'has_email', coalesce(v_has_email, false));
end $$;

-- raw destination for the OTP sender. Server only. Never log or return to the browser.
create or replace function public.portal_contact_target(p_link_id uuid)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare r record;
begin
  select p.phone, p.email, b.preferred_language as lang into r
    from portal.links l join public.cases c on c.id = l.case_id
    join public.borrowers b on b.id = c.borrower_id
    left join public.borrower_pii p on p.borrower_id = b.id
   where l.id = p_link_id;
  if not found then return null; end if;
  return jsonb_build_object('phone', r.phone, 'email', r.email, 'language', r.lang);
end $$;

create or replace function public.portal_request_otp(p_link_id uuid, p_code_hash text, p_channel text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare l portal.links; n int; last_at timestamptz; oldest timestamptz; v_id uuid; v_exp timestamptz;
begin
  if p_channel is null or p_channel not in ('sms','email') then
    raise exception 'invalid channel' using errcode = '22023'; end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid code hash' using errcode = '22023'; end if;
  select * into l from portal.links where id = p_link_id for update;
  if not found or l.revoked_at is not null or l.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'link_unavailable'); end if;
  if l.locked_until is not null and l.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked',
      'retry_after_s', ceil(extract(epoch from (l.locked_until - now())))::int); end if;
  select max(created_at) into last_at from portal.otps where link_id = l.id;
  if last_at is not null and last_at > now() - interval '30 seconds' then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited',
      'retry_after_s', ceil(extract(epoch from (last_at + interval '30 seconds' - now())))::int); end if;
  select count(*), min(created_at) into n, oldest from portal.otps
   where link_id = l.id and created_at > now() - interval '1 hour';
  if n >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited',
      'retry_after_s', ceil(extract(epoch from (oldest + interval '1 hour' - now())))::int); end if;
  select count(*) into n from portal.otps o join portal.links k on k.id = o.link_id
   where k.case_id = l.case_id and o.created_at > now() - interval '24 hours';
  if n >= 6 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited', 'retry_after_s', 3600); end if;
  update portal.otps set voided_at = now()
   where link_id = l.id and consumed_at is null and voided_at is null;
  insert into portal.otps(link_id, channel, code_hash, expires_at)
    values (l.id, p_channel, p_code_hash, now() + interval '10 minutes')
    returning id, expires_at into v_id, v_exp;
  return jsonb_build_object('ok', true, 'otp_id', v_id, 'channel', p_channel, 'expires_at', v_exp);
end $$;

-- NOTE: wrong codes return normally (never raise) so the attempt counter is committed.
create or replace function public.portal_verify_otp(p_link_id uuid, p_code_hash text, p_session_hash text,
  p_idle_s int default 900, p_absolute_s int default 3600)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare l portal.links; o portal.otps; n int; v_exp timestamptz; v_fails int;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$'
     or p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid hash' using errcode = '22023'; end if;
  if p_idle_s not between 1 and 3600 or p_absolute_s not between 1 and 14400 then
    raise exception 'invalid session limits' using errcode = '22023'; end if;
  select * into l from portal.links where id = p_link_id for update;
  if not found or l.revoked_at is not null or l.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'link_unavailable'); end if;
  if l.locked_until is not null and l.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked',
      'retry_after_s', ceil(extract(epoch from (l.locked_until - now())))::int); end if;
  select * into o from portal.otps
   where link_id = l.id and consumed_at is null and voided_at is null
   order by created_at desc limit 1 for update;
  if not found or o.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'no_active_code'); end if;
  if o.code_hash = p_code_hash then
    update portal.otps set consumed_at = now() where id = o.id;
    insert into portal.sessions(link_id, session_hash, idle_seconds, expires_at)
      values (l.id, p_session_hash, p_idle_s, now() + make_interval(secs => p_absolute_s))
      returning expires_at into v_exp;
    update portal.links set last_opened_at = now() where id = l.id;
    return jsonb_build_object('ok', true, 'expires_at', v_exp, 'idle_seconds', p_idle_s);
  end if;
  update portal.otps set attempts = attempts + 1 where id = o.id returning attempts into n;
  if n >= 5 then
    update portal.otps set voided_at = now() where id = o.id;
    update portal.links set locked_until = now() + interval '30 minutes' where id = l.id;
    select count(*) into v_fails from portal.otps x
     where x.link_id = l.id and x.attempts >= 5 and x.created_at > now() - interval '24 hours';
    if v_fails >= 3 then
      update portal.links set revoked_at = now(), revoked_reason = 'too_many_failures' where id = l.id;
    end if;
    return jsonb_build_object('ok', false, 'reason', 'locked', 'retry_after_s', 1800);
  end if;
  return jsonb_build_object('ok', false, 'reason', 'wrong_code', 'attempts_left', 5 - n);
end $$;

create or replace function public.portal_end_session(p_session_hash text)
returns void language sql security definer set search_path = public, portal, pg_temp as $$
  update portal.sessions set revoked_at = now() where session_hash = p_session_hash and revoked_at is null;
$$;

create or replace function public.portal_summary(p_session_hash text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; r record; qh jsonb; caps jsonb; promise jsonb; dispute jsonb; pending jsonb; lender text;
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
    'open_promise', promise, 'dispute', dispute, 'pending_payment', pending,
    'contact_window', jsonb_build_object('start', qh->>'end', 'end', qh->>'start',
                                         'tz', coalesce(qh->>'tz', 'Asia/Kolkata')),
    'reminder_limits', jsonb_build_object('per_day', caps->'per_day', 'per_week', caps->'per_week'));
end $$;

create or replace function public.portal_payments(p_session_hash text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; res jsonb;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  select coalesce(jsonb_agg(jsonb_build_object('ref', t.id, 'amount', t.amount, 'method', t.method,
           'status', t.st, 'receipt_no', t.receipt_no, 'at', t.at) order by t.at desc), '[]'::jsonb) into res
    from (select p.id, p.amount, p.method, p.status::text as st, p.receipt_no,
                 coalesce(p.confirmed_at, p.created_at) as at
            from public.payments p
           where p.case_id = ctx.o_case
             and (p.status::text = 'confirmed'
                  or (p.status::text = 'initiated' and p.created_at > now() - interval '3 days'))
           order by coalesce(p.confirmed_at, p.created_at) desc limit 50) t;
  return res;
end $$;

create or replace function public.portal_receipt(p_session_hash text, p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; r record; lender text;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  select p.receipt_no, p.amount, p.method, p.confirmed_at, c.account_masked into r
    from public.payments p join public.cases c on c.id = p.case_id
   where p.id = p_payment_id and p.case_id = ctx.o_case and p.status::text = 'confirmed';
  if not found then raise exception 'receipt not found' using errcode = 'P0002'; end if;
  select value #>> '{}' into lender from public.config where key = 'lender_name';
  return jsonb_build_object('receipt_no', r.receipt_no, 'amount', r.amount, 'method', r.method,
    'paid_at', r.confirmed_at, 'account_masked', r.account_masked, 'lender_name', lender);
end $$;

-- date, channel and kind only. Never message text, never blocked or failed items.
create or replace function public.portal_messages(p_session_hash text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record; res jsonb;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  select coalesce(jsonb_agg(jsonb_build_object('at', t.at, 'channel', t.ch, 'kind', t.kind)
           order by t.at desc), '[]'::jsonb) into res
    from (select coalesce(n.sent_at, n.created_at) as at, n.channel::text as ch, n.kind
            from public.nudges n
           where n.case_id = ctx.o_case and n.status::text in ('sent','delivered')
           order by coalesce(n.sent_at, n.created_at) desc limit 50) t;
  return res;
end $$;

-- fixed-window counter for IP / route limits. Returns true while under the limit.
create or replace function public.portal_rate_hit(p_key text, p_limit int, p_window_s int)
returns boolean language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare h int;
begin
  if p_key is null or length(p_key) > 200 or p_limit < 1 or p_window_s < 1 then
    raise exception 'invalid rate key' using errcode = '22023'; end if;
  insert into portal.rate as r(key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when r.window_start <= now() - make_interval(secs => p_window_s) then now() else r.window_start end,
    hits = case when r.window_start <= now() - make_interval(secs => p_window_s) then 1 else r.hits + 1 end
  returning hits into h;
  return h <= p_limit;
end $$;

create or replace function public.portal_cleanup()
returns void language plpgsql security definer set search_path = public, portal, pg_temp as $$
begin
  delete from portal.sessions where expires_at < now() - interval '1 day' or revoked_at < now() - interval '1 day';
  delete from portal.otps where created_at < now() - interval '2 days';
  delete from portal.links where expires_at < now() - interval '30 days';
  delete from portal.rate where window_start < now() - interval '1 day';
end $$;

-- ops and test cleanup: removes every link (and its OTPs and sessions) for a case
create or replace function public.portal_purge_case(p_case_id uuid)
returns void language sql security definer set search_path = public, portal, pg_temp as $$
  delete from portal.links where case_id = p_case_id;
$$;

-- full payment or closure: no new logins. Open sessions stay read-only until they expire.
create or replace function portal.revoke_on_close()
returns trigger language plpgsql security definer set search_path = public, portal, pg_temp as $$
begin
  update portal.links set revoked_at = now(), revoked_reason = 'case_' || new.status::text
   where case_id = new.id and revoked_at is null;
  return null;
end $$;

create trigger portal_revoke_on_close
  after update of status on public.cases
  for each row
  when (new.status::text in ('paid','closed') and old.status is distinct from new.status)
  execute function portal.revoke_on_close();

-- server-only: nobody but service_role may execute these
do $$
declare f text;
begin
  foreach f in array array[
    'portal_issue_link(uuid,text,int)', 'portal_resolve_link(text)', 'portal_contact_target(uuid)',
    'portal_request_otp(uuid,text,text)', 'portal_verify_otp(uuid,text,text,int,int)',
    'portal_end_session(text)', 'portal_summary(text)', 'portal_payments(text)',
    'portal_receipt(text,uuid)', 'portal_messages(text)', 'portal_rate_hit(text,int,int)',
    'portal_cleanup()', 'portal_purge_case(uuid)']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
revoke all on function portal.auth_session(text) from public, anon, authenticated;
revoke all on function portal.revoke_on_close() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'portal-cleanup';
    perform cron.schedule('portal-cleanup', '23 21 * * *', 'select public.portal_cleanup()');
  end if;
end $$;