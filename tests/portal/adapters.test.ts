import "fake-indexeddb/auto"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createAuthAdapter } from "../../apps/portal/src/services/adapters/authAdapter"
import { createCasesAdapter } from "../../apps/portal/src/services/adapters/casesAdapter"
import { createFieldAdapter } from "../../apps/portal/src/services/adapters/fieldAdapter"
import { createGovernanceAdapter } from "../../apps/portal/src/services/adapters/governanceAdapter"
import { createPayLinkAdapter } from "../../apps/portal/src/services/adapters/paylinkAdapter"
import {
  clearOutboxForUser,
  enqueueOfflineVisit,
  getOutboxNamespace,
  listOfflineVisits,
} from "../../apps/portal/src/services/offline/visitOutbox"

function makeMockSupabase(options?: {
  failedTable?: string
  visitUpsertError?: { code: string; message: string } | null
}) {
  const queriedTables: string[] = []
  const builder = (table: string) => {
    queriedTables.push(table)
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      ilike: () => chain,
      or: () => chain,
      upsert: async () => ({ error: options?.visitUpsertError ?? null }),
      insert: async () => ({ error: null }),
      single: async () => {
        if (table === "case_overview") {
          return {
            data: {
              id: "case-1",
              account_masked: "XXXX9012",
              status: "in_progress",
              channel: "field",
              risk_score: 74,
              risk_band: "high",
              is_default: true,
              assigned_agent_id: "user-agent-1",
              branch_id: "branch-pun",
              region_id: "region-mh",
              overdue_amount: 55500,
              missed_emis: 3,
              overdue_since: "2026-09-20",
              contact_attempts: 3,
              dpd: 74,
              dpd_bucket: "61-90",
              masked_name: "P****** B******",
              masked_phone: "******9012",
              city: "Pune",
              state: "Maharashtra",
              pincode: "411005",
            },
            error: null,
          }
        }
        if (table === "cases") {
          return { data: { id: "case-1", borrower_id: "bor-1", account_id: "acc-1" }, error: null }
        }
        if (table === "borrower_pii") {
          return {
            data: { borrower_id: "bor-1", full_name: "Prakash Bhosale", phone: "+919823019012", email: null, address: "Pune" },
            error: null,
          }
        }
        if (table === "loan_accounts") {
          return { data: { id: "acc-1", account_number: "LN-MH-PUN-9012", product: "MSME", emi_amount: 18500, outstanding_amount: 420000 }, error: null }
        }
        return { data: null, error: null }
      },
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (val: { data: unknown[]; error: { message: string } | null }) => void) =>
        Promise.resolve(resolve({ data: [], error: options?.failedTable === table ? { message: "Cannot load " + table } : null })),
    }
    return chain
  }

  return {
    queriedTables,
    client: {
      from: (table: string) => builder(table),
      auth: {
        signOut: vi.fn(async () => ({ error: null })),
        signInWithPassword: vi.fn(async () => ({ data: { user: { id: "u1", email: "agent@recoveriq.local" } }, error: null })),
        getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      },
      removeAllChannels: vi.fn(async () => []),
      channel: vi.fn(() => ({
        on: vi.fn().mockReturnThis(),
        subscribe: vi.fn().mockReturnThis(),
      })),
      removeChannel: vi.fn(async () => "ok"),
    },
  }
}

describe("Portal adapters, PII guards, Demo Switcher & Visit Outbox", () => {
  beforeEach(async () => {
    await clearOutboxForUser("user-a")
    await clearOutboxForUser("user-b")
  })

  it("never queries borrower_pii or loan_accounts when role is executive or l1_manager", async () => {
    for (const role of ["executive", "l1_manager"] as const) {
      const mock = makeMockSupabase()
      const casesAdapter = createCasesAdapter(mock.client as never)
      const detail = await casesAdapter.getCaseDetail("case-1", role)
      expect(mock.queriedTables).not.toContain("borrower_pii")
      expect(mock.queriedTables).not.toContain("loan_accounts")
      expect(detail.pii).toBeNull()
      expect(detail.loanAccount).toBeNull()
    }

    const agentMock = makeMockSupabase()
    const agentCases = createCasesAdapter(agentMock.client as never)
    const agentDetail = await agentCases.getCaseDetail("case-1", "agent")
    expect(agentMock.queriedTables).toContain("borrower_pii")
    expect(agentMock.queriedTables).toContain("loan_accounts")
    expect(agentDetail.pii?.full_name).toBe("Prakash Bhosale")
  })

  it("reports failed detail queries instead of showing an empty history", async () => {
    const mock = makeMockSupabase({ failedTable: "payments" })
    await expect(createCasesAdapter(mock.client as never).getCaseDetail("case-1", "agent"))
      .rejects.toThrow("Cannot load payments")
  })

  it("namespaces IndexedDB visit outbox by user_id, deduplicates UUIDs, and quarantines 42501 RLS failures", async () => {
    expect(getOutboxNamespace("user-a")).toBe("rq_offline_visits:user-a")
    const sharedId = "visit-uuid-1"
    await enqueueOfflineVisit("user-a", {
      id: sharedId,
      caseId: "case-1",
      userId: "user-a",
      checkedInAt: "2026-12-05T10:00:00.000Z",
      lat: 18.52,
      lng: 73.85,
      accuracyM: 12,
      outcome: "visited",
      status: "pending",
    })
    await enqueueOfflineVisit("user-a", {
      id: sharedId,
      caseId: "case-1",
      userId: "user-a",
      checkedInAt: "2026-12-05T10:00:05.000Z",
      lat: 18.52,
      lng: 73.85,
      accuracyM: 12,
      outcome: "visited",
      status: "pending",
    })

    expect(await listOfflineVisits("user-a")).toHaveLength(1)
    expect(await listOfflineVisits("user-b")).toHaveLength(0)

    const rlsBlockedMock = makeMockSupabase({
      visitUpsertError: { code: "42501", message: "new row violates row-level security policy" },
    })
    const fieldAdapter = createFieldAdapter(rlsBlockedMock.client as never)
    const summary = await fieldAdapter.syncOfflineVisitsSummary("user-a")
    expect(summary.synced).toBe(0)
    expect(summary.failedPermanent).toBe(1)
    expect(summary.pending).toBe(0)
  })

  it("quarantines stored fallback coordinates without sending them to the server", async () => {
    const mock = makeMockSupabase()
    await enqueueOfflineVisit("user-a", {
      id: "old", caseId: "old-case", userId: "user-a", checkedInAt: new Date().toISOString(),
      lat: 18.5204, lng: 73.8567, accuracyM: null, outcome: "not_home_gps_fallback_branch", status: "pending",
    })
    expect(await createFieldAdapter(mock.client as never).syncOfflineVisitsSummary("user-a"))
      .toEqual({ synced: 0, failedPermanent: 1, pending: 0 })
    expect(mock.queriedTables).toEqual([])
    expect((await listOfflineVisits("user-a", true))[0].status).toBe("quarantined")
  })

  it("rejects signInDemoRole outside dev or when VITE_ENABLE_DEMO_SWITCHER !== true", async () => {
    const mock = makeMockSupabase()
    const disabledAuth = createAuthAdapter(mock.client as never, { isDev: false, enableDemoSwitcher: "true" })
    await expect(disabledAuth.signInDemoRole("agent")).rejects.toThrow(/disabled/i)

    const flagOffAuth = createAuthAdapter(mock.client as never, { isDev: true, enableDemoSwitcher: "false" })
    await expect(flagOffAuth.signInDemoRole("agent")).rejects.toThrow(/disabled/i)
  })

  it("reads checkout from the signed summary and sends only PTP and hardship actions", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ checkoutUrl: "https://rzp.io/i/demo" }))
    const paylink = createPayLinkAdapter("http://localhost", "anon", fetchMock as never)
    const summary = await paylink.fetchPublicCaseSummary("case-1", "signed")
    expect(summary.checkoutUrl).toBe("https://rzp.io/i/demo")
    await paylink.submitBorrowerPtp("case-1", "signed", "2026-12-10", 4600)
    await paylink.submitBorrowerHardship("case-1", "signed", "Temporary salary delay")
    expect(fetchMock.mock.calls.map(([, init]) => init.method)).toEqual(["GET", "POST", "POST"])
  })

  it("rejects missing or invalid GPS before writing to Supabase or the outbox", async () => {
    const mock = makeMockSupabase()
    const adapter = createFieldAdapter(mock.client as never)
    for (const coords of [{}, { lat: 0 }, { lat: NaN, lng: 0 }, { lat: 0, lng: 181 }]) {
      await expect(adapter.recordVisitCheckIn({ caseId: "c", outcome: "not_home", ...coords }, "user-a"))
        .rejects.toThrow(/location unavailable/i)
    }
    expect(mock.queriedTables).toEqual([])
    expect(await listOfflineVisits("user-a")).toEqual([])
  })

  it("throws on online permanent FK rejection 23503 instead of queueing into offline outbox", async () => {
    const fkFailMock = makeMockSupabase({
      visitUpsertError: { code: "23503", message: "insert on table visits violates foreign key constraint" },
    })
    const fieldAdapter = createFieldAdapter(fkFailMock.client as never)
    await expect(
      fieldAdapter.recordVisitCheckIn({ caseId: "bad-case", lat: 18.5, lng: 73.8, outcome: "visited" }, "user-a"),
    ).rejects.toThrow(/foreign key/i)
    expect(await listOfflineVisits("user-a")).toHaveLength(0)
  })

  it("audit_log continuity check catches mismatched hashes even across ID sequence gaps", async () => {
    const auditMockClient = {
      from: () => ({
        select: () => ({
          order: () => ({
            limit: async () => ({
              data: [
                { id: 12, created_at: "2026-12-05T10:02:00Z", actor_role: "executive", action: "update", entity: "config", entity_id: "k", prev_hash: "tampered_hash", row_hash: "h2" },
                { id: 10, created_at: "2026-12-05T10:00:00Z", actor_role: "executive", action: "update", entity: "config", entity_id: "k", prev_hash: null, row_hash: "h1" },
              ],
              error: null,
            }),
          }),
        }),
      }),
    }
    const gov = createGovernanceAdapter(auditMockClient as never)
    const audit = await gov.fetchAuditLogSlice(30)
    expect(audit.chainIntact).toBe(false)
  })

  it("aligns borrower_notes insert & batch offline sync with Shubham's RPCs (sync_agent_batch, review_weight_proposal, regional_city_metrics)", async () => {
    const insertedNotes: Array<Record<string, unknown>> = []
    const rpcCalls: Array<{ fn: string; args: unknown }> = []

    const shubhamClient = {
      from: (table: string) => ({
        insert: async (payload: Record<string, unknown>) => {
          if (table === "borrower_notes") insertedNotes.push(payload)
          return { error: null }
        },
        select: () => ({
          data:
            table === "regional_city_metrics"
              ? [{ state: "Maharashtra", city: "Pune", borrowers_with_notes: 4, notes_count: 6, avg_sentiment: 0.5, positive_count: 3, negative_count: 2, default_rate_pct: 25 }]
              : [],
          error: null,
        }),
      }),
      rpc: vi.fn(async (fn: string, args: unknown) => {
        rpcCalls.push({ fn, args })
        if (fn === "sync_agent_batch") {
          const items = (args as { p_items: Array<{ id: string; kind: string }> }).p_items
          return {
            data: items.map((it) => ({ id: it.id, kind: it.kind, status: "accepted" })),
            error: null,
          }
        }
        return { data: { ok: true }, error: null }
      }),
    }

    const field = createFieldAdapter(shubhamClient as never)
    await field.addBorrowerNote({ caseId: "case-1", body: "Promised Friday", language: "en", source: "typed", sentiment: 1 }, "user-a")
    expect(insertedNotes).toHaveLength(1)
    expect(insertedNotes[0].sentiment).toBeUndefined()
    expect(typeof insertedNotes[0].recorded_at).toBe("string")

    await enqueueOfflineVisit("user-a", {
      id: "visit-rpc-1",
      caseId: "case-1",
      userId: "user-a",
      checkedInAt: "2026-12-09T10:00:00.000Z",
      lat: 18.52,
      lng: 73.85,
      accuracyM: 10,
      outcome: "met_borrower",
      status: "pending",
    })
    const syncRes = await field.syncOfflineVisitsSummary("user-a")
    expect(syncRes.synced).toBe(1)
    expect(rpcCalls.some((c) => c.fn === "sync_agent_batch")).toBe(true)

    const gov = createGovernanceAdapter(shubhamClient as never)
    const sentRows = await gov.fetchRegionalSentiment()
    expect(sentRows[0].city).toBe("Pune")
    expect(sentRows[0]).toMatchObject({ avgSentiment: 0.5, positiveCount: 3, negativeCount: 2, defaultRatePct: 25 })

    await gov.reviewWeightProposal("wp-1", "approved")
    expect(rpcCalls.some((c) => c.fn === "review_weight_proposal")).toBe(true)
  })
})
