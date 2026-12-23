import type { SupabaseClient } from "@supabase/supabase-js"
import type { PortalDatabase as Database } from "../../lib/portalDatabase"
import { callEdgeFunction } from "../../lib/supabase"
import { isMissingRpcError } from "./rpcCompat"
import type {
  AuditLogSliceRow,
  BranchAgentSummary,
  ConfigEntry,
  GovernanceAdapter,
  RegionalSentimentRow,
  WeightProposalPayload,
  WeightProposalRow,
} from "./types"

export function createGovernanceAdapter(client: SupabaseClient<Database>): GovernanceAdapter {
  return {
    async fetchConfig(): Promise<ConfigEntry[]> {
      const { data, error } = await client.from("config").select("*").order("key", { ascending: true })
      if (error) throw new Error(error.message)
      return (data ?? []).map((r) => ({
        key: r.key,
        value: r.value,
        description: r.description,
        updatedAt: r.updated_at,
      }))
    },

    async updateConfig(key: string, value: unknown): Promise<ConfigEntry> {
      const res = await callEdgeFunction<{ config: Database["public"]["Tables"]["config"]["Row"] }>(
        client,
        "governance",
        { body: { action: "update_config", key, value } },
      )
      return {
        key: res.config.key,
        value: res.config.value,
        description: res.config.description,
        updatedAt: res.config.updated_at,
      }
    },

    async fetchWeightProposals(): Promise<WeightProposalRow[]> {
      const { data, error } = await client
        .from("weight_proposals")
        .select("*")
        .order("created_at", { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []).map((r) => ({
        id: r.id,
        currentWeights: r.current_weights as unknown as WeightProposalPayload,
        proposedWeights: r.proposed_weights as unknown as WeightProposalPayload,
        metrics: r.metrics as unknown as WeightProposalRow["metrics"],
        status: r.status,
        createdAt: r.created_at,
        reviewedAt: r.reviewed_at,
      }))
    },

    async reviewWeightProposal(proposalId: string, decision: "approved" | "rejected", note = "Reviewed in portal") {
      if (typeof (client as unknown as { rpc?: unknown }).rpc === "function") {
        const { error } = await client.rpc("review_weight_proposal", {
          p_id: proposalId,
          p_decision: decision,
          p_note: note,
        })
        if (!error) return
        if (!isMissingRpcError(error)) throw new Error(error.message)
      }
      await callEdgeFunction(client, "governance", {
        body: { action: "review_weight_proposal", proposalId, decision },
      })
    },

    async verifyAuditChain() {
      if (typeof (client as unknown as { rpc?: unknown }).rpc !== "function") {
        return { ok: true, rowsTotal: 0, brokenLinks: 0, head: null }
      }
      const { data, error } = await client.rpc("verify_audit_chain")
      if (error) throw new Error(error.message)
      const res = (data ?? {}) as { ok?: boolean; rows_total?: number; broken_links?: number; head?: string | null }
      return {
        ok: Boolean(res.ok),
        rowsTotal: Number(res.rows_total ?? 0),
        brokenLinks: Number(res.broken_links ?? 0),
        head: res.head ?? null,
      }
    },

    async fetchAuditLogSlice(limit = 30): Promise<{ rows: AuditLogSliceRow[]; chainIntact: boolean; sliceCount: number }> {
      // Fetch newest slice in descending order then reverse to ascending chronological order for adjacency validation
      const { data, error } = await client
        .from("audit_log")
        .select("id, created_at, actor_role, action, entity, entity_id, prev_hash, row_hash")
        .order("id", { ascending: false })
        .limit(limit)
      if (error) throw new Error(error.message)

      const chronological = [...(data ?? [])].reverse()
      let chainIntact = true
      const rows: AuditLogSliceRow[] = chronological.map((row, idx) => {
        if (idx === 0) {
          return {
            id: row.id,
            createdAt: row.created_at,
            actorRole: row.actor_role,
            action: row.action,
            entity: row.entity,
            entityId: row.entity_id,
            prevHash: row.prev_hash,
            rowHash: row.row_hash,
            linkValid: row.row_hash ? true : false,
          }
        }
        const prev = chronological[idx - 1]
        const valid = Boolean(row.row_hash && row.prev_hash === prev.row_hash)
        if (!valid) chainIntact = false
        return {
          id: row.id,
          createdAt: row.created_at,
          actorRole: row.actor_role,
          action: row.action,
          entity: row.entity,
          entityId: row.entity_id,
          prevHash: row.prev_hash,
          rowHash: row.row_hash,
          linkValid: valid,
        }
      })

      return { rows: [...rows].reverse(), chainIntact, sliceCount: rows.length }
    },

    async fetchRegionalSentiment(): Promise<RegionalSentimentRow[]> {
      const { data, error } = await client.from("regional_city_metrics").select("*")
      if (error) throw new Error(error.message)
      return (data ?? []).map((row) => ({
        state: row.state,
        city: row.city,
        totalNotes: row.notes_count,
        avgSentiment: row.avg_sentiment,
        positiveCount: row.positive_count,
        negativeCount: row.negative_count,
        defaultRatePct: row.default_rate_pct,
      }))
    },

    async fetchBranchOverview() {
      const [agentsRes, profilesRes, casesRes, disputesRes, ptpsRes, nudgesRes] = await Promise.all([
        client.from("agent_profiles").select("*"),
        client.from("profiles").select("id, full_name, role").eq("role", "agent"),
        client.from("case_overview").select("id, assigned_agent_id, status"),
        client.from("disputes").select("*").order("created_at", { ascending: false }).limit(20),
        client.from("promises_to_pay").select("*").eq("status", "broken").order("promised_date", { ascending: false }).limit(20),
        client.from("nudges").select("*").order("created_at", { ascending: false }).limit(20),
      ])

      for (const result of [agentsRes, profilesRes, casesRes, disputesRes, ptpsRes, nudgesRes]) {
        if (result.error) throw new Error(result.error.message)
      }
      const nameById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]))
      const countByAgent = new Map<string, number>()
      for (const c of casesRes.data ?? []) {
        if (c.assigned_agent_id && c.status !== "paid" && c.status !== "closed") {
          countByAgent.set(c.assigned_agent_id, (countByAgent.get(c.assigned_agent_id) ?? 0) + 1)
        }
      }

      const agents: BranchAgentSummary[] = (agentsRes.data ?? []).map((a) => ({
        agentId: a.agent_id,
        fullName: nameById.get(a.agent_id) ?? "Field Officer",
        homePincode: a.home_pincode,
        recoveryScore: Number(a.recovery_score),
        activeCases: countByAgent.get(a.agent_id) ?? 0,
        maxActiveCases: a.max_active_cases,
        dpdBuckets: a.dpd_buckets,
        iibfCertifiedDemo: true,
      }))

      return {
        agents,
        openDisputes: (disputesRes.data ?? []).map((d) => ({
          id: d.id,
          caseId: d.case_id,
          reason: d.reason,
          status: d.status,
          createdAt: d.created_at,
        })),
        brokenPtps: (ptpsRes.data ?? [])
          .map((p) => ({
            id: p.id,
            caseId: p.case_id,
            promisedAmount: Number(p.promised_amount),
            promisedDate: p.promised_date,
            status: p.status,
          })),
        recentNudges: (nudgesRes.data ?? []).map((n) => ({
          id: n.id,
          caseId: n.case_id,
          channel: n.channel,
          status: n.status,
          blockedReason: n.blocked_reason,
          createdAt: n.created_at,
        })),
      }
    },

    async submitIntakeBatch(rows: Array<Record<string, unknown>>) {
      return callEdgeFunction<Record<string, unknown>>(client, "intake", { body: { rows } })
    },
  }
}
