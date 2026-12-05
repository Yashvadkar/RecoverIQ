-- External id so re-imports update the same borrower instead of duplicating.
alter table public.borrowers add column external_ref text;

create unique index borrowers_external_ref_key on public.borrowers (external_ref);

-- ============ MASKING ============
create function private.mask_name(p text) returns text
language sql immutable set search_path = '' as $$
  select string_agg(left(t.w, 1) || repeat('*', greatest(length(t.w) - 1, 1)), ' ' order by t.i)
  from unnest(regexp_split_to_array(trim(p), '\s+')) with ordinality as t(w, i)
$$;

create function private.mask_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select '******' || right(regexp_replace(p, '\D', '', 'g'), 4)
$$;

create function private.mask_account(p text) returns text
language sql immutable set search_path = '' as $$
  select 'XXXX' || right(p, 4)
$$;

-- Only touch rows whose flag actually changes (keeps the audit log quiet).
create or replace function private.recompute_default_flags() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int := (new.value #>> '{}')::int;
begin
  if new.key = 'default_missed_emis' then
    update public.cases set is_default = (missed_emis >= n)
    where is_default is distinct from (missed_emis >= n);
  end if;
  return null;
end $$;

-- ============ IDEMPOTENT INTAKE ============
create function public.intake_overdue_accounts(p_rows jsonb, p_actor uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb; v_i int := 0;
  v_inserted int := 0; v_updated int := 0; v_unchanged int := 0; v_rejected int := 0;
  v_errors jsonb := '[]'::jsonb;
  v_default_n int;
  v_branch public.branches;
  v_borrower uuid; v_account uuid; v_case uuid;
  v_acct text; v_phone text; v_ref text;
  v_missed int; v_since date; v_overdue numeric;
  v_existing public.cases;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'p_rows must be a JSON array';
  end if;
  -- Lets the audit trigger record who triggered the import.
  if p_actor is not null then perform set_config('app.actor_id', p_actor::text, true); end if;

  select (value #>> '{}')::int into v_default_n from public.config where key = 'default_missed_emis';
  v_default_n := coalesce(v_default_n, 3);

  for r in select value from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    v_borrower := null; v_account := null; v_case := null;
    begin
      v_acct := nullif(trim(r->>'account_number'), '');
      v_ref := nullif(trim(r->>'borrower_ref'), '');
      if v_acct is null or v_ref is null then
        raise exception 'account_number and borrower_ref are required';
      end if;
      if nullif(trim(r->>'full_name'), '') is null then
        raise exception 'full_name is required';
      end if;

      v_missed := (r->>'missed_emis')::int;
      v_since := (r->>'overdue_since')::date;
      v_overdue := (r->>'overdue_amount')::numeric;
      if v_missed is null or v_since is null or v_overdue is null then
        raise exception 'missed_emis, overdue_since and overdue_amount are required';
      end if;
      if v_since > current_date then raise exception 'overdue_since is in the future'; end if;

      v_phone := regexp_replace(coalesce(r->>'phone', ''), '[\s-]', '', 'g');

      select * into v_branch from public.branches where name = r->>'branch_name';
      if not found then raise exception 'unknown branch: %', r->>'branch_name'; end if;

      insert into public.borrowers as b
        (external_ref, masked_name, masked_phone, city, state, pincode, preferred_language)
      values (v_ref, private.mask_name(r->>'full_name'), private.mask_phone(v_phone),
              r->>'city', r->>'state', r->>'pincode', coalesce(r->>'language', 'en'))
      on conflict (external_ref) do update set
        masked_name = excluded.masked_name, masked_phone = excluded.masked_phone,
        city = excluded.city, state = excluded.state, pincode = excluded.pincode,
        preferred_language = excluded.preferred_language
      where (b.masked_name, b.masked_phone, b.city, b.state, b.pincode, b.preferred_language)
        is distinct from (excluded.masked_name, excluded.masked_phone, excluded.city,
                          excluded.state, excluded.pincode, excluded.preferred_language)
      returning id into v_borrower;
      if v_borrower is null then
        select id into v_borrower from public.borrowers where external_ref = v_ref;
      end if;

      insert into public.borrower_pii as bp (borrower_id, full_name, phone, email, address)
      values (v_borrower, trim(r->>'full_name'), v_phone,
              nullif(trim(r->>'email'), ''), nullif(trim(r->>'address'), ''))
      on conflict (borrower_id) do update set
        full_name = excluded.full_name, phone = excluded.phone,
        email = excluded.email, address = excluded.address
      where (bp.full_name, bp.phone, bp.email, bp.address)
        is distinct from (excluded.full_name, excluded.phone, excluded.email, excluded.address);

      insert into public.loan_accounts as la
        (account_number, borrower_id, branch_id, product, emi_amount,
         outstanding_amount, overdue_amount, missed_emis, overdue_since)
      values (v_acct, v_borrower, v_branch.id, r->>'product', (r->>'emi_amount')::numeric,
              (r->>'outstanding_amount')::numeric, v_overdue, v_missed, v_since)
      on conflict (account_number) do update set
        borrower_id = excluded.borrower_id, branch_id = excluded.branch_id,
        product = excluded.product, emi_amount = excluded.emi_amount,
        outstanding_amount = excluded.outstanding_amount,
        overdue_amount = excluded.overdue_amount, missed_emis = excluded.missed_emis,
        overdue_since = excluded.overdue_since, updated_at = now()
      where (la.borrower_id, la.branch_id, la.product, la.emi_amount, la.outstanding_amount,
             la.overdue_amount, la.missed_emis, la.overdue_since)
        is distinct from (excluded.borrower_id, excluded.branch_id, excluded.product,
                          excluded.emi_amount, excluded.outstanding_amount,
                          excluded.overdue_amount, excluded.missed_emis, excluded.overdue_since)
      returning id into v_account;
      if v_account is null then
        select id into v_account from public.loan_accounts where account_number = v_acct;
      end if;

      select * into v_existing from public.cases where account_id = v_account;
      if not found then
        insert into public.cases
          (account_id, borrower_id, branch_id, region_id, account_masked,
           overdue_amount, overdue_since, missed_emis, is_default)
        values (v_account, v_borrower, v_branch.id, v_branch.region_id,
                private.mask_account(v_acct), v_overdue, v_since, v_missed,
                v_missed >= v_default_n)
        returning id into v_case;
        insert into public.case_events (case_id, actor_id, event_type, payload)
        values (v_case, p_actor, 'case_created', jsonb_build_object('source', 'intake'));
        v_inserted := v_inserted + 1;
      elsif v_existing.status not in ('paid', 'closed')
        and (v_existing.overdue_amount, v_existing.overdue_since, v_existing.missed_emis)
          is distinct from (v_overdue, v_since, v_missed) then
        update public.cases
          set overdue_amount = v_overdue, overdue_since = v_since,
              missed_emis = v_missed, is_default = (v_missed >= v_default_n)
          where id = v_existing.id;
        v_updated := v_updated + 1;
      else
        v_unchanged := v_unchanged + 1;
      end if;
    exception when others then
      v_rejected := v_rejected + 1;
      v_errors := v_errors || jsonb_build_object('row', v_i, 'account', r->>'account_number', 'error', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('received', v_i, 'inserted', v_inserted, 'updated', v_updated,
                            'unchanged', v_unchanged, 'rejected', v_rejected, 'errors', v_errors);
end $$;

-- Callable only from trusted server code.
revoke all on function public.intake_overdue_accounts(jsonb, uuid) from public, anon, authenticated;

grant execute on function public.intake_overdue_accounts(jsonb, uuid) to service_role;
