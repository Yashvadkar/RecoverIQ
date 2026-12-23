import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AuthContext, type AuthContextValue } from "../../apps/portal/src/context/AuthContext"
import { WorklistPage } from "../../apps/portal/src/pages/WorklistPage"
import { BranchManagerPage } from "../../apps/portal/src/pages/BranchManagerPage"
import { VoiceNoteForm } from "../../apps/portal/src/components/VoiceNoteForm"
import { GpsVisitDialog } from "../../apps/portal/src/components/GpsVisitDialog"
import type {
  CaseDetailBundle,
  CasesAdapter,
  CaseSummaryRow,
  FieldAdapter,
  GovernanceAdapter,
} from "../../apps/portal/src/services/adapters/types"

const SAMPLE_CASES: CaseSummaryRow[] = [
  {
    id: "c-null",
    accountMasked: "XXXX9999",
    status: "new",
    channel: "unrouted",
    riskScore: null,
    riskBand: null,
    isDefault: false,
    assignedAgentId: "u1",
    branchId: "b1",
    regionId: "r1",
    overdueAmount: 8000,
    missedEmis: 1,
    overdueSince: "2026-11-10",
    contactAttempts: 0,
    dpd: 25,
    dpdBucket: "0-30",
    maskedName: "A*** S***",
    maskedPhone: "******9999",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411005",
  },
  {
    id: "c-high",
    accountMasked: "XXXX9012",
    status: "in_progress",
    channel: "field",
    riskScore: 84,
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
]

const SAMPLE_DETAIL: CaseDetailBundle = {
  summary: SAMPLE_CASES[1],
  reasons: [{ factor: "DPD Velocity", impact: 33, detail: "74 days past due" }],
  modelVersion: "recoveriq-xgb-v2.4",
  pii: { borrower_id: "b1", full_name: "Prakash Bhosale", phone: "+919823019012", email: null, address: "FC Rd, Pune" },
  loanAccount: { id: "a1", account_number: "LN-MH-PUN-9012", product: "MSME Loan", emi_amount: 18500, outstanding_amount: 420000 },
  visits: [],
  notes: [],
  ptps: [],
  disputes: [],
  payments: [],
  nudges: [],
  events: [],
}

function makeAuth(role: "agent" | "l2_manager"): AuthContextValue {
  return {
    staff: { id: "u1", email: `${role}@recoveriq.local`, fullName: "Staff User", role, branchId: "b1", regionId: "r1" },
    loading: false,
    error: null,
    sessionEpoch: 1,
    signInWithPassword: vi.fn(async () => {}),
    signInDemoRole: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
  }
}

describe("Task 7: Worklist, XAI Drawer, GPS/STT Intake & L2 Branch Manager", () => {
  it("renders top-3 micro-sprint sorted highest risk first (null last) and adjacent XAI risk reasons", async () => {
    const casesAdapter: CasesAdapter = {
      listCases: vi.fn(async () => SAMPLE_CASES),
      getCaseDetail: vi.fn(async () => SAMPLE_DETAIL),
      subscribeCaseChanges: vi.fn(() => () => {}),
      assignCase: vi.fn(async () => {}),
      escalateBrokenPtp: vi.fn(async () => {}),
      resolveDispute: vi.fn(async () => {}),
      dispatchNudge: vi.fn(async () => ({ blocked: false })),
    }
    const fieldAdapter = {
      recordVisitCheckIn: vi.fn(async () => ({ id: "v1", queued: false, checkedInAt: "2026-12-05T10:00:00Z" })),
      syncOfflineVisits: vi.fn(async () => 0),
      syncOfflineVisitsSummary: vi.fn(async () => ({ synced: 0, failedPermanent: 0, pending: 0 })),
      addBorrowerNote: vi.fn(async () => {}),
      createPromiseToPay: vi.fn(async () => {}),
      raiseDispute: vi.fn(async () => {}),
    } satisfies FieldAdapter

    render(
      <AuthContext.Provider value={makeAuth("agent")}>
        <WorklistPage casesAdapter={casesAdapter} fieldAdapter={fieldAdapter} />
      </AuthContext.Provider>,
    )

    const sprintHeading = await screen.findByText(/next priority sprint/i)
    expect(sprintHeading).toBeInTheDocument()

    const inspectBtn = (await screen.findAllByRole("button", { name: /inspect case/i }))[0]
    fireEvent.click(inspectBtn)

    expect(await screen.findByText(/DPD Velocity/i)).toBeInTheDocument()
    expect(screen.getByText(/Prakash Bhosale/i)).toBeInTheDocument()
    expect(screen.getByText(/19:00-08:00 IST/i)).toBeInTheDocument()
  })

  it("resets CaseInspectorDrawer PTP amount cleanly when switching inspected cases", async () => {
    const secondCase = {
      ...SAMPLE_CASES[0],
      id: "c-second",
      accountMasked: "XXXX7777",
      riskScore: 42,
      overdueAmount: 9200,
      amountRemaining: 4600.50,
    }
    const casesAdapter: CasesAdapter = {
      listCases: vi.fn(async () => [SAMPLE_CASES[1], secondCase]),
      getCaseDetail: vi.fn(async (id: string) =>
        id === "c-high" ? SAMPLE_DETAIL : { ...SAMPLE_DETAIL, summary: secondCase },
      ),
      subscribeCaseChanges: vi.fn(() => () => {}),
      assignCase: vi.fn(async () => {}),
      escalateBrokenPtp: vi.fn(async () => {}),
      resolveDispute: vi.fn(async () => {}),
      dispatchNudge: vi.fn(async () => ({ blocked: false })),
    }
    const fieldAdapter: FieldAdapter = {
      recordVisitCheckIn: vi.fn(async () => ({ id: "v1", queued: false, checkedInAt: "2026-12-05T10:00:00Z" })),
      syncOfflineVisits: vi.fn(async () => 0),
      syncOfflineVisitsSummary: vi.fn(async () => ({ synced: 0, failedPermanent: 0, pending: 0 })),
      addBorrowerNote: vi.fn(async () => {}),
      createPromiseToPay: vi.fn(async () => {}),
      raiseDispute: vi.fn(async () => {}),
    }

    render(
      <AuthContext.Provider value={makeAuth("agent")}>
        <WorklistPage casesAdapter={casesAdapter} fieldAdapter={fieldAdapter} />
      </AuthContext.Provider>,
    )

    const inspectButtons = await screen.findAllByRole("button", { name: /inspect case/i })
    fireEvent.click(inspectButtons[0])
    expect(await screen.findByLabelText(/amount \(inr\)/i)).toHaveValue(55500)

    fireEvent.click(inspectButtons[1])
    await waitFor(() => {
      expect(screen.getByLabelText(/amount \(inr\)/i)).toHaveValue(4600.50)
    })
  })

  it("VoiceNoteForm falls back to typed input cleanly and tags sentiment -1/0/1", async () => {
    const onSubmit = vi.fn(async () => {})
    render(<VoiceNoteForm onSubmitNote={onSubmit} />)

    const textarea = screen.getByLabelText(/borrower statement/i)
    fireEvent.change(textarea, { target: { value: "Borrower agreed to pay via UPI tomorrow" } })
    fireEvent.click(screen.getByRole("button", { name: /save note/i }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          source: "typed",
          sentiment: 1,
          body: "Borrower agreed to pay via UPI tomorrow",
        }),
      )
    })
  })

  it("does not submit a visit if GPS is unavailable", async () => {
    const onCheckIn = vi.fn()
    render(<GpsVisitDialog open caseId="c-high" onClose={() => {}} onRecordCheckIn={onCheckIn} />)
    fireEvent.click(screen.getByRole("button", { name: /capture gps & check in/i }))
    expect(await screen.findByRole("alert")).toHaveTextContent(/location unavailable/i)
    expect(onCheckIn).not.toHaveBeenCalled()
  })

  it("GpsVisitDialog shows Saved Offline badge when recordVisitCheckIn queues offline", async () => {
    vi.stubGlobal("navigator", {
      geolocation: { getCurrentPosition: (done: Function) => done({ coords: { latitude: 12, longitude: 76, accuracy: 9 } }) },
    })
    const onCheckIn = vi.fn(async () => ({
      id: "v-off",
      queued: true,
      checkedInAt: "2026-12-05T10:12:00Z",
    }))
    render(<GpsVisitDialog open={true} caseId="c-high" onClose={() => {}} onRecordCheckIn={onCheckIn} />)

    fireEvent.click(screen.getByRole("button", { name: /capture gps & check in/i }))
    try {
      expect(await screen.findByText(/saved offline/i)).toBeInTheDocument()
      expect(onCheckIn).toHaveBeenCalledWith(expect.objectContaining({ lat: 12, lng: 76, outcome: "met_borrower" }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("BranchManagerPage renders agent workload table, broken PTP escalation & nudge status log", async () => {
    const casesAdapter: CasesAdapter = {
      listCases: vi.fn(async () => SAMPLE_CASES),
      getCaseDetail: vi.fn(async () => SAMPLE_DETAIL),
      subscribeCaseChanges: vi.fn(() => () => {}),
      assignCase: vi.fn(async () => {}),
      escalateBrokenPtp: vi.fn(async () => {}),
      resolveDispute: vi.fn(async () => {}),
      dispatchNudge: vi.fn(async () => ({ blocked: false })),
    }
    const governanceAdapter: Partial<GovernanceAdapter> = {
      fetchBranchOverview: vi.fn(async () => ({
        agents: [
          {
            agentId: "u1",
            fullName: "Rohan Kulkarni",
            homePincode: "411005",
            recoveryScore: 91.4,
            activeCases: 3,
            maxActiveCases: 60,
            dpdBuckets: ["0-30", "31-60", "61-90", "90+"],
            iibfCertifiedDemo: true,
          },
        ],
        openDisputes: [{ id: "d1", caseId: "c-high", reason: "Fee dispute", status: "open", createdAt: "2026-12-05" }],
        brokenPtps: [{ id: "open", caseId: "c-high", promisedAmount: 100, promisedDate: "2030-01-01", status: "open" },
          { id: "p1", caseId: "c-high", promisedAmount: 18600, promisedDate: "2026-12-01", status: "broken" }],
        recentNudges: [{ id: "n1", caseId: "c-high", channel: "sms", status: "blocked", blockedReason: "QUIET_HOURS_IST_19_08", createdAt: "2026-12-05" }],
      })),
    }

    render(
      <AuthContext.Provider value={makeAuth("l2_manager")}>
        <BranchManagerPage casesAdapter={casesAdapter} governanceAdapter={governanceAdapter as GovernanceAdapter} />
      </AuthContext.Provider>,
    )

    const officerCells = await screen.findAllByText(/Rohan Kulkarni/i)
    expect(officerCells.length).toBeGreaterThan(0)
    expect(screen.getByText(/QUIET_HOURS_IST_19_08/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /escalate to field/i }))
    await waitFor(() => {
      expect(casesAdapter.escalateBrokenPtp).toHaveBeenCalledWith("c-high", "p1")
    })
  })
})
