import * as React from "react"
import { Link, useNavigate } from "react-router"
import { useAuth } from "../context/AuthContext"
import type { AppRole } from "../services/adapters/types"
import { ROLE_HOME } from "../components/PortalShell"

const SHOW_DEMO_SWITCHER =
  import.meta.env.DEV &&
  (import.meta.env.VITE_ENABLE_DEMO_SWITCHER === "true" || import.meta.env.MODE === "test")

const DEMO_CARDS: Array<{ role: AppRole; title: string; subtitle: string; email: string }> = [
  { role: "agent", title: "Field Agent", subtitle: "Assigned queue, GPS check-in, STT notes, full PII", email: "agent@recoveriq.local" },
  { role: "l2_manager", title: "L2 Branch Manager", subtitle: "Pune branch allocation, broken PTP escalation, disputes", email: "l2@recoveriq.local" },
  { role: "l1_manager", title: "L1 Regional Head", subtitle: "City & State Sentiment Index, masked PII, weight proposals", email: "l1@recoveriq.local" },
  { role: "executive", title: "Executive Governance", subtitle: "Policy config editor, SHA-256 audit chain explorer", email: "exec@recoveriq.local" },
]

export function LoginPage() {
  const { signInWithPassword, signInDemoRole, error, staff } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [localError, setLocalError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (staff) {
      navigate(ROLE_HOME[staff.role], { replace: true })
    }
  }, [staff, navigate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setLocalError(null)
    try {
      await signInWithPassword(email.trim(), password)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Invalid credentials")
    } finally {
      setSubmitting(false)
    }
  }

  const handleQuickRole = async (role: AppRole) => {
    setSubmitting(true)
    setLocalError(null)
    try {
      await signInDemoRole(role)
      navigate(ROLE_HOME[role], { replace: true })
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Demo switch failed")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "2rem 1rem", background: "var(--rq-page)" }}>
      <div style={{ width: "100%", maxWidth: "780px", display: "grid", gap: "1.5rem" }}>
        <div className="rq-card" style={{ display: "grid", gap: "1rem", padding: "1.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <div>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--rq-gold)" }}>
                RecoverIQ Operations Portal
              </span>
              <h1 style={{ margin: "0.25rem 0 0", fontSize: "1.6rem" }}>RecoverIQ Staff Sign In</h1>
            </div>
            <Link to="/pay/demo" className="rq-btn rq-btn-lilac">
              Borrower Self-Cure Demo →
            </Link>
          </div>

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: "0.85rem" }}>
            <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.875rem" }}>
              <span>Staff Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="agent@recoveriq.local"
              />
            </label>
            <label style={{ display: "grid", gap: "0.3rem", fontSize: "0.875rem" }}>
              <span>Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
              />
            </label>

            {localError || error ? (
              <div role="alert" className="rq-pill rq-pill-bad" style={{ borderRadius: "8px", padding: "0.55rem 0.8rem" }}>
                {localError || error}
              </div>
            ) : null}

            <button type="submit" disabled={submitting} className="rq-btn rq-btn-primary">
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>

        {SHOW_DEMO_SWITCHER ? (
          <section className="rq-card" aria-label="Local Dev Role Switcher" style={{ background: "var(--rq-deep)", color: "var(--rq-deep-ink)" }}>
            <div style={{ marginBottom: "0.85rem" }}>
              <span style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--rq-deep-muted)" }}>
                Local Development Quick Switch (Real Supabase Auth)
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: "0.75rem" }}>
              {DEMO_CARDS.map((card) => (
                <button
                  key={card.role}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleQuickRole(card.role)}
                  style={{
                    textAlign: "left",
                    padding: "0.85rem",
                    borderRadius: "10px",
                    border: "1px solid rgba(255,255,255,0.16)",
                    background: "rgba(255,255,255,0.06)",
                    color: "var(--rq-deep-ink)",
                    cursor: "pointer",
                    display: "grid",
                    gap: "0.35rem",
                  }}
                >
                  <strong style={{ fontSize: "0.95rem" }}>{card.title}</strong>
                  <span style={{ fontSize: "0.75rem", color: "var(--rq-deep-muted)", lineHeight: 1.4 }}>{card.subtitle}</span>
                  <code style={{ fontSize: "0.7rem", color: "#cdc8f6" }}>{card.email}</code>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
