import { Router } from "express";
import { authenticateToken } from "../middleware/auth.js";
import { requireOrganization } from "../middleware/organization.js";
import { requireRoles } from "../middleware/roles.js";
import { createSupabaseUserClient } from "../lib/supabaseUser.js";
import { supabaseAdmin } from "../lib/supabaseAdmin.js";
import { sendSuccess, sendError } from "../utils/apiResponse.js";
import { assessRecoveryCases } from "../services/riskEngine.js";
import {
  CURRENCY_UNAVAILABLE_MESSAGE,
  RISK_CONFIGURATION_MESSAGE,
  RISK_TEMPORARY_MESSAGE,
  isRiskConfigurationError,
  logRiskFailure,
  lookupLoanCurrencies,
  type CurrencyAvailability,
  type RiskAvailability,
} from "../services/riskAvailability.js";
import type { RiskAssessment } from "@recoveriq/shared-types";

const router = Router();

async function verifyCaseAccess(
  supabase: ReturnType<typeof createSupabaseUserClient>,
  orgId: string,
  caseId: string
) {
  return supabase
    .from("recovery_cases")
    .select("id, borrower_id")
    .eq("org_id", orgId)
    .eq("id", caseId)
    .maybeSingle();
}

async function resolveActiveAgentProfile(
  supabase: ReturnType<typeof createSupabaseUserClient>,
  orgId: string,
  userId: string
) {
  return supabase
    .from("agent_profiles")
    .select("id")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .eq("employment_status", "ACTIVE")
    .maybeSingle();
}

function getTimeInZone(date: Date, timezone: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const hour = parts.find((part) => part.type === "hour")?.value;
    const minute = parts.find((part) => part.type === "minute")?.value;
    if (!hour || !minute) return null;
    return `${hour}:${minute}`;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function timeWithinWindow(
  currentTime: string,
  allowedStart: string,
  allowedEnd: string,
  quietStart: string | null,
  quietEnd: string | null
) {
  const withinAllowed =
    allowedStart <= allowedEnd
      ? currentTime >= allowedStart && currentTime <= allowedEnd
      : currentTime >= allowedStart || currentTime <= allowedEnd;

  if (!withinAllowed) return false;

  if (quietStart && quietEnd) {
    const inQuietHours =
      quietStart <= quietEnd
        ? currentTime >= quietStart && currentTime <= quietEnd
        : currentTime >= quietStart || currentTime <= quietEnd;
    if (inQuietHours) return false;
  }

  return true;
}

function isValidUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

function isValidIsoDateTime(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    !Number.isNaN(new Date(value).getTime())
  );
}

router.get(
  "/",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const pageParam = req.query.page;
      const limitParam = req.query.limit;
      const page = pageParam === undefined ? 1 : Number(pageParam);
      const limit = limitParam === undefined ? 20 : Number(limitParam);
      const rawSearch = typeof req.query.search === "string"
        ? req.query.search.trim().slice(0, 100)
        : "";
      const search = rawSearch.replace(/[%_]/g, "");
      const status = typeof req.query.status === "string"
        ? req.query.status.toUpperCase()
        : "";
      const sort = typeof req.query.sort === "string"
        ? req.query.sort.toUpperCase()
        : "DPD_DESC";

      const allowedStatuses = ["OPEN", "IN_PROGRESS", "DISPUTED", "RESOLVED", "CLOSED"];
      const allowedSorts = ["DPD_DESC", "DPD_ASC", "UPDATED_DESC", "OVERDUE_DESC"];

      if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        return sendError(res, "INVALID_PAGINATION", "Page must be positive and limit must be between 1 and 100.", 400);
      }
      if (rawSearch && !search.trim()) {
        return sendError(res, "INVALID_SEARCH", "Search must include at least one character other than '%' or '_'.", 400);
      }
      if (status && !allowedStatuses.includes(status)) {
        return sendError(res, "INVALID_STATUS_FILTER", "The requested recovery case status is not supported.", 400);
      }
      if (!allowedSorts.includes(sort)) {
        return sendError(res, "INVALID_CASE_SORT", "The requested recovery case sort is not supported.", 400);
      }

      const offset = (page - 1) * limit;
      const supabase = createSupabaseUserClient(req.user.accessToken);
      let casesQuery = supabase
        .from("recovery_cases")
        .select("id, loan_id, borrower_id, case_ref, dpd, missed_emi_count, overdue_amount, status, opened_at, updated_at", { count: "exact" })
        .eq("org_id", req.organization.id);

      if (search) casesQuery = casesQuery.ilike("case_ref", `%${search}%`);
      if (status) casesQuery = casesQuery.eq("status", status);

      const sortColumn =
        sort === "UPDATED_DESC" ? "updated_at" :
        sort === "OVERDUE_DESC" ? "overdue_amount" : "dpd";
      const sortAscending = sort === "DPD_ASC";
      const { data, error, count } = await casesQuery
        .order(sortColumn, { ascending: sortAscending })
        .order("id", { ascending: true })
        .range(offset, offset + limit - 1);

      if (error) {
        next(error);
        return;
      }

      if (count === null || !Number.isSafeInteger(count) || count < 0) {
        return sendError(
          res,
          "RECOVERY_CASE_COUNT_UNAVAILABLE",
          "Unable to determine the total number of recovery cases.",
          500
        );
      }

      const pageCases = data ?? [];
      const warnings: string[] = [];

      // Risk and currency are independent: a failure of one must never hide the other.
      let riskByCaseId = new Map<string, RiskAssessment>();
      let riskAvailability: RiskAvailability = "AVAILABLE";
      try {
        riskByCaseId = await assessRecoveryCases(
          supabase,
          req.organization.id,
          req.user.id,
          pageCases
        );
      } catch (riskError) {
        logRiskFailure(req.requestId, "recovery case list", riskError);
        if (isRiskConfigurationError(riskError)) {
          riskAvailability = "CONFIGURATION_ERROR";
          warnings.push(RISK_CONFIGURATION_MESSAGE);
        } else {
          riskAvailability = "TEMPORARY_ERROR";
          warnings.push(RISK_TEMPORARY_MESSAGE);
        }
      }

      const loanIds = [...new Set(pageCases.map((recoveryCase) => recoveryCase.loan_id))];
      const { currencyByLoanId, failed: currencyLookupFailed } = await lookupLoanCurrencies(
        supabase,
        req.organization.id,
        loanIds,
        req.requestId
      );
      const resolvedCurrencyCount = loanIds.filter((id) => currencyByLoanId.has(id)).length;
      const currencyAvailability: CurrencyAvailability =
        loanIds.length === 0 || resolvedCurrencyCount === loanIds.length
          ? "AVAILABLE"
          : resolvedCurrencyCount === 0
            ? "UNAVAILABLE"
            : "PARTIAL";
      if (currencyAvailability !== "AVAILABLE") {
        warnings.push(
          currencyLookupFailed
            ? CURRENCY_UNAVAILABLE_MESSAGE
            : "Loan currency is not readable for some cases (no loan record is visible to your role). Amounts for those cases are shown without a currency."
        );
      }

      return sendSuccess(res, {
        cases: pageCases.map(({ borrower_id: _borrowerId, ...recoveryCase }) => {
          const riskAssessment = riskByCaseId.get(recoveryCase.id) ?? null;
          return {
            ...recoveryCase,
            currency: currencyByLoanId.get(recoveryCase.loan_id) ?? null,
            currencyStatus: currencyByLoanId.has(recoveryCase.loan_id) ? "AVAILABLE" : "UNAVAILABLE",
            riskAssessment,
            riskStatus:
              riskAssessment ? "ASSESSED" :
              riskAvailability === "AVAILABLE" ? "INVALID_CASE_DATA" : "UNAVAILABLE",
          };
        }),
        pagination: {
          page,
          limit,
          total: count,
          totalPages: Math.ceil(count / limit),
        },
        availability: { risk: riskAvailability, currency: currencyAvailability },
        warnings,
      }, "Recovery cases retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/follow-ups",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data, error } = await supabase
        .from("case_tasks")
        .select("id, case_id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, created_at, updated_at")
        .eq("org_id", req.organization.id)
        .eq("task_status", "PENDING")
        .order("due_at", { ascending: true });

      if (error) {
        next(error);
        return;
      }

      const tasks = data ?? [];
      const caseIds = [...new Set(tasks.map((task) => task.case_id))];
      let casesById = new Map<string, { case_ref: string; dpd: number }>();

      if (caseIds.length > 0) {
        const { data: cases, error: casesError } = await supabase
          .from("recovery_cases")
          .select("id, case_ref, dpd")
          .eq("org_id", req.organization.id)
          .in("id", caseIds);

        if (casesError) {
          next(casesError);
          return;
        }

        casesById = new Map(
          (cases ?? []).map((recoveryCase) => [
            recoveryCase.id,
            { case_ref: recoveryCase.case_ref, dpd: recoveryCase.dpd },
          ])
        );
      }

      const followUps = tasks.map((task) => {
        const recoveryCase = casesById.get(task.case_id);
        return {
          ...task,
          case_ref: recoveryCase?.case_ref ?? null,
          dpd: recoveryCase?.dpd ?? null,
        };
      });

      return sendSuccess(res, { followUps }, "Follow-ups retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/:caseId/risk-assessment",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(res, "INVALID_CASE_ID", "A valid case ID is required.", 400);
      }

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error } = await supabase
        .from("recovery_cases")
        .select("id, org_id, loan_id, borrower_id, dpd, missed_emi_count, overdue_amount, status")
        .eq("org_id", req.organization.id)
        .eq("id", caseId)
        .maybeSingle();
      if (error) {
        next(error);
        return;
      }
      if (!recoveryCase) {
        return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);
      }

      let riskAssessment: RiskAssessment | undefined;
      try {
        const assessments = await assessRecoveryCases(
          supabase,
          req.organization.id,
          req.user.id,
          [recoveryCase]
        );
        riskAssessment = assessments.get(caseId);
      } catch (assessmentError) {
        logRiskFailure(req.requestId, "risk assessment retrieval", assessmentError);
        if (isRiskConfigurationError(assessmentError)) {
          return sendError(res, "RISK_ASSESSMENT_UNAVAILABLE", RISK_CONFIGURATION_MESSAGE, 503);
        }
        next(assessmentError);
        return;
      }
      if (!riskAssessment) {
        return sendError(res, "RISK_ASSESSMENT_UNAVAILABLE", "Required case metrics are missing or invalid; no risk score was generated.", 422);
      }
      return sendSuccess(res, riskAssessment, "Risk assessment retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/:caseId",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }

      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(res, "INVALID_CASE_ID", "A valid case ID is required.", 400);
      }
      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await supabase
        .from("recovery_cases")
        .select("id, org_id, loan_id, borrower_id, case_ref, dpd, missed_emi_count, overdue_amount, status, opened_at, resolved_at, closed_at, created_at, updated_at")
        .eq("org_id", req.organization.id)
        .eq("id", caseId)
        .maybeSingle();

      if (caseError) {
        next(caseError);
        return;
      }
      if (!recoveryCase) {
        return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);
      }

      let riskAssessment: RiskAssessment | null = null;
      let riskAssessmentWarning: string | null = null;
      try {
        const riskAssessments = await assessRecoveryCases(
          supabase,
          req.organization.id,
          req.user.id,
          [recoveryCase]
        );
        riskAssessment = riskAssessments.get(recoveryCase.id) ?? null;
        if (!riskAssessment) {
          riskAssessmentWarning = "Required case metrics are missing or invalid; no risk score was generated.";
        }
      } catch (riskError) {
        logRiskFailure(req.requestId, "recovery case detail", riskError);
        riskAssessmentWarning = isRiskConfigurationError(riskError)
          ? RISK_CONFIGURATION_MESSAGE
          : "Risk score is temporarily unavailable for this case.";
      }

      const [
        borrowerResult,
        loanResult,
        emiResult,
        paymentOrdersResult,
        callLogsResult,
        visitLogsResult,
        notesResult,
        tasksResult,
        promisesResult,
        disputesResult,
        escalationsResult,
        contactAttemptsResult,
      ] = await Promise.all([
        supabase.from("borrowers").select("id, borrower_ref, full_name, phone_e164, email, preferred_language, status, created_at, updated_at").eq("org_id", req.organization.id).eq("id", recoveryCase.borrower_id).maybeSingle(),
        supabase.from("loan_accounts").select("id, account_ref, account_number_masked, product_type, currency, sanctioned_amount, outstanding_principal, disbursement_date, maturity_date, status, created_at, updated_at").eq("org_id", req.organization.id).eq("id", recoveryCase.loan_id).maybeSingle(),
        supabase.from("emi_records").select("id, installment_number, due_date, due_amount, principal_component, interest_component, paid_amount, paid_at, status").eq("org_id", req.organization.id).eq("loan_id", recoveryCase.loan_id).order("due_date", { ascending: true }),
        supabase.from("payment_orders").select("id, order_number, provider, amount, currency, status, paid_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabase.from("call_logs").select("id, call_direction, call_outcome, call_started_at, call_ended_at, duration_seconds, follow_up_required, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("call_started_at", { ascending: false }),
        supabase.from("visit_logs").select("id, visit_status, visit_outcome, scheduled_at, visit_started_at, visit_ended_at, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabaseAdmin.from("borrower_notes").select("id, note_type, visibility, source_type, note_content, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabase.from("case_tasks").select("id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, completion_notes, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("due_at", { ascending: true }),
        supabase.from("payment_promises").select("id, promised_amount, currency, promised_payment_date, status, recorded_at, fulfilled_at, cancelled_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("recorded_at", { ascending: false }),
        supabase.from("disputes").select("id, dispute_reference, dispute_category, status, raised_at, resolved_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("raised_at", { ascending: false }),
        supabase.from("escalations").select("id, escalation_reference, escalation_type, priority, status, due_at, resolved_at, created_at, updated_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
        supabaseAdmin.from("contact_attempts").select("id, channel, direction, compliance_decision, attempt_status, scheduled_at, attempted_at, completed_at, created_at").eq("org_id", req.organization.id).eq("case_id", recoveryCase.id).order("created_at", { ascending: false }),
      ]);

      if (borrowerResult.error) {
        next(borrowerResult.error);
        return;
      }
      let financialWarning: string | null = null;
      if (loanResult.error) {
        logRiskFailure(req.requestId, "case detail loan lookup", loanResult.error);
        financialWarning = "Loan account details could not be read, so the loan currency and outstanding balance are unavailable.";
      } else if (!loanResult.data) {
        financialWarning = "No loan account is visible for this case, so the loan currency and outstanding balance are unavailable.";
      }
      if (emiResult.error) {
        logRiskFailure(req.requestId, "case detail EMI lookup", emiResult.error);
        financialWarning = financialWarning ?? "Instalment records could not be read.";
      }

      const paymentOrders = paymentOrdersResult.data ?? [];
      const orderIds = paymentOrders.map((order: { id: string }) => order.id);
      let transactions: unknown[] = [];
      if (orderIds.length > 0) {
        const { data, error } = await supabase
          .from("payment_transactions")
          .select("id, order_id, provider, amount, currency, status, payment_method, captured_at, created_at")
          .eq("org_id", req.organization.id)
          .in("order_id", orderIds)
          .order("created_at", { ascending: false });
        if (!error) transactions = data ?? [];
      }

      const isManager =
        req.organization.role === "L1_MANAGER" ||
        req.organization.role === "L2_MANAGER";
      const visibleNotes = (notesResult.data ?? []).filter((note) =>
        note.visibility === "INTERNAL" ||
        note.visibility === "BORROWER_VISIBLE" ||
        (note.visibility === "MANAGER_ONLY" && isManager)
      );

      return sendSuccess(res, {
        case: recoveryCase,
        riskAssessment,
        riskAssessmentWarning,
        financialWarning,
        borrower: borrowerResult.data ?? null,
        loan: loanResult.data ?? null,
        emis: emiResult.data ?? [],
        payments: { orders: paymentOrders, transactions },
        activity: {
          callLogs: callLogsResult.data ?? [],
          visitLogs: visitLogsResult.data ?? [],
          notes: visibleNotes,
          tasks: tasksResult.data ?? [],
          promises: promisesResult.data ?? [],
          disputes: disputesResult.data ?? [],
          escalations: escalationsResult.data ?? [],
          contactAttempts: contactAttemptsResult.data ?? [],
        },
      }, "Recovery case details retrieved successfully.");
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/:caseId/interactions",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(
          res,
          "AUTHENTICATION_REQUIRED",
          "Authentication and organization access are required.",
          401
        );
      }

      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(
          res,
          "INVALID_CASE_ID",
          "A valid case ID is required.",
          400
        );
      }

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } =
        await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) {
        next(caseError);
        return;
      }
      if (!recoveryCase) {
        return sendError(
          res,
          "RECOVERY_CASE_NOT_FOUND",
          "The recovery case was not found or you do not have access to it.",
          404
        );
      }

      const { data, error } = await supabase
        .from("borrower_interactions")
        .select("id, channel, outcome, interaction_at, notes, next_action, next_action_due_at, agent_name, agent_profile_id, created_by_user_id, created_at")
        .eq("org_id", req.organization.id)
        .eq("case_id", recoveryCase.id)
        .order("interaction_at", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) {
        next(error);
        return;
      }

      return sendSuccess(
        res,
        { interactions: data ?? [] },
        "Borrower interactions retrieved successfully."
      );
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/interactions",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(
          res,
          "AUTHENTICATION_REQUIRED",
          "Authentication and organization access are required.",
          401
        );
      }

      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(
          res,
          "INVALID_CASE_ID",
          "A valid case ID is required.",
          400
        );
      }

      const channel = String(req.body?.channel ?? "").toUpperCase();
      const outcome = String(req.body?.outcome ?? "").toUpperCase();
      const notes = String(req.body?.notes ?? "").trim();
      const interactionAt =
        req.body?.interactionAt === undefined
          ? new Date().toISOString()
          : String(req.body.interactionAt);
      const nextAction =
        req.body?.nextAction === undefined || req.body.nextAction === null
          ? null
          : String(req.body.nextAction).trim() || null;
      const nextActionDueAt =
        req.body?.nextActionDueAt === undefined || req.body.nextActionDueAt === null
          ? null
          : String(req.body.nextActionDueAt);

      const allowedChannels = ["CALL", "SMS", "EMAIL", "OTHER"];
      const allowedOutcomes = [
        "ANSWERED",
        "NO_RESPONSE",
        "PROMISE_TO_PAY",
        "DISPUTE",
        "ASSISTANCE_REQUESTED",
        "OTHER",
      ];

      if (!allowedChannels.includes(channel)) {
        return sendError(
          res,
          "INVALID_INTERACTION_CHANNEL",
          "Choose a supported interaction channel.",
          400
        );
      }
      if (!allowedOutcomes.includes(outcome)) {
        return sendError(
          res,
          "INVALID_INTERACTION_OUTCOME",
          "Choose a valid interaction outcome.",
          400
        );
      }
      if (!notes) {
        return sendError(
          res,
          "INTERACTION_NOTES_REQUIRED",
          "Enter an interaction summary.",
          400
        );
      }
      if (notes.length > 5000) {
        return sendError(
          res,
          "INTERACTION_NOTES_TOO_LONG",
          "Interaction notes must be 5000 characters or fewer.",
          400
        );
      }
      if (!isValidIsoDateTime(interactionAt)) {
        return sendError(
          res,
          "INVALID_INTERACTION_DATE",
          "Provide a valid ISO interaction date and time.",
          400
        );
      }
      if (nextAction && nextAction.length > 1000) {
        return sendError(
          res,
          "NEXT_ACTION_TOO_LONG",
          "The next action must be 1000 characters or fewer.",
          400
        );
      }
      if (
        nextActionDueAt &&
        !isValidIsoDateTime(nextActionDueAt)
      ) {
        return sendError(
          res,
          "INVALID_NEXT_ACTION_DATE",
          "Provide a valid ISO next-action date and time.",
          400
        );
      }

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } =
        await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) {
        next(caseError);
        return;
      }
      if (!recoveryCase) {
        return sendError(
          res,
          "RECOVERY_CASE_NOT_FOUND",
          "The recovery case was not found or you do not have access to it.",
          404
        );
      }

      const { data: agentProfile, error: profileError } =
        await resolveActiveAgentProfile(
          supabase,
          req.organization.id,
          req.user.id
        );
      if (profileError) {
        next(profileError);
        return;
      }
      if (!agentProfile) {
        return sendError(
          res,
          "ACTIVE_AGENT_PROFILE_NOT_FOUND",
          "No active agent profile exists for this organization.",
          409
        );
      }

      const interactionDate = new Date(interactionAt).toISOString();
      const nextActionDate = nextActionDueAt
        ? new Date(nextActionDueAt).toISOString()
        : null;

      const { data: interaction, error: interactionError } = await supabase
        .from("borrower_interactions")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          created_by_user_id: req.user.id,
          agent_profile_id: agentProfile.id,
          channel,
          outcome,
          interaction_at: interactionDate,
          notes,
          next_action: nextAction,
          next_action_due_at: nextActionDate,
        })
        .select("id, channel, outcome, interaction_at, notes, next_action, next_action_due_at, agent_name, agent_profile_id, created_by_user_id, created_at")
        .single();
      if (interactionError) {
        next(interactionError);
        return;
      }

      return sendSuccess(
        res,
        interaction,
        "Borrower interaction logged successfully.",
        201
      );
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/contact-attempt",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      }
      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(res, "INVALID_CASE_ID", "A valid case ID is required.", 400);
      }
      const channel = String(req.body?.channel ?? "").toUpperCase();
      const outcome = String(req.body?.outcome ?? "").toUpperCase();
      const remarks = String(req.body?.remarks ?? "").trim();
      const attemptedAt = String(req.body?.attemptedAt ?? "");
      const followUpRequired = req.body?.followUpRequired === true;
      const allowedChannels = ["VOICE_CALL", "SMS", "WHATSAPP", "EMAIL"];
      const allowedOutcomes = ["ANSWERED", "UNANSWERED", "BUSY", "INVALID_NUMBER"];

      if (!allowedChannels.includes(channel)) return sendError(res, "INVALID_CONTACT_CHANNEL", "Choose a supported contact channel.", 400);
      if (!allowedOutcomes.includes(outcome)) return sendError(res, "INVALID_CONTACT_OUTCOME", "Choose a valid contact outcome.", 400);
      if (!attemptedAt || Number.isNaN(new Date(attemptedAt).getTime())) return sendError(res, "INVALID_ATTEMPT_DATE", "Provide a valid attempt date and time.", 400);
      if (remarks.length > 1000) return sendError(res, "INVALID_REMARKS", "Remarks must be 1000 characters or fewer.", 400);

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) { next(caseError); return; }
      if (!recoveryCase) return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);

      const now = new Date();
      const { data: restrictions, error: restrictionsError } =
        await supabaseAdmin
          .from("contact_restrictions")
          .select("channel, restriction_type, starts_at, ends_at, revoked_at")
          .eq("org_id", req.organization.id)
          .eq("borrower_id", recoveryCase.borrower_id)
          .is("revoked_at", null);

      if (restrictionsError) {
        next(restrictionsError);
        return;
      }

      const activeRestriction = (restrictions ?? []).find((restriction) => {
        const startsAt = new Date(restriction.starts_at);
        const endsAt = restriction.ends_at ? new Date(restriction.ends_at) : null;
        return (
          (restriction.channel === "ALL" || restriction.channel === channel) &&
          startsAt <= now &&
          (!endsAt || endsAt >= now)
        );
      });

      if (activeRestriction) {
        return sendError(
          res,
          "CONTACT_RESTRICTED",
          "This contact is prohibited by an active borrower restriction.",
          403
        );
      }

      const { data: policies, error: policiesError } =
        await supabaseAdmin
          .from("contact_policies")
          .select("id, is_enabled, allowed_start_time, allowed_end_time, quiet_hours_start, quiet_hours_end, timezone_name, effective_from, effective_until")
          .eq("org_id", req.organization.id)
          .eq("channel", channel === "VOICE_CALL" ? "VOICE_CALL" : channel)
          .eq("is_enabled", true)
          .lte("effective_from", now.toISOString())
          .order("effective_from", { ascending: false });

      if (policiesError) {
        next(policiesError);
        return;
      }

      const policy = (policies ?? []).find((item) =>
        !item.effective_until ||
        new Date(item.effective_until) >= now
      );

      if (!policy) {
        return sendError(
          res,
          "CONTACT_NOT_ALLOWED",
          "No active contact policy allows this channel.",
          403
        );
      }

      const timezone =
        typeof policy.timezone_name === "string"
          ? policy.timezone_name
          : "Asia/Kolkata";
      const currentTime = getTimeInZone(now, timezone);
      const allowedStart = String(policy.allowed_start_time).slice(0, 5);
      const allowedEnd = String(policy.allowed_end_time).slice(0, 5);
      const quietStart = policy.quiet_hours_start
        ? String(policy.quiet_hours_start).slice(0, 5)
        : null;
      const quietEnd = policy.quiet_hours_end
        ? String(policy.quiet_hours_end).slice(0, 5)
        : null;

      if (!currentTime || !timeWithinWindow(currentTime, allowedStart, allowedEnd, quietStart, quietEnd)) {
        return sendError(
          res,
          "CONTACT_OUTSIDE_ALLOWED_WINDOW",
          "This contact is outside the permitted contact window.",
          403
        );
      }

      const attemptStatus = outcome === "ANSWERED" ? "DELIVERED" : outcome === "UNANSWERED" ? "SENT" : "FAILED";
      const outcomeLabel = outcome.replace(/_/g, " ");
      const attemptDate = new Date(attemptedAt).toISOString();
      const decisionReason = `Outcome: ${outcomeLabel}.${remarks ? ` Remarks: ${remarks}` : ""}`;
      const { data: attempt, error: attemptError } = await supabaseAdmin
        .from("contact_attempts")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          channel,
          direction: "OUTBOUND",
          compliance_decision: "ALLOWED",
          decision_reason: decisionReason,
          attempt_status: attemptStatus,
          attempted_at: attemptDate,
          completed_at: attemptDate,
          created_by_user_id: req.user.id,
          idempotency_key: `${req.user.id}-${recoveryCase.id}-${Date.now()}`,
        })
        .select("id, channel, direction, compliance_decision, attempt_status, attempted_at, completed_at, created_at")
        .single();
      if (attemptError) { next(attemptError); return; }

      if (followUpRequired) {
        const { data: agentProfile, error: profileError } =
          await resolveActiveAgentProfile(
            supabase,
            req.organization.id,
            req.user.id
          );
        if (profileError) {
          next(profileError);
          return;
        }
        if (!agentProfile) {
          return sendError(
            res,
            "ACTIVE_AGENT_PROFILE_NOT_FOUND",
            "No active agent profile exists for this organization.",
            409
          );
        }

        const followUpDate = new Date(attemptDate);
        followUpDate.setDate(followUpDate.getDate() + 1);
        const { error: taskError } = await supabase
          .from("case_tasks")
          .insert({
            org_id: req.organization.id,
            case_id: recoveryCase.id,
            assigned_to_agent_profile_id: agentProfile.id,
            created_by_user_id: req.user.id,
            task_title: "Follow-up after contact attempt",
            task_description: `Follow up after ${outcomeLabel.toLowerCase()} contact.`,
            task_type: "FOLLOW_UP",
            priority: "MEDIUM",
            task_status: "PENDING",
            due_at: followUpDate.toISOString(),
          });
        if (taskError) { next(taskError); return; }
      }
      return sendSuccess(res, attempt, "Contact attempt recorded successfully.", 201);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/notes",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(res, "INVALID_CASE_ID", "A valid case ID is required.", 400);
      }
      const noteContent = String(req.body?.note ?? "").trim();
      if (!noteContent) return sendError(res, "NOTE_REQUIRED", "Enter a case note.", 400);
      if (noteContent.length > 5000) return sendError(res, "NOTE_TOO_LONG", "Case notes must be 5000 characters or fewer.", 400);

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) { next(caseError); return; }
      if (!recoveryCase) return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);

      const { data: note, error: noteError } = await supabaseAdmin
        .from("borrower_notes")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          created_by_user_id: req.user.id,
          note_type: "GENERAL",
          note_content: noteContent,
          visibility: "INTERNAL",
          source_type: "MANUAL",
        })
        .select("id, note_type, visibility, source_type, note_content, created_at")
        .single();
      if (noteError) { next(noteError); return; }
      return sendSuccess(res, note, "Case note saved successfully.", 201);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:caseId/follow-ups",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) return sendError(res, "AUTHENTICATION_REQUIRED", "Authentication and organization access are required.", 401);
      const caseId = String(req.params.caseId);
      if (!isValidUuid(caseId)) {
        return sendError(res, "INVALID_CASE_ID", "A valid case ID is required.", 400);
      }
      const dueAt = String(req.body?.dueAt ?? "");
      const description = String(req.body?.description ?? "").trim();
      if (!dueAt || Number.isNaN(new Date(dueAt).getTime())) return sendError(res, "INVALID_FOLLOW_UP_DATE", "Provide a valid follow-up date and time.", 400);
      if (!description) return sendError(res, "FOLLOW_UP_REASON_REQUIRED", "Enter a follow-up reason.", 400);
      if (description.length > 1000) return sendError(res, "FOLLOW_UP_REASON_TOO_LONG", "Follow-up reasons must be 1000 characters or fewer.", 400);

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } = await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) { next(caseError); return; }
      if (!recoveryCase) return sendError(res, "RECOVERY_CASE_NOT_FOUND", "The recovery case was not found or you do not have access to it.", 404);

      const { data: agentProfile, error: profileError } =
        await resolveActiveAgentProfile(
          supabase,
          req.organization.id,
          req.user.id
        );
      if (profileError) { next(profileError); return; }
      if (!agentProfile) {
        return sendError(
          res,
          "ACTIVE_AGENT_PROFILE_NOT_FOUND",
          "No active agent profile exists for this organization.",
          409
        );
      }

      const { data: task, error: taskError } = await supabase
        .from("case_tasks")
        .insert({
          org_id: req.organization.id,
          case_id: recoveryCase.id,
          assigned_to_agent_profile_id: agentProfile.id,
          created_by_user_id: req.user.id,
          task_title: "Agent follow-up",
          task_description: description,
          task_type: "FOLLOW_UP",
          priority: "MEDIUM",
          task_status: "PENDING",
          due_at: new Date(dueAt).toISOString(),
        })
        .select("id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, completion_notes, created_at, updated_at")
        .single();
      if (taskError) { next(taskError); return; }
      return sendSuccess(res, task, "Follow-up scheduled successfully.", 201);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/:caseId/follow-ups/:taskId",
  authenticateToken,
  requireOrganization,
  requireRoles("AGENT"),
  async (req, res, next) => {
    try {
      if (!req.user || !req.organization) {
        return sendError(
          res,
          "AUTHENTICATION_REQUIRED",
          "Authentication and organization access are required.",
          401
        );
      }

      const caseId = String(req.params.caseId);
      const taskId = String(req.params.taskId);
      if (!isValidUuid(caseId)) {
        return sendError(
          res,
          "INVALID_CASE_ID",
          "A valid case ID is required.",
          400
        );
      }
      if (!isValidUuid(taskId)) {
        return sendError(
          res,
          "INVALID_TASK_ID",
          "A valid task ID is required.",
          400
        );
      }

      const operation = String(req.body?.operation ?? "").toUpperCase();

      if (operation !== "RESCHEDULE" && operation !== "COMPLETE") {
        return sendError(
          res,
          "INVALID_FOLLOW_UP_OPERATION",
          "Choose RESCHEDULE or COMPLETE.",
          400
        );
      }

      const supabase = createSupabaseUserClient(req.user.accessToken);
      const { data: recoveryCase, error: caseError } =
        await verifyCaseAccess(supabase, req.organization.id, caseId);
      if (caseError) {
        next(caseError);
        return;
      }
      if (!recoveryCase) {
        return sendError(
          res,
          "RECOVERY_CASE_NOT_FOUND",
          "The recovery case was not found or you do not have access to it.",
          404
        );
      }

      const { data: agentProfile, error: profileError } =
        await resolveActiveAgentProfile(
          supabase,
          req.organization.id,
          req.user.id
        );
      if (profileError) {
        next(profileError);
        return;
      }
      if (!agentProfile) {
        return sendError(
          res,
          "ACTIVE_AGENT_PROFILE_NOT_FOUND",
          "No active agent profile exists for this organization.",
          409
        );
      }

      const { data: task, error: taskError } = await supabase
        .from("case_tasks")
        .select("id, due_at, task_status")
        .eq("org_id", req.organization.id)
        .eq("case_id", recoveryCase.id)
        .eq("id", taskId)
        .eq("task_type", "FOLLOW_UP")
        .eq("assigned_to_agent_profile_id", agentProfile.id)
        .in("task_status", ["PENDING", "IN_PROGRESS"])
        .maybeSingle();
      if (taskError) {
        next(taskError);
        return;
      }
      if (!task) {
        return sendError(
          res,
          "FOLLOW_UP_NOT_FOUND",
          "The follow-up was not found or cannot be changed.",
          404
        );
      }

      if (operation === "RESCHEDULE") {
        const dueAt = String(req.body?.dueAt ?? "");
        if (!isValidIsoDateTime(dueAt)) {
          return sendError(
            res,
            "INVALID_FOLLOW_UP_DATE",
            "Provide a valid ISO follow-up date and time.",
            400
          );
        }

        const rescheduledDate = new Date(dueAt);
        if (rescheduledDate.getTime() <= Date.now()) {
          return sendError(
            res,
            "FOLLOW_UP_DATE_NOT_FUTURE",
            "The rescheduled follow-up date must be strictly in the future.",
            400
          );
        }

        if (
          task.due_at &&
          new Date(task.due_at).getTime() === rescheduledDate.getTime()
        ) {
          return sendError(
            res,
            "FOLLOW_UP_RESCHEDULE_NO_CHANGE",
            "The follow-up is already scheduled for that date and time.",
            400
          );
        }

        let rescheduleUpdate = supabase
          .from("case_tasks")
          .update({ due_at: rescheduledDate.toISOString() })
          .eq("org_id", req.organization.id)
          .eq("case_id", recoveryCase.id)
          .eq("id", taskId)
          .eq("task_type", "FOLLOW_UP")
          .eq("assigned_to_agent_profile_id", agentProfile.id)
          .in("task_status", ["PENDING", "IN_PROGRESS"]);

        if (task.due_at === null) {
          rescheduleUpdate = rescheduleUpdate.is("due_at", null);
        } else {
          rescheduleUpdate = rescheduleUpdate.eq("due_at", task.due_at);
        }

        const { data: updatedTask, error: updateError } = await rescheduleUpdate
          .select("id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, completion_notes, created_at, updated_at")
          .maybeSingle();
        if (updateError) {
          next(updateError);
          return;
        }
        if (!updatedTask) {
          return sendError(
            res,
            "FOLLOW_UP_NOT_FOUND",
            "The follow-up was not found or is no longer active.",
            409
          );
        }

        return sendSuccess(
          res,
          updatedTask,
          "Follow-up rescheduled successfully."
        );
      }

      const rawCompletionNotes = req.body?.completionNotes;
      if (
        rawCompletionNotes !== undefined &&
        rawCompletionNotes !== null &&
        typeof rawCompletionNotes !== "string"
      ) {
        return sendError(
          res,
          "INVALID_COMPLETION_NOTES",
          "Completion notes must be text.",
          400
        );
      }

      const completionNotes =
        typeof rawCompletionNotes === "string"
          ? rawCompletionNotes.trim() || null
          : null;

      if (
        completionNotes &&
        completionNotes.length > 1000
      ) {
        return sendError(
          res,
          "FOLLOW_UP_COMPLETION_NOTES_TOO_LONG",
          "Completion notes must be 1000 characters or fewer.",
          400
        );
      }

      const { data: updatedTask, error: updateError } = await supabase
        .from("case_tasks")
        .update({
          task_status: "COMPLETED",
          completion_notes: completionNotes,
        })
        .eq("org_id", req.organization.id)
        .eq("case_id", recoveryCase.id)
        .eq("id", taskId)
        .eq("task_type", "FOLLOW_UP")
        .eq("assigned_to_agent_profile_id", agentProfile.id)
        .in("task_status", ["PENDING", "IN_PROGRESS"])
        .select("id, task_title, task_description, task_type, priority, task_status, due_at, completed_at, completion_notes, created_at, updated_at")
        .maybeSingle();
      if (updateError) {
        next(updateError);
        return;
      }
      if (!updatedTask) {
        return sendError(
          res,
          "FOLLOW_UP_NOT_FOUND",
          "The follow-up was not found or is no longer active.",
          409
        );
      }

      return sendSuccess(
        res,
        updatedTask,
        "Follow-up completed successfully."
      );
    } catch (error) {
      next(error);
    }
  }
);

export default router;
