// @vitest-environment node
import { runLive, SUPABASE_URL, ANON_KEY, SERVICE_ROLE_KEY } from "./local"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { beforeAll, describe, expect, it } from "vitest"

const DEV_PASSWORD = "RecoverIQ!Dev2026"

function makeClient(key: string): SupabaseClient {
  if (!key) {
    throw new Error("Missing test Supabase API key")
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

describe.runIf(runLive)("Local Supabase RLS, PII Boundaries, and Postgres Triggers", () => {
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

  it("test_agent_sees_only_assigned_cases", async () => {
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
  })
})
