import * as React from "react"
import {
  fetchCaseFollowUps,
  fetchRecoveryCaseDetail,
  fetchRecoveryCases,
  patchFollowUp,
  postCaseNote,
  postContactAttempt,
  postFollowUp,
  saveConnectionConfig,
  type BackendConnectionConfig,
} from "../services/recoveryCasesApi"
import type {
  CaseStatus,
  ContactAttemptInput,
  RecoveryCaseDetail,
  RecoveryCaseFollowUp,
  RecoveryCaseListItem,
  RecoveryCaseSort,
  UserRole,
} from "../types/recoveriq"

const intlSupported = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }
const SUPPORTED_CURRENCY_CODES =
  typeof intlSupported.supportedValuesOf === "function"
    ? new Set(intlSupported.supportedValuesOf("currency"))
    : null

/** Formats case amounts strictly using the backend-provided ISO currency; never invents one. */
export function formatCaseCurrency(amount: number, currency: string | null | undefined): string {
  if (!Number.isFinite(amount)) return "Amount unavailable"
  const code = currency?.trim().toUpperCase()
  if (!code || !/^[A-Z]{3}$/.test(code) || (SUPPORTED_CURRENCY_CODES && !SUPPORTED_CURRENCY_CODES.has(code))) {
    return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount)} (currency unknown)`
  }
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount)} (currency unknown)`
  }
}

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "Not set"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "Not set"
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(d)
}

export function BackendConfigBar({
  conn,
  source,
  open,
  onToggle,
  onChange,
}: {
  conn: BackendConnectionConfig
  source: "live" | "sandbox"
  open: boolean
  onToggle: () => void
  onChange: (next: BackendConnectionConfig) => void
}) {
  const [draft, setDraft] = React.useState(conn)
  const baseId = React.useId()

  React.useEffect(() => {
    setDraft(conn)
  }, [conn])

  const apply = (e: React.FormEvent) => {
    e.preventDefault()
    saveConnectionConfig(draft)
    onChange(draft)
    onToggle()
  }

  return (
    <div className="ttl-conn-wrap">
      <div className="ttl-conn-bar">
        <span className="ttl-conn-badge" data-live={source === "live" || undefined}>
          <i aria-hidden="true" />
          {source === "live" ? "Express API Connected" : "Contract Sandbox (API Offline)"}
        </span>
        <label className="ttl-role-pick" htmlFor={`${baseId}-role`}>
          <span>Role</span>
          <select
            id={`${baseId}-role`}
            value={conn.role}
            onChange={(e) => {
              const next = { ...conn, role: e.target.value as UserRole }
              saveConnectionConfig(next)
              onChange(next)
            }}
          >
            <option value="AGENT">AGENT (Assigned)</option>
            <option value="L1_MANAGER">L1_MANAGER (Branch)</option>
            <option value="L2_MANAGER">L2_MANAGER (Org)</option>
            <option value="EXECUTIVE">EXECUTIVE (Aggregate)</option>
          </select>
        </label>
        <button
          type="button"
          className="ttl-conn-btn"
          aria-expanded={open}
          aria-controls={`${baseId}-panel`}
          onClick={onToggle}
        >
          {open ? "Close API Config" : "API Config"}
        </button>
      </div>

      {open ? (
        <form id={`${baseId}-panel`} className="ttl-conn-panel" onSubmit={apply}>
          <div className="ttl-conn-grid">
            <label htmlFor={`${baseId}-url`}>
              <span>API Base URL</span>
              <input
                id={`${baseId}-url`}
                type="text"
                value={draft.baseUrl}
                onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                placeholder="/api/v1"
              />
            </label>
            <label htmlFor={`${baseId}-org`}>
              <span>X-Organization-Id</span>
              <input
                id={`${baseId}-org`}
                type="text"
                value={draft.orgId}
                onChange={(e) => setDraft({ ...draft, orgId: e.target.value })}
                placeholder="UUID"
              />
            </label>
            <label htmlFor={`${baseId}-tok`}>
              <span>Bearer Token (Supabase JWT)</span>
              <input
                id={`${baseId}-tok`}
                type="password"
                value={draft.token}
                onChange={(e) => setDraft({ ...draft, token: e.target.value })}
                placeholder="Optional when using sandbox"
              />
            </label>
            <label htmlFor={`${baseId}-mode`}>
              <span>Data Mode</span>
              <select
                id={`${baseId}-mode`}
                value={draft.mode}
                onChange={(e) => setDraft({ ...draft, mode: e.target.value as "auto" | "sandbox" })}
              >
                <option value="auto">Auto (Live API + Fallback)</option>
                <option value="sandbox">Contract Sandbox Only</option>
              </select>
            </label>
          </div>
          <div className="ttl-conn-actions">
            <small>Pairs with `GET/POST /api/v1/recovery-cases` from RecoverIQ_fix_batch1.</small>
            <button type="submit" className="ttl-btn ttl-btn-dark ttl-btn-sm">
              Save &amp; Reconnect
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}

export function CasesPanel({
  conn,
  onSourceChange,
  onDataChange,
}: {
  conn: BackendConnectionConfig
  onSourceChange: (s: "live" | "sandbox") => void
  onDataChange?: () => void
}) {
  const [cases, setCases] = React.useState<RecoveryCaseListItem[]>([])
  const [warnings, setWarnings] = React.useState<string[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [status, setStatus] = React.useState<string>("ALL")
  const [sort, setSort] = React.useState<RecoveryCaseSort>("DPD_DESC")

  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [detail, setDetail] = React.useState<RecoveryCaseDetail | null>(null)
  const [detailLoading, setDetailLoading] = React.useState(false)
  const [detailError, setDetailError] = React.useState("")
  const [detailTab, setDetailTab] = React.useState<"summary" | "actions" | "trail">("summary")

  // Agent action form state
  const [noteText, setNoteText] = React.useState("")
  const [noteInvalid, setNoteInvalid] = React.useState(false)
  const [contactChannel, setContactChannel] = React.useState<ContactAttemptInput["channel"]>("WHATSAPP")
  const [contactOutcome, setContactOutcome] = React.useState<ContactAttemptInput["outcome"]>("ANSWERED")
  const [contactRemarks, setContactRemarks] = React.useState("")
  const [contactFollowUp, setContactFollowUp] = React.useState(false)
  const [followUpDue, setFollowUpDue] = React.useState(() => {
    const d = new Date(Date.now() + 86400000)
    d.setHours(11, 0, 0, 0)
    return d.toISOString().slice(0, 16)
  })
  const [followUpDesc, setFollowUpDesc] = React.useState("")
  const [followUpInvalid, setFollowUpInvalid] = React.useState(false)
  const [saving, setSaving] = React.useState<"note" | "contact" | "followup" | null>(null)
  const [actionFeedback, setActionFeedback] = React.useState<{ kind: "ok" | "err"; msg: string } | null>(null)

  const uid = React.useId()

  const loadList = React.useCallback(async () => {
    setLoading(true)
    setError("")
    const res = await fetchRecoveryCases(1, 20, { search, status, sort }, conn)
    onSourceChange(res.source)
    if (!res.response.success || !res.response.data) {
      setError(res.response.error?.message || "Unable to load recovery cases.")
      setCases([])
    } else {
      setCases(res.response.data.cases)
      setWarnings(res.response.data.warnings ?? [])
    }
    setLoading(false)
  }, [search, status, sort, conn, onSourceChange])

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList()
    }, 150)
    return () => window.clearTimeout(timer)
  }, [loadList])

  const loadDetail = React.useCallback(
    async (id: string) => {
      setDetailLoading(true)
      setDetailError("")
      const res = await fetchRecoveryCaseDetail(id, conn)
      onSourceChange(res.source)
      if (!res.response.success || !res.response.data) {
        setDetailError(res.response.error?.message || "Unable to load case details.")
        setDetail(null)
      } else {
        setDetail(res.response.data)
      }
      setDetailLoading(false)
    },
    [conn, onSourceChange]
  )

  React.useEffect(() => {
    if (selectedId) void loadDetail(selectedId)
  }, [selectedId, loadDetail])

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || saving) return
    if (!noteText.trim()) {
      setNoteInvalid(true)
      setActionFeedback({ kind: "err", msg: "Enter a case note before saving." })
      return
    }
    setNoteInvalid(false)
    setSaving("note")
    setActionFeedback(null)
    const res = await postCaseNote(selectedId, noteText, conn)
    setSaving(null)
    if (!res.response.success) {
      setActionFeedback({ kind: "err", msg: res.response.error?.message || "Could not save note." })
      return
    }
    setNoteText("")
    setActionFeedback({ kind: "ok", msg: "Case note saved to shared record." })
    await loadDetail(selectedId)
    onDataChange?.()
  }

  const handleContactAttempt = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || saving) return
    setSaving("contact")
    setActionFeedback(null)
    const res = await postContactAttempt(
      selectedId,
      {
        channel: contactChannel,
        outcome: contactOutcome,
        attemptedAt: new Date().toISOString(),
        remarks: contactRemarks.trim(),
        followUpRequired: contactFollowUp,
      },
      conn
    )
    setSaving(null)
    if (!res.response.success) {
      setActionFeedback({
        kind: "err",
        msg: res.response.error?.message || "Contact attempt blocked by compliance policy.",
      })
      return
    }
    setContactRemarks("")
    setContactFollowUp(false)
    setActionFeedback({ kind: "ok", msg: "Contact attempt recorded with compliance check." })
    await loadDetail(selectedId)
    onDataChange?.()
  }

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedId || saving) return
    if (!followUpDesc.trim() || !followUpDue) {
      setFollowUpInvalid(true)
      setActionFeedback({ kind: "err", msg: "Provide both a due date and follow-up reason." })
      return
    }
    setFollowUpInvalid(false)
    setSaving("followup")
    setActionFeedback(null)
    const res = await postFollowUp(
      selectedId,
      { dueAt: new Date(followUpDue).toISOString(), description: followUpDesc.trim() },
      conn
    )
    setSaving(null)
    if (!res.response.success) {
      setActionFeedback({ kind: "err", msg: res.response.error?.message || "Could not schedule follow-up." })
      return
    }
    setFollowUpDesc("")
    setActionFeedback({ kind: "ok", msg: "Follow-up task scheduled." })
    await loadDetail(selectedId)
    onDataChange?.()
  }

  if (conn.role === "EXECUTIVE") {
    return (
      <div className="ttl-cases-wrap">
        <div className="ttl-cases-head">
          <div>
            <h3 className="ttl-h3">Executive Portfolio View</h3>
            <p className="ttl-muted-sm">
              Role scope: <b>AGGREGATE_ONLY</b> — Borrower PII and individual case actions are restricted.
            </p>
          </div>
        </div>
        <div className="ttl-exec-grid">
          <div className="ttl-exec-card">
            <span>Total active cases</span>
            <b>{cases.length}</b>
          </div>
          <div className="ttl-exec-card">
            <span>High / Critical risk</span>
            <b>{cases.filter((c) => c.riskAssessment?.riskLevel === "HIGH" || c.riskAssessment?.riskLevel === "CRITICAL").length}</b>
          </div>
          <div className="ttl-exec-card">
            <span>Avg Days Past Due</span>
            <b>{cases.length ? Math.round(cases.reduce((a, b) => a + b.dpd, 0) / cases.length) : 0}d</b>
          </div>
        </div>
        <div className="ttl-cases-scroll">
          <table className="ttl-case-table">
            <caption className="visually-hidden">Aggregate recovery cases</caption>
            <thead>
              <tr>
                <th scope="col">Case Ref</th>
                <th scope="col">DPD</th>
                <th scope="col">Exposure</th>
                <th scope="col">Risk</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.case_ref}</b></td>
                  <td>{c.dpd}d</td>
                  <td>{formatCaseCurrency(c.overdue_amount, c.currency)}</td>
                  <td>
                    <span className="ttl-risk-pill" data-level={c.riskAssessment?.riskLevel ?? "NONE"}>
                      {c.riskAssessment ? `${c.riskAssessment.riskScore} · ${c.riskAssessment.riskLevel}` : c.riskStatus}
                    </span>
                  </td>
                  <td>{c.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (selectedId) {
    return (
      <div className="ttl-cases-wrap">
        <div className="ttl-detail-top">
          <button
            type="button"
            className="ttl-btn ttl-btn-ghost ttl-btn-sm"
            onClick={() => {
              setSelectedId(null)
              setDetail(null)
              setActionFeedback(null)
            }}
          >
            ← All cases
          </button>
          {detail ? (
            <div className="ttl-detail-title">
              <b>{detail.case.case_ref}</b>
              <span>{detail.case.dpd} DPD · {detail.case.missed_emi_count} missed EMIs</span>
            </div>
          ) : null}
          {detail ? (
            <div className="ttl-seg" role="tablist" aria-label="Case detail sections">
              {(["summary", "actions", "trail"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={detailTab === t} onClick={() => setDetailTab(t)}>
                  {t === "summary" ? "Risk & Loan" : t === "actions" ? "Agent Actions" : "Case Trail"}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="ttl-cases-scroll">
          {detailLoading ? (
            <p className="ttl-muted-sm" role="status">Loading shared case record…</p>
          ) : detailError ? (
            <p className="ttl-err" role="alert">{detailError}</p>
          ) : detail ? (
            <>
              {detailTab === "summary" ? (
                <div className="ttl-detail-grid">
                  <div className="ttl-detail-box">
                    <div className="ttl-k">Explainable Risk Score</div>
                    {detail.riskAssessment ? (
                      <>
                        <div className="ttl-risk-head">
                          <b>{detail.riskAssessment.riskScore} / 100</b>
                          <span className="ttl-risk-pill" data-level={detail.riskAssessment.riskLevel}>
                            {detail.riskAssessment.riskLevel}
                          </span>
                        </div>
                        <ul className="ttl-factor-list">
                          {detail.riskAssessment.factors.map((f) => (
                            <li key={f.code}>
                              <span>{f.name}</span>
                              <b data-dir={f.direction}>
                                {f.contributionPoints > 0 ? `+${f.contributionPoints}` : f.contributionPoints}
                              </b>
                            </li>
                          ))}
                        </ul>
                        <p className="ttl-muted-sm">
                          Channels: {detail.riskAssessment.recommendedChannels.map((ch) => ch.replace(/_/g, " ")).join(", ")}
                        </p>
                      </>
                    ) : (
                      <p className="ttl-muted-sm">{detail.riskAssessmentWarning ?? "Risk score unavailable."}</p>
                    )}
                  </div>

                  <div className="ttl-detail-box">
                    <div className="ttl-k">Borrower &amp; Loan Record</div>
                    <dl className="ttl-mini-dl">
                      <div>
                        <dt>Borrower</dt>
                        <dd>{detail.borrower?.full_name ?? "Unavailable"}</dd>
                      </div>
                      <div>
                        <dt>Language</dt>
                        <dd>{detail.borrower?.preferred_language ?? "—"}</dd>
                      </div>
                      <div>
                        <dt>Overdue</dt>
                        <dd>{formatCaseCurrency(detail.case.overdue_amount, detail.loan?.currency)}</dd>
                      </div>
                      <div>
                        <dt>Account</dt>
                        <dd>{detail.loan?.account_number_masked ?? detail.loan?.account_ref ?? "—"}</dd>
                      </div>
                      <div>
                        <dt>Product</dt>
                        <dd>{detail.loan?.product_type ?? "—"}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              ) : detailTab === "actions" ? (
                <div className="ttl-actions-stack">
                  {actionFeedback ? (
                    <div
                      className={actionFeedback.kind === "ok" ? "ttl-ok-banner" : "ttl-err-banner"}
                      role={actionFeedback.kind === "ok" ? "status" : "alert"}
                    >
                      {actionFeedback.msg}
                    </div>
                  ) : null}

                  <form className="ttl-act-card" onSubmit={handleSaveNote} noValidate>
                    <label htmlFor={`${uid}-note`}>Save Borrower / Field Note</label>
                    <div className="ttl-act-row">
                      <input
                        id={`${uid}-note`}
                        name="caseNote"
                        className="ttl-memo"
                        value={noteText}
                        onChange={(e) => {
                          setNoteText(e.target.value)
                          if (noteInvalid && e.target.value.trim()) setNoteInvalid(false)
                        }}
                        placeholder="Record borrower reason, language, or PTP detail…"
                        aria-invalid={noteInvalid || undefined}
                      />
                      <button type="submit" className="ttl-btn ttl-btn-dark ttl-btn-sm" disabled={saving === "note"}>
                        {saving === "note" ? "Saving…" : "Save Note"}
                      </button>
                    </div>
                  </form>

                  <form className="ttl-act-card" onSubmit={handleContactAttempt} noValidate>
                    <div className="ttl-act-title">Record Contact Attempt (08:00–19:00 IST Policy)</div>
                    <div className="ttl-act-cols">
                      <label htmlFor={`${uid}-ch`}>
                        <span>Channel</span>
                        <select
                          id={`${uid}-ch`}
                          name="contactChannel"
                          value={contactChannel}
                          onChange={(e) => setContactChannel(e.target.value as ContactAttemptInput["channel"])}
                        >
                          <option value="WHATSAPP">WHATSAPP</option>
                          <option value="VOICE_CALL">VOICE_CALL</option>
                          <option value="SMS">SMS</option>
                          <option value="EMAIL">EMAIL</option>
                        </select>
                      </label>
                      <label htmlFor={`${uid}-out`}>
                        <span>Outcome</span>
                        <select
                          id={`${uid}-out`}
                          name="contactOutcome"
                          value={contactOutcome}
                          onChange={(e) => setContactOutcome(e.target.value as ContactAttemptInput["outcome"])}
                        >
                          <option value="ANSWERED">ANSWERED</option>
                          <option value="UNANSWERED">UNANSWERED</option>
                          <option value="BUSY">BUSY</option>
                          <option value="INVALID_NUMBER">INVALID_NUMBER</option>
                        </select>
                      </label>
                    </div>
                    <div className="ttl-act-row">
                      <input
                        id={`${uid}-remarks`}
                        name="contactRemarks"
                        aria-label="Contact remarks"
                        className="ttl-memo"
                        value={contactRemarks}
                        onChange={(e) => setContactRemarks(e.target.value)}
                        placeholder="Remarks (optional)"
                      />
                      <button type="submit" className="ttl-btn ttl-btn-dark ttl-btn-sm" disabled={saving === "contact"}>
                        {saving === "contact" ? "Logging…" : "Log Contact"}
                      </button>
                    </div>
                  </form>

                  <form className="ttl-act-card" onSubmit={handleScheduleFollowUp} noValidate>
                    <label htmlFor={`${uid}-fu-desc`}>Schedule Follow-Up Task</label>
                    <div className="ttl-act-cols">
                      <input
                        id={`${uid}-fu-due`}
                        name="followUpDue"
                        aria-label="Follow-up due date"
                        type="datetime-local"
                        className="ttl-memo"
                        value={followUpDue}
                        onChange={(e) => setFollowUpDue(e.target.value)}
                      />
                      <div className="ttl-act-row">
                        <input
                          id={`${uid}-fu-desc`}
                          name="followUpDesc"
                          className="ttl-memo"
                          value={followUpDesc}
                          onChange={(e) => {
                            setFollowUpDesc(e.target.value)
                            if (followUpInvalid && e.target.value.trim()) setFollowUpInvalid(false)
                          }}
                          placeholder="Next action reason…"
                          aria-invalid={followUpInvalid || undefined}
                        />
                        <button type="submit" className="ttl-btn ttl-btn-dark ttl-btn-sm" disabled={saving === "followup"}>
                          {saving === "followup" ? "Saving…" : "Schedule"}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="ttl-trail-list">
                  {detail.activity.notes.map((n, i) => (
                    <div key={`n-${i}`} className="ttl-trail-row">
                      <span className="ttl-trail-tag">Note</span>
                      <div>
                        <b>{String(n.note_content ?? "")}</b>
                        <small>{String(n.source_type ?? "MANUAL")} · {formatShortDate(String(n.created_at ?? ""))}</small>
                      </div>
                    </div>
                  ))}
                  {detail.activity.contactAttempts.map((ca, i) => (
                    <div key={`ca-${i}`} className="ttl-trail-row">
                      <span className="ttl-trail-tag">{String(ca.channel ?? "Contact")}</span>
                      <div>
                        <b>{String(ca.decision_reason ?? ca.attempt_status ?? "Logged")}</b>
                        <small>{String(ca.compliance_decision ?? "ALLOWED")} · {formatShortDate(String(ca.attempted_at ?? ""))}</small>
                      </div>
                    </div>
                  ))}
                  {detail.activity.tasks.map((t, i) => (
                    <div key={`t-${i}`} className="ttl-trail-row">
                      <span className="ttl-trail-tag">Follow-up</span>
                      <div>
                        <b>{String(t.task_description ?? t.task_title ?? "Task")}</b>
                        <small>{String(t.task_status ?? "PENDING")} · Due {formatShortDate(String(t.due_at ?? ""))}</small>
                      </div>
                    </div>
                  ))}
                  {!detail.activity.notes.length && !detail.activity.contactAttempts.length && !detail.activity.tasks.length ? (
                    <p className="ttl-muted-sm">No logged notes or contact attempts yet.</p>
                  ) : null}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="ttl-cases-wrap">
      <div className="ttl-cases-toolbar">
        <label className="ttl-sr-field" htmlFor={`${uid}-q`}>
          <span className="visually-hidden">Search cases by reference</span>
          <input
            id={`${uid}-q`}
            type="search"
            className="ttl-memo"
            placeholder="Search case ref (e.g. RIQ-4092)…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          id={`${uid}-status`}
          name="caseStatusFilter"
          aria-label="Filter by case status"
          value={status}
          onChange={(e) => setStatus(e.target.value as CaseStatus | "ALL")}
        >
          <option value="ALL">All statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="IN_PROGRESS">IN_PROGRESS</option>
          <option value="DISPUTED">DISPUTED</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="CLOSED">CLOSED</option>
        </select>
        <select
          id={`${uid}-sort`}
          name="caseSortOrder"
          aria-label="Sort recovery cases"
          value={sort}
          onChange={(e) => setSort(e.target.value as RecoveryCaseSort)}
        >
          <option value="DPD_DESC">Highest DPD</option>
          <option value="OVERDUE_DESC">Highest Overdue</option>
          <option value="UPDATED_DESC">Recently Updated</option>
          <option value="DPD_ASC">Lowest DPD</option>
        </select>
      </div>

      {warnings.length ? (
        <div className="ttl-warn-banner" role="status">
          {warnings[0]}
        </div>
      ) : null}

      <div className="ttl-cases-scroll">
        {loading ? (
          <p className="ttl-muted-sm" role="status">Loading recovery cases…</p>
        ) : error ? (
          <p className="ttl-err" role="alert">{error}</p>
        ) : !cases.length ? (
          <p className="ttl-muted-sm">No cases match your filters.</p>
        ) : (
          <table className="ttl-case-table">
            <caption className="visually-hidden">Recovery case worklist</caption>
            <thead>
              <tr>
                <th scope="col">Case</th>
                <th scope="col">DPD</th>
                <th scope="col">Overdue</th>
                <th scope="col">Risk</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id}>
                  <td>
                    <b>{c.case_ref}</b>
                    <small>{c.missed_emi_count} missed EMIs</small>
                  </td>
                  <td>{c.dpd}d</td>
                  <td>{formatCaseCurrency(c.overdue_amount, c.currency)}</td>
                  <td>
                    <span className="ttl-risk-pill" data-level={c.riskAssessment?.riskLevel ?? "NONE"}>
                      {c.riskAssessment ? `${c.riskAssessment.riskScore} · ${c.riskAssessment.riskLevel}` : c.riskStatus}
                    </span>
                  </td>
                  <td>{c.status.replace(/_/g, " ")}</td>
                  <td>
                    <button
                      type="button"
                      className="ttl-link"
                      onClick={() => {
                        setSelectedId(c.id)
                        setDetailTab("summary")
                      }}
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function FollowUpsPanel({
  conn,
  onSourceChange,
}: {
  conn: BackendConnectionConfig
  onSourceChange: (s: "live" | "sandbox") => void
}) {
  const [items, setItems] = React.useState<RecoveryCaseFollowUp[]>([])
  const [loading, setLoading] = React.useState(true)
  const [msg, setMsg] = React.useState("")

  const load = React.useCallback(async () => {
    setLoading(true)
    const res = await fetchCaseFollowUps(conn)
    onSourceChange(res.source)
    setItems(res.response.data?.followUps ?? [])
    setLoading(false)
  }, [conn, onSourceChange])

  React.useEffect(() => {
    void load()
  }, [load])

  const complete = async (task: RecoveryCaseFollowUp) => {
    const res = await patchFollowUp(
      task.case_id,
      task.id,
      { operation: "COMPLETE", completionNotes: "Verified via console" },
      conn
    )
    if (res.response.success) {
      setMsg(`Completed follow-up for ${task.case_ref ?? "case"}.`)
      await load()
    }
  }

  return (
    <div className="ttl-cases-wrap">
      <div className="ttl-cases-head">
        <h3 className="ttl-h3">Pending Follow-Ups</h3>
        <button type="button" className="ttl-link" onClick={() => void load()}>
          Refresh
        </button>
      </div>
      {msg ? <div className="ttl-ok-banner" role="status">{msg}</div> : null}
      <div className="ttl-cases-scroll">
        {loading ? (
          <p className="ttl-muted-sm" role="status">Loading follow-ups…</p>
        ) : !items.length ? (
          <p className="ttl-muted-sm">All scheduled follow-ups are complete.</p>
        ) : (
          <ul className="ttl-fu-list">
            {items.map((t) => (
              <li key={t.id}>
                <div>
                  <b>{t.case_ref ?? "Case"} · {t.task_title}</b>
                  <small>{t.task_description ?? "Scheduled follow-up"} · Due {formatShortDate(t.due_at)}</small>
                </div>
                {conn.role === "AGENT" ? (
                  <button type="button" className="ttl-btn ttl-btn-ghost ttl-btn-sm" onClick={() => void complete(t)}>
                    Complete
                  </button>
                ) : (
                  <span className="ttl-muted-sm">{t.priority}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
