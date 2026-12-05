
import { Fragment, useEffect, useRef, useState } from "react";
import {
  addCaseNote,
  getCaseFollowUps,
  getRecoveryCaseDetail,
  recordContactAttempt,
  scheduleFollowUp,
  rescheduleFollowUp,
  completeFollowUp,
  getBorrowerInteractions,
  logBorrowerInteraction,
  type RecoveryCaseListItem,
  type RecoveryCaseDetail,
  type RecoveryCasesQuery,
  type RecoveryCaseFollowUp,
  type BorrowerInteraction,
} from "../services/recoveryCases";
import {
  getCaseAssistanceRequests,
  addStaffAssistanceRequestUpdate,
  type AssistanceRequest,
  type AssistanceRequestStatus,
} from "../services/assistanceRequests";
import type { DashboardSummary } from "../services/dashboard";
import type { Pagination } from "@recoveriq/shared-types";

interface DashboardProps {
  cases: RecoveryCaseListItem[];
  onRefresh: () => void;
  refreshing: boolean;
  onLogout: () => void;
  casesLoading: boolean;
  casesError: string | null;
  onRetryCases: (query: RecoveryCasesQuery) => void;
  casesWarning: string | null;
  pagination: Pagination;
  onCasesPageChange: (page: number) => void;
  casesQuery: RecoveryCasesQuery;
  onCasesQueryChange: (query: RecoveryCasesQuery) => void;
  dashboardSummary: DashboardSummary | null;
  dashboardSummaryLoading: boolean;
  dashboardSummaryError: string | null;
}
function formatWithCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

// Never assume a currency: without a valid code the amount is shown plainly and labelled.
function formatCurrency(amount: number, currency?: string | null) {
  return formatCaseOverdueAmount(amount, currency ?? null);
}

const supportedCurrencyCodes =
  typeof Intl.supportedValuesOf === "function"
    ? new Set(Intl.supportedValuesOf("currency"))
    : null;

function formatAmountWithoutCurrency(amount: number) {
  if (!Number.isFinite(amount)) return "Amount unavailable";
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount)} (currency unknown)`;
}

function formatCaseOverdueAmount(amount: number, currency: string | null) {
  const normalizedCurrency = currency?.trim().toUpperCase();
  if (
    !normalizedCurrency ||
    !/^[A-Z]{3}$/.test(normalizedCurrency) ||
    !supportedCurrencyCodes?.has(normalizedCurrency)
  ) {
    return formatAmountWithoutCurrency(amount);
  }

  try {
    return formatWithCurrency(amount, normalizedCurrency);
  } catch (error) {
    if (error instanceof RangeError) return formatAmountWithoutCurrency(amount);
    throw error;
  }
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
  }).format(date);
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function toDateTimeLocalValue(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type CaseActivityItem = {
  type: string;
  date: string | null;
  title: string;
  detail: string;
};

function getCaseActivityItems(activity: RecoveryCaseDetail["activity"]): CaseActivityItem[] {
  const items: CaseActivityItem[] = [
    ...activity.callLogs.map((item) => ({
      type: "Call",
      date: String(item.call_started_at ?? item.created_at ?? "") || null,
      title: String(item.call_outcome ?? "Call"),
      detail: [item.call_direction, item.follow_up_required ? "Follow-up required" : ""]
        .filter(Boolean)
        .map(String)
        .join(" · "),
    })),
    ...activity.visitLogs.map((item) => ({
      type: "Field visit",
      date: String(item.created_at ?? item.scheduled_at ?? "") || null,
      title: String(item.visit_status ?? "Visit"),
      detail: [item.visit_outcome, item.scheduled_at ? `Scheduled ${formatDateTime(String(item.scheduled_at))}` : ""]
        .filter(Boolean)
        .map(String)
        .join(" · "),
    })),
    ...activity.notes.map((item) => ({
      type: "Agent note",
      date: String(item.created_at ?? "") || null,
      title: String(item.note_type ?? "Note"),
      detail: String(item.note_content ?? [item.source_type ?? "Manual", item.visibility ?? "Internal"].join(" · ")),
    })),
    ...activity.tasks.map((item) => ({
      type: "Follow-up",
      date: String(item.created_at ?? item.due_at ?? "") || null,
      title: item.task_status === "PENDING" ? "Scheduled follow-up" : String(item.task_title ?? "Follow-up"),
      detail: [
        item.task_description ?? item.task_title,
        item.due_at ? `Due ${formatDateTime(String(item.due_at))}` : "",
        item.task_status,
      ].filter(Boolean).map(String).join(" · "),
    })),
    ...activity.promises.map((item) => ({
      type: "Promise to pay",
      date: String(item.recorded_at ?? item.created_at ?? "") || null,
      title: String(item.status ?? "Active"),
      detail: [
        item.promised_amount != null ? formatCurrency(Number(item.promised_amount), typeof item.currency === "string" ? item.currency : null) : "",
        item.promised_payment_date ? `Due ${formatDate(String(item.promised_payment_date))}` : "",
      ].filter(Boolean).join(" · "),
    })),
    ...activity.disputes.map((item) => ({
      type: "Dispute",
      date: String(item.raised_at ?? item.created_at ?? "") || null,
      title: String(item.dispute_category ?? "Dispute"),
      detail: [item.status, item.dispute_reference].filter(Boolean).map(String).join(" · "),
    })),
    ...activity.escalations.map((item) => ({
      type: "Escalation",
      date: String(item.created_at ?? "") || null,
      title: String(item.escalation_type ?? "Escalation"),
      detail: [item.status, item.priority].filter(Boolean).map(String).join(" · "),
    })),
    ...activity.contactAttempts.map((item) => ({
      type: "Contact attempt",
      date: String(item.attempted_at ?? item.created_at ?? "") || null,
      title: `${String(item.channel ?? "Contact").replace(/_/g, " ")}${item.direction ? ` · ${String(item.direction)}` : ""}`,
      detail: item.decision_reason
        ? String(item.decision_reason)
        : [item.compliance_decision, item.attempt_status].filter(Boolean).map(String).join(" · "),
    })),
  ];

  return items.sort((first, second) => {
    const firstTime = first.date ? Date.parse(first.date) : Number.NaN;
    const secondTime = second.date ? Date.parse(second.date) : Number.NaN;
    if (Number.isNaN(firstTime)) return Number.isNaN(secondTime) ? 0 : 1;
    if (Number.isNaN(secondTime)) return -1;
    return secondTime - firstTime;
  });
}

type FollowUpFilter = "ALL" | "OVERDUE" | "TODAY" | "UPCOMING";
type FollowUpTiming = "OVERDUE" | "TODAY" | "UPCOMING" | "NO_DATE";

function getFollowUpDayBounds(now: Date) {
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  return { todayStart: todayStart.getTime(), tomorrowStart: tomorrowStart.getTime() };
}

function getFollowUpTiming(dueAt: string | null, todayStart: number, tomorrowStart: number): FollowUpTiming {
  if (!dueAt) return "NO_DATE";
  const dueTime = new Date(dueAt).getTime();
  if (Number.isNaN(dueTime)) return "NO_DATE";
  if (dueTime < todayStart) return "OVERDUE";
  if (dueTime < tomorrowStart) return "TODAY";
  return "UPCOMING";
}

export default function Dashboard({
  cases,
  onRefresh,
  refreshing,
  onLogout,
  casesLoading,
  casesError,
  casesWarning,
  onRetryCases,
  pagination,
  onCasesPageChange,
  casesQuery,
  onCasesQueryChange,
  dashboardSummary,
  dashboardSummaryLoading,
  dashboardSummaryError,
}: DashboardProps) {
  const [search, setSearch] = useState(casesQuery.search);
  const [statusFilter, setStatusFilter] = useState(casesQuery.status);
  const [sort, setSort] = useState(casesQuery.sort);
  const casesQueryChangeRef = useRef(onCasesQueryChange);
  casesQueryChangeRef.current = onCasesQueryChange;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const skipFirstCasesQueryEffect = useRef(true);
  const casesQueryDebounceTimer = useRef<number | null>(null);
  const [activeSection, setActiveSection] = useState("Dashboard");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [caseDetail, setCaseDetail] = useState<RecoveryCaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "borrower" | "loan" | "payments" | "activity" | "interactions" | "requests" | "actions">("overview");
  const caseDetailRequestId = useRef(0);
  const [contactChannel, setContactChannel] = useState<"VOICE_CALL" | "SMS" | "WHATSAPP" | "EMAIL">("VOICE_CALL");
  const [contactOutcome, setContactOutcome] = useState<"ANSWERED" | "UNANSWERED" | "BUSY" | "INVALID_NUMBER">("ANSWERED");
  const [contactAttemptedAt, setContactAttemptedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [contactRemarks, setContactRemarks] = useState("");
  const [contactFollowUp, setContactFollowUp] = useState(false);
  const [caseNote, setCaseNote] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpDescription, setFollowUpDescription] = useState("");
  const [actionSaving, setActionSaving] = useState<"contact" | "note" | "follow-up" | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [followUps, setFollowUps] = useState<RecoveryCaseFollowUp[]>([]);
  const [followUpsLoading, setFollowUpsLoading] = useState(false);
  const [followUpsError, setFollowUpsError] = useState<string | null>(null);
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>("ALL");
  const [followUpSearch, setFollowUpSearch] = useState("");
  const [followUpAction, setFollowUpAction] = useState<
    | { mode: "RESCHEDULE"; task: RecoveryCaseFollowUp; dueAt: string }
    | { mode: "COMPLETE"; task: RecoveryCaseFollowUp; completionNotes: string }
    | null
  >(null);
  const [followUpActionSaving, setFollowUpActionSaving] = useState(false);
  const [followUpActionSuccess, setFollowUpActionSuccess] = useState<string | null>(null);
  const [followUpActionError, setFollowUpActionError] = useState<string | null>(null);
  const [interactions, setInteractions] = useState<BorrowerInteraction[]>([]);
  const [interactionsLoading, setInteractionsLoading] = useState(false);
  const [interactionsError, setInteractionsError] = useState<string | null>(null);
  const [interactionFormOpen, setInteractionFormOpen] = useState(false);
  const [interactionSaving, setInteractionSaving] = useState(false);
  const [interactionSuccess, setInteractionSuccess] = useState<string | null>(null);
  const [interactionError, setInteractionError] = useState<string | null>(null);
  const [interactionChannel, setInteractionChannel] = useState<"CALL" | "SMS" | "EMAIL" | "OTHER">("CALL");
  const [interactionOutcome, setInteractionOutcome] = useState<"ANSWERED" | "NO_RESPONSE" | "PROMISE_TO_PAY" | "DISPUTE" | "ASSISTANCE_REQUESTED" | "OTHER">("ANSWERED");
  const [interactionAt, setInteractionAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [interactionNotes, setInteractionNotes] = useState("");
  const [interactionNextAction, setInteractionNextAction] = useState("");
  const [interactionNextActionDueAt, setInteractionNextActionDueAt] = useState("");
  const [caseAssistanceRequests, setCaseAssistanceRequests] = useState<AssistanceRequest[]>([]);
  const [caseAssistanceLoading, setCaseAssistanceLoading] = useState(false);
  const [caseAssistanceError, setCaseAssistanceError] = useState<string | null>(null);
  const [caseAssistanceSuccess, setCaseAssistanceSuccess] = useState<string | null>(null);
  const [caseAssistanceSavingId, setCaseAssistanceSavingId] = useState<string | null>(null);
  const [caseAssistanceActiveId, setCaseAssistanceActiveId] = useState<string | null>(null);
  const [caseAssistanceResponse, setCaseAssistanceResponse] = useState("");
  const [caseAssistanceStatus, setCaseAssistanceStatus] = useState<AssistanceRequestStatus | "">("");
  const caseAssistanceRequestId = useRef(0);
  const interactionsRequestId = useRef(0);
  const followUpsRequestId = useRef(0);
  const highRiskCasesOnCurrentPage = cases.filter(
    (item) =>
      ["OPEN", "IN_PROGRESS", "DISPUTED"].includes(item.status.toUpperCase()) &&
      ["HIGH", "CRITICAL"].includes(item.riskAssessment?.riskLevel ?? "")
  );
  const { todayStart: followUpTodayStart, tomorrowStart: followUpTomorrowStart } = getFollowUpDayBounds(new Date());
  const followUpCounts = followUps.reduce(
    (counts, task) => {
      const timing = getFollowUpTiming(task.due_at, followUpTodayStart, followUpTomorrowStart);
      if (timing === "OVERDUE") counts.overdue += 1;
      if (timing === "TODAY") counts.today += 1;
      if (timing === "UPCOMING") counts.upcoming += 1;
      return counts;
    },
    { overdue: 0, today: 0, upcoming: 0 }
  );
  const followUpsDue = followUps.filter((task) =>
    task.due_at !== null && new Date(task.due_at).getTime() <= Date.now()
  ).length;
  const filteredFollowUps = followUps.filter((task) => {
    const timing = getFollowUpTiming(task.due_at, followUpTodayStart, followUpTomorrowStart);
    const matchesTiming = followUpFilter === "ALL" || timing === followUpFilter;
    const matchesSearch = !followUpSearch.trim() ||
      (task.case_ref ?? "").toLowerCase().includes(followUpSearch.trim().toLowerCase());
    return matchesTiming && matchesSearch;
  });
  useEffect(() => {
    if (skipFirstCasesQueryEffect.current) {
      skipFirstCasesQueryEffect.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      casesQueryDebounceTimer.current = null;
      casesQueryChangeRef.current({
        search,
        status: statusFilter,
        sort,
      });
    }, 300);
    casesQueryDebounceTimer.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (casesQueryDebounceTimer.current === timer) {
        casesQueryDebounceTimer.current = null;
      }
    };
  }, [search, statusFilter, sort]);

  const hasCaseFilters =
    search.trim().length > 0 ||
    statusFilter !== "ALL";
  const hasCaseQuery = hasCaseFilters || sort !== "DPD_DESC";

  function getSummaryMetric(value: number | undefined) {
    if (dashboardSummaryLoading) return "Loading…";
    if (dashboardSummaryError || !dashboardSummary || value === undefined) return "—";
    return value;
  }

  function clearCaseFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setSort("DPD_DESC");
  }

  async function loadCaseDetail(caseId: string) {
    const requestId = ++caseDetailRequestId.current;
    setDetailLoading(true);
    setDetailError(null);
    try {
      const result = await getRecoveryCaseDetail(caseId);
      if (!result.data) {
        throw new Error("Unable to load recovery case details.");
      }
      const detail = result.data;
      if (requestId !== caseDetailRequestId.current) return;
      setCaseDetail(detail);
    } catch (error) {
      if (requestId !== caseDetailRequestId.current) return;
      setCaseDetail(null);
      setDetailError(
        error instanceof Error
          ? error.message
          : "Unable to load recovery case details."
      );
    } finally {
      if (requestId === caseDetailRequestId.current) setDetailLoading(false);
    }
  }

  async function loadInteractions(caseId: string) {
    const requestId = ++interactionsRequestId.current;
    setInteractionsLoading(true);
    setInteractionsError(null);
    try {
      const result = await getBorrowerInteractions(caseId);
      if (!result.success || !result.data) {
        throw new Error("Unable to load borrower interactions.");
      }
      if (requestId === interactionsRequestId.current) {
        setInteractions(result.data.interactions);
      }
    } catch (error) {
      if (requestId === interactionsRequestId.current) {
        setInteractions([]);
        setInteractionsError(
          error instanceof Error
            ? error.message
            : "Unable to load borrower interactions."
        );
      }
    } finally {
      if (requestId === interactionsRequestId.current) setInteractionsLoading(false);
    }
  }

  async function loadCaseAssistanceRequests(caseId: string) {
    const requestId = ++caseAssistanceRequestId.current;
    setCaseAssistanceLoading(true);
    setCaseAssistanceError(null);
    try {
      const result = await getCaseAssistanceRequests(caseId);
      if (!result.success || !result.data) {
        throw new Error("Unable to load assistance requests.");
      }
      if (requestId === caseAssistanceRequestId.current) {
        setCaseAssistanceRequests(result.data.requests);
      }
    } catch (error) {
      if (requestId === caseAssistanceRequestId.current) {
        setCaseAssistanceError(
          error instanceof Error ? error.message : "Unable to load assistance requests."
        );
      }
    } finally {
      if (requestId === caseAssistanceRequestId.current) setCaseAssistanceLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedCaseId) return;
    const currentCaseId = selectedCaseId;
    let active = true;
    async function run() {
      if (!active) return;
      await loadCaseDetail(currentCaseId);
    }
    void run();
    return () => {
      active = false;
    };
  }, [selectedCaseId]);

  useEffect(() => {
    if (!selectedCaseId || detailTab !== "interactions") return;
    const currentCaseId = selectedCaseId;
    let active = true;
    async function run() {
      if (!active) return;
      await loadInteractions(currentCaseId);
    }
    void run();
    return () => {
      active = false;
    };
  }, [selectedCaseId, detailTab]);

  useEffect(() => {
    if (!selectedCaseId || detailTab !== "requests") return;
    const currentCaseId = selectedCaseId;
    let active = true;
    async function run() {
      if (!active) return;
      await loadCaseAssistanceRequests(currentCaseId);
    }
    void run();
    return () => {
      active = false;
    };
  }, [selectedCaseId, detailTab]);

  useEffect(() => {
    void loadFollowUps();
  }, []);

  async function loadFollowUps() {
    const requestId = ++followUpsRequestId.current;
    setFollowUpsLoading(true);
    setFollowUpsError(null);
    try {
      const result = await getCaseFollowUps();
      if (!result.success || !result.data) {
        throw new Error("Unable to load follow-ups.");
      }
      if (requestId === followUpsRequestId.current) {
        setFollowUps(result.data.followUps);
      }
    } catch (error) {
      if (requestId === followUpsRequestId.current) {
        setFollowUpsError(error instanceof Error ? error.message : "Unable to load follow-ups.");
      }
    } finally {
      if (requestId === followUpsRequestId.current) setFollowUpsLoading(false);
    }
  }

  function openCase(caseId: string) {
    setActiveSection("Recovery Cases");
    caseDetailRequestId.current += 1;
    interactionsRequestId.current += 1;
    caseAssistanceRequestId.current += 1;
    setSelectedCaseId(caseId);
    setDetailTab("overview");
    setCaseDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    setInteractions([]);
    setInteractionsError(null);
    setCaseAssistanceRequests([]);
    setCaseAssistanceError(null);
    setCaseAssistanceSuccess(null);
    setCaseAssistanceActiveId(null);
    setInteractionFormOpen(false);
    setInteractionSuccess(null);
    setInteractionError(null);
  }

  function closeCaseDetail() {
    caseDetailRequestId.current += 1;
    interactionsRequestId.current += 1;
    caseAssistanceRequestId.current += 1;
    setSelectedCaseId(null);
    setCaseDetail(null);
    setDetailError(null);
    setDetailLoading(false);
  }

  async function handleContactAttempt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCaseId || actionSaving) return;
    const attemptDate = new Date(contactAttemptedAt);
    if (!contactAttemptedAt || Number.isNaN(attemptDate.getTime())) {
      setActionError("Provide a valid attempt date and time.");
      return;
    }
    setActionSaving("contact");
    setActionError(null);
    setActionSuccess(null);
    try {
      await recordContactAttempt(selectedCaseId, {
        channel: contactChannel,
        attemptedAt: attemptDate.toISOString(),
        outcome: contactOutcome,
        remarks: contactRemarks.trim(),
        followUpRequired: contactFollowUp,
      });
      setActionSuccess("Contact attempt recorded.");
      setContactRemarks("");
      setContactFollowUp(false);
      await loadCaseDetail(selectedCaseId);
      await loadFollowUps();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to record the contact attempt.");
    } finally {
      setActionSaving(null);
    }
  }

  async function handleCaseNote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCaseId || actionSaving) return;
    setActionSaving("note");
    setActionError(null);
    setActionSuccess(null);
    try {
      await addCaseNote(selectedCaseId, caseNote.trim());
      setActionSuccess("Case note saved.");
      setCaseNote("");
      await loadCaseDetail(selectedCaseId);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to save the case note.");
    } finally {
      setActionSaving(null);
    }
  }

  async function handleFollowUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCaseId || actionSaving) return;
    const dueDate = new Date(followUpDate);
    if (!followUpDate || Number.isNaN(dueDate.getTime())) {
      setActionError("Provide a valid follow-up date and time.");
      return;
    }
    setActionSaving("follow-up");
    setActionError(null);
    setActionSuccess(null);
    try {
      await scheduleFollowUp(selectedCaseId, {
        dueAt: dueDate.toISOString(),
        description: followUpDescription.trim(),
      });
      setActionSuccess("Follow-up scheduled.");
      setFollowUpDate("");
      setFollowUpDescription("");
      await loadCaseDetail(selectedCaseId);
      await loadFollowUps();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Unable to schedule the follow-up.");
    } finally {
      setActionSaving(null);
    }
  }

  function openInteractionForm() {
    setInteractionSuccess(null);
    setInteractionError(null);
    setInteractionFormOpen(true);
  }

  function cancelInteractionForm() {
    if (interactionSaving) return;
    setInteractionFormOpen(false);
    setInteractionError(null);
  }

  async function handleInteraction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCaseId || interactionSaving) return;

    const notes = interactionNotes.trim();
    if (!notes) {
      setInteractionError("Enter an interaction summary.");
      return;
    }
    if (notes.length > 5000) {
      setInteractionError("Interaction notes must be 5000 characters or fewer.");
      return;
    }

    const interactionDate = new Date(interactionAt);
    if (!interactionAt || Number.isNaN(interactionDate.getTime())) {
      setInteractionError("Provide a valid interaction date and time.");
      return;
    }

    const nextAction = interactionNextAction.trim();
    if (nextAction.length > 1000) {
      setInteractionError("The next action must be 1000 characters or fewer.");
      return;
    }

    let nextActionDueAt: string | null = null;
    if (interactionNextActionDueAt) {
      const nextActionDate = new Date(interactionNextActionDueAt);
      if (Number.isNaN(nextActionDate.getTime())) {
        setInteractionError("Provide a valid next-action date and time.");
        return;
      }
      nextActionDueAt = nextActionDate.toISOString();
    }

    setInteractionSaving(true);
    setInteractionError(null);
    setInteractionSuccess(null);
    try {
      await logBorrowerInteraction(selectedCaseId, {
        channel: interactionChannel,
        outcome: interactionOutcome,
        interactionAt: interactionDate.toISOString(),
        notes,
        nextAction: nextAction || null,
        nextActionDueAt,
      });
      setInteractionSuccess("Borrower interaction logged.");
      setInteractionFormOpen(false);
      setInteractionNotes("");
      setInteractionNextAction("");
      setInteractionNextActionDueAt("");
      setInteractionAt(new Date().toISOString().slice(0, 16));
      await loadInteractions(selectedCaseId);
    } catch (error) {
      setInteractionError(
        error instanceof Error
          ? error.message
          : "Unable to log the borrower interaction."
      );
      await loadInteractions(selectedCaseId);
    } finally {
      setInteractionSaving(false);
    }
  }

  function getNextRequestStatuses(status: AssistanceRequestStatus): AssistanceRequestStatus[] {
    const transitions: Record<AssistanceRequestStatus, AssistanceRequestStatus[]> = {
      OPEN: ["UNDER_REVIEW", "NEEDS_INFORMATION", "RESOLVED", "CLOSED"],
      UNDER_REVIEW: ["NEEDS_INFORMATION", "RESOLVED", "CLOSED"],
      NEEDS_INFORMATION: ["UNDER_REVIEW", "RESOLVED", "CLOSED"],
      RESOLVED: ["CLOSED"],
      CLOSED: [],
    };
    return transitions[status];
  }

  async function handleAssistanceRequestUpdate(
    event: React.FormEvent<HTMLFormElement>,
    request: AssistanceRequest
  ) {
    event.preventDefault();
    if (!selectedCaseId || caseAssistanceSavingId) return;

    const response = caseAssistanceResponse.trim();
    const nextStatus =
      caseAssistanceStatus && caseAssistanceStatus !== request.status
        ? caseAssistanceStatus
        : undefined;
    if (!response && !nextStatus) {
      setCaseAssistanceError("Add a response or select a status change.");
      return;
    }

    setCaseAssistanceSavingId(request.id);
    setCaseAssistanceError(null);
    setCaseAssistanceSuccess(null);
    try {
      await addStaffAssistanceRequestUpdate(selectedCaseId, request.id, {
        response: response || undefined,
        status: nextStatus,
      });
      setCaseAssistanceResponse("");
      setCaseAssistanceStatus("");
      setCaseAssistanceActiveId(null);
      setCaseAssistanceSuccess("Request history updated.");
      await loadCaseAssistanceRequests(selectedCaseId);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to update the request.";
      await loadCaseAssistanceRequests(selectedCaseId);
      setCaseAssistanceError(message);
    } finally {
      setCaseAssistanceSavingId(null);
    }
  }

  function openReschedule(task: RecoveryCaseFollowUp) {
    setFollowUpActionSuccess(null);
    setFollowUpActionError(null);
    setFollowUpAction({
      mode: "RESCHEDULE",
      task,
      dueAt: toDateTimeLocalValue(task.due_at),
    });
  }

  function openComplete(task: RecoveryCaseFollowUp) {
    setFollowUpActionSuccess(null);
    setFollowUpActionError(null);
    setFollowUpAction({
      mode: "COMPLETE",
      task,
      completionNotes: "",
    });
  }

  function cancelFollowUpAction() {
    if (followUpActionSaving) return;
    setFollowUpAction(null);
  }

  async function handleReschedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!followUpAction || followUpAction.mode !== "RESCHEDULE" || followUpActionSaving) return;

    const dueDate = new Date(followUpAction.dueAt);
    if (!followUpAction.dueAt || Number.isNaN(dueDate.getTime())) {
      setFollowUpActionError("Provide a valid follow-up date and time.");
      return;
    }
    if (dueDate.getTime() <= Date.now()) {
      setFollowUpActionError("The rescheduled follow-up date must be in the future.");
      return;
    }

    setFollowUpActionSaving(true);
    setFollowUpActionError(null);
    setFollowUpActionSuccess(null);
    try {
      await rescheduleFollowUp(
        followUpAction.task.case_id,
        followUpAction.task.id,
        dueDate.toISOString()
      );
      setFollowUpAction(null);
      setFollowUpActionSuccess("Follow-up rescheduled.");
      await loadFollowUps();
      if (selectedCaseId === followUpAction.task.case_id) {
        await loadCaseDetail(followUpAction.task.case_id);
      }
    } catch (error) {
      setFollowUpActionError(
        error instanceof Error
          ? error.message
          : "Unable to reschedule the follow-up."
      );
      await loadFollowUps();
      if (selectedCaseId === followUpAction.task.case_id) {
        await loadCaseDetail(followUpAction.task.case_id);
      }
    } finally {
      setFollowUpActionSaving(false);
    }
  }

  async function handleComplete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!followUpAction || followUpAction.mode !== "COMPLETE" || followUpActionSaving) return;

    const completionNotes = followUpAction.completionNotes.trim();
    if (completionNotes.length > 1000) {
      setFollowUpActionError("Completion notes must be 1000 characters or fewer.");
      return;
    }

    setFollowUpActionSaving(true);
    setFollowUpActionError(null);
    setFollowUpActionSuccess(null);
    try {
      await completeFollowUp(
        followUpAction.task.case_id,
        followUpAction.task.id,
        completionNotes || undefined
      );
      setFollowUpAction(null);
      setFollowUpActionSuccess("Follow-up completed.");
      await loadFollowUps();
      if (selectedCaseId === followUpAction.task.case_id) {
        await loadCaseDetail(followUpAction.task.case_id);
      }
    } catch (error) {
      setFollowUpActionError(
        error instanceof Error
          ? error.message
          : "Unable to complete the follow-up."
      );
      await loadFollowUps();
      if (selectedCaseId === followUpAction.task.case_id) {
        await loadCaseDetail(followUpAction.task.case_id);
      }
    } finally {
      setFollowUpActionSaving(false);
    }
  }

  const selectedCase = cases.find((item) => item.id === selectedCaseId);
  const nextUnpaidEmi = caseDetail?.emis.find((emi) => !emi.paid_at) ?? null;
  const caseActivityItems = caseDetail ? getCaseActivityItems(caseDetail.activity) : [];

  return (
    <div className={`dashboard ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-head">
          <div className="brand" aria-label="RecoverIQ">
          <div className="brand-mark" aria-hidden="true">R</div>
          <div className="brand-copy">
            <h2>RecoverIQ</h2>
            <span>Recovery Operations</span>
          </div>
          </div>
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarCollapsed((current) => !current)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? "›" : "‹"}
          </button>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <nav className="nav-menu">
  <button
    className={`nav-item ${activeSection === "Dashboard" ? "active" : ""}`}
    onClick={() => { closeCaseDetail(); setActiveSection("Dashboard"); }}
  >
    <span>▦</span> Dashboard
  </button>

  <button
    className={`nav-item ${activeSection === "Recovery Cases" ? "active" : ""}`}
    onClick={() => { closeCaseDetail(); setActiveSection("Recovery Cases"); }}
  >
    <span>▤</span> Recovery Cases
  </button>

  <button
  className={`nav-item ${activeSection === "Follow-ups" ? "active" : ""}`}
  onClick={() => { closeCaseDetail(); setActiveSection("Follow-ups"); }}
>
  <span>◷</span> Follow-ups
</button>

</nav>

        <div className="sidebar-bottom">
  <div className="user-avatar">A</div>

  <div className="user-info">
    <strong>Recovery Agent</strong>
    <span>Agent Workspace</span>
  </div>

  <button
    className="logout-button"
    onClick={onLogout}
    title="Sign out"
  >
    Sign out
  </button>
</div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="breadcrumb">
              Workspace / {selectedCaseId ? "Recovery Cases / Case Details" : activeSection}
            </span>
            <h1>{selectedCaseId ? (caseDetail?.case.case_ref ?? selectedCase?.case_ref ?? "Case Details") : activeSection}</h1>
          </div>
          <div className="topbar-actions">
            <button
              className="refresh-button"
              onClick={() => {
                if (selectedCaseId) void loadCaseDetail(selectedCaseId);
                else if (activeSection === "Follow-ups") void loadFollowUps();
                else onRefresh();
              }}
              disabled={
                selectedCaseId
                  ? detailLoading
                  : activeSection === "Follow-ups"
                    ? followUpsLoading
                    : refreshing
              }
            >
              {(selectedCaseId ? detailLoading : activeSection === "Follow-ups" ? followUpsLoading : refreshing)
                ? "Refreshing..."
                : "Refresh"}
            </button>
            <div className="profile-menu">
              <button
                type="button"
                className="profile-button"
                onClick={() => setProfileMenuOpen((current) => !current)}
                aria-expanded={profileMenuOpen}
              >
                <span className="topbar-avatar">RA</span>
                <span className="profile-copy">
                  <strong>Recovery Agent</strong>
                  <small>Agent workspace</small>
                </span>
                <span aria-hidden="true">⌄</span>
              </button>
              {profileMenuOpen && (
                <div className="profile-dropdown">
                  <button type="button" onClick={onLogout}>Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <section className="dashboard-content">
          {activeSection !== "Follow-ups" && (
          <div className="welcome-section">
            <div>
              <h2>{activeSection === "Dashboard" ? "Operations overview" : activeSection}</h2>
              <p>
                {activeSection === "Dashboard"
                  ? "Monitor assigned recovery work and items requiring attention."
                  : "Manage the selected operational area."}
              </p>
            </div>
            {activeSection === "Dashboard" && (
              <span className="live-indicator">
                <span className="live-dot"></span>
                Live queue
              </span>
            )}
          </div>
            )}
          {activeSection === "Dashboard" && (
          <section className="stats-grid">
            <article className="stat-card">
              <span className="stat-label">Total recovery cases</span>
              <strong className="stat-value">{getSummaryMetric(dashboardSummary?.totalCases)}</strong>
              <span className="stat-note">In your authorized case scope</span>
            </article>

            <article className="stat-card">
              <span className="stat-label">Active cases</span>
              <strong className="stat-value">{getSummaryMetric(dashboardSummary?.activeCases)}</strong>
              <span className="stat-note">Open, in progress or disputed</span>
            </article>

            <article className="stat-card">
              <span className="stat-label">Overdue cases</span>
              <strong className="stat-value">{getSummaryMetric(dashboardSummary?.overdueCases)}</strong>
              <span className="stat-note">Active cases with DPD greater than zero</span>
            </article>

            <article className="stat-card">
              <span className="stat-label">Follow-ups due</span>
              <strong className="stat-value">{followUpsDue}</strong>
              <span className="stat-note">Pending and at or past due time</span>
            </article>
          </section>
)}

{activeSection === "Dashboard" && (
  <section className="overview-grid">
    <article className="overview-panel">
      <div className="panel-heading">
        <div>
          <h2>Collection summary</h2>
          <p>Payment orders recorded in your authorized case scope.</p>
        </div>
      </div>
      {dashboardSummaryLoading ? (
        <div className="data-unavailable">
          <strong>Loading collection summary…</strong>
          <span>Checking payment orders across your authorized cases.</span>
        </div>
      ) : dashboardSummaryError || !dashboardSummary || !dashboardSummary.collectionSummary ? (
        <div className="data-unavailable">
          <strong>Unavailable</strong>
          <span>Payment order totals could not be loaded right now.</span>
        </div>
      ) : dashboardSummary.collectionSummary.totalOrders === 0 ? (
        <div className="data-unavailable">
          <strong>No payment orders recorded</strong>
          <span>Successful and pending payment orders will appear here.</span>
        </div>
      ) : (
        <div className="collection-summary-body">
          <div className="collection-currency-list">
            {dashboardSummary.collectionSummary.byCurrency.map((entry) => (
              <div className="collection-currency-row" key={entry.currency}>
                <div>
                  <span className="collection-label">Collected ({entry.currency})</span>
                  <strong>{formatCaseOverdueAmount(entry.collectedAmount, entry.currency)}</strong>
                </div>
                <div>
                  <span className="collection-label">Pending ({entry.currency})</span>
                  <span>{formatCaseOverdueAmount(entry.pendingAmount, entry.currency)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="collection-order-counts">
            <span>{dashboardSummary.collectionSummary.successfulOrders} succeeded</span>
            <span>{dashboardSummary.collectionSummary.pendingOrders} pending</span>
            <span>{dashboardSummary.collectionSummary.failedOrders} failed</span>
          </div>
        </div>
      )}
    </article>
    <article className="overview-panel">
      <div className="panel-heading">
        <div>
          <h2>Recent case activity</h2>
          <p>Latest calls, visits, promises, and disputes across your queue.</p>
        </div>
      </div>
      {dashboardSummaryLoading ? (
        <div className="data-unavailable">
          <strong>Loading recent activity…</strong>
          <span>Fetching the latest activity across your authorized cases.</span>
        </div>
      ) : dashboardSummaryError || !dashboardSummary ? (
        <div className="data-unavailable">
          <strong>Unavailable</strong>
          <span>Recent case activity could not be loaded right now.</span>
        </div>
      ) : dashboardSummary.recentActivity.length === 0 ? (
        <div className="data-unavailable">
          <strong>No recent case activity</strong>
          <span>Calls, visits, promises, and disputes will appear here once recorded.</span>
        </div>
      ) : (
        <ul className="overview-activity-list">
          {dashboardSummary.recentActivity.map((item) => (
            <li className="overview-activity-item" key={item.id}>
              <div className="overview-activity-main">
                <span className="activity-type">{item.type}</span>
                {item.caseRef ? (
                  <button
                    type="button"
                    className="case-reference-link"
                    onClick={() => openCase(item.caseId)}
                  >
                    {item.caseRef}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="case-reference-link"
                    onClick={() => openCase(item.caseId)}
                  >
                    Open case
                  </button>
                )}
                <strong>{item.title}</strong>
                {item.detail && <span className="overview-activity-detail">{item.detail}</span>}
              </div>
              <time dateTime={item.timestamp}>{formatDateTime(item.timestamp)}</time>
            </li>
          ))}
        </ul>
      )}
    </article>
  </section>
)}
{activeSection === "Dashboard" && (
  <section className="cases-section attention-section">
    <div className="cases-heading">
      <div>
        <h2>Follow-ups requiring attention</h2>
        <p>Pending follow-ups that are due now or overdue.</p>
      </div>
      <button type="button" className="text-action" onClick={() => setActiveSection("Follow-ups")}>View all</button>
    </div>
    {followUps.filter((task) =>
      task.task_status === "PENDING" &&
      task.due_at &&
      new Date(String(task.due_at)).getTime() <= Date.now()
    ).length > 0 ? (
      <div className="attention-list">
        {followUps
          .filter((task) =>
            task.task_status === "PENDING" &&
            task.due_at &&
            new Date(String(task.due_at)).getTime() <= Date.now()
          )
          .slice(0, 5)
          .map((task) => (
            <article className="attention-item" key={String(task.id)}>
              <div>
                <strong>{String(task.task_title ?? "Agent follow-up")}</strong>
                <span>{String(task.task_description ?? "No description provided.")}</span>
              </div>
              <time>{formatDateTime(String(task.due_at))}</time>
            </article>
          ))}
      </div>
    ) : (
      <div className="panel-empty">No follow-ups are currently due or overdue.</div>
    )}
  </section>
)}
{activeSection === "Dashboard" && (
 <section className="cases-section priority-cases-section">
    <div className="cases-heading">
      <div>
        <h2>High-risk cases</h2>
        <p>Active cases assessed as High or Critical on the current Recovery Cases page.</p>
      </div>
      <span className="case-count">
        {`${highRiskCasesOnCurrentPage.length} on this page`}
      </span>
    </div>

    <div className="table-wrapper">
      <table className="cases-table priority-cases-table">
        <thead>
          <tr>
            <th>Case reference</th>
            <th>Risk score</th>
            <th>Missed EMIs</th>
            <th>Overdue amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {casesWarning ? (
            <tr>
              <td colSpan={5} className="empty-state">{casesWarning}</td>
            </tr>
          ) : highRiskCasesOnCurrentPage.length > 0 ? (
            highRiskCasesOnCurrentPage.map((item) => (
                <tr
                  key={item.id}
                  className="clickable-row"
                  onClick={() => openCase(item.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openCase(item.id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Open case ${item.case_ref}`}
                >
                  <td className="case-reference">{item.case_ref}</td>
                  <td>
                    {item.riskAssessment ? (
                      <span className={`risk-level risk-${item.riskAssessment.riskLevel.toLowerCase()}`}>
                        {item.riskAssessment.riskLevel} · {item.riskAssessment.riskScore}/100
                      </span>
                    ) : (
                      <span className="risk-not-assessed">
                        {item.riskStatus === "UNAVAILABLE" ? "Risk unavailable" : "Not assessed"}
                      </span>
                    )}
                  </td>
                  <td>{item.missed_emi_count}</td>
                  <td className="amount-cell">
                    {formatCaseOverdueAmount(item.overdue_amount, item.currency)}
                  </td>
                  <td>
                    <span className="status-badge">
                      {item.status.replace(/_/g, " ")}
                    </span>
                  </td>
                </tr>
              ))
          ) : (
            <tr>
              <td colSpan={5} className="empty-state">
                No High or Critical assessed cases on this page.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </section>
)}
          {activeSection === "Recovery Cases" && (
  <section className="cases-section recovery-cases-section">
    {selectedCaseId ? (
      <div className="case-detail">
        <div className="case-detail-header">
          <button className="back-button" type="button" onClick={closeCaseDetail}>
            ← Back to Recovery Cases
          </button>
          <div className="case-identity">
            <div className="case-identity-main">
              <span className="detail-ref-label">Borrower</span>
              <h2>{caseDetail?.borrower?.full_name ?? "Borrower information unavailable"}</h2>
              <p>Case {caseDetail?.case.case_ref ?? selectedCase?.case_ref ?? "details loading"}</p>
            </div>
            {caseDetail && (
              <div className="case-indicators" aria-label="Case status and risk assessment">
                <span className={`status-badge status-${caseDetail.case.status.toLowerCase()}`}>
                  {caseDetail.case.status.replace(/_/g, " ")}
                </span>
                {caseDetail.riskAssessment ? (
                  <span className={`risk-level risk-${caseDetail.riskAssessment.riskLevel.toLowerCase()}`}>
                    {caseDetail.riskAssessment.riskLevel} risk · {caseDetail.riskAssessment.riskScore}/100
                  </span>
                ) : <span className="risk-not-assessed">Risk assessment unavailable</span>}
              </div>
            )}
          </div>
        </div>

        {detailLoading && (
          <div className="detail-loading" role="status">
            <div className="detail-skeleton detail-skeleton-wide" />
            <div className="detail-skeleton" />
            <div className="detail-skeleton" />
          </div>
        )}

        {!detailLoading && detailError && (
          <div className="detail-error" role="alert">
            <strong>Unable to load this case</strong>
            <p>{detailError}</p>
            <button type="button" onClick={() => void loadCaseDetail(selectedCaseId)}>
              Retry
            </button>
          </div>
        )}

        {!detailLoading && !detailError && caseDetail && (
          <>
            <div className="detail-tabs" role="tablist" aria-label="Case detail sections">
              <button type="button" role="tab" aria-selected={detailTab === "overview"} className={detailTab === "overview" ? "active" : ""} onClick={() => setDetailTab("overview")}>Overview</button>
              <button type="button" role="tab" aria-selected={detailTab === "borrower"} className={detailTab === "borrower" ? "active" : ""} onClick={() => setDetailTab("borrower")}>Borrower</button>
              <button type="button" role="tab" aria-selected={detailTab === "loan"} className={detailTab === "loan" ? "active" : ""} onClick={() => setDetailTab("loan")}>Loan</button>
              <button type="button" role="tab" aria-selected={detailTab === "payments"} className={detailTab === "payments" ? "active" : ""} onClick={() => setDetailTab("payments")}>Payments</button>
              <button type="button" role="tab" aria-selected={detailTab === "activity"} className={detailTab === "activity" ? "active" : ""} onClick={() => setDetailTab("activity")}>Activity</button>
              <button type="button" role="tab" aria-selected={detailTab === "interactions"} className={detailTab === "interactions" ? "active" : ""} onClick={() => setDetailTab("interactions")}>Interactions</button>
              <button type="button" role="tab" aria-selected={detailTab === "requests"} className={detailTab === "requests" ? "active" : ""} onClick={() => setDetailTab("requests")}>Assistance & disputes</button>
              <button type="button" role="tab" aria-selected={detailTab === "actions"} className={detailTab === "actions" ? "active" : ""} onClick={() => setDetailTab("actions")}>Agent actions</button>
            </div>

            {detailTab === "overview" && (
              <div className="detail-content">
                <section className="detail-section risk-assessment">
                  {caseDetail.riskAssessment ? (
                    <>
                  <div className="risk-assessment-heading">
                    <div>
                      <h3>Explainable risk assessment</h3>
                      <p>
                        Rules-based score from available case, repayment, contact and engagement records.
                        Factor points are summed and clamped to 0–100. Bands: Low 0–24, Medium 25–49, High 50–74, Critical 75–100.
                      </p>
                    </div>
                    <span className={`risk-level risk-${caseDetail.riskAssessment.riskLevel.toLowerCase()}`}>
                      {caseDetail.riskAssessment.riskLevel}
                    </span>
                  </div>
                  <div className="risk-score-row">
                    <strong>{caseDetail.riskAssessment.riskScore}<small> / 100</small></strong>
                    <div
                      className="risk-score-track"
                      role="progressbar"
                      aria-label="Risk score"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={caseDetail.riskAssessment.riskScore}
                    >
                      <span
                        className={`risk-score-fill risk-${caseDetail.riskAssessment.riskLevel.toLowerCase()}`}
                        style={{ width: `${caseDetail.riskAssessment.riskScore}%` }}
                      />
                    </div>
                    <time dateTime={caseDetail.riskAssessment.assessedAt}>
                      Assessed {formatDateTime(caseDetail.riskAssessment.assessedAt)}
                    </time>
                  </div>
                  <div className="risk-assessment-grid">
                    <div>
                      <h4>Contributing factors</h4>
                      {caseDetail.riskAssessment.factors.length > 0 ? (
                        <ul className="risk-factor-list">
                          {caseDetail.riskAssessment.factors.map((factor) => (
                            <li className={`risk-factor risk-factor-${factor.direction.toLowerCase()}`} key={factor.code}>
                              <span>{factor.name}</span>
                              <strong>
                                {factor.contributionPoints > 0 ? "+" : ""}
                                {factor.contributionPoints} pts
                              </strong>
                              <p>{factor.description}</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="detail-empty">No validated risk factors are available for this case.</p>
                      )}
                    </div>
                    <div>
                      <h4>Recommended next actions</h4>
                      <ul className="risk-actions-list">
                        {caseDetail.riskAssessment.recommendedActions.map((action) => (
                          <li key={action}>{action}</li>
                        ))}
                      </ul>
                      <p className="risk-channel-note">
                        Suggested channels: {caseDetail.riskAssessment.recommendedChannels.map((channel) => channel.replace(/_/g, " ")).join(", ")}.
                        Recommendations are advisory; contact restrictions and approved contact windows still apply.
                      </p>
                    </div>
                  </div>
                    </>
                  ) : (
                    <>
                      <h3>Risk assessment unavailable</h3>
                      <p className="risk-channel-note">
                        {caseDetail.riskAssessmentWarning ?? "No score was generated because required case metrics are missing or invalid. Correct the case record before using a risk category."}
                      </p>
                    </>
                  )}
                </section>

                <section className="detail-section">
                  <h3>Recovery summary</h3>
                  {caseDetail.financialWarning ? (
                    <p className="risk-channel-note" role="status">{caseDetail.financialWarning}</p>
                  ) : null}
                  <div className="case-summary-grid">
                    <div className="case-summary-item case-summary-amount">
                      <span>Overdue amount</span>
                      <strong>{formatCurrency(caseDetail.case.overdue_amount, caseDetail.loan?.currency)}</strong>
                    </div>
                    <div className="case-summary-item">
                      <span>Outstanding balance</span>
                      <strong>{caseDetail.loan ? formatCurrency(caseDetail.loan.outstanding_principal, caseDetail.loan.currency) : "Not available"}</strong>
                    </div>
                    <div className="case-summary-item">
                      <span>Days past due</span>
                      <strong>{caseDetail.case.dpd} days</strong>
                    </div>
                    <div className="case-summary-item">
                      <span>Missed EMIs</span>
                      <strong>{caseDetail.case.missed_emi_count}</strong>
                    </div>
                    <div className="case-summary-item">
                      <span>Loan status</span>
                      <strong>{caseDetail.loan?.status ?? "Not available"}</strong>
                    </div>
                  </div>
                </section>

                <div className="detail-two-column">
                  <section className="detail-section detail-context">
                    <h3>Case timing</h3>
                    <div className="detail-grid detail-grid-small">
                      <div className="detail-item"><span>Case opened</span><strong>{formatDateTime(caseDetail.case.opened_at)}</strong></div>
                      <div className="detail-item"><span>Last updated</span><strong>{formatDateTime(caseDetail.case.updated_at)}</strong></div>
                    </div>
                  </section>
                  <section className="detail-section detail-context">
                    <h3>Next installment</h3>
                    {nextUnpaidEmi ? (
                      <div className="detail-grid detail-grid-small">
                        <div className="detail-item"><span>Installment</span><strong>#{nextUnpaidEmi.installment_number}</strong></div>
                        <div className="detail-item"><span>Due amount</span><strong>{formatCurrency(nextUnpaidEmi.due_amount, caseDetail.loan?.currency)}</strong></div>
                        <div className="detail-item"><span>Due date</span><strong>{formatDate(nextUnpaidEmi.due_date)}</strong></div>
                        <div className="detail-item"><span>Status</span><strong>{nextUnpaidEmi.status.replace(/_/g, " ")}</strong></div>
                      </div>
                    ) : <p className="detail-empty">No unpaid installment information is available.</p>}
                  </section>
                </div>
              </div>
            )}

            {detailTab === "borrower" && (
              <div className="detail-content">
                <section className="detail-section">
                  <h3>Borrower information</h3>
                  {caseDetail.borrower ? (
                    <>
                      <div className="borrower-profile">
                        <span className="borrower-initial" aria-hidden="true">
                          {caseDetail.borrower.full_name.trim().charAt(0).toUpperCase() || "B"}
                        </span>
                        <div>
                          <strong>{caseDetail.borrower.full_name}</strong>
                          <span>Borrower reference · {caseDetail.borrower.borrower_ref}</span>
                        </div>
                      </div>
                      <div className="detail-grid detail-grid-small">
                        <div className="detail-item"><span>Phone</span><strong>{caseDetail.borrower.phone_e164 ?? "Not available"}</strong></div>
                        <div className="detail-item"><span>Email</span><strong>{caseDetail.borrower.email ?? "Not available"}</strong></div>
                        <div className="detail-item"><span>Preferred language</span><strong>{caseDetail.borrower.preferred_language || "Not available"}</strong></div>
                        <div className="detail-item"><span>Borrower status</span><strong>{caseDetail.borrower.status}</strong></div>
                      </div>
                    </>
                  ) : <p className="detail-empty">Borrower information is not available for this case.</p>}
                </section>
              </div>
            )}

            {detailTab === "loan" && (
              <div className="detail-content">
                <section className="detail-section">
                  <h3>Loan information</h3>
                  {caseDetail.loan ? (
                    <div className="detail-grid detail-grid-small">
                      <div className="detail-item"><span>Loan reference</span><strong>{caseDetail.loan.account_ref}</strong></div>
                      {caseDetail.loan.account_number_masked && (
                        <div className="detail-item"><span>Masked account</span><strong>{caseDetail.loan.account_number_masked}</strong></div>
                      )}
                      <div className="detail-item"><span>Original loan amount</span><strong>{formatCurrency(caseDetail.loan.sanctioned_amount, caseDetail.loan.currency)}</strong></div>
                      <div className="detail-item"><span>Outstanding balance</span><strong>{formatCurrency(caseDetail.loan.outstanding_principal, caseDetail.loan.currency)}</strong></div>
                      <div className="detail-item"><span>Product</span><strong>{caseDetail.loan.product_type}</strong></div>
                      <div className="detail-item"><span>Loan status</span><strong>{caseDetail.loan.status}</strong></div>
                      <div className="detail-item"><span>Disbursement date</span><strong>{formatDate(caseDetail.loan.disbursement_date)}</strong></div>
                      <div className="detail-item"><span>Maturity date</span><strong>{formatDate(caseDetail.loan.maturity_date)}</strong></div>
                    </div>
                  ) : <p className="detail-empty">Loan information is not available for this case.</p>}
                </section>
                <section className="detail-section">
                  <h3>Installment schedule</h3>
                  {caseDetail.emis.length > 0 ? (
                    <div className="table-wrapper">
                      <table className="detail-table">
                        <thead><tr><th>Installment</th><th>Due date</th><th>Due amount</th><th>Paid amount</th><th>Status</th></tr></thead>
                        <tbody>{caseDetail.emis.map((emi) => (
                          <tr key={emi.id}>
                            <td>#{emi.installment_number}</td>
                            <td>{formatDate(emi.due_date)}</td>
                            <td>{formatCurrency(emi.due_amount, caseDetail.loan?.currency)}</td>
                            <td>{formatCurrency(emi.paid_amount, caseDetail.loan?.currency)}</td>
                            <td><span className={`status-badge status-${emi.status.toLowerCase()}`}>{emi.status.replace(/_/g, " ")}</span></td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ) : <p className="detail-empty">No installment schedule is available.</p>}
                </section>
              </div>
            )}

            {detailTab === "payments" && (
              <div className="detail-content">
                <section className="detail-section">
                  <h3>Payment history</h3>
                  {caseDetail.payments.orders.length > 0 || caseDetail.payments.transactions.length > 0 ? (
                    <div className="table-wrapper">
                      <table className="detail-table payments-table">
                        <thead>
                          <tr>
                            <th scope="col">Payment date</th>
                            <th scope="col" className="numeric-column">Amount</th>
                            <th scope="col">Status</th>
                            <th scope="col">Method / reference</th>
                          </tr>
                        </thead>
                        <tbody>
                          {caseDetail.payments.orders.length > 0
                            ? caseDetail.payments.orders.map((order) => {
                              const transaction = caseDetail.payments.transactions.find((item) => item.order_id === order.id);
                              const status = transaction?.status ?? order.status;
                              return (
                                <tr key={order.id}>
                                  <td>{formatDate(transaction?.captured_at ?? order.paid_at ?? order.created_at)}</td>
                                  <td className="numeric-column">{formatCurrency(transaction?.amount ?? order.amount, transaction?.currency ?? order.currency)}</td>
                                  <td><span className={`status-badge status-${status.toLowerCase()}`}>{status.replace(/_/g, " ")}</span></td>
                                  <td>{transaction?.payment_method ?? transaction?.provider ?? order.provider}<br /><small>{order.order_number}</small></td>
                                </tr>
                              );
                            })
                            : caseDetail.payments.transactions.map((transaction) => (
                              <tr key={transaction.id}>
                                <td>{formatDate(transaction.captured_at ?? transaction.created_at)}</td>
                                <td className="numeric-column">{formatCurrency(transaction.amount, transaction.currency)}</td>
                                <td><span className={`status-badge status-${transaction.status.toLowerCase()}`}>{transaction.status.replace(/_/g, " ")}</span></td>
                                <td>{transaction.payment_method ?? transaction.provider}<br /><small>{transaction.order_id}</small></td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="detail-empty">No payments or payment orders have been recorded.</p>}
                </section>
              </div>
            )}

            {detailTab === "requests" && (
              <div className="detail-content">
                <section className="detail-section">
                  <div className="assistance-requests-heading">
                    <div>
                      <h3>Borrower assistance & disputes</h3>
                      <p>Case {caseDetail?.case.case_ref}: requests submitted by the borrower.</p>
                    </div>
                    <button
                      type="button"
                      className="secondary-action"
                      onClick={() => selectedCaseId && void loadCaseAssistanceRequests(selectedCaseId)}
                      disabled={caseAssistanceLoading}
                    >
                      {caseAssistanceLoading ? "Refreshing..." : "Refresh"}
                    </button>
                  </div>

                  {caseAssistanceSuccess && (
                    <div className="action-success" role="status">{caseAssistanceSuccess}</div>
                  )}
                  {caseAssistanceError && (
                    <div className="action-error" role="alert">
                      <span>{caseAssistanceError}</span>
                      <button
                        type="button"
                        className="secondary-action"
                        onClick={() => selectedCaseId && void loadCaseAssistanceRequests(selectedCaseId)}
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {caseAssistanceLoading ? (
                    <p className="assistance-request-loading" role="status">Loading borrower requests...</p>
                  ) : caseAssistanceRequests.length === 0 && !caseAssistanceError ? (
                    <div className="assistance-request-empty">
                      <strong>No assistance requests for this case.</strong>
                      <span>Requests submitted by the borrower will appear here.</span>
                    </div>
                  ) : (
                    <div className="assistance-request-list">
                      {caseAssistanceRequests.map((request) => (
                        <article className="assistance-request-item" key={request.id}>
                          <div className="assistance-request-item-heading">
                            <div>
                              <span className="assistance-request-type">
                                {request.request_type.replace(/_/g, " ")}
                              </span>
                              <h4>{request.title}</h4>
                            </div>
                            <span className={`status-badge status-${request.status.toLowerCase()}`}>
                              {request.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="assistance-request-date">
                            Submitted {formatDateTime(request.created_at)}
                          </p>
                          <p className="assistance-request-description">{request.description}</p>
                          {request.preferred_resolution && (
                            <div className="assistance-request-preference">
                              <strong>Preferred resolution</strong>
                              <p>{request.preferred_resolution}</p>
                            </div>
                          )}
                          <details className="assistance-request-history-details">
                            <summary>Request history ({request.history?.length ?? 0})</summary>
                            {request.history && request.history.length > 0 ? (
                              <ol className="assistance-request-history">
                                {request.history.map((entry) => (
                                  <li key={entry.id}>
                                    <div>
                                      <strong>{entry.actor_name}</strong>
                                      <time>{formatDateTime(entry.created_at)}</time>
                                    </div>
                                    {entry.new_status && (
                                      <span>Status: {entry.new_status.replace(/_/g, " ")}</span>
                                    )}
                                    {entry.message && <p>{entry.message}</p>}
                                  </li>
                                ))}
                              </ol>
                            ) : <p>No history entries are available.</p>}
                          </details>
                          <button
                            type="button"
                            className="followup-open-button"
                            onClick={() => {
                              setCaseAssistanceError(null);
                              setCaseAssistanceSuccess(null);
                              setCaseAssistanceResponse("");
                              setCaseAssistanceStatus("");
                              setCaseAssistanceActiveId((activeId) =>
                                activeId === request.id ? null : request.id
                              );
                            }}
                            disabled={caseAssistanceSavingId !== null}
                          >
                            {caseAssistanceActiveId === request.id ? "Close update form" : "Respond / update status"}
                          </button>

                          {caseAssistanceActiveId === request.id && (
                            <form
                              className="assistance-request-update-form"
                              onSubmit={(event) => void handleAssistanceRequestUpdate(event, request)}
                            >
                              <label>
                                Staff response <span className="field-optional">(optional)</span>
                                <textarea
                                  value={caseAssistanceResponse}
                                  onChange={(event) => setCaseAssistanceResponse(event.target.value)}
                                  maxLength={5000}
                                  placeholder="Write a clear response for the borrower"
                                />
                              </label>
                              <label>
                                Update status <span className="field-optional">(optional)</span>
                                <select
                                  value={caseAssistanceStatus}
                                  onChange={(event) =>
                                    setCaseAssistanceStatus(event.target.value as AssistanceRequestStatus | "")
                                  }
                                >
                                  <option value="">Keep {request.status.replace(/_/g, " ")}</option>
                                  {getNextRequestStatuses(request.status).map((status) => (
                                    <option key={status} value={status}>{status.replace(/_/g, " ")}</option>
                                  ))}
                                </select>
                              </label>
                              <div className="assistance-request-form-actions">
                                <button
                                  type="submit"
                                  className="primary-action"
                                  disabled={caseAssistanceSavingId === request.id}
                                >
                                  {caseAssistanceSavingId === request.id ? "Saving..." : "Save update"}
                                </button>
                                <button
                                  type="button"
                                  className="secondary-action"
                                  onClick={() => {
                                    setCaseAssistanceActiveId(null);
                                    setCaseAssistanceResponse("");
                                    setCaseAssistanceStatus("");
                                  }}
                                  disabled={caseAssistanceSavingId !== null}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {detailTab === "actions" && (
              <div className="detail-content">
                {actionSuccess && <div className="action-success" role="status">{actionSuccess}</div>}
                {actionError && <div className="action-error" role="alert">{actionError}</div>}
                <div className="action-grid">
                  <section className="action-panel">
                    <h3>Record contact attempt</h3>
                    <form onSubmit={handleContactAttempt}>
                      <div className="form-row">
                        <label>Channel
                          <select value={contactChannel} onChange={(event) => setContactChannel(event.target.value as typeof contactChannel)}>
                            <option value="VOICE_CALL">Phone call</option>
                            <option value="SMS">SMS</option>
                            <option value="WHATSAPP">WhatsApp</option>
                            <option value="EMAIL">Email</option>
                          </select>
                        </label>
                        <label>Attempt date and time
                          <input type="datetime-local" value={contactAttemptedAt} onChange={(event) => setContactAttemptedAt(event.target.value)} required />
                        </label>
                      </div>
                      <label>Outcome
                        <select value={contactOutcome} onChange={(event) => setContactOutcome(event.target.value as typeof contactOutcome)}>
                          <option value="ANSWERED">Answered</option>
                          <option value="UNANSWERED">Unanswered</option>
                          <option value="BUSY">Busy</option>
                          <option value="INVALID_NUMBER">Invalid number</option>
                        </select>
                      </label>
                      <label>Remarks
                        <textarea value={contactRemarks} onChange={(event) => setContactRemarks(event.target.value)} maxLength={1000} placeholder="Short summary of the attempt" />
                      </label>
                      <label className="checkbox-label">
                        <input type="checkbox" checked={contactFollowUp} onChange={(event) => setContactFollowUp(event.target.checked)} />
                        Follow-up required
                      </label>
                      <button className="primary-action" type="submit" disabled={actionSaving !== null}>
                        {actionSaving === "contact" ? "Saving..." : "Record attempt"}
                      </button>
                    </form>
                  </section>

                  <section className="action-panel">
                    <h3>Add case note</h3>
                    <form onSubmit={handleCaseNote}>
                      <label>Case note
                        <textarea value={caseNote} onChange={(event) => setCaseNote(event.target.value)} maxLength={5000} required placeholder="Document the relevant case context" />
                      </label>
                      <button className="primary-action" type="submit" disabled={actionSaving !== null}>
                        {actionSaving === "note" ? "Saving..." : "Save note"}
                      </button>
                    </form>
                  </section>

                  <section className="action-panel">
                    <h3>Schedule follow-up</h3>
                    <form onSubmit={handleFollowUp}>
                      <label>Follow-up date and time
                        <input type="datetime-local" value={followUpDate} onChange={(event) => setFollowUpDate(event.target.value)} required />
                      </label>
                      <label>Reason or description
                        <textarea value={followUpDescription} onChange={(event) => setFollowUpDescription(event.target.value)} maxLength={1000} required placeholder="What should happen during this follow-up?" />
                      </label>
                      <button className="primary-action" type="submit" disabled={actionSaving !== null}>
                        {actionSaving === "follow-up" ? "Saving..." : "Schedule follow-up"}
                      </button>
                    </form>
                  </section>
                </div>
              </div>
            )}

            {detailTab === "interactions" && (
              <div className="detail-content">
                <section className="detail-section interaction-history-section">
                  <div className="interaction-history-heading">
                    <div>
                      <h3>Borrower interaction history</h3>
                      <p>Communication records for this recovery case.</p>
                    </div>
                    <button
                      type="button"
                      className="primary-action"
                      onClick={openInteractionForm}
                      disabled={interactionSaving || interactionFormOpen}
                    >
                      Log Interaction
                    </button>
                  </div>

                  {interactionSuccess && (
                    <div className="action-success" role="status">{interactionSuccess}</div>
                  )}
                  {interactionError && (
                    <div className="action-error" role="alert">{interactionError}</div>
                  )}

                  {interactionFormOpen && (
                    <form className="interaction-form" onSubmit={handleInteraction}>
                      <div className="form-row">
                        <label>
                          Channel
                          <select
                            value={interactionChannel}
                            onChange={(event) =>
                              setInteractionChannel(event.target.value as typeof interactionChannel)
                            }
                          >
                            <option value="CALL">Call</option>
                            <option value="SMS">SMS</option>
                            <option value="EMAIL">Email</option>
                            <option value="OTHER">Other</option>
                          </select>
                        </label>
                        <label>
                          Outcome
                          <select
                            value={interactionOutcome}
                            onChange={(event) =>
                              setInteractionOutcome(event.target.value as typeof interactionOutcome)
                            }
                          >
                            <option value="ANSWERED">Answered</option>
                            <option value="NO_RESPONSE">No response</option>
                            <option value="PROMISE_TO_PAY">Promise to pay</option>
                            <option value="DISPUTE">Dispute</option>
                            <option value="ASSISTANCE_REQUESTED">Assistance requested</option>
                            <option value="OTHER">Other</option>
                          </select>
                        </label>
                      </div>
                      <label>
                        Interaction date and time
                        <input
                          type="datetime-local"
                          value={interactionAt}
                          onChange={(event) => setInteractionAt(event.target.value)}
                          required
                        />
                      </label>
                      <label>
                        Notes / interaction summary
                        <textarea
                          value={interactionNotes}
                          onChange={(event) => setInteractionNotes(event.target.value)}
                          maxLength={5000}
                          required
                          placeholder="Summarize what happened"
                        />
                      </label>
                      <div className="form-row">
                        <label>
                          Next action <span className="field-optional">(optional)</span>
                          <input
                            value={interactionNextAction}
                            onChange={(event) => setInteractionNextAction(event.target.value)}
                            maxLength={1000}
                            placeholder="e.g. Call again"
                          />
                        </label>
                        <label>
                          Next action due date <span className="field-optional">(optional)</span>
                          <input
                            type="datetime-local"
                            value={interactionNextActionDueAt}
                            onChange={(event) =>
                              setInteractionNextActionDueAt(event.target.value)
                            }
                          />
                        </label>
                      </div>
                      <div className="interaction-form-actions">
                        <button
                          type="submit"
                          className="primary-action"
                          disabled={interactionSaving}
                        >
                          {interactionSaving ? "Saving..." : "Save interaction"}
                        </button>
                        <button
                          type="button"
                          className="secondary-action"
                          onClick={cancelInteractionForm}
                          disabled={interactionSaving}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {interactionsLoading ? (
                    <div className="interaction-loading" role="status">
                      Loading borrower interactions...
                    </div>
                  ) : interactionsError ? (
                    <div className="detail-error" role="alert">
                      <strong>Unable to load interactions</strong>
                      <p>{interactionsError}</p>
                      <button type="button" onClick={() => selectedCaseId && void loadInteractions(selectedCaseId)}>
                        Retry
                      </button>
                    </div>
                  ) : interactions.length === 0 ? (
                    <div className="interaction-empty">
                      <strong>No borrower interactions</strong>
                      <span>Communication records for this case will appear here.</span>
                    </div>
                  ) : (
                    <div className="interaction-list">
                      {interactions.map((interaction) => (
                        <article className="interaction-item" key={interaction.id}>
                          <div className="interaction-item-header">
                            <div>
                              <strong>{interaction.channel.replace(/_/g, " ")}</strong>
                              <span>{interaction.outcome.replace(/_/g, " ")}</span>
                            </div>
                            <time>{formatDateTime(interaction.interaction_at)}</time>
                          </div>
                          <p className="interaction-agent">{interaction.agent_name}</p>
                          <p className="interaction-notes">{interaction.notes}</p>
                          {(interaction.next_action || interaction.next_action_due_at) && (
                            <div className="interaction-next-action">
                              {interaction.next_action && (
                                <div>
                                  <span>Next action</span>
                                  <strong>{interaction.next_action}</strong>
                                </div>
                              )}
                              {interaction.next_action_due_at && (
                                <div>
                                  <span>Due</span>
                                  <strong>{formatDateTime(interaction.next_action_due_at)}</strong>
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {detailTab === "activity" && (
              <div className="detail-content">
                <section className="detail-section">
                  <h3>Activity timeline</h3>
                  {caseActivityItems.length > 0 ? (
                    <div className="activity-list activity-timeline">
                      {caseActivityItems.map((item, index) => (
                        <article className="activity-item activity-timeline-item" key={`${item.type}-${item.date ?? "undated"}-${index}`}>
                          <span
                            className={`activity-marker activity-marker-${item.type.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                            aria-hidden="true"
                          />
                          <div className="activity-timeline-copy">
                            <span className="activity-type">{item.type}</span>
                            <strong>{item.title}</strong>
                            {item.detail && <p>{item.detail}</p>}
                          </div>
                          <time>{formatDateTime(item.date)}</time>
                        </article>
                      ))}
                    </div>
                  ) : <p className="detail-empty">No case activity has been recorded.</p>}
                </section>
              </div>
            )}
          </>
        )}
      </div>
    ) : (
      <>
            <div className="cases-heading">
              <div>
                <h2>Recovery Cases</h2>
                <p>Review, prioritize and manage recovery cases.</p>
              </div>

              <span className="case-count">
                {pagination.total} {pagination.total === 1 ? "case" : "cases"}
              </span>
            </div>

            {casesWarning && (
              <div className="cases-warning" role="status">
                {casesWarning}
              </div>
            )}

            <div className="cases-toolbar">
              <label className="cases-search">
                <span>Search cases</span>
                <input
                  type="search"
                  placeholder="Search by case reference"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label>
                <span>Status</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="ALL">All statuses</option>
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="DISPUTED">Disputed</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </label>
              <label>
                <span>Sort by</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as typeof sort)}
                >
                  <option value="DPD_DESC">Highest DPD</option>
                  <option value="DPD_ASC">Lowest DPD</option>
                  <option value="OVERDUE_DESC">Highest overdue</option>
                  <option value="UPDATED_DESC">Recently updated</option>
                </select>
              </label>
              {hasCaseQuery && (
                <button type="button" className="clear-filters" onClick={clearCaseFilters}>
                  Clear filters
                </button>
              )}
            </div>

            <div className="table-wrapper">
              <table className="cases-table">
                <thead>
                  <tr>
                    <th scope="col">Case reference</th>
                    <th scope="col" className="numeric-column">Overdue amount</th>
                    <th scope="col" className="numeric-column">DPD</th>
                    <th scope="col" className="numeric-column">Missed EMIs</th>
                    <th scope="col">Status</th>
                    <th scope="col">Risk score</th>
                    <th scope="col">Last updated</th>
                  </tr>
                </thead>
                <tbody>
                  {casesLoading ? (
                    Array.from({ length: 5 }, (_, index) => (
                      <tr className="case-skeleton-row" key={`case-loading-${index}`} aria-hidden="true">
                        <td><span /></td><td><span /></td><td><span /></td>
                        <td><span /></td><td><span /></td><td><span /></td><td><span /></td>
                      </tr>
                    ))
                  ) : casesError ? (
                    <tr><td colSpan={7} className="empty-state case-error-cell">
                      <strong>Cases could not be loaded</strong>
                      <span>{casesError}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (casesQueryDebounceTimer.current !== null) {
                            window.clearTimeout(casesQueryDebounceTimer.current);
                            casesQueryDebounceTimer.current = null;
                          }
                          onRetryCases({
                            search,
                            status: statusFilter,
                            sort,
                          });
                        }}
                      >
                        Retry
                      </button>
                    </td></tr>
                  ) : cases.length > 0 ? (
                    cases.map((item) => {
                      return (
                        <tr
                          key={item.id}
                          className="clickable-row"
                          onClick={() => openCase(item.id)}
                        >
                          <td className="case-reference-cell">
                            <button
                              className="case-reference-link"
                              type="button"
                              aria-label={`Open case ${item.case_ref}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                openCase(item.id);
                              }}
                            >
                              {item.case_ref}
                            </button>
                            <small>{item.id}</small>
                          </td>
                          <td className="numeric-column amount-cell">{formatCaseOverdueAmount(item.overdue_amount, item.currency)}</td>
                          <td className="numeric-column">
                            <span className="dpd-badge">{item.dpd} days</span>
                          </td>
                          <td className="numeric-column">{item.missed_emi_count}</td>
                          <td><span className={`status-badge status-${item.status.toLowerCase()}`}>{item.status.replace(/_/g, " ")}</span></td>
                          <td>
                            {item.riskAssessment ? (
                              <span className={`risk-level risk-${item.riskAssessment.riskLevel.toLowerCase()}`}>
                                {item.riskAssessment.riskLevel} · {item.riskAssessment.riskScore}/100
                              </span>
                            ) : (
                              <span
                                className="risk-not-assessed"
                                title={
                                  item.riskStatus === "UNAVAILABLE"
                                    ? "The risk engine could not be read; see the warning above the table."
                                    : "Case metrics are missing or invalid, so no score was generated."
                                }
                              >
                                {item.riskStatus === "UNAVAILABLE" ? "Risk unavailable" : "Not assessed"}
                              </span>
                            )}
                          </td>
                          <td className="updated-cell">{formatDate(item.updated_at)}</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="empty-state">
                        <strong>{hasCaseFilters ? "No matching cases" : "No recovery cases"}</strong>
                        <span>
                          {hasCaseFilters
                            ? "Adjust or clear the current filters to see more results."
                            : "There are no recovery cases in the current queue."}
                        </span>
                        {hasCaseFilters && (
                          <button type="button" onClick={clearCaseFilters}>Clear filters</button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="pagination-bar">
              <span>
                {casesLoading
                  ? "Loading cases…"
                  : pagination.total === 0
                    ? "Showing 0 cases"
                    : `Showing ${(pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.total)} of ${pagination.total} cases`}
              </span>
              <div>
                <button
                  type="button"
                  disabled={casesLoading || pagination.page <= 1 || pagination.totalPages === 0}
                  onClick={() => onCasesPageChange(pagination.page - 1)}
                >
                  Previous
                </button>
                <span className="page-indicator">
                  {casesLoading
                    ? "Loading…"
                    : `Page ${pagination.totalPages === 0 ? 0 : pagination.page} of ${pagination.totalPages}`}
                </span>
                <button
                  type="button"
                  disabled={casesLoading || pagination.page >= pagination.totalPages || pagination.totalPages === 0}
                  onClick={() => onCasesPageChange(pagination.page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
      </>
    )}
  </section>)}
        </section>
        {activeSection === "Follow-ups" && (
  <section className="cases-section followups-section">
    <div className="cases-heading">
      <div>
                <h2>Follow-ups</h2>
                <p>Prioritize scheduled borrower follow-ups and open the associated case.</p>
      </div>
              <span className="case-count">
                {followUps.length} {followUps.length === 1 ? "pending task" : "pending tasks"}
              </span>
    </div>

            <div className="followup-summary" aria-label="Pending follow-up summary">
              <div><span>Overdue</span><strong>{followUpCounts.overdue}</strong></div>
              <div><span>Due today</span><strong>{followUpCounts.today}</strong></div>
              <div><span>Upcoming</span><strong>{followUpCounts.upcoming}</strong></div>
            </div>

            {followUpActionSuccess && (
              <div className="followup-action-feedback followup-action-success" role="status">
                {followUpActionSuccess}
              </div>
            )}
            {followUpActionError && (
              <div className="followup-action-feedback followup-action-error" role="alert">
                {followUpActionError}
              </div>
            )}

            {followUpsError && !followUpsLoading && (
              <div className="followup-error" role="alert">
                <div><strong>Follow-ups could not be loaded</strong><span>{followUpsError}</span></div>
                <button type="button" onClick={() => void loadFollowUps()}>Retry</button>
              </div>
            )}

            <div className="followup-toolbar">
              <label className="followup-search">
                <span>Search by case reference</span>
                <input
                  type="search"
                  value={followUpSearch}
                  onChange={(event) => setFollowUpSearch(event.target.value)}
                  placeholder="e.g. DEMO-C001"
                />
              </label>
              <label>
                <span>Show</span>
                <select
                  value={followUpFilter}
                  onChange={(event) => setFollowUpFilter(event.target.value as FollowUpFilter)}
                >
                  <option value="ALL">All follow-ups</option>
                  <option value="OVERDUE">Overdue</option>
                  <option value="TODAY">Due today</option>
                  <option value="UPCOMING">Upcoming</option>
                </select>
              </label>
              {(followUpSearch || followUpFilter !== "ALL") && (
                <button
                  type="button"
                  className="clear-filters"
                  onClick={() => {
                    setFollowUpSearch("");
                    setFollowUpFilter("ALL");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="table-wrapper">
              <table className="followups-table">
                <thead>
                  <tr>
                    <th scope="col">Case reference</th>
                    <th scope="col">Follow-up due</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Status</th>
                    <th scope="col">Priority</th>
                    <th scope="col" className="numeric-column">DPD</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {followUpsLoading ? (
                    Array.from({ length: 4 }, (_, index) => (
                      <tr className="case-skeleton-row" key={`follow-up-loading-${index}`} aria-hidden="true">
                        <td><span /></td><td><span /></td><td><span /></td>
                        <td><span /></td><td><span /></td><td><span /></td><td><span /></td>
                      </tr>
                    ))
                  ) : !followUpsError && followUps.length === 0 ? (
                    <tr><td colSpan={7} className="empty-state">
                      <strong>No pending follow-ups</strong>
                      <span>Scheduled follow-ups will appear here when they are created.</span>
                    </td></tr>
                  ) : !followUpsError && filteredFollowUps.length === 0 ? (
                    <tr><td colSpan={7} className="empty-state">
                      <strong>No matching follow-ups</strong>
                      <span>Try a different case reference or timing filter.</span>
                      <button type="button" onClick={() => { setFollowUpSearch(""); setFollowUpFilter("ALL"); }}>
                        Clear filters
                      </button>
                    </td></tr>
                  ) : !followUpsError ? (
                    filteredFollowUps.map((task) => {
                      const timing = getFollowUpTiming(task.due_at, followUpTodayStart, followUpTomorrowStart);
                      const timingLabel = timing === "NO_DATE"
                        ? "No due date"
                        : timing === "TODAY"
                          ? "Due today"
                          : timing === "OVERDUE"
                            ? "Overdue"
                            : "Upcoming";
                      const eligibleForLifecycle =
                        task.task_status === "PENDING" ||
                        task.task_status === "IN_PROGRESS";
                      return (
                        <Fragment key={task.id}>
                          <tr>
                            <td className="followup-case-cell">
                              {task.case_ref ? (
                                <button
                                  type="button"
                                  className="case-reference-link"
                                  onClick={() => openCase(task.case_id)}
                                  aria-label={`Open case ${task.case_ref}`}
                                >
                                  {task.case_ref}
                                </button>
                              ) : <span className="followup-case-unavailable">Case reference unavailable</span>}
                              <small>{task.task_title}</small>
                            </td>
                            <td>
                              <span className={`followup-due-label followup-due-${timing.toLowerCase()}`}>
                                {timingLabel}
                              </span>
                              <small className="followup-due-date">{formatDateTime(task.due_at)}</small>
                            </td>
                            <td className="followup-reason">{task.task_description || "No description provided."}</td>
                            <td><span className={`status-badge status-${task.task_status.toLowerCase()}`}>{task.task_status.replace(/_/g, " ")}</span></td>
                            <td><span className={`priority-label priority-${task.priority.toLowerCase()}`}>{task.priority}</span></td>
                            <td className="numeric-column">{task.dpd ?? "Not available"}</td>
                            <td>
                              <div className="followup-actions">
                                {task.case_ref && (
                                  <button type="button" className="followup-open-button" onClick={() => openCase(task.case_id)}>
                                    Open case
                                  </button>
                                )}
                                {eligibleForLifecycle && (
                                  <>
                                    <button
                                      type="button"
                                      className="followup-open-button"
                                      onClick={() => openReschedule(task)}
                                      disabled={followUpActionSaving}
                                    >
                                      Reschedule
                                    </button>
                                    <button
                                      type="button"
                                      className="followup-open-button followup-complete-button"
                                      onClick={() => openComplete(task)}
                                      disabled={followUpActionSaving}
                                    >
                                      Complete
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                          {followUpAction?.task.id === task.id && (
                            <tr className="followup-action-row">
                              <td colSpan={7}>
                                {followUpAction.mode === "RESCHEDULE" ? (
                                  <form className="followup-action-form" onSubmit={handleReschedule}>
                                    <label>
                                      New follow-up date and time
                                      <input
                                        type="datetime-local"
                                        value={followUpAction.dueAt}
                                        onChange={(event) =>
                                          setFollowUpAction({
                                            ...followUpAction,
                                            dueAt: event.target.value,
                                          })
                                        }
                                        required
                                      />
                                    </label>
                                    <div className="followup-action-buttons">
                                      <button type="submit" className="primary-action" disabled={followUpActionSaving}>
                                        {followUpActionSaving ? "Saving..." : "Save reschedule"}
                                      </button>
                                      <button type="button" className="followup-open-button" onClick={cancelFollowUpAction} disabled={followUpActionSaving}>
                                        Cancel
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <form className="followup-action-form followup-complete-form" onSubmit={handleComplete}>
                                    <p>Mark this follow-up as completed?</p>
                                    <label>
                                      Completion notes <span>(optional)</span>
                                      <textarea
                                        value={followUpAction.completionNotes}
                                        onChange={(event) =>
                                          setFollowUpAction({
                                            ...followUpAction,
                                            completionNotes: event.target.value,
                                          })
                                        }
                                        maxLength={1000}
                                        placeholder="Add an outcome or payment date"
                                      />
                                    </label>
                                    <div className="followup-action-buttons">
                                      <button type="submit" className="primary-action" disabled={followUpActionSaving}>
                                        {followUpActionSaving ? "Completing..." : "Complete follow-up"}
                                      </button>
                                      <button type="button" className="followup-open-button" onClick={cancelFollowUpAction} disabled={followUpActionSaving}>
                                        Cancel
                                      </button>
                                    </div>
                                  </form>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  ) : (
                    <tr><td colSpan={7} className="empty-state">
                      <strong>Follow-ups unavailable</strong>
                      <span>Retry to reload the pending task list.</span>
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="followups-footer">
              <span>
                {followUpsError
                  ? "Unable to confirm the latest follow-up data."
                  : `Showing ${filteredFollowUps.length} of ${followUps.length} pending follow-ups`}
              </span>
              <span>Completed-task management is not available in the current API.</span>
            </div>
  </section>
)}
      </main>
    </div>
  );
}
