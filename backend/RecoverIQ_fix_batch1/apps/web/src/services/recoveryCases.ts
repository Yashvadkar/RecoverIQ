import { apiRequest } from "./api";
import type {
  ApiResponse,
  CaseCurrencyStatus,
  CaseRiskStatus,
  CurrencyAvailabilityStatus,
  Pagination,
  RiskAssessment,
  RiskAvailabilityStatus,
} from "@recoveriq/shared-types";

export interface RecoveryCase {
  id: string;
  case_ref: string;
  dpd: number;
  missed_emi_count: number;
  overdue_amount: number;
  status: string;
  opened_at: string;
  updated_at: string;
}

export interface RecoveryCasesData {
  cases: RecoveryCaseListItem[];
  pagination: Pagination;
  warnings?: string[];
  availability?: {
    risk: RiskAvailabilityStatus;
    currency: CurrencyAvailabilityStatus;
  };
}

export interface RecoveryCaseListItem extends RecoveryCase {
  currency: string | null;
  currencyStatus: CaseCurrencyStatus;
  riskAssessment: RiskAssessment | null;
  riskStatus: CaseRiskStatus;
}

export type RecoveryCaseSort = "DPD_DESC" | "DPD_ASC" | "UPDATED_DESC" | "OVERDUE_DESC";

export interface RecoveryCasesQuery {
  search: string;
  status: string;
  sort: RecoveryCaseSort;
}

export interface RecoveryCaseBorrower {
  id: string;
  borrower_ref: string;
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  preferred_language: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface RecoveryCaseLoan {
  id: string;
  account_ref: string;
  account_number_masked: string | null;
  product_type: string;
  currency: string;
  sanctioned_amount: number;
  outstanding_principal: number;
  disbursement_date: string | null;
  maturity_date: string | null;
  status: string;
}

export interface EmiRecord {
  id: string;
  installment_number: number;
  due_date: string;
  due_amount: number;
  principal_component: number;
  interest_component: number;
  paid_amount: number;
  paid_at: string | null;
  status: string;
}

export interface PaymentOrder {
  id: string;
  order_number: string;
  provider: string;
  amount: number;
  currency: string;
  status: string;
  paid_at: string | null;
  created_at: string;
}

export interface PaymentTransaction {
  id: string;
  order_id: string;
  provider: string;
  amount: number;
  currency: string;
  status: string;
  payment_method: string | null;
  captured_at: string | null;
  created_at: string;
}

export interface RecoveryCaseDetail {
  case: RecoveryCase & {
    org_id: string;
    loan_id: string;
    borrower_id: string;
    resolved_at: string | null;
    closed_at: string | null;
    created_at: string;
  };
  riskAssessment: RiskAssessment | null;
  riskAssessmentWarning: string | null;
  financialWarning: string | null;
  borrower: RecoveryCaseBorrower | null;
  loan: RecoveryCaseLoan | null;
  emis: EmiRecord[];
  payments: {
    orders: PaymentOrder[];
    transactions: PaymentTransaction[];
  };
  activity: {
    callLogs: Array<Record<string, unknown>>;
    visitLogs: Array<Record<string, unknown>>;
    notes: Array<Record<string, unknown>>;
    tasks: Array<Record<string, unknown>>;
    promises: Array<Record<string, unknown>>;
    disputes: Array<Record<string, unknown>>;
    escalations: Array<Record<string, unknown>>;
    contactAttempts: Array<Record<string, unknown>>;
  };
}

export async function getRecoveryCases(
  page = 1,
  limit = 20,
  query?: RecoveryCasesQuery
): Promise<ApiResponse<RecoveryCasesData>> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (query?.search.trim()) params.set("search", query.search.trim());
  if (query && query.status !== "ALL") params.set("status", query.status);
  if (query) params.set("sort", query.sort);
  return apiRequest<RecoveryCasesData>(
    `/recovery-cases?${params.toString()}`
  );
}

export async function getRecoveryCaseDetail(
  caseId: string
): Promise<ApiResponse<RecoveryCaseDetail>> {
  return apiRequest<RecoveryCaseDetail>(`/recovery-cases/${caseId}`);
}

export async function getRecoveryCaseRiskAssessment(
  caseId: string
): Promise<ApiResponse<RiskAssessment>> {
  return apiRequest<RiskAssessment>(`/recovery-cases/${caseId}/risk-assessment`);
}

export interface ContactAttemptInput {
  channel: "VOICE_CALL" | "SMS" | "WHATSAPP" | "EMAIL";
  attemptedAt: string;
  outcome: "ANSWERED" | "UNANSWERED" | "BUSY" | "INVALID_NUMBER";
  remarks: string;
  followUpRequired: boolean;
}

export async function recordContactAttempt(
  caseId: string,
  input: ContactAttemptInput
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/recovery-cases/${caseId}/contact-attempt`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function addCaseNote(
  caseId: string,
  note: string
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/recovery-cases/${caseId}/notes`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export interface FollowUpInput {
  dueAt: string;
  description: string;
}

export interface BorrowerInteraction {
  id: string;
  channel: "CALL" | "SMS" | "EMAIL" | "OTHER";
  outcome: "ANSWERED" | "NO_RESPONSE" | "PROMISE_TO_PAY" | "DISPUTE" | "ASSISTANCE_REQUESTED" | "OTHER";
  interaction_at: string;
  notes: string;
  next_action: string | null;
  next_action_due_at: string | null;
  agent_name: string;
  agent_profile_id: string;
  created_by_user_id: string;
  created_at: string;
}

export interface LogBorrowerInteractionInput {
  channel: BorrowerInteraction["channel"];
  outcome: BorrowerInteraction["outcome"];
  interactionAt?: string;
  notes: string;
  nextAction?: string | null;
  nextActionDueAt?: string | null;
}

export interface RecoveryCaseFollowUp {
  id: string;
  case_id: string;
  case_ref: string | null;
  dpd: number | null;
  task_title: string;
  task_description: string | null;
  task_type: string;
  priority: string;
  task_status: string;
  due_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function scheduleFollowUp(
  caseId: string,
  input: FollowUpInput
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/recovery-cases/${caseId}/follow-ups`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getCaseFollowUps(): Promise<ApiResponse<{ followUps: RecoveryCaseFollowUp[] }>> {
  return apiRequest("/recovery-cases/follow-ups");
}

export async function rescheduleFollowUp(
  caseId: string,
  taskId: string,
  dueAt: string
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/recovery-cases/${caseId}/follow-ups/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify({
      operation: "RESCHEDULE",
      dueAt,
    }),
  });
}

export async function completeFollowUp(
  caseId: string,
  taskId: string,
  completionNotes?: string
): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest(`/recovery-cases/${caseId}/follow-ups/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify({
      operation: "COMPLETE",
      completionNotes,
    }),
  });
}

export async function getBorrowerInteractions(
  caseId: string
): Promise<ApiResponse<{ interactions: BorrowerInteraction[] }>> {
  return apiRequest(`/recovery-cases/${caseId}/interactions`);
}

export async function logBorrowerInteraction(
  caseId: string,
  input: LogBorrowerInteractionInput
): Promise<ApiResponse<BorrowerInteraction>> {
  return apiRequest(`/recovery-cases/${caseId}/interactions`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}