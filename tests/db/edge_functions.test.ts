// @vitest-environment node
import { runLive, SUPABASE_URL, ANON_KEY, SERVICE_ROLE_KEY } from "./local"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { beforeAll, describe, expect, it } from "vitest"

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

describe.runIf(runLive)("Local Supabase Edge Functions Security & State Integrity", () => {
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

  it("paylink rejects invalid tokens and the retired demo confirmation action", async () => {
    const { data: paidCase } = await admin.from("cases").select("id").eq("account_masked", "XXXX9214").single()
    const forbiddenToken = await callFn("paylink", {
      method: "GET",
      query: `?caseId=${paidCase!.id}&t=invalid.token`,
    })
    expect(forbiddenToken.status).toBe(403)

    const result = await callFn("paylink", {
      body: { caseId: "demo", token: "demo", action: "confirm_payment", amount: 9200 },
    })
    expect(result.status).toBe(403)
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
