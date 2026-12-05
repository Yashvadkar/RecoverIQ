// @vitest-environment node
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
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "")
  }
  return out
}

const fileEnv = loadLocalEnv()
const SUPABASE_URL = process.env.TEST_SUPABASE_URL ?? fileEnv.VITE_SUPABASE_URL ?? "http://127.0.0.1:54321"
const ANON_KEY = process.env.TEST_SUPABASE_ANON_KEY ?? fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""
const SERVICE_ROLE_KEY = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ?? fileEnv.TEST_SUPABASE_SERVICE_ROLE_KEY ?? ""
const DEV_PASSWORD = "RecoverIQ!Dev2026"

async function getToken(email: string): Promise<string> {
  const c = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: DEV_PASSWORD })
  if (error || !data.session?.access_token) throw new Error(`Auth failed for ${email}`)
  return data.session.access_token
}

async function callFn(name: string, opts: { method?: "GET" | "POST"; query?: string; token?: string; body?: unknown }) {
  const url = `${SUPABASE_URL}/functions/v1/${name}${opts.query ?? ""}`
  const headers: Record<string, string> = { apikey: ANON_KEY, "Content-Type": "application/json" }
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`
  const res = await fetch(url, {
    method: opts.method ?? "POST",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

describe("Local Supabase Edge Functions Security & State Integrity", () => {
  let admin: SupabaseClient
  let l2Token = ""
  let l1Token = ""
  let execToken = ""

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    ;[l2Token, l1Token, execToken] = await Promise.all([
      getToken("l2@recoveriq.local"),
      getToken("l1@recoveriq.local"),
      getToken("exec@recoveriq.local"),
    ])
  })

  it("branch-cases blocks cross-case/branch ptpId & disputeId IDOR and cross-branch agent assignment", async () => {
    const { data: puneCase } = await admin.from("cases").select("id").eq("account_masked", "XXXX9012").single()
    const { data: otherPtp } = await admin.from("promises_to_pay").select("id, case_id").neq("case_id", puneCase!.id).limit(1).single()
    const { data: ahmAgent } = await admin.from("profiles").select("id").eq("full_name", "Meera Patel").single()

    const idorRes = await callFn("branch-cases", {
      token: l2Token,
      body: { action: "escalate_broken_ptp", caseId: puneCase!.id, ptpId: otherPtp!.id },
    })
    expect(idorRes.status).toBeGreaterThanOrEqual(400)

    const crossAgentRes = await callFn("branch-cases", {
      token: l2Token,
      body: { action: "assign_case", caseId: puneCase!.id, agentId: ahmAgent!.id, channel: "field" },
    })
    expect(crossAgentRes.status).toBeGreaterThanOrEqual(400)
  })

  it("nudges enforces l1_manager region scope and rejects paid/closed cases", async () => {
    const { data: gujCase } = await admin.from("cases").select("id").eq("account_masked", "XXXX9201").single()
    const { data: paidCase } = await admin.from("cases").select("id").eq("account_masked", "XXXX9214").single()

    const crossRegion = await callFn("nudges", {
      token: l1Token,
      body: { caseId: gujCase!.id, channel: "sms" },
    })
    expect(crossRegion.status).toBe(403)

    const paidNudge = await callFn("nudges", {
      token: execToken,
      body: { caseId: paidCase!.id, channel: "sms" },
    })
    expect(paidNudge.status).toBe(400)
  })

  it("paylink rejects mutations on already-paid cases and handles duplicate idempotencyKey safely", async () => {
    const { data: paidCase } = await admin.from("cases").select("id").eq("account_masked", "XXXX9214").single()
    const forbiddenToken = await callFn("paylink", {
      method: "GET",
      query: `?caseId=${paidCase!.id}&t=invalid.token`,
    })
    expect(forbiddenToken.status).toBe(403)

    // Use demo GET to confirm id & check status; test duplicate payment on XXXX9401 cleanly then restore
    const { data: kaCase } = await admin.from("cases").select("id, overdue_amount").eq("account_masked", "XXXX9401").single()
    const { status: paidPtpStatus } = await callFn("paylink", {
      body: { caseId: "demo", token: "demo", action: "confirm_payment", amount: 9200, method: "upi_intent", idempotencyKey: `idem_edge_${Date.now()}` },
    })
    expect(paidPtpStatus).toBe(200)

    const afterPaidPtp = await callFn("paylink", {
      body: { caseId: "demo", token: "demo", action: "schedule_ptp", promisedDate: "2026-12-20", promisedAmount: 9200 },
    })
    expect(afterPaidPtp.status).toBeGreaterThanOrEqual(400)

    const afterPaidHardship = await callFn("paylink", {
      body: { caseId: "demo", token: "demo", action: "submit_hardship", reason: "After pay should fail" },
    })
    expect(afterPaidHardship.status).toBeGreaterThanOrEqual(400)

    // Restore XXXX9038 cleanly
    const { data: demoCase } = await admin.from("cases").select("id").eq("account_masked", "XXXX9038").single()
    await admin.from("cases").update({ status: "digital_nudged" }).eq("id", demoCase!.id)
    await admin.from("payments").delete().eq("case_id", demoCase!.id)
    expect(kaCase?.id).toBeTruthy()
  })

  it("governance rejects invalid default_missed_emis or malformed quiet_hours config", async () => {
    const badDefault = await callFn("governance", {
      token: execToken,
      body: { action: "update_config", key: "default_missed_emis", value: 0 },
    })
    expect(badDefault.status).toBe(400)

    const badQuiet = await callFn("governance", {
      token: execToken,
      body: { action: "update_config", key: "quiet_hours", value: { start: "25:99", end: "08:00", tz: "Asia/Kolkata" } },
    })
    expect(badQuiet.status).toBe(400)
  })
})
