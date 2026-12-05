import fs from "node:fs"
import path from "node:path"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import App from "../../apps/landing/src/App"
import { HeroPreviewDashboard } from "../../apps/landing/src/components/RecoverIQLanding"
import { EscalationMeterSection } from "../../apps/landing/src/components/EscalationMeterSection"
import { HalftoneSentimentCard } from "../../apps/landing/src/components/HalftoneSentimentCard"
import { AuditLatticePreview } from "../../apps/landing/src/components/AuditLatticePreview"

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

  it("exports HeroPreviewDashboard and links Staff Login & Borrower Pay Demo to portal", () => {
    expect(typeof HeroPreviewDashboard).toBe("function")
    render(<App />)
    const staffLinks = screen.getAllByRole("link", { name: /staff (login|portal)/i })
    expect(staffLinks.length).toBeGreaterThan(0)
    expect(staffLinks[0].getAttribute("href")).toMatch(/\/login$/)

    const payLinks = screen.getAllByRole("link", { name: /borrower pay demo/i })
    expect(payLinks.length).toBeGreaterThan(0)
    expect(payLinks[0].getAttribute("href")).toMatch(/\/pay\/demo$/)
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
})
