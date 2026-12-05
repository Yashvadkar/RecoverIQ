# RecoverIQ Landing & Product Portal Separation — Design Specification

**Date:** 2026-12-05  
**Author:** Yashvadkar  
**Project:** RecoverQ / RecoverIQ (Quasar 5.0 PS-001, Team Aether)  
**Remote Supabase Ref (Read-Only Source):** `zbpxsnzyzfcrbgcfwlvk` (`ap-south-1`, PostgreSQL `17.12.0.002`)

---

## 1. Intent & Context

`RecoverQ` currently mixes public product marketing with a live case console (`BackendConfigBar`, `CasesPanel`, `FollowUpsPanel`) mounted inside the hero frame (`height: 650px`) in `src/components/RecoverIQLanding.tsx` and proxying `/api` to Express (`vite.config.ts`). Meanwhile, active backend development has shifted to Supabase Postgres 17 with strict RLS, PII separation, hash-chained auditing, and idempotent intake functions (`intake_overdue_accounts`).

The objective is to separate the public landing site and the operational product portal into independent Credgenics-style apps (`apps/landing` and `apps/portal`), clone the friend's remote Supabase schema locally onto the PC without altering remote Supabase, isolate frontend-backend integration behind clean typed adapters so ongoing partner backend changes merge smoothly, and maintain clean GitHub backups.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Clean Separation (`apps/landing` vs `apps/portal`):**
   - `apps/landing` (`localhost:5173`): Pure marketing showcase preserving `RecoverIQLanding.tsx`'s interactive simulated demo frame, brand palette (`teal` / off-white cream / dark ink), and CTAs (`Case Worklist`, `Request Pilot`, `Staff Login`) linking to `VITE_PORTAL_URL` (`http://localhost:5174` in dev). Zero `/api` proxies, zero `BackendConfigBar`, zero Supabase credentials.
   - `apps/portal` (`localhost:5174`): Dedicated full-viewport SaaS product workspace supporting all 4 authenticated staff roles (`agent`, `l2_manager`, `l1_manager`, `executive`) plus public tokenized `/pay/:caseId` borrower self-cure views.
2. **Exact Schema Parity with Friend's Supabase Project (`zbpxsnzyzfcrbgcfwlvk`):**
   - Clone all 4 applied migrations (`20261205030830_schema`, `20261205031010_rls`, `20261205034251_grants_service_role`, `20261205044902_intake`) + generated TypeScript `Database` types (`shared/database.types.ts`) locally into `RecoverQ/supabase/`.
   - Build a local seed dataset (`supabase/seed.sql`) using the 3 existing `regions` and 6 `branches` plus 4 deterministic dev role accounts (`agent`, `l2_manager`, `l1_manager`, `executive`) and realistic overdue cases.
3. **17-Point PS-001 Coverage in `apps/portal`:**
   - **Intake & Risk Queue:** Case deduplication (`cases.account_id` unique), risk score + explainable `reasons` JSON, channel track (`field` vs `digital`), DPD bucket (`0-30`, `31-60`, `61-90`, `90+`), pin-code/workload agent assignment UI (`agent_profiles`).
   - **Field Agent Workspace (`agent`):** Prioritized mobile-first worklist, real `navigator.geolocation` GPS check-in writing client-generated UUIDs to `visits` (idempotent offline queue in IndexedDB scoped by `user_id`), typed + Web Speech API (`en-IN`, `hi-IN`, `mr-IN`, `ta-IN`) borrower note capture into `borrower_notes` with sentiment (`-1`, `0`, `1`).
   - **Digital Self-Cure & Payments:** Quiet-hours & frequency-cap display backed by `public.config` (`quiet_hours`, `nudge_caps`), `nudges` status log, `promises_to_pay` & `disputes` creation, `/pay/:caseId?t=<token>` self-cure checkout preview, and gateway-confirmed receipt guard matching trigger `private.guard_paid_closed()`.
   - **Management & Executive Governance (`l2_manager`, `l1_manager`, `executive`):** Role-strict PII views (`borrower_pii` accessible only for `agent`/`l2_manager`; `case_overview` with `security_invoker = true` for `l1_manager`/`executive`), City & State Repayment Sentiment aggregation, non-fabricated agent leaderboard (`agent_profiles.recovery_score`), `weight_proposals` approval workflow, `config` rules viewer/editor (`default_missed_emis` auto-recomputing `is_default`), and hash-chained `audit_log` explorer (`executive` only).
4. **Partner-Proof Adapter Layer:** Isolate all queries, RPCs, and future Edge Functions behind `apps/portal/src/services/adapters/` typed cleanly against `Database` so new partner Edge Functions replace stub methods without UI rewrites.

### Non-Goals & Anti-Goals
- **NEVER mutate remote Supabase project `zbpxsnzyzfcrbgcfwlvk`** (strictly read-only access for cloning migrations/types).
- **NEVER expose `service_role` keys or fake RLS in the browser.**
- **NEVER commit `.env*` secrets, GitHub PATs, `.zip`, `.mp4`, or `node_modules` to Git.**
- **DO NOT mix legacy `backend/RecoverIQ_fix_batch1/` Express contracts** (`recovery_cases`, uppercase `AGENT`) into new `apps/portal` state/types.

---

## 3. Architecture & Technical Choices

### 3.1 Approaches Weighed
1. **Full Compiled Workspace (`packages/theme`, `packages/supabase-types`)** — Rejected as premature overhead (`tsc -b` composite references and Windows symlink friction for only 2 consumer apps).
2. **Single SPA Route Split (`/`, `/portal/*`)** — Rejected per user request for Credgenics-style site/app isolation (`apps/landing` vs `apps/portal`).
3. **Lean Dual-App Repository (`apps/landing`, `apps/portal`, `shared/`, `supabase/`) — SELECTED:**
   - Root `package.json` orchestrates dev/build/test scripts (`dev:landing`, `dev:portal`, `test:db`) without workspace package compilation overhead.
   - Vite `resolve.alias` maps `@shared` -> `../../shared/` cleanly:
     - `shared/tokens.css`: Semantic CSS custom properties extracted from `RecoverIQLanding.tsx` (`PALETTES.teal`: `--rq-page`, `--rq-paper`, `--rq-ink`, `--rq-deep`, `--rq-gold`, `--rq-accent`, `--rq-good`, `--rq-warn`, `--rq-bad`, typography scale, tabular numbers).
     - `shared/database.types.ts`: Official Supabase generated `Database` types (`__InternalSupabase.PostgrestVersion = "17.1"`).
   - Legacy `backend/RecoverIQ_fix_batch1/` remains archived in `backend/legacy-express-fix-batch1/` (or intact in its directory, unreferenced by `apps/landing` or `apps/portal`).

### 3.2 Product App Stack (`apps/portal`) — Grounded in Context7 & Modern Web Guidance
- **Routing (`react-router` Data Mode):** `createBrowserRouter` + `<RouterProvider />` (verified via Context7 `/remix-run/react-router`):
  - `/login`: Email/password sign-in + dev-only (`import.meta.env.DEV && VITE_ENABLE_DEMO_SWITCHER === 'true'`) 1-click Demo Role Switcher executing real `supabase.auth.signInWithPassword(...)`.
  - `/`: Role-redirect into role landing route (`/worklist`, `/branch`, `/region`, `/governance`).
  - `/worklist` (`agent`, `l2_manager`): Case queue, pin-code/DPD filters, master-detail drawer, GPS visit check-in, Speech-to-Text `borrower_notes`, PTP/Dispute actions, offline IndexedDB outbox synced per `user_id`.
  - `/branch` (`l2_manager`): Agent assignment & workload view, broken PTP escalations, nudge log (`quiet_hours` + `nudge_caps` enforcement indicator).
  - `/region` (`l1_manager`, `executive`): **City & State Sentiment View** (computed from `borrower_notes.sentiment` joined with `borrowers.city`/`state`), regional roll-rates, `weight_proposals` review.
  - `/governance` (`executive`): `config` threshold editor (`default_missed_emis`, `field_risk_threshold`, `quiet_hours`, `nudge_caps`), immutable hash-chained `audit_log` explorer.
  - `/pay/:caseId`: Public self-cure checkout landing (`?t=<signed_token>`), backed by `PayLinkAdapter` (`supabase/functions/paylink/` contract + local demo simulation until Edge Function deploys).
- **Supabase Client (`@supabase/supabase-js` v2):**
  - Typed `createClient<Database>(url, publishableKey)` using official `Database` generic + `supabase.auth.onAuthStateChange` + `postgres_changes` subscriptions on `cases`, `payments`, and `visits` (matches `alter publication supabase_realtime add table public.cases, public.payments, public.visits` in friend's `rls` migration!).
- **UI & Accessibility Contract (`modern-web-guidance`):**
  - **Tables (`responsive-table`):** Semantic `<table>`/`<thead>`/`<tbody>`/`<th>` wrapped in `role="region" tabindex="0"` with `@container (width < 600px)` mobile card reflow and `position: sticky` headers.
  - **Modals & Drawers (`dialog`):** Native `<dialog>` with `showModal()`, `overscroll-behavior: contain` on `dialog:modal` & `dialog::backdrop`, zero redundant `role="dialog"`, resetting `dialog.returnValue = ''` on close.
  - **Forms (`forms`):** Semantic `<form>` / `<search>`, `<label for>`, `inputmode="numeric"` for pin codes/amounts (no `type="number"` for pin codes), `:user-invalid` + blur validation + `KeyboardEvent.isComposing` guard.
  - **Navigation (`navbar`):** Single semantic `<nav>` landmark with `aria-current="page"` and accessible `<button aria-expanded>` disclosures.

### 3.3 Security & RLS Boundaries
- `borrower_pii` and `loan_accounts` are queried **only** when active profile role is `agent` or `l2_manager`; `l1_manager` and `executive` query `case_overview` (`security_invoker = true`) and masked `borrowers` columns.
- Switching demo role signs out cleanly, clears React state & query cache, and isolates IndexedDB offline visit queues by `rq_offline_visits:<user_id>`.
- Writes permitted directly to `authenticated` clients (`visits`, `borrower_notes`, `promises_to_pay`, `disputes`) execute straight through Supabase RLS; `service_role`-only writes (`intake_overdue_accounts`, case assignment/status updates, `payments`/`payment_events`, `nudges`, `weight_proposals` approvals, `config` updates) go through clean `EdgeFunctionAdapter` interfaces with explicit local-clone dev stubs where Edge Functions do not yet exist.

---

## 4. Verification Strategy & Current External Blockers

1. **Live Local Supabase Clone (Docker Desktop `29.10.1` Running + Supabase CLI `3.5.0` Ready):**
   - Initialize & export the 4 partner migrations (`20261205030830_schema`, `20261205031010_rls`, `20261205034251_grants_service_role`, `20261205044902_intake`) into `RecoverQ/supabase/migrations/` (never mutating remote `zbpxsnzyzfcrbgcfwlvk`).
   - Run `supabase start` & `supabase db reset` locally against Docker Desktop + `supabase/seed.sql` (containing 4 Auth role users matching `public.profiles`, the 3 regions, 6 branches, and sample multi-state cases/visits/notes/payments/audit rows).
   - Optionally pair fast Vitest RLS/trigger tests via `@electric-sql/pglite` or local Supabase REST/PG connection (`http://127.0.0.1:54321`) to prove `anon` denial, `borrower_pii` exclusion for `l1_manager`/`executive`, `guard_paid_closed()` trigger rejection, `recompute_default_flags()`, and SHA-256 `audit_log` chain append behavior.
2. **Frontend Build & Browser Verification:**
   - `apps/landing`: `tsc -b && vite build`, verify zero `/api` proxy / `BackendConfigBar` / console leakage, plus Playwright verification that the footer wordmark reaches `yPercent: 0` cleanly without horizontal half-clipping.
   - `apps/portal`: `tsc -b && vite build`, Chromium Playwright verification of all 4 role views, PII masking boundaries, form accessibility, GPS/STT intake flow, and offline IndexedDB visit replay.

### Remaining External Blocker Requiring User Action
- **GitHub Backup Push:** Initial commit `519e086` is committed locally on `main` (`.gitignore` excludes `.zip`, `.mp4`, `node_modules`, `dist`, `.env*`), and `git -c http.sslBackend=openssl` reached GitHub cleanly, **but `POST /user/repos` returned HTTP 403** because the fine-grained PAT lacks `Administration: Read and write` (`administration=write; repository_creation=write`). Once an empty private repo named `Yashvadkar/RecoverQ` exists on GitHub, `git push -u origin main` will succeed immediately. *(Docker Desktop `29.10.1` and Supabase CLI `3.5.0` are verified installed and working locally.)*

---

## 5. Visual References, Landing Enhancements & Psychological Design Architecture

Locked visual system documented in `DESIGN.md` (`PALETTES.teal` obsidian-teal `#0c2f35` + warm paper `#f5f4ee` + editorial hairline contrast).

### 5.1 Inspiration Mapping (`getlayers.ai` + Curated SaaS Showcases)

| Inspiration Source | Mechanism / Pattern Adopted | Application in `RecoverQ` (`apps/landing` & `apps/portal`) |
| :--- | :--- | :--- |
| **`getlayers.ai/layer/relay`** | Continuous spine of light + tilting hero glass frame + live interactive drag meter | Vertical "One Shared Case Record" telemetry spine connecting landing sections; interactive **Risk & Escalation Drag Slider** in hero mockup letting judges adjust DPD & Missed EMIs live to see threshold (`config.field_risk_threshold = 60` & `default_missed_emis = 3`) re-route cases between `digital` and `field` (`apps/landing`). |
| **`getlayers.ai/layer/kelder`** | Deep treasury bento + pulsing halftone dot field + silk connector lines | Subtle halftone India-corridor pulse background behind the **State & City Sentiment** preview (`apps/landing` + `apps/portal` `/region`), keeping high contrast on `#0c2f35` cards. |
| **`getlayers.ai/layer/calder-venn`** | Monogram seal + legal case reel + stamped dispatch card | Cryptographic **"Gateway-Confirmed Receipt Seal"** (`private.guard_paid_closed`) and **"Hash-Chained Audit Proof"** (`prev_hash -> row_hash`) micro-interactions (`apps/landing` & `apps/portal` `/governance`). |
| **`getlayers.ai/layer/artefakt`** | Cursor-lit coordinate lattice + cipher decode label reveal | Subtle coordinate lattice highlight on security/compliance cards and hash-string decode reveal on audit entries (`apps/portal` `/governance`). |
| **`getlayers.ai/layer/northwall` & `house`** | Gauge intro, sticky process stepper, curtain-reveal rising footer wordmark | Sticky 5-stage audit flow (`Intake -> Risk Score -> Route -> Resolve -> Immutable Audit`) and fixed `House`-style footer reveal ensuring `RecoverIQ` wordmark renders 100% unclipped. |
| **`Refero` / `BentoGrids` / `Saaspo` / `Dark.design`** | Master-detail SaaS shell, tabular-numeric bento cards, dark obsidian navigation rail | `apps/portal` uses an obsidian-teal left navigation rail (`#0c2f35`) with warm paper operational surfaces (`#f5f4ee`/`#ffffff`), sticky-header semantic tables, and single-screen bento KPIs with zero marketing chrome. |

### 5.2 Scientific Literature-Backed Psychological Principles

Grounded in retrieved OpenAlex (`W2116146325`, `W1967039550`) and PubMed (`PMID 35812230`, `PMID 41417472`, `PMID 38075016`, `PMID 21077562`) findings plus `Agency Agents` Behavioral Nudge Engine (`product-behavioral-nudge-engine.md`), `UI Designer`, `UX Architect`, and `Visual Storyteller`:

1. **Perceptual Processing Fluency -> Perceived Trust (`Reber et al., 2004`, `doi:10.1207/s15327957pspr0804_3`):** Calm spacing, strict 3-level hierarchy, and crisp figure-ground contrast increase evaluator confidence in platform safety within the first 5 seconds on both landing and portal login screens.
2. **Spatial Adjacency & Low Morphological Complexity in XAI (`Karran et al., 2022`, `PMID 35812230`):** Risk scores (`risk_scores.score`) never appear in isolation—plain-English factor weights (`reasons` JSON) sit directly adjacent to the score badge so judges and agents verify *why* a case was prioritized without hunting through sub-tabs.
3. **3-Stage Trust Journey & Anti-Automation-Bias (`Kelly et al., 2025`, `PMID 41417472`; `Parasuraman & Manzey, 2010`, `PMID 21077562`):** Surface AI sense-making alongside explicit guardrails (`quiet_hours`, `nudge_caps`) and human-reviewed `weight_proposals` approvals so managers calibrate reliance instead of blindly rubber-stamping automated scores.
4. **Dignity-First Choice Architecture & Stress-Aware Gist Framing (`Johnson et al., 2012`, `doi:10.1007/s11002-012-9186-1`; `Klatt, 2024`, `PMID 38075016`):** On `/pay/:caseId`, eliminate intimidating jargon; show the plain overdue gist and structure strictly 3 calm resolution paths (*Pay Overdue Now*, *Lock Promise-to-Pay Date*, *Submit Hardship Reason*) paired with a Behavioral Nudge micro-sprint card in the `agent` worklist ("Next 3 Priority Cases" rather than an overwhelming dump of 60 cases).

