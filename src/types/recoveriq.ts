// Shared contract aligned with RecoverIQ_fix_batch1/packages/shared-types/src/index.ts
// and apps/web/src/services/recoveryCases.ts

export type UserRole = "AGENT" | "L2_MANAGER" | "L1_MANAGER" | "EXECUTIVE"

export type AccessScope =
  | "ASSIGNED_CASES"
  | "BRANCH"
  | "ORGANISATION"
  | "AGGREGATE_ONLY"

export type CaseStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "DISPUTED"
  | "RESOLVED"
  | "CLOSED"

export type PaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCESS"
  | "FAILED"
  | "REFUNDED"

export type PromiseStatus =
  | "ACTIVE"
  | "FULFILLED"
  | "PARTIALLY_FULFILLED"
  | "BROKEN"
  | "CANCELLED"

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"

export type RecoveryChannel =
  | "DIGITAL_SELF_CARE"
  | "CALL"
  | "FIELD_VISIT"
  | "MANAGER_REVIEW"

export type RiskFactorDirection =
  | "INCREASES_RISK"
  | "REDUCES_RISK"
  | "NEUTRAL"

export interface RiskFactor {
  code: string
  name: string
  description: string
  contributionPoints: number
  direction: RiskFactorDirection
}

export interface RiskAssessment {
  riskScore: number
  riskLevel: RiskLevel
  assessmentMethod: "RULE_BASED"
  modelVersion: string
  assessedAt: string
  factors: RiskFactor[]
  recommendedActions: string[]
  recommendedChannels: RecoveryChannel[]
}

export type RiskAvailabilityStatus =
  | "AVAILABLE"
  | "CONFIGURATION_ERROR"
  | "TEMPORARY_ERROR"

export type CurrencyAvailabilityStatus =
  | "AVAILABLE"
  | "PARTIAL"
  | "UNAVAILABLE"

export type CaseRiskStatus = "ASSESSED" | "INVALID_CASE_DATA" | "UNAVAILABLE"

export type CaseCurrencyStatus = "AVAILABLE" | "UNAVAILABLE"

export interface ApiResponse<T> {
  success: boolean
  data?: T
  message?: string
  error?: {
    code: string
    message: string
  }
}

export interface Pagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface RecoveryCase {
  id: string
  case_ref: string
  dpd: number
  missed_emi_count: number
  overdue_amount: number
  status: CaseStatus | string
  opened_at: string
  updated_at: string
}

export interface RecoveryCaseListItem extends RecoveryCase {
  loan_id?: string
  currency: string | null
  currencyStatus: CaseCurrencyStatus
  riskAssessment: RiskAssessment | null
  riskStatus: CaseRiskStatus
}

export type RecoveryCaseSort =
  | "DPD_DESC"
  | "DPD_ASC"
  | "UPDATED_DESC"
  | "OVERDUE_DESC"

export interface RecoveryCasesQuery {
  search: string
  status: string
  sort: RecoveryCaseSort
}

export interface RecoveryCasesData {
  cases: RecoveryCaseListItem[]
  pagination: Pagination
  warnings?: string[]
  availability?: {
    risk: RiskAvailabilityStatus
    currency: CurrencyAvailabilityStatus
  }
}

export interface RecoveryCaseBorrower {
  id: string
  borrower_ref: string
  full_name: string
  phone_e164: string | null
  email: string | null
  preferred_language: string
  status: string
  created_at: string
  updated_at: string
}

export interface RecoveryCaseLoan {
  id: string
  account_ref: string
  account_number_masked: string | null
  product_type: string
  currency: string
  sanctioned_amount: number
  outstanding_principal: number
  disbursement_date: string | null
  maturity_date: string | null
  status: string
}

export interface EmiRecord {
  id: string
  installment_number: number
  due_date: string
  due_amount: number
  principal_component: number
  interest_component: number
  paid_amount: number
  paid_at: string | null
  status: string
}

export interface PaymentOrder {
  id: string
  order_number: string
  provider: string
  amount: number
  currency: string
  status: string
  paid_at: string | null
  created_at: string
}

export interface PaymentTransaction {
  id: string
  order_id: string
  provider: string
  amount: number
  currency: string
  status: string
  payment_method: string | null
  captured_at: string | null
  created_at: string
}

export interface RecoveryCaseDetail {
  case: RecoveryCase & {
    org_id: string
    loan_id: string
    borrower_id: string
    resolved_at: string | null
    closed_at: string | null
    created_at: string
  }
  riskAssessment: RiskAssessment | null
  riskAssessmentWarning: string | null
  financialWarning: string | null
  borrower: RecoveryCaseBorrower | null
  loan: RecoveryCaseLoan | null
  emis: EmiRecord[]
  payments: {
    orders: PaymentOrder[]
    transactions: PaymentTransaction[]
  }
  activity: {
    callLogs: Array<Record<string, unknown>>
    visitLogs: Array<Record<string, unknown>>
    notes: Array<Record<string, unknown>>
    tasks: Array<Record<string, unknown>>
    promises: Array<Record<string, unknown>>
    disputes: Array<Record<string, unknown>>
    escalations: Array<Record<string, unknown>>
    contactAttempts: Array<Record<string, unknown>>
  }
}

export interface ContactAttemptInput {
  channel: "VOICE_CALL" | "SMS" | "WHATSAPP" | "EMAIL"
  attemptedAt: string
  outcome: "ANSWERED" | "UNANSWERED" | "BUSY" | "INVALID_NUMBER"
  remarks: string
  followUpRequired: boolean
}

export interface FollowUpInput {
  dueAt: string
  description: string
}

export interface RecoveryCaseFollowUp {
  id: string
  case_id: string
  case_ref: string | null
  dpd: number | null
  task_title: string
  task_description: string | null
  task_type: string
  priority: string
  task_status: string
  due_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface BorrowerInteraction {
  id: string
  channel: "CALL" | "SMS" | "EMAIL" | "OTHER"
  outcome:
    | "ANSWERED"
    | "NO_RESPONSE"
    | "PROMISE_TO_PAY"
    | "DISPUTE"
    | "ASSISTANCE_REQUESTED"
    | "OTHER"
  interaction_at: string
  notes: string
  next_action: string | null
  next_action_due_at: string | null
  agent_name: string
  agent_profile_id: string
  created_by_user_id: string
  created_at: string
}

export interface LogBorrowerInteractionInput {
  channel: BorrowerInteraction["channel"]
  outcome: BorrowerInteraction["outcome"]
  interactionAt?: string
  notes: string
  nextAction?: string | null
  nextActionDueAt?: string | null
}
