import * as React from "react"
import { NavLink, Outlet, useNavigate } from "react-router"
import { useAuth } from "../context/AuthContext"
import type { AppRole } from "../services/adapters/types"

export const ROLE_HOME: Record<AppRole, string> = {
  agent: "/worklist",
  l2_manager: "/branch",
  l1_manager: "/region",
  executive: "/governance",
}

const NAV_ITEMS: Array<{ to: string; label: string; roles: AppRole[] }> = [
  { to: "/worklist", label: "Field Worklist", roles: ["agent", "l2_manager"] },
  { to: "/branch", label: "L2 Branch Ops", roles: ["l2_manager"] },
  { to: "/region", label: "City & State Sentiment", roles: ["l1_manager", "executive"] },
  { to: "/governance", label: "Governance & Audit", roles: ["executive"] },
]

const ROLE_SWITCH_OPTIONS: Array<{ role: AppRole; label: string }> = [
  { role: "agent", label: "Agent" },
  { role: "l2_manager", label: "L2 Branch" },
  { role: "l1_manager", label: "L1 Region" },
  { role: "executive", label: "Executive" },
]

const SHOW_DEMO_SWITCHER =
  import.meta.env.DEV &&
  (import.meta.env.VITE_ENABLE_DEMO_SWITCHER === "true" || import.meta.env.MODE === "test")

const LANDING_URL = import.meta.env.VITE_LANDING_URL || "http://localhost:5173"

export function PortalShell() {
  const { staff, signOut, signInDemoRole, sessionEpoch } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [isOnline, setIsOnline] = React.useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true))

  React.useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    return () => {
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
    }
  }, [])

  if (!staff) return null

  const permittedLinks = NAV_ITEMS.filter((item) => item.roles.includes(staff.role))

  const handleRoleSwitch = async (nextRole: AppRole) => {
    await signInDemoRole(nextRole)
    navigate(ROLE_HOME[nextRole], { replace: true })
    setDrawerOpen(false)
  }

  return (
    <div className="rq-shell">
      <aside className="rq-rail" data-open={drawerOpen ? "true" : "false"}>
        <div className="rq-rail-head">
          <a href={LANDING_URL} className="rq-brand">
            RecoverIQ
          </a>
          <span className="rq-pill" style={{ background: "rgba(255,255,255,0.12)", color: "#eef2ec", borderColor: "transparent" }}>
            {staff.role}
          </span>
        </div>

        <nav aria-label="Operations" className="rq-nav-list">
          {permittedLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className="rq-nav-link"
            >
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div style={{ marginTop: "auto", display: "grid", gap: "0.75rem" }}>
          <div style={{ fontSize: "0.78rem", color: "var(--rq-deep-muted)" }}>
            Signed in as <strong style={{ color: "var(--rq-deep-ink)" }}>{staff.fullName}</strong>
            <br />
            <span>{staff.email}</span>
          </div>

          <a href={LANDING_URL} className="rq-btn" style={{ background: "rgba(255,255,255,0.08)", color: "#eef2ec", borderColor: "rgba(255,255,255,0.18)" }}>
            Marketing Site
          </a>

          <button
            type="button"
            className="rq-btn"
            onClick={async () => {
              await signOut()
              navigate("/login", { replace: true })
            }}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <div className="rq-main-area">
        <header className="rq-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <button
              type="button"
              className="rq-btn rq-mobile-toggle"
              aria-expanded={drawerOpen}
              aria-label="Toggle navigation drawer"
              onClick={() => setDrawerOpen((o) => !o)}
            >
              Menu
            </button>
            <span className={`rq-pill ${isOnline ? "rq-pill-good" : "rq-pill-warn"}`}>
              {isOnline ? "Realtime Connected" : "Offline Queue Mode"}
            </span>
            <span className="rq-pill">RBI Quiet Hours: 19:00-08:00 IST</span>
          </div>

          {SHOW_DEMO_SWITCHER ? (
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }} aria-label="Demo Role Switcher">
              <span style={{ fontSize: "0.75rem", color: "var(--rq-muted)" }}>Demo Switch:</span>
              {ROLE_SWITCH_OPTIONS.map((opt) => (
                <button
                  key={opt.role}
                  type="button"
                  className={`rq-btn ${staff.role === opt.role ? "rq-btn-primary" : ""}`}
                  style={{ padding: "0.3rem 0.65rem", fontSize: "0.76rem" }}
                  onClick={() => void handleRoleSwitch(opt.role)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}
        </header>

        <main className="rq-page-body" tabIndex={-1}>
          <Outlet key={sessionEpoch} />
        </main>
      </div>
    </div>
  )
}
