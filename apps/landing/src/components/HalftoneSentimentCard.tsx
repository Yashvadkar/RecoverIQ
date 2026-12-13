const CORRIDORS = [
  { region: "Maharashtra", cities: "Pune · Nagpur", sentiment: "+0.42", trend: "Constructive", share: "68% positive" },
  { region: "Gujarat", cities: "Ahmedabad · Surat", sentiment: "+0.18", trend: "Mixed MSME", share: "56% positive" },
  { region: "Karnataka", cities: "Bengaluru · Mysuru", sentiment: "+0.61", trend: "High Self-Cure", share: "79% positive" },
]

export function HalftoneSentimentCard() {
  return (
    <article
      aria-labelledby="kelder-sentiment-title"
      style={{
        position: "relative",
        overflow: "hidden",
        background: "var(--rq-deep, #0c2f35)",
        color: "var(--rq-deep-ink, #eef2ec)",
        borderRadius: "var(--rq-radius-lg, 16px)",
        padding: "1.6rem",
        border: "1px solid color-mix(in srgb, var(--rq-deep-muted, #93aaa6) 28%, transparent)",
      }}
    >
      {/* Pure CSS radial-gradient halftone backdrop (zero extra DOM nodes) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.18,
          backgroundImage: "radial-gradient(circle, var(--rq-deep-muted, #93aaa6) 1px, transparent 1.25px)",
          backgroundSize: "14px 14px",
          pointerEvents: "none",
        }}
      />
      <div style={{ position: "relative", zIndex: 1, display: "grid", gap: "1rem" }}>
        <div>
          <span style={{ fontSize: "0.72rem", letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--rq-deep-muted, #93aaa6)" }}>
            City &amp; State Index · Keyword Lexicon (en / hi / mr / kn / gu)
          </span>
          <h3 id="kelder-sentiment-title" style={{ margin: "0.3rem 0 0", fontSize: "1.2rem" }}>
            Multilingual Repayment Sentiment
          </h3>
          <p style={{ margin: "0.25rem 0 0", fontSize: "0.74rem", color: "var(--rq-deep-muted, #93aaa6)" }}>
            Aggregated server-side across ≥3 borrowers per city/state (insufficient_data shown below threshold).
          </p>
        </div>

        <div style={{ display: "grid", gap: "0.65rem" }}>
          {CORRIDORS.map((c) => (
            <div
              key={c.region}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0.65rem 0.8rem",
                borderRadius: "8px",
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>{c.region}</div>
                <div style={{ fontSize: "0.78rem", color: "var(--rq-deep-muted, #93aaa6)" }}>{c.cities} · {c.trend}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="rq-tabular" style={{ fontWeight: 600, color: "#cdc8f6" }}>{c.sentiment}</div>
                <div className="rq-tabular" style={{ fontSize: "0.74rem", color: "var(--rq-deep-muted, #93aaa6)" }}>{c.share}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </article>
  )
}
