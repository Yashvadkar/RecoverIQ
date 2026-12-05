import { openDB, type DBSchema, type IDBPDatabase } from "idb"

export interface QueuedVisitRecord {
  compositeKey: string
  id: string
  caseId: string
  userId: string
  checkedInAt: string
  lat: number
  lng: number
  accuracyM: number | null
  outcome: string
  status: "pending" | "quarantined"
  errorCode?: string
  errorMessage?: string
}

interface RecoverIqOutboxSchema extends DBSchema {
  visits: {
    key: string
    value: QueuedVisitRecord
    indexes: {
      by_user: string
    }
  }
}

const DB_NAME = "recoveriq_outbox_v1"
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<RecoverIqOutboxSchema>> | null = null

export function getOutboxNamespace(userId: string): string {
  return `rq_offline_visits:${userId}`
}

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<RecoverIqOutboxSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("visits")) {
          const store = db.createObjectStore("visits", { keyPath: "compositeKey" })
          store.createIndex("by_user", "userId", { unique: false })
        }
      },
    })
  }
  return dbPromise
}

export async function enqueueOfflineVisit(
  userId: string,
  visit: Omit<QueuedVisitRecord, "compositeKey">,
): Promise<QueuedVisitRecord> {
  const db = await getDb()
  const record: QueuedVisitRecord = {
    ...visit,
    userId,
    compositeKey: `${userId}:${visit.id}`,
  }
  const existing = await db.get("visits", record.compositeKey)
  if (!existing) {
    await db.put("visits", record)
    return record
  }
  return existing
}

export async function listOfflineVisits(userId: string, includeQuarantined = false): Promise<QueuedVisitRecord[]> {
  const db = await getDb()
  const all = await db.getAllFromIndex("visits", "by_user", userId)
  return includeQuarantined ? all : all.filter((r) => r.status === "pending")
}

export async function removeOfflineVisit(userId: string, id: string): Promise<void> {
  const db = await getDb()
  await db.delete("visits", `${userId}:${id}`)
}

export async function quarantineOfflineVisit(
  userId: string,
  id: string,
  errorCode: string,
  errorMessage: string,
): Promise<void> {
  const db = await getDb()
  const existing = await db.get("visits", `${userId}:${id}`)
  if (!existing) return
  await db.put("visits", {
    ...existing,
    status: "quarantined",
    errorCode,
    errorMessage,
  })
}

export async function clearOutboxForUser(userId: string): Promise<void> {
  const db = await getDb()
  const all = await db.getAllFromIndex("visits", "by_user", userId)
  const tx = db.transaction("visits", "readwrite")
  for (const row of all) {
    await tx.store.delete(row.compositeKey)
  }
  await tx.done
}
