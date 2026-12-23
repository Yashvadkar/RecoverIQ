import * as React from "react"
import type { CaseDetailBundle, VisitSyncResult } from "../services/adapters/types"
import { VoiceNoteForm } from "./VoiceNoteForm"
import { GpsVisitDialog } from "./GpsVisitDialog"

export function CaseInspectorDrawer({
  detail,
  userId,
  onAddNote,
  onRecordCheckIn,
  onCreatePtp,
  onRaiseDispute,
  onDispatchNudge,
}: {
  detail: CaseDetailBundle
  userId: string
  onAddNote: (input: { body: string; language: string; source: "typed" | "voice"; sentiment: -1 | 0 | 1 }) => Promise<void>
  onRecordCheckIn: (input: { caseId: string; lat?: number; lng?: number; accuracyM?: number | null; outcome: string }) => Promise<VisitSyncResult>
  onCreatePtp: (promisedDate: string, promisedAmount: number) => Promise<void>
  onRaiseDispute: (reason: string) => Promise<void>
  onDispatchNudge: (channel: "sms" | "whatsapp" | "email") => Promise<{ blocked: boolean; reason?: string | null }>
}) {
  const [gpsOpen, setGpsOpen] = React.useState(false)
  const [ptpDate, setPtpDate] = React.useState(() => new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10))
  const [ptpAmount, setPtpAmount] = React.useState(String(detail.summary.amountRemaining ?? detail.summary.overdueAmount))
  const [disputeReason, setDisputeReason] = React.useState("")
  const [nudgeFeedback, setNudgeFeedback] = React.useState<string | null>(null)

  const handleNudge = async (ch: "sms" | "whatsapp" | "email") => {
    const res = await onDispatchNudge(ch)
    setNudgeFeedback(res.blocked ? `Nudge blocked by compliance (${res.reason ?? "POLICY"})` : `${ch.toUpperCase()} nudge queued & delivered`)
  }

  return (
    <section aria-label="Case Inspector" className="rq-card" style={{ display: "grid", gap: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <span style={{ fontSize: "0.75rem", color: "var(--rq-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            {detail.loanAccount?.account_number ?? detail.summary.accountMasked} · {detail.loanAccount?.product ?? "Masked Summary"}
          </span>
          <h2 style={{ margin: "0.25rem 0 0", fontSize: "1.35rem" }}>
            {detail.pii?.full_name ?? detail.summary.maskedName}
          </h2>
          <div className="rq-tabular" style={{ fontSize: "0.85rem", color: "var(--rq-muted)", marginTop: "0.2rem" }}>
            {detail.pii?.phone ?? detail.summary.maskedPhone} · {detail.pii?.address ?? `${detail.summary.city}, ${detail.summary.state} (${detail.summary.pincode})`}
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <span className="rq-pill rq-tabular">Remaining: ₹{(detail.summary.amountRemaining ?? detail.summary.overdueAmount).toLocaleString("en-IN")}</span>
          <span className="rq-pill rq-tabular">{detail.summary.dpd} DPD ({detail.summary.dpdBucket})</span>
          <span className={`rq-pill ${detail.summary.isDefault ? "rq-pill-bad" : "rq-pill-good"}`}>
            {detail.summary.isDefault ? "Default Flagged" : "Active Watch"}
          </span>
        </div>
      </div>

      {/* Spatial Adjacency XAI Risk + Reasons + Compliance Rail (`PMID 35812230`) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.85rem" }}>
        <div className="rq-card" style={{ background: "var(--rq-page)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
            <strong style={{ fontSize: "0.9rem" }}>Explainable Risk Score</strong>
            <span className="rq-tabular" style={{ fontSize: "1.4rem", fontWeight: 700 }}>
              {detail.summary.riskScore ?? "Pending"} <small style={{ fontSize: "0.78rem" }}>/ 100</small>
            </span>
          </div>
          <div style={{ display: "grid", gap: "0.4rem" }}>
            {detail.reasons.length ? (
              detail.reasons.map((r, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", borderTop: "1px solid var(--rq-rule)", paddingTop: "0.35rem" }}>
                  <span>
                    <strong>{r.factor}</strong> — {r.detail}
                  </span>
                  <strong className="rq-tabular" style={{ color: r.impact > 0 ? "var(--rq-bad)" : "var(--rq-good)" }}>
                    {r.impact > 0 ? `+${r.impact}` : r.impact}
                  </strong>
                </div>
              ))
            ) : (
              <div style={{ fontSize: "0.8rem", color: "var(--rq-muted)" }}>Pending batch risk attribution</div>
            )}
          </div>
        </div>

        <div className="rq-card" style={{ background: "var(--rq-deep)", color: "var(--rq-deep-ink)", display: "grid", gap: "0.55rem" }}>
          <strong style={{ fontSize: "0.9rem" }}>Compliance Guardrails</strong>
          <div style={{ fontSize: "0.8rem", color: "var(--rq-deep-muted)" }}>
            Quiet Hours: <strong style={{ color: "#eef2ec" }}>19:00-08:00 IST</strong> · Frequency Cap: <strong style={{ color: "#eef2ec" }}>1/day · 3/week</strong>
          </div>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button type="button" className="rq-btn" onClick={() => setGpsOpen(true)}>
              Log GPS Visit
            </button>
            <button type="button" className="rq-btn" onClick={() => void handleNudge("whatsapp")}>
              Send WhatsApp Nudge
            </button>
            <button type="button" className="rq-btn" onClick={() => void handleNudge("sms")}>
              Send SMS Nudge
            </button>
          </div>
          {nudgeFeedback ? <div className="rq-pill rq-pill-warn">{nudgeFeedback}</div> : null}
        </div>
      </div>

      <VoiceNoteForm onSubmitNote={onAddNote} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.85rem" }}>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            await onCreatePtp(ptpDate, Number(ptpAmount))
          }}
          className="rq-card"
          style={{ background: "var(--rq-page)", display: "grid", gap: "0.55rem" }}
        >
          <strong style={{ fontSize: "0.88rem" }}>Record Promise-to-Pay</strong>
          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem" }}>
            <span>Promised Date</span>
            <input type="date" required value={ptpDate} onChange={(e) => setPtpDate(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem" }}>
            <span>Amount (INR)</span>
            <input type="number" inputMode="decimal" min="0.01" step="0.01" max={detail.summary.amountRemaining ?? detail.summary.overdueAmount} required value={ptpAmount} onChange={(e) => setPtpAmount(e.target.value)} />
          </label>
          <button type="submit" className="rq-btn rq-btn-primary">
            Lock Promise-to-Pay
          </button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!disputeReason.trim()) return
            await onRaiseDispute(disputeReason.trim())
            setDisputeReason("")
          }}
          className="rq-card"
          style={{ background: "var(--rq-page)", display: "grid", gap: "0.55rem" }}
        >
          <strong style={{ fontSize: "0.88rem" }}>Raise Billing / Hardship Dispute</strong>
          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem" }}>
            <span>Reason</span>
            <input type="text" required value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Late fee dispute / medical setback..." />
          </label>
          <button type="submit" className="rq-btn">
            Flag Dispute
          </button>
        </form>
      </div>

      {/* Case Timeline & Recorded Notes */}
      <div style={{ display: "grid", gap: "0.45rem" }}>
        <strong style={{ fontSize: "0.88rem" }}>
          Shared Case Timeline ({detail.visits.length} visits · {detail.notes.length} notes · {detail.events.length} events · agent {userId.slice(0, 6)})
        </strong>
        {detail.notes.slice(0, 3).map((n) => (
          <div key={n.id} style={{ padding: "0.5rem 0.75rem", borderRadius: "8px", border: "1px solid var(--rq-rule)", fontSize: "0.82rem" }}>
            <strong>[{n.language}/{n.source}]</strong> {n.body} <span className="rq-pill">Sentiment {n.sentiment}</span>
          </div>
        ))}
        {detail.visits.slice(0, 3).map((v) => (
          <div key={v.id} style={{ padding: "0.5rem 0.75rem", borderRadius: "8px", border: "1px solid var(--rq-rule)", fontSize: "0.82rem" }}>
            GPS Visit ({v.lat}, {v.lng}) — {v.outcome}
          </div>
        ))}
      </div>

      <GpsVisitDialog
        open={gpsOpen}
        caseId={detail.summary.id}
        onClose={() => setGpsOpen(false)}
        onRecordCheckIn={onRecordCheckIn}
      />
    </section>
  )
}
