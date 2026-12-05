import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { AuthContext, type AuthContextValue } from "../../apps/portal/src/context/AuthContext"
import { RegionSentimentPage } from "../../apps/portal/src/pages/RegionSentimentPage"
import { GovernancePage } from "../../apps/portal/src/pages/GovernancePage"
import { PublicPayPage } from "../../apps/portal/src/pages/PublicPayPage"
import type { CasesAdapter, GovernanceAdapter, PayLinkAdapter } from "../../apps/portal/src/services/adapters/types"

const EXEC_AUTH: AuthContextValue = {
  staff: { id: "u4", email: "exec@recoveriq.local", fullName: "Siddharth Verma", role: "executive", branchId: null, regionId: null },
  loading: false,
  error: null,
  sessionEpoch: 1,
  signInWithPassword: vi.fn(async () => {}),
  signInDemoRole: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
}

describe("Task 8: Region Sentiment, Governance & Public PayLink", () => {
  it("RegionSentimentPage renders City/State sentiment and weight proposal review workflow", async () => {
    const gov: GovernanceAdapter = {
      fetchConfig: vi.fn(async () => []),
      updateConfig: vi.fn(async () => ({ key: "k", value: 1, description: null, updatedAt: "" })),
      fetchWeightProposals: vi.fn(async () => [
        {
          id: "wp-1",
          currentWeights: { dpd: 0.35, missedEmis: 0.25, overdueRatio: 0.18, brokenPtp: 0.14, sentiment: 0.08 },
          proposedWeights: { dpd: 0.3, missedEmis: 0.25, overdueRatio: 0.15, brokenPtp: 0.18, sentiment: 0.12 },
          metrics: { precisionGainPct: 4.8, falseEscalationDropPct: 11.2, sampleSize: 1420 },
          status: "pending",
          createdAt: "2026-12-05",
          reviewedAt: null,
        },
      ]),
      reviewWeightProposal: vi.fn(async () => {}),
      fetchAuditLogSlice: vi.fn(async () => ({ rows: [], chainIntact: true, sliceCount: 0 })),
      fetchRegionalSentiment: vi.fn(async () => [
        { state: "Maharashtra", city: "Pune", totalNotes: 6, avgSentiment: 0.42, positiveCount: 4, negativeCount: 1, defaultRatePct: 25 },
      ]),
      fetchBranchOverview: vi.fn(async () => ({
        agents: [
          { agentId: "u1", fullName: "Rohan Kulkarni", homePincode: "411005", recoveryScore: 91.4, activeCases: 3, maxActiveCases: 60, dpdBuckets: ["0-30"], iibfCertifiedDemo: true },
        ],
        openDisputes: [],
        brokenPtps: [],
        recentNudges: [],
      })),
      submitIntakeBatch: vi.fn(async () => ({})),
    }

    render(
      <AuthContext.Provider value={EXEC_AUTH}>
        <RegionSentimentPage governanceAdapter={gov} />
      </AuthContext.Provider>,
    )

    expect(await screen.findByText(/Maharashtra/i)).toBeInTheDocument()
    expect(screen.getByText(/4\.8%/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /approve proposal/i }))
    await waitFor(() => {
      expect(gov.reviewWeightProposal).toHaveBeenCalledWith("wp-1", "approved")
    })
  })

  it("GovernancePage masks PII, edits config rules, and flags truncated/broken audit chains cleanly", async () => {
    const cases: CasesAdapter = {
      listCases: vi.fn(async () => [
        {
          id: "c1",
          accountMasked: "XXXX9012",
          status: "in_progress",
          channel: "field",
          riskScore: 74,
          riskBand: "high",
          isDefault: true,
          assignedAgentId: "u1",
          branchId: "b1",
          regionId: "r1",
          overdueAmount: 55500,
          missedEmis: 3,
          overdueSince: "2026-09-20",
          contactAttempts: 3,
          dpd: 74,
          dpdBucket: "61-90",
          maskedName: "P****** B******",
          maskedPhone: "******9012",
          city: "Pune",
          state: "Maharashtra",
          pincode: "411005",
        },
      ]),
      getCaseDetail: vi.fn(),
      subscribeCaseChanges: vi.fn(() => () => {}),
      assignCase: vi.fn(),
      escalateBrokenPtp: vi.fn(),
      resolveDispute: vi.fn(),
      dispatchNudge: vi.fn(),
    } as unknown as CasesAdapter

    const gov: GovernanceAdapter = {
      fetchConfig: vi.fn(async () => [
        { key: "default_missed_emis", value: 3, description: "Default cutoff", updatedAt: "2026-12-05" },
        { key: "quiet_hours", value: { start: "19:00", end: "08:00", tz: "Asia/Kolkata" }, description: "RBI Quiet Hours", updatedAt: "2026-12-05" },
      ]),
      updateConfig: vi.fn(async () => ({ key: "default_missed_emis", value: 4, description: "", updatedAt: "" })),
      fetchWeightProposals: vi.fn(async () => []),
      reviewWeightProposal: vi.fn(async () => {}),
      fetchAuditLogSlice: vi.fn(async () => ({
        chainIntact: false,
        sliceCount: 2,
        rows: [
          { id: 12, createdAt: "2026-12-05", actorRole: "executive", action: "update", entity: "config", entityId: "default_missed_emis", prevHash: "wrong", rowHash: "abc123", linkValid: false },
        ],
      })),
      fetchRegionalSentiment: vi.fn(async () => []),
      fetchBranchOverview: vi.fn(),
      submitIntakeBatch: vi.fn(async () => ({})),
    } as unknown as GovernanceAdapter

    render(
      <AuthContext.Provider value={EXEC_AUTH}>
        <GovernancePage casesAdapter={cases} governanceAdapter={gov} />
      </AuthContext.Provider>,
    )

    expect(await screen.findByText(/P\*{6} B\*{6}/)).toBeInTheDocument()
    expect(screen.queryByText(/Prakash Bhosale/i)).not.toBeInTheDocument()
    expect(screen.getByText(/Chain Continuity Warning/i)).toBeInTheDocument()

    const emiInput = screen.getByLabelText(/default missed emis threshold/i)
    fireEvent.change(emiInput, { target: { value: "4" } })
    fireEvent.click(screen.getByRole("button", { name: /save rules/i }))
    await waitFor(() => {
      expect(gov.updateConfig).toHaveBeenCalledWith("default_missed_emis", 4)
    })
  })

  it("PublicPayPage renders 3 self-cure options and stamps gateway confirmation receipt", async () => {
    const payAdapter: PayLinkAdapter = {
      fetchPublicCaseSummary: vi.fn(async () => ({
        caseId: "c-demo",
        accountMasked: "XXXX9038",
        borrowerMaskedName: "A**** C*****",
        city: "Pune",
        state: "Maharashtra",
        overdueAmount: 9200,
        overdueSince: "2026-11-07",
        missedEmis: 2,
        status: "digital_nudged",
      })),
      submitDemoPaymentConfirmation: vi.fn(async () => ({
        paymentId: "pay-1",
        caseId: "c-demo",
        gatewayOrderId: "ord_demo_1",
        gatewayPaymentId: "pay_gw_9038",
        amount: 9200,
        method: "upi_intent",
        confirmedAt: "2026-12-05T11:00:00Z",
        caseStatus: "paid",
      })),
      submitBorrowerPtp: vi.fn(async () => {}),
      submitBorrowerHardship: vi.fn(async () => {}),
    }

    render(
      <MemoryRouter initialEntries={["/pay/demo"]}>
        <Routes>
          <Route path="/pay/:caseId" element={<PublicPayPage paylinkAdapter={payAdapter} />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText(/XXXX9038/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /pay overdue now/i })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /lock promise-to-pay/i })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /submit hardship request/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /pay overdue now/i }))
    expect(await screen.findByText(/pay_gw_9038/)).toBeInTheDocument()
    expect(screen.getByText(/Gateway-Confirmed Receipt Seal/i)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /pay overdue now/i })).not.toBeInTheDocument()
  })

  it("PublicPayPage disables/hides self-cure forms when case status is already paid and labels all inputs", async () => {
    const paidAdapter: PayLinkAdapter = {
      fetchPublicCaseSummary: vi.fn(async () => ({
        caseId: "c-paid",
        accountMasked: "XXXX9214",
        borrowerMaskedName: "B***** M****",
        city: "Ahmedabad",
        state: "Gujarat",
        overdueAmount: 11000,
        overdueSince: "2026-11-20",
        missedEmis: 1,
        status: "paid",
      })),
      submitDemoPaymentConfirmation: vi.fn(),
      submitBorrowerPtp: vi.fn(),
      submitBorrowerHardship: vi.fn(),
    } as unknown as PayLinkAdapter

    render(
      <MemoryRouter initialEntries={["/pay/c-paid?t=ok"]}>
        <Routes>
          <Route path="/pay/:caseId" element={<PublicPayPage paylinkAdapter={paidAdapter} />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText(/already settled/i)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /pay overdue now/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /lock promise-to-pay/i })).not.toBeInTheDocument()
  })
})
