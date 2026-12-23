import RecoverIQLanding from "./components/RecoverIQLanding"
import { BACKEND_CONTRACT_SPEC } from "./config/contractSpec"
import { PORTAL_TARGETS } from "./config/portalTarget"

const pilotEndpoint = import.meta.env.VITE_PILOT_REQUEST_URL?.trim()
async function requestPilot(email: string) {
  const response = await fetch(pilotEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
    redirect: "error",
  })
  return response.ok && (await response.json()).ok === true
}

export default function App() {
  return (
    <RecoverIQLanding
      brand="RecoverIQ"
      onGetStarted={pilotEndpoint ? requestPilot : undefined}
      palette="teal"
      mergeHeroAndConsole
      portalUrl={PORTAL_TARGETS.baseUrl}
      fund={`Retail & MSME Portfolio · ${BACKEND_CONTRACT_SPEC.demoDataset.totalCases} Cases`}
      nav={{
        products: [
          { label: "Risk Scoring", text: "Deterministic & AI-assisted scoring with explainable reasons.", href: "#features" },
          { label: "Field & Digital", text: "GPS check-ins, Sarvam voice notes & capped SMS/Email PayLinks.", href: "#field" },
          ...(import.meta.env.DEV && import.meta.env.MODE === "paired" ? [
            { label: "Borrower portal demo", text: "View a sample account, receipts and support options.", href: PORTAL_TARGETS.baseUrl + "/p/demo" },
            { label: "Digital self-cure demo", text: "Preview payment, a promise to pay or hardship support.", href: "http://localhost:5174/pay/demo" },
          ] : []),
          { label: "Compliance & Audit", text: "08:00-19:00 IST contact rules & verify_audit_chain() proof.", href: "#coverage" },
        ],
        links: [
          { label: "Platform", href: "#pricing" },
          { label: "Architecture", href: "#resources" },
          { label: "FAQ", href: "#faq" },
        ],
        login: { label: "Staff Login", href: PORTAL_TARGETS.loginUrl },
        cta: { label: pilotEndpoint ? "Request Pilot" : "Pilot information", href: "#get-started" },
      }}
      hero={{
        title: "Prioritise risk. Track *recovery.*",
        text: "See which overdue loans need a visit, send payment links and track every action in one case record.",
        primary: { label: pilotEndpoint ? "Request pilot" : "Pilot information", href: "#get-started" },
        secondary: { label: PORTAL_TARGETS.payDemoLabel, href: PORTAL_TARGETS.payDemoHref },
      }}
      accounts={[
        { id: "field", name: "Field Recovery", kind: `High risk · ~${BACKEND_CONTRACT_SPEC.demoDataset.fieldCasesApprox} assigned cases`, balance: 28450000 },
        { id: "digital", name: "Digital Self-Cure", kind: "SMS and email payment links", balance: 19200000 },
        { id: "settled", name: "Settled & Confirmed", kind: "Verified gateway payments", balance: 14850000 },
      ]}
      activity={[
        { id: "r1", date: "Dec 06", text: `Payment webhook settled · ${BACKEND_CONTRACT_SPEC.channels.receiptFormatExample}`, account: "Digital Self-Cure", amount: 185000, status: "Settled" },
        { id: "r2", date: "Dec 06", text: "GPS field visit synced · Pune Shivajinagar", account: "Field Recovery", amount: 420000, status: "Settled" },
        { id: "r3", date: "Dec 05", text: "Broken Promise-to-Pay escalated to L2 Branch", account: "Field Recovery", amount: -310000, status: "Pending" },
        { id: "r4", date: "Dec 05", text: "Marathi voice note transcribed · Sarvam STT (PTP Dec 10)", account: "Field Recovery", amount: 95000, status: "Scheduled" },
        { id: "r5", date: "Dec 05", text: `Batch #Q5-204 deduplicated (${BACKEND_CONTRACT_SPEC.demoDataset.totalCases} demo cases)`, account: "Digital Self-Cure", amount: 1250000, status: "Settled" },
      ]}
      benefits={{
        label: "Why RecoverIQ",
        text: "From the first reminder to the final receipt, *RecoverIQ* keeps field agents, branch managers and borrowers working from the same case record.",
        stats: [
          { value: 1, label: "Shared case record per account (zero duplicates)" },
          { value: 204, label: `Seeded portfolio cases across ${BACKEND_CONTRACT_SPEC.demoDataset.cityCount} cities` },
          { value: 4, label: "Role-based views: Agent, L2, L1, Executive" },
        ],
      }}
      features={{
        label: "Core Pillars",
        items: [
          {
            title: "Risk-Based Prioritisation & Channel Decision",
            text: "Select a sample case to see how overdue days and missed EMIs affect its score. At 60 points, the demo switches from digital payment links to a local field agent.",
          },
          {
            title: "Field Enablement, GPS Check-In & Digital Self-Cure",
            text: "Tap Log borrower statement on the phone, choose a payment date and preview the GPS stamp. Field teams can work offline while lower-risk borrowers receive payment links by SMS or email.",
          },
          {
            title: "Manager, Executive & State Sentiment Visibility",
            text: "Switch between Channels and States to compare the same overdue portfolio. Managers can track local sentiment and missed promises while borrower details stay masked.",
          },
        ],
      }}
      coverage={{
        title: "Built for compliance, from branch pilot to *multi-region* rollout",
        limit: 100e6,
        perBank: 5e5,
        items: [
          { title: "Case Deduplication", text: "One shared record per account" },
          { title: "Offline Batch Sync", text: "72h window · up to 200 items" },
          { title: "IST Contact Rules", text: "Allowed 08:00-19:00 IST · 3/day cap" },
          { title: "Webhook Receipts", text: "Confirmed only via gateway" },
        ],
      }}
      pricing={{
        label: "Business Model",
        price: "B2B SaaS",
        unit: "Recovery-as-a-Platform for Banks & NBFCs",
        intro: "Tiered licensing & enterprise integrations with zero operational silos:",
        items: [
          "Least-privilege RBAC across Agent (/agent), Manager (/manager) & Executive (/executive)",
          "Payment links settled exclusively after verified Razorpay webhook confirmation",
          "L1/Executive risk weight learning loop (propose_risk_weights & review_weight_proposal)",
        ],
        addon: {
          title: "System Architecture: Split Vite Landing + Next.js Operations Portal · Supabase PostgreSQL 17",
          text: "Backed by Postgres 17 RLS, verify_audit_chain() hash-chained audit logs, Sarvam multilingual STT, and shared typed contracts across every recovery track.",
        },
        annual: 1800,
        note: "Designed by Team Aether (Shubham Honyalkar, Purab Bandathe, Kunal Jadhav, Yash Vadkar) for Quasar 5.0.",
      }}
      faq={{
        label: "FAQ",
        title: "Problem statement\n& *platform* details",
        contact: "team.aether@recoveriq.in",
        items: [
          {
            q: "How does RecoverIQ prevent duplicate cases or double payment posting?",
            a: "Every overdue account is deduplicated at intake into one canonical case record. Cases move to paid only after verified Razorpay payment webhook confirmation (SQLSTATE 23514 guard blocks client-side paid spoofing).",
          },
          {
            q: "How does Risk Scoring and the L1/Executive Learning Loop work?",
            a: "Each case receives an explainable 0-100 score and band with factor reasons. Once outcomes accumulate (10+ recovered and 10+ unrecovered), L1 and Executive leaders can propose and approve updated weights via propose_risk_weights().",
          },
          {
            q: "What happens when a field agent works with weak or no internet connectivity?",
            a: "Agents capture visits, call outcomes, voice clips, and promises locally in IndexedDB and replay up to 200 items atomically in recorded order via sync_agent_batch within the 72-hour compliance window.",
          },
          {
            q: "How do multilingual Voice Notes and City/State Sentiment work?",
            a: "Voice clips (up to 30s / 2MB) transcribe server-side via Sarvam STT with editable review in English, Hindi, Marathi, Kannada, and Gujarati. Server-computed keyword sentiment aggregates by city and state once at least 3 borrowers have notes.",
          },
          {
            q: "How are compliance, IST quiet hours, and customer privacy enforced?",
            a: "Database constraints block calls and visits outside 08:00-19:00 IST and enforce the daily per-case contact cap. PII is isolated in borrower_pii for Agents & L2 Managers only, while L1 & Executive read masked views and verify_audit_chain().",
          },
          {
            q: "What digital channels and retention safeguards are included?",
            a: "Automated scheduled SMS and email payment links respect quiet hours, frequency caps, opt-out consent, and open disputes (WhatsApp is on the roadmap). Retention policies anonymise closed borrower PII automatically.",
          },
        ],
      }}
      cta={{
        title: "One case. One trail.\n*Full* visibility.",
        text: `From a single branch pilot across ${BACKEND_CONTRACT_SPEC.demoDataset.cityCount} demo cities to multi-region NBFC scale.`,
        button: "Request pilot",
        secondary: { label: "View architecture", href: "#resources" },
      }}
      operating={{
        title: "Modular, auditable\n*shared-record* stack",
        text: "Supabase PostgreSQL 17 RLS, Sarvam STT, Razorpay webhooks, and verify_audit_chain() SHA-256 audit governance.",
        link: { label: "Explore system & market landscape", href: "#resources" },
      }}
      resources={{
        title: "*Team Aether* · Quasar 5.0\nArchitecture, Market & Impact",
        items: [
          { title: "One shared case record across Borrower, Agent, Manager & Exec", tag: "Core Architecture", art: "dashboard" },
          { title: "City & State Repayment Sentiment Index (Positive vs Negative)", tag: "Analytics", art: "report" },
          { title: "Competitive Edge vs Legacy Point Solutions & Manual Spreadsheets", tag: "Market Landscape", art: "line" },
          { title: "Social, Governance & Paperless Environmental Impact", tag: "Impact & ESG", art: "multi" },
        ],
      }}
      footer={{
        columns: [
          {
            title: "Platform",
            links: [
              { label: "Staff Portal", href: PORTAL_TARGETS.loginUrl },
              { label: PORTAL_TARGETS.payDemoLabel, href: PORTAL_TARGETS.payDemoHref },
              { label: "Core Pillars", href: "#features" },
              { label: "Compliance Scale", href: "#coverage" },
            ],
          },
          {
            title: "Roles",
            links: [
              { label: "Field Agent App", href: PORTAL_TARGETS.agentUrl },
              { label: "L2 Branch Manager", href: PORTAL_TARGETS.branchManagerUrl },
              { label: "L1 Regional Head", href: PORTAL_TARGETS.regionManagerUrl },
              { label: "Executive Audit", href: PORTAL_TARGETS.executiveUrl },
            ],
          },
          {
            title: "Team Aether",
            links: [
              { label: "Shubham Honyalkar", href: "#resources" },
              { label: "Purab Bandathe", href: "#resources" },
              { label: "Kunal Jadhav", href: "#resources" },
              { label: "Yash Vadkar", href: "#resources" },
            ],
          },
          {
            title: "Quasar 5.0",
            links: [
              { label: "PS-001 · FinTech", href: "#faq" },
              { label: "VPPCOE & VA", href: "#resources" },
              { label: "Business Model", href: "#pricing" },
            ],
          },
        ],
        legal: `RecoverIQ — Built by Team Aether for Quasar 5.0 Hackathon (VPPCOE & VA). Showcases ${BACKEND_CONTRACT_SPEC.demoDataset.totalCases} simulated cases across ${BACKEND_CONTRACT_SPEC.demoDataset.citiesSummary}; staff operations run in the linked RecoverIQ Operations Portal.`,
      }}
    />
  )
}
