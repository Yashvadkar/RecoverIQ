import RecoverIQLanding from "./components/RecoverIQLanding"

const PORTAL_URL = import.meta.env.VITE_PORTAL_URL || "http://localhost:5174"

export default function App() {
  return (
    <RecoverIQLanding
      brand="RecoverIQ"
      palette="teal"
      portalUrl={PORTAL_URL}
      fund="Retail & MSME Overdue Portfolio · PS-001"
      nav={{
        products: [
          { label: "Risk Scoring", text: "AI & rule-based priority scoring with explainable reasons.", href: "#features" },
          { label: "Field & Digital", text: "GPS-stamped agent worklists & capped WhatsApp/SMS self-cure.", href: "#features" },
          { label: "Compliance & Audit", text: "Quiet hours, fair-practice rules & gateway-confirmed posting.", href: "#coverage" },
        ],
        links: [
          { label: "Platform", href: "#pricing" },
          { label: "Architecture", href: "#resources" },
          { label: "FAQ", href: "#faq" },
        ],
        login: { label: "Staff Login", href: `${PORTAL_URL}/login` },
        cta: { label: "Request Pilot", href: "#get-started" },
      }}
      hero={{
        title: "Every overdue case,\n*one* intelligent trail",
        text: "RecoverIQ converts overdue-account data and field activity into AI-prioritized risk queues, coordinated field & digital self-cure actions, and auditable recovery for Banks and NBFCs.",
        primary: { label: "Request pilot", href: "#get-started" },
        secondary: { label: "Borrower Pay Demo", href: `${PORTAL_URL}/pay/demo` },
      }}
      accounts={[
        { id: "field", name: "Field Recovery", kind: "High-Risk · DPD 60+ · Pin-code routed", balance: 28450000 },
        { id: "digital", name: "Digital Self-Cure", kind: "Low/Med-Risk · WhatsApp, SMS & Email", balance: 19200000 },
        { id: "settled", name: "Settled & Confirmed", kind: "Gateway-verified · Zero duplicate posting", balance: 14850000 },
      ]}
      activity={[
        { id: "r1", date: "Nov 28", text: "Gateway PayLink settled · Case #RIQ-4092", account: "Digital Self-Cure", amount: 185000, status: "Settled" },
        { id: "r2", date: "Nov 28", text: "GPS field visit check-in · Pune Shivajinagar", account: "Field Recovery", amount: 420000, status: "Settled" },
        { id: "r3", date: "Nov 27", text: "Broken Promise-to-Pay escalated to L2 Branch", account: "Field Recovery", amount: -310000, status: "Pending" },
        { id: "r4", date: "Nov 27", text: "Marathi voice note transcribed · PTP Dec 2", account: "Field Recovery", amount: 95000, status: "Scheduled" },
        { id: "r5", date: "Nov 26", text: "Batch #Q5-204 deduplicated (1,240 accounts)", account: "Digital Self-Cure", amount: 1250000, status: "Settled" },
      ]}
      benefits={{
        label: "Why RecoverIQ",
        text: "Lenders shouldn't chase overdue accounts with disconnected spreadsheets. *RecoverIQ* unifies risk scoring, field enablement, digital self-cure and compliance into one shared case record.",
        stats: [
          { value: 1, label: "Shared case record per account (zero duplicates)" },
          { value: 100, suffix: "%", label: "Gateway-confirmed payment posting" },
          { value: 4, label: "Role-based views: Agent, L2, L1, Executive" },
        ],
      }}
      features={{
        label: "Core Pillars",
        items: [
          {
            title: "Risk-Based Prioritisation & Channel Decision",
            text: "Ingests overdue accounts with zero duplicates, calculates an explainable dynamic risk score with reasons, and automatically routes high-risk cases to pin-code field agents while low-risk cases enter digital self-cure.",
          },
          {
            title: "Field Enablement, GPS Check-In & Digital Self-Cure",
            text: "Equips agents with an offline-capable mobile worklist, GPS & time-stamped visit check-ins, and multilingual speech-to-text borrower note capture—while frequency-capped SMS, WhatsApp, and email payment links resolve lower-risk cases without a visit.",
          },
          {
            title: "Manager, Executive & State Sentiment Visibility",
            text: "Delivers role-restricted live dashboards (Agent, Level-1/2 Manager, Executive) with masked customer PII, city and state-level repayment sentiment, Promise-to-Pay escalation, and an immutable compliance audit trail.",
          },
        ],
      }}
      coverage={{
        title: "Built for compliance, from branch pilot to *multi-region* rollout",
        limit: 100e6,
        perBank: 5e5,
        items: [
          { title: "Case Deduplication", text: "One shared record per account" },
          { title: "GPS & Offline Sync", text: "Weak-signal safe check-ins" },
          { title: "Quiet Hours & Caps", text: "19:00-08:00 IST enforced" },
          { title: "Default Rules", text: "Configurable missed-EMI flags" },
        ],
      }}
      pricing={{
        label: "Business Model",
        price: "B2B SaaS",
        unit: "Recovery-as-a-Platform for Banks & NBFCs",
        intro: "Tiered licensing & enterprise integrations with zero operational silos:",
        items: [
          "Least-privilege RBAC across Agent, L2 Manager, L1 Manager & Executive views",
          "On-spot capture & payment links marked paid only after gateway confirmation",
          "Explainable AI learning loop feeding outcomes back into next-best actions",
        ],
        addon: {
          title: "System Architecture: React + Vite + TS · Supabase PostgreSQL + Edge Functions",
          text: "Built on a modular dual-app architecture with Postgres 17 RLS, hash-chained audit logs, and shared TypeScript contracts across every recovery track.",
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
            a: "Every overdue account is deduplicated at intake into a single shared case record belonging to the portfolio, not a device or agent. A case is marked paid only after the payment gateway confirms the transaction.",
          },
          {
            q: "How does Risk Scoring and Channel Decision work?",
            a: "Each case receives a dynamic score with human-readable reasons using AI or configurable rule-based logic. High-risk cases are allocated to field agents by pin code and DPD bucket, while low-risk cases go to automated digital self-cure.",
          },
          {
            q: "What happens when a field agent has weak or no internet connectivity?",
            a: "The mobile-first agent worklist caches case history, call/visit logs, GPS check-ins, and borrower statements locally in IndexedDB and syncs safely when connectivity returns.",
          },
          {
            q: "How does multilingual Borrower Note Capture and City/State Sentiment work?",
            a: "Agents record the borrower's actual reason for non-payment and promised date by typing or voice using multilingual speech-to-text, saved with a timestamp. Sentiment is aggregated by individual, city, and state to show regional repayment mood.",
          },
          {
            q: "How are compliance, quiet hours, and customer privacy enforced?",
            a: "Every action is logged in a SHA-256 hash-chained audit trail. Digital nudges enforce frequency caps and RBI 19:00-08:00 IST quiet hours, and RLS policies mask sensitive customer PII for L1 managers and executives.",
          },
          {
            q: "How does RecoverIQ compare to Credgenics, DPDzero, or Nucleus Software?",
            a: "RecoverIQ unites shared case context, connected role-based workflows, and borrower self-service into one transparent, responsible recovery experience—combining field GPS/voice enablement with digital self-cure.",
          },
        ],
      }}
      cta={{
        title: "Ready to unify your\n*recovery* operations?",
        text: "One case. One trail. Full visibility—from a single branch pilot to multi-region NBFC scale.",
        button: "Request pilot",
        secondary: { label: "View architecture", href: "#resources" },
      }}
      operating={{
        title: "Modular, auditable\n*shared-record* stack",
        text: "React + TypeScript + Vite apps backed by Supabase PostgreSQL 17 RLS, immutable SHA-256 audit chains, and shared TypeScript contracts across every recovery track.",
        link: { label: "Explore system & market landscape", href: "#resources" },
      }}
      resources={{
        title: "*Team Aether* · Quasar 5.0\nArchitecture, Market & Impact",
        items: [
          { title: "One shared case record across Borrower, Agent, Manager & Exec", tag: "Core Architecture", art: "dashboard" },
          { title: "City & State Repayment Sentiment Index (Positive vs Negative)", tag: "Analytics", art: "report" },
          { title: "Competitive Edge vs Credgenics, DPDzero & Nucleus Software", tag: "Market Landscape", art: "line" },
          { title: "Social, Governance & Paperless Environmental Impact", tag: "Impact & ESG", art: "multi" },
        ],
      }}
      footer={{
        columns: [
          {
            title: "Platform",
            links: [
              { label: "Staff Portal", href: `${PORTAL_URL}/login` },
              { label: "Borrower Pay Demo", href: `${PORTAL_URL}/pay/demo` },
              { label: "Core Pillars", href: "#features" },
              { label: "Compliance Scale", href: "#coverage" },
            ],
          },
          {
            title: "Roles",
            links: [
              { label: "Field Agent App", href: `${PORTAL_URL}/login` },
              { label: "L2 Branch Manager", href: `${PORTAL_URL}/login` },
              { label: "L1 Regional Head", href: `${PORTAL_URL}/login` },
              { label: "Executive Audit", href: `${PORTAL_URL}/login` },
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
        legal: "RecoverIQ — Built by Team Aether for Quasar 5.0 Hackathon (Vasantdada Patil Pratishthan's College of Engineering & Visual Arts). Public showcase uses simulated portfolio metrics; staff operations run in the RecoverIQ Portal.",
      }}
    />
  )
}
