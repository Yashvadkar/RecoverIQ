import type { createSupabaseUserClient } from "../lib/supabaseUser.js";
import { logger } from "../lib/logger.js";

type UserSupabase = ReturnType<typeof createSupabaseUserClient>;

/**
 * Postgres / PostgREST codes that mean the database is not set up for the
 * feature (missing table or column, missing privilege, stale schema cache).
 * These are deployment problems, not transient faults.
 */
const CONFIGURATION_ERROR_CODES = new Set([
  "42501", // insufficient_privilege
  "42P01", // undefined_table
  "42703", // undefined_column
  "PGRST204", // column not found in schema cache
  "PGRST205", // table not found in schema cache
]);

export const RISK_CONFIGURATION_MESSAGE =
  "Risk scores are unavailable because the database schema or access rules required by the risk engine are not configured. Cases are still listed. Apply the pending Supabase migrations and check the API logs for the failing table or column.";
export const RISK_TEMPORARY_MESSAGE =
  "Risk scores are temporarily unavailable; recovery cases are still shown.";
export const CURRENCY_UNAVAILABLE_MESSAGE =
  "Loan currency could not be read for some cases. Amounts for those cases are shown without a currency.";

export type RiskAvailability = "AVAILABLE" | "CONFIGURATION_ERROR" | "TEMPORARY_ERROR";
export type CurrencyAvailability = "AVAILABLE" | "PARTIAL" | "UNAVAILABLE";

export function isRiskConfigurationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const details = error as { code?: unknown; message?: unknown };
  if (typeof details.code === "string" && CONFIGURATION_ERROR_CODES.has(details.code)) {
    return true;
  }
  return (
    typeof details.message === "string" &&
    /permission denied|schema cache|does not exist/i.test(details.message)
  );
}

export function describeError(error: unknown) {
  const details =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown })
      : {};
  return {
    errorCode: details.code,
    errorMessage: error instanceof Error ? error.message : details.message,
    errorDetails: details.details,
    errorHint: details.hint,
  };
}

/** Logs a risk/financial read failure. Configuration problems are logged as errors. */
export function logRiskFailure(
  requestId: string | undefined,
  operation: string,
  error: unknown
) {
  const configuration = isRiskConfigurationError(error);
  const payload = { requestId, operation, configuration, ...describeError(error) };
  if (configuration) {
    logger.error(payload, "Risk/financial data is not readable: database schema or access is not configured");
  } else {
    logger.warn(payload, "Risk/financial data is temporarily unavailable");
  }
}

export interface LoanCurrencyLookup {
  /** Valid ISO-4217-shaped codes read from loan_accounts.currency. Never defaulted. */
  currencyByLoanId: Map<string, string>;
  /** True when the lookup itself failed (as opposed to rows being absent). */
  failed: boolean;
}

/**
 * Reads loan currency independently of the risk engine. A loan with no
 * readable row (RLS/grant) or an invalid code is simply absent from the map;
 * no currency is ever invented.
 */
export async function lookupLoanCurrencies(
  supabase: UserSupabase,
  orgId: string,
  loanIds: string[],
  requestId?: string
): Promise<LoanCurrencyLookup> {
  const currencyByLoanId = new Map<string, string>();
  if (loanIds.length === 0) return { currencyByLoanId, failed: false };

  const { data, error } = await supabase
    .from("loan_accounts")
    .select("id, currency")
    .eq("org_id", orgId)
    .in("id", loanIds);

  if (error) {
    logRiskFailure(requestId, "case currency lookup", error);
    return { currencyByLoanId, failed: true };
  }
  for (const loan of data ?? []) {
    const code = typeof loan.currency === "string" ? loan.currency.trim().toUpperCase() : "";
    if (/^[A-Z]{3}$/.test(code)) currencyByLoanId.set(loan.id, code);
  }
  return { currencyByLoanId, failed: false };
}
