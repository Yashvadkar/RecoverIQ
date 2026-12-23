import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../lib/supabase"
import type { PayLinkAdapter, PublicPaySummary } from "./types"

export function createPayLinkAdapter(
  baseUrl = SUPABASE_URL,
  anonKey = SUPABASE_ANON_KEY,
  fetchImpl: typeof fetch = fetch,
): PayLinkAdapter {
  const endpoint = `${baseUrl}/functions/v1/paylink`

  async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
    const res = await fetchImpl(url, {
      ...init,
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error((payload as { error?: string }).error || `PayLink request failed (${res.status})`)
    }
    return payload as T
  }

  return {
    async fetchPublicCaseSummary(caseId: string, token: string): Promise<PublicPaySummary> {
      const url = new URL(endpoint)
      url.searchParams.set("caseId", caseId)
      if (token) url.searchParams.set("t", token)
      return requestJson<PublicPaySummary>(url.toString(), { method: "GET", cache: "no-store" })
    },

    async submitBorrowerPtp(caseId: string, token: string, promisedDate: string, promisedAmount: number): Promise<void> {
      await requestJson(endpoint, {
        method: "POST",
        body: JSON.stringify({
          action: "schedule_ptp",
          caseId,
          token,
          promisedDate,
          promisedAmount,
        }),
      })
    },

    async submitBorrowerDispute(caseId: string, token: string, reason: string) {
      await requestJson(endpoint, {
        method: "POST",
        body: JSON.stringify({ action: "submit_dispute", caseId, token, reason }),
      })
    },

    async submitBorrowerHardship(caseId: string, token: string, reason: string): Promise<void> {
      await requestJson(endpoint, {
        method: "POST",
        body: JSON.stringify({
          action: "submit_hardship",
          caseId,
          token,
          reason,
        }),
      })
    },
  }
}
