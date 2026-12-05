import type {
  ApiResponse,
  BorrowerInteraction,
  ContactAttemptInput,
  FollowUpInput,
  LogBorrowerInteractionInput,
  RecoveryCaseDetail,
  RecoveryCaseFollowUp,
  RecoveryCasesData,
  RecoveryCasesQuery,
  RiskAssessment,
  UserRole,
} from "../types/recoveriq"

export interface BackendConnectionConfig {
  baseUrl: string
  orgId: string
  token: string
  role: UserRole
  mode: "auto" | "sandbox"
}

const hasExplicitBackendEnv = Boolean(
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_AUTH_TOKEN
)

export const DEFAULT_CONNECTION: BackendConnectionConfig = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  orgId: import.meta.env.VITE_ORG_ID || "11111111-1111-4111-8111-111111111111",
  token: import.meta.env.VITE_AUTH_TOKEN || "",
  role: "AGENT",
  mode: hasExplicitBackendEnv ? "auto" : "sandbox",
}

const STORAGE_KEY = "recoveriq_backend_config_v1"

export function loadConnectionConfig(): BackendConnectionConfig {
  if (typeof window === "undefined") return DEFAULT_CONNECTION
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_CONNECTION
    const parsed = JSON.parse(raw) as Partial<BackendConnectionConfig>
    return {
      ...DEFAULT_CONNECTION,
      ...parsed,
      baseUrl: parsed.baseUrl?.trim() || DEFAULT_CONNECTION.baseUrl,
      orgId: parsed.orgId?.trim() || DEFAULT_CONNECTION.orgId,
    }
  } catch {
    return DEFAULT_CONNECTION
  }
}

export function saveConnectionConfig(cfg: BackendConnectionConfig) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg))
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

/**
 * Sandbox mirror matching the exact RecoverIQ_fix_batch1 Express contract
 * (`packages/shared-types/src/index.ts`, `apps/api/src/routes/recoveryCases.ts`).
 */
const SANDBOX_CASES: RecoveryCaseDetail[] = [
  {
    case: {
      id: "10000000-0000-4000-8000-000000000101",
      org_id: "11111111-1111-4111-8111-111111111111",
      loan_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      borrower_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      case_ref: "RIQ-4092",
      dpd: 78,
      missed_emi_count: 3,
      overdue_amount: 420000,
      status: "IN_PROGRESS",
      opened_at: "2026-09-12T09:30:00Z",
      resolved_at: null,
      closed_at: null,
      created_at: "2026-09-12T09:30:00Z",
      updated_at: "2026-11-28T10:15:00Z",
    },
    riskAssessment: {
      riskScore: 79,
      riskLevel: "HIGH",
      assessmentMethod: "RULE_BASED",
      modelVersion: "rules-v1",
      assessedAt: "2026-11-28T10:15:00Z",
      factors: [
        { code: "DPD_BAND", name: "Days past due (78 DPD)", description: "Account is in the 61–90 DPD delinquency bucket.", contributionPoints: 34, direction: "INCREASES_RISK" },
        { code: "MISSED_EMIS", name: "3 consecutive missed EMIs", description: "Crossed configurable default classification threshold.", contributionPoints: 24, direction: "INCREASES_RISK" },
        { code: "BROKEN_PTP", name: "Broken Promise-to-Pay", description: "Prior commitment for Nov 20 remained unpaid.", contributionPoints: 21, direction: "INCREASES_RISK" },
      ],
      recommendedActions: [
        "Dispatch pin-code field agent (Zone 4 · Mumbai) for verified visit",
        "Capture borrower statement & updated repayment commitment",
      ],
      recommendedChannels: ["FIELD_VISIT", "CALL"],
    },
    riskAssessmentWarning: null,
    financialWarning: null,
    borrower: {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      borrower_ref: "BRW-8821",
      full_name: "Rajesh Kulkarni",
      phone_e164: "+919820411290",
      email: "rajesh.kulkarni@example.in",
      preferred_language: "Marathi",
      status: "ACTIVE",
      created_at: "2025-01-10T00:00:00Z",
      updated_at: "2026-11-28T10:15:00Z",
    },
    loan: {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      account_ref: "LN-MSME-9042",
      account_number_masked: "•••• •••• 9042",
      product_type: "MSME Working Capital",
      currency: "INR",
      sanctioned_amount: 1500000,
      outstanding_principal: 1120000,
      disbursement_date: "2025-01-15",
      maturity_date: "2028-01-15",
      status: "OVERDUE",
    },
    emis: [
      { id: "e1", installment_number: 18, due_date: "2026-09-10", due_amount: 140000, principal_component: 112000, interest_component: 28000, paid_amount: 0, paid_at: null, status: "OVERDUE" },
      { id: "e2", installment_number: 19, due_date: "2026-10-10", due_amount: 140000, principal_component: 113500, interest_component: 26500, paid_amount: 0, paid_at: null, status: "OVERDUE" },
      { id: "e3", installment_number: 20, due_date: "2026-11-10", due_amount: 140000, principal_component: 115000, interest_component: 25000, paid_amount: 0, paid_at: null, status: "OVERDUE" },
    ],
    payments: {
      orders: [
        { id: "po1", order_number: "ORD-RIQ-20261124", provider: "Razorpay", amount: 140000, currency: "INR", status: "PENDING", paid_at: null, created_at: "2026-11-24T11:00:00Z" },
      ],
      transactions: [],
    },
    activity: {
      callLogs: [{ id: "cl1", call_direction: "OUTBOUND", call_outcome: "ANSWERED", call_started_at: "2026-11-26T14:20:00Z", follow_up_required: true }],
      visitLogs: [{ id: "vl1", visit_status: "COMPLETED", visit_outcome: "GPS check-in 19.07°N, 72.87°E", scheduled_at: "2026-11-28T11:00:00Z", created_at: "2026-11-28T11:18:00Z" }],
      notes: [{ id: "n1", note_type: "GENERAL", visibility: "INTERNAL", source_type: "VOICE_MARATHI", note_content: "Borrower confirmed seasonal receivable clears on Dec 2; requested WhatsApp link.", created_at: "2026-11-28T11:20:00Z" }],
      tasks: [{ id: "t1", task_title: "Agent follow-up", task_description: "Verify PTP settlement via gateway before 5 PM", task_type: "FOLLOW_UP", priority: "HIGH", task_status: "PENDING", due_at: "2026-12-02T12:00:00Z", created_at: "2026-11-28T11:22:00Z" }],
      promises: [{ id: "p1", promised_amount: 140000, currency: "INR", promised_payment_date: "2026-12-02", status: "ACTIVE", recorded_at: "2026-11-28T11:20:00Z" }],
      disputes: [],
      escalations: [],
      contactAttempts: [{ id: "ca1", channel: "VOICE_CALL", direction: "OUTBOUND", compliance_decision: "ALLOWED", attempt_status: "DELIVERED", decision_reason: "Outcome: ANSWERED. Spoken in Marathi within 08:00–19:00 IST window.", attempted_at: "2026-11-26T14:20:00Z", created_at: "2026-11-26T14:20:00Z" }],
    },
  },
  {
    case: {
      id: "10000000-0000-4000-8000-000000000102",
      org_id: "11111111-1111-4111-8111-111111111111",
      loan_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      borrower_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      case_ref: "RIQ-4108",
      dpd: 18,
      missed_emi_count: 1,
      overdue_amount: 48500,
      status: "OPEN",
      opened_at: "2026-11-10T08:00:00Z",
      resolved_at: null,
      closed_at: null,
      created_at: "2026-11-10T08:00:00Z",
      updated_at: "2026-11-28T09:05:00Z",
    },
    riskAssessment: {
      riskScore: 24,
      riskLevel: "LOW",
      assessmentMethod: "RULE_BASED",
      modelVersion: "rules-v1",
      assessedAt: "2026-11-28T09:05:00Z",
      factors: [
        { code: "DPD_BAND", name: "Early delinquency (18 DPD)", description: "First missed installment under 30 DPD.", contributionPoints: 14, direction: "INCREASES_RISK" },
        { code: "DIGITAL_ENGAGED", name: "Opened payment link", description: "Borrower viewed WhatsApp nudge within 2 hours.", contributionPoints: -6, direction: "REDUCES_RISK" },
      ],
      recommendedActions: [
        "Keep on automated digital self-cure track",
        "Enforce frequency cap (max 1 reminder per 48h)",
      ],
      recommendedChannels: ["DIGITAL_SELF_CARE"],
    },
    riskAssessmentWarning: null,
    financialWarning: null,
    borrower: {
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      borrower_ref: "BRW-9104",
      full_name: "Ananya Deshmukh",
      phone_e164: "+919819220418",
      email: "ananya.d@example.in",
      preferred_language: "English",
      status: "ACTIVE",
      created_at: "2025-06-20T00:00:00Z",
      updated_at: "2026-11-28T09:05:00Z",
    },
    loan: {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      account_ref: "LN-CONS-3318",
      account_number_masked: "•••• •••• 3318",
      product_type: "Consumer Personal Loan",
      currency: "INR",
      sanctioned_amount: 500000,
      outstanding_principal: 312000,
      disbursement_date: "2025-07-01",
      maturity_date: "2027-07-01",
      status: "OVERDUE",
    },
    emis: [
      { id: "e4", installment_number: 16, due_date: "2026-11-10", due_amount: 48500, principal_component: 41200, interest_component: 7300, paid_amount: 0, paid_at: null, status: "OVERDUE" },
    ],
    payments: { orders: [], transactions: [] },
    activity: {
      callLogs: [],
      visitLogs: [],
      notes: [],
      tasks: [{ id: "t2", task_title: "Digital self-cure check", task_description: "Confirm PayLink conversion before escalating to call queue", task_type: "FOLLOW_UP", priority: "MEDIUM", task_status: "PENDING", due_at: "2026-11-30T15:00:00Z", created_at: "2026-11-27T10:00:00Z" }],
      promises: [],
      disputes: [],
      escalations: [],
      contactAttempts: [{ id: "ca2", channel: "WHATSAPP", direction: "OUTBOUND", compliance_decision: "ALLOWED", attempt_status: "DELIVERED", decision_reason: "Outcome: ANSWERED. Frequency cap & quiet hours verified.", attempted_at: "2026-11-27T10:30:00Z", created_at: "2026-11-27T10:30:00Z" }],
    },
  },
  {
    case: {
      id: "10000000-0000-4000-8000-000000000103",
      org_id: "11111111-1111-4111-8111-111111111111",
      loan_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      borrower_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      case_ref: "RIQ-3984",
      dpd: 104,
      missed_emi_count: 4,
      overdue_amount: 685000,
      status: "DISPUTED",
      opened_at: "2026-08-15T11:00:00Z",
      resolved_at: null,
      closed_at: null,
      created_at: "2026-08-15T11:00:00Z",
      updated_at: "2026-11-27T17:45:00Z",
    },
    riskAssessment: {
      riskScore: 91,
      riskLevel: "CRITICAL",
      assessmentMethod: "RULE_BASED",
      modelVersion: "rules-v1",
      assessedAt: "2026-11-27T17:45:00Z",
      factors: [
        { code: "DPD_CRITICAL", name: "Severe delinquency (104 DPD)", description: "Exceeded 90+ DPD threshold.", contributionPoints: 45, direction: "INCREASES_RISK" },
        { code: "ACTIVE_DISPUTE", name: "Open EMI fee dispute", description: "Borrower flagged duplicate late-fee debit; routed to L1 Manager.", contributionPoints: 24, direction: "INCREASES_RISK" },
      ],
      recommendedActions: [
        "Escalate to Level-1 Manager for fee dispute resolution",
        "Pause automated digital nudges until dispute closes",
      ],
      recommendedChannels: ["MANAGER_REVIEW", "FIELD_VISIT"],
    },
    riskAssessmentWarning: null,
    financialWarning: null,
    borrower: {
      id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      borrower_ref: "BRW-7740",
      full_name: "Vikramjit Singh",
      phone_e164: "+919811054321",
      email: "vikram.s@example.in",
      preferred_language: "Hindi",
      status: "ACTIVE",
      created_at: "2024-11-05T00:00:00Z",
      updated_at: "2026-11-27T17:45:00Z",
    },
    loan: {
      id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      account_ref: "LN-AUTO-7712",
      account_number_masked: "•••• •••• 7712",
      product_type: "Commercial Vehicle Loan",
      currency: "INR",
      sanctioned_amount: 2400000,
      outstanding_principal: 1840000,
      disbursement_date: "2024-11-10",
      maturity_date: "2028-11-10",
      status: "OVERDUE",
    },
    emis: [
      { id: "e5", installment_number: 22, due_date: "2026-08-15", due_amount: 171250, principal_component: 138000, interest_component: 33250, paid_amount: 0, paid_at: null, status: "OVERDUE" },
    ],
    payments: {
      orders: [
        { id: "po2", order_number: "ORD-RIQ-20261012", provider: "UPI Gateway", amount: 171250, currency: "INR", status: "SUCCESS", paid_at: "2026-10-12T16:10:00Z", created_at: "2026-10-12T16:08:00Z" },
      ],
      transactions: [
        { id: "pt1", order_id: "po2", provider: "UPI Gateway", amount: 171250, currency: "INR", status: "SUCCESS", payment_method: "UPI", captured_at: "2026-10-12T16:10:00Z", created_at: "2026-10-12T16:10:00Z" },
      ],
    },
    activity: {
      callLogs: [],
      visitLogs: [],
      notes: [{ id: "n2", note_type: "GENERAL", visibility: "MANAGER_ONLY", source_type: "MANUAL", note_content: "Dispute ticket raised for Oct penalty waiver review.", created_at: "2026-11-27T17:45:00Z" }],
      tasks: [],
      promises: [],
      disputes: [{ id: "d1", dispute_reference: "DSP-209", dispute_category: "PENALTY_WAIVER", status: "OPEN", raised_at: "2026-11-25T12:00:00Z" }],
      escalations: [{ id: "esc1", escalation_reference: "ESC-441", escalation_type: "DISPUTE_REVIEW", priority: "HIGH", status: "OPEN", created_at: "2026-11-25T12:05:00Z" }],
      contactAttempts: [],
    },
  },
  {
    case: {
      id: "10000000-0000-4000-8000-000000000104",
      org_id: "11111111-1111-4111-8111-111111111111",
      loan_id: "99999999-9999-4999-8999-999999999999",
      borrower_id: "88888888-8888-4888-8888-888888888888",
      case_ref: "RIQ-4120",
      dpd: 0,
      missed_emi_count: 0,
      overdue_amount: 0,
      status: "RESOLVED",
      opened_at: "2026-11-02T09:00:00Z",
      resolved_at: "2026-11-28T13:20:00Z",
      closed_at: null,
      created_at: "2026-11-02T09:00:00Z",
      updated_at: "2026-11-28T13:20:00Z",
    },
    riskAssessment: {
      riskScore: 0,
      riskLevel: "LOW",
      assessmentMethod: "RULE_BASED",
      modelVersion: "rules-v1",
      assessedAt: "2026-11-28T13:20:00Z",
      factors: [
        { code: "SETTLED", name: "Gateway payment confirmed", description: "Full overdue amount confirmed via payment gateway; zero duplicate posting.", contributionPoints: -20, direction: "REDUCES_RISK" },
      ],
      recommendedActions: ["Archive audit trail after retention window"],
      recommendedChannels: ["DIGITAL_SELF_CARE"],
    },
    riskAssessmentWarning: null,
    financialWarning: null,
    borrower: {
      id: "88888888-8888-4888-8888-888888888888",
      borrower_ref: "BRW-6651",
      full_name: "Meera Nair",
      phone_e164: "+919845011223",
      email: "meera.nair@example.in",
      preferred_language: "Malayalam",
      status: "ACTIVE",
      created_at: "2025-03-01T00:00:00Z",
      updated_at: "2026-11-28T13:20:00Z",
    },
    loan: {
      id: "99999999-9999-4999-8999-999999999999",
      account_ref: "LN-HOME-1182",
      account_number_masked: "•••• •••• 1182",
      product_type: "Home Equity Line",
      currency: "INR",
      sanctioned_amount: 3500000,
      outstanding_principal: 2910000,
      disbursement_date: "2025-03-10",
      maturity_date: "2035-03-10",
      status: "CURRENT",
    },
    emis: [],
    payments: {
      orders: [
        { id: "po3", order_number: "ORD-RIQ-20261128", provider: "Razorpay", amount: 185000, currency: "INR", status: "SUCCESS", paid_at: "2026-11-28T13:18:00Z", created_at: "2026-11-28T13:15:00Z" },
      ],
      transactions: [
        { id: "pt2", order_id: "po3", provider: "Razorpay", amount: 185000, currency: "INR", status: "SUCCESS", payment_method: "UPI_AUTOPAY", captured_at: "2026-11-28T13:18:00Z", created_at: "2026-11-28T13:18:00Z" },
      ],
    },
    activity: {
      callLogs: [],
      visitLogs: [],
      notes: [{ id: "n3", note_type: "GENERAL", visibility: "BORROWER_VISIBLE", source_type: "GATEWAY", note_content: "Digital self-cure payment link settled and reconciled.", created_at: "2026-11-28T13:20:00Z" }],
      tasks: [],
      promises: [{ id: "p2", promised_amount: 185000, currency: "INR", promised_payment_date: "2026-11-28", status: "FULFILLED", recorded_at: "2026-11-26T10:00:00Z" }],
      disputes: [],
      escalations: [],
      contactAttempts: [],
    },
  },
]

const SANDBOX_INTERACTIONS: Record<string, BorrowerInteraction[]> = {
  "10000000-0000-4000-8000-000000000101": [
    {
      id: "int-1",
      channel: "CALL",
      outcome: "PROMISE_TO_PAY",
      interaction_at: "2026-11-26T14:20:00Z",
      notes: "Confirmed partial settlement by Dec 2 after invoice payout.",
      next_action: "Send WhatsApp PayLink at 10 AM IST",
      next_action_due_at: "2026-12-02T10:00:00Z",
      agent_name: "S. Honyalkar",
      agent_profile_id: "ap-1",
      created_by_user_id: "u-1",
      created_at: "2026-11-26T14:22:00Z",
    },
  ],
}

export type BackendResult<T> = {
  response: ApiResponse<T>
  source: "live" | "sandbox"
}

async function callBackend<T>(
  path: string,
  cfg: BackendConnectionConfig,
  init: RequestInit = {}
): Promise<ApiResponse<T> | null> {
  if (cfg.mode === "sandbox") return null
  const base = cfg.baseUrl.replace(/\/+$/, "")
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(cfg.orgId ? { "X-Organization-Id": cfg.orgId } : {}),
    ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}),
    ...((init.headers as Record<string, string>) || {}),
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 2500)
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    })
    const contentType = res.headers.get("content-type") || ""
    if (!contentType.includes("application/json")) {
      return null
    }
    const json = (await res.json()) as ApiResponse<T>
    if (!res.ok) {
      // Surface real business/validation errors from a running Express API (400/403/404/409/422)
      if (json && json.error) return json
      return null
    }
    return json
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

function maskDetailForRole(detail: RecoveryCaseDetail, role: UserRole): RecoveryCaseDetail {
  if (role === "EXECUTIVE") {
    // EXECUTIVE has AGGREGATE_ONLY scope: mask borrower PII & manager-only internal notes
    return {
      ...detail,
      borrower: detail.borrower
        ? {
            ...detail.borrower,
            full_name: "Masked (Executive Aggregate View)",
            phone_e164: null,
            email: null,
          }
        : null,
      activity: {
        ...detail.activity,
        notes: detail.activity.notes.filter((n) => n.visibility !== "MANAGER_ONLY"),
      },
    }
  }
  const isManager = role === "L1_MANAGER" || role === "L2_MANAGER"
  return {
    ...detail,
    activity: {
      ...detail.activity,
      notes: detail.activity.notes.filter(
        (n) =>
          n.visibility === "INTERNAL" ||
          n.visibility === "BORROWER_VISIBLE" ||
          (n.visibility === "MANAGER_ONLY" && isManager)
      ),
    },
  }
}

export async function fetchRecoveryCases(
  page = 1,
  limit = 20,
  query: RecoveryCasesQuery,
  cfg: BackendConnectionConfig
): Promise<BackendResult<RecoveryCasesData>> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (query.search.trim()) params.set("search", query.search.trim())
  if (query.status && query.status !== "ALL") params.set("status", query.status)
  params.set("sort", query.sort)

  const live = await callBackend<RecoveryCasesData>(`/recovery-cases?${params.toString()}`, cfg)
  if (live) return { response: live, source: "live" }

  const search = query.search.trim().toLowerCase()
  const filtered = SANDBOX_CASES.filter((entry) => {
    const matchesSearch = !search || entry.case.case_ref.toLowerCase().includes(search)
    const matchesStatus = !query.status || query.status === "ALL" || entry.case.status === query.status
    return matchesSearch && matchesStatus
  }).sort((a, b) => {
    if (query.sort === "DPD_ASC") return a.case.dpd - b.case.dpd
    if (query.sort === "OVERDUE_DESC") return b.case.overdue_amount - a.case.overdue_amount
    if (query.sort === "UPDATED_DESC") return Date.parse(b.case.updated_at) - Date.parse(a.case.updated_at)
    return b.case.dpd - a.case.dpd
  })

  const total = filtered.length
  const slice = filtered.slice((page - 1) * limit, page * limit)

  return {
    source: "sandbox",
    response: {
      success: true,
      message: "Recovery cases loaded from local contract sandbox.",
      data: {
        cases: slice.map((item) => ({
          id: item.case.id,
          loan_id: item.case.loan_id,
          case_ref: item.case.case_ref,
          dpd: item.case.dpd,
          missed_emi_count: item.case.missed_emi_count,
          overdue_amount: item.case.overdue_amount,
          status: item.case.status,
          opened_at: item.case.opened_at,
          updated_at: item.case.updated_at,
          currency: item.loan?.currency ?? null,
          currencyStatus: item.loan?.currency ? "AVAILABLE" : "UNAVAILABLE",
          riskAssessment: item.riskAssessment,
          riskStatus: item.riskAssessment ? "ASSESSED" : "UNAVAILABLE",
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
        availability: { risk: "AVAILABLE", currency: "AVAILABLE" },
        warnings: [],
      },
    },
  }
}

export async function fetchRecoveryCaseDetail(
  caseId: string,
  cfg: BackendConnectionConfig
): Promise<BackendResult<RecoveryCaseDetail>> {
  const live = await callBackend<RecoveryCaseDetail>(`/recovery-cases/${caseId}`, cfg)
  if (live) return { response: live, source: "live" }

  const found = SANDBOX_CASES.find((c) => c.case.id === caseId)
  if (!found) {
    return {
      source: "sandbox",
      response: {
        success: false,
        error: { code: "RECOVERY_CASE_NOT_FOUND", message: "The recovery case was not found." },
      },
    }
  }
  return {
    source: "sandbox",
    response: {
      success: true,
      data: maskDetailForRole(found, cfg.role),
    },
  }
}

export async function fetchRiskAssessment(
  caseId: string,
  cfg: BackendConnectionConfig
): Promise<BackendResult<RiskAssessment>> {
  const live = await callBackend<RiskAssessment>(`/recovery-cases/${caseId}/risk-assessment`, cfg)
  if (live) return { response: live, source: "live" }

  const found = SANDBOX_CASES.find((c) => c.case.id === caseId)
  if (!found?.riskAssessment) {
    return {
      source: "sandbox",
      response: {
        success: false,
        error: { code: "RISK_ASSESSMENT_UNAVAILABLE", message: "No risk assessment available." },
      },
    }
  }
  return { source: "sandbox", response: { success: true, data: found.riskAssessment } }
}

export async function fetchCaseFollowUps(
  cfg: BackendConnectionConfig
): Promise<BackendResult<{ followUps: RecoveryCaseFollowUp[] }>> {
  const live = await callBackend<{ followUps: RecoveryCaseFollowUp[] }>(`/recovery-cases/follow-ups`, cfg)
  if (live) return { response: live, source: "live" }

  const followUps: RecoveryCaseFollowUp[] = []
  for (const item of SANDBOX_CASES) {
    for (const task of item.activity.tasks) {
      if (task.task_status === "PENDING" || task.task_status === "IN_PROGRESS") {
        followUps.push({
          id: String(task.id),
          case_id: item.case.id,
          case_ref: item.case.case_ref,
          dpd: item.case.dpd,
          task_title: String(task.task_title ?? "Follow-up"),
          task_description: task.task_description ? String(task.task_description) : null,
          task_type: String(task.task_type ?? "FOLLOW_UP"),
          priority: String(task.priority ?? "MEDIUM"),
          task_status: String(task.task_status ?? "PENDING"),
          due_at: task.due_at ? String(task.due_at) : null,
          completed_at: task.completed_at ? String(task.completed_at) : null,
          created_at: String(task.created_at ?? item.case.created_at),
          updated_at: String(task.updated_at ?? item.case.updated_at),
        })
      }
    }
  }
  followUps.sort((a, b) => Date.parse(a.due_at ?? "") - Date.parse(b.due_at ?? ""))
  return { source: "sandbox", response: { success: true, data: { followUps } } }
}

export async function postCaseNote(
  caseId: string,
  note: string,
  cfg: BackendConnectionConfig
): Promise<BackendResult<Record<string, unknown>>> {
  const live = await callBackend<Record<string, unknown>>(`/recovery-cases/${caseId}/notes`, cfg, {
    method: "POST",
    body: JSON.stringify({ note }),
  })
  if (live) return { response: live, source: "live" }

  const trimmed = note.trim()
  if (!trimmed) {
    return { source: "sandbox", response: { success: false, error: { code: "NOTE_REQUIRED", message: "Enter a case note." } } }
  }
  const found = SANDBOX_CASES.find((c) => c.case.id === caseId)
  if (!found) {
    return { source: "sandbox", response: { success: false, error: { code: "RECOVERY_CASE_NOT_FOUND", message: "The recovery case was not found." } } }
  }
  const entry = {
    id: `n-${Date.now()}`,
    note_type: "GENERAL",
    visibility: "INTERNAL",
    source_type: "MANUAL",
    note_content: trimmed,
    created_at: new Date().toISOString(),
  }
  found.activity.notes = [entry, ...found.activity.notes]
  found.case.updated_at = entry.created_at
  return { source: "sandbox", response: { success: true, data: entry, message: "Case note saved successfully." } }
}

/** Mirrors the backend's Asia/Kolkata quiet-hours policy check (08:00–19:00 IST allowed). */
function isWithinAllowedContactWindow(now: Date): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now)
    const hh = parts.find((p) => p.type === "hour")?.value
    const mm = parts.find((p) => p.type === "minute")?.value
    if (!hh || !mm) return true
    const hhmm = `${hh}:${mm}`
    return hhmm >= "08:00" && hhmm <= "19:00"
  } catch {
    return true
  }
}

export async function postContactAttempt(
  caseId: string,
  input: ContactAttemptInput,
  cfg: BackendConnectionConfig
): Promise<BackendResult<Record<string, unknown>>> {
  const live = await callBackend<Record<string, unknown>>(`/recovery-cases/${caseId}/contact-attempt`, cfg, {
    method: "POST",
    body: JSON.stringify(input),
  })
  if (live) return { response: live, source: "live" }

  const found = SANDBOX_CASES.find((c) => c.case.id === caseId)
  if (!found) {
    return { source: "sandbox", response: { success: false, error: { code: "RECOVERY_CASE_NOT_FOUND", message: "The recovery case was not found." } } }
  }
  if (!isWithinAllowedContactWindow(new Date())) {
    return {
      source: "sandbox",
      response: {
        success: false,
        error: {
          code: "CONTACT_OUTSIDE_ALLOWED_WINDOW",
          message: "Blocked by fair-practice compliance: outside 08:00–19:00 IST contact window.",
        },
      },
    }
  }
  const attemptStatus = input.outcome === "ANSWERED" ? "DELIVERED" : input.outcome === "UNANSWERED" ? "SENT" : "FAILED"
  const entry = {
    id: `ca-${Date.now()}`,
    channel: input.channel,
    direction: "OUTBOUND",
    compliance_decision: "ALLOWED",
    attempt_status: attemptStatus,
    decision_reason: `Outcome: ${input.outcome.replace(/_/g, " ")}.${input.remarks ? ` Remarks: ${input.remarks}` : ""}`,
    attempted_at: input.attemptedAt,
    completed_at: input.attemptedAt,
    created_at: new Date().toISOString(),
  }
  found.activity.contactAttempts = [entry, ...found.activity.contactAttempts]
  if (input.followUpRequired) {
    const due = new Date(input.attemptedAt)
    due.setDate(due.getDate() + 1)
    found.activity.tasks = [
      {
        id: `t-${Date.now()}`,
        task_title: "Follow-up after contact attempt",
        task_description: `Follow up after ${input.outcome.toLowerCase().replace(/_/g, " ")} contact.`,
        task_type: "FOLLOW_UP",
        priority: "MEDIUM",
        task_status: "PENDING",
        due_at: due.toISOString(),
        created_at: new Date().toISOString(),
      },
      ...found.activity.tasks,
    ]
  }
  return { source: "sandbox", response: { success: true, data: entry, message: "Contact attempt recorded successfully." } }
}

export async function postFollowUp(
  caseId: string,
  input: FollowUpInput,
  cfg: BackendConnectionConfig
): Promise<BackendResult<Record<string, unknown>>> {
  const live = await callBackend<Record<string, unknown>>(`/recovery-cases/${caseId}/follow-ups`, cfg, {
    method: "POST",
    body: JSON.stringify(input),
  })
  if (live) return { response: live, source: "live" }

  const found = SANDBOX_CASES.find((c) => c.case.id === caseId)
  if (!found) {
    return { source: "sandbox", response: { success: false, error: { code: "RECOVERY_CASE_NOT_FOUND", message: "The recovery case was not found." } } }
  }
  if (!input.description.trim()) {
    return { source: "sandbox", response: { success: false, error: { code: "FOLLOW_UP_REASON_REQUIRED", message: "Enter a follow-up reason." } } }
  }
  const task = {
    id: `t-${Date.now()}`,
    task_title: "Agent follow-up",
    task_description: input.description.trim(),
    task_type: "FOLLOW_UP",
    priority: "MEDIUM",
    task_status: "PENDING",
    due_at: new Date(input.dueAt).toISOString(),
    created_at: new Date().toISOString(),
  }
  found.activity.tasks = [task, ...found.activity.tasks]
  return { source: "sandbox", response: { success: true, data: task, message: "Follow-up scheduled successfully." } }
}

export async function patchFollowUp(
  caseId: string,
  taskId: string,
  payload: { operation: "COMPLETE"; completionNotes?: string } | { operation: "RESCHEDULE"; dueAt: string },
  cfg: BackendConnectionConfig
): Promise<BackendResult<Record<string, unknown>>> {
  const live = await callBackend<Record<string, unknown>>(`/recovery-cases/${caseId}/follow-ups/${taskId}`, cfg, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
  if (live) return { response: live, source: "live" }

  const found = SANDBOX_CASES.find((c) => c.case.id === caseId)
  const task = found?.activity.tasks.find((t) => t.id === taskId)
  if (!task) {
    return { source: "sandbox", response: { success: false, error: { code: "FOLLOW_UP_NOT_FOUND", message: "The follow-up was not found." } } }
  }
  if (payload.operation === "COMPLETE") {
    task.task_status = "COMPLETED"
    task.completed_at = new Date().toISOString()
    task.completion_notes = payload.completionNotes ?? null
  } else {
    task.due_at = new Date(payload.dueAt).toISOString()
  }
  return { source: "sandbox", response: { success: true, data: task, message: "Follow-up updated." } }
}

export async function fetchBorrowerInteractions(
  caseId: string,
  cfg: BackendConnectionConfig
): Promise<BackendResult<{ interactions: BorrowerInteraction[] }>> {
  const live = await callBackend<{ interactions: BorrowerInteraction[] }>(`/recovery-cases/${caseId}/interactions`, cfg)
  if (live) return { response: live, source: "live" }
  return { source: "sandbox", response: { success: true, data: { interactions: SANDBOX_INTERACTIONS[caseId] ?? [] } } }
}

export async function postBorrowerInteraction(
  caseId: string,
  input: LogBorrowerInteractionInput,
  cfg: BackendConnectionConfig
): Promise<BackendResult<BorrowerInteraction>> {
  const live = await callBackend<BorrowerInteraction>(`/recovery-cases/${caseId}/interactions`, cfg, {
    method: "POST",
    body: JSON.stringify(input),
  })
  if (live) return { response: live, source: "live" }

  const created: BorrowerInteraction = {
    id: `int-${Date.now()}`,
    channel: input.channel,
    outcome: input.outcome,
    interaction_at: input.interactionAt ?? new Date().toISOString(),
    notes: input.notes.trim(),
    next_action: input.nextAction ?? null,
    next_action_due_at: input.nextActionDueAt ?? null,
    agent_name: "Field Agent",
    agent_profile_id: "ap-1",
    created_by_user_id: "u-1",
    created_at: new Date().toISOString(),
  }
  SANDBOX_INTERACTIONS[caseId] = [created, ...(SANDBOX_INTERACTIONS[caseId] ?? [])]
  return { source: "sandbox", response: { success: true, data: created } }
}
