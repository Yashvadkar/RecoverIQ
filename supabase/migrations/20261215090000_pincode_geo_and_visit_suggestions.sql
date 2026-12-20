-- Pincode centroids (reference data, no personal data) and a rule-based visit suggestion function for field agents.

create table public.pincode_geo (
  pincode text primary key check (pincode ~ '^[0-9]{6}$'),
  lat numeric(8,5) not null check (lat between 6 and 38),
  lng numeric(8,5) not null check (lng between 68 and 98),
  area text,
  district text,
  state text,
  source text not null default 'India Post pincode directory (GODL-India), centroid of office points',
  created_at timestamptz not null default now()
);
alter table public.pincode_geo enable row level security;
create policy pincode_geo_read on public.pincode_geo for select to authenticated using (true);
revoke all on public.pincode_geo from anon, authenticated;
grant select on public.pincode_geo to authenticated;
grant select, insert, update, delete on public.pincode_geo to service_role;

-- Ranked visit suggestions for the signed-in field agent. Rule-based and explainable: every case lists the
-- points behind its score. Locations are pincode-area centroids, not borrower addresses.
create or replace function public.suggest_visits(p_limit int default 15)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_agent uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  o_lat numeric; o_lng numeric; v_basis text := 'none';
  qh jsonb; ex jsonb; v_tz text; v_start text; v_end text; v_local time;
  v_open boolean := true; v_reason text;
  v_cases jsonb; v_areas jsonb;
begin
  if v_agent is null or not exists (
       select 1 from public.profiles p where p.id = v_agent and p.role::text = 'agent' and p.is_active) then
    raise exception 'Only an active field agent can request visit suggestions' using errcode = '42501';
  end if;
  p_limit := least(greatest(coalesce(p_limit, 15), 1), 50);

  -- where the agent is: last check-in today, else home coordinates, else the home pincode centroid
  select v.lat, v.lng into o_lat, o_lng from public.visits v
   where v.agent_id = v_agent and v.checked_in_at >= v_day_start
   order by v.checked_in_at desc limit 1;
  if found then
    v_basis := 'last_visit_today';
  else
    select ap.home_lat, ap.home_lng into o_lat, o_lng from public.agent_profiles ap where ap.agent_id = v_agent;
    if o_lat is not null and o_lng is not null then
      v_basis := 'home';
    else
      select g.lat, g.lng into o_lat, o_lng
        from public.agent_profiles ap join public.pincode_geo g on g.pincode = ap.home_pincode
       where ap.agent_id = v_agent;
      if found then v_basis := 'home_pincode'; end if;
    end if;
  end if;

  -- contact window from policy: quiet hours (window is 08:00-19:00 by default) and excluded dates/weekdays
  select c.value into qh from public.config c where c.key = 'quiet_hours';
  select c.value into ex from public.config c where c.key = 'contact_exclusions';
  v_tz := coalesce(qh->>'tz', 'Asia/Kolkata');
  v_start := coalesce(qh->>'end', '08:00');
  v_end := coalesce(qh->>'start', '19:00');
  v_local := (now() at time zone v_tz)::time;
  if v_local < v_start::time or v_local >= v_end::time then
    v_open := false; v_reason := 'quiet_hours';
  elsif (ex->'dates') @> to_jsonb(v_today::text) then
    v_open := false; v_reason := 'excluded_date';
  elsif (ex->'weekdays') @> to_jsonb(extract(dow from v_today)::int) then
    v_open := false; v_reason := 'excluded_weekday';
  end if;

  with cand as (
    select w.id, w.account_masked, w.masked_name, w.status::text as st, w.risk_score, w.risk_band::text as band,
           w.dpd, w.amount_remaining, w.pincode, w.city, w.next_action, w.open_promise_date,
           w.contacts_today, w.contact_cap, g.lat, g.lng, g.area,
           case when g.lat is not null and o_lat is not null then
             round((2 * 6371 * asin(least(1, sqrt(
               power(sin(radians(g.lat - o_lat) / 2), 2)
               + cos(radians(o_lat)) * cos(radians(g.lat)) * power(sin(radians(g.lng - o_lng) / 2), 2)
             ))))::numeric, 1)
           end as km
      from public.case_worklist w
      left join public.pincode_geo g on g.pincode = w.pincode
     where w.assigned_agent_id = v_agent
       and w.channel::text = 'field'
       and w.status::text in ('new', 'assigned', 'in_progress', 'promise_made')
       and coalesce(w.contacts_today, 0) < coalesce(w.contact_cap, 3)
  ),
  scored as (
    select c.*,
      case when c.risk_score is null then 0 else round(c.risk_score * 0.40, 1) end as p_risk,
      round(least(greatest(coalesce(c.dpd, 0), 0), 120) / 120.0 * 20, 1) as p_dpd,
      case when c.open_promise_date is not null and c.open_promise_date <= v_today then 15 else 0 end as p_promise,
      case c.next_action when 'first_contact' then 8 when 'revisit' then 4 else 0 end as p_next,
      round(least(coalesce(c.amount_remaining, 0) / 100000.0, 1) * 10, 1) as p_amt,
      case when c.km is not null then -round(least(c.km, 40) * 0.5, 1)
           when c.lat is null then -10   -- pincode not mapped: cannot be navigated to, so it ranks below mapped cases
           else 0 end as p_dist          -- mapped, but the agent's own position is unknown: distance cannot separate cases
    from cand c
  ),
  final as (
    select s.*, greatest(s.p_risk + s.p_dpd + s.p_promise + s.p_next + s.p_amt + s.p_dist, 0) as score from scored s
  )
  select
    (select coalesce(jsonb_agg(q.obj order by q.score desc, q.km asc nulls last), '[]'::jsonb)
       from (
         select f.score, f.km,
                jsonb_build_object(
                  'case_id', f.id, 'account_masked', f.account_masked, 'masked_name', f.masked_name,
                  'status', f.st, 'pincode', f.pincode, 'area', f.area, 'city', f.city,
                  'lat', f.lat, 'lng', f.lng, 'location_known', f.lat is not null, 'distance_km', f.km,
                  'score', f.score, 'amount_remaining', f.amount_remaining, 'dpd', f.dpd,
                  'next_action', f.next_action,
                  'contacts_left', greatest(coalesce(f.contact_cap, 3) - coalesce(f.contacts_today, 0), 0),
                  'reasons', (
                    select coalesce(jsonb_agg(jsonb_build_object('factor', r.factor, 'points', r.points, 'detail', r.detail)
                                              order by abs(r.points) desc), '[]'::jsonb)
                      from (values
                        ('risk', f.p_risk::numeric, 'Risk score ' || coalesce(f.risk_score::text, '?') || ' (' || coalesce(f.band, 'n/a') || ')'),
                        ('dpd', f.p_dpd::numeric, coalesce(f.dpd, 0)::text || ' days past due'),
                        ('promise', f.p_promise::numeric, 'Promise to pay was due ' || coalesce(f.open_promise_date::text, '')),
                        ('next_action', f.p_next::numeric, case f.next_action when 'first_contact' then 'Not contacted yet' else 'Revisit due' end),
                        ('amount', f.p_amt::numeric, 'Rs ' || round(coalesce(f.amount_remaining, 0))::text || ' remaining'),
                        ('distance', f.p_dist::numeric, case when f.lat is null then 'Pincode not mapped, location unknown' else coalesce(f.km::text, '?') || ' km from your position' end)
                      ) as r(factor, points, detail)
                     where r.points <> 0)
                ) as obj
           from final f
          order by f.score desc, f.km asc nulls last
          limit p_limit
       ) q),
    (select coalesce(jsonb_agg(jsonb_build_object(
              'pincode', a.pincode, 'area', a.area, 'city', a.city, 'lat', a.lat, 'lng', a.lng,
              'distance_km', a.km, 'cases', a.cases, 'amount_remaining', a.amt, 'score', a.score
            ) order by a.score desc), '[]'::jsonb)
       from (
         select f.pincode, max(f.area) as area, max(f.city) as city, max(f.lat) as lat, max(f.lng) as lng,
                min(f.km) as km, count(*)::int as cases, sum(f.amount_remaining) as amt, round(sum(f.score), 1) as score
           from final f
          where f.lat is not null
          group by f.pincode
          order by sum(f.score) desc
          limit 8
       ) a)
  into v_cases, v_areas;

  return jsonb_build_object(
    'generated_at', now(),
    'origin', case when o_lat is null then null else jsonb_build_object('lat', o_lat, 'lng', o_lng) end,
    'origin_basis', v_basis,
    'window', jsonb_build_object('open', v_open, 'start', v_start, 'end', v_end, 'reason', v_reason),
    'locations_are', 'pincode area centroids, not addresses',
    'method', 'Rule-based priority from risk score, days past due, promise due, first contact and amount, minus distance. Not a prediction.',
    'areas', v_areas,
    'cases', v_cases);
end $$;

revoke all on function public.suggest_visits(int) from public, anon;
grant execute on function public.suggest_visits(int) to authenticated;
