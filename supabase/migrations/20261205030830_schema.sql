-- ============ EXTENSIONS, SCHEMA, ENUMS ============
create schema if not exists private;

create extension if not exists pgcrypto with schema extensions;

create type public.user_role as enum ('agent','l2_manager','l1_manager','executive');

create type public.case_status as enum ('new','assigned','in_progress','promise_made','digital_nudged','dispute','escalated','payment_pending','paid','closed');

create type public.case_channel as enum ('unrouted','field','digital');

create type public.risk_band as enum ('low','medium','high');

create type public.ptp_status as enum ('open','kept','broken');

create type public.payment_status as enum ('initiated','confirmed','failed','refunded');

create type public.nudge_channel as enum ('sms','whatsapp','email');

create type public.nudge_status as enum ('queued','sent','delivered','failed','blocked');

create type public.dispute_status as enum ('open','under_review','resolved','rejected');

create type public.proposal_status as enum ('pending','approved','rejected');

-- ============ ORG STRUCTURE ============
create table public.regions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  state text not null
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  region_id uuid not null references public.regions(id),
  name text not null,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  unique (region_id, name)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.user_role not null,
  branch_id uuid references public.branches(id),
  region_id uuid references public.regions(id),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (role = 'executive' or region_id is not null),
  check (role in ('l1_manager','executive') or branch_id is not null)
);

create table public.agent_profiles (
  agent_id uuid primary key references public.profiles(id) on delete cascade,
  home_pincode text not null check (home_pincode ~ '^[1-9][0-9]{5}$'),
  home_lat numeric(9,6),
  home_lng numeric(9,6),
  dpd_buckets text[] not null default array['0-30','31-60','61-90','90+'],
  max_active_cases int not null default 60 check (max_active_cases > 0),
  recovery_score numeric(5,2) not null default 0
);

-- ============ BORROWERS (PII SPLIT) ============
create table public.borrowers (
  id uuid primary key default gen_random_uuid(),
  masked_name text not null,
  masked_phone text not null,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  preferred_language text not null default 'en',
  nudge_consent boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.borrower_pii (
  borrower_id uuid primary key references public.borrowers(id) on delete cascade,
  full_name text not null,
  phone text not null check (phone ~ '^\+?[0-9]{10,13}$'),
  email text,
  address text
);

create table public.loan_accounts (
  id uuid primary key default gen_random_uuid(),
  account_number text not null unique,
  borrower_id uuid not null references public.borrowers(id),
  branch_id uuid not null references public.branches(id),
  product text not null,
  emi_amount numeric(12,2) not null check (emi_amount > 0),
  outstanding_amount numeric(14,2) not null check (outstanding_amount >= 0),
  overdue_amount numeric(14,2) not null check (overdue_amount >= 0),
  missed_emis int not null default 0 check (missed_emis >= 0),
  overdue_since date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ CASES ============
-- overdue_* and missed_emis are copied from loan_accounts by the intake
-- function so Execs/L1 can run dashboards without seeing raw account data.
create table public.cases (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.loan_accounts(id),
  borrower_id uuid not null references public.borrowers(id),
  branch_id uuid not null references public.branches(id),
  region_id uuid not null references public.regions(id),
  account_masked text not null,
  overdue_amount numeric(14,2) not null,
  overdue_since date not null,
  missed_emis int not null default 0,
  contact_attempts int not null default 0,
  status public.case_status not null default 'new',
  channel public.case_channel not null default 'unrouted',
  assigned_agent_id uuid references public.profiles(id),
  risk_score smallint check (risk_score between 0 and 100),
  risk_band public.risk_band,
  is_default boolean not null default false,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.cases (assigned_agent_id);

create index on public.cases (branch_id);

create index on public.cases (region_id);

create index on public.cases (status);

create index on public.cases (risk_score desc);

create table public.risk_scores (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  score smallint not null check (score between 0 and 100),
  band public.risk_band not null,
  reasons jsonb not null,
  model_version text not null,
  computed_at timestamptz not null default now()
);

create index on public.risk_scores (case_id, computed_at desc);

create table public.case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  event_type text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index on public.case_events (case_id, created_at desc);

-- ============ FIELD ACTIVITY ============
-- id has a default but the app should send a client-generated UUID so
-- offline retries are idempotent (insert ... on conflict (id) do nothing).
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  agent_id uuid not null references public.profiles(id),
  checked_in_at timestamptz not null default now(),
  lat numeric(9,6) not null check (lat between -90 and 90),
  lng numeric(9,6) not null check (lng between -180 and 180),
  accuracy_m numeric(8,2),
  outcome text,
  created_at timestamptz not null default now()
);

create index on public.visits (case_id);

create index on public.visits (agent_id, checked_in_at desc);

create table public.borrower_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  agent_id uuid not null references public.profiles(id),
  body text not null check (length(body) between 1 and 4000),
  language text not null default 'en',
  source text not null check (source in ('typed','voice')),
  sentiment smallint check (sentiment between -1 and 1),
  created_at timestamptz not null default now()
);

create index on public.borrower_notes (case_id, created_at desc);

create table public.promises_to_pay (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  promised_date date not null,
  promised_amount numeric(14,2) not null check (promised_amount > 0),
  status public.ptp_status not null default 'open',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index on public.promises_to_pay (case_id);

create index on public.promises_to_pay (status, promised_date);

-- ============ PAYMENTS ============
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id),
  amount numeric(14,2) not null check (amount > 0),
  method text not null,
  status public.payment_status not null default 'initiated',
  gateway_order_id text not null unique,
  gateway_payment_id text unique,
  receipt_url text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create index on public.payments (case_id);

-- Webhook idempotency: insert the gateway event id first; if it conflicts, skip.
create table public.payment_events (
  gateway_event_id text primary key,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

-- ============ NUDGES, DISPUTES, LEARNING LOOP, CONFIG ============
create table public.nudges (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  channel public.nudge_channel not null,
  status public.nudge_status not null default 'queued',
  blocked_reason text,
  provider_message_id text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index on public.nudges (case_id, created_at desc);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  raised_by uuid not null references public.profiles(id),
  reason text not null,
  status public.dispute_status not null default 'open',
  owner_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index on public.disputes (case_id);

create table public.weight_proposals (
  id uuid primary key default gen_random_uuid(),
  current_weights jsonb not null,
  proposed_weights jsonb not null,
  metrics jsonb not null,
  status public.proposal_status not null default 'pending',
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table public.config (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

insert into public.config (key, value, description) values
  ('default_missed_emis', '3', 'A borrower with at least this many missed EMIs is flagged as default'),
  ('field_risk_threshold', '60', 'Risk score at or above this routes to the field track'),
  ('quiet_hours', '{"start":"21:00","end":"08:00","tz":"Asia/Kolkata"}', 'No contact during this window'),
  ('nudge_caps', '{"per_day":1,"per_week":3}', 'Max nudges per borrower');

-- ============ AUDIT LOG (APPEND-ONLY, HASH-CHAINED) ============
create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  action text not null,
  entity text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  prev_hash text,
  row_hash text
);

create index on public.audit_log (entity, entity_id);

create index on public.audit_log (created_at desc);

-- ============ TRIGGER FUNCTIONS ============
create function private.touch_case() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end $$;

-- A case can never be paid/closed without a gateway-confirmed payment.
create function private.guard_paid_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('paid','closed')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    if not exists (
      select 1 from public.payments p
      where p.case_id = new.id and p.status = 'confirmed'
    ) then
      raise exception 'Case % cannot be set to % without a gateway-confirmed payment', new.id, new.status
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create function private.log_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb; v_new jsonb; v_id text; v_actor uuid;
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;
  v_id := coalesce(v_new->>'id', v_old->>'id', v_new->>'key', v_old->>'key',
                   v_new->>'agent_id', v_old->>'agent_id');
  v_actor := coalesce(auth.uid(), nullif(current_setting('app.actor_id', true), '')::uuid);
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, old_data, new_data)
  values (v_actor,
          (select role::text from public.profiles where id = v_actor),
          lower(tg_op), tg_table_name, v_id, v_old, v_new);
  return null;
end $$;

create function private.audit_chain() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_prev text;
begin
  perform pg_advisory_xact_lock(727001);  -- serialises writers so the chain stays linear
  select row_hash into v_prev from public.audit_log order by id desc limit 1;
  new.prev_hash := v_prev;
  new.row_hash := encode(extensions.digest(
    coalesce(v_prev, '') || new.id::text || extract(epoch from new.created_at)::text
    || coalesce(new.actor_id::text, '') || new.action || new.entity
    || coalesce(new.entity_id, '') || coalesce(new.old_data::text, '')
    || coalesce(new.new_data::text, ''), 'sha256'), 'hex');
  return new;
end $$;

create function private.audit_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;

create function private.recompute_default_flags() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.key = 'default_missed_emis' then
    update public.cases set is_default = (missed_emis >= (new.value #>> '{}')::int);
  end if;
  return null;
end $$;

-- ============ ATTACH TRIGGERS ============
create trigger cases_a_guard before insert or update of status on public.cases
  for each row execute function private.guard_paid_closed();

create trigger cases_b_touch before update on public.cases
  for each row execute function private.touch_case();

create trigger audit_chain_trg before insert on public.audit_log
  for each row execute function private.audit_chain();

create trigger audit_no_mutation before update or delete on public.audit_log
  for each row execute function private.audit_immutable();

create trigger audit_no_truncate before truncate on public.audit_log
  for each statement execute function private.audit_immutable();

create trigger config_recompute_default after update on public.config
  for each row execute function private.recompute_default_flags();

-- Audit every business table. borrower_pii is deliberately excluded so raw PII never lands in the log.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','agent_profiles','borrowers','loan_accounts','cases','risk_scores',
    'case_events','visits','borrower_notes','promises_to_pay','payments','nudges',
    'disputes','weight_proposals','config'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function private.log_audit()', 'audit_' || t, t);
  end loop;
end $$;
