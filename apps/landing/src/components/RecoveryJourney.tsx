import * as React from "react"
import { computeSimulatedRisk, sampleAccounts } from "./EscalationMeterSection"
import "./story.css"

const examples = [
  { id: "9038", amount: "₹9,200", note: "One instalment is overdue. A digital reminder is the next step." },
  { id: "9419", amount: "₹15,000", note: "Two instalments have been missed. The borrower receives a payment link." },
  { id: "9012", amount: "₹55,500", note: "Four missed instalments trigger a field visit from the Pune team." },
]

export function RecoveryJourney({step, select, pinned}: {
  step:number; select:(i:number)=>void; pinned:boolean
}) {
  const [scenario, setScenario] = React.useState(0)
  const { id, amount, note } = examples[scenario]
  const account = sampleAccounts[scenario]
  const {risk, dpd, missedEmis, channel} = computeSimulatedRisk(account.days, account.missed)
  const field = channel === "field"
  const labels = ["Loan overdue","Risk scored","Recovery assigned","Payment confirmed","Audit recorded"]
  const route = field ? "Field visit" : "Digital cure"
  const stages = [
    ["Missed instalment", amount, note],
    ["Risk score", risk + " / 100", Math.round(dpd * .45) + " points for days overdue and " + missedEmis * 12 + " for missed instalments. Scores of 60 or more go to a field agent."],
    [route, field ? "Pune · Zone 4" : "Link issued", field ? "An agent checks in and records a promise to pay. The borrower pays through a secure link." : "The borrower receives a payment link within the contact window and pays online."],
    ["Gateway receipt", amount + " paid", "The gateway confirms payment. The remaining overdue balance is now ₹0."],
    ["Case settled", amount + " settled", "The payment reference and routing decision stay in the case history for review."],
  ]
  const [mobileStep, setMobileStep] = React.useState(0)
  const current = pinned ? step : mobileStep
  function jump(i:number) {
    if(pinned) return select(i)
    setMobileStep(i)
  }
  return <section data-station="journey" data-sec="journey" className="ttl-corridor-station ttl-journey">
    <div className="ttl-station-inner"><div className="ttl-wrap">
      <div className="ttl-label">Recovery journey · Sample case</div>
      <h2 className="ttl-h2">One case. <span className="ttl-gold">Every step.</span></h2>
      <div className="journey-scenarios" role="group" aria-label="Journey scenario">
        {sampleAccounts.map((sample, i) => <button key={sample.name} type="button"
          aria-pressed={scenario === i} onClick={() => setScenario(i)}>
          {["Early overdue","Repeated misses","High risk case"][i]}
        </button>)}
      </div>
      <div className="journey-layout">
        <div className="journey-rail">
          <i aria-hidden="true"><i style={{transform:"scaleY("+current/4+")"}}/></i>
          {labels.map((label,i)=><div key={label}>
            <button type="button" aria-current={i===current?"step":undefined} data-lit={i<=current} onClick={()=>jump(i)}>
              <b>0{i+1}</b><span>{label}</span>
            </button>
          </div>)}
        </div>
        <div className="journey-case" aria-live="polite">
          <div>RIQ–{id} <span>{labels[current]} · 0{current+1} / 05</span></div>
          <article key={current + "-" + scenario}>
            <small>{stages[current][0]}</small><strong>{stages[current][1]}</strong>
            <div className="journey-graphic" aria-hidden="true">
              {current===1 ? <i style={{width:risk+"%"}}/> :
                (current===4 ? labels : current===2 ? ["RIQ–"+id,route,"Pay"] : current===3 ? ["Receipt","✓ Verified"] : [missedEmis + (missedEmis===1 ? " EMI" : " EMIs"),"→",dpd + " days"]).map((x,i)=><b key={x}>{current===4?"✓ 0"+(i+1):x}</b>)}
            </div>
            <p>{stages[current][2]}</p>
          </article>
          <footer>At intake · {dpd} days overdue · {missedEmis} missed EMI{missedEmis===1?"":"s"} · {route}</footer>
        </div>
        {!pinned && <div className="journey-controls">
          <button type="button" disabled={!current} onClick={() => jump(current-1)}>← Previous</button>
          <button type="button" onClick={() => jump((current + 1) % labels.length)}>
            {current === labels.length - 1 ? "Replay journey" : "Next step →"}
          </button>
        </div>}
      </div>
    </div></div>
  </section>
}
