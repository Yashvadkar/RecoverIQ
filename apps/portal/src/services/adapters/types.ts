import type { Database } from "@shared/database.types"

export type AppRole = Database["public"]["Enums"]["user_role"]
export type CaseStatus = Database["public"]["Enums"]["case_status"]
export type CaseChannel = Database["public"]["Enums"]["case_channel"]

export interface AuthenticatedStaff {
  id: string
  email: string
  fullName: string
  role: AppRole
  branchId: string | null
  regionId: string | null
}

export interface CaseFilter {
  search?: string
  dpdBucket?: string
  channel?: CaseChannel | "all"
  status?: CaseStatus | "all"
}

export interface RiskReasonItem {
  factor: string
  impact: number
  detail: string
}

export interface CaseSummaryRow {
  id: string
  accountMasked: string
  status: CaseStatus
  channel: CaseChannel
  riskScore: number | null
  riskBand: Database["public"]["Enums"]["risk_band"] | null
  isDefault: boolean
  assignedAgentId: string | null
  branchId: string
  regionId: string
  overdueAmount: number
  missedEmis: number
  overdueSince: string
  contactAttempts: number
  dpd: number
  dpdBucket: string
  maskedName: string
  maskedPhone: string
  city: string
  state: string
  pincode: string
  amountRecovered?: number
  amountRemaining?: number
  preferredLanguage?: string
}

export interface BorrowerPiiRow {
  borrower_id: string
  full_name: string
  phone: string | null
  email: string | null
  address: string | null
  anonymised_at?: string | null
}

export interface LoanAccountRow {
  id: string
  account_number: string
  product: string
  emi_amount: number
  outstanding_amount: number
}

export interface CaseDetailBundle {
  summary: CaseSummaryRow
  reasons: RiskReasonItem[]
  modelVersion: string | null
  pii: BorrowerPiiRow | null
  loanAccount: LoanAccountRow | null
  visits: Array<Database["public"]["Tables"]["visits"]["Row"]>
  notes: Array<Database["public"]["Tables"]["borrower_notes"]["Row"]>
  ptps: Array<Database["public"]["Tables"]["promises_to_pay"]["Row"]>
  disputes: Array<Database["public"]["Tables"]["disputes"]["Row"]>
  payments: Array<Database["public"]["Tables"]["payments"]["Row"]>
  nudges: Array<Database["public"]["Tables"]["nudges"]["Row"]>
  events: Array<Database["public"]["Tables"]["case_events"]["Row"]>
}

export interface VisitCheckInInput {
  caseId: string
  lat?: number
  lng?: number
  accuracyM?: number | null
  branchLat?: number
  branchLng?: number
  outcome: string
}

export interface VisitSyncResult {
  id: string
  queued: boolean
  fallbackGpsUsed: boolean
  checkedInAt: string
}

export interface VisitSyncSummary {
  synced: number
  failedPermanent: number
  pending: number
}

export interface BorrowerNoteInput {
  caseId: string
  body: string
  language: string
  source: "typed" | "voice"
  sentiment?: -1 | 0 | 1
}

export interface PtpInput {
  caseId: string
  promisedDate: string
  promisedAmount: number
}

export interface DisputeInput {
  caseId: string
  reason: string
}

export interface PublicPaySummary {
  caseId: string
  accountMasked: string
  borrowerMaskedName: string
  city: string
  state: string
  overdueAmount: number
  overdueSince: string
  missedEmis: number
  status: CaseStatus
}

export interface PaymentReceipt {
  paymentId: string
  caseId: string
  gatewayOrderId: string
  gatewayPaymentId: string
  amount: number
  method: string
  confirmedAt: string
  caseStatus: CaseStatus
}

export interface WeightProposalPayload {
  dpd: number
  missedEmis: number
  overdueRatio: number
  brokenPtp: number
  sentiment: number
}

export interface WeightProposalRow {
  id: string
  currentWeights: WeightProposalPayload
  proposedWeights: WeightProposalPayload
  metrics: { precisionGainPct: number; falseEscalationDropPct: number; sampleSize: number }
  status: Database["public"]["Enums"]["proposal_status"]
  createdAt: string
  reviewedAt: string | null
}

export interface RegionalSentimentRow {
  state: string
  city: string
  totalNotes: number
  avgSentiment: number
  positiveCount: number
  negativeCount: number
  defaultRatePct: number
}

export interface BranchAgentSummary {
  agentId: string
  fullName: string
  homePincode: string
  recoveryScore: number
  activeCases: number
  maxActiveCases: number
  dpdBuckets: string[]
  iibfCertifiedDemo: boolean
}

export interface AuditLogSliceRow {
  id: number
  createdAt: string
  actorRole: string | null
  action: string
  entity: string
  entityId: string | null
  prevHash: string | null
  rowHash: string | null
  linkValid: boolean | null
  chainVersion?: number
}

export interface ConfigEntry {
  key: string
  value: unknown
  description: string | null
  updatedAt: string
}

export interface AuthAdapter {
  getSessionProfile(): Promise<AuthenticatedStaff | null>
  signInWithPassword(email: string, password: string): Promise<AuthenticatedStaff>
  signInDemoRole(role: AppRole): Promise<AuthenticatedStaff>
  signOut(): Promise<void>
}

export interface CasesAdapter {
  listCases(role: AppRole, filters?: CaseFilter): Promise<CaseSummaryRow[]>
  getCaseDetail(caseId: string, role: AppRole): Promise<CaseDetailBundle>
  subscribeCaseChanges(onChange: () => void): () => void
  assignCase(caseId: string, agentId: string | null, channel?: CaseChannel): Promise<void>
  escalateBrokenPtp(caseId: string, ptpId?: string): Promise<void>
  resolveDispute(caseId: string, disputeId: string, status: "under_review" | "resolved" | "rejected"): Promise<void>
  dispatchNudge(caseId: string, channel: "sms" | "whatsapp" | "email", overrideIsoTime?: string): Promise<{ blocked: boolean; reason?: string | null }>
}

export interface FieldAdapter {
  recordVisitCheckIn(input: VisitCheckInInput, userId: string): Promise<VisitSyncResult>
  syncOfflineVisits(userId: string): Promise<number>
  syncOfflineVisitsSummary(userId: string): Promise<VisitSyncSummary>
  addBorrowerNote(input: BorrowerNoteInput, userId: string): Promise<void>
  createPromiseToPay(input: PtpInput, userId: string): Promise<void>
  raiseDispute(input: DisputeInput, userId: string): Promise<void>
}

export interface GovernanceAdapter {
  fetchConfig(): Promise<ConfigEntry[]>
  updateConfig(key: string, value: unknown): Promise<ConfigEntry>
  fetchWeightProposals(): Promise<WeightProposalRow[]>
  reviewWeightProposal(proposalId: string, decision: "approved" | "rejected", note?: string): Promise<void>
  fetchAuditLogSlice(limit?: number): Promise<{ rows: AuditLogSliceRow[]; chainIntact: boolean; sliceCount: number }>
  verifyAuditChain?: () => Promise<{ ok: boolean; rowsTotal: number; brokenLinks: number; head: string | null }>
  fetchRegionalSentiment(): Promise<RegionalSentimentRow[]>
  fetchBranchOverview(): Promise<{
    agents: BranchAgentSummary[]
    openDisputes: Array<{ id: string; caseId: string; reason: string; status: string; createdAt: string }>
    brokenPtps: Array<{ id: string; caseId: string; promisedAmount: number; promisedDate: string; status: string }>
    recentNudges: Array<{ id: string; caseId: string; channel: string; status: string; blockedReason: string | null; createdAt: string }>
  }>
  submitIntakeBatch(rows: Array<Record<string, unknown>>): Promise<Record<string, unknown>>
}

export interface PayLinkAdapter {
  fetchPublicCaseSummary(caseId: string, token: string): Promise<PublicPaySummary>
  submitDemoPaymentConfirmation(
    caseId: string,
    token: string,
    amount: number,
    method: string,
    idempotencyKey?: string,
  ): Promise<PaymentReceipt>
  submitBorrowerPtp(caseId: string, token: string, promisedDate: string, promisedAmount: number): Promise<void>
  submitBorrowerHardship(caseId: string, token: string, reason: string): Promise<void>
}
