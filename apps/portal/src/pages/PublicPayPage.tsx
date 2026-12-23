import * as React from "react"

import { AccountCard } from "./account-card"
import "./self-cure.css"
import { useParams, useSearchParams } from "react-router"
import { createPayLinkAdapter } from "../services/adapters/paylinkAdapter"
import type { PayLinkAdapter, PublicPaySummary } from "../services/adapters/types"

export function PublicPayPage({
  paylinkAdapter: injectedAdapter,
}: {
  paylinkAdapter?: PayLinkAdapter
} = {}) {
  const { caseId = "demo" } = useParams()
  const [searchParams] = useSearchParams()
  const token = searchParams.get("t") ?? ""
  const adapter = React.useMemo(() => injectedAdapter ?? createPayLinkAdapter(), [injectedAdapter])
  return <Resolution key={JSON.stringify([caseId, token])} caseId={caseId} token={token} adapter={adapter} />
}

const demoSummary: PublicPaySummary = {
  caseId: "demo", accountMasked: "XXXX9038", borrowerMaskedName: "Sample borrower",
  city: "Pune", state: "Maharashtra", overdueAmount: 9200, overdueSince: "2026-11-07",
  missedEmis: 2, status: "digital_nudged", checkoutUrl: null,
}

function Resolution({ caseId, token, adapter }: { caseId: string; token: string; adapter: PayLinkAdapter }) {
  const demo = caseId === "demo"
  const [summary, setSummary] = React.useState<PublicPaySummary | null>(demo ? demoSummary : null)
  const [revision, refresh] = React.useReducer((n: number) => n + 1, 0)
  const [ptpDate, setPtpDate] = React.useState(() => new Date(Date.now() + 4 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }))
  const [disputeReason, setDisputeReason] = React.useState("")
  const [hardshipReason, setHardshipReason] = React.useState("")
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState<"promise" | "support" | "dispute" | null>(null)
  const [action, setAction] = React.useState<"pay" | "promise" | "support" | "dispute">("pay")

  React.useEffect(() => {
    if (demo) return
    let active = true
    setError(null)
    setSummary(null)
    adapter.fetchPublicCaseSummary(caseId, token).then(
      (data) => { if (active) setSummary(data) },
      (err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load resolution summary") },
    )
    return () => { active = false }
  }, [adapter, caseId, token, demo, revision])

  const settled = summary?.status === "paid" || summary?.status === "closed"
  const amount = "₹" + (settled ? 0 : summary?.overdueAmount ?? 0).toLocaleString("en-IN")
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })

  async function submit(event: React.FormEvent, kind: "promise" | "support" | "dispute") {
    event.preventDefault()
    if (!summary || pending || settled) return
    setAction(kind)
    setError(null)
    setStatusNotice(null)
    if (kind === "support" && !hardshipReason.trim()) {
      setError("Please describe the help you need.")
      return
    }
    if (demo) {
      setStatusNotice(kind === "promise" ? "Promise preview only. No promise was saved." : "Request preview only. No details were submitted.")
      return
    }
    setPending(kind)
    try {
      if (kind === "promise") {
        await adapter.submitBorrowerPtp(caseId, token, ptpDate, summary.overdueAmount)
        setStatusNotice("Promise-to-Pay scheduled for " + ptpDate + ".")
      } else if (kind === "dispute") {
        if (!adapter.submitBorrowerDispute) throw new Error("Disputes unavailable")
        await adapter.submitBorrowerDispute(caseId, token, disputeReason.trim())
        setStatusNotice("Dispute submitted for review.")
        setDisputeReason("")
      } else {
        await adapter.submitBorrowerHardship(caseId, token, hardshipReason.trim())
        setStatusNotice("Hardship support request submitted for branch review.")
        setHardshipReason("")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit. Please try again.")
    } finally {
      setPending(null)
    }
  }

  function feedback(kind: typeof action) {
    if (kind !== action) return null
    if (error) return <p role="alert">{error}</p>
    if (statusNotice) return <p role="status">{statusNotice}</p>
    return null
  }

  return (
    <div className="rq-cure">
      <header>
        <span className="rq-cure-brand">
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="currentColor" />
            <path d="M8.5 9.5h4l3.5 9 3.5-9h4L17.6 23h-3.2z" fill="#f5f4ee" />
            <circle cx="16" cy="9.6" r="1.6" fill="#dac276" />
          </svg>RecoverIQ
        </span>
        <span className="rq-cure-context">{demo ? "Demo account" : "Borrower services"}</span>
      </header>
      <main>
        {!summary ? (
          <section className="rq-cure-empty">
            <h1>{error ? "Link unavailable" : "Checking your account…"}</h1>
            {error && <><p role="alert">{error}</p><button className="rq-btn" onClick={refresh}>Try again</button></>}
          </section>
        ) : (
          <>
            <section className="rq-cure-hero">
              <div>
                <span className="rq-cure-label">Digital self-cure</span>
                <h1>{settled ? "Account already settled" : "Remaining balance"}</h1>
                <strong className="rq-cure-amount">{amount}</strong>
                <p>{settled ? "No further action is required for " + summary.accountMasked + "." :
                  "Pay your balance, choose a payment date or ask your branch for support."}</p>
                {demo && <small>Demo only. No money moves and no requests are sent.</small>}
              </div>
              {demo ? <AccountCard account={summary.accountMasked} name={summary.borrowerMaskedName} title="Loan account"
                details={[["Status","Payment due"],["City",summary.city || ""],["Missed EMIs",String(summary.missedEmis)],["Overdue since",summary.overdueSince || ""]]} />
                : <dl className="rq-breakdown">
                <div><dt>Loan account</dt><dd>{summary.accountMasked}</dd></div>
                <div><dt>Borrower</dt><dd>{summary.borrowerMaskedName}</dd></div>
                <div><dt>Missed instalments</dt><dd>{summary.missedEmis ?? "Unavailable"}</dd></div>
                <div><dt>Overdue since</dt><dd>{summary.overdueSince || "Unavailable"}</dd></div>
              </dl>}
            </section>
            {!settled && (
              <div className="rq-cure-options">
                <section>
                  <span className="rq-cure-number">01</span>
                  <h2>Pay now</h2>
                  <p>Clear the remaining balance of {amount}.</p>
                  {demo ? (
                    <button type="button" className="rq-btn rq-btn-primary" onClick={() => {
                      setAction("pay")
                      setError(null)
                      setStatusNotice("Payment preview only. No payment was made.")
                    }}>Preview payment</button>
                  ) : (
                    <>
                      {summary.checkoutUrl && summary.overdueAmount > 0 ? (
                        <>
                          <small>Waiting for payment confirmation. Refresh your balance after checkout.</small>
                          <a className="rq-btn rq-btn-primary" href={summary.checkoutUrl} target="_blank" rel="noopener noreferrer">
                            Pay {amount} on Razorpay ↗
                          </a>
                        </>
                      ) : <small>No active checkout link. Contact your branch for a new link.</small>}
                      <button type="button" disabled={!!pending} className="rq-btn" onClick={() => { setStatusNotice(null); refresh() }}>Refresh balance</button>
                    </>
                  )}
                  {feedback("pay")}
                </section>
                <form onSubmit={e => submit(e, "promise")}>
                  <span className="rq-cure-number">02</span>
                  <h2>Promise to pay</h2>
                  <p>Choose when you can pay {amount}. No automatic debit.</p>
                  <label>Promised payment date
                    <input type="date" required min={today} value={ptpDate} onChange={e => setPtpDate(e.target.value)} />
                  </label>
                  <button type="submit" aria-busy={pending === "promise"} disabled={!!pending} className="rq-btn">
                    {pending === "promise" ? "Saving…" : "Confirm promise to pay"}
                  </button>
                  {feedback("promise")}
                </form>
                <form onSubmit={e => submit(e, "support")}>
                  <span className="rq-cure-number">03</span>
                  <h2>Request support</h2>
                  <p>Tell your branch what’s making it difficult to pay.</p>
                  <label>Hardship reason
                    <input type="text" required maxLength={300} value={hardshipReason} onChange={e => setHardshipReason(e.target.value)}
                      placeholder="For example, a salary delay" />
                  </label>
                  <button type="submit" aria-busy={pending === "support"} disabled={!!pending} className="rq-btn">
                    {pending === "support" ? "Sending…" : "Submit hardship request"}
                  </button>
                  {feedback("support")}
                </form>
                {adapter.submitBorrowerDispute && <form onSubmit={e => submit(e,"dispute")}>
                  <span className="rq-cure-number">04</span>
                  <h2>Raise a dispute</h2>
                  <p>Report an incorrect balance or missing payment. Leave out bank and card details.</p>
                  <label>Dispute reason
                    <input required minLength={5} maxLength={500} value={disputeReason} onChange={e=>setDisputeReason(e.target.value)} />
                  </label>
                  <button className="rq-btn" disabled={!!pending} aria-busy={pending==="dispute"}>Submit dispute</button>
                  {feedback("dispute")}
                </form>}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
