-- ============ LOCK EVERYTHING DOWN FIRST ============
revoke all on all tables in schema public from anon, authenticated;

revoke all on all sequences in schema public from anon, authenticated;

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ============ HELPERS (security definer, so no RLS recursion) ============
create function private.app_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and is_active
$$;

create function private.app_branch() returns uuid
language sql stable security definer set search_path = '' as $$
  select branch_id from public.profiles where id = (select auth.uid()) and is_active
$$;

create function private.app_region() returns uuid
language sql stable security definer set search_path = '' as $$
  select region_id from public.profiles where id = (select auth.uid()) and is_active
$$;

grant usage on schema private to authenticated;

grant execute on function private.app_role(), private.app_branch(), private.app_region() to authenticated;

-- ============ READ GRANTS ============
grant select on
  public.regions, public.branches, public.profiles, public.agent_profiles,
  public.borrowers, public.borrower_pii, public.loan_accounts, public.cases,
  public.case_events, public.risk_scores, public.visits, public.borrower_notes,
  public.promises_to_pay, public.payments, public.nudges, public.disputes,
  public.config, public.weight_proposals, public.audit_log
to authenticated;

-- The ONLY direct browser writes allowed. Everything else goes through server code.
grant insert on public.visits, public.borrower_notes, public.promises_to_pay, public.disputes to authenticated;

-- ============ POLICIES ============
create policy ref_regions on public.regions for select to authenticated using (true);

create policy ref_branches on public.branches for select to authenticated using (true);

create policy ref_config on public.config for select to authenticated using (true);

create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or case (select private.app_role())
       when 'executive'  then true
       when 'l1_manager' then region_id = (select private.app_region())
       when 'l2_manager' then branch_id = (select private.app_branch())
       else false end
);

create policy agent_profiles_select on public.agent_profiles for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = agent_profiles.agent_id)
);

-- Cases: Agent = own, L2 = branch, L1 = region, Executive = all
create policy cases_select on public.cases for select to authenticated using (
  case (select private.app_role())
    when 'executive'  then true
    when 'l1_manager' then region_id = (select private.app_region())
    when 'l2_manager' then branch_id = (select private.app_branch())
    when 'agent'      then assigned_agent_id = (select auth.uid())
    else false end
);

-- Masked borrower data: anyone who can see the case
create policy borrowers_select on public.borrowers for select to authenticated using (
  exists (select 1 from public.cases c where c.borrower_id = borrowers.id)
);

-- Raw PII and raw account numbers: only Agent and L2 Manager, only for cases in scope
create policy pii_select on public.borrower_pii for select to authenticated using (
  (select private.app_role()) in ('agent','l2_manager')
  and exists (select 1 from public.cases c where c.borrower_id = borrower_pii.borrower_id)
);

create policy loan_accounts_select on public.loan_accounts for select to authenticated using (
  (select private.app_role()) in ('agent','l2_manager')
  and exists (select 1 from public.cases c where c.account_id = loan_accounts.id)
);

-- Child tables inherit case visibility (the subquery is itself filtered by cases RLS)
do $$
declare t text;
begin
  foreach t in array array[
    'case_events','risk_scores','visits','borrower_notes',
    'promises_to_pay','payments','nudges','disputes'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (exists (select 1 from public.cases c where c.id = %I.case_id))',
      t || '_select', t, t);
  end loop;
end $$;

-- Direct inserts from the app (own rows only, on cases the user can see)
create policy visits_insert on public.visits for insert to authenticated with check (
  agent_id = (select auth.uid())
  and exists (select 1 from public.cases c where c.id = visits.case_id)
);

create policy notes_insert on public.borrower_notes for insert to authenticated with check (
  agent_id = (select auth.uid())
  and exists (select 1 from public.cases c where c.id = borrower_notes.case_id)
);

create policy ptp_insert on public.promises_to_pay for insert to authenticated with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.cases c where c.id = promises_to_pay.case_id)
);

create policy disputes_insert on public.disputes for insert to authenticated with check (
  raised_by = (select auth.uid())
  and exists (select 1 from public.cases c where c.id = disputes.case_id)
);

-- Management-only tables
create policy proposals_select on public.weight_proposals for select to authenticated using (
  (select private.app_role()) in ('l1_manager','executive')
);

create policy audit_select on public.audit_log for select to authenticated using (
  (select private.app_role()) = 'executive'
);

-- payment_events: no policies, so server-only.

-- ============ SAFE CASE VIEW FOR THE UI ============
create view public.case_overview with (security_invoker = true) as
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
  b.masked_name, b.masked_phone, b.city, b.state, b.pincode
from public.cases c
join public.borrowers b on b.id = c.borrower_id;

grant select on public.case_overview to authenticated;

-- ============ REALTIME (RLS still applies) ============
alter publication supabase_realtime add table public.cases, public.payments, public.visits;
