-- ============ CONFIG ============
insert into public.config (key, value, description) values
  ('cost_model', '{"visit":150,"call":10,"sms":1,"email":0.2}', 'ASSUMED unit costs in rupees for cost-to-collect. Not measured; edit to match the lender.'),
  ('sentiment_thresholds', '{"positive":0.25,"negative":-0.25,"min_borrowers":3}', 'Label cut-offs and minimum borrowers for city/state sentiment')
on conflict (key) do nothing;

-- ============ SENTIMENT ============
alter table public.borrower_notes
  add column sentiment_score smallint,
  add column sentiment_terms jsonb;

create table public.sentiment_terms (
  id bigint generated always as identity primary key,
  lang text not null,
  term text not null,
  weight smallint not null check (weight in (-2,-1,1,2)),
  unique (lang, term)
);
alter table public.sentiment_terms enable row level security;
create policy sentiment_terms_select on public.sentiment_terms for select to authenticated
  using ((select private.app_role()) in ('l1_manager','executive'));
grant select on public.sentiment_terms to authenticated;

-- DRAFT lexicon: have native speakers review before real use.
insert into public.sentiment_terms (lang, term, weight) values
  ('en','will pay',2),('en','pay tomorrow',2),('en','ready to pay',2),('en','arranged the money',2),('en','will clear',2),
  ('en','pay by',1),('en','agreed',1),('en','promise',1),('en','part payment',1),('en','installment',1),('en','instalment',1),('en','sorry',1),('en','cooperate',1),
  ('en','will not pay',-2),('en','won''t pay',-2),('en','refuse',-2),('en','refused',-2),('en','not interested',-2),('en','stop calling',-2),
  ('en','abusive',-2),('en','threat',-2),('en','threatened',-2),('en','shouting',-2),('en','lawyer',-2),
  ('en','complaint',-1),('en','fraud',-1),('en','no money',-1),('en','cannot pay',-1),('en','can''t pay',-1),('en','lost my job',-1),
  ('en','lost job',-1),('en','unemployed',-1),('en','hiding',-1),('en','avoiding',-1),('en','angry',-1),('en','never',-1),
  ('hi','paise dunga',2),('hi','paise dungi',2),('hi','de dunga',2),('hi','de dungi',2),('hi','kal tak',1),('hi','agle hafte',1),('hi','pakka',1),
  ('hi','nahi dunga',-2),('hi','nahi dungi',-2),('hi','mana kar',-2),('hi','dhamki',-2),('hi','paise nahi',-1),('hi','naukri chali',-1),('hi','mat karo',-1),
  ('hi','दे दूँगा',2),('hi','भुगतान करूँगा',2),('hi','कल तक',1),('hi','जल्दी',1),
  ('hi','नहीं दूँगा',-2),('hi','मना',-2),('hi','धमकी',-2),('hi','पैसे नहीं',-1),('hi','गुस्सा',-1),('hi','शिकायत',-1),('hi','नौकरी चली',-1),('hi','फोन मत',-1),
  ('mr','पैसे देतो',2),('mr','देईन',2),('mr','भरतो',2),('mr','उद्या',1),('mr','लवकरच',1),
  ('mr','देणार नाही',-2),('mr','नकार',-2),('mr','धमकी',-2),('mr','पैसे नाहीत',-1),('mr','तक्रार',-1),('mr','नोकरी गेली',-1),
  ('kn','ಕೊಡುತ್ತೇನೆ',2),('kn','ಪಾವತಿಸುತ್ತೇನೆ',2),('kn','ನಾಳೆ',1),('kn','ಶೀಘ್ರದಲ್ಲಿ',1),
  ('kn','ಕೊಡುವುದಿಲ್ಲ',-2),('kn','ಬೆದರಿಕೆ',-2),('kn','ನಿರಾಕರಿ',-2),('kn','ಹಣ ಇಲ್ಲ',-1),('kn','ದೂರು',-1),('kn','ಕೆಲಸ ಹೋಗಿದೆ',-1),
  ('gu','ચૂકવી દઈશ',2),('gu','આપી દઈશ',2),('gu','ચુકવણી કરીશ',2),('gu','કાલે',1),('gu','જલ્દી',1),
  ('gu','નહીં આપું',-2),('gu','ના પાડી',-2),('gu','ધમકી',-2),('gu','પૈસા નથી',-1),('gu','ફરિયાદ',-1),('gu','નોકરી ગઈ',-1);

-- NFC-normalise, lowercase, and treat chandrabindu as anusvara so spelling variants match.
create function private.norm_text(p text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(normalize(coalesce(p, ''), NFC)), 'ँ', 'ं')
$$;

create function private.score_note_text(p_body text)
returns table (score int, matched jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare v_body text := private.norm_text(p_body); v_score int := 0; v_matched jsonb := '[]'::jsonb; r record; v_latin boolean;
begin
  for r in select t.term, t.weight from public.sentiment_terms t loop
    v_latin := r.term ~ '^[a-z '']+$';
    if (v_latin and v_body ~ ('\m' || private.norm_text(r.term) || '\M'))
       or (not v_latin and position(private.norm_text(r.term) in v_body) > 0) then
      v_score := v_score + r.weight;
      v_matched := v_matched || to_jsonb(r.term);
    end if;
  end loop;
  return query select v_score, v_matched;
end $$;

create function private.note_sentiment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_score int; v_matched jsonb;
begin
  select s.score, s.matched into v_score, v_matched from private.score_note_text(new.body) s;
  new.sentiment_score := v_score;
  new.sentiment_terms := v_matched;
  new.sentiment := case when v_score >= 1 then 1 when v_score <= -1 then -1 else 0 end;
  return new;
end $$;
create trigger notes_sentiment before insert on public.borrower_notes
  for each row execute function private.note_sentiment();

create function public.sentiment_label(p_avg numeric, p_n int, p_min int default 1) returns text
language sql stable set search_path = '' as $$
  select case
    when p_n < p_min or p_avg is null then 'insufficient_data'
    when p_avg >= coalesce((select (value->>'positive')::numeric from public.config where key = 'sentiment_thresholds'), 0.25) then 'positive'
    when p_avg <= coalesce((select (value->>'negative')::numeric from public.config where key = 'sentiment_thresholds'), -0.25) then 'negative'
    else 'neutral' end
$$;
grant execute on function public.sentiment_label(numeric, int, int) to authenticated, service_role;

-- Per person (case): mean of the last 5 scored notes.
create view public.case_sentiment with (security_invoker = true) as
select c.id as case_id, b.city, b.state, b.masked_name,
       count(n.id)::int as notes_count,
       round(avg(n.sentiment)::numeric, 2) as avg_sentiment,
       max(n.recorded_at) as last_note_at,
       public.sentiment_label(avg(n.sentiment)::numeric, count(n.id)::int, 1) as label
  from public.cases c
  join public.borrowers b on b.id = c.borrower_id
  join lateral (
    select x.id, x.sentiment, x.recorded_at from public.borrower_notes x
     where x.case_id = c.id and x.sentiment is not null
     order by x.recorded_at desc limit 5
  ) n on true
 group by c.id, b.city, b.state, b.masked_name;

create view public.city_sentiment with (security_invoker = true) as
select cs.state, cs.city,
       count(*)::int as borrowers_with_notes,
       sum(cs.notes_count)::int as notes_count,
       round(avg(cs.avg_sentiment), 2) as avg_sentiment,
       public.sentiment_label(avg(cs.avg_sentiment), count(*)::int,
         coalesce((select (value->>'min_borrowers')::int from public.config where key = 'sentiment_thresholds'), 3)) as label
  from public.case_sentiment cs
 group by cs.state, cs.city;

create view public.state_sentiment with (security_invoker = true) as
select cs.state,
       count(distinct cs.city)::int as cities,
       count(*)::int as borrowers_with_notes,
       sum(cs.notes_count)::int as notes_count,
       round(avg(cs.avg_sentiment), 2) as avg_sentiment,
       public.sentiment_label(avg(cs.avg_sentiment), count(*)::int,
         coalesce((select (value->>'min_borrowers')::int from public.config where key = 'sentiment_thresholds'), 3)) as label
  from public.case_sentiment cs
 group by cs.state;

-- ============ DASHBOARDS (role-scoped through row-level security on the base tables) ============
create view public.dashboard_kpis with (security_invoker = true) as
with k as (
  select count(*)::int as total_cases,
         count(*) filter (where status not in ('paid','closed'))::int as open_cases,
         count(*) filter (where status = 'paid')::int as paid_cases,
         count(*) filter (where status = 'escalated')::int as escalated_cases,
         count(*) filter (where status = 'dispute')::int as dispute_cases,
         count(*) filter (where is_default and status not in ('paid','closed'))::int as default_cases,
         coalesce(sum(overdue_amount), 0) as overdue_total,
         coalesce(sum(least(amount_recovered, overdue_amount)), 0) as recovered_total
    from public.cases
), act as (
  select (select count(*) from public.visits)::numeric as visits,
         (select count(*) from public.call_logs)::numeric as calls,
         (select count(*) from public.nudges where channel = 'sms' and status in ('sent','delivered'))::numeric as sms,
         (select count(*) from public.nudges where channel = 'email' and status in ('sent','delivered'))::numeric as emails
), base as (
  select k.*, act.visits as visits_total, act.calls as calls_total,
         round(act.visits * coalesce((m.value->>'visit')::numeric, 0)
             + act.calls * coalesce((m.value->>'call')::numeric, 0)
             + act.sms * coalesce((m.value->>'sms')::numeric, 0)
             + act.emails * coalesce((m.value->>'email')::numeric, 0), 2) as estimated_cost
    from k cross join act
    left join public.config m on m.key = 'cost_model'
)
select b.*,
       case when b.overdue_total > 0 then round(b.recovered_total / b.overdue_total * 100, 2) end as collection_rate_pct,
       case when b.recovered_total > 0 then round(b.estimated_cost / b.recovered_total * 100, 2) end as cost_per_100_recovered,
       case when b.paid_cases > 0 then round(b.estimated_cost / b.paid_cases, 2) end as cost_per_recovered_case,
       (select count(*) from public.promises_to_pay where status = 'open')::int as open_promises,
       (select count(*) from public.promises_to_pay where status = 'broken' and resolved_at > now() - interval '30 days')::int as broken_promises_30d
  from base b;

create view public.dashboard_ageing with (security_invoker = true) as
select dpd_bucket,
       count(*)::int as open_cases,
       coalesce(sum(overdue_amount), 0) as overdue_amount,
       coalesce(sum(amount_remaining), 0) as amount_remaining
  from public.case_overview
 where status not in ('paid','closed')
 group by dpd_bucket;

create view public.collections_by_day with (security_invoker = true) as
select (confirmed_at at time zone 'Asia/Kolkata')::date as day,
       count(*)::int as payments,
       sum(amount) as amount
  from public.payments
 where status = 'confirmed' and confirmed_at is not null
 group by 1;

create view public.dashboard_by_branch with (security_invoker = true) as
select br.id as branch_id, br.name as branch_name, br.city, br.state, r.name as region_name,
       count(c.id)::int as total_cases,
       count(c.id) filter (where c.status not in ('paid','closed'))::int as open_cases,
       coalesce(sum(c.overdue_amount), 0) as overdue_total,
       coalesce(sum(least(c.amount_recovered, c.overdue_amount)), 0) as recovered_total,
       case when sum(c.overdue_amount) > 0
            then round(sum(least(c.amount_recovered, c.overdue_amount)) / sum(c.overdue_amount) * 100, 2) end as collection_rate_pct
  from public.branches br
  join public.regions r on r.id = br.region_id
  join public.cases c on c.branch_id = br.id
 group by br.id, br.name, br.city, br.state, r.name;

create view public.agent_performance with (security_invoker = true) as
select p.id as agent_id, p.full_name, p.branch_id,
       count(c.id) filter (where c.status not in ('paid','closed'))::int as active_cases,
       count(c.id) filter (where c.status = 'paid')::int as paid_cases,
       coalesce(sum(least(c.amount_recovered, c.overdue_amount)), 0) as recovered_amount,
       coalesce(sum(c.overdue_amount), 0) as assigned_overdue,
       case when coalesce(sum(c.overdue_amount), 0) > 0
            then round(sum(least(c.amount_recovered, c.overdue_amount)) / sum(c.overdue_amount) * 100, 2) end as recovery_rate_pct,
       (select count(*) from public.visits v where v.agent_id = p.id and v.checked_in_at > now() - interval '30 days')::int as visits_30d,
       (select count(*) from public.call_logs l where l.agent_id = p.id and l.called_at > now() - interval '30 days')::int as calls_30d,
       (select count(*) from public.promises_to_pay x where x.created_by = p.id and x.status = 'kept' and x.resolved_at > now() - interval '30 days')::int as promises_kept_30d,
       (select count(*) from public.promises_to_pay x where x.created_by = p.id and x.status = 'broken' and x.resolved_at > now() - interval '30 days')::int as promises_broken_30d
  from public.profiles p
  left join public.cases c on c.assigned_agent_id = p.id
 where p.role = 'agent' and p.is_active
 group by p.id, p.full_name, p.branch_id;

create view public.live_field_activity with (security_invoker = true) as
select v.id, v.agent_id, p.full_name as agent_name, v.case_id, c.account_masked, b.city,
       v.checked_in_at, v.lat, v.lng, v.accuracy_m, v.outcome
  from public.visits v
  join public.cases c on c.id = v.case_id
  join public.borrowers b on b.id = c.borrower_id
  left join public.profiles p on p.id = v.agent_id
 where v.checked_in_at > now() - interval '24 hours';

grant select on public.case_sentiment, public.city_sentiment, public.state_sentiment,
  public.dashboard_kpis, public.dashboard_ageing, public.collections_by_day,
  public.dashboard_by_branch, public.agent_performance, public.live_field_activity to authenticated;

-- ============ LEADERBOARD (real data only; peers' names and totals, nothing about their cases) ============
create function public.branch_leaderboard(p_days int default 30)
returns table (rank int, agent_id uuid, full_name text, recovered_amount numeric,
               cases_paid int, visits int, promises_kept int, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_role public.user_role := private.app_role();
  v_branch uuid := private.app_branch();
  v_region uuid := private.app_region();
  v_since timestamptz := now() - make_interval(days => greatest(least(coalesce(p_days, 30), 365), 1));
begin
  if v_role is null then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  with scope as (
    select p.id, p.full_name from public.profiles p
     where p.role = 'agent' and p.is_active
       and case v_role when 'executive' then true
                       when 'l1_manager' then p.region_id = v_region
                       else p.branch_id = v_branch end
  ), pay as (
    select c.assigned_agent_id as aid, sum(pm.amount) as amt,
           count(distinct c.id) filter (where c.status = 'paid') as paid
      from public.payments pm join public.cases c on c.id = pm.case_id
     where pm.status = 'confirmed' and pm.confirmed_at >= v_since and c.assigned_agent_id is not null
     group by c.assigned_agent_id
  ), vis as (
    select v.agent_id as aid, count(*) as n from public.visits v where v.checked_in_at >= v_since group by v.agent_id
  ), kept as (
    select x.created_by as aid, count(*) as n from public.promises_to_pay x
     where x.status = 'kept' and x.resolved_at >= v_since group by x.created_by
  ), scored as (
    select s.id, s.full_name, coalesce(pay.amt, 0) as amt, coalesce(pay.paid, 0)::int as paid,
           coalesce(vis.n, 0)::int as nvis, coalesce(kept.n, 0)::int as nkept
      from scope s left join pay on pay.aid = s.id left join vis on vis.aid = s.id left join kept on kept.aid = s.id
  )
  select (dense_rank() over (order by sc.amt desc, sc.paid desc))::int,
         sc.id, sc.full_name, sc.amt, sc.paid, sc.nvis, sc.nkept, (sc.id = auth.uid())
    from scored sc
   order by 1, sc.full_name;
end $$;
revoke all on function public.branch_leaderboard(int) from public, anon;
grant execute on function public.branch_leaderboard(int) to authenticated;

-- ============ LEARNING LOOP (proposal -> manager review -> weights change -> rescore) ============
alter table public.weight_proposals add column review_note text;
create unique index weight_proposals_one_pending on public.weight_proposals ((status)) where status = 'pending';

create function public.propose_risk_weights() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.user_role := private.app_role();
  w jsonb; caps jsonb; v_pending public.weight_proposals; r record;
  n_rec int; n_unrec int; eff numeric; delta numeric;
  v_new jsonb := '{}'::jsonb; v_metrics jsonb := '{}'::jsonb; v_scaled jsonb := '{}'::jsonb;
  v_sum numeric; v_int int; v_total int := 0; v_max_key text; v_max_val int := -1; v_id uuid;
begin
  if auth.uid() is not null and (v_role is null or v_role not in ('l1_manager','executive')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_pending from public.weight_proposals where status = 'pending';
  if found then return jsonb_build_object('result', 'pending_exists', 'proposal_id', v_pending.id); end if;

  select value into w from public.config where key = 'risk_weights';
  select value into caps from public.config where key = 'risk_caps';
  if w is null or caps is null then raise exception 'risk configuration is missing'; end if;

  -- Same normalisation as score_cases; for paid cases age is measured at the payment date.
  drop table if exists pg_temp._pw_base;
  create temp table _pw_base on commit drop as
  select c.id, (c.status = 'paid') as recovered,
    least(greatest(0, ((case when c.status = 'paid'
        then coalesce((select max(p.confirmed_at at time zone 'Asia/Kolkata')::date from public.payments p
                        where p.case_id = c.id and p.status = 'confirmed'), current_date)
        else current_date end) - c.overdue_since))::numeric / (caps->>'dpd_days')::numeric, 1) as x_dpd,
    least(c.missed_emis::numeric / (caps->>'missed_emis')::numeric, 1) as x_missed,
    least(c.overdue_amount / (caps->>'amount')::numeric, 1) as x_amount,
    least((select count(*) from public.promises_to_pay p where p.case_id = c.id and p.status = 'broken')::numeric
          / (caps->>'broken_promises')::numeric, 1) as x_broken,
    least(c.contact_attempts::numeric / (caps->>'contact_attempts')::numeric, 1) as x_contact,
    (case when s.sent is null then 0.5 when s.sent < 0 then 1 when s.sent = 0 then 0.5 else 0 end) as x_sent
  from public.cases c
  left join lateral (
    select n.sentiment as sent from public.borrower_notes n
     where n.case_id = c.id and n.sentiment is not null order by n.recorded_at desc limit 1
  ) s on true;

  select count(*) filter (where recovered), count(*) filter (where not recovered) into n_rec, n_unrec from _pw_base;
  if n_rec < 10 or n_unrec < 10 then
    return jsonb_build_object('result', 'insufficient_data', 'recovered_cases', n_rec,
                              'unrecovered_cases', n_unrec, 'needed_each', 10);
  end if;

  for r in
    select v.f, avg(v.x) filter (where b.recovered) as m_rec, avg(v.x) filter (where not b.recovered) as m_unrec
      from _pw_base b
      cross join lateral (values ('dpd', b.x_dpd), ('missed_emis', b.x_missed), ('amount', b.x_amount),
                                 ('broken_promises', b.x_broken), ('contact_attempts', b.x_contact),
                                 ('sentiment', b.x_sent)) as v(f, x)
     group by v.f
  loop
    -- A factor that is higher in unrecovered cases keeps or gains weight; one that does not separate them loses it.
    eff := coalesce(r.m_unrec, 0) - coalesce(r.m_rec, 0);
    delta := greatest(-5, least(5, round(eff * 20)));
    v_new := v_new || jsonb_build_object(r.f, greatest(2, coalesce((w->>r.f)::numeric, 0) + delta));
    v_metrics := v_metrics || jsonb_build_object(r.f, jsonb_build_object(
      'mean_recovered', round(coalesce(r.m_rec, 0), 3), 'mean_unrecovered', round(coalesce(r.m_unrec, 0), 3),
      'effect', round(eff, 3), 'delta_points', delta));
  end loop;

  select sum(value::numeric) into v_sum from jsonb_each_text(v_new);
  for r in select key, value::numeric as val from jsonb_each_text(v_new) loop
    v_int := round(r.val * 100 / v_sum);
    v_scaled := v_scaled || jsonb_build_object(r.key, v_int);
    v_total := v_total + v_int;
    if v_int > v_max_val then v_max_val := v_int; v_max_key := r.key; end if;
  end loop;
  v_scaled := jsonb_set(v_scaled, array[v_max_key], to_jsonb((v_scaled->>v_max_key)::int + (100 - v_total)));

  if v_scaled = w then return jsonb_build_object('result', 'no_change'); end if;

  insert into public.weight_proposals (current_weights, proposed_weights, metrics)
  values (w, v_scaled, jsonb_build_object(
    'recovered_cases', n_rec, 'unrecovered_cases', n_unrec, 'factors', v_metrics,
    'method', 'mean difference of normalised factor values (unrecovered minus recovered), max 5 points per factor, rescaled to 100'))
  returning id into v_id;
  return jsonb_build_object('result', 'created', 'proposal_id', v_id);
end $$;

create function public.review_weight_proposal(p_id uuid, p_decision text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_role public.user_role := private.app_role(); v_p public.weight_proposals; v_sum int;
begin
  if v_role is null or v_role not in ('l1_manager','executive') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') then raise exception 'decision must be approved or rejected'; end if;
  if p_note is null or length(trim(p_note)) < 3 then raise exception 'a review note is required'; end if;

  select * into v_p from public.weight_proposals where id = p_id for update;
  if not found then raise exception 'proposal not found'; end if;
  if v_p.status <> 'pending' then raise exception 'proposal is already %', v_p.status; end if;

  if p_decision = 'approved' then
    select sum(value::int) into v_sum from jsonb_each_text(v_p.proposed_weights);
    if v_sum <> 100 then raise exception 'proposed weights must sum to 100'; end if;
    update public.config set value = v_p.proposed_weights, updated_by = auth.uid(), updated_at = now()
     where key = 'risk_weights';
  end if;

  update public.weight_proposals
     set status = p_decision::public.proposal_status, reviewed_by = auth.uid(), reviewed_at = now(), review_note = trim(p_note)
   where id = p_id;
  if p_decision = 'approved' then perform public.score_cases(null, auth.uid()); end if;
  return jsonb_build_object('status', p_decision);
end $$;

revoke all on function public.propose_risk_weights() from public, anon;
grant execute on function public.propose_risk_weights() to authenticated, service_role;
revoke all on function public.review_weight_proposal(uuid, text, text) from public, anon;
grant execute on function public.review_weight_proposal(uuid, text, text) to authenticated;