"use client"

import "./RecoverIQLanding.css"
import * as React from "react"
import { useLandingMedia } from "./useLandingMedia"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { RecoveryJourney } from "./RecoveryJourney"
import { computeSimulatedRisk, EscalationMeterSection } from "./EscalationMeterSection"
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
  return { endY: pts[pts.length - 1][1], line, area: line + "L" + w + " " + h + "L0 " + h + "Z" }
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
  const movePill = (event: React.SyntheticEvent<HTMLElement>) => {
    const link = (event.target as Element).closest<HTMLElement>(".ttl-nav-link")
    if (!link) return
    const bar = event.currentTarget
    bar.style.setProperty("--pill-x", link.getBoundingClientRect().left - bar.getBoundingClientRect().left + "px")
    bar.style.setProperty("--pill-w", link.offsetWidth + "px")
  }
  return (
    <header className="ttl-nav" data-scrolled={scrolled || undefined}>
      <div className="ttl-nav-in" ref={boxRef}>
        <a href="#top" className="ttl-brand" onClick={close("#top")}>
          {logo ?? <VaultMark />}
          <span>{brand}</span>
        </a>
        <nav className="ttl-nav-links" aria-label="Primary" onPointerOver={movePill} onFocus={movePill}>
          <span className="ttl-nav-pill" aria-hidden="true" />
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
          {[...products.map((p) => ({ label: p.label, href: p.href })), ...(nav.links ?? []), ...(nav.login ? [nav.login] : []), ...(nav.cta ? [nav.cta] : [])].map((l) => (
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

const PREVIEW_CASES = [
  { id: "9012", city: "Pune", amount: 55500, track: "Field", next: "Review visit note", due: "Today" },
  { id: "9038", city: "Pune", amount: 9200, track: "Digital", next: "Check payment status", due: "Today" },
  { id: "9401", city: "Bengaluru", amount: 63000, track: "Field", next: "Schedule visit", due: "Tomorrow" },
  { id: "9419", city: "Bengaluru", amount: 15000, track: "Digital", next: "Review reminder", due: "Tomorrow" },
]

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
  const tourDialog = React.useRef<HTMLDialogElement>(null)
  const [tourStep,setTourStep] = React.useState(0)
  const tour = [
    ["Risk scoring","91 / 100","96 days overdue and four missed instalments put the sample account above the field threshold of 60. Try changing that threshold in the simulator."],
    ["Case assignment","Pune / Zone 4","High-risk cases go to a local agent by PIN code. Lower-risk borrowers can use a payment link. Open Cases to inspect the queue."],
    ["Collection trends","1M / 3M / 1Y","Choose a period above the graph to compare recovery trends. The percentage below the portfolio total follows the same period."],
    ["Borrower payments","Gateway receipt","A payment link starts the process. A confirmed gateway event updates the recovered amount and creates a receipt."],
    ["Audit verification","Case history","Open Audit trail to follow the event sequence. The audit chain links records so staff can check for changes."],
  ]
  function openTour(index:number) {
    setTourStep(index)
    tourDialog.current?.showModal()
  }
  function hotspot(index:number) {
    return <button type="button" className="riq-spot" aria-label={"Explain " + tour[index][0]}
      title={tour[index][0]} onClick={()=>openTour(index)}>{index+1}</button>
  }
  const [view, setView] = React.useState("overview" as View)
  const [caseFilter, setCaseFilter] = React.useState("All")
  const openView = (next: View) => {
    setCaseFilter("All")
    setView(next)
  }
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

  const targets = resolvePortalTargets({ portalUrl: props.portalUrl })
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
      <dialog ref={tourDialog} className="riq-tour" aria-label="Guided console tour">
        <header>CONSOLE TOUR / 0{tourStep+1} OF 05
          <button type="button" onClick={()=>tourDialog.current?.close()}>Close</button>
        </header>
        <div role="status" key={tourStep}>
          <h2>{tour[tourStep][0]}</h2>
          <strong>{tour[tourStep][1]}</strong>
          <p>{tour[tourStep][2]}</p>
        </div>
        <footer>
          <button type="button" disabled={!tourStep} onClick={()=>setTourStep(tourStep-1)}>Back</button>
          <button type="button" onClick={()=>tourStep===tour.length-1?tourDialog.current?.close():setTourStep(tourStep+1)}>
            {tourStep===tour.length-1?"Finish tour":"Next step"}
          </button>
        </footer>
      </dialog>
      <aside className="ttl-side">
        <div className="ttl-side-brand">
          <VaultMark size={18} />
          <span>{props.brand} Console</span>
        </div>
        <div className="ttl-side-label">Recovery</div>
        {navItems.map((n) => (
          <button key={n.id} type="button" className="ttl-side-item" data-on={view === n.id || undefined} onClick={() => (n.id === "move" ? startMove() : openView(n.id))}>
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
        <button type="button" className="ttl-side-foot" onClick={() => openView("cases")}>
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
            <button key={n.id} type="button" role="tab" aria-selected={view === n.id} onClick={() => (n.id === "move" ? startMove() : openView(n.id))}>
              {n.label}
            </button>
          ))}
        </div>

        <div className="ttl-view" key={view}>
          {view === "cases" || view === "followups" ? (
            <div className="ttl-sample-list">
              <div className="ttl-recent-head">
                <h3 className="ttl-h3">{view === "cases" ? "Case worklist" : "Upcoming follow-ups"}</h3>
                <a className="ttl-link" href={targets.agentUrl}>Open agent portal ↗</a>
              </div>
              <div className="ttl-sim-presets">
                {(view === "cases" ? ["All", "Digital", "Field"] : ["All", "Today", "Tomorrow"]).map(option => (
                  <button type="button" key={option} aria-pressed={caseFilter === option}
                    onClick={() => setCaseFilter(option)}>{option}</button>
                ))}
              </div>
              {PREVIEW_CASES.filter(row => caseFilter === "All" || row.track === caseFilter || row.due === caseFilter).map(row => (
                <div className="ttl-sample-row" key={row.id}>
                  <div><b>•••• {row.id}</b><small>{row.city}</small></div>
                  <div>{row.next}<small>{row.track} recovery</small></div>
                  <b>{view === "cases" ? formatMoney(row.amount) : row.due}</b>
                </div>
              ))}
              <div className="ttl-recent-head">
                <small>Sample cases · Contact window 08:00–19:00 IST</small>
                <a className="ttl-link" href={targets.loginUrl}>Staff login ↗</a>
              </div>
            </div>
          ) : view === "overview" ? (
            <>
              <div className="ttl-ov-head">
                <div>
                  <div className="riq-overview"><h3 className="ttl-h3">Overview</h3><button type="button" onClick={()=>openTour(0)}>Take a guided tour</button></div>
                  <div className="ttl-k">Portfolio value {hotspot(0)}</div>
                  <div className="ttl-total">{formatMoney(eased[0])}</div>
                  <div className="ttl-delta">
                    <span>{RANGES[range].delta}</span> recovery rate {RANGES[range].label === "1Y" ? "past year" : RANGES[range].label === "3M" ? "past quarter" : "past month"}
                  </div>
                </div>
                <div className="ttl-spark">
                  <div className="ttl-spark-header">
                    <span>Recovery trend {hotspot(2)}</span>
                    <div className="ttl-seg" role="tablist" aria-label="Range">
                    {RANGES.map((r, i) => (
                      <button key={r.label} type="button" role="tab" aria-selected={range === i} onClick={() => setRange(i)}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                  </div>
                  <svg className="ttl-svg ttl-spark-svg" viewBox="0 0 300 84" width="300" height="84" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                      <linearGradient id={gid + "a"} x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor="var(--ttl-gold)" stopOpacity="0.28" />
                        <stop offset="1" stopColor="var(--ttl-gold)" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path stroke="var(--ttl-rule)" strokeDasharray="3 4" d="M0 12H300M0 42H300M0 72H300" />
                    <path d={path.area} fill={"url(#" + gid + "a)"} />
                    <path d={path.line} fill="none" stroke="var(--ttl-gold)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                    <circle cx="300" cy={path.endY} r="4" fill="var(--ttl-gold)" stroke="white" strokeWidth="1.5" />
                  </svg>
                </div>
              </div>
              <div className="ttl-accs">
                {accounts.map((a, i) => (
                  <button key={a.id} type="button" className="ttl-acc" data-on={focus === a.id || undefined} data-dim={(focus && focus !== a.id) || undefined} onClick={() => startMove(a.id)}>
                    <span className="ttl-acc-top">
                      <span className="ttl-share" style={{ "--track": colors[i % colors.length], "--share": shares[i]+"%" } as React.CSSProperties}>{shares[i]}%</span>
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
                  <b>Recent case events {hotspot(3)}</b>
                  <span className="ttl-recent-links">
                    <button type="button" className="ttl-link" onClick={() => openView("cases")}>
                      Inspect cases →
                    </button>
                    {hotspot(4)}<button type="button" className="ttl-link" onClick={() => setView("activity")}>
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
                  <b>Channel allocation {hotspot(1)}</b>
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
                      <button type="button" className="ttl-btn ttl-btn-dark" onClick={confirm} disabled={step === "sending"} aria-busy={step === "sending"} data-busy={step === "sending" || undefined}>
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

const SAMPLE_CASES = [
  { id: "01", days: 24, missed: 1 },
  { id: "02", days: 60, missed: 2 },
  { id: "03", days: 96, missed: 4 },
]

function SceneSetup() {
  const [selected, setSelected] = React.useState(2)
  const item = SAMPLE_CASES[selected]
  const { risk, band, channel } = computeSimulatedRisk(item.days, item.missed)
  const field = channel === "field"
  return (
    <div className="ttl-scene ttl-scene-setup">
      <div className="ttl-decision">
        <div className="ttl-decision-head">
          <b>Routing preview</b><small>Sample cases</small>
        </div>
        <div className="ttl-case-tabs" role="group" aria-label="Select a sample case">
          {SAMPLE_CASES.map(({ id }, index) => (
            <button key={id} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
              Case {id}
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div className="ttl-factors">
            <span><b>{item.days}</b> days past due</span>
            <span><b>{item.missed}</b> missed {item.missed === 1 ? "EMI" : "EMIs"}</span>
          </div>
          <div className="ttl-decision-head">
            <span><strong>{risk}</strong> / 100</span>
            <b>{band[0].toUpperCase() + band.slice(1)} risk</b>
          </div>
          <div className="ttl-risk-track" aria-hidden="true"><i style={{ width: risk + "%" }} /></div>
          <div className="ttl-threshold-note">Field threshold · 60</div>
          <div className="ttl-route-choice" key={item.id}>
            <Icon d={field ? I.network : I.swap} size={24} />
            <span><b>{field ? "Field recovery" : "Digital self-cure"}</b>
              <small>{field ? "Assign an agent by PIN code" : "Send a payment link by SMS or email"}</small>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ScenePhone({ active, operating }: { active: boolean; operating: number }) {
  const [sheet, setSheet] = React.useState(false)
  const [days, setDays] = React.useState(5)
  const [saved, setSaved] = React.useState(false)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const slider = React.useRef<HTMLInputElement>(null)
  const done = React.useRef<HTMLButtonElement>(null)
  const close = () => {
    setSheet(false)
    trigger.current?.focus({ preventScroll: true })
  }
  React.useEffect(() => {
    if (sheet) (saved ? done : slider).current?.focus({ preventScroll: true })
  }, [sheet, saved])
  const tilt = (event: React.PointerEvent<HTMLDivElement>) => {
    if (sheet || (event.pointerType === "mouse" && !active)) return
    const scene = event.currentTarget
    const rect = scene.getBoundingClientRect()
    scene.style.setProperty("--phone-y", ((event.clientX - rect.left) / rect.width - .5) * 24 + "deg")
    scene.style.setProperty("--phone-x", (.5 - (event.clientY - rect.top) / rect.height) * 16 + "deg")
  }
  return (
    <div className="ttl-scene ttl-scene-phone" data-editing={sheet || undefined}
      onPointerMove={tilt} onPointerLeave={e => {
        e.currentTarget.style.removeProperty("--phone-y")
        e.currentTarget.style.removeProperty("--phone-x")
      }} onKeyDown={e => { if (sheet && e.key === "Escape") close() }}>
      <span className="ttl-bokeh" aria-hidden="true" />
      <div className="ttl-chipfloat ttl-chipfloat-a" aria-hidden="true">
        <Icon d={I.check} size={12} stroke={2.4} /> GPS check-in
      </div>
      <div className="ttl-chipfloat ttl-chipfloat-b" aria-hidden="true">
        Voice note · MR
      </div>
      <div className="ttl-phone">
        <div className="ttl-phone-screen">
          <div className="ttl-phone-status">
            <span>9:41</span>
            <i />
          </div>
          <div className="ttl-phone-k">Field worklist · Zone 4</div>
          <div className="ttl-phone-bal">{formatCompact(operating)}</div>
          <svg className="ttl-route-map" viewBox="0 0 180 98" aria-hidden="true">
            <rect width="180" height="98" fill="#21494b"/>
            <path d="M-8 26L66 18L81 57L185 33M24 -6L50 104M39 -6L70 104M102 0L125 98M146 -10L178 100M76 4L185 1M0 50L41 45M0 92L180 56M8 0L16 89M82 98L92 54M10 68L69 54" stroke="#406365" fill="none" strokeWidth="3"/>
            <path d="M-10 77L50 65L83 75L189 50M51 64L32 -5M108 68L90 -6" stroke="#668080" strokeWidth="6" fill="none"/>
            <path d="M24 70L50 65L83 75L108 69L103 52L144 43L139 25" stroke="#ead487" fill="none" strokeWidth="3" strokeLinejoin="round"/>
            <circle cx="24" cy="70" r="5" fill="white"/>
            <circle cx="139" cy="25" r="15" fill="#90efbd" opacity=".22"/>
            <circle cx="139" cy="25" r="6" fill="#90efbd" stroke="white" strokeWidth="2"/>
          </svg>
          <div className="ttl-phone-card">
            <span>Broken promises</span>
            <b>34 flagged</b>
          </div>
          <small className="ttl-phone-preview">Visit preview · Sample GPS</small>
          <button ref={trigger} type="button" className="ttl-phone-btn" aria-expanded={sheet} disabled={sheet}
            onClick={() => { setSaved(false); setSheet(true) }}>
            Log borrower statement
          </button>
          <div className="ttl-phone-sheet" data-open={sheet || undefined} inert={!sheet}>
            <div className="ttl-phone-grip" />
            {saved ? (
              <div className="ttl-phone-sent">
                <span className="ttl-done-ic">
                  <Icon d={I.check} size={16} stroke={2.4} />
                </span>
                <b>Promise in {days} {days === 1 ? "day" : "days"}</b>
                <small>Demo complete · No data sent</small>
                <button type="button" ref={done} onClick={close}>
                  Done
                </button>
              </div>
            ) : (
              <>
                <b>Promise to pay</b>
                <div className="ttl-phone-amt">In {days} {days === 1 ? "day" : "days"}</div>
                <input ref={slider} type="range" min={1} max={14} value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Promise to pay in days" className="ttl-range" style={{ "--ttl-fill": ((days - 1) / 13) * 100 + "%" } as React.CSSProperties} tabIndex={sheet ? 0 : -1} />
                <button type="button" onClick={() => setSaved(true)}>Preview GPS stamp</button>
                <button type="button" className="ttl-phone-cancel" onClick={close}>Cancel</button>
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
  const [front, setFront] = React.useState<"accounts" | "funds">("accounts")
  const [swapped, setSwapped] = React.useState(false)
  const deck = React.useRef<HTMLDivElement>(null)
  useIso(() => {
    if (swapped) deck.current?.querySelector<HTMLButtonElement>('[data-front] [aria-selected="true"]')?.focus({ preventScroll: true })
  }, [front, swapped])
  const select = (next: typeof front) => {
    if (front === next) return
    setSwapped(true)
    setFront(next)
  }
  return (
    <div className="ttl-scene ttl-scene-report">
      <div className="ttl-deck" ref={deck} data-swapped={swapped || undefined}>
        {(["accounts", "funds"] as const).map(by => (
          <ReportCard key={by} by={by} select={select} front={by === front}
            active={active} accounts={accounts} colors={colors} reduced={reduced} />
        ))}
      </div>
    </div>
  )
}

type Grouping = "accounts" | "funds"
function ReportCard({ by, select, front, active, accounts, colors, reduced }: {
  by: Grouping
  select: (next: Grouping) => void
  front: boolean
  active: boolean
  accounts: TtlAccount[]
  colors: string[]
  reduced: boolean
}) {
  const total = accounts.reduce((a, b) => a + b.balance, 0)
  const parts = by === "accounts" ? accounts.map((a) => ({ name: a.name, v: a.balance })) : STATES.map((f) => ({ name: f.name, v: total * f.share }))
  const target = parts.map((p) => (active && total ? (p.v / total) * 100 : 0))
  while (target.length < 3) target.push(0)
  const w = useTween(target.slice(0, 3), reduced, 1000)
  const t = useTween([active ? total : 0], reduced, 1400)
  const pct = percentages(parts.map((p) => p.v))
  return (
      <div className="ttl-rep-card" data-front={front || undefined} data-group={by} inert={!front} aria-hidden={!front}>
        <div className="ttl-rep-head">
          <b>Portfolio &amp; Sentiment</b>
          <div className="ttl-seg" role="tablist" aria-label="Group by">
            <button type="button" role="tab" aria-selected={by === "accounts"} onClick={() => select("accounts")}>
              Channels
            </button>
            <button type="button" role="tab" aria-selected={by === "funds"} onClick={() => select("funds")}>
              States
            </button>
          </div>
        </div>
        <div className="ttl-k">{by === "accounts" ? "Portfolio by channel" : "Portfolio by state"}</div>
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
  )
}

function Scene({ i, active, reduced, accounts, colors }: { i: number; active: boolean; reduced: boolean; accounts: TtlAccount[]; colors: string[] }) {
  const k = i % 3
  if (k === 0) return <SceneSetup />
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
  const used = Math.round(lit / DOTS * 100)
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
              <div className="ttl-capacity-label"><span>Automation capacity</span><b>{used}%</b></div>
              <div className="ttl-dots" role="img" aria-label={lit + " of " + DOTS + " portfolio capacity units active"}>
                {Array.from({ length: DOTS }, (_, i) => (
                  <i key={i} data-on={i < lit || undefined} style={{ "--wave": ((i % 50) * 3 + Math.floor(i / 50) * 12) + "ms" } as React.CSSProperties} />
                ))}
              </div>
              <p className="ttl-fine">
                {lit} of {DOTS} units in use. {c.excess > 0 ? formatCompact(c.excess) + " above simulated capacity." : "Each dot represents " + formatCompact(limit / DOTS) + " of portfolio capacity."}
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
    const ok = onGetStarted && await settle(() => onGetStarted(email.trim()), 0)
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
              {!onGetStarted ? (
                <div className="ttl-cta-row">
                  <p>Demo only. Pilot requests are currently unavailable.</p>
                  <a className="ttl-btn ttl-btn-glass" href="#resources" onClick={go("#resources")}>View architecture</a>
                </div>
              ) : state === "done" ? (
                <div className="ttl-cta-done" role="status">
                  <span className="ttl-done-ic">
                    <Icon d={I.check} size={16} stroke={2.4} />
                  </span>
                  Pilot request received. Thank you for your interest.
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
                    <button type="submit" aria-busy={state === "sending"} disabled={state === "sending"}>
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
          return (
            <line
              key={i}
              x1={(160 + Math.cos(a) * r1).toFixed(2)}
              y1={(160 + Math.sin(a) * r1).toFixed(2)}
              x2={(160 + Math.cos(a) * 146).toFixed(2)}
              y2={(160 + Math.sin(a) * 146).toFixed(2)}
              stroke="var(--ttl-deep-ink)"
              strokeOpacity={long ? 0.7 : 0.3}
              strokeWidth={long ? 1.6 : 1}
            />
          )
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
  const { reduced, wide } = useLandingMedia()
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
  const [journeyStep,setJourneyStep] = React.useState(0)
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
  const swipeStart = React.useRef<number | null>(null)
  const [cardIndex, setCardIndex] = React.useState(0)

  const mountedStations = React.useMemo(() => {
    const enabled = new Set<string>(mergeHeroAndConsole ? ["architecture-previews"] : ["console-stage", "architecture-previews"])
    if (h || mergeHeroAndConsole) enabled.add("hero-entry")
    if (benefits) { enabled.add("benefits"); enabled.add("journey") }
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
      const anchor = href.slice(1)
      const beat = anchor === "field" ? 1 : anchor === "sentiment" ? 2 : 0
      const id = beat ? "features" : anchor
      if (corridorActive && corridorCtrlRef.current) {
        const rawTargetKey = resolveStationKey(id)
        const targetKey = mergeHeroAndConsole && rawTargetKey === "console-stage" ? "hero-entry" : rawTargetKey
        if (corridorCtrlRef.current.scrollToStation(targetKey, reduced ? "auto" : "smooth", beat)) {
          e.preventDefault()
          if (targetKey === "cta") setCtaSignal((s) => s + 1)
          return
        }
      }
      const el = id === "features" ? root.querySelector<HTMLElement>('[data-feat="' + beat + '"]') :
        id === "top" || id === "" ? root : (root.querySelector('[data-sec="' + id + '"]') as HTMLElement | null)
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

    // Keep the headline accessible as one phrase while its accent settles.
    const intro = gsap.timeline({ defaults: { ease: "power3.out" } })
    const heroWords = q(".ttl-hero-word")
    const heroFades = q(".ttl-hero-fade")
    if (heroWords.length) {
      intro.fromTo(heroWords, { y: 14, autoAlpha: 0.15 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.03, clearProps: "transform,opacity,visibility" })
    }
    const letters = q(".ttl-signal-letter")
    if (letters.length) {
      intro.fromTo(letters, {
        yPercent: (i: number) => [24, -18, 38, -26][i % 4],
        rotation: (i: number) => i % 2 ? 6 : -5,
        opacity: 0.3,
      }, { yPercent: 0, rotation: 0, opacity: 1, duration: .62, stagger: .032,
        ease: "back.out(1.25)", clearProps: "transform,opacity" }, .17)
    }
    if (heroFades.length) {
      intro.fromTo(heroFades, { y: 10, autoAlpha: 0.65 }, { y: 0, autoAlpha: 1, duration: 0.38, stagger: 0.025, clearProps: "transform,opacity,visibility" }, 0.08)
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
        onJourneyStep: setJourneyStep,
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
        const device = one(".ttl-device-wrap .ttl-device")
        if (device)
          gsap.fromTo(
            device,
            { scale: 0.94, opacity: 0.85 },
            { scale: 1, opacity: 1, ease: "none", scrollTrigger: { trigger: one(".ttl-device-wrap"), start: "top 92%", end: "top 40%", scrub: 0.6 } },
          )
        const words = q(".ttl-bword")
        if (words.length && one(".ttl-benefits-text"))
          gsap.fromTo(words, { opacity: 0.64 }, { opacity: 1, stagger: 0.04, ease: "none", scrollTrigger: { trigger: one(".ttl-benefits-text"), start: "top 85%", end: "bottom 50%", scrub: true } })
        if (q(".ttl-stat-rule").length && one(".ttl-stats"))
          gsap.fromTo(q(".ttl-stat-rule"), { scaleX: 0 }, { scaleX: 1, duration: 1, ease: "power3.inOut", stagger: 0.12, scrollTrigger: { trigger: one(".ttl-stats"), start: "top 88%", once: true } })
        const rise = q("[data-ttl-rise]")
        if (rise.length) {
          ScrollTrigger.batch(rise, {
            start: "top 92%",
            once: true,
            onEnter: (els) => gsap.fromTo(els, { y: 12, opacity: .7 }, {
              y: 0, opacity: 1, duration: .48, ease: "power3.out",
              stagger: { amount: .18 }, clearProps: "transform,opacity", overwrite: "auto",
            }),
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
      intro.revert()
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
                          <h1 className="ttl-h1 ttl-h1--merged" aria-label={heroTitle.replaceAll("*", "")}>
                            {markedWords(heroTitle).map((w, i, all) => (
                              <React.Fragment key={i}>
                                <span className="ttl-mask" aria-hidden="true">
                                  <span className="ttl-hero-word">
                                    {w.mark ? <span className="ttl-gold ttl-signal">
                                      {Array.from(w.word).map((letter, index) =>
                                        <span className="ttl-signal-letter" key={index}>{letter}</span>
                                      )}
                                    </span> : w.word}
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
                            <span>Explore</span>
                            <Icon d={I.down} size={13} />
                          </button>
                        </div>
                      </header>

                      <div className="ttl-merged-console-wrap">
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

              {benefits && <RecoveryJourney step={journeyStep} reduced={reduced} pinned={corridorActive}
                select={i=>{setJourneyStep(i);corridorCtrlRef.current?.scrollToStation("journey","auto",i)}} />}

              {/* 04 core pillars */}
              {features && featItems.length ? (
                <section className="ttl-sec ttl-feats ttl-corridor-station" data-sec="features" data-station="pillars">
                  <div className="ttl-station-inner">
                    <div className="ttl-wrap">
                      <div className="ttl-label ttl-feat-label">{features.label ?? "Features"}</div>
                      <div className="ttl-feat-grid">
                        {corridorActive && <div className="ttl-stage-col">
                          <div className="ttl-stage" data-scene={feat % 3}>
                            {featItems.map((_, i) => (
                              <div key={i} className="ttl-stage-layer" inert={feat !== i} data-on={feat === i || undefined} aria-hidden={feat !== i}>
                                <Scene i={i} active={feat === i} reduced={reduced} accounts={accounts} colors={colors} />
                              </div>
                            ))}
                            <div className="ttl-stage-count" aria-hidden="true">
                              <b>{String(feat + 1).padStart(2, "0")}</b> / {String(featItems.length).padStart(2, "0")}
                            </div>
                          </div>
                        </div>}
                        <div className="ttl-feat-copy">
                          <div className="ttl-feat-steps" role="group" aria-label="Core pillars"
                            data-trio={featItems.length === 3 || undefined}>
                            {featItems.length === 3 && (
                              <svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">
                                <path d="M50 33 Q150 -3 250 33" />
                                <path d="M50 33 Q150 -3 250 33" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - feat * 50} />
                              </svg>
                            )}
                            {featItems.map((f, i) => (
                              <button key={f.title} type="button" className="ttl-feat-step"
                                aria-controls={uid + "-pillar-" + i}
                                aria-pressed={feat === i}
                                onKeyDown={event => {
                                  const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
                                  if (!delta) return
                                  event.preventDefault()
                                  const next = (i + featItems.length + delta) % featItems.length
                                  const button = event.currentTarget.parentElement?.querySelectorAll("button")[next]
                                  button?.focus({preventScroll:true})
                                  button?.click()
                                }}
                                onClick={() => {
                                  if (corridorActive) {
                                    // Jump directly so a 1-to-3 click never activates the middle demo.
                                    setFeat(i)
                                    corridorCtrlRef.current?.scrollToStation("pillars", "auto", i)
                                  } else {
                                    document.getElementById(uid + "-pillar-" + i)?.scrollIntoView({
                                      behavior: reduced ? "instant" : "smooth", block: "start",
                                    })
                                  }
                                }}>
                                <b>{String(i + 1).padStart(2, "0")}</b>
                                <span>{featItems.length === 3 ? ["Risk scoring", "Field visits", "Insights"][i] : f.title}</span>
                              </button>
                            ))}
                          </div>
                          <div className="ttl-feat-panels">
                            {featItems.map((f, i) => (
                              <article key={f.title} id={uid + "-pillar-" + i} className="ttl-feat" data-feat={i} data-on={feat === i || undefined} aria-hidden={corridorActive && feat !== i ? true : undefined}>
                                <div className="ttl-feat-inline">
                                  {!corridorActive && <Scene i={i} active={feat === i} reduced={reduced} accounts={accounts} colors={colors} />}
                                </div>
                                <span className="ttl-feat-n">{String(i + 1).padStart(2, "0")}</span>
                                <h3 className="ttl-h3 ttl-feat-title">{f.title}</h3>
                                <p>{f.text}</p>
                              </article>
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
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "1rem" }}>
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
                      <div className="iq-gallery" role="group" aria-label="Architecture card gallery"
                        onKeyDown={e=>{
                          if (!["ArrowLeft","ArrowRight"].includes(e.key)) return
                          e.preventDefault()
                          const next = (cardIndex + (e.key==="ArrowRight"?1:-1) + resItems.length) % resItems.length
                          setCardIndex(next)
                          e.currentTarget.querySelectorAll<HTMLButtonElement>(".iq-picker button")[next]?.focus({preventScroll:true})
                        }}>
                        <div className="iq-picker" role="group" aria-label="Choose architecture card">
                          {resItems.map((item,i)=>
                            <button key={item.title} type="button" aria-pressed={i===cardIndex} onClick={()=>setCardIndex(i)}>
                              <span>{String(i+1).padStart(2,"0")}</span>{item.tag}
                              <Icon d={I.arrow} size={16}/>
                            </button>)}
                        </div>
                        <div className="iq-deck" onTouchStart={e=>{swipeStart.current=e.touches[0].clientX}}
                          onTouchEnd={e=>{
                            const dx=e.changedTouches[0].clientX-(swipeStart.current??e.changedTouches[0].clientX)
                            swipeStart.current=null
                            if(Math.abs(dx)>45) setCardIndex(i=>(i+(dx<0?1:-1)+resItems.length)%resItems.length)
                          }}>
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
                          const offset = i-cardIndex
                          const cardProps = {
                            inert: offset!==0,
                            style: {
                              zIndex:resItems.length-Math.abs(offset),
                              transform:"translate("+Math.sign(offset)*(offset?10+Math.abs(offset)*4:0)+"%,"+Math.abs(offset)*2+"%) rotate("+offset*3+"deg) scale("+(1-Math.abs(offset)*.047)+")",
                            },
                          }
                          return r.href ? (
                            <a {...cardProps} key={r.title} className="ttl-res-card" href={r.href} onClick={go(r.href)}>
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
                            <button {...cardProps} key={r.title} type="button" className="ttl-res-card" onClick={openCardBrief}>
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
                        <span className="ttl-sr-only" aria-live="polite">{resItems[cardIndex]?.title}</span>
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
              <button type="button" className="ttl-brief-close" aria-label="Dismiss" onClick={closeBriefModal}>
                <Icon d={I.close} size={16} />
              </button>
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
              <button type="button" className="ttl-btn ttl-btn-ghost ttl-btn-sm" onClick={closeBriefModal}>
                Close
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  )
}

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

export { Dashboard as HeroPreviewDashboard }
