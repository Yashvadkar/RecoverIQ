import * as React from "react"
import { useAuth } from "../context/AuthContext"
import { getSupabaseClient } from "../lib/supabase"
import { createCasesAdapter } from "../services/adapters/casesAdapter"
import { createFieldAdapter } from "../services/adapters/fieldAdapter"
import { listOfflineVisits } from "../services/offline/visitOutbox"
import type {
  CaseChannel,
  CaseDetailBundle,
  CasesAdapter,
  CaseSummaryRow,
  FieldAdapter,
} from "../services/adapters/types"
import { CaseInspectorDrawer } from "../components/CaseInspectorDrawer"

export function WorklistPage({
  casesAdapter: injectedCases,
  fieldAdapter: injectedField,
}: {
  casesAdapter?: CasesAdapter
  fieldAdapter?: FieldAdapter
} = {}) {
  const { staff, sessionEpoch } = useAuth()
  const supabase = React.useMemo(() => getSupabaseClient(), [])
  const casesAdapter = React.useMemo(() => injectedCases ?? createCasesAdapter(supabase), [injectedCases, supabase])
  const fieldAdapter = React.useMemo(() => injectedField ?? createFieldAdapter(supabase), [injectedField, supabase])

  const [cases, setCases] = React.useState<CaseSummaryRow[]>([])
  const [selectedDetail, setSelectedDetail] = React.useState<CaseDetailBundle | null>(null)
  const [search, setSearch] = React.useState("")
  const [dpdBucket, setDpdBucket] = React.useState("all")
  const [channelFilter, setChannelFilter] = React.useState<CaseChannel | "all">("all")
  const [pendingOfflineCount, setPendingOfflineCount] = React.useState(0)
  const [syncMessage, setSyncMessage] = React.useState<string | null>(null)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const loadQueue = React.useCallback(async () => {
    if (!staff) return
    try {
      const rows = await casesAdapter.listCases(staff.role, {
        search: search || undefined,
        dpdBucket,
        channel: channelFilter,
      })
      setErrorMessage(null)
      setCases(rows)
      const outbox = await listOfflineVisits(staff.id)
      setPendingOfflineCount(outbox.length)
    } catch (err) {
      setCases([])
      setErrorMessage(err instanceof Error ? err.message : "Unable to load worklist")
    }
  }, [staff, casesAdapter, search, dpdBucket, channelFilter])

  const prevStaffIdRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    const curId = staff?.id ?? null
    if (prevStaffIdRef.current !== curId) {
      prevStaffIdRef.current = curId
      setSelectedDetail(null)
    }
    void loadQueue()
    const unsub = casesAdapter.subscribeCaseChanges(() => {
      void loadQueue()
    })
    return unsub
  }, [sessionEpoch, staff?.id, loadQueue, casesAdapter])

  if (!staff) return null

  const sortedCases = [...cases].sort((a, b) => {
    if (a.riskScore === null && b.riskScore === null) return 0
    if (a.riskScore === null) return 1
    if (b.riskScore === null) return -1
    return b.riskScore - a.riskScore
  })

  const top3Sprint = sortedCases
    .filter((c) => c.status !== "paid" && c.status !== "closed")
    .slice(0, 3)

  const openCase = async (caseId: string) => {
    try {
      const detail = await casesAdapter.getCaseDetail(caseId, staff.role)
      setSelectedDetail(detail)
      setErrorMessage(null)
    } catch (err) {
      setSelectedDetail(null)
      setErrorMessage(err instanceof Error ? err.message : "Unable to load case details")
    }
  }

  const handleSyncOffline = async () => {
    const summary = await fieldAdapter.syncOfflineVisitsSummary(staff.id)
    setPendingOfflineCount(summary.pending)
    setSyncMessage(
      `Synced ${summary.synced} offline visits${summary.failedPermanent ? ` (${summary.failedPermanent} quarantined)` : ""}.`,
    )
    await loadQueue()
    if (selectedDetail) await openCase(selectedDetail.summary.id)
  }

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Prioritized Field & Digital Worklist</h1>
          <p style={{ margin: "0.2rem 0 0", fontSize: "0.88rem", color: "var(--rq-muted)" }}>
            One shared case record per loan account — sorted by explainable risk score.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <span className={`rq-pill ${pendingOfflineCount > 0 ? "rq-pill-warn" : "rq-pill-good"}`}>
            Offline Outbox: {pendingOfflineCount} pending
          </span>
          <button type="button" className="rq-btn" onClick={() => void handleSyncOffline()}>
            Sync Offline Visits
          </button>
        </div>
      </div>

      {syncMessage ? <div className="rq-pill rq-pill-good">{syncMessage}</div> : null}
      {errorMessage ? <div role="alert" className="rq-pill rq-pill-bad">{errorMessage}</div> : null}

      {/* Behavioral Micro-Sprint Widget (top-3 priority cognitive-load focus) */}
      <section className="rq-card" aria-labelledby="sprint-heading" style={{ background: "var(--rq-paper)" }}>
        <h2 id="sprint-heading" style={{ margin: "0 0 0.75rem", fontSize: "1rem" }}>
          Next Priority Sprint (Top {top3Sprint.length} Focus Cases)
        </h2>
        <div className="rq-bento">
          {top3Sprint.map((c) => (
            <article key={c.id} className="rq-card" style={{ background: "var(--rq-page)", display: "grid", gap: "0.45rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong className="rq-tabular">{c.accountMasked}</strong>
                <span className={`rq-pill rq-tabular ${c.riskScore && c.riskScore >= 70 ? "rq-pill-bad" : "rq-pill-warn"}`}>
                  Risk {c.riskScore ?? "--"}
                </span>
              </div>
              <div style={{ fontSize: "0.85rem" }}>{c.maskedName} · {c.city} ({c.pincode})</div>
              <div className="rq-tabular" style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                ₹{(c.amountRemaining ?? c.overdueAmount).toLocaleString("en-IN")} · {c.dpd} DPD
              </div>
              <button type="button" className="rq-btn rq-btn-primary" onClick={() => void openCase(c.id)}>
                Inspect Case
              </button>
            </article>
          ))}
        </div>
      </section>

      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          void loadQueue()
        }}
        className="rq-card"
        style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "end" }}
      >
        <label style={{ display: "grid", gap: "0.25rem", flex: "1 1 220px", fontSize: "0.82rem" }}>
          <span>Search account, city, or pin code</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. 411005, XXXX9012, Pune"
          />
        </label>
        <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.82rem" }}>
          <span>DPD Bucket</span>
          <select value={dpdBucket} onChange={(e) => setDpdBucket(e.target.value)}>
            <option value="all">All Buckets</option>
            <option value="0-30">0-30</option>
            <option value="31-60">31-60</option>
            <option value="61-90">61-90</option>
            <option value="90+">90+</option>
          </select>
        </label>
        <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.82rem" }}>
          <span>Channel</span>
          <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value as CaseChannel | "all")}>
            <option value="all">All Channels</option>
            <option value="field">Field</option>
            <option value="digital">Digital</option>
          </select>
        </label>
        <button type="submit" className="rq-btn">Apply Filters</button>
      </form>

      {/* Responsive Semantic Table */}
      <div className="rq-table-region" role="region" aria-label="Assigned Cases Table" tabIndex={0}>
        <table className="rq-table">
          <thead>
            <tr>
              <th>Account</th>
              <th>Borrower</th>
              <th>Location</th>
              <th>DPD</th>
              <th>Risk Score</th>
              <th>Remaining</th>
              <th>Channel / Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {sortedCases.map((c) => (
              <tr key={c.id}>
                <td data-label="Account" className="rq-tabular">{c.accountMasked}</td>
                <td data-label="Borrower">{c.maskedName}</td>
                <td data-label="Location" className="rq-tabular">{c.city} · {c.pincode}</td>
                <td data-label="DPD" className="rq-tabular">{c.dpd}d ({c.dpdBucket})</td>
                <td data-label="Risk Score" className="rq-tabular">{c.riskScore ?? "Pending"}</td>
                <td data-label="Remaining" className="rq-tabular">₹{(c.amountRemaining ?? c.overdueAmount).toLocaleString("en-IN")}</td>
                <td data-label="Status">{c.channel} · {c.status}</td>
                <td data-label="Action">
                  <button type="button" className="rq-btn" onClick={() => void openCase(c.id)}>
                    Inspect Case
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedDetail ? (
        <CaseInspectorDrawer
          key={selectedDetail.summary.id}
          detail={selectedDetail}
          userId={staff.id}
          onAddNote={async (noteInput) => {
            await fieldAdapter.addBorrowerNote({ caseId: selectedDetail.summary.id, ...noteInput }, staff.id)
            await openCase(selectedDetail.summary.id)
          }}
          onRecordCheckIn={async (visitInput) => {
            const res = await fieldAdapter.recordVisitCheckIn(visitInput, staff.id)
            if (res.queued) {
              const outbox = await listOfflineVisits(staff.id)
              setPendingOfflineCount(outbox.length)
            } else {
              await loadQueue()
              await openCase(selectedDetail.summary.id)
            }
            return res
          }}
          onCreatePtp={async (promisedDate, promisedAmount) => {
            await fieldAdapter.createPromiseToPay(
              { caseId: selectedDetail.summary.id, promisedDate, promisedAmount },
              staff.id,
            )
            await openCase(selectedDetail.summary.id)
          }}
          onRaiseDispute={async (reason) => {
            await fieldAdapter.raiseDispute({ caseId: selectedDetail.summary.id, reason }, staff.id)
            await openCase(selectedDetail.summary.id)
          }}
          onDispatchNudge={async (channel) => {
            const res = await casesAdapter.dispatchNudge(selectedDetail.summary.id, channel)
            await openCase(selectedDetail.summary.id)
            return res
          }}
        />
      ) : null}
    </div>
  )
}
