-- The caller is either the signed paylink edge function or the OTP session API.
-- Never assign borrower promises to a staff member. The authenticated insert
-- policy still requires created_by = auth.uid().
alter table public.promises_to_pay alter column created_by drop not null;

create or replace function public.record_borrower_action(
  p_case uuid, p_action text, p_date date default null, p_amount numeric default null,
  p_reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  cs public.cases;
  v_owner uuid;
  v_id uuid;
  reason_text text := btrim(regexp_replace(coalesce(p_reason,''),'[[:cntrl:]]',' ','g'));
begin
  select * into cs from public.cases where id=p_case for update;
  if not found or cs.status in ('paid','closed') then raise exception 'case unavailable'; end if;
  if p_action='schedule_ptp' then
    if p_date is null or p_amount is null or p_amount <= 0 or p_amount > cs.overdue_amount - coalesce(cs.amount_recovered,0)
       or round(p_amount,2) <> p_amount then raise exception 'invalid promise'; end if;
    -- Existing triggers enforce the date window, prevent duplicates and log the event.
    insert into public.promises_to_pay(case_id, promised_date, promised_amount, created_by)
      values(cs.id,p_date,p_amount,null);
  elsif p_action='submit_dispute' then
    if length(reason_text) not between 5 and 500 or exists (
      select 1 from public.disputes where case_id=cs.id and status in ('open','under_review')
    ) then raise exception 'invalid or duplicate dispute'; end if;
    insert into public.disputes(case_id, raised_by, source, reason)
      values(cs.id,null,'borrower',reason_text);
  elsif p_action='submit_hardship' then
    if length(reason_text) not between 1 and 300 then raise exception 'invalid request'; end if;
    select p.id into v_owner from public.profiles p
      where p.is_active and ((p.role='l2_manager' and p.branch_id=cs.branch_id)
        or (p.role='l1_manager' and p.region_id=cs.region_id))
      order by (p.role='l2_manager') desc,
        (select count(*) from public.assistance_requests r
          where r.owner_id=p.id and r.status in ('open','in_progress')),p.id limit 1;
    if v_owner is null then raise exception 'no owner available'; end if;
    insert into public.assistance_requests(case_id,kind,note,owner_id)
      values(cs.id,'hardship',reason_text,v_owner) returning id into v_id;
    insert into public.case_events(case_id,event_type,payload)
      values(cs.id,'assistance_requested',jsonb_build_object('kind','hardship','request_id',v_id,'owner_id',v_owner));
  else raise exception 'unknown action';
  end if;
end $$;
revoke all on function public.record_borrower_action(uuid,text,date,numeric,text) from public, anon, authenticated;
grant execute on function public.record_borrower_action(uuid,text,date,numeric,text) to service_role;

do $$
begin
  if exists (select from pg_publication where pubname='supabase_realtime')
     and not exists (select from pg_publication_tables where pubname='supabase_realtime'
       and schemaname='public' and tablename='case_events') then
    alter publication supabase_realtime add table public.case_events;
  end if;
end $$;
