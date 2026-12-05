
// ==========================================
// RecoverIQ - Shared Type Definitions
// ==========================================

// User roles
export type UserRole =
  | "AGENT"
  | "L2_MANAGER"
  | "L1_MANAGER"
  | "EXECUTIVE";

// Permission scopes
export type AccessScope =
  | "ASSIGNED_CASES"
  | "BRANCH"
  | "ORGANISATION"
  | "AGGREGATE_ONLY";

// Recovery case status
export type CaseStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "DISPUTED"
  | "RESOLVED"
  | "CLOSED";

// Payment status
export type PaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCESS"
  | "FAILED"
  | "REFUNDED";

// Promise-to-pay status
export type PromiseStatus =
  | "ACTIVE"
  | "FULFILLED"
  | "PARTIALLY_FULFILLED"
  | "BROKEN"
  | "CANCELLED";

// Risk classification
export type RiskLevel =
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "CRITICAL";

// Recommended recovery channel
export type RecoveryChannel =
  | "DIGITAL_SELF_CARE"
  | "CALL"
  | "FIELD_VISIT"
  | "MANAGER_REVIEW";

export type RiskFactorDirection =
  | "INCREASES_RISK"
  | "REDUCES_RISK"
  | "NEUTRAL";

export interface RiskFactor {
  code: string;
  name: string;
  description: string;
  contributionPoints: number;
  direction: RiskFactorDirection;
}

export interface RiskAssessment {
  riskScore: number;
  riskLevel: RiskLevel;
  assessmentMethod: "RULE_BASED";
  modelVersion: string;
  assessedAt: string;
  factors: RiskFactor[];
  recommendedActions: string[];
  recommendedChannels: RecoveryChannel[];
}

// Availability of the risk engine for a list/detail request.
export type RiskAvailabilityStatus =
  | "AVAILABLE"
  | "CONFIGURATION_ERROR"
  | "TEMPORARY_ERROR";

// Availability of loan currency for the cases on a page.
export type CurrencyAvailabilityStatus =
  | "AVAILABLE"
  | "PARTIAL"
  | "UNAVAILABLE";

// Why a single case does or does not have a risk assessment.
export type CaseRiskStatus =
  | "ASSESSED"
  | "INVALID_CASE_DATA"
  | "UNAVAILABLE";

// Whether a single case has a readable, valid loan currency.
export type CaseCurrencyStatus = "AVAILABLE" | "UNAVAILABLE";

// API response structure
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
  };
}

// Pagination structure
export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
