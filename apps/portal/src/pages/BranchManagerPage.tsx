import * as React from "react"
import { useAuth } from "../context/AuthContext"
import { getSupabaseClient } from "../lib/supabase"
import { createCasesAdapter } from "../services/adapters/casesAdapter"
import { createGovernanceAdapter } from "../services/adapters/governanceAdapter"
import type {
  BranchAgentSummary,
  CasesAdapter,
  CaseSummaryRow,
  GovernanceAdapter,
} from "../services/adapters/types"

export function BranchManagerPage({
  casesAdapter: injectedCases,
  governanceAdapter: injectedGov,
}: {
  casesAdapter?: CasesAdapter
  governanceAdapter?: GovernanceAdapter
} = {}) {
  const { staff, sessionEpoch } = useAuth()
  const supabase = React.useMemo(() => getSupabaseClient(), [])
  const casesAdapter = React.useMemo(() => injectedCases ?? createCasesAdapter(supabase), [injectedCases, supabase])
  const governanceAdapter = React.useMemo(() => injectedGov ?? createGovernanceAdapter(supabase), [injectedGov, supabase])

  const [cases, setCases] = React.useState<CaseSummaryRow[]>([])
  const [agents, setAgents] = React.useState<BranchAgentSummary[]>([])
  const [brokenPtps, setBrokenPtps] = React.useState<Array<{ id: string; caseId: string; promisedAmount: number; promisedDate: string; status: string }>>([])
  const [openDisputes, setOpenDisputes] = React.useState<Array<{ id: string; caseId: string; reason: string; status: string; createdAt: string }>>([])
  const [nudges, setNudges] = React.useState<Array<{ id: string; caseId: string; channel: string; status: string; blockedReason: string | null; createdAt: string }>>([])
  const [feedback, setFeedback] = React.useState<string | null>(null)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    if (!staff) return
    try {
      const [caseRows, branchData] = await Promise.all([
        casesAdapter.listCases(staff.role),
        governanceAdapter.fetchBranchOverview(),
      ])
      setErrorMsg(null)
      setCases(caseRows)
      setAgents(branchData.agents)
      setBrokenPtps(branchData.brokenPtps.filter((p) => p.status === "broken"))
      setOpenDisputes(branchData.openDisputes)
      setNudges(branchData.recentNudges)
    } catch (err) {
      setCases([])
      setAgents([])
      setErrorMsg(err instanceof Error ? err.message : "Unable to load branch data")
    }
  }, [staff, casesAdapter, governanceAdapter])

  React.useEffect(() => {
    void refresh()
  }, [sessionEpoch, refresh])

  if (!staff) return null

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: "1.5rem" }}>L2 Branch Manager — Allocation & Escalations</h1>
        <p style={{ margin: "0.2rem 0 0", fontSize: "0.88rem", color: "var(--rq-muted)" }}>
          Allocate cases by pin-code & DPD capacity, escalate broken PTPs, route disputes, and inspect RBI nudge logs.
        </p>
      </div>

      {feedback ? <div className="rq-pill rq-pill-good">{feedback}</div> : null}
      {errorMsg ? <div role="alert" className="rq-pill rq-pill-bad">{errorMsg}</div> : null}

      {/* Agent Workload & Pin-Code Table (`@container` responsive) */}
      <section className="rq-card" style={{ display: "grid", gap: "0.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Agent Pin-Code Capacity & Verified Recovery Scores</h2>
          <span className="rq-pill">Certification badges: Verified Demo Registry</span>
        </div>

        <div className="rq-table-region" role="region" aria-label="Agent Workload Table" tabIndex={0}>
          <table className="rq-table">
            <thead>
              <tr>
                <th>Field Officer</th>
                <th>Home Pin Code</th>
                <th>DPD Buckets</th>
                <th>Active / Cap</th>
                <th>Recovery Score</th>
                <th>IIBF (Demo)</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.agentId}>
                  <td data-label="Officer">{a.fullName}</td>
                  <td data-label="Pin Code" className="rq-tabular">{a.homePincode}</td>
                  <td data-label="DPD Buckets">{a.dpdBuckets.join(", ")}</td>
                  <td data-label="Workload" className="rq-tabular">{a.activeCases} / {a.maxActiveCases}</td>
                  <td data-label="Score" className="rq-tabular">{a.recoveryScore.toFixed(1)}%</td>
                  <td data-label="IIBF"><span className="rq-pill rq-pill-good">Certified</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Case Reallocation Table */}
      <section className="rq-card" style={{ display: "grid", gap: "0.75rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Branch Case Channel & Agent Reassignment</h2>
        <div className="rq-table-region" role="region" aria-label="Branch Cases Allocation" tabIndex={0}>
          <table className="rq-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Pin Code</th>
                <th>DPD / Bucket</th>
                <th>Track</th>
                <th>Assign Field Agent</th>
              </tr>
            </thead>
            <tbody>
              {cases.slice(0, 8).map((c) => (
                <tr key={c.id}>
                  <td data-label="Account" className="rq-tabular">{c.accountMasked}</td>
                  <td data-label="Pin Code" className="rq-tabular">{c.pincode}</td>
                  <td data-label="DPD" className="rq-tabular">{c.dpd}d ({c.dpdBucket})</td>
                  <td data-label="Track">{c.channel} · {c.status}</td>
                  <td data-label="Assign">
                    <select
                      aria-label={`Assign agent for ${c.accountMasked}`}
                      value={c.assignedAgentId ?? ""}
                      onChange={async (e) => {
                        const agentId = e.target.value || null
                        await casesAdapter.assignCase(c.id, agentId, agentId ? "field" : "digital")
                        setFeedback(`Reassigned ${c.accountMasked} cleanly.`)
                        await refresh()
                      }}
                    >
                      <option value="">Digital Queue (Unassigned)</option>
                      {agents.map((a) => (
                        <option key={a.agentId} value={a.agentId}>
                          {a.fullName} ({a.homePincode})
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1rem" }}>
        {/* Broken PTP Escalations */}
        <section className="rq-card" style={{ display: "grid", gap: "0.65rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Promise-to-Pay Escalation Alerts</h2>
          {brokenPtps.map((p) => (
            <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", padding: "0.6rem", border: "1px solid var(--rq-rule)", borderRadius: "8px" }}>
              <div>
                <div className="rq-tabular" style={{ fontWeight: 600 }}>₹{p.promisedAmount.toLocaleString("en-IN")} due {p.promisedDate}</div>
                <span className={`rq-pill ${p.status === "broken" ? "rq-pill-bad" : "rq-pill-warn"}`}>{p.status}</span>
              </div>
              <button
                type="button"
                className="rq-btn rq-btn-primary"
                onClick={async () => {
                  setFeedback(null)
                  try {
                    await casesAdapter.escalateBrokenPtp(p.caseId, p.id)
                    setFeedback("PTP escalated to field track.")
                    await refresh()
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : "Unable to escalate promise")
                  }
                }}
              >
                Escalate to Field
              </button>
            </div>
          ))}
        </section>

        {/* Disputes & Nudge Status Log */}
        <section className="rq-card" style={{ display: "grid", gap: "0.65rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Disputes & Nudge Compliance Log</h2>
          {openDisputes.map((d) => (
            <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", padding: "0.6rem", border: "1px solid var(--rq-rule)", borderRadius: "8px" }}>
              <div style={{ fontSize: "0.84rem" }}>
                <strong>{d.status.toUpperCase()}</strong>: {d.reason}
              </div>
              {d.status === "open" ? (
                <button
                  type="button"
                  className="rq-btn"
                  onClick={async () => {
                    await casesAdapter.resolveDispute(d.caseId, d.id, "under_review")
                    setFeedback("Dispute moved to under_review.")
                    await refresh()
                  }}
                >
                  Review
                </button>
              ) : null}
            </div>
          ))}

          {nudges.map((n) => (
            <div key={n.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", borderTop: "1px solid var(--rq-rule)", paddingTop: "0.45rem" }}>
              <span>{n.channel.toUpperCase()} ({n.status})</span>
              <span className={`rq-pill ${n.status === "blocked" ? "rq-pill-warn" : "rq-pill-good"}`}>
                {n.blockedReason ?? "Compliant Delivery"}
              </span>
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}
