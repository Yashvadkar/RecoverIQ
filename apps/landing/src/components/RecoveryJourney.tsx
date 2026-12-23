import * as React from "react"
import { computeSimulatedRisk } from "./EscalationMeterSection"
import "./story.css"

export function RecoveryJourney({step, select, pinned, reduced}: {
  step:number; select:(i:number)=>void; pinned:boolean; reduced:boolean
}) {
  const root = React.useRef<HTMLElement>(null)
  const [field, setField] = React.useState(false)
  const {risk, dpd, missedEmis} = computeSimulatedRisk(field ? 96 : 24, field ? 4 : 1)
  const labels = ["Loan overdue","Risk scored","Recovery assigned","Payment confirmed","Audit recorded"]
  const route = field ? "Field visit" : "Digital cure"
  const stages = [
    ["Missed instalment", "₹9,200", "A missed instalment opens one shared case for this account."],
    ["Risk score", risk + " / 100", "Days past due and missed EMIs determine the score. At 60 points the case goes to a field agent."],
    [route, field ? "Pune · Zone 4" : "Link issued", field ? "An agent checks in and records a promise to pay. The borrower pays through a secure link." : "The borrower receives a payment link within the contact window and pays online."],
    ["Gateway receipt", "₹9,200 paid", "The gateway confirms payment. The remaining overdue balance is now ₹0."],
    ["Case settled", "5 events", "The payment reference and routing decision stay in the case history for review."],
  ]
  const [mobileStep, setMobileStep] = React.useState(0)
  const current = pinned ? step : mobileStep
  React.useEffect(()=>{
    if(pinned || reduced) return
    const sync = () => {
      const el = root.current
      if(!el) return
      const range = el.offsetHeight - window.innerHeight + 64
      if(range < 200) return
      const p = (64 - el.getBoundingClientRect().top) / range
      setMobileStep(Math.min(4, Math.max(0, Math.floor(p*5))))
    }
    sync()
    window.addEventListener("scroll",sync,{passive:true})
    window.addEventListener("resize",sync)
    return ()=>{ window.removeEventListener("scroll",sync);window.removeEventListener("resize",sync) }
  },[pinned,reduced])
  function jump(i:number) {
    if(pinned) return select(i)
    const el = root.current!
    const range = el.offsetHeight - innerHeight + 64
    if(!reduced && range >= 200) window.scrollBy({top:el.getBoundingClientRect().top-64+range*(i+.5)/5,behavior:"instant"})
    setMobileStep(i)
  }
  return <section ref={root} data-station="journey" data-sec="journey" className="ttl-corridor-station ttl-journey">
    <div className="ttl-station-inner"><div className="ttl-wrap">
      <div className="ttl-label">Recovery journey · Sample case</div>
      <h2 className="ttl-h2">One case. <span className="ttl-gold">Every step.</span></h2>
      <div className="journey-layout">
        <div className="journey-rail">
          <i aria-hidden="true"><i style={{transform:"scaleY("+current/4+")"}}/></i>
          {labels.map((label,i)=><div key={label}>
            <button type="button" aria-current={i===current?"step":undefined} data-lit={i<=current} onClick={()=>jump(i)}>
              <b>0{i+1}</b>{label}
            </button>
            {i===2 && <div className="journey-fork">{["Digital cure","Field visit"].map((name,j)=>
              <button key={name} type="button" aria-pressed={field===!!j} onClick={()=>{setField(!!j);jump(2)}}>{name}</button>)}</div>}
          </div>)}
        </div>
        <div className="journey-case" aria-live="polite">
          <div>RIQ–9038 <span>0{current+1} / 05</span></div>
          <article key={current+route}>
            <small>{stages[current][0]}</small><strong>{stages[current][1]}</strong>
            <div className="journey-graphic" aria-hidden="true">
              {current===1 ? <i style={{width:risk+"%"}}/> :
                (current===4 ? labels : current===2 ? ["Case",route,"Pay"] : current===3 ? ["Receipt","✓ Verified"] : ["EMI","→","Overdue"]).map((x,i)=><b key={x}>{current===4?"✓ 0"+(i+1):x}</b>)}
            </div>
            <p>{stages[current][2]}</p>
          </article>
          <footer>{dpd} days overdue · {missedEmis} missed EMI{missedEmis===1?"":"s"} · {route}</footer>
        </div>
      </div>
    </div></div>
  </section>
}
