import * as React from "react"
import { useAuth } from "../context/AuthContext"
import { getSupabaseClient } from "../lib/supabase"
import { createGovernanceAdapter } from "../services/adapters/governanceAdapter"
import type {
  BranchAgentSummary,
  GovernanceAdapter,
  RegionalSentimentRow,
  WeightProposalRow,
} from "../services/adapters/types"

export function RegionSentimentPage({
  governanceAdapter: injectedGov,
}: {
  governanceAdapter?: GovernanceAdapter
} = {}) {
  const { staff, sessionEpoch } = useAuth()
  const supabase = React.useMemo(() => getSupabaseClient(), [])
  const governanceAdapter = React.useMemo(() => injectedGov ?? createGovernanceAdapter(supabase), [injectedGov, supabase])

  const [sentimentRows, setSentimentRows] = React.useState<RegionalSentimentRow[]>([])
  const [agents, setAgents] = React.useState<BranchAgentSummary[]>([])
  const [proposals, setProposals] = React.useState<WeightProposalRow[]>([])
  const [feedback, setFeedback] = React.useState<string | null>(null)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)

  const loadData = React.useCallback(async () => {
    if (!staff) return
    try {
      const [sent, branch, propsList] = await Promise.all([
        governanceAdapter.fetchRegionalSentiment(),
        governanceAdapter.fetchBranchOverview(),
        governanceAdapter.fetchWeightProposals(),
      ])
      setErrorMsg(null)
      setSentimentRows(sent)
      setAgents([...branch.agents].sort((a, b) => b.recoveryScore - a.recoveryScore))
      setProposals(propsList)
    } catch (err) {
      setSentimentRows([])
      setAgents([])
      setProposals([])
      setErrorMsg(err instanceof Error ? err.message : "Failed to load regional metrics")
    }
  }, [staff, governanceAdapter])

  React.useEffect(() => {
    void loadData()
  }, [sessionEpoch, loadData])

  if (!staff) return null

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: "1.5rem" }}>City & State Repayment Sentiment + Learning Loop</h1>
        <p style={{ margin: "0.2rem 0 0", fontSize: "0.88rem", color: "var(--rq-muted)" }}>
          Computed from multilingual borrower_notes and masked case_overview records (strict zero-PII boundary).
        </p>
      </div>

      {feedback ? <div className="rq-pill rq-pill-good">{feedback}</div> : null}
      {errorMsg ? <div role="alert" className="rq-pill rq-pill-bad">{errorMsg}</div> : null}

      {/* Kelder-style City & State Sentiment Bento */}
      <section aria-label="City and State Sentiment" className="rq-bento">
        {sentimentRows.map((row) => (
          <article
            key={`${row.state}-${row.city}`}
            className="rq-card"
            style={{
              background: "var(--rq-deep)",
              color: "var(--rq-deep-ink)",
              display: "grid",
              gap: "0.45rem",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--rq-deep-muted)", textTransform: "uppercase" }}>
                {row.state}
              </span>
              {row.avgSentiment === null ? (
                <span className="rq-pill">{row.totalNotes ? "Insufficient data" : "No scored notes"}</span>
              ) : (
                <span className={`rq-pill rq-tabular ${row.avgSentiment >= 0 ? "rq-pill-good" : "rq-pill-bad"}`}>
                  Sentiment {row.avgSentiment >= 0 ? `+${row.avgSentiment}` : row.avgSentiment}
                </span>
              )}
            </div>
            <strong style={{ fontSize: "1.15rem" }}>{row.city}</strong>
            <div className="rq-tabular" style={{ fontSize: "0.82rem", color: "var(--rq-deep-muted)" }}>
              +{row.positiveCount} constructive / -{row.negativeCount} distressed ({row.totalNotes} notes) · Default rate {row.defaultRatePct}%
            </div>
          </article>
        ))}
      </section>

      {/* Non-fabricated Agent Recovery Leaderboard */}
      <section className="rq-card" style={{ display: "grid", gap: "0.75rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Regional Agent Performance Leaderboard (agent_profiles)</h2>
        <div className="rq-table-region" role="region" aria-label="Agent Performance Leaderboard" tabIndex={0}>
          <table className="rq-table">
            <thead>
              <tr>
                <th>Agent</th>
                <th>Pin Code</th>
                <th>Active / Max Cases</th>
                <th>Recovery Score</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.agentId}>
                  <td data-label="Agent">{a.fullName}</td>
                  <td data-label="Pin Code" className="rq-tabular">{a.homePincode}</td>
                  <td data-label="Cases" className="rq-tabular">{a.activeCases} / {a.maxActiveCases}</td>
                  <td data-label="Score" className="rq-tabular">{a.recoveryScore.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Human-in-the-loop Learning Proposals (`PMID 41417472`, `PMID 21077562`) */}
      <section className="rq-card" style={{ display: "grid", gap: "0.85rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Model Weight Proposals — For vs Against Review</h2>
        <div style={{ display: "grid", gap: "0.85rem" }}>
          {proposals.map((p) => (
            <article key={p.id} className="rq-card" style={{ background: "var(--rq-page)", display: "grid", gap: "0.65rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <strong className="rq-tabular">
                  Precision Gain +{p.metrics.precisionGainPct}% · False Escalation Drop -{p.metrics.falseEscalationDropPct}% (n={p.metrics.sampleSize})
                </strong>
                <span className={`rq-pill ${p.status === "approved" ? "rq-pill-good" : p.status === "rejected" ? "rq-pill-bad" : "rq-pill-warn"}`}>
                  {p.status}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.65rem", fontSize: "0.82rem" }}>
                <div className="rq-card">
                  <strong>Arguments For (Proposed)</strong>
                  <div className="rq-tabular" style={{ marginTop: "0.3rem", color: "var(--rq-muted)" }}>
                    Sentiment {p.proposedWeights.sentiment} (from {p.currentWeights.sentiment}) · Broken PTP {p.proposedWeights.brokenPtp} (from {p.currentWeights.brokenPtp})
                  </div>
                </div>
                <div className="rq-card">
                  <strong>Calibration Caution (Against Auto-Apply)</strong>
                  <div className="rq-tabular" style={{ marginTop: "0.3rem", color: "var(--rq-muted)" }}>
                    Lowers DPD weight from {p.currentWeights.dpd} → {p.proposedWeights.dpd}; monitor 60+ DPD roll rates before permanent lock.
                  </div>
                </div>
              </div>

              {p.status === "pending" ? (
                <div style={{ display: "flex", gap: "0.6rem" }}>
                  <button
                    type="button"
                    className="rq-btn rq-btn-primary"
                    onClick={async () => {
                      await governanceAdapter.reviewWeightProposal(p.id, "approved")
                      setFeedback("Weight proposal approved and logged.")
                      await loadData()
                    }}
                  >
                    Approve Proposal
                  </button>
                  <button
                    type="button"
                    className="rq-btn"
                    onClick={async () => {
                      await governanceAdapter.reviewWeightProposal(p.id, "rejected")
                      setFeedback("Weight proposal rejected and logged.")
                      await loadData()
                    }}
                  >
                    Reject Proposal
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
