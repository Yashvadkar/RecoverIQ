import * as React from "react"
import { getSupabaseClient } from "../lib/supabase"
import { createAuthAdapter } from "../services/adapters/authAdapter"
import type { AppRole, AuthenticatedStaff } from "../services/adapters/types"

export interface AuthContextValue {
  staff: AuthenticatedStaff | null
  loading: boolean
  error: string | null
  sessionEpoch: number
  signInWithPassword: (email: string, password: string) => Promise<void>
  signInDemoRole: (role: AppRole) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = React.useMemo(() => getSupabaseClient(), [])
  const authAdapter = React.useMemo(() => createAuthAdapter(supabase), [supabase])

  const [staff, setStaff] = React.useState<AuthenticatedStaff | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [sessionEpoch, setSessionEpoch] = React.useState(0)

  const refreshProfile = React.useCallback(async () => {
    try {
      const profile = await authAdapter.getSessionProfile()
      setStaff(profile)
      setError(null)
    } catch (err) {
      setStaff(null)
      setError(err instanceof Error ? err.message : "Failed to load profile")
    } finally {
      setLoading(false)
    }
  }, [authAdapter])

  const lastUserIdRef = React.useRef<string | null>(null)
  const switchingRef = React.useRef(false)

  React.useEffect(() => {
    void refreshProfile()
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (switchingRef.current) return
      const nextId = session?.user?.id ?? null
      if (event === "SIGNED_OUT" || nextId !== lastUserIdRef.current) {
        lastUserIdRef.current = nextId
        setSessionEpoch((n) => n + 1)
      }
      if (!session?.user) {
        setStaff(null)
        setLoading(false)
        return
      }
      if (event !== "TOKEN_REFRESHED") {
        void refreshProfile()
      }
    })
    return () => {
      sub.subscription.unsubscribe()
    }
  }, [supabase, refreshProfile])

  const signInWithPassword = React.useCallback(
    async (email: string, password: string) => {
      switchingRef.current = true
      setError(null)
      try {
        const profile = await authAdapter.signInWithPassword(email, password)
        lastUserIdRef.current = profile.id
        setStaff(profile)
        setSessionEpoch((n) => n + 1)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sign-in failed")
        throw err
      } finally {
        switchingRef.current = false
      }
    },
    [authAdapter],
  )

  const signInDemoRole = React.useCallback(
    async (role: AppRole) => {
      switchingRef.current = true
      setError(null)
      try {
        const profile = await authAdapter.signInDemoRole(role)
        lastUserIdRef.current = profile.id
        setStaff(profile)
        setSessionEpoch((n) => n + 1)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Demo switch failed")
        throw err
      } finally {
        switchingRef.current = false
      }
    },
    [authAdapter],
  )

  const signOut = React.useCallback(async () => {
    setError(null)
    setStaff(null)
    setSessionEpoch((n) => n + 1)
    await authAdapter.signOut()
  }, [authAdapter])

  return (
    <AuthContext.Provider value={{ staff, loading, error, sessionEpoch, signInWithPassword, signInDemoRole, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return ctx
}
