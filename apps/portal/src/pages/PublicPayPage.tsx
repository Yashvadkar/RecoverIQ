import * as React from "react"
import { useParams, useSearchParams } from "react-router"
import { createPayLinkAdapter } from "../services/adapters/paylinkAdapter"
import type { PayLinkAdapter, PaymentReceipt, PublicPaySummary } from "../services/adapters/types"

export function PublicPayPage({
  paylinkAdapter: injectedAdapter,
}: {
  paylinkAdapter?: PayLinkAdapter
} = {}) {
  const { caseId = "demo" } = useParams()
  const [searchParams] = useSearchParams()
  const token = searchParams.get("t") ?? (caseId === "demo" ? "demo" : "")
  const adapter = React.useMemo(() => injectedAdapter ?? createPayLinkAdapter(), [injectedAdapter])

  const [summary, setSummary] = React.useState<PublicPaySummary | null>(null)
  const [receipt, setReceipt] = React.useState<PaymentReceipt | null>(null)
  const [attemptKey] = React.useState(() => `evt_${caseId}_${crypto.randomUUID()}`)
  const [method, setMethod] = React.useState("upi_intent")
  const [ptpDate, setPtpDate] = React.useState(() => new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10))
  const [hardshipReason, setHardshipReason] = React.useState("")
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    void (async () => {
      try {
        const s = await adapter.fetchPublicCaseSummary(caseId, token)
        setSummary(s)
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load resolution summary")
      }
    })()
  }, [adapter, caseId, token])

  const isTerminal = summary?.status === "paid" || summary?.status === "closed"

  const handlePayNow = async () => {
    if (!summary || isTerminal) return
    setBusy(true)
    setError(null)
    try {
      const rec = await adapter.submitDemoPaymentConfirmation(caseId, token, summary.overdueAmount, method, attemptKey)
      setReceipt(rec)
      setSummary({ ...summary, status: rec.caseStatus })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment confirmation failed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--rq-page)", padding: "2rem 1rem" }}>
      <div style={{ maxWidth: "680px", margin: "0 auto", display: "grid", gap: "1.25rem" }}>
        <div className="rq-card" style={{ display: "grid", gap: "0.75rem", padding: "1.6rem" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--rq-gold)" }}>
            RecoverIQ Self-Cure Resolution Portal
          </span>
          <h1 style={{ margin: 0, fontSize: "1.55rem" }}>Choose a clear resolution option</h1>
          <p style={{ margin: 0, color: "var(--rq-muted)", lineHeight: 1.55 }}>
            No penalties or hidden terms. Review your account summary below and pick whichever path fits today.
          </p>

          {error ? (
            <div role="alert" className="rq-pill rq-pill-bad">{error}</div>
          ) : null}

          {summary ? (
            <div className="rq-card" style={{ background: "var(--rq-page)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
              <div>
                <div style={{ fontSize: "0.74rem", color: "var(--rq-muted)" }}>Account</div>
                <strong className="rq-tabular">{summary.accountMasked}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.74rem", color: "var(--rq-muted)" }}>Borrower</div>
                <strong>{summary.borrowerMaskedName}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.74rem", color: "var(--rq-muted)" }}>Overdue Amount</div>
                <strong className="rq-tabular">₹{summary.overdueAmount.toLocaleString("en-IN")}</strong>
              </div>
              <div>
                <div style={{ fontSize: "0.74rem", color: "var(--rq-muted)" }}>Status</div>
                <span className="rq-pill">{summary.status}</span>
              </div>
            </div>
          ) : (
            <div>Loading account summary...</div>
          )}
        </div>

        {isTerminal && !receipt ? (
          <section className="rq-card" style={{ border: "2px solid var(--rq-good)", display: "grid", gap: "0.45rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>Account Already Settled</strong>
              <span className="rq-pill rq-pill-good">{summary?.status}</span>
            </div>
            <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--rq-muted)" }}>
              No further payment, Promise-to-Pay, or hardship action is required for {summary?.accountMasked}.
            </p>
          </section>
        ) : null}

        {/* Calder Venn Stamped Receipt Card */}
        {receipt ? (
          <section className="rq-card" style={{ border: "2px solid var(--rq-good)", display: "grid", gap: "0.55rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>Gateway-Confirmed Receipt Seal</strong>
              <span className="rq-pill rq-pill-good">guard_paid_closed verified</span>
            </div>
            <div className="rq-tabular" style={{ fontSize: "0.86rem" }}>
              Gateway Payment ID: <strong>{receipt.gatewayPaymentId}</strong> · Order {receipt.gatewayOrderId}
            </div>
            <div className="rq-tabular" style={{ fontSize: "0.86rem" }}>
              Amount Settled: ₹{receipt.amount.toLocaleString("en-IN")} · Case Status: <strong>{receipt.caseStatus}</strong>
            </div>
          </section>
        ) : null}

        {statusNotice ? <div className="rq-pill rq-pill-good">{statusNotice}</div> : null}

        {/* Johnson (2012) Strictly 3 Structured Resolution Choices */}
        {summary && !receipt && !isTerminal ? (
          <div style={{ display: "grid", gap: "0.9rem" }}>
            <section className="rq-card" style={{ display: "grid", gap: "0.65rem" }}>
              <strong>1. Pay Overdue Balance Today</strong>
              <label style={{ display: "flex", gap: "0.6rem", alignItems: "center", fontSize: "0.85rem" }}>
                <span>Method</span>
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="upi_intent">UPI Intent / BHIM</option>
                  <option value="netbanking">NetBanking</option>
                  <option value="card">Debit Card</option>
                </select>
              </label>
              <div>
                <button type="button" disabled={busy} className="rq-btn rq-btn-primary" onClick={() => void handlePayNow()}>
                  Pay Overdue Now (₹{summary.overdueAmount.toLocaleString("en-IN")})
                </button>
              </div>
            </section>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                setBusy(true)
                setError(null)
                try {
                  await adapter.submitBorrowerPtp(caseId, token, ptpDate, summary.overdueAmount)
                  setStatusNotice(`Promise-to-Pay scheduled cleanly for ${ptpDate}.`)
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to schedule Promise-to-Pay")
                } finally {
                  setBusy(false)
                }
              }}
              className="rq-card"
              style={{ display: "grid", gap: "0.65rem" }}
            >
              <strong>2. Lock Promise-to-Pay Date</strong>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.84rem" }}>
                <span>Promised Payment Date</span>
                <input type="date" required value={ptpDate} onChange={(e) => setPtpDate(e.target.value)} />
              </label>
              <div>
                <button type="submit" disabled={busy} className="rq-btn">
                  Lock Promise-to-Pay
                </button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!hardshipReason.trim()) return
                setBusy(true)
                setError(null)
                try {
                  await adapter.submitBorrowerHardship(caseId, token, hardshipReason.trim())
                  setStatusNotice("Hardship support request submitted for branch review.")
                  setHardshipReason("")
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to submit hardship request")
                } finally {
                  setBusy(false)
                }
              }}
              className="rq-card"
              style={{ display: "grid", gap: "0.65rem" }}
            >
              <strong>3. Submit Hardship Support Request</strong>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.84rem" }}>
                <span>Hardship Reason</span>
                <input
                  type="text"
                  required
                  value={hardshipReason}
                  onChange={(e) => setHardshipReason(e.target.value)}
                  placeholder="Medical bill, salary delay, or invoice dispute..."
                />
              </label>
              <div>
                <button type="submit" disabled={busy} className="rq-btn">
                  Submit Hardship Request
                </button>
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  )
}
