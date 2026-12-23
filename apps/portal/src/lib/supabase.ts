import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { PortalDatabase as Database } from "./portalDatabase"

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "http://127.0.0.1:54321"
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ""

let cachedClient: SupabaseClient<Database> | null = null

export function getSupabaseClient(): SupabaseClient<Database> {
  if (!cachedClient) {
    cachedClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY || "local-placeholder-key")
  }
  return cachedClient
}

export async function callEdgeFunction<T>(
  client: SupabaseClient<Database>,
  functionName: string,
  options: { method?: "GET" | "POST"; query?: Record<string, string>; body?: unknown; requireAuth?: boolean } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const { method = "POST", query, body, requireAuth = true } = options
  const url = new URL(`${SUPABASE_URL}/functions/v1/${functionName}`)
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      url.searchParams.set(k, v)
    }
  }

  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
  }

  if (requireAuth) {
    const { data } = await client.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new Error("Authentication required for edge operation")
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetchImpl(url.toString(), {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  })
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((payload as { error?: string }).error || `Edge function ${functionName} failed (${res.status})`)
  }
  return payload as T
}
