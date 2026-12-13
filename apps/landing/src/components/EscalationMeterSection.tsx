import * as React from "react"
import { PORTAL_TARGETS } from "../config/portalTarget"

export function computeSimulatedRisk(dpd: number, missedEmis: number) {
  const clampedDpd = Math.min(180, Math.max(1, dpd))
  const clampedEmis = Math.min(8, Math.max(0, missedEmis))
  const risk = Math.min(99, Math.max(5, Math.round(clampedDpd * 0.45 + clampedEmis * 12)))
  const isDefault = clampedEmis >= 3
  const channel: "field" | "digital" = risk >= 60 ? "field" : "digital"
  const band: "high" | "medium" | "low" = risk >= 70 ? "high" : risk >= 45 ? "medium" : "low"
  return { risk, isDefault, channel, band, dpd: clampedDpd, missedEmis: clampedEmis }
}

export function EscalationMeterSection({ portalUrl = PORTAL_TARGETS.baseUrl }: { portalUrl?: string }) {
  const [dpd, setDpd] = React.useState(24)
  const [missedEmis, setMissedEmis] = React.useState(1)
  const metrics = React.useMemo(() => computeSimulatedRisk(dpd, missedEmis), [dpd, missedEmis])

  return (
    <section
      aria-labelledby="relay-meter-title"
      style={{
        background: "var(--rq-paper, #ffffff)",
        border: "1px solid var(--rq-rule, #e2e0d6)",
        borderRadius: "var(--rq-radius-lg, 16px)",
        padding: "1.75rem",
        display: "grid",
        gap: "1.25rem",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <span style={{ fontSize: "0.75rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--rq-gold, #726321)" }}>
            Relay Spine · Threshold Simulator
          </span>
          <h3 id="relay-meter-title" style={{ margin: "0.35rem 0 0", fontSize: "1.35rem", color: "var(--rq-ink, #10292d)" }}>
            Drag DPD & Missed EMIs to inspect live channel routing
          </h3>
        </div>
        <a
          href={`${portalUrl}/login`}
          style={{
            padding: "0.55rem 0.95rem",
            borderRadius: "8px",
            background: "var(--rq-accent, #0f3238)",
            color: "var(--rq-accent-ink, #ffffff)",
            fontSize: "0.85rem",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Inspect in Staff Portal →
        </a>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1.25rem" }}>
        <label style={{ display: "grid", gap: "0.45rem", fontSize: "0.875rem", color: "var(--rq-ink, #10292d)" }}>
          <span>
            Days Past Due (DPD): <strong className="rq-tabular">{metrics.dpd}d</strong>
          </span>
          <input
            aria-label="Days Past Due"
            type="range"
            min={1}
            max={150}
            value={dpd}
            onChange={(e) => setDpd(Number(e.target.value))}
          />
        </label>

        <label style={{ display: "grid", gap: "0.45rem", fontSize: "0.875rem", color: "var(--rq-ink, #10292d)" }}>
          <span>
            Missed EMIs: <strong className="rq-tabular">{metrics.missedEmis}</strong>
          </span>
          <input
            aria-label="Missed EMIs"
            type="range"
            min={0}
            max={6}
            value={missedEmis}
            onChange={(e) => setMissedEmis(Number(e.target.value))}
          />
        </label>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: "0.9rem",
          paddingTop: "0.5rem",
          borderTop: "1px solid var(--rq-rule, #e2e0d6)",
        }}
      >
        <div>
          <div style={{ fontSize: "0.75rem", color: "var(--rq-muted, #66726f)" }}>Dynamic Risk Score</div>
          <div className="rq-tabular" style={{ fontSize: "1.75rem", fontWeight: 600, color: "var(--rq-ink, #10292d)" }}>
            {metrics.risk} <small style={{ fontSize: "0.85rem", fontWeight: 500 }}>/ 100 ({metrics.band})</small>
          </div>
        </div>

        <div>
          <div style={{ fontSize: "0.75rem", color: "var(--rq-muted, #66726f)" }}>Routed Channel (≥60 Rule)</div>
          <div
            data-testid="escalation-channel"
            style={{
              display: "inline-block",
              marginTop: "0.35rem",
              padding: "0.3rem 0.7rem",
              borderRadius: "999px",
              fontSize: "0.82rem",
              fontWeight: 600,
              background: metrics.channel === "field" ? "color-mix(in srgb, var(--rq-warn, #a8642e) 15%, transparent)" : "color-mix(in srgb, var(--rq-good, #236645) 14%, transparent)",
              color: metrics.channel === "field" ? "var(--rq-warn, #a8642e)" : "var(--rq-good, #236645)",
            }}
          >
            {metrics.channel === "field" ? "Field Agent Worklist (Pin-Code)" : "Digital Self-Cure (08:00-19:00 IST Safe)"}
          </div>
        </div>

        <div>
          <div style={{ fontSize: "0.75rem", color: "var(--rq-muted, #66726f)" }}>Default Flag (`≥3` EMIs)</div>
          <div
            data-testid="escalation-default-flag"
            style={{
              marginTop: "0.35rem",
              fontSize: "0.9rem",
              fontWeight: 600,
              color: metrics.isDefault ? "var(--rq-bad, #b43c32)" : "var(--rq-good, #236645)",
            }}
          >
            {metrics.isDefault ? "Default Flagged (config.default_missed_emis)" : "Non-Default Watch"}
          </div>
        </div>
      </div>

      {/* Spatial Adjacency XAI Factor Strip (PMID 35812230) */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.78rem" }}>
        <span style={{ padding: "0.25rem 0.6rem", borderRadius: "6px", background: "var(--rq-page, #f5f4ee)", border: "1px solid var(--rq-rule, #e2e0d6)" }}>
          DPD Velocity +{Math.round(metrics.dpd * 0.45)} pts
        </span>
        <span style={{ padding: "0.25rem 0.6rem", borderRadius: "6px", background: "var(--rq-page, #f5f4ee)", border: "1px solid var(--rq-rule, #e2e0d6)" }}>
          Missed EMIs +{metrics.missedEmis * 12} pts
        </span>
        <span style={{ padding: "0.25rem 0.6rem", borderRadius: "6px", background: "var(--rq-page, #f5f4ee)", border: "1px solid var(--rq-rule, #e2e0d6)" }}>
          Policy Threshold: 60 pts
        </span>
      </div>
    </section>
  )
}
