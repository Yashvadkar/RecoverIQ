-- ============ AUDIT CHAIN v2 (serialised through a head pointer) ============
alter table public.audit_log add column chain_v int not null default 1;  -- existing rows stay 'legacy'
create index on public.audit_log (row_hash);
create index on public.audit_log (prev_hash) where chain_v = 2;

create table private.audit_head (singleton boolean primary key default true check (singleton), head text);
insert into private.audit_head (singleton, head) values (true, null);

create or replace function private.audit_chain() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_prev text;
begin
  select head into v_prev from private.audit_head where singleton for update;  -- row lock until commit
  new.chain_v := 2;
  new.prev_hash := v_prev;
  new.row_hash := encode(extensions.digest(
    coalesce(v_prev, '') || new.id::text || extract(epoch from new.created_at)::text
    || coalesce(new.actor_id::text, '') || new.action || new.entity
    || coalesce(new.entity_id, '') || coalesce(new.old_data::text, '')
    || coalesce(new.new_data::text, ''), 'sha256'), 'hex');
  update private.audit_head set head = new.row_hash where singleton;
  return new;
end $$;

-- ============ KEEP FREE TEXT AND LOCATIONS OUT OF THE APPEND-ONLY LOG ============
create function private.redact(p jsonb, p_keys text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case when p is null then null else (
    select coalesce(jsonb_object_agg(t.k, case when t.k = any (p_keys) then '"[redacted]"'::jsonb else t.v end), '{}'::jsonb)
      from jsonb_each(p) as t(k, v)) end
$$;

create or replace function private.log_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_new jsonb; v_id text; v_actor uuid; v_keys text[];
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;
  v_id := coalesce(v_new->>'id', v_old->>'id', v_new->>'key', v_old->>'key',
                   v_new->>'agent_id', v_old->>'agent_id');
  v_actor := coalesce(auth.uid(), nullif(current_setting('app.actor_id', true), '')::uuid);
  v_keys := case tg_table_name
              when 'borrower_notes' then array['body','sentiment_terms']
              when 'disputes'       then array['reason','resolution_note']
              when 'visits'         then array['lat','lng']
              when 'case_events'    then array['payload']
              else array[]::text[] end;
  if cardinality(v_keys) > 0 then
    v_old := private.redact(v_old, v_keys);
    v_new := private.redact(v_new, v_keys);
  end if;
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, old_data, new_data)
  values (v_actor, (select role::text from public.profiles where id = v_actor),
          lower(tg_op), tg_table_name, v_id, v_old, v_new);
  return null;
end $$;

-- Visit coordinates live only in visits; the timeline event no longer copies them.
create or replace function private.after_visit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cases
     set contact_attempts = contact_attempts + 1,
         status = case when status = 'assigned' then 'in_progress'::public.case_status else status end
   where id = new.case_id;
  insert into public.case_events (case_id, actor_id, event_type, payload)
  values (new.case_id, new.agent_id, 'visit_logged',
          jsonb_build_object('outcome', new.outcome, 'at', new.checked_in_at));
  return null;
end $$;

-- ============ AUDIT VERIFIER (Executive, or server) ============
create function public.verify_audit_chain() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if auth.uid() is not null and private.app_role() is distinct from 'executive' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  with r as (
    select id, chain_v, prev_hash, row_hash,
           encode(extensions.digest(
             coalesce(prev_hash, '') || id::text || extract(epoch from created_at)::text
             || coalesce(actor_id::text, '') || action || entity || coalesce(entity_id, '')
             || coalesce(old_data::text, '') || coalesce(new_data::text, ''), 'sha256'), 'hex') as computed
      from public.audit_log
  ), c as (select * from r where chain_v = 2),
  tail as (select a.row_hash from c a where not exists (select 1 from c b where b.prev_hash = a.row_hash)),
  s as (
    select (select count(*) from r) as rows_total,
           (select count(*) from r where chain_v = 1) as legacy_rows,
           (select count(*) from c) as chain_rows,
           (select count(*) from r where row_hash is distinct from computed) as content_mismatches,
           (select count(*) from c a where a.prev_hash is not null
              and not exists (select 1 from c b where b.row_hash = a.prev_hash)) as broken_links,
           (select count(*) from (select prev_hash from c group by prev_hash having count(*) > 1) f) as forks,
           (select count(*) from c where prev_hash is null) as genesis_rows,
           (select count(*) from tail) as tails,
           (select head from private.audit_head where singleton) as head,
           (select row_hash from tail limit 1) as tail_hash
  )
  select jsonb_build_object(
    'rows_total', rows_total, 'legacy_rows', legacy_rows, 'chain_rows', chain_rows,
    'content_mismatches', content_mismatches, 'broken_links', broken_links, 'forks', forks,
    'genesis_rows', genesis_rows, 'head', head,
    'tail_matches_head', (chain_rows = 0 and head is null) or (tails = 1 and tail_hash is not distinct from head),
    'ok', content_mismatches = 0 and broken_links = 0 and forks = 0 and genesis_rows <= 1
          and ((chain_rows = 0 and head is null) or (tails = 1 and tail_hash is not distinct from head))
  ) into v from s;
  return v;
end $$;
revoke all on function public.verify_audit_chain() from public, anon;
grant execute on function public.verify_audit_chain() to authenticated, service_role;

-- ============ DATA RETENTION ============
alter table public.borrower_pii alter column phone drop not null;
alter table public.borrower_pii add column anonymised_at timestamptz;

insert into public.config (key, value, description) values
  ('retention', '{"closed_case_days":180,"gateway_payload_days":90,"transcription_log_days":90}',
   'Data-retention policy in days. Tune to the lender''s policy. The audit log is never purged.')
on conflict (key) do nothing;

create function public.apply_retention(p_actor uuid default null, p_case_ids uuid[] default null)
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

  select coalesce(array_agg(c.id), '{}') into v_cases from public.cases c
   where c.status in ('paid','closed') and c.updated_at < now() - make_interval(days => v_days)
     and (p_case_ids is null or c.id = any (p_case_ids));

  -- A borrower is anonymised only when none of their cases is open or recent.
  select coalesce(array_agg(b.id), '{}') into v_bor from public.borrowers b
   where exists (select 1 from public.cases c where c.borrower_id = b.id and c.id = any (v_cases))
     and not exists (select 1 from public.cases c where c.borrower_id = b.id
                      and (c.status not in ('paid','closed') or c.updated_at >= now() - make_interval(days => v_days)));

  update public.borrower_pii
     set full_name = 'Anonymised', phone = null, email = null, address = null, anonymised_at = now()
   where borrower_id = any (v_bor) and anonymised_at is null;
  get diagnostics n_pii = row_count;

  update public.borrower_notes set body = '[removed by retention policy]', sentiment_terms = null
   where case_id = any (v_cases) and body <> '[removed by retention policy]';
  get diagnostics n_notes = row_count;

  update public.visits set lat = round(lat, 2), lng = round(lng, 2)   -- about 1 km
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
revoke all on function public.apply_retention(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.apply_retention(uuid, uuid[]) to service_role;