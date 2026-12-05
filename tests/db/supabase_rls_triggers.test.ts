// @vitest-environment node
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { beforeAll, describe, expect, it } from "vitest"

function loadLocalEnv(): Record<string, string> {
  const out: Record<string, string> = {}
  const envPath = path.resolve(process.cwd(), ".env.local")
  if (!fs.existsSync(envPath)) return out
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "")
    out[key] = val
  }
  return out
}

const fileEnv = loadLocalEnv()
const SUPABASE_URL = process.env.TEST_SUPABASE_URL ?? fileEnv.VITE_SUPABASE_URL ?? "http://127.0.0.1:54321"
const ANON_KEY = process.env.TEST_SUPABASE_ANON_KEY ?? fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""
const SERVICE_ROLE_KEY =
  process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ?? fileEnv.TEST_SUPABASE_SERVICE_ROLE_KEY ?? ""
const DEV_PASSWORD = "RecoverIQ!Dev2026"

function makeClient(key: string): SupabaseClient {
  if (!key) {
    throw new Error("Missing Supabase API key: run supabase start and populate .env.local")
  }
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function signInAs(email: string): Promise<SupabaseClient> {
  const client = makeClient(ANON_KEY)
  const { error } = await client.auth.signInWithPassword({ email, password: DEV_PASSWORD })
  if (error) throw new Error(`Auth failed for ${email}: ${error.message}`)
  return client
}

describe("Local Supabase RLS, PII Boundaries, and Postgres Triggers", () => {
  let admin: SupabaseClient

  beforeAll(async () => {
    admin = makeClient(SERVICE_ROLE_KEY)
    const { error } = await admin.from("regions").select("id").limit(1)
    if (error) throw new Error(`Supabase local connection failed: ${error.message}`)
  })

  it("test_anon_cannot_select_cases_or_borrowers", async () => {
    const anon = makeClient(ANON_KEY)
    const casesRes = await anon.from("cases").select("id").limit(5)
    const borrowersRes = await anon.from("borrowers").select("id").limit(5)
    const piiRes = await anon.from("borrower_pii").select("borrower_id").limit(5)

    expect(casesRes.error ?? (casesRes.data?.length === 0 ? true : null)).toBeTruthy()
    expect(borrowersRes.error ?? (borrowersRes.data?.length === 0 ? true : null)).toBeTruthy()
    expect(piiRes.error ?? (piiRes.data?.length === 0 ? true : null)).toBeTruthy()
  })

  it("test_executive_and_l1_denied_borrower_pii_but_allowed_case_overview", async () => {
    for (const email of ["exec@recoveriq.local", "l1@recoveriq.local"]) {
      const client = await signInAs(email)
      const { data: piiRows, error: piiErr } = await client.from("borrower_pii").select("full_name, phone")
      expect(piiErr).toBeNull()
      expect(piiRows).toEqual([])

      const { data: acctRows, error: acctErr } = await client.from("loan_accounts").select("account_number")
      expect(acctErr).toBeNull()
      expect(acctRows).toEqual([])

      const { data: overviewRows, error: ovErr } = await client
        .from("case_overview")
        .select("id, masked_name, masked_phone, city, state")
        .limit(5)
      expect(ovErr).toBeNull()
      expect((overviewRows ?? []).length).toBeGreaterThan(0)
      for (const row of overviewRows ?? []) {
        expect(row.masked_name).toContain("*")
        expect(row.masked_phone?.startsWith("******")).toBe(true)
      }
    }
  })

  it("test_agent_sees_only_assigned_cases_and_inserts_idempotent_visit", async () => {
    const agent = await signInAs("agent@recoveriq.local")
    const { data: authData } = await agent.auth.getUser()
    const agentId = authData.user?.id
    expect(agentId).toBeTruthy()

    const { data: visibleCases, error: cErr } = await agent
      .from("cases")
      .select("id, assigned_agent_id, account_masked")
    expect(cErr).toBeNull()
    expect((visibleCases ?? []).length).toBeGreaterThan(0)
    for (const row of visibleCases ?? []) {
      expect(row.assigned_agent_id).toBe(agentId)
    }

    const { data: piiRows, error: piiErr } = await agent.from("borrower_pii").select("borrower_id, full_name")
    expect(piiErr).toBeNull()
    expect((piiRows ?? []).length).toBeGreaterThan(0)

    const targetCaseId = visibleCases![0].id
    const visitId = crypto.randomUUID()
    const visitRow = {
      id: visitId,
      case_id: targetCaseId,
      agent_id: agentId!,
      checked_in_at: new Date().toISOString(),
      lat: 18.5204,
      lng: 73.8567,
      accuracy_m: 10.2,
      outcome: "vitest_idempotent_checkin",
    }

    const first = await agent.from("visits").upsert(visitRow, { onConflict: "id", ignoreDuplicates: true })
    expect(first.error).toBeNull()
    const second = await agent.from("visits").upsert(visitRow, { onConflict: "id", ignoreDuplicates: true })
    expect(second.error).toBeNull()

    const { data: savedVisits } = await admin.from("visits").select("id").eq("id", visitId)
    expect(savedVisits).toHaveLength(1)
  })

  it("test_guard_paid_closed_rejects_paid_without_confirmed_payment_and_passes_after_confirm", async () => {
    const { data: targetCase, error: findErr } = await admin
      .from("cases")
      .select("id, status")
      .eq("account_masked", "XXXX9401")
      .single()
    expect(findErr).toBeNull()

    await admin.from("cases").update({ status: "assigned" }).eq("id", targetCase!.id)
    await admin.from("payments").delete().eq("case_id", targetCase!.id)

    const { error: blockedErr } = await admin
      .from("cases")
      .update({ status: "paid" })
      .eq("id", targetCase!.id)
    expect(blockedErr).not.toBeNull()
    expect(blockedErr!.code).toBe("23514")

    const { data: insertedPay, error: payErr } = await admin
      .from("payments")
      .insert({
        case_id: targetCase!.id,
        amount: 63000,
        method: "upi_intent",
        status: "confirmed",
        gateway_order_id: `ord_test_${Date.now()}`,
        gateway_payment_id: `pay_test_${Date.now()}`,
        confirmed_at: new Date().toISOString(),
      })
      .select("id")
      .single()
    expect(payErr).toBeNull()

    const { error: paidErr } = await admin
      .from("cases")
      .update({ status: "paid" })
      .eq("id", targetCase!.id)
    expect(paidErr).toBeNull()

    await admin.from("cases").update({ status: "assigned" }).eq("id", targetCase!.id)
    if (insertedPay?.id) await admin.from("payments").delete().eq("id", insertedPay.id)
  })

  it("test_config_default_missed_emis_recomputes_is_default_and_appends_hash_chained_audit_log", async () => {
    const { data: quietRow } = await admin.from("config").select("value").eq("key", "quiet_hours").single()
    expect(quietRow?.value).toMatchObject({ start: "19:00", end: "08:00", tz: "Asia/Kolkata" })

    const { error: updErr } = await admin
      .from("config")
      .update({ value: 4 })
      .eq("key", "default_missed_emis")
    expect(updErr).toBeNull()

    const { data: threeEmiCase } = await admin
      .from("cases")
      .select("is_default, missed_emis")
      .eq("account_masked", "XXXX9012")
      .single()
    expect(threeEmiCase?.missed_emis).toBe(3)
    expect(threeEmiCase?.is_default).toBe(false)

    await admin.from("config").update({ value: 3 }).eq("key", "default_missed_emis")
    const { data: restoredCase } = await admin
      .from("cases")
      .select("is_default")
      .eq("account_masked", "XXXX9012")
      .single()
    expect(restoredCase?.is_default).toBe(true)

    const { data: auditSlice, error: auditErr } = await admin
      .from("audit_log")
      .select("id, entity, action, prev_hash, row_hash")
      .order("id", { ascending: true })
      .limit(25)
    expect(auditErr).toBeNull()
    expect((auditSlice ?? []).length).toBeGreaterThan(2)
    for (let i = 1; i < auditSlice!.length; i++) {
      expect(auditSlice![i].row_hash).toBeTruthy()
      expect(auditSlice![i].prev_hash).toBe(auditSlice![i - 1].row_hash)
    }
  })
})
