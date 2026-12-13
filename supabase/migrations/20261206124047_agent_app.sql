-- ============ TRANSCRIPTION LOG (metadata only: rate limiting and audit; no audio, no text) ============
create table public.transcriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  provider text not null,
  language_requested text,
  language_detected text,
  audio_bytes int not null,
  chars int,
  status text not null check (status in ('ok','error')),
  error_code text,
  created_at timestamptz not null default now()
);
create index on public.transcriptions (user_id, created_at desc);
alter table public.transcriptions enable row level security;  -- no policies, no grants: server only

-- ============ case_overview gains preferred_language ============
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
  (c.overdue_amount - c.amount_recovered) as amount_remaining,
  b.preferred_language
from public.cases c
join public.borrowers b on b.id = c.borrower_id;

-- ============ case_worklist gains contacts_today and contact_cap ============
-- "Today" uses the same timezone as the database contact cap, so the UI and the rule always agree.
drop view public.case_worklist;
create view public.case_worklist with (security_invoker = true) as
with cfg as (
  select coalesce((select value->>'tz' from public.config where key = 'quiet_hours'), 'Asia/Kolkata') as tz,
         coalesce((select (value->>'per_day')::int from public.config where key = 'agent_contact_caps'), 3) as cap
)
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
       end as next_action,
       ct.contacts_today,
       cfg.cap as contact_cap
from public.case_overview o
cross join cfg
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
) pp on true
left join lateral (
  select (
    (select count(*) from public.visits v
      where v.case_id = o.id
        and (v.checked_in_at at time zone cfg.tz)::date = (now() at time zone cfg.tz)::date)
  + (select count(*) from public.call_logs c
      where c.case_id = o.id
        and (c.called_at at time zone cfg.tz)::date = (now() at time zone cfg.tz)::date)
  )::int as contacts_today
) ct on true;
grant select on public.case_worklist to authenticated;