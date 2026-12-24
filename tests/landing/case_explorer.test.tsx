import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RecoveryJourney } from "../../apps/landing/src/components/RecoveryJourney"

describe("Recovery demonstration", () => {
  it("shows a different account and balance immediately on scenario change", () => {
    render(<RecoveryJourney pinned select={vi.fn()} step={0} />)
    for (const [name,amount] of [["Repeated misses","₹15,000"],["High risk case","₹55,500"],["Early overdue","₹9,200"]]) {
      fireEvent.click(screen.getByText(name))
      expect(screen.getByText(amount)).toBeVisible()
    }
  })

  it("changes the example in place and replays the journey without scrolling", () => {
    const select = vi.fn()
    render(<RecoveryJourney pinned={false} select={select} step={0} />)
    fireEvent.click(screen.getByRole("button", { name: /Next step/ }))
    expect(screen.getByText("23 / 100")).toBeVisible()
    fireEvent.click(screen.getByText("Repeated misses"))
    expect(screen.getByText("51 / 100")).toBeVisible()
    fireEvent.click(screen.getByText("High risk case"))
    expect(screen.getByText("91 / 100")).toBeVisible()
    fireEvent.click(screen.getByText("Recovery assigned"))
    expect(screen.getByText("Pune · Zone 4")).toBeVisible()
    fireEvent.click(screen.getByText("Audit recorded"))
    fireEvent.click(screen.getByText("Replay journey"))
    expect(screen.getByText("Missed instalment")).toBeVisible()
    expect(select).not.toHaveBeenCalled()
  })
})
