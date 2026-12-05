import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@shared/database.types"
import type { AppRole, AuthAdapter, AuthenticatedStaff } from "./types"

function resolveDemoCredentials(role: AppRole): { email: string; password: string } | null {
  if (!import.meta.env.DEV) return null
  const table: Record<AppRole, { email: string; password: string }> = {
    agent: { email: "agent@recoveriq.local", password: "RecoverIQ!Dev2026" },
    l2_manager: { email: "l2@recoveriq.local", password: "RecoverIQ!Dev2026" },
    l1_manager: { email: "l1@recoveriq.local", password: "RecoverIQ!Dev2026" },
    executive: { email: "exec@recoveriq.local", password: "RecoverIQ!Dev2026" },
  }
  return table[role]
}

export function createAuthAdapter(
  client: SupabaseClient<Database>,
  envOverride?: { isDev?: boolean; enableDemoSwitcher?: string },
): AuthAdapter {
  const isDev = envOverride?.isDev ?? import.meta.env.DEV
  const demoFlag = envOverride?.enableDemoSwitcher ?? import.meta.env.VITE_ENABLE_DEMO_SWITCHER

  async function fetchProfileForUser(userId: string, email: string): Promise<AuthenticatedStaff> {
    const { data, error } = await client
      .from("profiles")
      .select("id, full_name, role, branch_id, region_id, is_active")
      .eq("id", userId)
      .single()

    if (error || !data || !data.is_active) {
      throw new Error(error?.message || "No active staff profile found for user")
    }

    return {
      id: data.id,
      email,
      fullName: data.full_name,
      role: data.role,
      branchId: data.branch_id,
      regionId: data.region_id,
    }
  }

  return {
    async getSessionProfile() {
      const { data } = await client.auth.getSession()
      const user = data.session?.user
      if (!user) return null
      return fetchProfileForUser(user.id, user.email || "")
    },

    async signInWithPassword(email: string, password: string) {
      await client.removeAllChannels()
      await client.auth.signOut()
      const { data, error } = await client.auth.signInWithPassword({ email, password })
      if (error || !data.user) {
        throw new Error(error?.message || "Invalid email or password")
      }
      return fetchProfileForUser(data.user.id, data.user.email || email)
    },

    async signInDemoRole(role: AppRole) {
      if (!import.meta.env.DEV || !isDev || demoFlag !== "true") {
        throw new Error("Demo role switcher is disabled outside local development")
      }
      const creds = resolveDemoCredentials(role)
      if (!creds) throw new Error("Demo role switcher is disabled")
      return this.signInWithPassword(creds.email, creds.password)
    },

    async signOut() {
      await client.removeAllChannels()
      const { error } = await client.auth.signOut()
      if (error) throw new Error(error.message)
    },
  }
}
