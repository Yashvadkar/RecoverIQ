import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@shared/database.types"
import { callEdgeFunction } from "../../lib/supabase"
import { isMissingRpcError } from "./rpcCompat"
import type {
  AppRole,
  BorrowerPiiRow,
  CaseChannel,
  CaseDetailBundle,
  CaseFilter,
  CasesAdapter,
  CaseSummaryRow,
  LoanAccountRow,
  RiskReasonItem,
} from "./types"

function mapOverviewRow(row: Database["public"]["Views"]["case_overview"]["Row"]): CaseSummaryRow {
  return {
    id: row.id ?? "",
    accountMasked: row.account_masked ?? "",
    status: row.status ?? "new",
    channel: row.channel ?? "unrouted",
    riskScore: row.risk_score,
    riskBand: row.risk_band,
    isDefault: Boolean(row.is_default),
    assignedAgentId: row.assigned_agent_id,
    branchId: row.branch_id ?? "",
    regionId: row.region_id ?? "",
    overdueAmount: Number(row.overdue_amount ?? 0),
    missedEmis: row.missed_emis ?? 0,
    overdueSince: row.overdue_since ?? "",
    contactAttempts: row.contact_attempts ?? 0,
    dpd: row.dpd ?? 0,
    dpdBucket: row.dpd_bucket ?? "0-30",
    maskedName: row.masked_name ?? "",
    maskedPhone: row.masked_phone ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    pincode: row.pincode ?? "",
    amountRecovered: row.amount_recovered !== undefined ? Number(row.amount_recovered ?? 0) : undefined,
    amountRemaining: row.amount_remaining !== undefined ? Number(row.amount_remaining ?? 0) : undefined,
    preferredLanguage: row.preferred_language ?? undefined,
  }
}

export function createCasesAdapter(client: SupabaseClient<Database>): CasesAdapter {
  return {
    async listCases(_role: AppRole, filters?: CaseFilter) {
      let query = client
        .from("case_overview")
        .select("*")
        .order("risk_score", { ascending: false, nullsFirst: false })

      if (filters?.dpdBucket && filters.dpdBucket !== "all") {
        query = query.eq("dpd_bucket", filters.dpdBucket)
      }
      if (filters?.channel && filters.channel !== "all") {
        query = query.eq("channel", filters.channel)
      }
      if (filters?.status && filters.status !== "all") {
        query = query.eq("status", filters.status)
      }
      const term = filters?.search?.trim()
      if (term) {
        query = query.or(`account_masked.ilike.%${term}%,masked_name.ilike.%${term}%,city.ilike.%${term}%,pincode.ilike.%${term}%`)
      }

      const { data, error } = await query
      if (error) throw new Error(error.message)
      return (data ?? []).map(mapOverviewRow)
    },

    async getCaseDetail(caseId: string, role: AppRole): Promise<CaseDetailBundle> {
      const { data: overview, error: ovErr } = await client
        .from("case_overview")
        .select("*")
        .eq("id", caseId)
        .single()
      if (ovErr || !overview) throw new Error(ovErr?.message || "Case not found")

      const [riskRes, visitsRes, notesRes, ptpsRes, dispRes, payRes, nudgeRes, evtRes] = await Promise.all([
        client.from("risk_scores").select("*").eq("case_id", caseId).order("computed_at", { ascending: false }).limit(1),
        client.from("visits").select("*").eq("case_id", caseId).order("checked_in_at", { ascending: false }),
        client.from("borrower_notes").select("*").eq("case_id", caseId).order("created_at", { ascending: false }),
        client.from("promises_to_pay").select("*").eq("case_id", caseId).order("created_at", { ascending: false }),
        client.from("disputes").select("*").eq("case_id", caseId).order("created_at", { ascending: false }),
        client.from("payments").select("*").eq("case_id", caseId).order("created_at", { ascending: false }),
        client.from("nudges").select("*").eq("case_id", caseId).order("created_at", { ascending: false }),
        client.from("case_events").select("*").eq("case_id", caseId).order("created_at", { ascending: false }).limit(25),
      ])

      for (const result of [riskRes, visitsRes, notesRes, ptpsRes, dispRes, payRes, nudgeRes, evtRes]) {
        if (result.error) throw new Error(result.error.message)
      }

      let pii: BorrowerPiiRow | null = null
      let loanAccount: LoanAccountRow | null = null

      // Role PII boundary: ONLY query borrower_pii & loan_accounts for agent / l2_manager
      if (role === "agent" || role === "l2_manager") {
        const { data: rawCase, error: caseError } = await client
          .from("cases")
          .select("borrower_id, account_id")
          .eq("id", caseId)
          .single()

        if (caseError) throw new Error(caseError.message)
        if (rawCase) {
          const [piiRes, accRes] = await Promise.all([
            client.from("borrower_pii").select("*").eq("borrower_id", rawCase.borrower_id).single(),
            client.from("loan_accounts").select("id, account_number, product, emi_amount, outstanding_amount").eq("id", rawCase.account_id).single(),
          ])
          if (piiRes.error) throw new Error(piiRes.error.message)
          if (accRes.error) throw new Error(accRes.error.message)
          if (piiRes.data) pii = piiRes.data
          if (accRes.data) {
            loanAccount = {
              id: accRes.data.id,
              account_number: accRes.data.account_number,
              product: accRes.data.product,
              emi_amount: Number(accRes.data.emi_amount),
              outstanding_amount: Number(accRes.data.outstanding_amount),
            }
          }
        }
      }

      const latestRisk = riskRes.data?.[0]
      const rawReasons = Array.isArray(latestRisk?.reasons) ? (latestRisk.reasons as unknown as RiskReasonItem[]) : []

      return {
        summary: mapOverviewRow(overview),
        reasons: rawReasons,
        modelVersion: latestRisk?.model_version ?? null,
        pii,
        loanAccount,
        visits: visitsRes.data ?? [],
        notes: notesRes.data ?? [],
        ptps: ptpsRes.data ?? [],
        disputes: dispRes.data ?? [],
        payments: payRes.data ?? [],
        nudges: nudgeRes.data ?? [],
        events: evtRes.data ?? [],
      }
    },

    subscribeCaseChanges(onChange: () => void) {
      const channel = client
        .channel("recoveriq-live-ops")
        .on("postgres_changes", { event: "*", schema: "public", table: "cases" }, onChange)
        .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, onChange)
        .on("postgres_changes", { event: "*", schema: "public", table: "visits" }, onChange)
        .subscribe()

      return () => {
        void client.removeChannel(channel)
      }
    },

    async assignCase(caseId: string, agentId: string | null, channel?: CaseChannel) {
      if (agentId && typeof (client as unknown as { rpc?: unknown }).rpc === "function") {
        const { error } = await client.rpc("reassign_case", {
          p_case_id: caseId,
          p_agent_id: agentId,
          p_reason: channel ? `Assigned (${channel})` : "Branch allocation",
        })
        if (!error) return
        if (!isMissingRpcError(error)) throw new Error(error.message)
      }
      await callEdgeFunction(client, "branch-cases", {
        body: { action: "assign_case", caseId, agentId, channel },
      })
    },

    async escalateBrokenPtp(caseId: string, ptpId: string) {
      await callEdgeFunction(client, "branch-cases", {
        body: { action: "escalate_broken_ptp", caseId, ptpId },
      })
    },

    async resolveDispute(caseId: string, disputeId: string, status: "under_review" | "resolved" | "rejected") {
      if ((status === "resolved" || status === "rejected") && typeof (client as unknown as { rpc?: unknown }).rpc === "function") {
        const { error } = await client.rpc("resolve_dispute", {
          p_dispute_id: disputeId,
          p_outcome: status,
          p_note: `Marked ${status} in portal`,
        })
        if (!error) return
        if (!isMissingRpcError(error)) throw new Error(error.message)
      }
      await callEdgeFunction(client, "branch-cases", {
        body: { action: "resolve_dispute", caseId, disputeId, status },
      })
    },

    async dispatchNudge(caseId: string, channel: "sms" | "whatsapp" | "email", overrideIsoTime?: string) {
      const res = await callEdgeFunction<{ blocked: boolean; nudge?: { blocked_reason?: string | null } }>(
        client,
        "nudges",
        { body: { caseId, channel, overrideIsoTime } },
      )
      return { blocked: res.blocked, reason: res.nudge?.blocked_reason ?? null }
    },
  }
}
