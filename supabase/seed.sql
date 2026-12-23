-- RecoverIQ Local Clone Seed Dataset
-- Preserves exact remote regions/branches UUIDs from zbpxsnzyzfcrbgcfwlvk
-- Overrides quiet_hours locally to 19:00-08:00 IST per RBI compliance decision

-- Fix partner trigger variable evaluation order locally so updating non-integer config keys
-- (e.g. quiet_hours, nudge_caps) does not cast jsonb object to int before checking new.key.
create or replace function private.recompute_default_flags() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.key = 'default_missed_emis' then
    n := (new.value #>> '{}')::int;
    update public.cases set is_default = (missed_emis >= n)
    where is_default is distinct from (missed_emis >= n);
  end if;
  return null;
end $$;

do $$
declare
  v_reg_gj uuid := '6bb3bd3d-0d7d-443b-9698-c2c20c6954f5';
  v_reg_ka uuid := '11ec169d-21f5-44f8-9ab3-ce43eebbbf0d';
  v_reg_mh uuid := '1d01c3c6-cbfd-4741-b15f-69d5c6ee0029';

  v_br_ahm uuid := '41201327-07a1-4e3e-8862-a442335c056c';
  v_br_sur uuid := '86a54447-0b37-4a70-a964-35595bc18ee3';
  v_br_blr uuid := '141aebe8-8967-4fc6-a273-d8f642f7713f';
  v_br_mys uuid := '6a402967-3943-42e1-ac43-8e0321fd61de';
  v_br_nag uuid := '1dcac82d-d57e-4a27-ad64-8a458825137b';
  v_br_pun uuid := '4d5348a5-9ec2-4f54-a920-4f9465b2ddcd';

  v_u_agent1 uuid := '11111111-1111-4111-8111-111111111101';
  v_u_agent2 uuid := '11111111-1111-4111-8111-111111111102';
  v_u_agent3 uuid := '11111111-1111-4111-8111-111111111103';
  v_u_l2     uuid := '11111111-1111-4111-8111-111111111104';
  v_u_l1     uuid := '11111111-1111-4111-8111-111111111105';
  v_u_exec   uuid := '11111111-1111-4111-8111-111111111106';
  v_u_agent4 uuid := '11111111-1111-4111-8111-111111111107';

  v_pw_hash text := extensions.crypt('RecoverIQ!Dev2026', extensions.gen_salt('bf'));
  v_intake_rows jsonb;
  v_intake_result jsonb;
  v_c record;
  v_case_paid uuid;
  v_case_ptp uuid;
  v_case_dispute uuid;
  v_case_nudge uuid;
  v_case_demo uuid;
begin
  -- 1. Remote Reference Regions & Branches (verbatim UUIDs)
  insert into public.regions (id, name, state) values
    (v_reg_gj, 'Gujarat', 'Gujarat'),
    (v_reg_ka, 'Karnataka', 'Karnataka'),
    (v_reg_mh, 'Maharashtra', 'Maharashtra')
  on conflict (id) do nothing;

  insert into public.branches (id, region_id, name, city, state, pincode) values
    (v_br_ahm, v_reg_gj, 'Ahmedabad - Navrangpura', 'Ahmedabad', 'Gujarat', '380009'),
    (v_br_sur, v_reg_gj, 'Surat - Athwa', 'Surat', 'Gujarat', '395001'),
    (v_br_blr, v_reg_ka, 'Bengaluru - Indiranagar', 'Bengaluru', 'Karnataka', '560038'),
    (v_br_mys, v_reg_ka, 'Mysuru - Saraswathipuram', 'Mysuru', 'Karnataka', '570009'),
    (v_br_nag, v_reg_mh, 'Nagpur - Sitabuldi', 'Nagpur', 'Maharashtra', '440012'),
    (v_br_pun, v_reg_mh, 'Pune - Shivajinagar', 'Pune', 'Maharashtra', '411005')
  on conflict (id) do nothing;

  -- 2. Override local quiet_hours to RBI 19:00-08:00 IST
  update public.config
     set value = '{"start":"19:00","end":"08:00","tz":"Asia/Kolkata"}'::jsonb,
         description = 'RBI compliant local quiet hours override (19:00-08:00 IST)'
   where key = 'quiet_hours';

  -- 3. Auth Users + Identities (with required empty GoTrue token strings)
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
    (v_u_agent1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'agent@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Rohan Kulkarni"}', now(), now()),
    (v_u_agent2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'agent2@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Meera Patel"}', now(), now()),
    (v_u_agent3, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'agent3@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Karthik Rao"}', now(), now()),
    (v_u_agent4, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'agent.pune2@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Sneha Deshmukh"}', now(), now()),
    (v_u_l2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'l2@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Vikram Joshi"}', now(), now()),
    (v_u_l1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'l1@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Ananya Nair"}', now(), now()),
    (v_u_exec, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'exec@recoveriq.local', v_pw_hash, now(), '', '', '', '',
     '{"provider":"email","providers":["email"]}', '{"full_name":"Siddharth Verma"}', now(), now())
  on conflict (id) do nothing;

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  select
    u.id,
    u.id,
    u.id::text,
    jsonb_build_object('sub', u.id::text, 'email', u.email),
    'email',
    now(),
    now(),
    now()
  from auth.users u
  where u.id in (v_u_agent1, v_u_agent2, v_u_agent3, v_u_agent4, v_u_l2, v_u_l1, v_u_exec)
  on conflict do nothing;

  -- 4. Profiles & Agent Profiles
  insert into public.profiles (id, full_name, role, branch_id, region_id, phone) values
    (v_u_agent1, 'Rohan Kulkarni',   'agent',      v_br_pun, v_reg_mh, '+919820011101'),
    (v_u_agent2, 'Meera Patel',      'agent',      v_br_ahm, v_reg_gj, '+919820011102'),
    (v_u_agent3, 'Karthik Rao',      'agent',      v_br_blr, v_reg_ka, '+919820011103'),
    (v_u_agent4, 'Sneha Deshmukh',   'agent',      v_br_pun, v_reg_mh, '+919820011107'),
    (v_u_l2,     'Vikram Joshi',     'l2_manager', v_br_pun, v_reg_mh, '+919820011104'),
    (v_u_l1,     'Ananya Nair',      'l1_manager', null,     v_reg_mh, '+919820011105'),
    (v_u_exec,   'Siddharth Verma',  'executive',  null,     null,     '+919820011106')
  on conflict (id) do nothing;

  insert into public.agent_profiles (agent_id, home_pincode, home_lat, home_lng, dpd_buckets, max_active_cases, recovery_score) values
    (v_u_agent1, '411005', 18.528900, 73.844200, array['0-30','31-60','61-90','90+'], 60, 91.40),
    (v_u_agent4, '411004', 18.515800, 73.831200, array['0-30','31-60'], 45, 84.70),
    (v_u_agent2, '380009', 23.036500, 72.561100, array['0-30','31-60','61-90'], 55, 88.20),
    (v_u_agent3, '560038', 12.978400, 77.640800, array['0-30','31-60','61-90','90+'], 50, 89.60)
  on conflict (agent_id) do nothing;

  -- 5. Intake 12 realistic overdue Indian cases across all 3 regions & 6 branches
  v_intake_rows := jsonb_build_array(
    jsonb_build_object(
      'account_number', 'LN-MH-PUN-9012', 'borrower_ref', 'BOR-MH-001',
      'full_name', 'Prakash Bhosale', 'phone', '+919823019012', 'email', 'prakash.b@example.in',
      'address', '14 FC Road, Shivajinagar, Pune', 'city', 'Pune', 'state', 'Maharashtra', 'pincode', '411005',
      'language', 'mr', 'branch_name', 'Pune - Shivajinagar', 'product', 'MSME Working Capital',
      'emi_amount', 18500, 'outstanding_amount', 420000, 'overdue_amount', 55500, 'missed_emis', 3,
      'overdue_since', (current_date - interval '74 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-MH-PUN-9024', 'borrower_ref', 'BOR-MH-002',
      'full_name', 'Sunita Gokhale', 'phone', '+919823019024', 'email', 'sunita.g@example.in',
      'address', '42 Law College Rd, Deccan, Pune', 'city', 'Pune', 'state', 'Maharashtra', 'pincode', '411004',
      'language', 'mr', 'branch_name', 'Pune - Shivajinagar', 'product', 'Home Renovation Loan',
      'emi_amount', 14200, 'outstanding_amount', 285000, 'overdue_amount', 56800, 'missed_emis', 4,
      'overdue_since', (current_date - interval '98 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-MH-PUN-9038', 'borrower_ref', 'BOR-MH-003',
      'full_name', 'Arjun Chavan', 'phone', '+919823019038', 'email', 'arjun.c@example.in',
      'address', '88 Bhandarkar Rd, Pune', 'city', 'Pune', 'state', 'Maharashtra', 'pincode', '411005',
      'language', 'en', 'branch_name', 'Pune - Shivajinagar', 'product', 'Two-Wheeler Finance',
      'emi_amount', 4600, 'outstanding_amount', 64000, 'overdue_amount', 9200, 'missed_emis', 2,
      'overdue_since', (current_date - interval '28 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-MH-PUN-9045', 'borrower_ref', 'BOR-MH-004',
      'full_name', 'Kavita Sathe', 'phone', '+919823019045', 'email', 'kavita.s@example.in',
      'address', '7 JM Road, Shivajinagar, Pune', 'city', 'Pune', 'state', 'Maharashtra', 'pincode', '411005',
      'language', 'hi', 'branch_name', 'Pune - Shivajinagar', 'product', 'Consumer Durable',
      'emi_amount', 6200, 'outstanding_amount', 49600, 'overdue_amount', 18600, 'missed_emis', 3,
      'overdue_since', (current_date - interval '49 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-MH-NAG-9101', 'borrower_ref', 'BOR-MH-005',
      'full_name', 'Manoj Deshpande', 'phone', '+919822019101', 'email', 'manoj.d@example.in',
      'address', '19 Jhansi Rani Sq, Sitabuldi, Nagpur', 'city', 'Nagpur', 'state', 'Maharashtra', 'pincode', '440012',
      'language', 'mr', 'branch_name', 'Nagpur - Sitabuldi', 'product', 'Commercial Vehicle',
      'emi_amount', 26000, 'outstanding_amount', 610000, 'overdue_amount', 78000, 'missed_emis', 3,
      'overdue_since', (current_date - interval '66 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-MH-NAG-9118', 'borrower_ref', 'BOR-MH-006',
      'full_name', 'Neha Kulkarni', 'phone', '+919822019118', 'email', 'neha.k@example.in',
      'address', '31 Dharampeth Ext, Nagpur', 'city', 'Nagpur', 'state', 'Maharashtra', 'pincode', '440012',
      'language', 'hi', 'branch_name', 'Nagpur - Sitabuldi', 'product', 'Personal Credit Line',
      'emi_amount', 9500, 'outstanding_amount', 112000, 'overdue_amount', 19000, 'missed_emis', 2,
      'overdue_since', (current_date - interval '22 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-GJ-AHM-9201', 'borrower_ref', 'BOR-GJ-001',
      'full_name', 'Hitesh Shah', 'phone', '+919825019201', 'email', 'hitesh.s@example.in',
      'address', '104 CG Road, Navrangpura, Ahmedabad', 'city', 'Ahmedabad', 'state', 'Gujarat', 'pincode', '380009',
      'language', 'hi', 'branch_name', 'Ahmedabad - Navrangpura', 'product', 'SME Machinery Loan',
      'emi_amount', 31000, 'outstanding_amount', 890000, 'overdue_amount', 93000, 'missed_emis', 3,
      'overdue_since', (current_date - interval '71 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-GJ-AHM-9214', 'borrower_ref', 'BOR-GJ-002',
      'full_name', 'Bhavna Mehta', 'phone', '+919825019214', 'email', 'bhavna.m@example.in',
      'address', '12 Mithakhali Six Rd, Ahmedabad', 'city', 'Ahmedabad', 'state', 'Gujarat', 'pincode', '380009',
      'language', 'en', 'branch_name', 'Ahmedabad - Navrangpura', 'product', 'Personal Loan',
      'emi_amount', 11000, 'outstanding_amount', 154000, 'overdue_amount', 11000, 'missed_emis', 1,
      'overdue_since', (current_date - interval '14 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-GJ-SUR-9302', 'borrower_ref', 'BOR-GJ-003',
      'full_name', 'Pareshbhai Modi', 'phone', '+919824019302', 'email', 'paresh.m@example.in',
      'address', '58 Athwa Lines, Surat', 'city', 'Surat', 'state', 'Gujarat', 'pincode', '395001',
      'language', 'hi', 'branch_name', 'Surat - Athwa', 'product', 'Textile Working Capital',
      'emi_amount', 24500, 'outstanding_amount', 520000, 'overdue_amount', 98000, 'missed_emis', 4,
      'overdue_since', (current_date - interval '95 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-KA-BLR-9401', 'borrower_ref', 'BOR-KA-001',
      'full_name', 'Deepak Gowda', 'phone', '+919845019401', 'email', 'deepak.g@example.in',
      'address', '210 100ft Rd, Indiranagar, Bengaluru', 'city', 'Bengaluru', 'state', 'Karnataka', 'pincode', '560038',
      'language', 'en', 'branch_name', 'Bengaluru - Indiranagar', 'product', 'EV Fleet Leasing',
      'emi_amount', 21000, 'outstanding_amount', 490000, 'overdue_amount', 63000, 'missed_emis', 3,
      'overdue_since', (current_date - interval '64 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-KA-BLR-9419', 'borrower_ref', 'BOR-KA-002',
      'full_name', 'Lakshmi Narayanan', 'phone', '+919845019419', 'email', 'lakshmi.n@example.in',
      'address', '45 HAL 2nd Stage, Indiranagar, Bengaluru', 'city', 'Bengaluru', 'state', 'Karnataka', 'pincode', '560038',
      'language', 'ta', 'branch_name', 'Bengaluru - Indiranagar', 'product', 'Business Overdraft',
      'emi_amount', 15000, 'outstanding_amount', 210000, 'overdue_amount', 15000, 'missed_emis', 1,
      'overdue_since', (current_date - interval '19 days')::date::text
    ),
    jsonb_build_object(
      'account_number', 'LN-KA-MYS-9507', 'borrower_ref', 'BOR-KA-003',
      'full_name', 'Suresh Murthy', 'phone', '+919844019507', 'email', 'suresh.m@example.in',
      'address', '9 Kamakshi Hospital Rd, Saraswathipuram, Mysuru', 'city', 'Mysuru', 'state', 'Karnataka', 'pincode', '570009',
      'language', 'en', 'branch_name', 'Mysuru - Saraswathipuram', 'product', 'Auto Loan',
      'emi_amount', 12800, 'outstanding_amount', 192000, 'overdue_amount', 38400, 'missed_emis', 3,
      'overdue_since', (current_date - interval '55 days')::date::text
    )
  );

  v_intake_result := public.intake_overdue_accounts(v_intake_rows, v_u_exec);

  -- 6. Post-intake enrichment: assign risk scores, reasons, channels, agents & statuses
  for v_c in select id, account_masked, missed_emis, overdue_since, branch_id, region_id from public.cases loop
    declare
      v_dpd int := greatest(1, (current_date - v_c.overdue_since));
      v_score smallint := least(98, greatest(18, round(v_dpd * 0.45 + v_c.missed_emis * 12)::int))::smallint;
      v_band public.risk_band := case when v_score >= 70 then 'high'::public.risk_band when v_score >= 45 then 'medium'::public.risk_band else 'low'::public.risk_band end;
      v_channel public.case_channel := case when v_score >= 60 then 'field'::public.case_channel else 'digital'::public.case_channel end;
      v_agent uuid := case
        when v_c.account_masked = 'XXXX9012' then v_u_agent1
        when v_c.account_masked = 'XXXX9024' then v_u_agent1
        when v_c.account_masked = 'XXXX9038' then v_u_agent1
        when v_c.account_masked = 'XXXX9045' then v_u_agent4
        when v_c.branch_id = v_br_ahm then v_u_agent2
        when v_c.branch_id = v_br_blr then v_u_agent3
        when v_c.branch_id = v_br_nag then v_u_agent1
        else v_u_agent4
      end;
      v_reasons jsonb := jsonb_build_array(
        jsonb_build_object('factor', 'DPD Velocity', 'impact', round(v_dpd * 0.45)::int, 'detail', format('%s days past due date', v_dpd)),
        jsonb_build_object('factor', 'Missed EMIs', 'impact', v_c.missed_emis * 12, 'detail', format('%s consecutive unpaid EMIs', v_c.missed_emis)),
        jsonb_build_object('factor', 'Digital Responsiveness', 'impact', case when v_channel = 'digital' then -6 else 8 end, 'detail', case when v_channel = 'digital' then 'Opened prior payment notice' else 'Unanswered reminder window' end)
      );
    begin
      update public.cases
         set assigned_agent_id = v_agent,
             channel = v_channel,
             risk_score = v_score,
             risk_band = v_band,
             status = case
               when v_c.account_masked = 'XXXX9012' then 'in_progress'::public.case_status
               when v_c.account_masked = 'XXXX9038' then 'digital_nudged'::public.case_status
               when v_c.account_masked = 'XXXX9045' then 'promise_made'::public.case_status
               when v_c.account_masked = 'XXXX9024' then 'dispute'::public.case_status
               else 'assigned'::public.case_status
             end,
             contact_attempts = case when v_channel = 'field' then 3 else 1 end
       where id = v_c.id;

      insert into public.risk_scores (case_id, score, band, reasons, model_version)
      values (v_c.id, v_score, v_band, v_reasons, 'recoveriq-xgb-v2.4');
    end;
  end loop;

  select id into v_case_paid from public.cases where account_masked = 'XXXX9214' limit 1;
  select id into v_case_ptp from public.cases where account_masked = 'XXXX9045' limit 1;
  select id into v_case_dispute from public.cases where account_masked = 'XXXX9024' limit 1;
  select id into v_case_nudge from public.cases where account_masked = 'XXXX9012' limit 1;
  select id into v_case_demo from public.cases where account_masked = 'XXXX9038' limit 1;

  -- Confirmed payment + paid case (exercises guard_paid_closed cleanly)
  if v_case_paid is not null then
    insert into public.payments (case_id, amount, method, status, gateway_order_id, gateway_payment_id, receipt_url, confirmed_at)
    values (v_case_paid, 11000, 'upi_intent', 'confirmed', 'ord_seed_9214', 'pay_seed_9214', '/receipts/pay_seed_9214', now());
    insert into public.payment_events (gateway_event_id, payload, processed_at)
    values ('evt_seed_9214', jsonb_build_object('case_id', v_case_paid, 'amount', 11000, 'method', 'upi_intent'), now());
    update public.cases set status = 'paid', amount_recovered = 11000 where id = v_case_paid;
  end if;

  -- Sample Field Visits
  if v_case_nudge is not null then
    insert into public.visits (id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome) values
      ('33333333-3333-4333-8333-333333333001', v_case_nudge, v_u_agent1, ((now() at time zone 'Asia/Kolkata')::date - 1 + time '12:00') at time zone 'Asia/Kolkata', 18.528400, 73.844900, 12.5, 'promise_made');
  end if;

  -- Multilingual Borrower Notes (for City/State sentiment aggregation)
  insert into public.borrower_notes (case_id, agent_id, body, language, source, sentiment)
  select id, coalesce(assigned_agent_id, v_u_agent1),
    case account_masked
      when 'XXXX9012' then 'Borrower confirmed invoice delay resolved by Friday; agreed to pay via UPI.'
      when 'XXXX9024' then 'Disputing late fee calculation on May statement; refused partial payment.'
      when 'XXXX9038' then 'Will clear remaining two-wheeler EMI tomorrow evening via link.'
      when 'XXXX9045' then 'Medical expense setback this month, requesting revised installment date.'
      when 'XXXX9201' then 'Factory buyer payout received; ready to settle 1 EMI next week.'
      when 'XXXX9302' then 'Requested moratorium check due to seasonal loom shutdown.'
      when 'XXXX9401' then 'Fleet revenue recovering smoothly after route expansion.'
      when 'XXXX9419' then 'Paid first reminder link promptly, very cooperative.'
      else 'Follow-up scheduled during daytime window.'
    end,
    case account_masked when 'XXXX9012' then 'mr' when 'XXXX9419' then 'ta' when 'XXXX9045' then 'hi' else 'en' end,
    case when account_masked in ('XXXX9012','XXXX9045') then 'voice' else 'typed' end,
    case account_masked
      when 'XXXX9012' then 1
      when 'XXXX9024' then -1
      when 'XXXX9038' then 1
      when 'XXXX9045' then -1
      when 'XXXX9201' then 1
      when 'XXXX9302' then -1
      when 'XXXX9401' then 1
      when 'XXXX9419' then 1
      else 0
    end
  from public.cases where assigned_agent_id is not null;

  -- Broken & Open PTPs
  if v_case_ptp is not null then
    insert into public.promises_to_pay (case_id, promised_date, promised_amount, status, created_by)
    values (v_case_ptp, (now() at time zone 'Asia/Kolkata')::date, 18600, 'open', v_u_agent4);
    update public.promises_to_pay set promised_date = current_date - 2, created_at = now() - interval '3 days'
     where case_id = v_case_ptp and status = 'open';
    perform public.sweep_promises();
  end if;
  if v_case_demo is not null then
    insert into public.promises_to_pay (case_id, promised_date, promised_amount, status, created_by)
    values (v_case_demo, current_date + 3, 9200, 'open', v_u_agent1);
  end if;

  -- Open Dispute
  if v_case_dispute is not null then
    insert into public.disputes (case_id, raised_by, reason, status, owner_id)
    values (v_case_dispute, v_u_agent1, 'Penalty interest billed twice for April cycle', 'open', v_u_l2);
  end if;

  -- Nudges (delivered + RBI quiet-hours blocked sample)
  if v_case_demo is not null then
    insert into public.nudges (case_id, channel, status, provider_message_id, sent_at)
    values (v_case_demo, 'whatsapp', 'delivered', 'wa_msg_demo_9038', now() - interval '6 hours');
  end if;
  if v_case_nudge is not null then
    insert into public.nudges (case_id, channel, status, blocked_reason)
    values (v_case_nudge, 'sms', 'blocked', 'QUIET_HOURS_IST_19_08');
  end if;

  -- Human-in-the-loop Weight Proposals (pending + approved)
  insert into public.weight_proposals (current_weights, proposed_weights, metrics, status, reviewed_by, reviewed_at) values
    (
      '{"dpd":0.35,"missedEmis":0.25,"overdueRatio":0.18,"brokenPtp":0.14,"sentiment":0.08}'::jsonb,
      '{"dpd":0.30,"missedEmis":0.25,"overdueRatio":0.15,"brokenPtp":0.18,"sentiment":0.12}'::jsonb,
      '{"precisionGainPct":4.8,"falseEscalationDropPct":11.2,"sampleSize":1420}'::jsonb,
      'pending', null, null
    ),
    (
      '{"dpd":0.40,"missedEmis":0.25,"overdueRatio":0.18,"brokenPtp":0.12,"sentiment":0.05}'::jsonb,
      '{"dpd":0.35,"missedEmis":0.25,"overdueRatio":0.18,"brokenPtp":0.14,"sentiment":0.08}'::jsonb,
      '{"precisionGainPct":3.1,"falseEscalationDropPct":7.4,"sampleSize":980}'::jsonb,
      'approved', v_u_exec, now() - interval '1 day'
    );
end $$;
