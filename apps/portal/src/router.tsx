import * as React from "react"
import { createBrowserRouter, Link, Navigate, type RouteObject } from "react-router"
import { PortalShell, ROLE_HOME } from "./components/PortalShell"
import { useAuth } from "./context/AuthContext"
import { BranchManagerPage } from "./pages/BranchManagerPage"
import { GovernancePage } from "./pages/GovernancePage"
import { LoginPage } from "./pages/LoginPage"
import { PublicPayPage } from "./pages/PublicPayPage"
import { RegionSentimentPage } from "./pages/RegionSentimentPage"
import { WorklistPage } from "./pages/WorklistPage"
import type { AppRole } from "./services/adapters/types"

function IndexRedirect() {
  const { staff, loading } = useAuth()
  if (loading) return <div style={{ padding: "2rem" }}>Checking session...</div>
  return <Navigate to={staff ? ROLE_HOME[staff.role] : "/login"} replace />
}

function RequireRole({
  allowed,
  children,
}: {
  allowed: AppRole[]
  children: React.ReactNode
}) {
  const { staff, loading } = useAuth()
  if (loading) return <div style={{ padding: "2rem" }}>Loading role permissions...</div>
  if (!staff) return <Navigate to="/login" replace />
  if (!allowed.includes(staff.role)) {
    const home = ROLE_HOME[staff.role]
    return (
      <section role="alert" className="rq-card" style={{ display: "grid", gap: "0.75rem", maxWidth: "560px" }}>
        <h2 style={{ margin: 0, fontSize: "1.2rem", color: "var(--rq-bad)" }}>Access Restricted by Role Policy</h2>
        <p style={{ margin: 0, color: "var(--rq-muted)" }}>
          Active role <strong>{staff.role}</strong> does not have permission for this operational view.
        </p>
        <div>
          <Link to={home} className="rq-btn rq-btn-primary">
            Go to {home}
          </Link>
        </div>
      </section>
    )
  }
  return <>{children}</>
}

function RequireStaffShell() {
  const { staff, loading } = useAuth()
  if (loading) return <div style={{ padding: "2rem" }}>Authenticating...</div>
  if (!staff) return <Navigate to="/login" replace />
  return <PortalShell />
}

export interface RoutePagesOverride {
  worklist?: React.ReactNode
  branch?: React.ReactNode
  region?: React.ReactNode
  governance?: React.ReactNode
  pay?: React.ReactNode
}

export function buildRoutes(pages: RoutePagesOverride = {}): RouteObject[] {
  return [
    { path: "/", element: <IndexRedirect /> },
    { path: "/login", element: <LoginPage /> },
    { path: "/pay/:caseId", element: pages.pay ?? <PublicPayPage /> },
    {
      element: <RequireStaffShell />,
      children: [
        {
          path: "/worklist",
          element: <RequireRole allowed={["agent", "l2_manager"]}>{pages.worklist ?? <WorklistPage />}</RequireRole>,
        },
        {
          path: "/branch",
          element: <RequireRole allowed={["l2_manager"]}>{pages.branch ?? <BranchManagerPage />}</RequireRole>,
        },
        {
          path: "/region",
          element: <RequireRole allowed={["l1_manager", "executive"]}>{pages.region ?? <RegionSentimentPage />}</RequireRole>,
        },
        {
          path: "/governance",
          element: <RequireRole allowed={["executive"]}>{pages.governance ?? <GovernancePage />}</RequireRole>,
        },
      ],
    },
    { path: "*", element: <IndexRedirect /> },
  ]
}

export function createPortalRouter(pages: RoutePagesOverride = {}) {
  return createBrowserRouter(buildRoutes(pages))
}
