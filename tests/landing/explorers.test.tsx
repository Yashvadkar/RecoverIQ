import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ArchitectureStack, DeploymentScope } from "../../apps/landing/src/components/ProductExplorers"

describe("Product examples", () => {
  it("switches architecture and deployment explanations independently", () => {
    render(<><ArchitectureStack/><DeploymentScope/></>)
    fireEvent.click(screen.getByText("Regional"))
    fireEvent.click(screen.getByText("Shared record"))
    expect(screen.getByText("Compare branches")).toBeInTheDocument()
    expect(screen.getByText(/PostgreSQL keeps/)).toBeInTheDocument()
    expect(screen.getAllByRole("button",{pressed:true})).toHaveLength(2)
  })
})
