import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@shared/database.types"
import {
  enqueueOfflineVisit,
  listOfflineVisits,
  quarantineOfflineVisit,
  removeOfflineVisit,
} from "../offline/visitOutbox"
import { isMissingRpcError } from "./rpcCompat"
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
    const records = await listOfflineVisits(userId)
    const queued = []
    let failedPermanent = 0
    for (const row of records) {
      if (row.outcome.endsWith("gps_fallback_branch")) {
        await quarantineOfflineVisit(userId, row.id, "GPS_UNAVAILABLE", "Visit lacks a measured location")
        failedPermanent += 1
      } else {
        queued.push(row)
      }
    }
    if (queued.length === 0) {
      return { synced: 0, failedPermanent, pending: 0 }
    }

    let synced = 0
    let pending = 0

    // Prefer Shubham's idempotent sync_agent_batch(p_items) RPC when deployed; fallback gracefully to per-row visits.upsert.
    if (typeof (client as unknown as { rpc?: unknown }).rpc === "function") {
      try {
        const batch = queued.slice(0, 200)
        const pItems = batch.map((row) => ({
          kind: "visit" as const,
          id: row.id,
          case_id: row.caseId,
          checked_in_at: row.checkedInAt,
          lat: row.lat,
          lng: row.lng,
          accuracy_m: row.accuracyM,
          outcome: row.outcome,
        }))
        const { data, error } = await client.rpc("sync_agent_batch", { p_items: pItems })
        if (!error && Array.isArray(data)) {
          const byId = new Map(batch.map((r) => [r.id, r]))
          for (const item of data as Array<{ id?: string; status?: string; error?: string }>) {
            const id = item.id ?? ""
            if (!id || !byId.has(id)) continue
            if (item.status === "accepted" || item.status === "duplicate") {
              await removeOfflineVisit(userId, id)
              synced += 1
            } else if (item.status === "rejected") {
              await quarantineOfflineVisit(userId, id, "RPC_REJECTED", item.error ?? "Rejected by sync_agent_batch")
              failedPermanent += 1
            } else {
              pending += 1
            }
          }
          const untouched = Math.max(0, queued.length - batch.length)
          return { synced, failedPermanent, pending: pending + untouched }
        }
        if (error && !isMissingRpcError(error)) {
          return { synced: 0, failedPermanent, pending: queued.length }
        }
      } catch {
        // Fallback to row-by-row upsert below
      }
    }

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
      const { lat, lng, outcome } = input
      if (typeof lat !== "number" || typeof lng !== "number" ||
          !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        throw new Error("Location unavailable. Enable location access and retry the check-in.")
      }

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
          return { id, queued: false, checkedInAt }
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

      return { id, queued: true, checkedInAt }
    },

    async syncOfflineVisits(userId: string) {
      const summary = await syncOfflineVisitsSummary(userId)
      return summary.synced
    },

    syncOfflineVisitsSummary,

    async addBorrowerNote(input: BorrowerNoteInput, userId: string) {
      // Server computes sentiment, sentiment_score, and sentiment_terms from body/language per BACKEND_CONTRACT §5 & §11.
      const { error } = await client.from("borrower_notes").insert({
        case_id: input.caseId,
        agent_id: userId,
        body: input.body.trim(),
        language: input.language,
        source: input.source,
        recorded_at: new Date().toISOString(),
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
