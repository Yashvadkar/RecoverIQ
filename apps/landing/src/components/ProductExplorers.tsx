import { useState } from "react"

const layers = [
  ["Applications", "Borrowers, field staff and managers each see the actions available to their role."],
  ["Routing", "Overdue days and missed instalments inform the suggested next action."],
  ["Access & audit", "Role checks control access. The audit trail records who changed a case and when."],
  ["Shared record", "PostgreSQL keeps case history, promises and verified receipts together."],
]

export function ArchitectureStack() {
  const [level, select] = useState(0)
  return <div className="iq-stack">
    <div role="group" aria-label="Explore architecture layers">
      {layers.map(([title], i) => <button key={title} type="button" aria-pressed={level === i}
        onClick={() => select(i)} style={{top: i * 46, zIndex: 4-i}}>
        <span>0{i+1}</span>{title}<i aria-hidden="true"/>
      </button>)}
    </div>
    <p aria-live="polite">{layers[level][1]}</p>
  </div>
}

const scopes = [
  ["Branch pilot", "Start with one queue", "Assign cases, record field visits and check confirmed receipts in one branch."],
  ["Regional", "Compare branches", "Track follow-ups, compare repayment sentiment and spot changes across cities."],
  ["Enterprise", "Review policy changes", "Inspect the audit trail and review proposed scoring changes across regions."],
]
export function DeploymentScope() {
  const [scope, select] = useState(0)
  return <div className="iq-scope">
    <div className="iq-options" role="group" aria-label="Deployment scope">
      {scopes.map(([title],i) => <button key={title} type="button" aria-pressed={scope===i} onClick={()=>select(i)}>{title}</button>)}
    </div>
    <div aria-live="polite"><p key={scope}><b>{scopes[scope][1]}</b>{scopes[scope][2]}</p></div>
  </div>
}

export function BriefLink({index}: {index:number}) {
  const [manual,setManual]=useState("")
  const [copied,setCopied]=useState(false)
  async function copy() {
    const url=new URL(location.href)
    url.searchParams.set("brief", String(index+1))
    url.hash=""
    try { await navigator.clipboard.writeText(url.href); setCopied(true) }
    catch { setManual(url.href) }
  }
  return <div className="iq-copy">
    <button type="button" onClick={copy}>{copied ? "Link copied" : "Copy link to brief"}</button>
    {manual && <input aria-label="Brief link" value={manual} readOnly onFocus={e=>e.target.select()}/>}
  </div>
}
