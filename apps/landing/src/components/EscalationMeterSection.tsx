import * as React from "react"
import { PORTAL_TARGETS } from "../config/portalTarget"

export function computeSimulatedRisk(dpd: number, missedEmis: number, threshold = 60) {
  const clampedDpd = Math.min(180, Math.max(1, dpd))
  const clampedEmis = Math.min(8, Math.max(0, missedEmis))
  const risk = Math.min(99, Math.max(5, Math.round(clampedDpd * 0.45 + clampedEmis * 12)))
  const isDefault = clampedEmis >= 3
  const channel: "field" | "digital" = risk >= threshold ? "field" : "digital"
  const band: "high" | "medium" | "low" = risk >= 70 ? "high" : risk >= 45 ? "medium" : "low"
  return { risk, isDefault, channel, band, dpd: clampedDpd, missedEmis: clampedEmis }
}

// Stable identities keep each dot on the same simulated loan while the policy changes.
const sampleScores = Array.from({length:203},(_,i)=>
  computeSimulatedRisk(1+(i*37)%135,(i*7)%5).risk)

export function EscalationMeterSection({ portalUrl = PORTAL_TARGETS.baseUrl }: { portalUrl?: string }) {
  const [dpd, setDpd] = React.useState(24)
  const [missedEmis, setMissedEmis] = React.useState(1)
  const [threshold,setThreshold] = React.useState(60)
  const metrics = computeSimulatedRisk(dpd, missedEmis, threshold)
  const scores = [metrics.risk, ...sampleScores]
  const digital = scores.filter(score=>score<threshold).length
  const visits = scores.length - digital
  const share = Math.round(100*digital/scores.length)

  const field = metrics.channel === "field"
  const track = (value: number) => ({ "--ttl-fill": value + "%" } as React.CSSProperties)
  return (
    <section className="ttl-sim" aria-labelledby="relay-meter-title">
      <div className="ttl-sim-controls">
        <div className="ttl-label">Routing policy · Interactive demo</div>
        <h2 id="relay-meter-title">Threshold <em>Simulator</em></h2>
        <div className="ttl-sim-presets" aria-label="Sample cases">
          {([["Early", 24, 1], ["Overdue", 60, 2], ["High risk", 96, 4]] as const).map(([name, days, count]) => (
            <button type="button" key={name} aria-pressed={dpd === days && missedEmis === count}
              onClick={() => { setDpd(days); setMissedEmis(count) }}>{name}</button>
          ))}
        </div>
        <label>Days past due <b>{dpd} days</b>
          <input className="ttl-range" style={track((dpd - 1) / 149 * 100)} aria-label="Days Past Due"
            type="range" min={1} max={150} value={dpd} onChange={e => setDpd(+e.target.value)} />
        </label>
        <label>Missed EMIs <b>{missedEmis}</b>
          <input className="ttl-range" style={track(missedEmis / 6 * 100)} aria-label="Missed EMIs"
            type="range" min={0} max={6} value={missedEmis} onChange={e => setMissedEmis(+e.target.value)} />
        </label>
        <label>Field threshold <b>{threshold} / 100</b>
          <input className="ttl-range" type="range" aria-label="Field threshold" min="10" max="95"
            style={track((threshold-10)/85*100)} value={threshold} onChange={e=>setThreshold(+e.target.value)} />
        </label>
      </div>
      <div className="ttl-sim-output" aria-live="polite" data-field={field}>
        <div className="ttl-gauge">
          <svg viewBox="0 0 240 182" aria-hidden="true">
            <g transform="rotate(150 120 117)" fill="none" strokeWidth="9">
              <circle cx="120" cy="117" r="96" stroke="#ffffff20" pathLength="150" strokeDasharray="100 150" />
              <circle className="ttl-score-arc" cx="120" cy="117" r="96" stroke="currentColor" pathLength="150" strokeDasharray={metrics.risk + " 150"} />
            </g>
            {Array.from({length: 51}, (_, i) => (
              <path key={i} transform={"rotate(" + (i * 4.8 - 120) + " 120 117)"}
                d={i === Math.round(threshold/2) ? "M120 7v30" : i % 5 ? "M120 34v4" : "M120 33v9"}
                stroke={i === Math.round(threshold/2) ? "#fff" : "#ffffff66"} strokeWidth={i === Math.round(threshold/2) ? 2 : 1} />
            ))}
            <text x="120" y="90">RISK SCORE</text>
            <text className="ttl-score" x="120" y="141">{metrics.risk}</text>
            <text x="120" y="163">{metrics.band.toUpperCase()} RISK</text>
          </svg>
          <span className="ttl-sr-only">Risk score {metrics.risk} of 100, {metrics.band} risk</span>
          {metrics.risk === 99 ? "Score capped at 99" : metrics.risk === 5 ? "Minimum score · 5" : "Field threshold " + threshold + " / 100"}
        </div>
        <div className="ttl-sim-route">
          <small>Recommended channel</small>
          <strong data-testid="escalation-channel">{field ? "Field recovery" : "Digital self-cure"}</strong>
          <span data-testid="escalation-default-flag">{metrics.isDefault ? "Default flagged" : "Non-default watch"} · 3 EMI rule</span>
          <div>Days past due <b>+{Math.round(dpd * .45)} pts</b></div>
          <div>Missed EMIs <b>+{missedEmis * 12} pts</b></div>
          <a href={portalUrl + "/login"}>Open staff portal ↗</a>
        </div>
        <div className="portfolio-dots">
          <div><b>Digital {digital} / {share}%</b><b>Field {visits} / {100-share}%</b></div>
          <svg viewBox="0 0 504 82" aria-hidden="true">
            {scores.map((score,i)=>{
              const gold = score>=threshold
              return <circle key={i} r="3.75" fill={gold?"#f0cc79":"#66d6bc"}
                style={{transform:"translate("+((gold?264:6)+(i%26)*9.35)+"px,"+(6+Math.floor(i/26)*10)+"px)"}}/>
            })}
          </svg>
          <small>204 sample cases / {Math.ceil(visits/12)} agents at 12 visits each</small>
        </div>
      </div>
    </section>
  )
}
