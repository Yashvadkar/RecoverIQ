-- Only convert the value when the row really is default_missed_emis (and say so clearly if it is not a number).
create or replace function private.recompute_default_flags() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.key = 'default_missed_emis' then
    if jsonb_typeof(new.value) is distinct from 'number' then
      raise exception 'default_missed_emis must be a whole number';
    end if;
    n := (new.value #>> '{}')::int;
    update public.cases set is_default = (missed_emis >= n)
     where is_default is distinct from (missed_emis >= n);
  end if;
  return null;
end $$;

-- Retention: keep Gemini's boundary fix, and add a safety floor so a misconfigured value can never wipe real data.
create or replace function public.apply_retention(p_actor uuid default null, p_case_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb; v_days int; v_gw int; v_tx int; v_cases uuid[]; v_bor uuid[];
  n_pii int := 0; n_notes int := 0; n_visits int := 0; n_events int := 0; n_gw int := 0; n_tx int := 0;
begin
  if p_actor is not null then perform set_config('app.actor_id', p_actor::text, true); end if;
  select value into cfg from public.config where key = 'retention';
  v_days := coalesce((cfg->>'closed_case_days')::int, 180);
  v_gw := coalesce((cfg->>'gateway_payload_days')::int, 90);
  v_tx := coalesce((cfg->>'transcription_log_days')::int, 90);

  -- A full run must never use a tiny period. Scoped runs (a list of cases) are allowed for tests.
  if p_case_ids is null and (v_days < 30 or v_gw < 7 or v_tx < 7) then
    raise exception 'retention periods below the safety floor (closed cases 30 days, payloads and logs 7 days) are refused for a full run';
  end if;

  select coalesce(array_agg(c.id), '{}') into v_cases from public.cases c
   where c.status in ('paid','closed') and c.updated_at <= now() - make_interval(days => v_days)
     and (p_case_ids is null or c.id = any (p_case_ids));

  -- A borrower is anonymised only when none of their cases is open or recent.
  select coalesce(array_agg(b.id), '{}') into v_bor from public.borrowers b
   where exists (select 1 from public.cases c where c.borrower_id = b.id and c.id = any (v_cases))
     and not exists (select 1 from public.cases c where c.borrower_id = b.id
                      and (c.status not in ('paid','closed') or c.updated_at > now() - make_interval(days => v_days)));

  update public.borrower_pii
     set full_name = 'Anonymised', phone = null, email = null, address = null, anonymised_at = now()
   where borrower_id = any (v_bor) and anonymised_at is null;
  get diagnostics n_pii = row_count;

  update public.borrower_notes set body = '[removed by retention policy]', sentiment_terms = null
   where case_id = any (v_cases) and body <> '[removed by retention policy]';
  get diagnostics n_notes = row_count;

  update public.visits set lat = round(lat, 2), lng = round(lng, 2)
   where case_id = any (v_cases) and (lat <> round(lat, 2) or lng <> round(lng, 2));
  get diagnostics n_visits = row_count;

  update public.case_events set payload = payload - 'lat' - 'lng'
   where case_id = any (v_cases) and event_type = 'visit_logged' and (payload ? 'lat' or payload ? 'lng');
  get diagnostics n_events = row_count;

  if p_case_ids is null then
    update public.payment_events set payload = '{}'::jsonb
     where received_at < now() - make_interval(days => v_gw) and payload <> '{}'::jsonb;
    get diagnostics n_gw = row_count;
    delete from public.transcriptions where created_at < now() - make_interval(days => v_tx);
    get diagnostics n_tx = row_count;
  end if;

  return jsonb_build_object('closed_cases', cardinality(v_cases), 'pii_anonymised', n_pii, 'notes_cleared', n_notes,
    'visits_coarsened', n_visits, 'events_scrubbed', n_events,
    'gateway_payloads_cleared', n_gw, 'transcription_logs_deleted', n_tx);
end $$;