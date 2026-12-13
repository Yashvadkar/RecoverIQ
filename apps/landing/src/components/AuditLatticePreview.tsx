import * as React from "react"

export function AuditLatticePreview() {
  const cardRef = React.useRef<HTMLElement | null>(null)
  const rafRef = React.useRef<number>(0)

  const handlePointerMove = React.useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)
    const y = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty("--mx", `${x}%`)
      el.style.setProperty("--my", `${y}%`)
    })
  }, [])

  return (
    <article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      aria-labelledby="artefakt-audit-title"
      style={{
        position: "relative",
        overflow: "hidden",
        background: "var(--rq-paper, #ffffff)",
        color: "var(--rq-ink, #10292d)",
        border: "1px solid var(--rq-rule, #e2e0d6)",
        borderRadius: "var(--rq-radius-lg, 16px)",
        padding: "1.6rem",
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle 220px at var(--mx, 50%) var(--my, 50%), color-mix(in srgb, var(--rq-lilac, #cdc8f6) 28%, transparent), transparent 72%)",
          pointerEvents: "none",
        }}
      />
      <div style={{ position: "relative", zIndex: 1, display: "grid", gap: "0.95rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
          <div>
            <span style={{ fontSize: "0.72rem", letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--rq-gold, #726321)" }}>
              Cryptographic Proof · verify_audit_chain()
            </span>
            <h3 id="artefakt-audit-title" style={{ margin: "0.3rem 0 0", fontSize: "1.2rem" }}>
              Webhook-Confirmed Receipt Seal
            </h3>
          </div>
          <span
            style={{
              padding: "0.35rem 0.65rem",
              borderRadius: "999px",
              border: "1px solid var(--rq-good, #236645)",
              color: "var(--rq-good, #236645)",
              fontSize: "0.75rem",
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            guard_paid_closed
          </span>
        </div>

        <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--rq-muted, #66726f)", lineHeight: 1.55 }}>
          Postgres enforces SQLSTATE <code>23514</code> so only Razorpay webhook confirmation marks cases <code>paid</code>, linking redacted entries onto the <code>chain_v</code> SHA-256 trail.
        </p>

        <div
          style={{
            background: "var(--rq-page, #f5f4ee)",
            border: "1px solid var(--rq-rule, #e2e0d6)",
            borderRadius: "8px",
            padding: "0.75rem",
            fontFamily: "var(--rq-font-mono, monospace)",
            fontSize: "0.74rem",
            display: "grid",
            gap: "0.35rem",
          }}
        >
          <div>prev_hash: <span aria-hidden="true">9f4b2c8e...3a19</span><span className="visually-hidden">9f4b2c8e3a19</span></div>
          <div>row_hash:  <strong style={{ color: "var(--rq-ink, #10292d)" }}>e8c71d04...7b52</strong> (SHA-256 verified)</div>
        </div>
      </div>
    </article>
  )
}
