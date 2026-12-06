import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { WaypointRail } from "../../apps/landing/src/components/WaypointRail"

const SAMPLE = [
  { id: "hero-entry", label: "Overview" },
  { id: "console-stage", label: "Console" },
  { id: "benefits", label: "Why" },
]

describe("WaypointRail navigation & keyboard stepping", () => {
  it("marks the active station with aria-current='step' and triggers onSelect on click", () => {
    const onSelect = vi.fn()
    render(<WaypointRail stations={SAMPLE} activeId="console-stage" onSelect={onSelect} />)

    const nav = screen.getByRole("navigation", { name: /section depth waypoints/i })
    expect(nav).toBeInTheDocument()
    const current = screen.getByRole("button", { name: /02.*console/i })
    expect(current).toHaveAttribute("aria-current", "step")

    fireEvent.click(screen.getByRole("button", { name: /03.*why/i }))
    expect(onSelect).toHaveBeenCalledWith("benefits")
  })

  it("steps between stations only when keyboard arrow/page keys fire inside the rail", () => {
    const onSelect = vi.fn()
    render(
      <div>
        <input aria-label="Days Past Due" type="range" min={1} max={150} defaultValue={20} />
        <WaypointRail stations={SAMPLE} activeId="console-stage" onSelect={onSelect} />
      </div>,
    )

    fireEvent.keyDown(screen.getByRole("slider", { name: /days past due/i }), { key: "ArrowDown" })
    expect(onSelect).not.toHaveBeenCalled()

    const railNav = screen.getByRole("navigation", { name: /section depth waypoints/i })
    fireEvent.keyDown(railNav, { key: "ArrowDown" })
    expect(onSelect).toHaveBeenLastCalledWith("benefits")

    fireEvent.keyDown(railNav, { key: "ArrowUp" })
    expect(onSelect).toHaveBeenLastCalledWith("hero-entry")

    fireEvent.keyDown(railNav, { key: "End" })
    expect(onSelect).toHaveBeenLastCalledWith("benefits")
  })
})
