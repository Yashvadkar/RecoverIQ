/**
 * Mirrors key operational facts and guardrails from docs/SHUBHAM_BACKEND_CONTRACT.md.
 * Keeping these in one module allows rapid adjustments while the upstream backend evolves.
 */
export const BACKEND_CONTRACT_SPEC = {
  tagline: "One case. One trail. Full visibility.",
  demoDataset: {
    totalCases: 204,
    fieldCasesApprox: 60,
    cityCount: 6,
    stateCount: 3,
    citiesSummary: "Pune, Nagpur, Bengaluru, Mysuru, Ahmedabad & Surat",
  },
  contactRules: {
    permittedWindowIst: "08:00-19:00 IST",
    blockedWindowIst: "19:00-08:00 IST",
    dailyCapPerCase: 3,
    offlineSyncWindowHours: 72,
    maxOfflineBatchSize: 200,
    batchRpc: "sync_agent_batch",
  },
  channels: {
    activeDigitalNudges: "SMS & Email payment links",
    roadmapChannels: "WhatsApp roadmap",
    paymentConfirmation: "Razorpay webhook verified",
    receiptFormatExample: "RIQ-20261206-000001",
  },
  intelligence: {
    sentimentLanguages: ["en", "hi", "mr", "kn", "gu"] as const,
    sentimentMethodLabel: "keyword-based (5-language lexicon)",
    minBorrowersForAggregateSentiment: 3,
    auditVerifyRpc: "verify_audit_chain",
    speechEndpoint: "/api/notes/transcribe",
  },
} as const
