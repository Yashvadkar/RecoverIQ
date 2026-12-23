// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { beforeAll, afterAll, it, expect } from 'vitest'

// Only the Supabase platform objects are stubbed. Run the app migrations and
// the local seed against a fresh in-memory Postgres instance.
const db = new PGlite({ extensions: { pgcrypto } })
beforeAll(async () => {
  await db.exec(`
    create schema extensions;
    create schema auth;
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create publication supabase_realtime;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table auth.users (
      id uuid primary key, instance_id uuid, aud text, role text, email text, encrypted_password text,
      email_confirmed_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text,
      email_change text, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz
    );
    create table auth.identities (id uuid primary key, user_id uuid, provider_id text, identity_data jsonb,
      provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz, unique(provider_id, provider));
  `)
  const dir = "supabase/migrations"
  for (const file of [...readdirSync(dir).filter(f => f.endsWith(".sql")).sort(), "../seed.sql"]) {
    try {
      await db.exec(readFileSync(dir + "/" + file, "utf8"))
    } catch (err) {
      const e = err as Error & { where?: string; detail?: string; hint?: string }
      throw new Error([file, e.message, e.where, e.detail, e.hint].join(" "))
    }
  }
}, 60000)
afterAll(async () => { await db.close() })

it("reconciles the seeded payment", async () => {
  const { rows } = await db.query("select amount_remaining::float as balance from case_overview where account_masked = 'XXXX9214'")
  expect(rows).toEqual([{balance: 0}])
})

it("applies partial and final captured payments exactly once and refuses premature settlement", async () => {
  const balance = async () => (await db.query(`
    select amount_remaining::float as balance, status from case_overview where account_masked = 'XXXX9401'
  `)).rows[0]
  async function capture(id: string, amount: number) {
    await db.query(`
      insert into payments(case_id, amount, method, gateway_order_id)
      select id, $1, 'payment_link', $2 from cases where account_masked = 'XXXX9401'
    `, [amount, id])
    const event = {
      event: "payment_link.paid",
      payload: {
        payment_link: { entity: { id } },
        payment: { entity: { id: "pay_" + id, status: "captured", amount: amount * 100 } },
      },
    }
    const apply = async () => (await db.query<{ result: string }>(
      "select apply_payment_event($1, $2)->>'result' as result", [id, JSON.stringify(event)]
    )).rows[0].result
    expect(await apply()).toBe("confirmed")
    expect(await apply()).toBe("duplicate")
  }
  const settle = () => db.exec("update cases set status = 'paid' where account_masked = 'XXXX9401'")
  await expect(settle()).rejects.toMatchObject({ code: "23514" })
  await capture("first", 21000)
  expect(await balance()).toMatchObject({ balance: 42000, status: "assigned" })
  await expect(settle()).rejects.toMatchObject({ code: "23514" })
  await capture("last", 42000)
  expect(await balance()).toEqual({ balance: 0, status: "paid" })
})

it("refuses open promises and records only one escalation per broken promise", async () => {
  const escalate = (account: string) => db.query(`
    select (escalate_broken_promise(c.id, p.id, (select id from profiles where role = 'executive'))).status
    from cases c join promises_to_pay p on p.case_id = c.id where c.account_masked = $1
  `, [account])
  await expect(escalate("XXXX9038")).rejects.toMatchObject({ code: "23514" })
  expect((await escalate("XXXX9045")).rows).toEqual([{ status: "escalated" }])
  await escalate("XXXX9045")
  expect((await db.query("select id from case_events where event_type = 'broken_ptp_escalated'")).rows).toHaveLength(1)
})

it("counts mixed notes and computes defaults across distinct cases", async () => {
  await db.exec(`
    update borrower_notes set sentiment = case when case_id = (
      select id from cases where account_masked = 'XXXX9401'
    ) then 1 else -1 end;
    update cases set is_default = (account_masked = 'XXXX9401')
      where account_masked in ('XXXX9401','XXXX9419');
  `)
  const { rows } = await db.query(`
    select avg_sentiment, notes_count, positive_count, negative_count, default_rate_pct::float as rate
    from regional_city_metrics where city = 'Bengaluru'
  `)
  expect(rows).toEqual([{ avg_sentiment: null, notes_count: 2, positive_count: 1, negative_count: 1, rate: 50 }])
})

it("logs a duplicate visit only once inside the allowed contact window", async () => {
  const insert = () => db.exec(`
    insert into visits(id, case_id, agent_id, checked_in_at, lat, lng, outcome)
    select '33333333-3333-4333-8333-333333333002', id, assigned_agent_id,
      ((now() at time zone 'Asia/Kolkata')::date - 1 + time '13:00') at time zone 'Asia/Kolkata',
      18.52, 73.85, 'met_borrower' from cases where account_masked = 'XXXX9012'
    on conflict (id) do nothing
  `)
  await insert()
  await insert()
  expect((await db.query("select id from visits where id = '33333333-3333-4333-8333-333333333002'")).rows).toHaveLength(1)
})

it("recomputes defaults and links the resulting audit rows", async () => {
  const setThreshold = async (n: number) => {
    await db.query("update config set value = to_jsonb($1::int) where key = 'default_missed_emis'", [n])
    return (await db.query("select is_default from cases where account_masked = 'XXXX9012'")).rows[0]
  }
  expect(await setThreshold(4)).toEqual({ is_default: false })
  expect(await setThreshold(3)).toEqual({ is_default: true })
  const { rows } = await db.query("select verify_audit_chain()->'ok' as intact")
  expect(rows).toEqual([{ intact: true }])
})

it("limits regional metrics to the signed-in manager's region", async () => {
  await db.transaction(async tx => {
    await tx.query(`
      select set_config('request.jwt.claim.sub', id::text, true) from profiles where role = 'l1_manager'
    `)
    await tx.exec("set local role authenticated")
    const { rows } = await tx.query("select distinct state from regional_city_metrics")
    expect(rows).toEqual([{ state: "Maharashtra" }])
    expect((await tx.query("select borrower_id from borrower_pii")).rows).toEqual([])
  })
})

it("posts borrower actions only through the service and routes each to its own staff queue", async () => {
  const {rows:[{id}]} = await db.query<{id:string}>(`
    select id from cases where status in ('assigned','new','digital_nudged','in_progress')
      and exists (select from profiles p where p.role='l2_manager' and p.is_active and p.branch_id=cases.branch_id)
      and overdue_amount - amount_recovered > 1000
      and not exists (select from promises_to_pay where case_id=cases.id and status='open')
      order by id limit 1
  `)
  const action = "select record_borrower_action($1,$2,current_date+3,1000,$3)"
  await expect(db.transaction(async tx => {
    await tx.exec("set local role authenticated")
    await tx.query(action,[id,"schedule_ptp",null])
  })).rejects.toMatchObject({code:"42501"})
  await db.transaction(async tx => {
    await tx.exec("set local role service_role")
    await tx.query(action,[id,"schedule_ptp",null])
    await tx.query(action,[id,"submit_hardship","Reduced income"])
    await tx.query(action,[id,"submit_dispute","Payment missing"])
  })
  expect((await db.query("select created_by from promises_to_pay where case_id=$1 and status='open'",[id])).rows).toEqual([{created_by:null}])
  expect((await db.query("select kind from assistance_requests where case_id=$1 and owner_id is not null",[id])).rows).toEqual([{kind:"hardship"}])
  expect((await db.query("select source,reason from disputes where case_id=$1 and status='open'",[id])).rows).toEqual([{source:"borrower",reason:"Payment missing"}])
  expect((await db.query("select event_type from case_events where case_id=$1 and actor_id is null",[id])).rows.map(row=>row.event_type)).toEqual(expect.arrayContaining(["promise_created","assistance_requested","dispute_raised"]))
  await expect(db.query(action,[id,"submit_dispute","Duplicate dispute"])).rejects.toThrow()
})
