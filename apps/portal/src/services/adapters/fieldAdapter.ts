import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@shared/database.types"
import {
  enqueueOfflineVisit,
  listOfflineVisits,
  quarantineOfflineVisit,
  removeOfflineVisit,
} from "../offline/visitOutbox"
import type {
  BorrowerNoteInput,
  DisputeInput,
  FieldAdapter,
  PtpInput,
  VisitCheckInInput,
  VisitSyncResult,
  VisitSyncSummary,
} from "./types"

function isPermanentDbRejection(code?: string): boolean {
  if (!code) return false
  return code === "42501" || code.startsWith("23")
}

export function createFieldAdapter(client: SupabaseClient<Database>): FieldAdapter {
  async function syncOfflineVisitsSummary(userId: string): Promise<VisitSyncSummary> {
    const queued = await listOfflineVisits(userId)
    let synced = 0
    let failedPermanent = 0
    let pending = 0

    for (const row of queued) {
      try {
        const { error } = await client.from("visits").upsert(
          {
            id: row.id,
            case_id: row.caseId,
            agent_id: userId,
            checked_in_at: row.checkedInAt,
            lat: row.lat,
            lng: row.lng,
            accuracy_m: row.accuracyM,
            outcome: row.outcome,
          },
          { onConflict: "id", ignoreDuplicates: true },
        )

        if (!error) {
          await removeOfflineVisit(userId, row.id)
          synced += 1
        } else if (isPermanentDbRejection(error.code)) {
          await quarantineOfflineVisit(userId, row.id, error.code ?? "DB_ERR", error.message)
          failedPermanent += 1
        } else {
          pending += 1
        }
      } catch {
        pending += 1
      }
    }

    return { synced, failedPermanent, pending }
  }

  return {
    async recordVisitCheckIn(input: VisitCheckInInput, userId: string): Promise<VisitSyncResult> {
      const id = crypto.randomUUID()
      const checkedInAt = new Date().toISOString()
      const fallbackGpsUsed = input.lat === undefined || input.lng === undefined
      const lat = input.lat ?? input.branchLat ?? 18.5204
      const lng = input.lng ?? input.branchLng ?? 73.8567
      const outcome = fallbackGpsUsed && input.outcome !== "gps_fallback_branch"
        ? `${input.outcome}_gps_fallback_branch`
        : input.outcome

      const isOffline = typeof navigator !== "undefined" && navigator.onLine === false
      if (!isOffline) {
        let upsertErr: { code?: string; message: string } | null = null
        let thrownNetwork = false
        try {
          const { error } = await client.from("visits").upsert(
            {
              id,
              case_id: input.caseId,
              agent_id: userId,
              checked_in_at: checkedInAt,
              lat,
              lng,
              accuracy_m: input.accuracyM ?? null,
              outcome,
            },
            { onConflict: "id", ignoreDuplicates: true },
          )
          upsertErr = error
        } catch {
          thrownNetwork = true
        }

        if (!thrownNetwork && !upsertErr) {
          return { id, queued: false, fallbackGpsUsed, checkedInAt }
        }
        if (upsertErr && isPermanentDbRejection(upsertErr.code)) {
          throw new Error(upsertErr.message)
        }
      }

      await enqueueOfflineVisit(userId, {
        id,
        caseId: input.caseId,
        userId,
        checkedInAt,
        lat,
        lng,
        accuracyM: input.accuracyM ?? null,
        outcome,
        status: "pending",
      })

      return { id, queued: true, fallbackGpsUsed, checkedInAt }
    },

    async syncOfflineVisits(userId: string) {
      const summary = await syncOfflineVisitsSummary(userId)
      return summary.synced
    },

    syncOfflineVisitsSummary,

    async addBorrowerNote(input: BorrowerNoteInput, userId: string) {
      const { error } = await client.from("borrower_notes").insert({
        case_id: input.caseId,
        agent_id: userId,
        body: input.body.trim(),
        language: input.language,
        source: input.source,
        sentiment: input.sentiment,
      })
      if (error) throw new Error(error.message)
    },

    async createPromiseToPay(input: PtpInput, userId: string) {
      const { error } = await client.from("promises_to_pay").insert({
        case_id: input.caseId,
        promised_date: input.promisedDate,
        promised_amount: input.promisedAmount,
        created_by: userId,
      })
      if (error) throw new Error(error.message)
    },

    async raiseDispute(input: DisputeInput, userId: string) {
      const { error } = await client.from("disputes").insert({
        case_id: input.caseId,
        raised_by: userId,
        reason: input.reason.trim(),
      })
      if (error) throw new Error(error.message)
    },
  }
}
