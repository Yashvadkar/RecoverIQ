"use client"

// Teal Treasury Landing — a complete treasury / cash-management landing page in
// one file, on cream paper with a deep-teal ink and an olive-gold accent.
//
// The hero holds a working product: a dashboard that tilts flat as you scroll,
// where you can move money between accounts (balances, the cash-breakdown bar
// and the floating "Internal transfer" card all follow), read the activity
// ledger and morph the balance chart between ranges. Below it: a statement that
// inks in word by word, stats that count up, a sticky feature stage that morphs
// between three live scenes (account setup, a phone with a credit-line request,
// unified reporting), an FDIC coverage calculator over 500 partner banks, a
// dark pricing block with a cost comparison, questions, a pointer-lit call to
// action whose button morphs into an email field, an operating-account card
// with a dial that turns with the page, resources and a footer.
//
// Motion is GSAP + ScrollTrigger, scoped to this root and reverted on unmount.
// Everything is drawn here: the dashboard, the phone, the dial, the resource
// covers and the marks are SVG and CSS; the type is the system stack; nothing
// loads at runtime.
import * as React from "react"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { EscalationMeterSection } from "./EscalationMeterSection"
import { HalftoneSentimentCard } from "./HalftoneSentimentCard"
import { AuditLatticePreview } from "./AuditLatticePreview"
import { WaypointRail } from "./WaypointRail"
import { BACKEND_CONTRACT_SPEC } from "../config/contractSpec"
import { resolvePortalTargets } from "../config/portalTarget"
import {
  CORRIDOR_STATION_CATALOG,
  buildCorridorMasterTimeline,
  resolveStationKey,
  type CorridorController,
} from "./corridorTimeline"

export type TtlLink = { label: string; href?: string }

/** "#dashboard", "#benefits", "#features", "#coverage", "#pricing", "#faq", "#get-started" and "#resources" scroll within the page. */
export type TtlNav = {
  /** Shown in the fold-out "Products" panel. */
  products?: { label: string; text: string; href?: string }[]
  links?: TtlLink[]
  login?: TtlLink
  cta?: TtlLink
}

export type TtlAccount = { id: string; name: string; kind: string; balance: number }

export type TtlActivity = { id: string; date: string; text: string; account: string; amount: number; status: "Settled" | "Pending" | "Scheduled" }

export type TtlTransfer = { from: string; to: string; amount: number; memo: string }

export type TtlStat = { value: number; label: string; prefix?: string; suffix?: string; decimals?: number }

export type TtlFeature = { title: string; text: string }

export type TtlCoverageItem = { title: string; text: string }

export type TtlFaq = { q: string; a: string }

export type TtlResourceArt = "dashboard" | "report" | "line" | "multi"

export type TtlResource = {
  title: string
  tag: string
  art?: TtlResourceArt
  href?: string
  summary?: string
  points?: string[]
}

export type TtlBriefModal = {
  eyebrow: string
  title: string
  body: string
  points?: string[]
  actionLabel?: string
  actionHref?: string
}

const DEFAULT_RESOURCE_DETAILS: Record<string, { summary: string; points: string[]; actionLabel: string; actionHref: string }> = {
  "Core Architecture": {
    summary: "Every overdue loan account is deduplicated at intake into one canonical case record shared across Borrower PayLinks, Field Agent worklists, Branch Manager reviews, and Executive governance.",
    points: [
      "Unique loan account invariant prevents double allocation across field agencies",
      "SQLSTATE 23514 guard ensures cases mark paid only after Razorpay webhook confirmation",
      "Postgres 17 RLS policies isolate borrower PII by operational clearance level",
    ],
    actionLabel: "Inspect Core Pillars",
    actionHref: "#features",
  },
  Analytics: {
    summary: "Sarvam multilingual field transcripts and borrower notes are scored with a server-side 5-language keyword lexicon and aggregated into city_sentiment and state_sentiment views (≥3 borrowers threshold).",
    points: [
      "Supports regional speech-to-text transcripts (en, hi, mr, kn, gu) with editable review before save",
      "City & state sentiment views surface positive, neutral, negative, or insufficient_data honestly",
      "propose_risk_weights() & review_weight_proposal() feed closed outcomes back into scoring",
    ],
    actionLabel: "Try Risk Simulator",
    actionHref: "#architecture-previews",
  },
  "Market Landscape": {
    summary: "Unifies fragmented spreadsheet trackers, agency field apps, and compliance logs into one auditable shared-record platform for Banks and NBFCs.",
    points: [
      "Single unified case thread vs disconnected field & digital point solutions",
      "Receipt numbers (RIQ-YYYYMMDD-NNNNNN) issued strictly after Razorpay webhook settlement",
      "Rapid branch pilot onboarding with configurable default & contact-cap rules",
    ],
    actionLabel: "View Business Model",
    actionHref: "#pricing",
  },
  "Impact & ESG": {
    summary: "Fair-practice compliance is enforced at the database layer with permitted 08:00-19:00 IST contact windows, daily contact caps, and paperless settlement receipts.",
    points: [
      "Database rules allow field/call contact strictly within 08:00-19:00 IST (3/day cap)",
      "Immutable SHA-256 chain_v audit trail verified via verify_audit_chain() RPC",
      "Offline IndexedDB queue replays up to 200 items within 72h via sync_agent_batch",
    ],
    actionLabel: "Review Compliance Scale",
    actionHref: "#coverage",
  },
}

const LEGAL_BRIEFS: Record<"terms" | "privacy" | "disclosures", TtlBriefModal> = {
  terms: {
    eyebrow: "RecoverIQ · Terms of Use",
    title: "Showcase & Pilot Platform Terms",
    body: `This public showcase demonstrates RecoverIQ using ${BACKEND_CONTRACT_SPEC.demoDataset.totalCases} simulated overdue accounts across ${BACKEND_CONTRACT_SPEC.demoDataset.citiesSummary}. Live lender deployments follow institutional SLA and RBI digital lending guidelines.`,
    points: [
      "Public landing figures are simulated illustrative datasets (zero backend API calls on landing)",
      "Live database isolation enforced via Supabase PostgreSQL 17 RLS",
      "Operational staff workflows run inside the authenticated RecoverIQ Operations Portal",
    ],
    actionLabel: "Open Staff Portal Info",
    actionHref: "#faq",
  },
  privacy: {
    eyebrow: "RecoverIQ · Privacy & Data Protection",
    title: "Role-Based PII Masking & Retention Anonymisation",
    body: "RecoverIQ minimizes borrower exposure through least-privilege role views. borrower_pii and loan_accounts are restricted to Agents and L2 Branch Managers, while L1 and Executive views receive masked identifiers and anonymised retention records.",
    points: [
      "Zero third-party ad trackers or external analytics scripts on landing",
      "Free text in executive audit_log entries appears as [redacted] by design",
      "Expired closed cases automatically show Anonymised (retention policy)",
    ],
    actionLabel: "Explore Compliance Controls",
    actionHref: "#coverage",
  },
  disclosures: {
    eyebrow: "RecoverIQ · Quasar 5.0 Disclosures",
    title: "PS-001 FinTech Engineering Specification",
    body: "Designed and engineered by Team Aether (Shubham Honyalkar, Purab Bandathe, Kunal Jadhav, Yash Vadkar) at VPPCOE & VA for Quasar 5.0.",
    points: [
      "Dual-app architecture: isolated 3D Z-corridor landing + authenticated Next.js / Vite portal",
      "Database guardrails: 08:00-19:00 IST contact window, 3/day contact cap, 72h offline sync window",
      "Offline IndexedDB batch sync (sync_agent_batch) with idempotent duplicate handling",
    ],
    actionLabel: "Explore Stack Architecture",
    actionHref: "#operating",
  },
}

export type TtlPaletteName = "teal" | "plum" | "graphite"

export type TtlPalette = {
  page: string
  paper: string
  ink: string
  muted: string
  rule: string
  /** The dark sections: pricing, the operating card, resource captions. */
  deep: string
  deepInk: string
  deepMuted: string
  /** The accent word in headlines, ticks and highlights. */
  gold: string
  /** The soft secondary button. */
  lilac: string
  lilacInk: string
  /** Primary buttons. */
  accent: string
  accentInk: string
  good: string
  /** One colour per account in the charts. */
  chart: [string, string, string]
  /** The three glows of the call-to-action card. */
  glow: [string, string, string]
}

export type TtlPaletteInput = {
  page?: string
  paper?: string
  ink?: string
  muted?: string
  rule?: string
  deep?: string
  deepInk?: string
  deepMuted?: string
  gold?: string
  lilac?: string
  lilacInk?: string
  accent?: string
  accentInk?: string
  good?: string
  chart?: [string, string, string]
  glow?: [string, string, string]
}

export interface TealTreasuryLandingProps {
  portalUrl?: string
  /** Wordmark in the nav, the dashboard and the footer. */
  brand?: string
  /** Replaces the drawn vault mark beside the wordmark. */
  logo?: React.ReactNode
  nav?: TtlNav | null
  /** Wrap words in *asterisks* to set them in the accent. "\n" breaks the line. */
  hero?: { title?: string; text?: string; primary?: TtlLink; secondary?: TtlLink } | null
  /** The accounts in the dashboard. Transfers move money between them; the total never changes. */
  accounts?: TtlAccount[]
  activity?: TtlActivity[]
  /** The fund named in the dashboard's breadcrumb. */
  fund?: string
  benefits?: { label?: string; text?: string; stats?: TtlStat[] } | null
  /** Up to three; each gets its own live scene, in order: setup, phone, reporting. */
  features?: { label?: string; items?: TtlFeature[] } | null
  coverage?: { title?: string; limit?: number; perBank?: number; items?: TtlCoverageItem[] } | null
  pricing?: {
    label?: string
    price?: string
    unit?: string
    intro?: string
    items?: string[]
    addon?: { title: string; text: string }
    note?: string
    /** Yearly cost of the plan, for the comparison. `null` hides the comparison. */
    annual?: number | null
  } | null
  faq?: { label?: string; title?: string; items?: TtlFaq[]; contact?: string } | null
  cta?: { title?: string; text?: string; button?: string; secondary?: TtlLink } | null
  operating?: { title?: string; text?: string; link?: TtlLink } | null
  /** Wrap words in *asterisks* to set them in the accent. */
  resources?: { title?: string; items?: TtlResource[] } | null
  footer?: { columns?: { title: string; links: TtlLink[] }[]; legal?: string } | null
  palette?: TtlPaletteName | TtlPaletteInput
  /** Called when a transfer is confirmed. Return (or resolve to) `false`, or throw, to show an error. */
  onTransfer?: (transfer: TtlTransfer) => unknown
  /** Called with the email from the call to action. Return (or resolve to) `false`, or throw, to show an error. */
  onGetStarted?: (email: string) => unknown
  /** Merge opening hero editorial masthead and interactive console into one unified architectural first stage. */
  mergeHeroAndConsole?: boolean
  /** Minimum height of the page. A definite length, so it survives any host layout. */
  height?: string
  className?: string
}

// #region content
const PALETTES = {
  teal: {
    page: "#f5f4ee",
    paper: "#ffffff",
    ink: "#10292d",
    muted: "#66726f",
    rule: "#e2e0d6",
    deep: "#0c2f35",
    deepInk: "#eef2ec",
    deepMuted: "#93aaa6",
    gold: "#726321",
    lilac: "#cdc8f6",
    lilacInk: "#1e1a44",
    accent: "#0f3238",
    accentInk: "#ffffff",
    good: "#236645",
    chart: ["#0f3238", "#a8963f", "#a9a2ee"] as [string, string, string],
    glow: ["#c9c3f5", "#f2c4b4", "#f7dccb"] as [string, string, string],
  },
  plum: {
    page: "#f7f2ef",
    paper: "#ffffff",
    ink: "#2a1630",
    muted: "#76666f",
    rule: "#eaded9",
    deep: "#2b1433",
    deepInk: "#f6eef2",
    deepMuted: "#b39cb0",
    gold: "#a8642e",
    lilac: "#f3d3c4",
    lilacInk: "#4a1d22",
    accent: "#3a1a44",
    accentInk: "#ffffff",
    good: "#3b7a4f",
    chart: ["#3a1a44", "#c07a3c", "#e3a6b9"] as [string, string, string],
    glow: ["#f4c9d6", "#f6d4b2", "#e4d1f6"] as [string, string, string],
  },
  graphite: {
    page: "#f2f3f4",
    paper: "#ffffff",
    ink: "#16191c",
    muted: "#646b72",
    rule: "#dfe2e5",
    deep: "#15181b",
    deepInk: "#eef0f2",
    deepMuted: "#8e979f",
    gold: "#9a7f45",
    lilac: "#c9def0",
    lilacInk: "#12324a",
    accent: "#16191c",
    accentInk: "#ffffff",
    good: "#2f7a5d",
    chart: ["#16191c", "#a88b4c", "#8fb6d6"] as [string, string, string],
    glow: ["#c4daf0", "#d6e8de", "#f0e1c6"] as [string, string, string],
  },
}

const DEFAULT_NAV: TtlNav = {
  products: [
    { label: "Treasury", text: "Operate every fund account from one live dashboard.", href: "#features" },
    { label: "Vault accounts", text: "Programmatic FDIC coverage across 500 banks.", href: "#coverage" },
    { label: "Credit lines", text: "Capital call lines without the paperwork.", href: "#faq" },
  ],
  links: [
    { label: "Pricing", href: "#pricing" },
    { label: "Resources", href: "#resources" },
  ],
  login: { label: "Sign in", href: "#" },
  cta: { label: "Get started", href: "#get-started" },
}

const DEFAULT_ACCOUNTS: TtlAccount[] = [
  { id: "operating", name: "Operating", kind: "FDIC-insured checking", balance: 18976800 },
  { id: "mmf", name: "Money market", kind: "Government MMF · 4.82% 7-day", balance: 41113950 },
  { id: "vault", name: "Vault", kind: "Swept across partner banks", balance: 3165250 },
]

const DEFAULT_ACTIVITY: TtlActivity[] = [
  { id: "a1", date: "Oct 22", text: "Capital call · LP batch 14", account: "Operating", amount: 6200000, status: "Settled" },
  { id: "a2", date: "Oct 21", text: "Wire to Bank Point LLC", account: "Operating", amount: -2150000, status: "Pending" },
  { id: "a3", date: "Oct 19", text: "MMF dividend reinvested", account: "Money market", amount: 162418.37, status: "Settled" },
  { id: "a4", date: "Oct 17", text: "Management fee · Q4", account: "Operating", amount: -487500, status: "Scheduled" },
  { id: "a5", date: "Oct 14", text: "Sweep to partner banks", account: "Vault", amount: 1250000, status: "Settled" },
]

const DEFAULT_STATS: TtlStat[] = [
  { value: 214, suffix: "K", label: "Portfolio investments tracked" },
  { value: 48, prefix: "$", suffix: "B", label: "Capital on the ledger" },
  { value: 720, suffix: "K", label: "Investors and LPs served" },
]

const DEFAULT_FEATURES: TtlFeature[] = [
  {
    title: "Instant account setup",
    text: "Open an operating account, a vault account and a money market fund in less than five minutes, or link the accounts you already have. Each fund gets its own entity, its own routing and its own coverage from day one.",
  },
  {
    title: "Operational control",
    text: "Execute every account move from one place. Approve wires, sweep idle cash into money market funds, request a capital call line of credit and see the impact on each fund before you commit.",
  },
  {
    title: "Unified reporting",
    text: "Consolidated, live reporting across all of your accounts and funds. Balances, yield and every transaction in one ledger, ready for your fund admin and your LP letters.",
  },
]

const DEFAULT_COVERAGE: TtlCoverageItem[] = [
  { title: "Sweep network", text: "Optimized FDIC coverage" },
  { title: "Vault accounts", text: "Programmatically protected" },
  { title: "Wire transfers", text: "Custom approval workflows" },
  { title: "SIPC-member broker", text: "Insured securities custody" },
]

const DEFAULT_PRICING_ITEMS = [
  "Programmatic FDIC and networked banking accounts",
  "Domestic and international wires and ACH transfers",
  "Unified reporting and operating control across all accounts",
]

const DEFAULT_FAQ: TtlFaq[] = [
  { q: "How do the money market funds work?", a: "Idle cash can be swept into government money market funds held in your fund's name at a custodian. You choose a target operating balance; anything above it is invested daily and redeemed automatically when the operating account needs it." },
  { q: "How long does it take to move money in and out of a fund or vault account?", a: "Transfers between your own accounts settle the same business day when submitted before 3pm ET. Money market redemptions are typically available the next business day." },
  { q: "How do wires work?", a: "Domestic and international wires are drafted in the dashboard, routed through the approval rules you set (amount thresholds, two-person sign-off) and released the moment the last approver signs." },
  { q: "How does the capital call line of credit work?", a: "Eligible funds can request a line secured by uncalled commitments. Draws land in the operating account and are repaid from the next capital call, all tracked in the same ledger." },
  { q: "Which partner banks do you offer vault accounts at?", a: "Vault balances are swept across a network of program banks in increments below the per-bank insurance limit. The full list is visible inside the dashboard and you can exclude any bank." },
  { q: "What FDIC coverage do I have access to?", a: "Up to $125M per fund through the sweep network: $250K at each of up to 500 program banks. Coverage applies once funds land at a program bank and is subject to standard FDIC rules." },
  { q: "Can I connect my existing bank accounts?", a: "Yes. Link existing accounts read-only for consolidated reporting, or with transfer permissions to move money in and out." },
  { q: "Is there a minimum balance requirement?", a: "No minimum balance. The annual fee covers every fund in the family." },
  { q: "Can I use Treasury for funds not domiciled in the US?", a: "Non-US entities can open accounts subject to additional review. Reach out and we'll walk through what your structure needs." },
]

const DEFAULT_RESOURCES: TtlResource[] = [
  { title: "Introducing Treasury: a product walkthrough", tag: "Product demo", art: "dashboard" },
  { title: "The state of U.S. early-stage venture: Q3", tag: "Data", art: "report" },
  { title: "The state of fund banking in 2026", tag: "Data", art: "line" },
  { title: "What happens to the typical seed-stage SPV?", tag: "Blog", art: "multi" },
]

const DEFAULT_FOOTER_COLUMNS: { title: string; links: TtlLink[] }[] = [
  { title: "Get started", links: [{ label: "Sign in" }, { label: "Sign up" }] },
  { title: "For startups", links: [{ label: "Overview" }, { label: "Equity" }, { label: "Banking" }, { label: "Payroll" }, { label: "Pricing", href: "#pricing" }] },
  { title: "For investors", links: [{ label: "Rolling funds" }, { label: "Syndicates" }, { label: "Venture funds" }, { label: "LP portal" }] },
  { title: "For fund managers", links: [{ label: "Fund admin" }, { label: "Treasury", href: "#features" }, { label: "Tax" }, { label: "Fund performance" }] },
  { title: "Resources", links: [{ label: "Blog", href: "#resources" }, { label: "Help center" }, { label: "About" }, { label: "Careers" }, { label: "Contact" }] },
]
// #endregion content

// #region logic
function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v))
}

function easeOutCubic(t: number) {
  const c = clamp(t, 0, 1)
  return 1 - Math.pow(1 - c, 3)
}

function formatMoney(n: number, decimals = 0) {
  const neg = n < 0
  const s = Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return (neg ? "-₹" : "₹") + s
}

/** ₹8.45Cr, ₹2.5L, ₹25K — Indian numbering units with trailing zeros dropped. */
function formatCompact(n: number) {
  const a = Math.abs(n)
  const sign = n < 0 ? "-" : ""
  const fmt = (v: number, unit: string) => {
    const d = v >= 100 ? 0 : v >= 10 ? 1 : 2
    return sign + "₹" + parseFloat(v.toFixed(d)).toString() + unit
  }
  if (a >= 1e7) return fmt(a / 1e7, "Cr")
  if (a >= 1e5) return fmt(a / 1e5, "L")
  if (a >= 1e3) return fmt(a / 1e3, "K")
  return sign + "₹" + Math.round(a).toString()
}

function formatStat(s: TtlStat, v: number) {
  const d = s.decimals ?? 0
  return (s.prefix ?? "") + v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) + (s.suffix ?? "")
}

/** Whole percentages that always sum to 100 (largest remainder). */
function percentages(values: number[]) {
  const total = values.reduce((a, b) => a + Math.max(0, b), 0)
  if (!total) return values.map(() => 0)
  const raw = values.map((v) => (Math.max(0, v) / total) * 100)
  const out = raw.map(Math.floor)
  let left = 100 - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k][1]]++
  return out
}

/** Moves `amount` between two accounts. The total is untouched; cents are kept exact. */
function applyTransfer(accounts: TtlAccount[], t: { from: string; to: string; amount: number }) {
  const from = accounts.find((a) => a.id === t.from)
  const to = accounts.find((a) => a.id === t.to)
  if (!from || !to) return { ok: false as const, error: "Pick two accounts." }
  if (from.id === to.id) return { ok: false as const, error: "Pick two different accounts." }
  if (!(t.amount > 0)) return { ok: false as const, error: "Enter an amount." }
  const cents = Math.round(t.amount * 100)
  if (cents > Math.round(from.balance * 100)) return { ok: false as const, error: "That's more than " + from.name + " holds." }
  return {
    ok: true as const,
    accounts: accounts.map((a) =>
      a.id === from.id ? { ...a, balance: (Math.round(a.balance * 100) - cents) / 100 } : a.id === to.id ? { ...a, balance: (Math.round(a.balance * 100) + cents) / 100 } : a,
    ),
  }
}

/** How a deposit spreads over the sweep network. */
function coverageOf(deposit: number, perBank: number, limit: number) {
  const d = Math.max(0, deposit)
  const covered = Math.min(d, limit)
  return { covered, excess: d - covered, banks: Math.ceil(covered / perBank), maxBanks: Math.round(limit / perBank) }
}

/** Log-scale slider position (0..1) to a deposit, rounded to a clean step. */
function depositAt(t: number, min: number, max: number) {
  const v = min * Math.pow(max / min, clamp(t, 0, 1))
  const step = v >= 1e8 ? 1e6 : v >= 1e7 ? 5e5 : v >= 1e6 ? 5e4 : 1e4
  return clamp(Math.round(v / step) * step, min, max)
}

function positionOf(v: number, min: number, max: number) {
  return clamp(Math.log(clamp(v, min, max) / min) / Math.log(max / min), 0, 1)
}

function mulberry(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A deterministic walk of `n` points ending at 1, so it can be scaled to any balance. */
function series(seed: number, n: number, vol: number, drift: number) {
  const r = mulberry(seed)
  const out = [1]
  for (let i = 1; i < n; i++) out.push(out[i - 1] * (1 + drift + (r() - 0.5) * vol))
  const last = out[n - 1]
  return out.map((v) => v / last)
}

function sparkPath(values: number[], w: number, h: number, pad = 4) {
  if (values.length < 2) return { line: "", area: "" }
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, pad + (1 - (v - lo) / span) * (h - pad * 2)])
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("")
  return { line, area: line + "L" + w + " " + h + "L0 " + h + "Z" }
}

/**
 * The text split into words, each flagged when it sat inside *asterisks*. `glue` means no space follows
 * ("*Treasury*—centralized"); a dash that opens a glued word moves to the word before as its unmarked
 * `tail`, so a narrow line breaks after the dash rather than before it.
 */
function markedWords(text: string) {
  const out: { word: string; mark: boolean; br: boolean; glue: boolean; tail: string }[] = []
  let trail = false
  text.split("*").forEach((part, i) => {
    const lead = /^\S/.test(part)
    part.split("\n").forEach((line, j) => {
      if (j > 0 && out.length) out[out.length - 1].br = true
      line.split(/[ \t]+/).forEach((w, k) => {
        if (!w) return
        if (i > 0 && j === 0 && k === 0 && lead && trail && out.length) out[out.length - 1].glue = true
        out.push({ word: w, mark: i % 2 === 1, br: false, glue: false, tail: "" })
      })
    })
    if (part) trail = /\S$/.test(part)
  })
  for (let k = 0; k < out.length - 1; k++) {
    const m = out[k].glue && !out[k].tail ? out[k + 1].word.match(/^[\u2014\u2013]+/) : null
    if (!m) continue
    out[k].tail = m[0]
    out[k + 1].word = out[k + 1].word.slice(m[0].length)
    if (!out[k + 1].word) {
      out[k].glue = out[k + 1].glue
      out[k].br = out[k + 1].br
      out.splice(k + 1, 1)
    }
  }
  return out
}

/** What running each fund on its own bank stack costs a year: account fees, wire fees, a reporting tool. */
function fragmentedCost(entities: number) {
  const n = Math.max(1, Math.round(entities))
  return n * 2700 + 6000
}

function parseAmount(s: string) {
  const v = parseFloat(s.replace(/[^0-9.]/g, ""))
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0
}

/** Thousands separators as you type, keeping up to two decimals. */
function typedAmount(s: string) {
  const clean = s.replace(/[^0-9.]/g, "")
  const [int, ...rest] = clean.split(".")
  const head = (int.replace(/^0+(?=\d)/, "") || (rest.length ? "0" : "")).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return rest.length ? head + "." + rest.join("").slice(0, 2) : head
}

function isEmail(s: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim())
}

function resolvePalette(p?: TtlPaletteName | TtlPaletteInput): TtlPalette {
  if (!p) return PALETTES.teal
  if (typeof p === "string") return PALETTES[p] ?? PALETTES.teal
  return { ...PALETTES.teal, ...p }
}
// #endregion logic

/* ------------------------------------------------------------------ hooks */

const useIso = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

function useReduced() {
  const [reduced, setReduced] = React.useState(() =>
    typeof window !== "undefined" ? Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) : false,
  )
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduced(mq.matches)
    on()
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])
  return reduced
}

function useWide() {
  const [wide, setWide] = React.useState(() =>
    typeof window !== "undefined" ? Boolean(window.matchMedia?.("(min-width: 900px)").matches) : false,
  )
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)")
    const on = () => setWide(mq.matches)
    on()
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])
  return wide
}

/** Eases every number in `target` toward its new value; lands at once under reduced motion. */
function useTween(target: number[], reduced: boolean, ms = 760) {
  const [v, setV] = React.useState(target)
  const cur = React.useRef(target)
  const key = target.join(",")
  React.useEffect(() => {
    const from = cur.current
    if (reduced || from.length !== target.length) {
      cur.current = target
      setV(target)
      return
    }
    if (from.every((val, i) => Math.abs(val - target[i]) < 1e-6)) {
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const k = easeOutCubic((now - t0) / ms)
      const next = target.map((t, i) => from[i] + (t - from[i]) * k)
      cur.current = next
      setV(next)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reduced])
  return v
}

function useSeen(ref: { current: Element | null }, margin = "0px 0px -12% 0px") {
  const [seen, setSeen] = React.useState(false)
  React.useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true)
      return
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, seen, margin])
  return seen
}

/** Call a host handler: `false`, a rejection or a throw all read as failure. */
async function settle(fn: (() => unknown) | undefined, fallbackMs: number) {
  if (!fn) {
    await new Promise((r) => setTimeout(r, fallbackMs))
    return true
  }
  try {
    const res = await fn()
    return res !== false
  } catch {
    return false
  }
}

/* ------------------------------------------------------------------ marks */

function Icon({ d, size = 16, stroke = 1.6, className }: { d: string; size?: number; stroke?: number; className?: string }) {
  return (
    <svg className={"ttl-svg " + (className ?? "")} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

const I = {
  check: "M5 12.5l4.2 4.2L19 7",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  close: "M6 6l12 12M18 6L6 18",
  menu: "M4 7h16M4 12h16M4 17h16",
  network: "M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 100 6 3 3 0 000-6zM5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8",
  vault: "M4 5h16v14H4zM8 19v2M16 19v2M12 9a3 3 0 100 6 3 3 0 000-6zM12 9v1M12 14v1M9 12h1M14 12h1",
  wire: "M4 8h13l-3-3M20 16H7l3 3",
  shield: "M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6z M9 12l2 2 4-4",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  swap: "M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  building: "M4 21h16M6 21V10l6-5 6 5v11M10 21v-5h4v5",
}

function VaultMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="ttl-svg" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="var(--ttl-accent)" />
      <path d="M8.5 9.5h4l3.5 9 3.5-9h4L17.6 23h-3.2z" fill="var(--ttl-page)" />
      <circle cx="16" cy="9.6" r="1.6" fill="var(--ttl-gold)" />
    </svg>
  )
}

function Marked({ text, wordClass }: { text: string; wordClass?: string }) {
  const words = markedWords(text)
  return (
    <>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <span className={(wordClass ?? "") + (w.mark ? " ttl-gold" : "")}>{w.word}</span>
          {w.tail ? <span className={wordClass}>{w.tail}</span> : null}
          {w.br ? <br /> : w.glue || i === words.length - 1 ? null : " "}
        </React.Fragment>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ nav */

const Nav = React.memo(function Nav({ brand, logo, nav, go, scrolled }: { brand: string; logo?: React.ReactNode; nav: TtlNav; go: (href?: string) => (e: React.MouseEvent) => void; scrolled: boolean }) {
  // Separate hover preview from explicit click pinning so hovering then clicking never double-toggles shut
  const [menuMode, setMenuMode] = React.useState<"closed" | "hover" | "pinned">("closed")
  const [sheet, setSheet] = React.useState(false)
  const open = menuMode !== "closed"
  const boxRef = React.useRef(null as HTMLDivElement | null)
  React.useEffect(() => {
    if (!open && !sheet) return
    const away = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setMenuMode("closed")
        setSheet(false)
      }
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuMode("closed")
        setSheet(false)
      }
    }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc)
    }
  }, [open, sheet])
  const close = (href?: string) => (e: React.MouseEvent) => {
    setMenuMode("closed")
    setSheet(false)
    go(href)(e)
  }
  const products = nav.products ?? []
  return (
    <header className="ttl-nav" data-scrolled={scrolled || undefined}>
      <div className="ttl-nav-in" ref={boxRef}>
        <a href="#top" className="ttl-brand" onClick={close("#top")}>
          {logo ?? <VaultMark />}
          <span>{brand}</span>
        </a>
        <nav className="ttl-nav-links" aria-label="Primary">
          {products.length ? (
            <div
              className="ttl-prod"
              onMouseEnter={() => setMenuMode((m) => (m === "pinned" ? "pinned" : "hover"))}
              onMouseLeave={() => setMenuMode((m) => (m === "hover" ? "closed" : m))}
            >
              <button
                type="button"
                className="ttl-nav-link"
                aria-expanded={open}
                onClick={() => setMenuMode((m) => (m === "pinned" ? "closed" : "pinned"))}
              >
                Products <Icon d={I.down} size={13} className="ttl-caret" />
              </button>
              <div className="ttl-prod-panel" data-open={open || undefined}>
                {products.map((p, i) => (
                  <a key={p.label} href={p.href ?? "#"} className="ttl-prod-item" onClick={close(p.href)} tabIndex={open ? 0 : -1}>
                    <span className="ttl-prod-ic">
                      <Icon d={[I.grid, I.vault, I.swap][i % 3]} size={17} />
                    </span>
                    <span>
                      <b>{p.label}</b>
                      <small>{p.text}</small>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          ) : null}
          {(nav.links ?? []).map((l) => (
            <a key={l.label} href={l.href ?? "#"} className="ttl-nav-link" onClick={close(l.href)}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ttl-nav-end">
          {nav.login ? (
            <a href={nav.login.href ?? "#"} className="ttl-nav-link ttl-hide-sm" onClick={close(nav.login.href)}>
              {nav.login.label}
            </a>
          ) : null}
          {nav.cta ? (
            <a href={nav.cta.href ?? "#"} className="ttl-btn ttl-btn-dark ttl-btn-sm" onClick={close(nav.cta.href)}>
              {nav.cta.label}
            </a>
          ) : null}
          <button type="button" className="ttl-burger" aria-label={sheet ? "Close menu" : "Open menu"} aria-expanded={sheet} onClick={() => setSheet((s) => !s)}>
            <Icon d={sheet ? I.close : I.menu} size={18} />
          </button>
        </div>
        <div className="ttl-sheet" data-open={sheet || undefined}>
          {[...products.map((p) => ({ label: p.label, href: p.href })), ...(nav.links ?? []), ...(nav.login ? [nav.login] : [])].map((l) => (
            <a key={l.label} href={l.href ?? "#"} onClick={close(l.href)} tabIndex={sheet ? 0 : -1}>
              {l.label}
              <Icon d={I.arrow} size={15} />
            </a>
          ))}
        </div>
      </div>
      <span className="ttl-progress" aria-hidden="true" />
    </header>
  )
})

/* ------------------------------------------------------------------ dashboard */

type View = "overview" | "cases" | "followups" | "move" | "activity"
type Step = "edit" | "review" | "sending" | "done" | "error"

const RANGES = [
  { label: "1M", seed: 11, vol: 0.022, drift: 0.0018, delta: "+2.4%" },
  { label: "3M", seed: 29, vol: 0.04, drift: 0.004, delta: "+7.9%" },
  { label: "1Y", seed: 53, vol: 0.06, drift: 0.011, delta: "+31.2%" },
]
const RANGE_SERIES = RANGES.map((r) => series(r.seed, 36, r.vol, r.drift))

function Dashboard(props: {
  portalUrl?: string
  brand: string
  fund: string
  accounts: TtlAccount[]
  activity: TtlActivity[]
  colors: string[]
  reduced: boolean
  onConfirm: (t: TtlTransfer) => Promise<boolean>
}) {
  const { accounts, activity, colors, reduced } = props
  const [view, setView] = React.useState("overview" as View)
  const [range, setRange] = React.useState(0)
  const [focus, setFocus] = React.useState("" as string)
  const [from, setFrom] = React.useState(accounts[1]?.id ?? accounts[0]?.id ?? "")
  const [to, setTo] = React.useState(accounts[0]?.id ?? "")
  const [amount, setAmount] = React.useState("")
  const [memo, setMemo] = React.useState("")
  const [step, setStep] = React.useState("edit" as Step)
  const [err, setErr] = React.useState("")
  const [filter, setFilter] = React.useState("all" as "all" | "in" | "out")
  const [tip, setTip] = React.useState(-1)

  const total = accounts.reduce((a, b) => a + b.balance, 0)
  const eased = useTween([total, ...accounts.map((a) => a.balance)], reduced, 900)
  const shares = percentages(accounts.map((a) => a.balance))
  const widths = useTween(accounts.map((a) => (total ? (a.balance / total) * 100 : 0)), reduced, 900)
  const spark = useTween(RANGE_SERIES[range], reduced, 700)
  const path = sparkPath(spark, 300, 84)
  const gid = React.useId().replace(/:/g, "")
  const amt = parseAmount(amount)
  const fromAcc = accounts.find((a) => a.id === from)
  const toAcc = accounts.find((a) => a.id === to)

  const startMove = (id?: string) => {
    if (id) {
      setFrom(id)
      if (id === to) setTo(accounts.find((a) => a.id !== id)?.id ?? "")
    }
    setStep("edit")
    setErr("")
    setView("move")
  }
  const review = (e: React.FormEvent) => {
    e.preventDefault()
    const res = applyTransfer(accounts, { from, to, amount: amt })
    if (!res.ok) {
      setErr(res.error)
      return
    }
    setErr("")
    setStep("review")
  }
  const confirm = async () => {
    setStep("sending")
    const ok = await props.onConfirm({ from, to, amount: amt, memo: memo.trim() })
    setStep(ok ? "done" : "error")
  }
  const reset = () => {
    setAmount("")
    setMemo("")
    setStep("edit")
  }
  const swap = () => {
    setFrom(to)
    setTo(from)
  }
  const list = activity.filter((a) => (filter === "all" ? true : filter === "in" ? a.amount > 0 : a.amount < 0))
  const navItems: { id: View; label: string; d: string }[] = [
    { id: "overview", label: "Overview", d: I.grid },
    { id: "cases", label: "Cases", d: I.doc },
    { id: "followups", label: "Follow-ups", d: I.shield },
    { id: "move", label: "Reallocate", d: I.swap },
    { id: "activity", label: "Audit trail", d: I.list },
  ]

  return (
    <div className="ttl-dash">
      <aside className="ttl-side">
        <div className="ttl-side-brand">
          <VaultMark size={18} />
          <span>{props.brand} Console</span>
        </div>
        <div className="ttl-side-label">Recovery</div>
        {navItems.map((n) => (
          <button key={n.id} type="button" className="ttl-side-item" data-on={view === n.id || undefined} onClick={() => (n.id === "move" ? startMove() : setView(n.id))}>
            <Icon d={n.d} size={14} />
            {n.label}
          </button>
        ))}
        <div className="ttl-side-label">Channels</div>
        {accounts.map((a, i) => (
          <button
            key={a.id}
            type="button"
            className="ttl-side-acc"
            data-on={(view === "overview" && focus === a.id) || undefined}
            onClick={() => {
              setView("overview")
              setFocus((f) => (f === a.id ? "" : a.id))
            }}
          >
            <i style={{ background: colors[i % colors.length] }} />
            <span>{a.name}</span>
            <small>{formatCompact(eased[i + 1] ?? a.balance)}</small>
          </button>
        ))}
        <button type="button" className="ttl-side-foot" onClick={() => setView("cases")}>
          <Icon d={I.doc} size={14} /> Case Worklist
        </button>
      </aside>

      <div className="ttl-main">
        <div className="ttl-crumbs">
          <span>Portfolio</span>
          <span aria-hidden="true">/</span>
          <b>{props.fund}</b>
          <span className="ttl-live">
            <i /> Simulated Portfolio
          </span>
        </div>

        <div className="ttl-tabs-sm" role="tablist" aria-label="Dashboard views">
          {navItems.map((n) => (
            <button key={n.id} type="button" role="tab" aria-selected={view === n.id} onClick={() => (n.id === "move" ? startMove() : setView(n.id))}>
              {n.label}
            </button>
          ))}
        </div>

        <div className="ttl-view" key={view}>
          {view === "cases" ? (
            <div className="ttl-ov-head"><div><h3 className="ttl-h3">Simulated Recovery Cases</h3><p className="ttl-k">Switch to Operations Portal for live Supabase RLS worklists.</p></div><a className="ttl-btn ttl-btn-dark" href={resolvePortalTargets({ portalUrl: props.portalUrl }).loginUrl}>Open Staff Portal</a></div>
          ) : view === "followups" ? (
            <div className="ttl-ov-head"><div><h3 className="ttl-h3">Compliance & Follow-ups</h3><p className="ttl-k">Contact allowed 08:00-19:00 IST · 3/day cap & SMS/Email nudges active.</p></div><a className="ttl-btn ttl-btn-dark" href={resolvePortalTargets({ portalUrl: props.portalUrl }).isExternalNextApp ? resolvePortalTargets({ portalUrl: props.portalUrl }).agentUrl : resolvePortalTargets({ portalUrl: props.portalUrl }).payDemoHref}>{resolvePortalTargets({ portalUrl: props.portalUrl }).isExternalNextApp ? "Open Agent Portal" : "Open Borrower Pay Demo"}</a></div>
          ) : view === "overview" ? (
            <>
              <div className="ttl-ov-head">
                <div>
                  <h3 className="ttl-h3">Overview</h3>
                  <div className="ttl-k">Total overdue exposure</div>
                  <div className="ttl-total">{formatMoney(eased[0])}</div>
                  <div className="ttl-delta">
                    <span>{RANGES[range].delta}</span> recovery rate {RANGES[range].label === "1Y" ? "past year" : RANGES[range].label === "3M" ? "past quarter" : "past month"}
                  </div>
                </div>
                <div className="ttl-spark">
                  <div className="ttl-seg" role="tablist" aria-label="Range">
                    {RANGES.map((r, i) => (
                      <button key={r.label} type="button" role="tab" aria-selected={range === i} onClick={() => setRange(i)}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <svg className="ttl-svg ttl-spark-svg" viewBox="0 0 300 84" width="300" height="84" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                      <linearGradient id={gid + "a"} x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor="var(--ttl-gold)" stopOpacity="0.28" />
                        <stop offset="1" stopColor="var(--ttl-gold)" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d={path.area} fill={"url(#" + gid + "a)"} />
                    <path d={path.line} fill="none" stroke="var(--ttl-gold)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                  </svg>
                </div>
              </div>
              <div className="ttl-accs">
                {accounts.map((a, i) => (
                  <button key={a.id} type="button" className="ttl-acc" data-on={focus === a.id || undefined} data-dim={(focus && focus !== a.id) || undefined} onClick={() => startMove(a.id)}>
                    <span className="ttl-acc-top">
                      <i style={{ background: colors[i % colors.length] }} />
                      {a.name}
                      <Icon d={I.arrow} size={13} className="ttl-acc-go" />
                    </span>
                    <span className="ttl-acc-bal">{formatMoney(eased[i + 1] ?? a.balance)}</span>
                    <span className="ttl-acc-kind">{a.kind}</span>
                  </button>
                ))}
              </div>
              <div className="ttl-recent">
                <div className="ttl-recent-head">
                  <b>Recent case events</b>
                  <span className="ttl-recent-links">
                    <button type="button" className="ttl-link" onClick={() => setView("cases")}>
                      Inspect cases →
                    </button>
                    <button type="button" className="ttl-link" onClick={() => setView("activity")}>
                      Audit trail
                    </button>
                  </span>
                </div>
                {activity.slice(0, 3).map((a) => (
                  <div key={a.id} className="ttl-recent-row">
                    <span className="ttl-led-date">{a.date}</span>
                    <span className="ttl-recent-text">{a.text}</span>
                    <span className="ttl-led-amt" data-in={a.amount > 0 || undefined}>
                      {(a.amount > 0 ? "+" : "") + formatMoney(a.amount)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="ttl-break">
                <div className="ttl-break-head">
                  <b>Channel allocation</b>
                  <span>Exposure across recovery tracks</span>
                </div>
                <div className="ttl-bar" onMouseLeave={() => setTip(-1)}>
                  {accounts.map((a, i) => (
                    <span
                      key={a.id}
                      role="img"
                      tabIndex={0}
                      onMouseEnter={() => setTip(i)}
                      onFocus={() => setTip(i)}
                      onBlur={() => setTip(-1)}
                      data-dim={(focus && focus !== a.id) || undefined}
                      style={{ width: widths[i] + "%", background: colors[i % colors.length] }}
                      aria-label={a.name + " " + shares[i] + "%"}
                    />
                  ))}
                  {tip >= 0 && accounts[tip] ? (
                    <em className="ttl-tip" style={{ left: clamp(widths.slice(0, tip).reduce((x, y) => x + y, 0) + widths[tip] / 2, 12, 88) + "%" }}>
                      {accounts[tip].name} · {formatCompact(accounts[tip].balance)}
                    </em>
                  ) : null}
                </div>
                <div className="ttl-legend">
                  {accounts.map((a, i) => (
                    <span key={a.id}>
                      <i style={{ background: colors[i % colors.length] }} />
                      {shares[i]}% {a.name}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : view === "move" ? (
            <div className="ttl-move">
              <h3 className="ttl-h3">Reallocate cases</h3>
              {step === "edit" || step === "error" ? (
                <form className="ttl-form" onSubmit={review} noValidate>
                  <div className="ttl-pick">
                    <div className="ttl-pick-col">
                      <div className="ttl-k">From track</div>
                      {accounts.map((a) => (
                        <button key={a.id} type="button" className="ttl-pill" aria-pressed={from === a.id} onClick={() => (a.id === to ? swap() : setFrom(a.id))}>
                          {a.name}
                          <small>{formatCompact(a.balance)}</small>
                        </button>
                      ))}
                    </div>
                    <button type="button" className="ttl-swap" onClick={swap} aria-label="Swap tracks">
                      <Icon d={I.swap} size={15} />
                    </button>
                    <div className="ttl-pick-col">
                      <div className="ttl-k">To track</div>
                      {accounts.map((a) => (
                        <button key={a.id} type="button" className="ttl-pill" aria-pressed={to === a.id} onClick={() => (a.id === from ? swap() : setTo(a.id))}>
                          {a.name}
                          <small>{formatCompact(a.balance)}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="ttl-field">
                    <span className="ttl-k">Exposure amount</span>
                    <span className="ttl-amt">
                      <b>₹</b>
                      <input id={gid + "-amt"} name="transferAmount" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(typedAmount(e.target.value))} aria-invalid={!!err || undefined} />
                    </span>
                  </label>
                  <div className="ttl-chips">
                    {[250000, 1000000, 5000000].map((v) => (
                      <button key={v} type="button" onClick={() => setAmount(typedAmount(String(v)))}>
                        {formatCompact(v)}
                      </button>
                    ))}
                    <button type="button" onClick={() => fromAcc && setAmount(typedAmount(fromAcc.balance.toFixed(0)))}>
                      Max
                    </button>
                  </div>
                  <input id={gid + "-memo"} name="transferMemo" aria-label="Reallocation reason" className="ttl-memo" placeholder="Reason / DPD rule (optional)" value={memo} maxLength={60} onChange={(e) => setMemo(e.target.value)} />
                  {err || step === "error" ? (
                    <p className="ttl-err" role="alert">
                      {err || "Reallocation could not be logged. Try again."}
                    </p>
                  ) : null}
                  <button type="submit" className="ttl-btn ttl-btn-dark">
                    Review reallocation <Icon d={I.arrow} size={15} />
                  </button>
                </form>
              ) : (
                <div className="ttl-review" aria-live="polite">
                  <div className="ttl-route">
                    <span>{fromAcc?.name}</span>
                    <svg className="ttl-svg ttl-route-line" width="80" height="12" viewBox="0 0 80 12" aria-hidden="true">
                      <path d="M2 6h74M70 1l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                    <span>{toAcc?.name}</span>
                  </div>
                  <div className="ttl-review-amt">{formatMoney(amt)}</div>
                  <dl className="ttl-dl">
                    <div>
                      <dt>Effective</dt>
                      <dd>Immediate · Audit logged</dd>
                    </div>
                    <div>
                      <dt>{fromAcc?.name} after</dt>
                      <dd>{fromAcc ? formatMoney(fromAcc.balance - (step === "done" ? 0 : amt)) : ""}</dd>
                    </div>
                    {memo.trim() ? (
                      <div>
                        <dt>Rule / Note</dt>
                        <dd>{memo.trim()}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {step === "done" ? (
                    <div className="ttl-done">
                      <span className="ttl-done-ic">
                        <Icon d={I.check} size={16} stroke={2.2} />
                      </span>
                      Reallocation complete
                      <button type="button" className="ttl-link" onClick={reset}>
                        New reallocation
                      </button>
                      <button type="button" className="ttl-link" onClick={() => setView("overview")}>
                        See tracks
                      </button>
                    </div>
                  ) : (
                    <div className="ttl-row">
                      <button type="button" className="ttl-btn ttl-btn-ghost" onClick={() => setStep("edit")} disabled={step === "sending"}>
                        Edit
                      </button>
                      <button type="button" className="ttl-btn ttl-btn-dark" onClick={confirm} disabled={step === "sending"} data-busy={step === "sending" || undefined}>
                        {step === "sending" ? "Syncing…" : "Confirm reallocation"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="ttl-act">
              <div className="ttl-act-head">
                <h3 className="ttl-h3">Audit trail</h3>
                <div className="ttl-seg" role="tablist" aria-label="Filter">
                  {(["all", "in", "out"] as const).map((f) => (
                    <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
                      {f === "all" ? "All" : f === "in" ? "Recovered" : "Escalated"}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="ttl-ledger">
                {list.map((a) => (
                  <li key={a.id}>
                    <span className="ttl-led-date">{a.date}</span>
                    <span className="ttl-led-text">
                      {a.text}
                      <small>{a.account}</small>
                    </span>
                    <span className="ttl-led-status" data-s={a.status}>
                      {a.status}
                    </span>
                    <span className="ttl-led-amt" data-in={a.amount > 0 || undefined}>
                      {(a.amount > 0 ? "+" : "") + formatMoney(a.amount)}
                    </span>
                  </li>
                ))}
                {!list.length ? <li className="ttl-led-empty">Nothing here yet.</li> : null}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const MemoDashboard = React.memo(Dashboard)

function FlowCard({ title, amount, note, from, to, flash }: { title: string; amount: number; note?: string; from: string; to: string; flash?: number }) {
  return (
    <div className="ttl-flow" key={flash}>
      <div className="ttl-flow-top">
        <span>{title}</span>
        <b>{formatMoney(amount, 0)}</b>
        {note ? <em>{note}</em> : null}
      </div>
      <div className="ttl-flow-row">
        <span className="ttl-flow-chip">
          <i />
          {from}
        </span>
        <svg className="ttl-svg ttl-flow-arrow" width="44" height="10" viewBox="0 0 44 10" aria-hidden="true">
          <path d="M1 5h38" />
          <path d="M35 1l4 4-4 4" />
        </svg>
        <span className="ttl-flow-chip ttl-flow-chip-b">
          <i />
          {to}
        </span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ feature scenes */

const SETUP_ITEMS = [
  "Deduplicate & load 204 overdue accounts",
  "Compute explainable risk scores (0-100)",
  "Route high-risk to pin-code agents",
  "Send capped SMS & email self-cure links",
]

function SceneSetup({ active, reduced }: { active: boolean; reduced: boolean }) {
  const [done, setDone] = React.useState(reduced ? SETUP_ITEMS.length : 0)
  const [run, setRun] = React.useState(0)
  const [off, setOff] = React.useState([] as number[])
  React.useEffect(() => {
    if (!active) return
    if (reduced) {
      setDone(SETUP_ITEMS.length)
      return
    }
    setDone(0)
    setOff([])
    const ts = SETUP_ITEMS.map((_, i) => setTimeout(() => setDone(i + 1), 520 + i * 560))
    return () => ts.forEach(clearTimeout)
  }, [active, run, reduced])
  const ready = SETUP_ITEMS.filter((_, i) => i < done && !off.includes(i)).length
  return (
    <div className="ttl-scene ttl-scene-setup">
      <div className="ttl-setup-card">
        <div className="ttl-setup-head">
          <span>
            <b>Case intake</b>
            <small>Batch #Q5-204 · {BACKEND_CONTRACT_SPEC.demoDataset.totalCases} demo cases</small>
          </span>
          <button type="button" className="ttl-btn ttl-btn-dark ttl-btn-sm" onClick={() => setRun((r) => r + 1)}>
            Score batch <Icon d={I.plus} size={14} />
          </button>
        </div>
        <ul className="ttl-setup-list">
          {SETUP_ITEMS.map((t, i) => {
            const on = i < done && !off.includes(i)
            return (
              <li key={t}>
                <button type="button" data-on={on || undefined} data-last={i === SETUP_ITEMS.length - 1 || undefined} onClick={() => (i < done ? setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i])) : setDone(i + 1))}>
                  <span className="ttl-setup-ic">{i === 0 ? <Icon d={I.vault} size={15} /> : i === 1 ? <Icon d={I.shield} size={15} /> : i === 2 ? <Icon d={I.network} size={15} /> : <Icon d={I.swap} size={15} />}</span>
                  {t}
                  <span className="ttl-tick">
                    <Icon d={I.check} size={13} stroke={2.4} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="ttl-setup-foot">
          <span>
            {ready} of {SETUP_ITEMS.length} stages
          </span>
          <span className="ttl-meter">
            <i style={{ width: (ready / SETUP_ITEMS.length) * 100 + "%" }} />
          </span>
          <span>{ready === SETUP_ITEMS.length ? "0.8s" : "…"}</span>
        </div>
        <svg className="ttl-svg ttl-cursor" data-at={done >= SETUP_ITEMS.length - 1 ? "last" : undefined} data-click={done >= SETUP_ITEMS.length || undefined} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3l14 7.5-6.2 1.6L10 18.5z" fill="var(--ttl-ink)" stroke="var(--ttl-paper)" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  )
}

function ScenePhone({ active, operating }: { active: boolean; operating: number }) {
  const [sheet, setSheet] = React.useState(false)
  const [days, setDays] = React.useState(5)
  const [state, setState] = React.useState("idle" as "idle" | "sending" | "sent")
  React.useEffect(() => {
    if (!active) setSheet(false)
  }, [active])
  const send = () => {
    setState("sending")
    setTimeout(() => setState("sent"), 900)
  }
  return (
    <div className="ttl-scene ttl-scene-phone">
      <span className="ttl-bokeh" aria-hidden="true" />
      <div className="ttl-chipfloat ttl-chipfloat-a" aria-hidden="true">
        <Icon d={I.check} size={12} stroke={2.4} /> GPS check-in · 19.07°N
      </div>
      <div className="ttl-chipfloat ttl-chipfloat-b" aria-hidden="true">
        Voice note · Marathi → Text
      </div>
      <div className="ttl-phone">
        <div className="ttl-phone-screen">
          <div className="ttl-phone-status">
            <span>9:41</span>
            <i />
          </div>
          <div className="ttl-phone-k">Field worklist · Zone 4</div>
          <div className="ttl-phone-bal">{formatCompact(operating)}</div>
          <svg className="ttl-svg ttl-phone-chart" viewBox="0 0 180 48" width="180" height="48" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 40 C20 36 28 30 44 31 S70 18 88 22 118 8 136 12 164 4 180 6" fill="none" stroke="var(--ttl-gold)" strokeWidth="1.8" />
          </svg>
          <div className="ttl-phone-card">
            <span>Broken promises</span>
            <b>34 flagged</b>
          </div>
          <button type="button" className="ttl-phone-btn" onClick={() => setSheet(true)}>
            {state === "sent" ? "Note saved ✓" : "Log borrower statement"}
          </button>
          <div className="ttl-phone-sheet" data-open={sheet || undefined}>
            <div className="ttl-phone-grip" />
            {state === "sent" ? (
              <div className="ttl-phone-sent">
                <span className="ttl-done-ic">
                  <Icon d={I.check} size={16} stroke={2.4} />
                </span>
                <b>PTP in {days} days logged</b>
                <small>Queued offline-safe · sync_agent_batch</small>
                <button type="button" onClick={() => setSheet(false)}>
                  Done
                </button>
              </div>
            ) : (
              <>
                <b>Borrower voice note</b>
                <div className="ttl-phone-amt">PTP · {days} days</div>
                <input type="range" min={1} max={14} value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Promise to pay in days" className="ttl-range" style={{ "--ttl-fill": ((days - 1) / 13) * 100 + "%" } as React.CSSProperties} tabIndex={sheet ? 0 : -1} />
                <button type="button" onClick={send} disabled={state === "sending"} tabIndex={sheet ? 0 : -1}>
                  {state === "sending" ? "Syncing…" : "Save with GPS stamp"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

const STATES = [
  { name: "Maharashtra (+72% Pos)", share: 0.46 },
  { name: "Karnataka (+64% Pos)", share: 0.35 },
  { name: "Gujarat (+58% Pos)", share: 0.19 },
]

function SceneReport({ active, accounts, colors, reduced }: { active: boolean; accounts: TtlAccount[]; colors: string[]; reduced: boolean }) {
  const [by, setBy] = React.useState("accounts" as "accounts" | "funds")
  const total = accounts.reduce((a, b) => a + b.balance, 0)
  const parts = by === "accounts" ? accounts.map((a) => ({ name: a.name, v: a.balance })) : STATES.map((f) => ({ name: f.name, v: total * f.share }))
  const target = parts.map((p) => (active && total ? (p.v / total) * 100 : 0))
  while (target.length < 3) target.push(0)
  const w = useTween(target.slice(0, 3), reduced, 1000)
  const t = useTween([active ? total : 0], reduced, 1400)
  const pct = percentages(parts.map((p) => p.v))
  return (
    <div className="ttl-scene ttl-scene-report">
      <div className="ttl-rep-card ttl-rep-back" aria-hidden="true" />
      <div className="ttl-rep-card">
        <div className="ttl-rep-head">
          <b>Portfolio &amp; Sentiment</b>
          <div className="ttl-seg" role="tablist" aria-label="Group by">
            <button type="button" role="tab" aria-selected={by === "accounts"} onClick={() => setBy("accounts")}>
              Channels
            </button>
            <button type="button" role="tab" aria-selected={by === "funds"} onClick={() => setBy("funds")}>
              States
            </button>
          </div>
        </div>
        <div className="ttl-k">Active overdue portfolio</div>
        <div className="ttl-rep-total">{formatMoney(t[0])}</div>
        <div className="ttl-rep-row">
          {parts.slice(0, 3).map((p, i) => (
            <div key={p.name}>
              <span>
                <i style={{ background: colors[i % colors.length] }} />
                {p.name}
              </span>
              <b>{formatCompact(p.v)}</b>
            </div>
          ))}
        </div>
        <div className="ttl-break-head">
          <b>Recovery &amp; sentiment mix</b>
          <span>{by === "accounts" ? "By channel" : "By state"}</span>
        </div>
        <div className="ttl-bar ttl-bar-lg">
          {parts.slice(0, 3).map((p, i) => (
            <span key={p.name} style={{ width: w[i] + "%", background: colors[i % colors.length] }} />
          ))}
        </div>
        <div className="ttl-legend">
          {parts.slice(0, 3).map((p, i) => (
            <span key={p.name}>
              <i style={{ background: colors[i % colors.length] }} />
              {pct[i]}% {p.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function Scene({ i, active, reduced, accounts, colors }: { i: number; active: boolean; reduced: boolean; accounts: TtlAccount[]; colors: string[] }) {
  const k = i % 3
  if (k === 0) return <SceneSetup active={active} reduced={reduced} />
  if (k === 1) return <ScenePhone active={active} operating={accounts[0]?.balance ?? 0} />
  return <SceneReport active={active} accounts={accounts} colors={colors} reduced={reduced} />
}

/* ------------------------------------------------------------------ coverage */

const DOTS = 500

const Coverage = React.memo(function Coverage({ title, limit, perBank, items, reduced, stationActive }: { title: string; limit: number; perBank: number; items: TtlCoverageItem[]; reduced: boolean; stationActive?: boolean }) {
  const min = perBank
  const max = limit * 2
  const [deposit, setDeposit] = React.useState(clamp(40e6, min, max))
  const [latched, setLatched] = React.useState(false)
  React.useEffect(() => {
    if (stationActive) setLatched(true)
  }, [stationActive])
  const ref = React.useRef(null as HTMLDivElement | null)
  const seen = useSeen(ref)
  const active = stationActive !== undefined ? latched : seen
  const c = coverageOf(active ? deposit : 0, perBank, limit)
  const lit = Math.round((c.covered / limit) * DOTS)
  const shown = useTween([c.covered * 0.62, Math.max(1, Math.round(c.banks * 0.35)), c.covered * 0.18], reduced, 700)
  const pos = positionOf(deposit, min, max)
  return (
    <section className="ttl-sec ttl-cov ttl-corridor-station" data-sec="coverage" data-station="coverage">
      <div className="ttl-station-inner">
        <div className="ttl-wrap">
          <h2 className="ttl-h2 ttl-cov-title" data-ttl-rise>
            <Marked text={title} />
          </h2>
          <div className="ttl-cov-items">
            {items.map((it, i) => (
              <div key={it.title} className="ttl-cov-item" data-ttl-rise>
                <span className="ttl-cov-ic">
                  <Icon d={[I.network, I.vault, I.wire, I.shield][i % 4]} size={20} stroke={1.4} />
                </span>
                <b>{it.title}</b>
                <small>{it.text}</small>
              </div>
            ))}
          </div>
          <div className="ttl-cov-calc" ref={ref} data-ttl-rise>
            <div className="ttl-cov-ctl">
              <div className="ttl-k">Monthly overdue portfolio</div>
              <div className="ttl-cov-dep">{formatCompact(deposit)}</div>
              <input
                type="range"
                className="ttl-range ttl-range-lg"
                min={0}
                max={1000}
                value={Math.round(pos * 1000)}
                onChange={(e) => setDeposit(depositAt(+e.target.value / 1000, min, max))}
                aria-label="Monthly overdue portfolio"
                aria-valuetext={formatCompact(deposit)}
                style={{ "--ttl-fill": pos * 100 + "%" } as React.CSSProperties}
              />
              <div className="ttl-cov-scale">
                <span>{formatCompact(min)}</span>
                <span>{formatCompact(max)}</span>
              </div>
              <dl className="ttl-cov-out">
                <div>
                  <dt>Digital self-cure</dt>
                  <dd>{formatCompact(shown[0])}</dd>
                </div>
                <div>
                  <dt>Field agents</dt>
                  <dd>{Math.round(shown[1])}</dd>
                </div>
                <div>
                  <dt>OpEx saved</dt>
                  <dd>{formatCompact(shown[2])}</dd>
                </div>
              </dl>
              <p className="ttl-fine">Low-risk cases resolve via frequency-capped SMS &amp; email payment links (WhatsApp roadmap); high-risk cases route to pin-code field agents.</p>
            </div>
            <div className="ttl-dots-wrap">
              <div className="ttl-dots" role="img" aria-label={lit + " of " + DOTS + " portfolio capacity units active"}>
                {Array.from({ length: DOTS }, (_, i) => (
                  <i key={i} data-on={i < lit || undefined} style={{ transitionDelay: reduced ? "0ms" : Math.min(i, 400) * 1.4 + "ms" }} />
                ))}
              </div>
              <p className="ttl-fine">
                Each node represents automated risk-scoring &amp; compliance capacity scaling from a single branch pilot to multi-region NBFC rollout.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
})

/* ------------------------------------------------------------------ pricing */

function Pricing({ p, reduced, stationActive }: { p: NonNullable<TealTreasuryLandingProps["pricing"]>; reduced: boolean; stationActive?: boolean }) {
  const [addon, setAddon] = React.useState(false)
  const [n, setN] = React.useState(6)
  const annual = p.annual === undefined ? 5000 : p.annual
  const frag = fragmentedCost(n)
  const bars = useTween([frag, annual ?? 0], reduced, 600)
  const top = Math.max(frag, annual ?? 0)
  return (
    <section className="ttl-sec ttl-price ttl-corridor-station" data-sec="pricing" data-station="pricing">
      <span className="ttl-price-glow" aria-hidden="true" />
      <div className="ttl-station-inner">
        <div className="ttl-wrap ttl-split">
          <div className="ttl-label">{p.label ?? "Pricing"}</div>
          <div>
            <h2 className="ttl-price-big" data-ttl-rise>
              <span>{p.price ?? "$5k"}</span> {p.unit ?? "annual fee"}
            </h2>
            <p className="ttl-price-intro" data-ttl-rise>
              {p.intro ?? "One annual all-in fee that includes:"}
            </p>
            <ul className="ttl-price-list">
              {(p.items ?? DEFAULT_PRICING_ITEMS).map((t) => (
                <li key={t} data-ttl-rise>
                  <svg className="ttl-svg ttl-price-check" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path d={I.check} />
                  </svg>
                  {t}
                </li>
              ))}
              {p.addon ? (
                <li data-ttl-rise className="ttl-price-addon">
                  <button type="button" aria-expanded={addon} onClick={() => setAddon((a) => !a)}>
                    <span className="ttl-plus" data-open={addon || undefined}>
                      <Icon d={I.plus} size={16} />
                    </span>
                    {p.addon.title}
                  </button>
                  <div className="ttl-collapse" data-open={addon || undefined}>
                    <div>
                      <p>{p.addon.text}</p>
                    </div>
                  </div>
                </li>
              ) : null}
            </ul>
            {annual !== null ? (
              <div className="ttl-compare" data-ttl-rise>
                <div className="ttl-compare-head">
                  <span>Branches &amp; loan portfolios</span>
                  <div className="ttl-step">
                    <button type="button" onClick={() => setN((v) => Math.max(1, v - 1))} aria-label="Fewer">
                      −
                    </button>
                    <output aria-live="polite">{n}</output>
                    <button type="button" onClick={() => setN((v) => Math.min(40, v + 1))} aria-label="More">
                      +
                    </button>
                  </div>
                </div>
                <div className="ttl-cbar">
                  <span>Fragmented spreadsheets</span>
                  <i style={{ width: (bars[0] / top) * 100 + "%" }} />
                  <b>{formatMoney(bars[0] * 12, 0)}/yr</b>
                </div>
                <div className="ttl-cbar ttl-cbar-us">
                  <span>RecoverIQ SaaS</span>
                  <i style={{ width: (bars[1] / top) * 100 + "%" }} />
                  <b>{formatMoney(bars[1] * 12, 0)}/yr</b>
                </div>
                <p className="ttl-fine">Illustrative: manual allocation overhead, duplicate follow-ups and compliance audits vs. one unified B2B platform.</p>
              </div>
            ) : null}
            {p.note !== "" ? <p className="ttl-fine ttl-price-note">{p.note ?? "Pricing is per fund family. Premium features are quoted before you opt in."}</p> : null}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ faq */

function Faq({ f, stationActive }: { f: NonNullable<TealTreasuryLandingProps["faq"]>; stationActive?: boolean }) {
  const items = f.items ?? DEFAULT_FAQ
  const contact = f.contact ?? "team.aether@recoveriq.in"
  return (
    <section className="ttl-sec ttl-faq ttl-corridor-station" data-sec="faq" data-station="faq" aria-labelledby="ttl-faq-heading">
      <div className="ttl-station-inner">
        <div className="ttl-wrap ttl-split">
          <div className="ttl-label">{f.label ?? "FAQ"}</div>
          <div>
            <h2 id="ttl-faq-heading" className="ttl-h2 ttl-faq-title" data-ttl-rise>
              <Marked text={f.title ?? "Everything you\nneed to know"} />
            </h2>
            <div className="ttl-faq-list">
              {items.map((it) => (
                <details key={it.q} data-ttl-rise>
                  <summary>
                    <span>{it.q}</span>
                    <span className="ttl-plus" aria-hidden="true">
                      <Icon d={I.plus} size={16} />
                    </span>
                  </summary>
                  <div>
                    <p>{it.a}</p>
                  </div>
                </details>
              ))}
            </div>
            {contact ? (
              <p className="ttl-fine ttl-faq-more">
                For any other questions, reach out to <a href={"mailto:" + contact}>{contact}</a>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ cta */

function Cta({ c, brand, onGetStarted, openSignal, reduced, go, stationActive }: { c: NonNullable<TealTreasuryLandingProps["cta"]>; brand: string; onGetStarted?: (email: string) => unknown; openSignal: number; reduced: boolean; go: (href?: string) => (e: React.MouseEvent) => void; stationActive?: boolean }) {
  const ctaUid = React.useId()
  const [open, setOpen] = React.useState(false)
  const [email, setEmail] = React.useState("")
  const [state, setState] = React.useState("idle" as "idle" | "sending" | "done" | "error" | "invalid")
  const inputRef = React.useRef(null as HTMLInputElement | null)
  const cardRef = React.useRef(null as HTMLDivElement | null)
  React.useEffect(() => {
    if (!openSignal) return
    setOpen(true)
    const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), reduced ? 0 : 650)
    return () => clearTimeout(t)
  }, [openSignal, reduced])
  React.useEffect(() => {
    const card = cardRef.current
    if (!card || reduced) return
    const blobs = Array.from(card.querySelectorAll(".ttl-blob")) as HTMLElement[]
    const movers = blobs.map((b, i) => ({
      x: gsap.quickTo(b, "x", { duration: 1.4 + i * 0.5, ease: "power3.out" }),
      y: gsap.quickTo(b, "y", { duration: 1.4 + i * 0.5, ease: "power3.out" }),
    }))
    const move = (e: PointerEvent) => {
      const r = card.getBoundingClientRect()
      const dx = e.clientX - r.left - r.width / 2
      const dy = e.clientY - r.top - r.height / 2
      movers.forEach((m, i) => {
        const k = [0.35, -0.25, 0.18][i] ?? 0.2
        m.x(dx * k)
        m.y(dy * k)
      })
    }
    card.addEventListener("pointermove", move)
    return () => {
      card.removeEventListener("pointermove", move)
      blobs.forEach((b) => gsap.killTweensOf(b))
    }
  }, [reduced])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!open) {
      setOpen(true)
      setTimeout(() => inputRef.current?.focus(), reduced ? 0 : 420)
      return
    }
    if (!isEmail(email)) {
      setState("invalid")
      inputRef.current?.focus()
      return
    }
    setState("sending")
    const ok = await settle(onGetStarted ? () => onGetStarted(email.trim()) : undefined, 900)
    setState(ok ? "done" : "error")
  }
  return (
    <section className="ttl-sec ttl-cta-sec ttl-corridor-station" data-sec="get-started" data-station="cta">
      <div className="ttl-station-inner">
        <div className="ttl-wrap">
          <div className="ttl-cta" ref={cardRef}>
            <span className="ttl-blob ttl-blob-a" aria-hidden="true" />
            <span className="ttl-blob ttl-blob-b" aria-hidden="true" />
            <span className="ttl-blob ttl-blob-c" aria-hidden="true" />
            <span className="ttl-grain" aria-hidden="true" />
            <div className="ttl-cta-in">
              <h2 className="ttl-h2">
                <Marked text={c.title ?? "Ready to experience\n" + brand + " Treasury?"} />
              </h2>
              <p>{c.text ?? "Get started in less than five minutes. Flexible, secure and streamlined banking for every fund you manage."}</p>
              {state === "done" ? (
                <div className="ttl-cta-done" role="status">
                  <span className="ttl-done-ic">
                    <Icon d={I.check} size={16} stroke={2.4} />
                  </span>
                  Check {email.trim()} for your setup link.
                </div>
              ) : (
                <form className="ttl-cta-row" onSubmit={submit} noValidate>
                  <div className="ttl-morph" data-open={open || undefined} data-bad={state === "invalid" || state === "error" || undefined}>
                    <input
                      ref={inputRef}
                      id={ctaUid + "-cta-email"}
                      name="email"
                      type="email"
                      placeholder="you@lender.in"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (state !== "sending") setState("idle")
                      }}
                      tabIndex={open ? 0 : -1}
                      aria-label="Work email"
                      aria-invalid={state === "invalid" || undefined}
                    />
                    <button type="submit" disabled={state === "sending"}>
                      <span className="ttl-morph-label">{c.button ?? "Get started"}</span>
                      <span className="ttl-morph-go">{state === "sending" ? <span className="ttl-spin" /> : <Icon d={I.arrow} size={16} />}</span>
                    </button>
                  </div>
                  {c.secondary !== undefined ? (
                    <a className="ttl-btn ttl-btn-glass" href={c.secondary.href ?? "#"} onClick={go(c.secondary.href)}>
                      {c.secondary.label}
                    </a>
                  ) : (
                    <a className="ttl-btn ttl-btn-glass" href="#faq" onClick={go("#faq")}>
                      Contact sales
                    </a>
                  )}
                </form>
              )}
              {state === "invalid" ? (
                <p className="ttl-err" role="alert">
                  Enter a work email like name@fund.com.
                </p>
              ) : state === "error" ? (
                <p className="ttl-err" role="alert">
                  That didn't go through. Try again in a moment.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Dial() {
  const ticks = Array.from({ length: 72 }, (_, i) => i)
  return (
    <svg className="ttl-svg ttl-dial" viewBox="0 0 320 320" width="320" height="320" aria-hidden="true">
      <circle cx="160" cy="160" r="152" fill="none" stroke="var(--ttl-deep-muted)" strokeOpacity="0.35" />
      <g className="ttl-dial-ticks">
        {ticks.map((i) => {
          const a = (i / ticks.length) * Math.PI * 2
          const long = i % 6 === 0
          const r1 = long ? 128 : 136
          return <line key={i} x1={160 + Math.cos(a) * r1} y1={160 + Math.sin(a) * r1} x2={160 + Math.cos(a) * 146} y2={160 + Math.sin(a) * 146} stroke="var(--ttl-deep-ink)" strokeOpacity={long ? 0.7 : 0.3} strokeWidth={long ? 1.6 : 1} />
        })}
      </g>
      <g className="ttl-dial-ring">
        <circle cx="160" cy="160" r="112" fill="none" stroke="var(--ttl-deep-muted)" strokeOpacity="0.4" strokeDasharray="2 6" />
        <circle cx="160" cy="48" r="5" fill="var(--ttl-gold)" />
        <circle cx="272" cy="160" r="3" fill="var(--ttl-deep-ink)" />
      </g>
      <circle cx="160" cy="160" r="88" fill="none" stroke="var(--ttl-deep-muted)" strokeOpacity="0.3" />
      <circle cx="160" cy="160" r="66" fill="var(--ttl-lilac)" />
      <circle cx="160" cy="160" r="44" fill="var(--ttl-deep)" fillOpacity="0.12" />
      <g transform="translate(136 134)" fill="none" stroke="var(--ttl-lilac-ink)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        <path d="M4 44h40M8 44V22l16-12 16 12v22M18 44V32h12v12" />
        <circle cx="24" cy="22" r="3" fill="var(--ttl-gold)" stroke="none" />
      </g>
    </svg>
  )
}

/* ------------------------------------------------------------------ resources */

function ResourceArt({ art, i, uid }: { art: TtlResourceArt; i: number; uid: string }) {
  if (art === "dashboard")
    return (
      <div className="ttl-art ttl-art-dash" aria-hidden="true">
        <div className="ttl-art-win">
          <i />
          <i />
          <i />
          <span className="ttl-art-side" />
          <b>₹6,32,56,000</b>
          <span className="ttl-art-bars">
            <em style={{ width: "30%" }} />
            <em style={{ width: "62%" }} />
            <em style={{ width: "8%" }} />
          </span>
          <span className="ttl-art-rows" />
        </div>
      </div>
    )
  if (art === "report")
    return (
      <div className="ttl-art ttl-art-report" aria-hidden="true">
        <div className="ttl-art-paper">
          <small>Analytics · Quasar 5.0</small>
          <b>
            City &amp; State
            <br />
            Repayment
            <br />
            Sentiment
          </b>
          <svg className="ttl-svg" viewBox="0 0 120 60" width="120" height="60">
            {Array.from({ length: 12 }, (_, k) => (
              <rect key={k} x={k * 10} y={60 - (12 + ((k * 37) % 41))} width="6" height={12 + ((k * 37) % 41)} fill={k === 9 ? "var(--ttl-gold)" : "var(--ttl-ink)"} opacity={k === 9 ? 1 : 0.18} />
            ))}
          </svg>
        </div>
      </div>
    )
  const lines = art === "multi" ? 3 : 1
  return (
    <div className="ttl-art ttl-art-chart" aria-hidden="true">
      <svg className="ttl-svg" viewBox="0 0 240 140" width="240" height="140" preserveAspectRatio="none">
        <defs>
          <linearGradient id={uid + "r" + i} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--ttl-gold)" stopOpacity="0.25" />
            <stop offset="1" stopColor="var(--ttl-gold)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[28, 56, 84, 112].map((y) => (
          <line key={y} x1="0" x2="240" y1={y} y2={y} stroke="var(--ttl-rule)" />
        ))}
        {Array.from({ length: lines }, (_, k) => {
          const s = series(7 + i * 13 + k * 5, 24, 0.12, 0.03 - k * 0.012)
          const p = sparkPath(s, 240, 140, 18 + k * 8)
          return (
            <g key={k}>
              {k === 0 ? <path d={p.area} fill={"url(#" + uid + "r" + i + ")"} /> : null}
              <path d={p.line} fill="none" stroke={["var(--ttl-gold)", "var(--ttl-ink)", "var(--ttl-chart-c)"][k]} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/* ------------------------------------------------------------------ the page */

export default function TealTreasuryLanding({
  brand = "Vaultline",
  portalUrl,
  logo,
  nav = DEFAULT_NAV,
  hero = {},
  accounts: accountsProp = DEFAULT_ACCOUNTS,
  activity: activityProp = DEFAULT_ACTIVITY,
  fund = "Vaultline Fund II, L.P.",
  benefits = {},
  features = {},
  coverage = {},
  pricing = {},
  faq = {},
  cta = {},
  operating = {},
  resources = {},
  footer = {},
  palette,
  onTransfer,
  onGetStarted,
  mergeHeroAndConsole = false,
  height = "100svh",
  className,
}: TealTreasuryLandingProps) {
  const pal = resolvePalette(palette)
  const reduced = useReduced()
  const wide = useWide()
  const corridorActive = wide && !reduced
  const rootRef = React.useRef(null as HTMLDivElement | null)
  const sentinelRef = React.useRef(null as HTMLSpanElement | null)
  const runwayRef = React.useRef(null as HTMLDivElement | null)
  const viewportRef = React.useRef(null as HTMLDivElement | null)
  const stageRef = React.useRef(null as HTMLDivElement | null)
  const gridRef = React.useRef(null as HTMLDivElement | null)
  const corridorCtrlRef = React.useRef(null as CorridorController | null)
  const uid = React.useId().replace(/:/g, "")

  const [accounts, setAccounts] = React.useState(accountsProp)
  const [activity, setActivity] = React.useState(activityProp)
  // the floating card starts as a plausible sweep from the second account into the first
  const [last, setLast] = React.useState(() => ({
    amount: Math.max(50000, Math.round(((accountsProp[1] ?? accountsProp[0])?.balance ?? 0) * 0.2055 / 50000) * 50000),
    from: (accountsProp[1] ?? accountsProp[0])?.name ?? "",
    to: accountsProp[0]?.name ?? "",
    n: 0,
  }))
  const [scrolled, setScrolled] = React.useState(false)
  const [feat, setFeat] = React.useState(0)
  const [activeStation, setActiveStation] = React.useState("hero-entry")
  const [briefModal, setBriefModal] = React.useState<TtlBriefModal | null>(null)
  const briefDialogRef = React.useRef(null as HTMLDialogElement | null)
  const activeStationRef = React.useRef("hero-entry")
  activeStationRef.current = activeStation
  const [ctaSignal, setCtaSignal] = React.useState(0)
  const accountsRef = React.useRef(accounts)
  accountsRef.current = accounts
  const alive = React.useRef(true)
  React.useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  React.useEffect(() => {
    const dialog = briefDialogRef.current
    if (!dialog || !briefModal) return
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal()
    } else {
      dialog.setAttribute("open", "")
    }
  }, [briefModal])

  // Fallback light-dismiss when native closedby attribute is unavailable
  React.useEffect(() => {
    const dialog = briefDialogRef.current
    if (!dialog || typeof HTMLDialogElement === "undefined" || "closedBy" in HTMLDialogElement.prototype) return
    let pressedOutside = false
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }
    const onDown = (e: PointerEvent) => {
      if (dialog.open) pressedOutside = outside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (dialog.open && pressedOutside && outside(e)) {
        pressedOutside = false
        if (typeof dialog.close === "function") dialog.close()
        else {
          dialog.removeAttribute("open")
          setBriefModal(null)
        }
      }
    }
    dialog.addEventListener("pointerdown", onDown)
    dialog.addEventListener("pointerup", onUp)
    return () => {
      dialog.removeEventListener("pointerdown", onDown)
      dialog.removeEventListener("pointerup", onUp)
    }
  }, [briefModal])

  const closeBriefModal = React.useCallback(() => {
    const dialog = briefDialogRef.current
    if (dialog) {
      if (typeof dialog.close === "function" && dialog.open) dialog.close()
      else dialog.removeAttribute("open")
      dialog.returnValue = ""
    }
    setBriefModal(null)
  }, [])

  const colors = React.useMemo(() => [...pal.chart], [pal.chart[0], pal.chart[1], pal.chart[2]])
  const h = hero ?? null
  const heroTitle = h?.title ?? "*Treasury*—centralized\ncapital management"
  const featItems = (features?.items ?? DEFAULT_FEATURES).slice(0, 3)
  const stats = benefits?.stats ?? DEFAULT_STATS
  const resItems = resources?.items ?? DEFAULT_RESOURCES

  const mountedStations = React.useMemo(() => {
    const enabled = new Set<string>(mergeHeroAndConsole ? ["architecture-previews"] : ["console-stage", "architecture-previews"])
    if (h || mergeHeroAndConsole) enabled.add("hero-entry")
    if (benefits) enabled.add("benefits")
    if (features && featItems.length) enabled.add("pillars")
    if (coverage) enabled.add("coverage")
    if (pricing) enabled.add("pricing")
    if (faq) enabled.add("faq")
    if (cta) enabled.add("cta")
    if (operating) enabled.add("operating")
    if (resources && resItems.length) enabled.add("resources")
    if (footer) enabled.add("footer")
    return CORRIDOR_STATION_CATALOG.filter((s) => enabled.has(s.id))
  }, [h, benefits, features, featItems.length, coverage, pricing, faq, cta, operating, resources, resItems.length, footer])
  const mountedKey = mountedStations.map((s) => s.id).join(",")

  // scroll within the page; in desktop corridor mode, route anchors through timeline offsets
  const go = React.useCallback(
    (href?: string) => (e: React.MouseEvent) => {
      if (!href || !href.startsWith("#")) return
      const root = rootRef.current
      if (!root) return
      const id = href.slice(1)
      if (corridorActive && corridorCtrlRef.current) {
        const rawTargetKey = resolveStationKey(id)
        const targetKey = mergeHeroAndConsole && rawTargetKey === "console-stage" ? "hero-entry" : rawTargetKey
        if (corridorCtrlRef.current.scrollToStation(targetKey, reduced ? "auto" : "smooth")) {
          e.preventDefault()
          if (targetKey === "cta") setCtaSignal((s) => s + 1)
          return
        }
      }
      const el = id === "top" || id === "" ? root : (root.querySelector('[data-sec="' + id + '"]') as HTMLElement | null)
      if (!el) return
      e.preventDefault()
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })
      if (id === "get-started") setCtaSignal((s) => s + 1)
    },
    [corridorActive, reduced],
  )

  const handleStationSelect = React.useCallback(
    (stationId: string) => {
      const targetId = mergeHeroAndConsole && stationId === "console-stage" ? "hero-entry" : stationId
      const behavior: ScrollBehavior = reduced ? "auto" : "smooth"
      if (corridorCtrlRef.current?.scrollToStation(targetId, behavior)) {
        if (targetId === "cta") setCtaSignal((s) => s + 1)
        return
      }
      const el = rootRef.current?.querySelector(`[data-station="${targetId}"]`) as HTMLElement | null
      el?.scrollIntoView({ behavior, block: "start" })
    },
    [reduced, mergeHeroAndConsole],
  )

  const handleStationFocusIn = React.useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (!corridorActive || !corridorCtrlRef.current) return
      const target = e.target as HTMLElement | null
      const stationEl = target?.closest("[data-station]") as HTMLElement | null
      const stationId = stationEl?.dataset.station
      if (stationId && stationId !== activeStationRef.current) {
        corridorCtrlRef.current.scrollToStation(stationId, "auto")
      }
    },
    [corridorActive],
  )

  const confirmTransfer = React.useCallback(
    async (t: TtlTransfer) => {
      const ok = await settle(onTransfer ? () => onTransfer(t) : undefined, 950)
      if (!ok || !alive.current) return false
      const res = applyTransfer(accountsRef.current, t)
      if (!res.ok) return false
      const f = accountsRef.current.find((a) => a.id === t.from)
      const to = accountsRef.current.find((a) => a.id === t.to)
      setAccounts(res.accounts)
      const d = new Date()
      const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
      setActivity((list) => [
        { id: "t" + d.getTime(), date, text: (t.memo || "Internal transfer") + " → " + (to?.name ?? ""), account: f?.name ?? "", amount: -t.amount, status: "Settled" },
        { id: "r" + d.getTime(), date, text: (t.memo || "Internal transfer") + " ← " + (f?.name ?? ""), account: to?.name ?? "", amount: t.amount, status: "Settled" },
        ...list,
      ])
      setLast((l) => ({ amount: t.amount, from: f?.name ?? "", to: to?.name ?? "", n: l.n + 1 }))
      return true
    },
    [onTransfer],
  )

  // the nav takes a surface once the top of the page has scrolled away
  React.useEffect(() => {
    const el = sentinelRef.current
    if (!el || typeof IntersectionObserver === "undefined") return
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // in vertical mobile/fallback flow, visible feature block drives the stage
  React.useEffect(() => {
    if (corridorActive) return
    const root = rootRef.current
    if (!root || typeof IntersectionObserver === "undefined") return
    const blocks = Array.from(root.querySelectorAll("[data-feat]")) as HTMLElement[]
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) setFeat(+(e.target as HTMLElement).dataset.feat!)
      },
      { rootMargin: "-45% 0px -45% 0px" },
    )
    blocks.forEach((b) => io.observe(b))
    return () => io.disconnect()
  }, [features, corridorActive])

  // Sub-animations inside Benefits/Pricing run on the compositor via [data-active="true"] CSS transitions.
  // Avoid triggering GSAP ScrollTrigger.refresh() on transitionend or internal pinned-panel DOM size shifts.
  useIso(() => {
    const root = rootRef.current
    if (!root || reduced) {
      corridorCtrlRef.current = null
      return
    }
    gsap.registerPlugin(ScrollTrigger)
    const q = gsap.utils.selector(root)
    const one = (s: string) => q(s)[0] as Element | undefined

    // Crisp fast intro reveal on opening headline words and CTAs (no mask clipping)
    const intro = gsap.timeline({ defaults: { ease: "power3.out" } })
    const heroWords = q(".ttl-hero-word")
    const heroFades = q(".ttl-hero-fade")
    if (heroWords.length) {
      intro.fromTo(heroWords, { y: 14, autoAlpha: 0.15 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.03, clearProps: "transform,opacity,visibility" })
    }
    if (heroFades.length) {
      intro.fromTo(heroFades, { y: 10, autoAlpha: 0.1 }, { y: 0, autoAlpha: 1, duration: 0.45, stagger: 0.05, clearProps: "transform,opacity,visibility" }, heroWords.length ? "-=0.3" : 0)
    }

    let ctrl: CorridorController | null = null
    let mm: gsap.Context | null = null

    if (wide && runwayRef.current && viewportRef.current && stageRef.current) {
      const stations = Array.from(stageRef.current.querySelectorAll("[data-station]")) as HTMLElement[]
      const dialTicks = q(".ttl-dial-ticks")
      const dialRing = q(".ttl-dial-ring")
      ctrl = buildCorridorMasterTimeline({
        gsap,
        ScrollTrigger,
        runway: runwayRef.current,
        viewport: viewportRef.current,
        stations,
        gridEl: gridRef.current,
        progressEl: one(".ttl-progress") as HTMLElement | null,
        onStationChange: (id) => setActiveStation((prev) => (prev === id ? prev : id)),
        onFeatureBeatChange: (beat) => setFeat((prev) => (prev === beat ? prev : beat)),
        onDialProgress: (p) => {
          if (dialTicks.length) gsap.set(dialTicks, { rotation: 140 * p, svgOrigin: "160 160" })
          if (dialRing.length) gsap.set(dialRing, { rotation: -220 * p, svgOrigin: "160 160" })
        },
      })
      corridorCtrlRef.current = ctrl
    } else {
      corridorCtrlRef.current = null
      mm = gsap.context(() => {
        const prog = q(".ttl-progress")
        if (prog.length) gsap.fromTo(prog, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.3 } })
        const device = one(".ttl-device")
        if (device)
          gsap.fromTo(
            device,
            { scale: 0.94, opacity: 0.85 },
            { scale: 1, opacity: 1, ease: "none", scrollTrigger: { trigger: one(".ttl-device-wrap"), start: "top 92%", end: "top 40%", scrub: 0.6 } },
          )
        const words = q(".ttl-bword")
        if (words.length && one(".ttl-benefits-text"))
          gsap.fromTo(words, { opacity: 0.2 }, { opacity: 1, stagger: 0.04, ease: "none", scrollTrigger: { trigger: one(".ttl-benefits-text"), start: "top 85%", end: "bottom 50%", scrub: true } })
        if (q(".ttl-stat-rule").length && one(".ttl-stats"))
          gsap.fromTo(q(".ttl-stat-rule"), { scaleX: 0 }, { scaleX: 1, duration: 1, ease: "power3.inOut", stagger: 0.12, scrollTrigger: { trigger: one(".ttl-stats"), start: "top 88%", once: true } })
        const rise = q("[data-ttl-rise]")
        if (rise.length) {
          gsap.set(rise, { y: 20, scale: 0.96, autoAlpha: 0 })
          ScrollTrigger.batch(rise, {
            start: "top 92%",
            once: true,
            onEnter: (els) => gsap.to(els, { y: 0, scale: 1, autoAlpha: 1, duration: 0.75, ease: "power3.out", stagger: 0.06, overwrite: true }),
          })
        }
        if (q(".ttl-price-check path").length && one(".ttl-price-list"))
          gsap.fromTo(q(".ttl-price-check path"), { strokeDashoffset: 26 }, { strokeDashoffset: 0, duration: 0.7, ease: "power2.out", stagger: 0.12, scrollTrigger: { trigger: one(".ttl-price-list"), start: "top 85%", once: true } })
      }, root)
    }

    let t = 0
    let lastW = typeof window !== "undefined" ? window.innerWidth : 0
    let lastH = typeof window !== "undefined" ? window.innerHeight : 0
    const refresh = () => {
      if (wide && typeof window !== "undefined") {
        // Desktop corridor uses a fixed 100dvh viewport; skip internal layout noise unless viewport dimensions change.
        if (window.innerWidth === lastW && window.innerHeight === lastH) return
        lastW = window.innerWidth
        lastH = window.innerHeight
      }
      clearTimeout(t)
      t = window.setTimeout(() => ScrollTrigger.refresh(), 160)
    }
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(refresh) : null
    ro?.observe(root)
    return () => {
      ro?.disconnect()
      clearTimeout(t)
      intro.kill()
      ctrl?.destroy()
      corridorCtrlRef.current = null
      mm?.revert()
    }
  }, [wide, reduced, mountedKey])

  const style = {
    "--ttl-h": height,
    "--ttl-page": pal.page,
    "--ttl-paper": pal.paper,
    "--ttl-ink": pal.ink,
    "--ttl-muted": pal.muted,
    "--ttl-rule": pal.rule,
    "--ttl-deep": pal.deep,
    "--ttl-deep-ink": pal.deepInk,
    "--ttl-deep-muted": pal.deepMuted,
    "--ttl-gold": pal.gold,
    "--ttl-lilac": pal.lilac,
    "--ttl-lilac-ink": pal.lilacInk,
    "--ttl-accent": pal.accent,
    "--ttl-accent-ink": pal.accentInk,
    "--ttl-good": pal.good,
    "--ttl-chart-c": pal.chart[2],
    "--ttl-glow-a": pal.glow[0],
    "--ttl-glow-b": pal.glow[1],
    "--ttl-glow-c": pal.glow[2],
  } as React.CSSProperties

  return (
    <div
      ref={rootRef}
      className={"ttl-root" + (className ? " " + className : "")}
      style={style}
      data-sec="top"
      data-corridor={corridorActive ? "on" : undefined}
      data-merged-hero={mergeHeroAndConsole ? "true" : undefined}
    >
      <LandingStyles />
      <a href="#main-content" className="ttl-skip">Skip to main content</a>
      <span ref={sentinelRef} className="ttl-sentinel" aria-hidden="true" />
      {nav ? <Nav brand={brand} logo={logo} nav={nav} go={go} scrolled={scrolled} /> : null}

      <main id="main-content" tabIndex={-1}>
        <div ref={runwayRef} className="ttl-corridor-runway">
          <div ref={viewportRef} className="ttl-corridor-viewport">
            <div ref={gridRef} className="ttl-corridor-grid" aria-hidden="true" />
            <div ref={stageRef} className="ttl-corridor-stage" onFocusCapture={handleStationFocusIn}>
              {/* 01 hero entry (or unified editorial + console stage when mergeHeroAndConsole=true) */}
              {mergeHeroAndConsole ? (
                <section className="ttl-hero ttl-hero--merged ttl-corridor-station" data-sec="dashboard" data-station="hero-entry">
                  <div className="ttl-station-inner ttl-hero-inner ttl-hero-inner--merged">
                    <div className="ttl-wrap ttl-merged-stage">
                      <header className="ttl-merged-masthead">
                        <div className="ttl-merged-copy">
                          <div className="ttl-merged-kicker ttl-hero-fade">
                            <span className="ttl-merged-dot" aria-hidden="true" />
                            <span>08:00–19:00 IST Policy Window</span>
                            <span aria-hidden="true">·</span>
                            <span>{fund}</span>
                          </div>
                          <h1 className="ttl-h1 ttl-h1--merged">
                            {markedWords(heroTitle).map((w, i, all) => (
                              <React.Fragment key={i}>
                                <span className="ttl-mask">
                                  <span className="ttl-hero-word">
                                    <span className={w.mark ? "ttl-gold" : undefined}>{w.word}</span>
                                    {w.tail}
                                  </span>
                                </span>
                                {w.br ? " " : w.glue || i === all.length - 1 ? null : " "}
                              </React.Fragment>
                            ))}
                          </h1>
                          {h?.text !== "" ? (
                            <p className="ttl-hero-text ttl-hero-text--merged ttl-hero-fade">
                              {h?.text ?? "Deduplicates intake, scores risk with explainable factors, and unites agents, paylinks, and audit logs."}
                            </p>
                          ) : null}
                        </div>

                        <div className="ttl-merged-actions ttl-hero-fade">
                          <a className="ttl-btn ttl-btn-sm ttl-btn-lilac" href={(h?.secondary ?? { href: "#architecture-previews" }).href ?? "#"} onClick={go((h?.secondary ?? { href: "#architecture-previews" }).href)}>
                            {(h?.secondary ?? { label: "Interactive Demo" }).label}
                          </a>
                          <a className="ttl-btn ttl-btn-sm ttl-btn-dark" href={(h?.primary ?? { href: "#get-started" }).href ?? "#"} onClick={go((h?.primary ?? { href: "#get-started" }).href)}>
                            {(h?.primary ?? { label: "Request pilot" }).label}
                          </a>
                          <button type="button" className="ttl-walk-cue ttl-walk-cue--inline" onClick={() => handleStationSelect("benefits")}>
                            <span>Walk corridor</span>
                            <Icon d={I.down} size={13} />
                          </button>
                        </div>
                      </header>

                      <div className="ttl-merged-console-wrap ttl-hero-fade">
                        <h2 className="visually-hidden">Interactive Recovery Console</h2>
                        <div className="ttl-device ttl-device--merged">
                          <div className="ttl-device-bezel ttl-device-bezel--merged">
                            <MemoDashboard brand={brand} fund={fund} portalUrl={portalUrl} accounts={accounts} activity={activity} colors={colors} reduced={reduced} onConfirm={confirmTransfer} />
                          </div>
                        </div>
                        <div className="ttl-merged-status" aria-live="polite">
                          <span>Interactive preview · Click channels, ranges, or Reallocate inside console</span>
                          <span className="ttl-merged-event">
                            Latest: <b>{formatMoney(last.amount)}</b> {last.from} → {last.to}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <>
                  {h ? (
                    <section className="ttl-hero ttl-corridor-station" data-sec="dashboard" data-station="hero-entry">
                      <span className="ttl-hero-glow" aria-hidden="true" />
                      <span className="ttl-hero-grid" aria-hidden="true" />
                      <div className="ttl-station-inner ttl-hero-inner">
                        <div className="ttl-wrap ttl-hero-head">
                          <h1 className="ttl-h1">
                            {markedWords(heroTitle).map((w, i, all) => (
                              <React.Fragment key={i}>
                                <span className="ttl-mask">
                                  <span className="ttl-hero-word">
                                    <span className={w.mark ? "ttl-gold" : undefined}>{w.word}</span>
                                    {w.tail}
                                  </span>
                                </span>
                                {w.br ? <br /> : w.glue || i === all.length - 1 ? null : " "}
                              </React.Fragment>
                            ))}
                          </h1>
                          {h.text !== "" ? <p className="ttl-hero-text ttl-hero-fade">{h.text ?? "Open, operate and report on every fund account from one live dashboard: operating cash, money market funds and FDIC-swept vaults."}</p> : null}
                          <div className="ttl-hero-ctas ttl-hero-fade">
                            <a className="ttl-btn ttl-btn-lilac" href={(h.secondary ?? { href: "#faq" }).href ?? "#"} onClick={go((h.secondary ?? { href: "#faq" }).href)}>
                              {(h.secondary ?? { label: "Contact sales" }).label}
                            </a>
                            <a className="ttl-btn ttl-btn-dark" href={(h.primary ?? { href: "#get-started" }).href ?? "#"} onClick={go((h.primary ?? { href: "#get-started" }).href)}>
                              {(h.primary ?? { label: "Get started" }).label}
                            </a>
                          </div>
                          <button type="button" className="ttl-walk-cue ttl-hero-fade" onClick={() => handleStationSelect("console-stage")}>
                            <span>Scroll to walk inside</span>
                            <Icon d={I.down} size={14} />
                          </button>
                        </div>
                      </div>
                    </section>
                  ) : null}

                  {/* 02 interactive recovery console */}
                  <section className="ttl-sec ttl-console-sec ttl-corridor-station" data-sec="console" data-station="console-stage">
                    <div className="ttl-station-inner">
                      <div className="ttl-device-wrap">
                        <h2 className="visually-hidden">Interactive Recovery Console</h2>
                        <div className="ttl-device">
                          <div className="ttl-device-bezel">
                            <MemoDashboard brand={brand} fund={fund} portalUrl={portalUrl} accounts={accounts} activity={activity} colors={colors} reduced={reduced} onConfirm={confirmTransfer} />
                          </div>
                        </div>
                        <div className="ttl-floats" aria-live="polite">
                          <div className="ttl-float">
                            <div className="ttl-float-in">
                              <FlowCard title="Case reallocation" amount={last.amount} from={last.from} to={last.to} flash={last.n} />
                            </div>
                          </div>
                          <div className="ttl-float ttl-float-2">
                            <div className="ttl-float-in">
                              <FlowCard title="Webhook settlement" amount={1850000} note="via SMS & Email PayLink" from="Digital Self-Cure" to="Receipt RIQ-001" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>
                </>
              )}

              {/* 03 benefits */}
              {benefits ? (
                <section className="ttl-sec ttl-benefits ttl-corridor-station" data-sec="benefits" data-station="benefits">
                  <div className="ttl-station-inner">
                    <div className="ttl-wrap ttl-split">
                      <div className="ttl-label">{benefits.label ?? "Benefits"}</div>
                      <div>
                        <p className="ttl-benefits-text">
                          <Marked text={benefits.text ?? "Venture banking is complicated, but it doesn't need to be fragmented. With *" + brand + " Treasury,* set up, operate and report from one live, integrated dashboard across all your funds and accounts."} wordClass="ttl-bword" />
                        </p>
                        {stats.length ? (
                          <div className="ttl-stats">
                            {stats.map((s) => (
                              <StatTile key={s.label} s={s} reduced={reduced} active={corridorActive ? activeStation === "benefits" : undefined} />
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* 04 core pillars */}
              {features && featItems.length ? (
                <section className="ttl-sec ttl-feats ttl-corridor-station" data-sec="features" data-station="pillars">
                  <div className="ttl-station-inner">
                    <div className="ttl-wrap">
                      <div className="ttl-label ttl-feat-label">{features.label ?? "Features"}</div>
                      <div className="ttl-feat-grid">
                        <div className="ttl-stage-col">
                          <div className="ttl-stage" data-scene={feat % 3}>
                            {featItems.map((_, i) => (
                              <div key={i} className="ttl-stage-layer" data-on={feat === i || undefined} aria-hidden={feat !== i}>
                                <Scene i={i} active={feat === i} reduced={reduced} accounts={accounts} colors={colors} />
                              </div>
                            ))}
                            <div className="ttl-stage-count" aria-hidden="true">
                              <b>{String(feat + 1).padStart(2, "0")}</b> / {String(featItems.length).padStart(2, "0")}
                            </div>
                          </div>
                        </div>
                        <div className="ttl-feat-copy">
                          <div className="ttl-feat-panels">
                            {featItems.map((f, i) => (
                              <article key={f.title} className="ttl-feat" data-feat={i} data-on={feat === i || undefined} aria-hidden={corridorActive && feat !== i ? true : undefined}>
                                <div className="ttl-feat-inline">
                                  <Scene i={i} active={feat === i} reduced={reduced} accounts={accounts} colors={colors} />
                                </div>
                                <span className="ttl-feat-n">{String(i + 1).padStart(2, "0")}</span>
                                <h3 className="ttl-h3 ttl-feat-title">{f.title}</h3>
                                <p>{f.text}</p>
                              </article>
                            ))}
                          </div>
                          <div className="ttl-feat-steps" role="tablist" aria-label="Core pillars steps">
                            {featItems.map((f, i) => (
                              <button
                                key={f.title}
                                type="button"
                                role="tab"
                                aria-selected={feat === i}
                                className="ttl-feat-step"
                                data-on={feat === i || undefined}
                                onClick={() => {
                                  setFeat(i)
                                  corridorCtrlRef.current?.scrollToStation("pillars", reduced ? "auto" : "smooth", i)
                                }}
                              >
                                {String(i + 1).padStart(2, "0")}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* 05 architecture previews */}
              <section className="ttl-sec ttl-previews-sec ttl-corridor-station" data-sec="previews" data-station="architecture-previews" aria-label="Interactive Product Architecture Previews">
                <div className="ttl-station-inner">
                  <div className="ttl-wrap" style={{ display: "grid", gap: "1rem" }}>
                    <EscalationMeterSection portalUrl={portalUrl} />
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1rem" }}>
                      <HalftoneSentimentCard />
                      <AuditLatticePreview />
                    </div>
                  </div>
                </div>
              </section>

              {/* 06 coverage */}
              {coverage ? (
                <Coverage
                  title={coverage.title ?? "Maximized protection, including up to *" + formatCompact(coverage.limit ?? 125e6) + "* of FDIC coverage"}
                  limit={coverage.limit ?? 125e6}
                  perBank={coverage.perBank ?? 250e3}
                  items={coverage.items ?? DEFAULT_COVERAGE}
                  reduced={reduced}
                  stationActive={corridorActive ? activeStation === "coverage" : undefined}
                />
              ) : null}

              {/* 07 pricing */}
              {pricing ? (
                <Pricing
                  p={{ addon: { title: "Premium money market funds and lines of credit, offered at service cost", text: "Institutional share classes and capital call lines are priced at what they cost us to run, disclosed in full before you switch them on. No markup on yield." }, ...pricing }}
                  reduced={reduced}
                  stationActive={corridorActive ? activeStation === "pricing" : undefined}
                />
              ) : null}

              {/* 08 faq */}
              {faq ? <Faq f={faq} stationActive={corridorActive ? activeStation === "faq" : undefined} /> : null}

              {/* 09 cta */}
              {cta ? <Cta c={cta} brand={brand} onGetStarted={onGetStarted} openSignal={ctaSignal} reduced={reduced} go={go} stationActive={corridorActive ? activeStation === "cta" : undefined} /> : null}

              {/* 10 operating dial */}
              {operating ? (
                <section className="ttl-sec ttl-op-sec ttl-corridor-station" data-sec="operating" data-station="operating">
                  <div className="ttl-station-inner">
                    <div className="ttl-wrap">
                      <div className="ttl-op">
                        <div className="ttl-op-copy">
                          <h2 className="ttl-h2">
                            <Marked text={operating.title ?? "Looking for a venture\noperating account?"} />
                          </h2>
                          <p>{operating.text ?? "Networked operating accounts give venture funds a sweep across program banks, with up to $125M in FDIC coverage and no account minimums. Open one in less than five minutes."}</p>
                          <a className="ttl-link-arrow" href={operating.link?.href ?? "#coverage"} onClick={go(operating.link?.href ?? "#coverage")}>
                            {operating.link?.label ?? "Learn more about networked banking"}
                            <Icon d={I.arrow} size={15} />
                          </a>
                        </div>
                        <div className="ttl-op-art">
                          <Dial />
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* 11 resources */}
              {resources && resItems.length ? (
                <section className="ttl-sec ttl-res ttl-corridor-station" data-sec="resources" data-station="resources">
                  <div className="ttl-station-inner">
                    <div className="ttl-wrap">
                      <h2 className="ttl-h2 ttl-res-title" data-ttl-rise>
                        <Marked text={resources.title ?? "*Helpful resources* to get you up and running\nwith the software built for private markets"} />
                      </h2>
                      <div className="ttl-res-grid">
                        {resItems.map((r, i) => {
                          const detail = DEFAULT_RESOURCE_DETAILS[r.tag] ?? DEFAULT_RESOURCE_DETAILS["Core Architecture"]
                          const openCardBrief = () =>
                            setBriefModal({
                              eyebrow: r.tag,
                              title: r.title,
                              body: r.summary ?? detail.summary,
                              points: r.points ?? detail.points,
                              actionLabel: detail.actionLabel,
                              actionHref: detail.actionHref,
                            })
                          return r.href ? (
                            <a key={r.title} className="ttl-res-card" href={r.href} onClick={go(r.href)}>
                              <div className="ttl-res-thumb">
                                <ResourceArt art={r.art ?? (["dashboard", "report", "line", "multi"] as TtlResourceArt[])[i % 4]} i={i} uid={uid} />
                              </div>
                              <div className="ttl-res-cap">
                                <b>{r.title}</b>
                                <span>
                                  {r.tag}
                                  <Icon d={I.arrow} size={14} />
                                </span>
                              </div>
                            </a>
                          ) : (
                            <button key={r.title} type="button" className="ttl-res-card" onClick={openCardBrief}>
                              <div className="ttl-res-thumb">
                                <ResourceArt art={r.art ?? (["dashboard", "report", "line", "multi"] as TtlResourceArt[])[i % 4]} i={i} uid={uid} />
                              </div>
                              <div className="ttl-res-cap">
                                <b>{r.title}</b>
                                <span>
                                  {r.tag}
                                  <Icon d={I.arrow} size={14} />
                                </span>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {/* 12 footer */}
              {footer ? (
                <footer className="ttl-foot ttl-corridor-station" data-sec="footer" data-station="footer">
                  <div className="ttl-station-inner">
                    <div className="ttl-wrap">
                      <div className="ttl-foot-grid">
                        <a href="#top" className="ttl-brand" onClick={go("#top")}>
                          {logo ?? <VaultMark />}
                          <span>{brand}</span>
                        </a>
                        {(footer.columns ?? DEFAULT_FOOTER_COLUMNS).map((c) => (
                          <div key={c.title} className="ttl-foot-col">
                            <b>{c.title}</b>
                            {c.links.map((l) => (
                              <a key={l.label} href={l.href ?? "#top"} onClick={go(l.href ?? "#top")}>
                                {l.label}
                              </a>
                            ))}
                          </div>
                        ))}
                      </div>
                      <div className="ttl-foot-bar">
                        <div className="ttl-foot-legal-links">
                          <button type="button" onClick={() => setBriefModal(LEGAL_BRIEFS.terms)}>Terms</button>
                          <button type="button" onClick={() => setBriefModal(LEGAL_BRIEFS.privacy)}>Privacy</button>
                          <button type="button" onClick={() => setBriefModal(LEGAL_BRIEFS.disclosures)}>Disclosures</button>
                          <span>© {brand}</span>
                        </div>
                        <div className="ttl-social">
                          {[
                            {
                              label: "X",
                              d: "M4 4l16 16M20 4L4 20",
                              modal: {
                                eyebrow: "Team Aether · Quasar 5.0",
                                title: "Live Showcase & Engineering Brief",
                                body: "Follow PS-001 FinTech architecture updates or inspect interactive risk scoring and live portal workflows directly.",
                                points: [
                                  "Landing showcases the 3D Z-corridor and interactive simulator",
                                  "Portal houses Role-Based Worklists, GPS Check-In & SHA-256 Governance",
                                ],
                                actionLabel: "Inspect Simulator",
                                actionHref: "#architecture-previews",
                              },
                            },
                            {
                              label: "LinkedIn",
                              d: "M7 10v7M7 7v.01M11 17v-7M11 13a3 3 0 016 0v4",
                              modal: {
                                eyebrow: "Team Aether · VPPCOE & VA",
                                title: "Contributors & Architecture Credits",
                                body: "Built by Shubham Honyalkar, Purab Bandathe, Kunal Jadhav, and Yash Vadkar for Quasar 5.0.",
                                points: [
                                  "End-to-end deduplicated overdue recovery workflow",
                                  "Full RLS isolation & RBI fair-practice compliance rules",
                                ],
                                actionLabel: "Explore Architecture Briefs",
                                actionHref: "#resources",
                              },
                            },
                            {
                              label: "YouTube",
                              d: "M10 9l5 3-5 3zM3 12c0-3 .5-5 3-5.5C8 6 16 6 18 6.5c2.5.5 3 2.5 3 5.5s-.5 5-3 5.5c-2 .5-10 .5-12 0C3.5 17 3 15 3 12z",
                              modal: {
                                eyebrow: "Interactive Walkthrough",
                                title: "Jump Into RecoverIQ Live Modules",
                                body: "Step through the Recovery Console, Core Pillars, Threshold Simulator, or open the authenticated Staff Portal.",
                                points: [
                                  "Scroll or use the Waypoint Rail on the right to jump between any module",
                                  "Open Staff Login or Borrower Pay Demo from the header or Hero actions",
                                ],
                                actionLabel: "Jump to Console",
                                actionHref: "#console-stage",
                              },
                            },
                          ].map((s) => (
                            <button key={s.label} type="button" aria-label={s.label} onClick={() => setBriefModal(s.modal)}>
                              <Icon d={s.d} size={15} />
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="ttl-legal">{footer.legal ?? brand + " is a made-up company and this page is a template. Nothing here is an offer of banking, investment or insurance products. Deposit insurance figures are illustrative; FDIC coverage applies only to deposits held at insured banks, up to the standard limit per depositor, per bank, per ownership category."}</p>
                    </div>
                    <div className="ttl-bigmark" aria-hidden="true">
                      {brand.split("").map((ch, i) => (
                        <span key={i}>{ch === " " ? "\u00a0" : ch}</span>
                      ))}
                    </div>
                  </div>
                </footer>
              ) : null}
            </div>
            <WaypointRail stations={mountedStations} activeId={activeStation} onSelect={handleStationSelect} />
          </div>
        </div>
      </main>
      <dialog
        ref={briefDialogRef}
        className="ttl-brief-dialog"
        aria-labelledby={uid + "-brief-title"}
        onClose={() => setBriefModal(null)}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        {briefModal ? (
          <div className="ttl-brief-box">
            <div className="ttl-brief-head">
              <span className="ttl-brief-tag">{briefModal.eyebrow}</span>
              <form method="dialog">
                <button type="submit" className="ttl-brief-close" aria-label="Dismiss" onClick={closeBriefModal}>
                  <Icon d={I.close} size={16} />
                </button>
              </form>
            </div>
            <h2 id={uid + "-brief-title"} className="ttl-brief-title">
              {briefModal.title}
            </h2>
            <p className="ttl-brief-body">{briefModal.body}</p>
            {briefModal.points?.length ? (
              <ul className="ttl-brief-list">
                {briefModal.points.map((pt) => (
                  <li key={pt}>
                    <Icon d={I.check} size={14} stroke={2.2} />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="ttl-brief-actions">
              {briefModal.actionHref && briefModal.actionLabel ? (
                <a
                  href={briefModal.actionHref}
                  className="ttl-btn ttl-btn-dark ttl-btn-sm"
                  onClick={(e) => {
                    closeBriefModal()
                    go(briefModal.actionHref)(e)
                  }}
                >
                  {briefModal.actionLabel}
                </a>
              ) : null}
              <form method="dialog">
                <button type="submit" className="ttl-btn ttl-btn-ghost ttl-btn-sm" onClick={closeBriefModal}>
                  Close
                </button>
              </form>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  )
}

const LandingStyles = React.memo(function LandingStyles() {
  return <style>{TTL_CSS}</style>
})

function StatTile({ s, reduced, active }: { s: TtlStat; reduced: boolean; active?: boolean }) {
  const ref = React.useRef(null as HTMLDivElement | null)
  const seen = useSeen(ref)
  const [latched, setLatched] = React.useState(false)
  React.useEffect(() => {
    if (active) setLatched(true)
  }, [active])
  const triggered = active !== undefined ? latched : seen
  const [v] = useTween([triggered ? s.value : 0], reduced, 1600)
  return (
    <div className="ttl-stat" ref={ref}>
      <span className="ttl-stat-rule" aria-hidden="true" />
      <b aria-label={formatStat(s, s.value)}>{formatStat(s, s.decimals ? v : Math.round(v))}</b>
      <span>{s.label}</span>
    </div>
  )
}

const TTL_CSS = `
.ttl-root{--ttl-sans:"Inter Tight","Inter",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;position:relative;min-height:var(--ttl-h);background:var(--ttl-page);color:var(--ttl-ink);font-family:var(--ttl-sans);font-size:15px;line-height:1.55;-webkit-font-smoothing:antialiased;overflow-x:clip;isolation:isolate}
.ttl-root *,.ttl-root *::before,.ttl-root *::after{box-sizing:border-box}
.ttl-root :where(button){font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
.ttl-root :where(input){font:inherit;color:inherit}
.ttl-root :where(a){color:inherit;text-decoration:none}
.ttl-root :where(h1,h2,h3,p,ul,dl,dd){margin:0;padding:0}
.ttl-root :where(ul){list-style:none}
.ttl-root :where(button,a,input,select,[tabindex]):focus-visible{outline:2px solid var(--ttl-gold);outline-offset:2px;border-radius:6px}
.ttl-skip{position:fixed;left:12px;top:-80px;z-index:100;padding:10px 16px;border-radius:999px;background:var(--ttl-accent);color:var(--ttl-accent-ink);font-size:13px;font-weight:500;transition:top .2s}
.ttl-skip:focus{top:12px}
.visually-hidden{position:absolute!important;clip-path:inset(50%)!important;overflow:hidden!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;border:0!important;white-space:nowrap!important}
.ttl-svg{display:block;max-width:none;flex:none}
.ttl-sentinel{position:absolute;top:0;left:0;width:1px;height:24px;pointer-events:none}
.ttl-wrap{width:100%;max-width:1200px;margin:0 auto;padding:0 24px;position:relative}
.ttl-gold{color:var(--ttl-gold)}
.ttl-h1{font-size:clamp(42px,7.2vw,92px);line-height:1;letter-spacing:-.04em;font-weight:400;text-align:center}
.ttl-h2{font-size:clamp(30px,4.4vw,52px);line-height:1.04;letter-spacing:-.035em;font-weight:400}
.ttl-h3{font-size:18px;line-height:1.25;letter-spacing:-.01em;font-weight:500}
.ttl-k{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ttl-muted)}
.ttl-fine{font-size:12px;line-height:1.5;color:var(--ttl-muted)}
.ttl-mask{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em;margin-bottom:-.08em}
.ttl-hero-word{display:inline-block;will-change:transform}

.ttl-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 22px;border-radius:999px;font-size:14px;font-weight:500;white-space:nowrap;transition:transform .25s cubic-bezier(.2,.8,.2,1),background-color .25s,box-shadow .25s,opacity .2s}
.ttl-btn:hover{transform:translateY(-1px)}
.ttl-btn:active{transform:translateY(0) scale(.98)}
.ttl-btn:disabled{opacity:.6;cursor:default;transform:none}
.ttl-btn-sm{height:36px;padding:0 16px;font-size:13px}
.ttl-btn-dark{background:var(--ttl-accent);color:var(--ttl-accent-ink)}
.ttl-btn-dark:hover{box-shadow:0 10px 24px -12px var(--ttl-accent)}
.ttl-btn-lilac{background:var(--ttl-lilac);color:var(--ttl-lilac-ink)}
.ttl-btn-ghost{border:1px solid var(--ttl-rule);background:var(--ttl-paper)}
.ttl-btn-glass{background:rgba(255,255,255,.42);color:var(--ttl-ink);border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.ttl-btn[data-busy]{opacity:.8}
.ttl-link{font-size:13px;text-decoration:underline;text-underline-offset:3px;color:var(--ttl-muted)}
.ttl-link:hover{color:var(--ttl-ink)}

/* nav */
.ttl-nav{position:sticky;top:0;z-index:40;transition:background-color .25s,box-shadow .25s}
.ttl-nav[data-scrolled]{background:color-mix(in srgb,var(--ttl-page) 94%,var(--ttl-paper));box-shadow:0 1px 0 var(--ttl-rule)}
.ttl-nav-in{max-width:1200px;margin:0 auto;padding:0 24px;height:64px;display:flex;align-items:center;gap:28px;position:relative}
.ttl-brand{display:inline-flex;align-items:center;gap:10px;font-weight:600;font-size:16px;letter-spacing:-.02em}
.ttl-nav-links{display:flex;align-items:center;gap:6px;flex:1}
.ttl-nav-link{display:inline-flex;align-items:center;gap:4px;padding:8px 10px;border-radius:8px;font-size:14px;color:var(--ttl-ink);opacity:.82;transition:opacity .2s,background-color .2s}
.ttl-nav-link:hover,.ttl-nav-link[aria-expanded="true"]{opacity:1;background:color-mix(in srgb,var(--ttl-ink) 5%,transparent)}
.ttl-caret{transition:transform .3s}
.ttl-nav-link[aria-expanded="true"] .ttl-caret{transform:rotate(180deg)}
.ttl-nav-end{display:flex;align-items:center;gap:8px;margin-left:auto}
.ttl-prod{position:relative}
.ttl-prod-panel{position:absolute;top:calc(100% + 8px);left:-12px;width:360px;padding:8px;border-radius:16px;background:var(--ttl-paper);border:1px solid var(--ttl-rule);box-shadow:0 30px 60px -30px rgba(16,41,45,.35);opacity:0;visibility:hidden;transform:translateY(-6px) scale(.98);transform-origin:20% 0;transition:opacity .25s,transform .35s cubic-bezier(.2,.8,.2,1),visibility .25s}
.ttl-prod-panel::before{content:"";position:absolute;left:0;right:0;top:-12px;height:12px}
.ttl-prod-panel[data-open]{opacity:1;visibility:visible;transform:none}
.ttl-prod-item{display:flex;gap:12px;padding:12px;border-radius:10px;transition:background-color .2s}
.ttl-prod-item:hover{background:var(--ttl-page)}
.ttl-prod-item b{display:block;font-weight:500;font-size:14px}
.ttl-prod-item small{display:block;font-size:12.5px;color:var(--ttl-muted);line-height:1.4}
.ttl-prod-ic{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:var(--ttl-page);color:var(--ttl-gold);flex:none}
.ttl-burger{display:none;width:40px;height:40px;place-items:center;border-radius:10px}
.ttl-sheet{display:none}
.ttl-progress{position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--ttl-gold);transform:scaleX(0);transform-origin:0 50%;opacity:.9}

/* hero */
.ttl-hero{position:relative;padding:72px 0 0}
.ttl-hero-glow{position:absolute;left:50%;top:260px;width:min(1100px,120vw);height:640px;transform:translateX(-50%);background:radial-gradient(closest-side,color-mix(in srgb,var(--ttl-lilac) 70%,transparent),transparent 72%);opacity:.65;pointer-events:none;z-index:-1}
.ttl-hero-grid{position:absolute;inset:0 0 auto 0;height:560px;background-image:linear-gradient(var(--ttl-rule) 1px,transparent 1px),linear-gradient(90deg,var(--ttl-rule) 1px,transparent 1px);background-size:64px 64px;background-position:center -1px;-webkit-mask-image:radial-gradient(ellipse 60% 70% at 50% 0%,#000 30%,transparent 75%);mask-image:radial-gradient(ellipse 60% 70% at 50% 0%,#000 30%,transparent 75%);opacity:.55;pointer-events:none;z-index:-1}
.ttl-hero-head{display:flex;flex-direction:column;align-items:center;text-align:center}
.ttl-hero-text{max-width:560px;margin-top:22px;font-size:17px;color:var(--ttl-muted)}
.ttl-hero-ctas{display:flex;gap:10px;margin-top:28px;flex-wrap:wrap;justify-content:center}
.ttl-device-wrap{position:relative;max-width:1080px;margin:64px auto 0;padding:0 24px;perspective:1800px}
.ttl-device{transform-origin:50% 100%;will-change:transform}
.ttl-device-bezel{border-radius:22px;padding:10px;background:linear-gradient(160deg,#1b1f22,#0b0d0e);box-shadow:0 1px 0 rgba(255,255,255,.08) inset,0 50px 100px -40px rgba(16,41,45,.55),0 20px 40px -30px rgba(16,41,45,.4)}
.ttl-floats{position:absolute;inset:0;z-index:3;pointer-events:none}
.ttl-float{position:absolute;right:-28px;top:-36px}
.ttl-float-2{right:auto;top:auto;left:-72px;bottom:26px}
.ttl-float-2 .ttl-flow{width:322px}
.ttl-float-in{will-change:transform}
.ttl-flow{pointer-events:auto;width:332px;padding:12px;border-radius:12px;background:var(--ttl-deep);color:var(--ttl-deep-ink);box-shadow:0 24px 50px -24px rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.06);animation:ttl-flash .9s cubic-bezier(.2,.8,.2,1)}
.ttl-flow-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;font-size:12px;color:var(--ttl-deep-muted);margin-bottom:10px}
.ttl-flow-top b{color:var(--ttl-deep-ink);font-weight:500;font-variant-numeric:tabular-nums}
.ttl-flow-top em{font-style:normal;color:#e0ce7a}
.ttl-flow-row{display:flex;align-items:center;gap:8px}
.ttl-flow-chip{display:inline-flex;align-items:center;gap:6px;flex:0 1 auto;min-width:0;padding:7px 9px;border-radius:8px;background:rgba(255,255,255,.07);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttl-flow-chip i{width:16px;height:16px;border-radius:5px;background:var(--ttl-gold);flex:none}
.ttl-flow-chip-b i{background:var(--ttl-lilac)}
.ttl-flow-arrow{color:var(--ttl-deep-muted)}
.ttl-flow-arrow path{fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round}
.ttl-flow-arrow path:first-child{stroke-dasharray:3 4;animation:ttl-dash 1s linear infinite}
@keyframes ttl-dash{to{stroke-dashoffset:-14}}
@keyframes ttl-flash{from{box-shadow:0 0 0 2px var(--ttl-gold),0 24px 50px -24px rgba(0,0,0,.55)}}

/* dashboard */
.ttl-dash{display:grid;grid-template-columns:208px 1fr;height:650px;border-radius:13px;overflow:hidden;background:var(--ttl-paper);color:var(--ttl-ink);font-size:13px}
.ttl-side{background:color-mix(in srgb,var(--ttl-page) 70%,var(--ttl-paper));border-right:1px solid var(--ttl-rule);padding:16px 10px;display:flex;flex-direction:column;gap:2px;overflow:hidden}
.ttl-side-brand{display:flex;align-items:center;gap:8px;font-weight:600;font-size:12.5px;padding:2px 8px 14px}
.ttl-side-label{font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ttl-muted);padding:12px 8px 6px}
.ttl-side-item,.ttl-side-acc{display:flex;align-items:center;gap:9px;width:100%;padding:7px 8px;border-radius:7px;text-align:left;color:var(--ttl-muted);transition:background-color .2s,color .2s}
.ttl-side-item:hover,.ttl-side-acc:hover{background:color-mix(in srgb,var(--ttl-ink) 5%,transparent);color:var(--ttl-ink)}
.ttl-side-item[data-on],.ttl-side-acc[data-on]{background:var(--ttl-paper);color:var(--ttl-ink);box-shadow:0 1px 2px rgba(16,41,45,.08),0 0 0 1px var(--ttl-rule)}
.ttl-side-acc i{width:8px;height:8px;border-radius:3px;flex:none}
.ttl-side-acc span{flex:1}
.ttl-side-acc small{font-variant-numeric:tabular-nums;font-size:11.5px}
.ttl-side-foot{margin-top:auto;display:flex;align-items:center;gap:9px;padding:7px 8px;color:var(--ttl-muted);font-size:12.5px}
.ttl-main{position:relative;padding:18px 26px;overflow:hidden;display:flex;flex-direction:column;min-width:0}
.ttl-crumbs{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ttl-muted);padding-bottom:14px;border-bottom:1px solid var(--ttl-rule)}
.ttl-crumbs b{color:var(--ttl-ink);font-weight:500}
.ttl-live{margin-left:auto;display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:color-mix(in srgb,var(--ttl-good) 10%,transparent);color:var(--ttl-good);font-size:11px}
.ttl-live i{width:6px;height:6px;border-radius:50%;background:currentColor;animation:ttl-pulse 1.8s ease-in-out infinite}
@keyframes ttl-pulse{50%{opacity:.25}}
.ttl-tabs-sm{display:none}
.ttl-view{padding-top:18px;flex:1;min-height:0;display:flex;flex-direction:column;animation:ttl-in .4s cubic-bezier(.2,.8,.2,1)}
@keyframes ttl-in{from{opacity:0;transform:translateY(8px)}}
.ttl-ov-head{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}
.ttl-ov-head .ttl-k{margin-top:14px}
.ttl-total{font-size:clamp(26px,3.4vw,38px);letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1.15;margin-top:2px}
.ttl-delta{font-size:12px;color:var(--ttl-muted);margin-top:4px}
.ttl-delta span{color:var(--ttl-good);font-weight:500}
.ttl-spark{display:flex;flex-direction:column;align-items:flex-end;gap:10px;flex:1;max-width:320px}
.ttl-spark-svg{width:100%;height:84px}
.ttl-seg{display:inline-flex;padding:3px;border-radius:9px;background:var(--ttl-page);border:1px solid var(--ttl-rule)}
.ttl-seg button{padding:4px 10px;border-radius:6px;font-size:11.5px;color:var(--ttl-muted);transition:background-color .25s,color .25s,box-shadow .25s}
.ttl-seg button[aria-selected="true"]{background:var(--ttl-paper);color:var(--ttl-ink);box-shadow:0 1px 2px rgba(16,41,45,.12)}
.ttl-accs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}
.ttl-acc{display:flex;flex-direction:column;gap:3px;text-align:left;padding:12px;border-radius:10px;border:1px solid var(--ttl-rule);background:var(--ttl-paper);transition:border-color .25s,transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s,opacity .3s}
.ttl-acc:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--ttl-ink) 25%,transparent);box-shadow:0 14px 26px -18px rgba(16,41,45,.4)}
.ttl-acc[data-on]{border-color:var(--ttl-gold);box-shadow:0 0 0 3px color-mix(in srgb,var(--ttl-gold) 18%,transparent)}
.ttl-acc[data-dim]{opacity:.5}
.ttl-acc-top{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--ttl-muted)}
.ttl-acc-top i{width:8px;height:8px;border-radius:3px}
.ttl-acc-go{margin-left:auto;opacity:0;transform:translateX(-4px);transition:opacity .25s,transform .25s}
.ttl-acc:hover .ttl-acc-go{opacity:1;transform:none}
.ttl-acc-bal{font-size:15px;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.ttl-acc-kind{font-size:11px;color:var(--ttl-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttl-recent{margin-top:16px;display:flex;flex-direction:column}
.ttl-recent-head{display:flex;justify-content:space-between;align-items:center;padding-bottom:6px;font-size:12.5px}
.ttl-recent-head b{font-weight:500}
.ttl-recent-row{display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center;padding:7px 0;border-top:1px solid var(--ttl-rule);font-size:12px;animation:ttl-in .45s cubic-bezier(.2,.8,.2,1) both}
.ttl-recent-text{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ttl-break{margin-top:auto;padding-top:16px}
.ttl-break-head{display:flex;flex-direction:column;gap:2px;margin-bottom:10px}
.ttl-break-head b{font-weight:500;font-size:13px}
.ttl-break-head span{font-size:11.5px;color:var(--ttl-muted)}
.ttl-bar{position:relative;display:flex;gap:3px;height:12px}
.ttl-bar span{display:block;height:100%;border-radius:3px;min-width:3px;transition:opacity .3s,transform .3s;outline-offset:2px}
.ttl-bar span:hover,.ttl-bar span:focus-visible{transform:scaleY(1.35)}
.ttl-bar span[data-dim]{opacity:.3}
.ttl-bar-lg{height:16px}
.ttl-tip{position:absolute;bottom:calc(100% + 8px);transform:translateX(-50%);padding:5px 9px;border-radius:7px;background:var(--ttl-ink);color:var(--ttl-paper);font-size:11px;font-style:normal;white-space:nowrap;pointer-events:none;animation:ttl-in .25s}
.ttl-legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:10px;font-size:11.5px;color:var(--ttl-muted)}
.ttl-legend span{display:inline-flex;align-items:center;gap:6px}
.ttl-legend i{width:8px;height:8px;border-radius:3px}

.ttl-move .ttl-h3,.ttl-act .ttl-h3{margin-bottom:14px}
.ttl-form{display:flex;flex-direction:column;gap:12px;max-width:520px}
.ttl-pick{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center}
.ttl-pick-col{display:flex;flex-direction:column;gap:6px}
.ttl-pill{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--ttl-rule);font-size:12.5px;transition:border-color .2s,background-color .2s,box-shadow .2s}
.ttl-pill small{color:var(--ttl-muted);font-variant-numeric:tabular-nums}
.ttl-pill[aria-pressed="true"]{border-color:var(--ttl-ink);background:color-mix(in srgb,var(--ttl-gold) 8%,var(--ttl-paper));box-shadow:0 0 0 1px var(--ttl-ink) inset}
.ttl-swap{display:grid;place-items:center;width:32px;height:32px;margin-top:18px;border-radius:50%;border:1px solid var(--ttl-rule);transition:transform .4s cubic-bezier(.2,.8,.2,1)}
.ttl-swap:hover{transform:rotate(180deg)}
.ttl-field{display:flex;flex-direction:column;gap:6px}
.ttl-amt{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--ttl-rule);padding:2px 0 6px;transition:border-color .2s}
.ttl-amt:focus-within{border-color:var(--ttl-ink)}
.ttl-amt b{font-weight:400;font-size:26px;color:var(--ttl-muted)}
.ttl-amt input{border:0;outline:0;background:none;font-size:26px;letter-spacing:-.02em;width:100%;font-variant-numeric:tabular-nums;padding:0}
.ttl-chips{display:flex;gap:6px;flex-wrap:wrap}
.ttl-chips button{padding:5px 10px;border-radius:999px;background:var(--ttl-page);font-size:12px;border:1px solid var(--ttl-rule);transition:background-color .2s}
.ttl-chips button:hover{background:var(--ttl-paper)}
.ttl-memo{border:1px solid var(--ttl-rule);border-radius:8px;padding:8px 10px;font-size:12.5px;background:var(--ttl-paper);outline:0}
.ttl-memo:focus{border-color:var(--ttl-ink)}
.ttl-form .ttl-btn{align-self:flex-start;height:40px}
.ttl-err{font-size:12.5px;color:#b3412e}
.ttl-review{display:flex;flex-direction:column;gap:14px;max-width:460px;animation:ttl-in .5s cubic-bezier(.2,.8,.2,1)}
.ttl-route{display:flex;align-items:center;gap:12px;font-size:13px}
.ttl-route span{padding:6px 10px;border-radius:8px;background:var(--ttl-page);border:1px solid var(--ttl-rule)}
.ttl-route-line{color:var(--ttl-gold)}
.ttl-route-line path{stroke-dasharray:4 4;animation:ttl-dash .8s linear infinite}
.ttl-review-amt{font-size:34px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.ttl-dl{display:flex;flex-direction:column;border-top:1px solid var(--ttl-rule)}
.ttl-dl div{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--ttl-rule);font-size:12.5px}
.ttl-dl dt{color:var(--ttl-muted)}
.ttl-dl dd{font-variant-numeric:tabular-nums}
.ttl-row{display:flex;gap:8px}
.ttl-row .ttl-btn{height:40px}
.ttl-done{display:flex;align-items:center;flex-wrap:wrap;gap:10px;font-weight:500}
.ttl-done-ic{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--ttl-good);color:#fff;animation:ttl-pop .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes ttl-pop{from{transform:scale(.3);opacity:0}}
.ttl-act{display:flex;flex-direction:column;min-height:0;flex:1}
.ttl-act-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.ttl-ledger{overflow:auto;flex:1;min-height:0;border-top:1px solid var(--ttl-rule);scrollbar-width:thin}
.ttl-ledger li{display:grid;grid-template-columns:64px 1fr auto 130px;align-items:center;gap:12px;padding:11px 2px;border-bottom:1px solid var(--ttl-rule);animation:ttl-in .45s cubic-bezier(.2,.8,.2,1) both}
.ttl-ledger li:nth-child(2){animation-delay:.04s}
.ttl-ledger li:nth-child(3){animation-delay:.08s}
.ttl-ledger li:nth-child(4){animation-delay:.12s}
.ttl-ledger li:nth-child(n+5){animation-delay:.16s}
.ttl-led-date{color:var(--ttl-muted);font-size:12px}
.ttl-led-text{display:flex;flex-direction:column;min-width:0}
.ttl-led-text small{color:var(--ttl-muted);font-size:11px}
.ttl-led-status{font-size:11px;padding:2px 8px;border-radius:999px;background:var(--ttl-page);color:var(--ttl-muted)}
.ttl-led-status[data-s="Settled"]{background:color-mix(in srgb,var(--ttl-good) 10%,transparent);color:var(--ttl-good)}
.ttl-led-status[data-s="Pending"]{background:color-mix(in srgb,var(--ttl-gold) 14%,transparent);color:var(--ttl-gold)}
.ttl-led-amt{text-align:right;font-variant-numeric:tabular-nums}
.ttl-led-amt[data-in]{color:var(--ttl-good)}
.ttl-led-empty{display:block!important;color:var(--ttl-muted);padding:20px 2px}

/* sections */
.ttl-sec{position:relative;padding:120px 0}
.ttl-split{display:grid;grid-template-columns:200px 1fr;gap:40px}
.ttl-label{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--ttl-gold);height:max-content;padding-top:8px}
.ttl-label::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;will-change:transform,opacity;animation:ttl-ping 2.4s ease-out infinite}
@keyframes ttl-ping{0%,100%{transform:scale(1);opacity:.9}50%{transform:scale(1.45);opacity:.45}}
.ttl-benefits{border-bottom:1px solid var(--ttl-rule)}
.ttl-benefits-text{font-size:clamp(22px,2.7vw,32px);line-height:1.3;letter-spacing:-.02em;max-width:820px}
.ttl-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:80px;max-width:820px}
.ttl-stat{position:relative;display:flex;flex-direction:column;gap:6px;padding-top:18px}
.ttl-stat-rule{position:absolute;top:0;left:0;right:0;height:1px;background:var(--ttl-ink);opacity:.25;transform-origin:0 50%;transform:scaleX(0);transition:transform .7s cubic-bezier(.2,.8,.2,1)}
[data-station="benefits"][data-active="true"] .ttl-stat-rule{transform:scaleX(1)}
.ttl-stat b{font-size:clamp(40px,5vw,60px);font-weight:400;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.ttl-stat span:last-child{font-size:12.5px;color:var(--ttl-muted)}

/* features */
.ttl-feats{background:color-mix(in srgb,var(--ttl-page) 60%,var(--ttl-rule));}
.ttl-feat-label{margin-bottom:24px}
.ttl-feat-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:80px}
.ttl-stage-col{position:relative}
.ttl-stage{position:sticky;top:calc(50vh - 260px);height:520px;border-radius:14px;overflow:hidden;background:var(--ttl-paper);box-shadow:0 1px 0 var(--ttl-rule),0 40px 80px -50px rgba(16,41,45,.35);transition:background-color .45s}
.ttl-stage[data-scene="1"]{background:var(--ttl-deep)}
.ttl-stage-layer{position:absolute;inset:0;opacity:0;visibility:hidden;transform:translateY(16px) scale(.985);transition:none}
.ttl-stage-layer[data-on]{opacity:1;visibility:visible;transform:none;transition:opacity .42s cubic-bezier(.2,.8,.2,1),transform .48s cubic-bezier(.2,.8,.2,1)}
.ttl-stage-count{position:absolute;left:18px;bottom:14px;font-size:11.5px;letter-spacing:.06em;color:var(--ttl-muted);font-variant-numeric:tabular-nums;transition:color .6s}
.ttl-stage[data-scene="1"] .ttl-stage-count{color:var(--ttl-deep-muted)}
.ttl-stage-count b{color:var(--ttl-gold);font-weight:500}
.ttl-feat-copy{display:flex;flex-direction:column}
.ttl-feat{min-height:72vh;display:flex;flex-direction:column;justify-content:center;gap:12px;opacity:.35;transition:opacity .5s}
.ttl-feat[data-on]{opacity:1}
.ttl-feat-n{font-size:12px;color:var(--ttl-gold);letter-spacing:.08em}
.ttl-feat-title{font-size:clamp(22px,2.4vw,28px);letter-spacing:-.02em;font-weight:400}
.ttl-feat p{color:var(--ttl-muted);max-width:420px}
.ttl-feat-inline{display:none}
.ttl-scene{position:absolute;inset:0;display:grid;place-items:center;padding:28px}

.ttl-setup-card{position:relative;width:min(400px,100%);padding:16px;border-radius:14px;background:var(--ttl-paper);border:1px solid var(--ttl-rule);box-shadow:0 24px 50px -30px rgba(16,41,45,.35)}
.ttl-setup-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
.ttl-setup-head span{display:flex;flex-direction:column}
.ttl-setup-head b{font-weight:500;font-size:14px}
.ttl-setup-head small{font-size:11.5px;color:var(--ttl-muted)}
.ttl-setup-list{display:flex;flex-direction:column;gap:6px}
.ttl-setup-list button{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border-radius:10px;border:1px solid var(--ttl-rule);font-size:13px;text-align:left;transition:border-color .35s,background-color .35s}
.ttl-setup-list button[data-on]{border-color:color-mix(in srgb,var(--ttl-good) 35%,transparent);background:color-mix(in srgb,var(--ttl-good) 5%,var(--ttl-paper))}
.ttl-setup-ic{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:var(--ttl-page);color:var(--ttl-gold);flex:none}
.ttl-tick{margin-left:auto;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;border:1.5px solid var(--ttl-rule);color:transparent;transition:background-color .3s,border-color .3s,color .3s,transform .45s cubic-bezier(.3,1.6,.5,1)}
.ttl-setup-list button[data-on] .ttl-tick{background:var(--ttl-good);border-color:var(--ttl-good);color:#fff;transform:scale(1.08)}
.ttl-setup-list button[data-last]{border-style:dashed}
.ttl-setup-foot{display:flex;align-items:center;gap:10px;margin-top:12px;font-size:11.5px;color:var(--ttl-muted);font-variant-numeric:tabular-nums}
.ttl-meter{flex:1;height:4px;border-radius:2px;background:var(--ttl-page);overflow:hidden}
.ttl-meter i{display:block;height:100%;background:var(--ttl-good);border-radius:2px;transition:width .5s cubic-bezier(.2,.8,.2,1)}
.ttl-cursor{position:absolute;right:-30px;top:42%;transition:transform 1.1s cubic-bezier(.6,0,.2,1);pointer-events:none;filter:drop-shadow(0 4px 6px rgba(0,0,0,.2))}
.ttl-cursor[data-at]{transform:translate(-80px,82px)}
.ttl-cursor[data-click]{animation:ttl-click .35s .1s}
@keyframes ttl-click{50%{scale:.8}}

.ttl-scene-phone{overflow:hidden;color:var(--ttl-deep-ink)}
.ttl-bokeh{position:absolute;inset:-20%;background:radial-gradient(closest-side at 18% 30%,color-mix(in srgb,var(--ttl-gold) 45%,transparent) 0,transparent 42%),radial-gradient(closest-side at 82% 22%,color-mix(in srgb,var(--ttl-lilac) 35%,transparent) 0,transparent 38%),radial-gradient(closest-side at 70% 80%,color-mix(in srgb,var(--ttl-gold) 26%,transparent) 0,transparent 44%),radial-gradient(closest-side at 30% 85%,rgba(255,255,255,.1) 0,transparent 30%);animation:ttl-drift 14s ease-in-out infinite alternate}
@keyframes ttl-drift{to{transform:translate(4%,-3%) scale(1.06)}}
.ttl-phone{position:relative;width:212px;height:420px;padding:9px;border-radius:38px;background:linear-gradient(150deg,#2b3134,#0c0e0f 60%);box-shadow:0 0 0 1px rgba(255,255,255,.08) inset,0 40px 70px -20px rgba(0,0,0,.65);transform:perspective(1100px) rotateY(-14deg) rotateX(6deg) rotateZ(4deg);transition:transform 1s cubic-bezier(.2,.8,.2,1)}
.ttl-stage-layer[data-on] .ttl-phone,.ttl-feat[data-on] .ttl-phone{transform:perspective(1100px) rotateY(-8deg) rotateX(4deg) rotateZ(2deg)}
.ttl-phone-screen{position:relative;height:100%;border-radius:30px;overflow:hidden;background:linear-gradient(180deg,color-mix(in srgb,var(--ttl-deep) 80%,#000),var(--ttl-deep));padding:16px 14px;display:flex;flex-direction:column;gap:8px}
.ttl-phone-status{display:flex;justify-content:space-between;align-items:center;font-size:10px;opacity:.8;margin-bottom:6px}
.ttl-phone-status i{width:46px;height:14px;border-radius:999px;background:#000;position:absolute;left:50%;top:10px;transform:translateX(-50%)}
.ttl-phone-k{font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--ttl-deep-muted);margin-top:8px}
.ttl-phone-bal{font-size:28px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.ttl-phone-chart{width:100%;height:48px}
.ttl-phone-card{display:flex;flex-direction:column;padding:10px;border-radius:12px;background:rgba(255,255,255,.07);font-size:10.5px;color:var(--ttl-deep-muted)}
.ttl-phone-card b{font-size:15px;color:var(--ttl-deep-ink);font-weight:500;font-variant-numeric:tabular-nums}
.ttl-phone-btn{margin-top:auto;padding:11px;border-radius:12px;background:var(--ttl-gold);color:#fff;font-size:12px;font-weight:500;transition:transform .2s,filter .2s}
.ttl-phone-btn:hover{filter:brightness(1.08)}
.ttl-phone-btn:active{transform:scale(.97)}
.ttl-phone-sheet{position:absolute;left:6px;right:6px;bottom:6px;padding:10px 14px 16px;border-radius:24px;background:var(--ttl-paper);color:var(--ttl-ink);display:flex;flex-direction:column;gap:10px;transform:translateY(110%);transition:transform .55s cubic-bezier(.2,.9,.2,1);box-shadow:0 -10px 30px rgba(0,0,0,.3)}
.ttl-phone-sheet[data-open]{transform:none}
.ttl-phone-grip{width:34px;height:4px;border-radius:2px;background:var(--ttl-rule);margin:0 auto 4px}
.ttl-phone-sheet b{font-size:12.5px;font-weight:500}
.ttl-phone-amt{font-size:22px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.ttl-phone-sheet button{padding:10px;border-radius:12px;background:var(--ttl-accent);color:var(--ttl-accent-ink);font-size:12px}
.ttl-phone-sent{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:4px 0}
.ttl-phone-sent small{font-size:11px;color:var(--ttl-muted)}
.ttl-phone-sent button{align-self:stretch;margin-top:6px}
.ttl-chipfloat{position:absolute;display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-size:11.5px;color:var(--ttl-deep-ink);animation:ttl-bob 5s ease-in-out infinite;z-index:2}
.ttl-chipfloat svg{color:var(--ttl-gold)}
.ttl-chipfloat-a{left:6%;top:12%}
.ttl-chipfloat-b{right:6%;bottom:16%;animation-delay:-2.5s}
@keyframes ttl-bob{50%{transform:translateY(-8px)}}

.ttl-range{-webkit-appearance:none;appearance:none;width:100%;height:4px;border-radius:2px;background:linear-gradient(90deg,var(--ttl-gold) var(--ttl-fill,50%),var(--ttl-rule) var(--ttl-fill,50%));outline-offset:6px;cursor:pointer}
.ttl-range::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:var(--ttl-paper);border:2px solid var(--ttl-gold);box-shadow:0 2px 6px rgba(0,0,0,.2);transition:transform .2s}
.ttl-range::-webkit-slider-thumb:hover{transform:scale(1.15)}
.ttl-range::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:var(--ttl-paper);border:2px solid var(--ttl-gold)}
.ttl-range-lg{height:6px;border-radius:3px}

.ttl-rep-card{position:relative;width:min(420px,100%);padding:18px;border-radius:14px;background:var(--ttl-paper);border:1px solid var(--ttl-rule);box-shadow:0 30px 60px -36px rgba(16,41,45,.4);z-index:1}
.ttl-rep-back{position:absolute;width:min(420px,80%);height:280px;transform:translate(46px,-34px) rotate(3deg);opacity:.6;z-index:0;box-shadow:none}
.ttl-stage-layer[data-on] .ttl-rep-back{animation:ttl-fan .9s .1s cubic-bezier(.2,.8,.2,1) both}
@keyframes ttl-fan{from{transform:translate(0,0) rotate(0)}}
.ttl-rep-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.ttl-rep-head b{font-weight:500}
.ttl-rep-total{font-size:28px;letter-spacing:-.03em;font-variant-numeric:tabular-nums;margin:2px 0 14px}
.ttl-rep-row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}
.ttl-rep-row div{display:flex;flex-direction:column;gap:2px;padding:8px;border-radius:8px;border:1px solid var(--ttl-rule);font-size:11px;color:var(--ttl-muted)}
.ttl-rep-row span{display:inline-flex;align-items:center;gap:5px}
.ttl-rep-row i{width:7px;height:7px;border-radius:2px}
.ttl-rep-row b{color:var(--ttl-ink);font-size:13px;font-weight:500;font-variant-numeric:tabular-nums}

/* coverage */
.ttl-cov{border-top:1px solid var(--ttl-rule)}
.ttl-cov-title{max-width:780px}
.ttl-cov-items{display:grid;grid-template-columns:repeat(4,1fr);gap:0;margin-top:56px;border-top:1px solid var(--ttl-rule)}
.ttl-cov-item{display:flex;flex-direction:column;gap:2px;padding:22px 20px 22px 0;font-size:13px}
.ttl-cov-item + .ttl-cov-item{padding-left:20px;border-left:1px solid var(--ttl-rule)}
.ttl-cov-item b{font-weight:500;margin-top:14px}
.ttl-cov-item small{color:var(--ttl-muted);font-size:12.5px}
.ttl-cov-ic{display:grid;place-items:center;width:40px;height:40px;border-radius:10px;border:1px solid var(--ttl-rule);color:var(--ttl-gold);background:var(--ttl-paper)}
.ttl-cov-calc{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:48px;margin-top:48px;padding:32px;border-radius:16px;background:var(--ttl-paper);border:1px solid var(--ttl-rule)}
.ttl-cov-ctl{display:flex;flex-direction:column;gap:12px}
.ttl-cov-dep{font-size:clamp(36px,4.6vw,52px);letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.ttl-cov-scale{display:flex;justify-content:space-between;font-size:11.5px;color:var(--ttl-muted)}
.ttl-cov-out{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px}
.ttl-cov-out div{padding:12px;border-radius:10px;background:var(--ttl-page)}
.ttl-cov-out dt{font-size:11px;color:var(--ttl-muted)}
.ttl-cov-out dd{font-size:20px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.ttl-cov-out div[data-over] dd{color:var(--ttl-gold)}
.ttl-dots-wrap{display:flex;flex-direction:column;justify-content:center;gap:14px}
.ttl-dots{display:grid;grid-template-columns:repeat(50,1fr);gap:4px;align-content:center}
.ttl-dots i{display:block;aspect-ratio:1;border-radius:50%;background:var(--ttl-page);border:1px solid var(--ttl-rule);transition:background-color .35s,border-color .35s,transform .35s}
.ttl-dots i[data-on]{background:var(--ttl-accent);border-color:var(--ttl-accent);transform:scale(.86)}

/* pricing */
.ttl-price{background:var(--ttl-deep);color:var(--ttl-deep-ink);overflow:hidden}
.ttl-price .ttl-label{color:var(--ttl-gold)}
.ttl-price-glow{position:absolute;right:-20%;top:-30%;width:900px;height:900px;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--ttl-gold) 22%,transparent),transparent);pointer-events:none;animation:ttl-drift 16s ease-in-out infinite alternate}
.ttl-price-big{font-size:clamp(44px,6vw,76px);font-weight:400;letter-spacing:-.045em;line-height:1;color:var(--ttl-deep-muted)}
.ttl-price-big span{color:var(--ttl-deep-ink)}
.ttl-price-intro{margin-top:56px;font-size:13px;color:var(--ttl-deep-muted)}
.ttl-price-list{margin-top:16px;border-top:1px solid rgba(255,255,255,.12);max-width:820px}
.ttl-price-list > li{display:flex;align-items:center;gap:14px;padding:16px 0;border-bottom:1px solid rgba(255,255,255,.12);font-size:14.5px}
.ttl-price-check{color:var(--ttl-gold);fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.ttl-price-check path{stroke-dasharray:26}
.ttl-price-addon{flex-direction:column;align-items:stretch!important;gap:0!important}
.ttl-price-addon button{display:flex;align-items:center;gap:14px;text-align:left}
.ttl-price-addon p{padding:10px 0 2px 32px;color:var(--ttl-deep-muted);font-size:13.5px;max-width:620px}
.ttl-plus{display:grid;place-items:center;flex:none;transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.ttl-plus[data-open]{transform:rotate(135deg)}
.ttl-price .ttl-plus{color:var(--ttl-gold)}
.ttl-collapse{display:grid;grid-template-rows:0fr;transition:grid-template-rows .5s cubic-bezier(.2,.8,.2,1)}
.ttl-collapse[data-open]{grid-template-rows:1fr}
.ttl-collapse > div{overflow:hidden;min-height:0}
.ttl-compare{margin-top:40px;max-width:820px;padding:22px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1)}
.ttl-compare-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;font-size:13px;color:var(--ttl-deep-muted)}
.ttl-step{display:inline-flex;align-items:center;border:1px solid rgba(255,255,255,.18);border-radius:999px}
.ttl-step button{width:32px;height:30px;font-size:16px;color:var(--ttl-deep-ink)}
.ttl-step output{min-width:28px;text-align:center;color:var(--ttl-deep-ink);font-variant-numeric:tabular-nums}
.ttl-cbar{display:grid;grid-template-columns:140px 1fr 110px;align-items:center;gap:14px;padding:6px 0;font-size:12.5px;color:var(--ttl-deep-muted)}
.ttl-cbar i{display:block;height:10px;border-radius:5px;background:rgba(255,255,255,.22)}
.ttl-cbar b{text-align:right;font-weight:400;color:var(--ttl-deep-ink);font-variant-numeric:tabular-nums}
.ttl-cbar-us i{background:var(--ttl-gold)}
.ttl-price .ttl-fine{color:var(--ttl-deep-muted);margin-top:10px}
.ttl-price-note{margin-top:28px!important}

/* faq */
.ttl-faq-title{margin-bottom:48px}
.ttl-faq-list{border-top:1px solid var(--ttl-rule);max-width:860px}
.ttl-faq-list details{border-bottom:1px solid var(--ttl-rule)}
.ttl-faq-list summary{list-style:none;display:flex;justify-content:space-between;align-items:center;gap:20px;width:100%;padding:18px 0;text-align:left;font-size:15px;cursor:pointer;transition:color .2s}
.ttl-faq-list summary::-webkit-details-marker{display:none}
.ttl-faq-list summary:hover{color:var(--ttl-gold)}
.ttl-faq-list details[open] .ttl-plus{transform:rotate(45deg);border-color:var(--ttl-ink)}
.ttl-faq-list details::details-content{interpolate-size:allow-keywords;overflow:clip;contain:layout}
.ttl-faq-list details:not([open])::details-content{block-size:0}
@media (prefers-reduced-motion:no-preference){.ttl-faq-list details::details-content{transition:block-size .3s ease-in-out,content-visibility .3s ease-in-out,display .3s ease-in-out;transition-behavior:allow-discrete}}
.ttl-faq-list p{padding:0 48px 20px 0;color:var(--ttl-muted);max-width:700px}
.ttl-faq-more{margin-top:20px}
.ttl-faq-more a{text-decoration:underline;text-underline-offset:3px;color:var(--ttl-ink)}

/* cta */
.ttl-cta-sec{padding-top:40px;padding-bottom:40px}
.ttl-cta{position:relative;overflow:hidden;border-radius:10px;min-height:360px;display:flex;align-items:center;background:linear-gradient(120deg,var(--ttl-glow-a),var(--ttl-glow-b) 55%,var(--ttl-glow-c));transform-origin:50% 100%}
.ttl-blob{position:absolute;border-radius:50%;pointer-events:none;will-change:transform}
.ttl-blob-a{width:560px;height:560px;left:-140px;top:-190px;background:radial-gradient(closest-side,var(--ttl-glow-a),transparent 72%)}
.ttl-blob-b{width:500px;height:500px;right:-100px;bottom:-210px;background:radial-gradient(closest-side,var(--ttl-glow-b),transparent 72%)}
.ttl-blob-c{width:340px;height:340px;right:26%;top:-100px;background:radial-gradient(closest-side,rgba(255,255,255,.5),transparent 72%)}
.ttl-grain{position:absolute;inset:0;opacity:.35;mix-blend-mode:soft-light;background-image:repeating-radial-gradient(circle at 17% 32%,rgba(0,0,0,.18) 0 1px,transparent 1px 3px),repeating-radial-gradient(circle at 73% 61%,rgba(255,255,255,.3) 0 1px,transparent 1px 4px);pointer-events:none}
.ttl-cta-in{position:relative;padding:48px;max-width:640px;display:flex;flex-direction:column;gap:16px}
.ttl-cta-in > p{color:color-mix(in srgb,var(--ttl-ink) 75%,transparent);max-width:420px}
.ttl-cta-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
.ttl-morph{position:relative;display:flex;align-items:center;height:48px;width:156px;border-radius:999px;background:var(--ttl-accent);color:var(--ttl-accent-ink);transition:width .6s cubic-bezier(.7,0,.2,1),background-color .45s,box-shadow .3s;overflow:hidden}
.ttl-morph[data-open]{width:min(380px,calc(100vw - 96px));background:var(--ttl-paper);box-shadow:0 0 0 1px var(--ttl-rule),0 16px 32px -20px rgba(16,41,45,.5)}
.ttl-morph[data-bad]{box-shadow:0 0 0 2px #b3412e;animation:ttl-shake .4s}
@keyframes ttl-shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.ttl-morph input{position:absolute;left:0;top:0;bottom:0;width:calc(100% - 52px);padding:0 0 0 20px;border:0;outline:0;background:none;color:var(--ttl-ink);font-size:14px;opacity:0;pointer-events:none;transition:opacity .3s}
.ttl-morph[data-open] input{opacity:1;pointer-events:auto;transition-delay:.3s}
.ttl-morph button{position:absolute;right:0;top:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;gap:8px;font-size:14px;font-weight:500;transition:left .6s cubic-bezier(.7,0,.2,1)}
.ttl-morph[data-open] button{left:calc(100% - 46px);right:4px;top:4px;bottom:4px;border-radius:50%;background:var(--ttl-accent);color:var(--ttl-accent-ink)}
.ttl-morph-label{transition:opacity .2s}
.ttl-morph[data-open] .ttl-morph-label{opacity:0;position:absolute;pointer-events:none}
.ttl-morph-go{display:grid;place-items:center}
.ttl-morph:not([data-open]) .ttl-morph-go{display:none}
.ttl-spin{width:16px;height:16px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:ttl-rot .7s linear infinite}
@keyframes ttl-rot{to{transform:rotate(360deg)}}
.ttl-cta-done{display:flex;align-items:center;gap:10px;font-weight:500;margin-top:12px}
.ttl-btn-glass{height:48px}

.ttl-op-sec{padding-top:40px;padding-bottom:120px}
.ttl-op{position:relative;display:grid;grid-template-columns:1fr 340px;align-items:center;gap:40px;min-height:340px;padding:48px;border-radius:10px;background:var(--ttl-deep);color:var(--ttl-deep-ink);overflow:hidden}
.ttl-op .ttl-h2{font-size:clamp(26px,3.2vw,36px)}
.ttl-op-copy{display:flex;flex-direction:column;gap:16px;max-width:500px}
.ttl-op-copy p{color:var(--ttl-deep-muted)}
.ttl-link-arrow{display:inline-flex;align-items:center;gap:8px;font-size:14px;text-decoration:underline;text-underline-offset:4px;text-decoration-color:color-mix(in srgb,var(--ttl-deep-ink) 35%,transparent)}
.ttl-link-arrow svg{transition:transform .3s}
.ttl-link-arrow:hover svg{transform:translateX(4px)}
.ttl-op-art{display:grid;place-items:center}
.ttl-dial{width:300px;height:300px}

/* resources */
.ttl-res{padding-top:40px}
.ttl-res-title{font-size:clamp(24px,2.8vw,34px);max-width:760px;margin-bottom:40px}
.ttl-res-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.ttl-res-card{display:flex;flex-direction:column;border-radius:10px;overflow:hidden;background:var(--ttl-deep);color:var(--ttl-deep-ink);transition:translate .45s cubic-bezier(.2,.8,.2,1),box-shadow .45s}
.ttl-res-card:hover{translate:0 -6px;box-shadow:0 30px 50px -30px rgba(16,41,45,.6)}
.ttl-res-thumb{height:170px;overflow:hidden;background:var(--ttl-paper);position:relative}
.ttl-art{position:absolute;inset:0;transition:transform .8s cubic-bezier(.2,.8,.2,1)}
.ttl-res-card:hover .ttl-art{transform:scale(1.06)}
.ttl-art-dash{background:linear-gradient(160deg,var(--ttl-page),var(--ttl-paper));padding:18px 0 0 18px}
.ttl-art-win{position:relative;height:100%;border-radius:8px 0 0 0;background:var(--ttl-paper);border:1px solid var(--ttl-rule);box-shadow:0 10px 30px -20px rgba(0,0,0,.3);padding:10px 10px 10px 60px}
.ttl-art-win > i{position:absolute;top:8px;width:6px;height:6px;border-radius:50%;background:var(--ttl-rule)}
.ttl-art-win > i:nth-child(1){left:8px}
.ttl-art-win > i:nth-child(2){left:17px}
.ttl-art-win > i:nth-child(3){left:26px}
.ttl-art-side{position:absolute;left:0;top:20px;bottom:0;width:50px;border-right:1px solid var(--ttl-rule);background:repeating-linear-gradient(180deg,transparent 0 10px,var(--ttl-page) 10px 16px)}
.ttl-art-win b{display:block;font-size:15px;font-weight:400;letter-spacing:-.02em;margin:14px 0 10px;color:var(--ttl-ink)}
.ttl-art-bars{display:flex;gap:2px;height:7px}
.ttl-art-bars em:nth-child(1){background:var(--ttl-accent)}
.ttl-art-bars em:nth-child(2){background:var(--ttl-gold)}
.ttl-art-bars em:nth-child(3){background:var(--ttl-chart-c)}
.ttl-art-bars em{display:block;border-radius:2px}
.ttl-art-rows{display:block;height:60px;margin-top:12px;background:repeating-linear-gradient(180deg,var(--ttl-rule) 0 1px,transparent 1px 14px)}
.ttl-art-report{background:var(--ttl-page);display:grid;place-items:center}
.ttl-art-paper{width:150px;height:200px;margin-top:40px;padding:14px;background:var(--ttl-paper);box-shadow:0 10px 30px -14px rgba(0,0,0,.35);transform:rotate(-4deg);display:flex;flex-direction:column;gap:8px;color:var(--ttl-ink)}
.ttl-art-paper small{font-size:8px;letter-spacing:.1em;text-transform:uppercase;color:var(--ttl-gold)}
.ttl-art-paper b{font-size:13px;font-weight:500;line-height:1.1;letter-spacing:-.02em;text-transform:uppercase}
.ttl-art-paper svg{width:120px;height:60px;margin-top:auto}
.ttl-art-chart{background:var(--ttl-paper);padding:16px}
.ttl-art-chart svg{width:100%;height:100%}
.ttl-res-cap{display:flex;flex-direction:column;justify-content:space-between;gap:28px;padding:16px;flex:1}
.ttl-res-cap b{font-weight:400;font-size:14px;line-height:1.35}
.ttl-res-cap span{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--ttl-deep-muted)}
.ttl-res-cap span svg{transition:transform .3s}
.ttl-res-card:hover .ttl-res-cap span svg{transform:translateX(4px);color:var(--ttl-gold)}

/* footer */
.ttl-foot{position:relative;padding:80px 0 0;border-top:1px solid var(--ttl-rule);overflow:hidden}
.ttl-foot-grid{display:grid;grid-template-columns:1.3fr repeat(5,1fr);gap:24px;align-items:start}
.ttl-foot-col{display:flex;flex-direction:column;gap:8px;font-size:13px}
.ttl-foot-col b{font-weight:500;margin-bottom:6px}
.ttl-foot-col a{color:var(--ttl-muted);transition:color .2s;width:max-content}
.ttl-foot-col a:hover{color:var(--ttl-ink)}
.ttl-foot-bar{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:64px;padding:18px 0;border-top:1px solid var(--ttl-rule);border-bottom:1px solid var(--ttl-rule);font-size:12px;color:var(--ttl-muted)}
.ttl-foot-legal-links{display:flex;flex-wrap:wrap;gap:16px}
.ttl-foot-legal-links a:hover{color:var(--ttl-ink)}
.ttl-social{display:flex;gap:8px}
.ttl-social a{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;border:1px solid var(--ttl-rule);color:var(--ttl-ink);transition:background-color .2s,color .2s}
.ttl-social a:hover{background:var(--ttl-ink);color:var(--ttl-page)}
.ttl-legal{font-size:11px;line-height:1.6;color:var(--ttl-muted);margin-top:18px;max-width:980px}
.ttl-bigmark{display:flex;justify-content:center;margin-top:40px;font-size:clamp(42px,12.8vw,210px);line-height:1.05;letter-spacing:-.05em;font-weight:500;color:transparent;-webkit-text-stroke:1px color-mix(in srgb,var(--ttl-ink) 22%,transparent);overflow:hidden;padding:.08em 0 .18em;user-select:none}
.ttl-bigmark span{display:inline-block;background:linear-gradient(180deg,color-mix(in srgb,var(--ttl-gold) 30%,transparent),transparent 85%);-webkit-background-clip:text;background-clip:text}

/* narrow */
@media (max-width:1080px){
.ttl-float{right:-8px}
.ttl-float-2{left:-8px}
.ttl-foot-grid{grid-template-columns:repeat(3,1fr)}
.ttl-foot-grid > .ttl-brand{grid-column:1 / -1}
}
@media (max-width:900px){
.ttl-nav-links{display:none}
.ttl-burger{display:grid}
.ttl-hide-sm{display:none}
.ttl-sheet{display:flex;flex-direction:column;position:absolute;left:12px;right:12px;top:calc(100% + 4px);padding:8px;border-radius:16px;background:var(--ttl-paper);border:1px solid var(--ttl-rule);box-shadow:0 30px 60px -30px rgba(16,41,45,.4);opacity:0;visibility:hidden;transform:translateY(-8px);transition:opacity .25s,transform .35s cubic-bezier(.2,.8,.2,1),visibility .25s}
.ttl-sheet[data-open]{opacity:1;visibility:visible;transform:none}
.ttl-sheet a{display:flex;justify-content:space-between;align-items:center;padding:14px 12px;border-radius:10px;font-size:15px}
.ttl-sheet a:hover{background:var(--ttl-page)}
.ttl-split{grid-template-columns:1fr;gap:20px}
.ttl-sec{padding:84px 0}
.ttl-floats{position:relative;inset:auto;display:flex;justify-content:center;flex-wrap:wrap;margin-top:18px;gap:10px}
.ttl-float,.ttl-float-2{position:relative;inset:auto}
.ttl-feat-grid{grid-template-columns:1fr;gap:0}
.ttl-stage-col{display:none}
.ttl-feat{min-height:0;opacity:1;padding:24px 0 48px}
.ttl-feat-inline{display:block;position:relative;height:420px;border-radius:14px;overflow:hidden;background:var(--ttl-paper);margin-bottom:12px}
.ttl-feat[data-feat="1"] .ttl-feat-inline{background:var(--ttl-deep)}
.ttl-cov-items{grid-template-columns:repeat(2,1fr)}
.ttl-cov-item:nth-child(3){padding-left:0;border-left:0}
.ttl-cov-calc{grid-template-columns:1fr;gap:28px;padding:22px}
.ttl-op{grid-template-columns:1fr;padding:32px}
.ttl-op-art{order:-1}
.ttl-res-grid{grid-template-columns:repeat(2,1fr)}
}
@media (max-width:720px){
.ttl-dash{grid-template-columns:1fr;height:auto;min-height:540px}
.ttl-side{display:none}
.ttl-main{padding:14px}
.ttl-tabs-sm{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px;padding:3px;border-radius:9px;background:var(--ttl-page);border:1px solid var(--ttl-rule)}
.ttl-tabs-sm button{flex:1 1 auto;padding:6px 8px;border-radius:6px;font-size:11.5px;color:var(--ttl-muted);white-space:nowrap}
.ttl-tabs-sm button[aria-selected="true"]{background:var(--ttl-paper);color:var(--ttl-ink);box-shadow:0 1px 2px rgba(16,41,45,.12)}
.ttl-ov-head{flex-direction:column;gap:12px}
.ttl-spark{max-width:none;width:100%;align-items:stretch}
.ttl-spark .ttl-seg{align-self:flex-start}
.ttl-accs{grid-template-columns:1fr}
.ttl-acc{flex-direction:row;flex-wrap:wrap;align-items:center;gap:4px 12px}
.ttl-acc-top{flex:1}
.ttl-acc-kind{width:100%}
.ttl-pick{grid-template-columns:1fr}
.ttl-swap{margin:0 auto;transform:rotate(90deg)}
.ttl-ledger li{grid-template-columns:52px 1fr auto;font-size:12px}
.ttl-led-status{display:none}
.ttl-stats{grid-template-columns:1fr;gap:28px;margin-top:56px}
.ttl-cov-items{grid-template-columns:1fr}
.ttl-cov-item + .ttl-cov-item{padding-left:0;border-left:0;border-top:1px solid var(--ttl-rule)}
.ttl-cov-out{grid-template-columns:1fr 1fr}
.ttl-dots{grid-template-columns:repeat(25,1fr);gap:3px}
.ttl-cta-in{padding:28px}
.ttl-op{padding:24px}
.ttl-dial{width:240px;height:240px}
.ttl-res-grid{grid-template-columns:1fr}
.ttl-cbar{grid-template-columns:96px 1fr 88px;gap:8px}
.ttl-foot-grid{grid-template-columns:1fr 1fr}
.ttl-foot-bar{flex-direction:column;align-items:flex-start}
.ttl-flow{width:min(300px,calc(100vw - 48px))}
.ttl-device-wrap{padding:0 12px;margin-top:44px}
.ttl-device-bezel{padding:6px;border-radius:16px}
.ttl-detail-grid,.ttl-act-cols,.ttl-exec-grid,.ttl-conn-grid{grid-template-columns:1fr}
.ttl-cases-toolbar{flex-wrap:wrap}
}

/* paired backend console styles */
.ttl-recent-links{display:inline-flex;gap:12px;align-items:center}
.ttl-conn-wrap{margin-top:8px}
.ttl-conn-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:11.5px;padding:6px 0}
.ttl-conn-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:var(--ttl-page);border:1px solid var(--ttl-rule);color:var(--ttl-muted);font-weight:500}
.ttl-conn-badge i{width:6px;height:6px;border-radius:50%;background:var(--ttl-gold)}
.ttl-conn-badge[data-live]{background:color-mix(in srgb,var(--ttl-good) 12%,transparent);border-color:color-mix(in srgb,var(--ttl-good) 30%,transparent);color:var(--ttl-good)}
.ttl-conn-badge[data-live] i{background:var(--ttl-good)}
.ttl-role-pick{display:inline-flex;align-items:center;gap:6px;margin-left:auto;color:var(--ttl-muted)}
.ttl-role-pick select,.ttl-cases-toolbar select,.ttl-act-cols select,.ttl-conn-grid select{font:inherit;font-size:11.5px;padding:4px 8px;border-radius:7px;border:1px solid var(--ttl-rule);background:var(--ttl-paper);color:var(--ttl-ink)}
.ttl-conn-btn{padding:4px 10px;border-radius:7px;border:1px solid var(--ttl-rule);font-size:11.5px;color:var(--ttl-ink);background:var(--ttl-page)}
.ttl-conn-btn:hover{background:var(--ttl-paper)}
.ttl-conn-panel{margin-top:6px;padding:12px;border-radius:10px;border:1px solid var(--ttl-rule);background:var(--ttl-page);display:flex;flex-direction:column;gap:10px}
.ttl-conn-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.ttl-conn-grid label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--ttl-muted)}
.ttl-conn-grid input{padding:6px 8px;border-radius:7px;border:1px solid var(--ttl-rule);background:var(--ttl-paper);font-size:12px;color:var(--ttl-ink)}
.ttl-conn-actions{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.ttl-conn-actions small{font-size:11px;color:var(--ttl-muted)}

.ttl-cases-wrap{display:flex;flex-direction:column;gap:10px;flex:1;min-height:0}
.ttl-cases-head{display:flex;justify-content:space-between;align-items:center;gap:12px}
.ttl-muted-sm{font-size:12px;color:var(--ttl-muted)}
.ttl-cases-toolbar{display:flex;gap:8px;align-items:center}
.ttl-sr-field{flex:1;min-width:140px}
.ttl-sr-field input{width:100%}
.ttl-cases-scroll{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;padding-right:2px}
.ttl-case-table{width:100%;border-collapse:collapse;font-size:12px}
.ttl-case-table th{text-align:left;font-size:11px;font-weight:500;color:var(--ttl-muted);text-transform:uppercase;letter-spacing:.05em;padding:7px 8px;border-bottom:1px solid var(--ttl-rule);position:sticky;top:0;background:var(--ttl-paper)}
.ttl-case-table td{padding:9px 8px;border-bottom:1px solid var(--ttl-rule);vertical-align:middle}
.ttl-case-table td b{display:block;font-weight:500}
.ttl-case-table td small{display:block;font-size:11px;color:var(--ttl-muted)}
.ttl-risk-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:500;background:var(--ttl-page);color:var(--ttl-muted)}
.ttl-risk-pill[data-level="LOW"]{background:color-mix(in srgb,var(--ttl-good) 12%,transparent);color:var(--ttl-good)}
.ttl-risk-pill[data-level="MEDIUM"]{background:color-mix(in srgb,var(--ttl-gold) 15%,transparent);color:var(--ttl-gold)}
.ttl-risk-pill[data-level="HIGH"],.ttl-risk-pill[data-level="CRITICAL"]{background:rgba(179,65,46,.12);color:#9f3220}

.ttl-detail-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:6px;border-bottom:1px solid var(--ttl-rule)}
.ttl-detail-title{display:flex;flex-direction:column;margin-right:auto}
.ttl-detail-title b{font-size:13.5px;font-weight:600}
.ttl-detail-title span{font-size:11px;color:var(--ttl-muted)}
.ttl-detail-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ttl-detail-box{padding:12px;border-radius:10px;border:1px solid var(--ttl-rule);background:var(--ttl-page);display:flex;flex-direction:column;gap:8px}
.ttl-risk-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ttl-risk-head b{font-size:20px;font-weight:500;letter-spacing:-.02em}
.ttl-factor-list{display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--ttl-rule);padding-top:8px}
.ttl-factor-list li{display:flex;justify-content:space-between;gap:8px;font-size:11.5px}
.ttl-factor-list b[data-dir="INCREASES_RISK"]{color:#9f3220}
.ttl-factor-list b[data-dir="REDUCES_RISK"]{color:var(--ttl-good)}
.ttl-mini-dl{display:flex;flex-direction:column;gap:6px}
.ttl-mini-dl div{display:flex;justify-content:space-between;gap:10px;font-size:12px;border-bottom:1px solid var(--ttl-rule);padding-bottom:4px}
.ttl-mini-dl dt{color:var(--ttl-muted)}
.ttl-mini-dl dd{font-weight:500;text-align:right}

.ttl-actions-stack{display:flex;flex-direction:column;gap:10px}
.ttl-act-card{padding:10px 12px;border-radius:10px;border:1px solid var(--ttl-rule);background:var(--ttl-page);display:flex;flex-direction:column;gap:7px}
.ttl-act-card > label,.ttl-act-title{font-size:11.5px;font-weight:500;color:var(--ttl-ink)}
.ttl-act-row{display:flex;gap:8px;align-items:center}
.ttl-act-row input{flex:1}
.ttl-act-cols{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.ttl-act-cols label{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--ttl-muted)}
.ttl-ok-banner,.ttl-warn-banner,.ttl-err-banner{padding:8px 10px;border-radius:8px;font-size:12px}
.ttl-ok-banner{background:color-mix(in srgb,var(--ttl-good) 12%,transparent);color:var(--ttl-good)}
.ttl-warn-banner{background:color-mix(in srgb,var(--ttl-gold) 15%,transparent);color:var(--ttl-ink)}
.ttl-err-banner{background:rgba(179,65,46,.12);color:#9f3220}
.ttl-act-card input[aria-invalid="true"]{border-color:#9f3220;background:rgba(179,65,46,.05)}

.ttl-trail-list,.ttl-fu-list{display:flex;flex-direction:column;gap:8px}
.ttl-trail-row,.ttl-fu-list li{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:9px 10px;border-radius:9px;border:1px solid var(--ttl-rule);background:var(--ttl-page);font-size:12px}
.ttl-trail-row > div,.ttl-fu-list li > div{flex:1;display:flex;flex-direction:column;gap:2px}
.ttl-trail-row small,.ttl-fu-list small{font-size:11px;color:var(--ttl-muted)}
.ttl-trail-tag{padding:2px 7px;border-radius:6px;background:var(--ttl-paper);border:1px solid var(--ttl-rule);font-size:10.5px;color:var(--ttl-muted);white-space:nowrap}
.ttl-exec-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.ttl-exec-card{padding:10px;border-radius:9px;border:1px solid var(--ttl-rule);background:var(--ttl-page);display:flex;flex-direction:column;gap:3px}
.ttl-exec-card span{font-size:11px;color:var(--ttl-muted)}
.ttl-exec-card b{font-size:18px;font-weight:500}

/* 3D walk-in corridor & waypoint rail */
.ttl-walk-cue{margin-top:26px;display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;border:1px solid var(--ttl-rule);background:color-mix(in srgb,var(--ttl-paper) 75%,transparent);font-size:12.5px;color:var(--ttl-muted);transition:border-color .2s,color .2s,transform .2s}
.ttl-walk-cue:hover{border-color:var(--ttl-ink);color:var(--ttl-ink);transform:translateY(2px)}
.ttl-feat-btn{display:flex;align-items:baseline;gap:10px;text-align:left;width:100%}
.ttl-corridor-grid{display:none}
.ttl-rail{position:fixed;right:18px;top:calc(50% + 24px);transform:translateY(-50%);z-index:45;display:flex;flex-direction:column;gap:7px;padding:10px 6px;border-radius:999px;background:color-mix(in srgb,var(--ttl-paper) 94%,var(--ttl-page));border:1px solid var(--ttl-rule);box-shadow:0 12px 28px -18px rgba(16,41,45,.35)}
.ttl-rail-btn{position:relative;width:20px;height:18px;display:grid;place-items:center}
.ttl-rail-btn i{display:block;width:6px;height:6px;border-radius:50%;background:color-mix(in srgb,var(--ttl-muted) 45%,transparent);transition:transform .25s,background-color .25s,box-shadow .25s}
.ttl-rail-btn:hover i,.ttl-rail-btn:focus-visible i{background:var(--ttl-ink);transform:scale(1.3)}
.ttl-rail-btn[data-on] i{width:8px;height:8px;background:var(--ttl-gold);transform:scale(1.2);box-shadow:0 0 0 3px color-mix(in srgb,var(--ttl-gold) 24%,transparent)}
.ttl-rail-tip{position:absolute;right:calc(100% + 10px);white-space:nowrap;padding:3px 9px;border-radius:999px;background:var(--ttl-ink);color:var(--ttl-paper);font-size:11px;font-weight:500;opacity:0;pointer-events:none;transform:translateX(6px);transition:opacity .2s,transform .2s}
.ttl-rail-btn:hover .ttl-rail-tip,.ttl-rail-btn:focus-visible .ttl-rail-tip,.ttl-rail-btn[data-on]:focus-visible .ttl-rail-tip{opacity:1;transform:none}

.ttl-foot-legal-links button,.ttl-foot-legal-links a{color:var(--ttl-muted);transition:color .2s}
.ttl-foot-legal-links button:hover,.ttl-foot-legal-links a:hover{color:var(--ttl-ink)}
.ttl-social button,.ttl-social a{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;border:1px solid var(--ttl-rule);color:var(--ttl-ink);transition:background-color .2s,color .2s}
.ttl-social button:hover,.ttl-social a:hover{background:var(--ttl-ink);color:var(--ttl-page)}
.ttl-res-card{text-align:left;width:100%}
dialog.ttl-brief-dialog{margin:auto;padding:0;border:1px solid var(--ttl-rule);border-radius:18px;background:var(--ttl-paper);color:var(--ttl-ink);width:min(540px,calc(100vw - 32px));max-height:calc(100dvh - 48px);box-shadow:0 36px 80px -24px rgba(12,47,53,.42)}
dialog.ttl-brief-dialog:modal{overscroll-behavior:contain}
dialog.ttl-brief-dialog::backdrop{background:rgba(12,47,53,.48);backdrop-filter:blur(4px);overflow:hidden;overscroll-behavior:contain}
.ttl-brief-box{padding:26px;display:grid;gap:14px}
.ttl-brief-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ttl-brief-tag{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--ttl-gold)}
.ttl-brief-close{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--ttl-rule);color:var(--ttl-ink)}
.ttl-brief-close:hover{background:var(--ttl-page)}
.ttl-brief-title{font-size:22px;line-height:1.2;letter-spacing:-.02em;font-weight:500}
.ttl-brief-body{font-size:14px;line-height:1.6;color:var(--ttl-muted)}
.ttl-brief-list{display:grid;gap:8px;padding:12px 14px;border-radius:12px;background:var(--ttl-page);border:1px solid var(--ttl-rule)}
.ttl-brief-list li{display:flex;align-items:flex-start;gap:8px;font-size:13px;color:var(--ttl-ink)}
.ttl-brief-list svg{flex:none;margin-top:3px;color:var(--ttl-good)}
.ttl-brief-actions{display:flex;flex-wrap:wrap;gap:10px;padding-top:4px}

@media (min-width:900px){
.ttl-root[data-corridor="on"] .ttl-corridor-viewport{position:relative;width:100%;height:calc(100dvh - 64px);overflow:hidden;perspective:1200px}
.ttl-root[data-corridor="on"] .ttl-corridor-grid{display:block;position:absolute;left:-14%;right:-14%;bottom:-14%;height:64%;background-image:linear-gradient(var(--ttl-rule) 1px,transparent 1px),linear-gradient(90deg,var(--ttl-rule) 1px,transparent 1px);background-size:64px 64px;transform:perspective(620px) rotateX(68deg);transform-origin:50% 100%;opacity:.42;will-change:transform;pointer-events:none;-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 55%);mask-image:linear-gradient(180deg,transparent 0%,#000 55%)}
.ttl-root[data-corridor="on"] .ttl-corridor-stage{position:relative;width:100%;height:100%;transform-style:preserve-3d}
.ttl-root[data-corridor="on"] .ttl-corridor-station{position:absolute;inset:0;padding:16px 68px 16px 24px;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;contain:layout style}
.ttl-root[data-corridor="on"] .ttl-corridor-station:not([data-active="true"]),.ttl-root[data-corridor="on"] .ttl-corridor-station:not([data-active="true"]) *{pointer-events:none!important}
.ttl-root[data-corridor="on"] .ttl-corridor-station:not([data-active="true"]) .ttl-bokeh,.ttl-root[data-corridor="on"] .ttl-corridor-station:not([data-active="true"]) .ttl-chipfloat,.ttl-root[data-corridor="on"] .ttl-corridor-station:not([data-active="true"]) .ttl-label::before,.ttl-root[data-corridor="on"] .ttl-corridor-station:not([data-active="true"]) .ttl-price-glow{animation-play-state:paused!important}
.ttl-root[data-corridor="on"] .ttl-price-check path{transition:stroke-dashoffset .55s ease-out}
.ttl-root[data-corridor="on"] .ttl-corridor-station[data-station="pricing"][data-active="true"] .ttl-price-check path{stroke-dashoffset:0}
.ttl-root[data-corridor="on"] .ttl-hero,.ttl-hero{isolation:isolate}
.ttl-hero-glow{z-index:0!important;top:90px!important;opacity:.42!important}
.ttl-hero-grid{z-index:0!important}
.ttl-hero-inner{position:relative;z-index:2}
.ttl-root[data-corridor="on"] .ttl-hero-inner{display:flex;align-items:center;justify-content:center}
.ttl-root[data-corridor="on"] .ttl-station-inner{width:100%;max-height:100%;overflow:visible}
.ttl-root[data-corridor="on"] .ttl-device-wrap{margin:0 auto;padding:24px 28px 18px}
.ttl-root[data-corridor="on"] .ttl-float{right:12px;top:0}
.ttl-root[data-corridor="on"] .ttl-float.ttl-float-2{left:4px;top:auto;right:auto;bottom:-4px}
.ttl-root[data-corridor="on"] .ttl-benefits{border-bottom:0}
.ttl-root[data-corridor="on"] .ttl-stats{margin-top:44px}
.ttl-root[data-corridor="on"] .ttl-feats{border-radius:0}
.ttl-root[data-corridor="on"] .ttl-feat-label{margin-bottom:14px}
.ttl-root[data-corridor="on"] .ttl-feat-grid{gap:48px;align-items:center}
.ttl-root[data-corridor="on"] .ttl-stage{position:relative;top:auto;height:min(490px,calc(100dvh - 175px))}
.ttl-root[data-corridor="on"] .ttl-feat-copy{display:flex;flex-direction:column;gap:18px;justify-content:center}
.ttl-root[data-corridor="on"] .ttl-feat-panels{display:grid;perspective:900px}
.ttl-root[data-corridor="on"] .ttl-feat{grid-area:1 / 1;min-height:0;padding:28px;border-radius:16px;background:var(--ttl-paper);border:1px solid var(--ttl-rule)}
.ttl-root[data-corridor="on"] .ttl-feat:not([data-on]){opacity:0;visibility:hidden;pointer-events:none;transform:translateZ(48px) scale(1.02);transition:none}
.ttl-root[data-corridor="on"] .ttl-feat[data-on]{opacity:1;visibility:visible;pointer-events:auto;transform:none;z-index:1;transition:opacity .38s cubic-bezier(.2,.8,.2,1),transform .44s cubic-bezier(.2,.8,.2,1)}
.ttl-feat-steps{display:none}
.ttl-root[data-corridor="on"] .ttl-feat-steps{display:inline-flex;align-items:center;gap:8px;align-self:flex-start}
.ttl-root[data-corridor="on"] .ttl-feat-step{padding:5px 12px;border-radius:999px;border:1px solid var(--ttl-rule);background:var(--ttl-paper);font-size:12px;font-variant-numeric:tabular-nums;color:var(--ttl-muted);transition:border-color .2s,color .2s,background-color .2s}
.ttl-root[data-corridor="on"] .ttl-feat-step:hover{color:var(--ttl-ink);border-color:var(--ttl-ink)}
.ttl-root[data-corridor="on"] .ttl-feat-step[data-on]{background:var(--ttl-accent);border-color:var(--ttl-accent);color:var(--ttl-accent-ink)}
.ttl-root[data-corridor="on"] .ttl-sec{padding-top:16px;padding-bottom:16px}
.ttl-root[data-corridor="on"] .ttl-cov{border-top:0}
.ttl-root[data-corridor="on"] .ttl-previews-sec .ttl-wrap{gap:.65rem!important}
.ttl-root[data-corridor="on"] .ttl-previews-sec section,.ttl-root[data-corridor="on"] .ttl-previews-sec article{padding:.9rem 1.15rem!important;gap:.65rem!important}
.ttl-root[data-corridor="on"] .ttl-previews-sec h3{font-size:1.05rem!important}
.ttl-root[data-corridor="on"] .ttl-previews-sec p{font-size:.8rem!important;line-height:1.4!important}
.ttl-root[data-corridor="on"] .ttl-dots i{transition:none!important}
.ttl-root[data-corridor="on"] .ttl-cov-items{margin-top:24px}
.ttl-root[data-corridor="on"] .ttl-cov-calc{margin-top:22px;padding:24px;gap:32px}
.ttl-root[data-corridor="on"] .ttl-price-intro{margin-top:20px}
.ttl-root[data-corridor="on"] .ttl-price-list > li{padding:11px 0}
.ttl-root[data-corridor="on"] .ttl-compare{margin-top:18px;padding:16px}
.ttl-root[data-corridor="on"] .ttl-price-note{margin-top:14px!important}
.ttl-root[data-corridor="on"] .ttl-faq-title{margin-bottom:20px}
.ttl-root[data-corridor="on"] .ttl-faq-list summary{padding:12px 0;font-size:14px}
.ttl-root[data-corridor="on"] .ttl-faq-list p{padding:0 36px 12px 0;font-size:13.5px}
.ttl-root[data-corridor="on"] .ttl-op-sec,.ttl-root[data-corridor="on"] .ttl-cta-sec,.ttl-root[data-corridor="on"] .ttl-res{padding-top:16px;padding-bottom:16px}
.ttl-root[data-corridor="on"] .ttl-foot{border-top:0;padding-top:20px;padding-bottom:0}
.ttl-root[data-corridor="on"] .ttl-foot-bar{margin-top:22px;padding:12px 0}
.ttl-root[data-corridor="on"] .ttl-bigmark{margin-top:14px;font-size:clamp(38px,10.5vw,152px);padding:.04em 0 .12em}
}

@media (min-width:900px) and (max-height:820px){
.ttl-root[data-corridor="on"] .ttl-dash{height:min(545px,calc(100dvh - 150px))}
.ttl-root[data-corridor="on"] .ttl-h2{font-size:clamp(26px,3.6vw,42px)}
.ttl-root[data-corridor="on"] .ttl-cov-item{padding:14px 16px 14px 0}
.ttl-root[data-corridor="on"] .ttl-cov-calc{padding:20px;gap:24px}
.ttl-root[data-corridor="on"] .ttl-price-big{font-size:clamp(34px,4.8vw,54px)}
.ttl-root[data-corridor="on"] .ttl-price-list > li{padding:9px 0;font-size:13.5px}
.ttl-root[data-corridor="on"] .ttl-faq-list summary{padding:10px 0;font-size:13.5px}
.ttl-root[data-corridor="on"] .ttl-res-title{margin-bottom:20px}
.ttl-root[data-corridor="on"] .ttl-foot-bar{margin-top:14px}
.ttl-root[data-corridor="on"] .ttl-bigmark{margin-top:8px;font-size:clamp(32px,8.5vw,112px)}
}

@media (max-width:899px),(prefers-reduced-motion:reduce){
.ttl-rail,.ttl-corridor-grid,.ttl-walk-cue,.ttl-feat-steps{display:none!important}
.ttl-corridor-viewport{height:auto!important;overflow:visible!important;perspective:none!important}
.ttl-corridor-station{position:relative!important;inset:auto!important;transform:none!important;opacity:1!important;filter:none!important;pointer-events:auto!important;display:block!important}
.ttl-feat-panels{display:flex!important;flex-direction:column;perspective:none!important}
.ttl-feat{opacity:1!important;visibility:visible!important;pointer-events:auto!important;transform:none!important;background:transparent!important;border:0!important}
.ttl-hero{padding:44px 0 24px!important}
.ttl-console-sec{padding:8px 0 56px!important}
.ttl-console-sec .ttl-device-wrap{margin-top:0!important}
}

@media (prefers-reduced-motion:reduce){
.ttl-flow-arrow path:first-child,.ttl-live i,.ttl-label::before,.ttl-view,.ttl-recent-row,.ttl-ledger li,.ttl-done-ic,.ttl-route-line path,.ttl-flow{animation:none}
.ttl-btn,.ttl-acc,.ttl-stage-layer,.ttl-feat,.ttl-prod-panel,.ttl-sheet,.ttl-rail-btn i,.ttl-rail-tip{transition:none}
.ttl-bigmark span{transform:none!important}
}

/* Unified merged opening stage (preview only when data-merged-hero="true") */
.ttl-corridor-station.ttl-hero--merged{padding:14px 68px 14px 24px!important;align-items:flex-start!important}
.ttl-merged-stage{max-width:1120px!important;display:grid;gap:10px;container:merged-hero / inline-size}
.ttl-merged-masthead{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:end;padding-bottom:4px}
.ttl-merged-copy{display:grid;gap:4px;justify-items:start;text-align:left;min-width:0}
.ttl-merged-kicker{display:inline-flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:11px;font-weight:500;letter-spacing:.05em;text-transform:uppercase;color:var(--ttl-muted);font-variant-numeric:tabular-nums}
.ttl-merged-dot{width:6px;height:6px;border-radius:50%;background:var(--ttl-good)}
.ttl-h1--merged{font-size:clamp(1.35rem,.98rem + 1.15vw,1.88rem)!important;line-height:1.1!important;letter-spacing:-.035em!important;font-weight:400!important;text-align:left!important;text-wrap:balance;max-inline-size:38ch}
.ttl-hero-text--merged{margin-top:0!important;max-width:68ch!important;font-size:.875rem!important;line-height:1.38!important;text-wrap:pretty;text-align:left}
.ttl-merged-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:center;padding-bottom:2px}
.ttl-walk-cue--inline{margin-top:0!important;height:36px}
.ttl-merged-console-wrap{position:relative;display:grid;gap:8px;min-width:0}
.ttl-device-bezel--merged{border-radius:20px;padding:8px;box-shadow:0 1px 0 rgba(255,255,255,.08) inset,0 38px 76px -34px rgba(16,41,45,.46),0 18px 34px -24px rgba(16,41,45,.3)}
.ttl-root[data-merged-hero="true"] .ttl-dash{height:clamp(490px,calc(100dvh - 245px),580px)}
.ttl-root[data-merged-hero="true"] .ttl-side{padding:14px 10px}
.ttl-root[data-merged-hero="true"] .ttl-side-brand{padding:2px 8px 10px}
.ttl-root[data-merged-hero="true"] .ttl-main{padding:14px 22px}
.ttl-root[data-merged-hero="true"] .ttl-crumbs{padding-bottom:8px}
.ttl-root[data-merged-hero="true"] .ttl-view{padding-top:10px}
.ttl-root[data-merged-hero="true"] .ttl-ov-head .ttl-k{margin-top:5px}
.ttl-root[data-merged-hero="true"] .ttl-accs{margin-top:10px}
.ttl-root[data-merged-hero="true"] .ttl-acc{padding:9px 11px}
.ttl-root[data-merged-hero="true"] .ttl-recent{margin-top:9px}
.ttl-root[data-merged-hero="true"] .ttl-recent-row{padding:5px 0}
.ttl-root[data-merged-hero="true"] .ttl-break{padding-top:8px}
.ttl-root[data-merged-hero="true"] .ttl-break-head{margin-bottom:6px}
.ttl-root[data-merged-hero="true"] .ttl-legend{margin-top:5px}
.ttl-merged-status{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:0 6px;font-size:12px;color:var(--ttl-muted)}
.ttl-merged-event b{color:var(--ttl-ink);font-weight:600;font-variant-numeric:tabular-nums}

@media (max-width:1020px){
  .ttl-merged-masthead{grid-template-columns:1fr;align-items:start;gap:10px}
  .ttl-merged-actions{justify-content:flex-start}
}
@media (max-width:899px){
  .ttl-corridor-station.ttl-hero--merged{padding:24px 0 36px!important}
  .ttl-root[data-merged-hero="true"] .ttl-dash{height:auto}
}
`

export { Dashboard as HeroPreviewDashboard }
