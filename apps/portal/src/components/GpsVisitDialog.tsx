import * as React from "react"
import type { VisitSyncResult } from "../services/adapters/types"

export function GpsVisitDialog({
  open,
  caseId,
  onClose,
  onRecordCheckIn,
}: {
  open: boolean
  caseId: string
  onClose: () => void
  onRecordCheckIn: (input: {
    caseId: string
    lat?: number
    lng?: number
    accuracyM?: number | null
    outcome: string
  }) => Promise<VisitSyncResult>
}) {
  const dialogRef = React.useRef<HTMLDialogElement | null>(null)
  const [outcome, setOutcome] = React.useState("met_borrower_follow_up")
  const [busy, setBusy] = React.useState(false)
  const [result, setResult] = React.useState<VisitSyncResult | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setResult(null)
      setError(null)
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = ""
      if (dialogRef.current.open) dialogRef.current.close()
    }
    onClose()
  }

  const captureAndSubmit = async () => {
    setBusy(true)
    setError(null)
    try {
      const coords = await new Promise<{ lat?: number; lng?: number; accuracyM?: number | null }>((resolve) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) {
          resolve({})
          return
        }
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            resolve({
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
              accuracyM: Number(pos.coords.accuracy.toFixed(2)),
            }),
          () => resolve({}),
          { enableHighAccuracy: false, timeout: 1500, maximumAge: 60000 },
        )
      })

      const res = await onRecordCheckIn({
        caseId,
        lat: coords.lat,
        lng: coords.lng,
        accuracyM: coords.accuracyM,
        outcome,
      })
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record visit")
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby="gps-dialog-title" onClose={onClose}>
      <div style={{ display: "grid", gap: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
          <h3 id="gps-dialog-title" style={{ margin: 0, fontSize: "1.1rem" }}>
            GPS Field Visit Check-In
          </h3>
          <button type="button" className="rq-btn" onClick={handleClose} aria-label="Close check-in dialog">
            Close
          </button>
        </div>

        <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.875rem" }}>
          <span>Visit Outcome</span>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
            <option value="met_borrower_follow_up">Met Borrower — Follow-Up Agreed</option>
            <option value="met_borrower_promised_part_pay">Met Borrower — Part Payment Promised</option>
            <option value="address_locked_revisit">Premises Locked — Revisit Scheduled</option>
            <option value="dispute_flagged">Borrower Disputed Charge</option>
          </select>
        </label>

        {result ? (
          <div className="rq-card" style={{ background: "var(--rq-page)", display: "grid", gap: "0.4rem" }}>
            <span className={`rq-pill ${result.queued ? "rq-pill-warn" : "rq-pill-good"}`}>
              {result.queued ? "Saved Offline to IndexedDB Outbox" : "Synced to Supabase Visits"}
            </span>
            {result.fallbackGpsUsed ? (
              <span className="rq-pill rq-pill-warn">Branch Centroid GPS Fallback Used</span>
            ) : null}
            <small className="rq-tabular" style={{ color: "var(--rq-muted)" }}>
              Checked in at {new Date(result.checkedInAt).toLocaleString()} · Visit ID {result.id.slice(0, 8)}
            </small>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rq-pill rq-pill-bad">
            {error}
          </div>
        ) : null}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
          <button type="button" className="rq-btn" onClick={handleClose}>
            Done
          </button>
          <button type="button" disabled={busy} className="rq-btn rq-btn-primary" onClick={() => void captureAndSubmit()}>
            {busy ? "Capturing..." : "Capture GPS & Check In"}
          </button>
        </div>
      </div>
    </dialog>
  )
}
