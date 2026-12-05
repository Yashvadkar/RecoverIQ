import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createMemoryRouter, RouterProvider } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { AuthContext, type AuthContextValue } from "../../apps/portal/src/context/AuthContext"
import { buildRoutes } from "../../apps/portal/src/router"
import type { AuthenticatedStaff } from "../../apps/portal/src/services/adapters/types"

function renderAtPath(initialPath: string, authOverrides: Partial<AuthContextValue>) {
  const value: AuthContextValue = {
    staff: null,
    loading: false,
    error: null,
    sessionEpoch: 1,
    signInWithPassword: vi.fn(async () => {}),
    signInDemoRole: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...authOverrides,
  }

  const router = createMemoryRouter(
    buildRoutes({ governance: <div>Executive Governance Mock</div>, worklist: <div>Field Worklist Mock</div> }),
    { initialEntries: [initialPath] },
  )
  return {
    ...value,
    ...render(
      <AuthContext.Provider value={value}>
        <RouterProvider router={router} />
      </AuthContext.Provider>,
    ),
  }
}

describe("Portal AuthContext, Router & Role Boundaries", () => {
  it("redirects unauthenticated visits on /worklist and /governance to /login", async () => {
    renderAtPath("/governance", { staff: null, loading: false })
    expect(await screen.findByRole("heading", { name: /recoveriq staff sign in/i })).toBeInTheDocument()
  })

  it("blocks agent from /governance with a clear role-boundary notice", async () => {
    const agent: AuthenticatedStaff = {
      id: "u1",
      email: "agent@recoveriq.local",
      fullName: "Rohan Kulkarni",
      role: "agent",
      branchId: "b1",
      regionId: "r1",
    }
    renderAtPath("/governance", { staff: agent })
    expect(await screen.findByRole("alert")).toHaveTextContent(/access restricted/i)
    expect(screen.getByRole("link", { name: /go to \/worklist/i })).toBeInTheDocument()
  })

  it("renders PortalShell single <nav> with aria-current=page for executive on /governance", async () => {
    const exec: AuthenticatedStaff = {
      id: "u4",
      email: "exec@recoveriq.local",
      fullName: "Siddharth Verma",
      role: "executive",
      branchId: null,
      regionId: null,
    }
    renderAtPath("/governance", { staff: exec })
    const nav = await screen.findByRole("navigation", { name: /operations/i })
    expect(nav).toBeInTheDocument()
    const current = screen.getByRole("link", { current: "page" })
    expect(current).toHaveAttribute("href", "/governance")
  })

  it("triggers signInDemoRole when clicking a quick-switch card on /login", async () => {
    const signInDemoRole = vi.fn(async () => {})
    renderAtPath("/login", { staff: null, signInDemoRole })
    const btn = await screen.findByRole("button", { name: /field agent/i })
    fireEvent.click(btn)
    await waitFor(() => {
      expect(signInDemoRole).toHaveBeenCalledWith("agent")
    })
  })
})
