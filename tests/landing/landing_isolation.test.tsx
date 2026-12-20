import fs from "node:fs"
import path from "node:path"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import App from "../../apps/landing/src/App"
import RecoverIQLanding, { HeroPreviewDashboard } from "../../apps/landing/src/components/RecoverIQLanding"
import { EscalationMeterSection } from "../../apps/landing/src/components/EscalationMeterSection"
import { HalftoneSentimentCard } from "../../apps/landing/src/components/HalftoneSentimentCard"
import { AuditLatticePreview } from "../../apps/landing/src/components/AuditLatticePreview"
import { resolvePortalTargets } from "../../apps/landing/src/config/portalTarget"

function collectFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  return entries.flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? collectFiles(full) : [full]
  })
}

describe("apps/landing isolation & getlayers.ai upgrades", () => {
  it("contains zero backend proxies, console imports, or Supabase credentials", () => {
    const landingRoot = path.resolve(process.cwd(), "apps/landing")
    const files = collectFiles(path.join(landingRoot, "src")).concat(path.join(landingRoot, "vite.config.ts"))
    const forbidden = ["RecoverCasesConsole", "recoveryCasesApi", "BackendConfigBar", "/api/v1", "@supabase/supabase-js", "VITE_SUPABASE_"]

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8")
      for (const token of forbidden) {
        expect(content, `Unexpected ${token} in ${file}`).not.toContain(token)
      }
    }
  })

  it("exports HeroPreviewDashboard and links Staff Login & Next.js role routes to Shubham's local portal", () => {
    expect(typeof HeroPreviewDashboard).toBe("function")
    render(<App />)
    const staffLinks = screen.getAllByRole("link", { name: /staff (login|portal)/i })
    expect(staffLinks.length).toBeGreaterThan(0)
    expect(staffLinks[0].getAttribute("href")).toBe("http://localhost:3000/login")

    expect(screen.getByRole("link", { name: /field agent app/i }).getAttribute("href")).toBe("http://localhost:3000/agent")
    expect(screen.getByRole("link", { name: /l2 branch manager/i }).getAttribute("href")).toBe("http://localhost:3000/manager")
    expect(screen.getByRole("link", { name: /executive audit/i }).getAttribute("href")).toBe("http://localhost:3000/executive")

    const viteTargets = resolvePortalTargets({ portalUrl: "http://localhost:5174", portalKind: "vite" })
    expect(viteTargets.payDemoHref).toBe("http://localhost:5174/pay/demo")
    expect(viteTargets.agentUrl).toBe("http://localhost:5174/worklist")
  })

  it("EscalationMeterSection routes dynamically between digital and field tracks", () => {
    render(<EscalationMeterSection />)
    const dpdSlider = screen.getByRole("slider", { name: /days past due/i }) as HTMLInputElement
    const emiSlider = screen.getByRole("slider", { name: /missed emis/i }) as HTMLInputElement

    fireEvent.change(dpdSlider, { target: { value: "18" } })
    fireEvent.change(emiSlider, { target: { value: "1" } })
    expect(screen.getByTestId("escalation-channel")).toHaveTextContent(/digital/i)
    expect(screen.getByTestId("escalation-default-flag")).toHaveTextContent(/non-default/i)

    fireEvent.change(dpdSlider, { target: { value: "72" } })
    fireEvent.change(emiSlider, { target: { value: "3" } })
    expect(screen.getByTestId("escalation-channel")).toHaveTextContent(/field/i)
    expect(screen.getByTestId("escalation-default-flag")).toHaveTextContent(/default flagged/i)
  })

  it("renders HalftoneSentimentCard and AuditLatticePreview with accessible semantics", () => {
    render(
      <div>
        <HalftoneSentimentCard />
        <AuditLatticePreview />
      </div>,
    )
    expect(screen.getByText(/Maharashtra/i)).toBeInTheDocument()
    expect(screen.getByText(/guard_paid_closed/i)).toBeInTheDocument()
  })

  it("mounts 11 sequential [data-station] sections with unified hero-entry console stage, plus WaypointRail", () => {
    const { container } = render(<App />)
    const stations = Array.from(container.querySelectorAll("[data-station]")).map((el) =>
      el.getAttribute("data-station"),
    )
    expect(stations).toEqual([
      "hero-entry",
      "benefits",
      "pillars",
      "architecture-previews",
      "coverage",
      "pricing",
      "faq",
      "cta",
      "operating",
      "resources",
      "footer",
    ])

    const hero = container.querySelector('[data-station="hero-entry"]')!
    expect(hero.querySelector(".ttl-merged-console-wrap")).not.toBeNull()
    expect(container.querySelector(".ttl-root")?.getAttribute("data-merged-hero")).toBe("true")
    expect(screen.getByRole("navigation", { name: /section depth waypoints/i })).toBeInTheDocument()
  })

  it("routes WaypointRail clicks and focusin on background stations to scrollTo in desktop corridor mode", () => {
    const origMatch = window.matchMedia
    const origScrollTo = window.scrollTo
    const scrollSpy = vi.fn()

    window.scrollTo = scrollSpy as unknown as typeof window.scrollTo
    window.matchMedia = ((q: string) => ({
      matches: q.includes("min-width: 900px"),
      media: q,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia

    try {
      const { unmount } = render(<App />)
      fireEvent.click(screen.getByRole("button", { name: /04 simulator/i }))
      expect(scrollSpy).toHaveBeenCalled()

      scrollSpy.mockClear()
      const dpdSlider = screen.getByRole("slider", { name: /days past due/i })
      fireEvent.focusIn(dpdSlider)
      expect(scrollSpy).toHaveBeenCalled()
      unmount()
    } finally {
      window.matchMedia = origMatch
      window.scrollTo = origScrollTo
    }
  })

  it("omits empty hero-entry when hero={null} without missing-target GSAP churn", () => {
    const origMatch = window.matchMedia
    const origScrollTo = window.scrollTo
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
    window.matchMedia = ((q: string) => ({
      matches: q.includes("min-width: 900px"),
      media: q,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia

    try {
      const { container, unmount } = render(<RecoverIQLanding hero={null} benefits={null} pricing={null} />)
      expect(container.querySelector('[data-station="hero-entry"]')).toBeNull()
      const stations = Array.from(container.querySelectorAll("[data-station]")).map((el) =>
        el.getAttribute("data-station"),
      )
      expect(stations[0]).toBe("console-stage")
      const rail = screen.getByRole("navigation", { name: /section depth waypoints/i })
      expect(within(rail).queryByRole("button", { name: /overview/i })).toBeNull()
      expect(within(rail).getByRole("button", { name: /01 console/i })).toBeInTheDocument()
      unmount()
    } finally {
      window.matchMedia = origMatch
      window.scrollTo = origScrollTo
    }
  })

  it("preserves footer right clearance CSS and avoids ScrollTrigger rebuild on internal state updates", async () => {
    const origMatch = window.matchMedia
    const origScrollTo = window.scrollTo
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
    window.matchMedia = ((q: string) => ({
      matches: q.includes("min-width: 900px"),
      media: q,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia

    const createSpy = vi.spyOn(ScrollTrigger, "create")
    const refreshSpy = vi.spyOn(ScrollTrigger, "refresh")
    try {
      const { container, unmount } = render(<RecoverIQLanding pricing={null} />)
      const styleText = container.querySelector("style")?.textContent ?? ""
      expect(styleText).not.toContain(".ttl-foot{border-top:0;padding:20px 0 0}")
      expect(styleText).toContain(".ttl-foot{border-top:0;padding-top:20px;padding-bottom:0}")
      expect(styleText).not.toMatch(/\.ttl-station-inner[^}]*overscroll-behavior/)
      expect(styleText).not.toContain("filter:blur(6px)")
      expect(styleText).toContain(".ttl-root[data-corridor=\"on\"] .ttl-corridor-station:not([data-active=\"true\"]) *")
      expect(styleText).toContain(".ttl-root[data-corridor=\"on\"] .ttl-feat:not([data-on])")
      expect(styleText).toContain("visibility:hidden")

      // Exactly 1 Pillar article has data-on active at any time
      const activePillars = Array.from(container.querySelectorAll(".ttl-feat[data-on]"))
      expect(activePillars).toHaveLength(1)
      expect(activePillars[0].getAttribute("data-feat")).toBe("0")

      const callsAfterMount = createSpy.mock.calls.length
      expect(callsAfterMount).toBe(1)

      // CSS transitionend bubbling inside root must NEVER trigger ScrollTrigger.refresh() mid-scroll
      refreshSpy.mockClear()
      fireEvent(container.querySelector(".ttl-nav")!, new Event("transitionend", { bubbles: true }))
      await new Promise((r) => setTimeout(r, 200))
      expect(refreshSpy).not.toHaveBeenCalled()

      // Hovering then clicking Nav Products button must keep it open (no hover+click double-toggle bug)
      const productsBtn = screen.getByRole("button", { name: /products/i })
      fireEvent.mouseEnter(productsBtn.parentElement!)
      fireEvent.click(productsBtn)
      expect(productsBtn.getAttribute("aria-expanded")).toBe("true")

      // Resource brief cards open a native <dialog> reader instead of no-op href="#"
      const briefCard = container.querySelector(".ttl-res-card") as HTMLElement
      expect(briefCard).toBeTruthy()
      fireEvent.click(briefCard)
      const dialogEl = container.querySelector("dialog.ttl-brief-dialog")
      expect(dialogEl).toBeTruthy()
      expect(dialogEl?.hasAttribute("open")).toBe(true)
      fireEvent.click(within(dialogEl as HTMLElement).getByRole("button", { name: /close/i }))

      // Footer legal Terms button/link opens disclosure dialog cleanly
      fireEvent.click(screen.getByRole("button", { name: /^terms$/i }))
      expect(dialogEl?.hasAttribute("open")).toBe(true)

      // Trigger internal state change via Dashboard tab switch (leaves optional props defaulted as `= {}`)
      fireEvent.click(screen.getByRole("button", { name: /^cases$/i }))
      expect(createSpy).toHaveBeenCalledTimes(callsAfterMount)
      unmount()
    } finally {
      refreshSpy.mockRestore()
      createSpy.mockRestore()
      window.matchMedia = origMatch
      window.scrollTo = origScrollTo
    }
  })
})
