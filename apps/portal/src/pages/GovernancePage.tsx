import * as React from "react"
import { useAuth } from "../context/AuthContext"
import { getSupabaseClient } from "../lib/supabase"
import { createCasesAdapter } from "../services/adapters/casesAdapter"
import { createGovernanceAdapter } from "../services/adapters/governanceAdapter"
import type {
  AuditLogSliceRow,
  CasesAdapter,
  CaseSummaryRow,
  ConfigEntry,
  GovernanceAdapter,
} from "../services/adapters/types"

export function GovernancePage({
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

  const [configs, setConfigs] = React.useState<ConfigEntry[]>([])
  const [defaultMissedEmisInput, setDefaultMissedEmisInput] = React.useState("3")
  const [quietStart, setQuietStart] = React.useState("19:00")
  const [quietEnd, setQuietEnd] = React.useState("08:00")
  const [auditRows, setAuditRows] = React.useState<AuditLogSliceRow[]>([])
  const [chainIntact, setChainIntact] = React.useState(true)
  const [maskedCases, setMaskedCases] = React.useState<CaseSummaryRow[]>([])
  const [saving, setSaving] = React.useState(false)
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const loadAll = React.useCallback(async () => {
    if (!staff) return
    try {
      const [cfgList, auditData, overview] = await Promise.all([
        governanceAdapter.fetchConfig(),
        governanceAdapter.fetchAuditLogSlice(30),
        casesAdapter.listCases(staff.role),
      ])
      setLoadError(null)
      setConfigs(cfgList)
      const defCfg = cfgList.find((c) => c.key === "default_missed_emis")
      if (defCfg && typeof defCfg.value === "number") setDefaultMissedEmisInput(String(defCfg.value))
      const quietCfg = cfgList.find((c) => c.key === "quiet_hours")
      if (quietCfg && typeof quietCfg.value === "object" && quietCfg.value !== null) {
        const q = quietCfg.value as { start?: string; end?: string }
        if (q.start) setQuietStart(q.start)
        if (q.end) setQuietEnd(q.end)
      }
      setAuditRows(auditData.rows)
      setChainIntact(auditData.chainIntact)
      setMaskedCases(overview)
    } catch (err) {
      setAuditRows([])
      setMaskedCases([])
      setLoadError(err instanceof Error ? err.message : "Failed to load governance data")
    }
  }, [staff, governanceAdapter, casesAdapter])

  React.useEffect(() => {
    void loadAll()
  }, [sessionEpoch, loadAll])

  if (!staff) return null

  const savePolicyRules = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsedEmis = Number(defaultMissedEmisInput)
    if (!Number.isInteger(parsedEmis) || parsedEmis < 1 || parsedEmis > 24) {
      setLoadError("Default Missed EMIs must be a whole number between 1 and 24.")
      return
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(quietStart) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(quietEnd)) {
      setLoadError("Quiet hours must use valid 24-hour HH:MM format (e.g. 19:00 and 08:00).")
      return
    }

    setSaving(true)
    setSaveMessage(null)
    setLoadError(null)
    try {
      await governanceAdapter.updateConfig("default_missed_emis", parsedEmis)
      if (configs.some((c) => c.key === "quiet_hours")) {
        await governanceAdapter.updateConfig("quiet_hours", { start: quietStart, end: quietEnd, tz: "Asia/Kolkata" })
      }
      setSaveMessage("Policy rules updated; Postgres triggers recomputed default flags and appended audit records.")
      await loadAll()
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to save policy rules")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      <div>
        <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Executive Governance & SHA-256 Audit Chain</h1>
        <p style={{ margin: "0.2rem 0 0", fontSize: "0.88rem", color: "var(--rq-muted)" }}>
          Tune compliance thresholds, inspect masked portfolio health, and verify hash-chained audit history.
        </p>
      </div>

      {saveMessage ? <div className="rq-pill rq-pill-good">{saveMessage}</div> : null}
      {loadError ? <div role="alert" className="rq-pill rq-pill-bad">{loadError}</div> : null}

      {/* Editable Compliance Rules */}
      <form onSubmit={savePolicyRules} className="rq-card" style={{ display: "grid", gap: "0.85rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Active Policy Config (public.config)</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.85rem" }}>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.84rem" }}>
            <span>Default Missed EMIs Threshold</span>
            <input
              aria-label="Default Missed EMIs Threshold"
              type="text"
              inputMode="numeric"
              value={defaultMissedEmisInput}
              onChange={(e) => setDefaultMissedEmisInput(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.84rem" }}>
            <span>Quiet Hours Start (IST)</span>
            <input type="text" pattern="^([01]\d|2[0-3]):[0-5]\d$" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.84rem" }}>
            <span>Quiet Hours End (IST)</span>
            <input type="text" pattern="^([01]\d|2[0-3]):[0-5]\d$" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} />
          </label>
        </div>
        <div>
          <button type="submit" disabled={saving} className="rq-btn rq-btn-primary">
            {saving ? "Saving..." : "Save Rules"}
          </button>
        </div>
      </form>

      {/* Masked Portfolio Directory (Zero PII Boundary Verification) */}
      <section className="rq-card" style={{ display: "grid", gap: "0.75rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Executive Portfolio Exposure (Masked case_overview)</h2>
        <div className="rq-table-region" role="region" aria-label="Masked Portfolio Table" tabIndex={0}>
          <table className="rq-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Masked Borrower</th>
                <th>Masked Phone</th>
                <th>City / State</th>
                <th>Overdue</th>
                <th>Default</th>
              </tr>
            </thead>
            <tbody>
              {maskedCases.slice(0, 6).map((c) => (
                <tr key={c.id}>
                  <td data-label="Account" className="rq-tabular">{c.accountMasked}</td>
                  <td data-label="Borrower">{c.maskedName}</td>
                  <td data-label="Phone" className="rq-tabular">{c.maskedPhone}</td>
                  <td data-label="City">{c.city}, {c.state}</td>
                  <td data-label="Overdue" className="rq-tabular">₹{c.overdueAmount.toLocaleString("en-IN")}</td>
                  <td data-label="Default">{c.isDefault ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Artefakt SHA-256 Hash-Chained Audit Log Explorer */}
      <section className="rq-card" style={{ display: "grid", gap: "0.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Append-Only Hash Chain (public.audit_log)</h2>
          <span className={`rq-pill ${chainIntact ? "rq-pill-good" : "rq-pill-bad"}`}>
            {chainIntact
              ? `Slice Verified (${auditRows.length} contiguous rows)`
              : "Chain Continuity Warning — Unlinked / Truncated Slice Detected"}
          </span>
        </div>

        <div className="rq-table-region" role="region" aria-label="Audit Chain Table" tabIndex={0}>
          <table className="rq-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Action</th>
                <th>Entity</th>
                <th>prev_hash</th>
                <th>row_hash</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {auditRows.slice(0, 15).map((r) => (
                <tr key={r.id}>
                  <td data-label="#" className="rq-tabular">{r.id}</td>
                  <td data-label="Action">{r.action}</td>
                  <td data-label="Entity">{r.entity}</td>
                  <td data-label="prev_hash" style={{ fontFamily: "var(--rq-font-mono)", fontSize: "0.75rem" }}>
                    {r.prevHash ? `${r.prevHash.slice(0, 12)}...` : "GENESIS"}
                  </td>
                  <td data-label="row_hash" style={{ fontFamily: "var(--rq-font-mono)", fontSize: "0.75rem" }}>
                    {r.rowHash ? `${r.rowHash.slice(0, 12)}...` : "missing"}
                  </td>
                  <td data-label="Link">
                    <span className={`rq-pill ${r.linkValid ? "rq-pill-good" : "rq-pill-bad"}`}>
                      {r.linkValid ? "Valid" : "Mismatch"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
