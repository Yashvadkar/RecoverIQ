# RecoverIQ Monorepo Split, Local Supabase Clone & Product Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split `RecoverQ` into an independent marketing site (`apps/landing` with `getlayers.ai`-inspired interactive motion & fixed footer wordmark) and an operational collections SaaS product (`apps/portal` covering all 4 Supabase roles + `/pay/:caseId`), backed by a local Docker/Supabase clone of the remote Postgres 17.12 project (`zbpxsnzyzfcrbgcfwlvk`) while keeping remote Supabase strictly unmodified.

**Architecture:** Lean dual-app structure (`apps/landing` on `:5173`, `apps/portal` on `:5174`, `shared/tokens.css`, `shared/database.types.ts`, and `supabase/`) orchestrated from root `package.json` without `packages/*` TypeScript project-reference overhead. `apps/portal` connects to local Supabase (`127.0.0.1:54321`) via `@supabase/supabase-js` `Database`-typed queries for authenticated operations (`cases`, `case_overview`, `visits`, `borrower_notes`, `promises_to_pay`, `disputes`, `config`, `audit_log`), and isolates future partner server endpoints (`paylink`, `intake`, `nudges`, `weight_proposals` mutations) behind swappable `services/adapters/*` contracts plus local Edge Function stubs. Legacy `backend/RecoverIQ_fix_batch1/` remains untouched in its directory for reference only.

**Tech Stack:** Vite 6, React 19, TypeScript 5.7, `react-router` (v7 Data Mode), `@supabase/supabase-js` v2, GSAP 3.12 (`ScrollTrigger`), Vitest, Docker Desktop 29.10.1, Supabase CLI 3.5.0, Playwright.

**Spec & Design Lockfile:**
- `docs/superpowers/specs/2026-12-05-recoveriq-product-split-design.md`
- `DESIGN.md`

## Global Constraints

- **Remote Supabase Immutability:** NEVER run `apply_migration`, mutating `execute_sql`, `supabase db push`, or write queries against remote Supabase project `zbpxsnzyzfcrbgcfwlvk`; run migrations and seeds ONLY against local Docker Supabase (`127.0.0.1:54321`).
- **Design Lockfile & Palette:** Preserve `PALETTES.teal` from `DESIGN.md` (`#f5f4ee` page, `#ffffff` paper, `#10292d` ink, `#0c2f35` deep, `#0f3238` accent, `#236645` good, `#a8642e` warn, `#b43c32` bad) and enforce `font-variant-numeric: tabular-nums` on all financial/DPD values.
- **No Secret Exposure:** Never place `SUPABASE_SERVICE_ROLE_KEY` or GitHub PATs inside `.git/config`, tracked files, or `VITE_*` variables.
- **Role PII Boundary:** `borrower_pii` and `loan_accounts` may ONLY be queried when active `profiles.role` is `'agent'` or `'l2_manager'`; `'l1_manager'` and `'executive'` use `case_overview` (`security_invoker = true`) and masked `borrowers` fields.
- **Modern Web Guidance Primitives:** Use native `<dialog>` with `showModal()` and `overscroll-behavior: contain`, semantic `<search><form>` with `:user-invalid` validation and `inputmode="numeric"` for pin codes, semantic `<nav>` with `aria-current="page"`, and `@container (width < 600px)` responsive `<table>` grids.

## Review Focus

1. **Cross-user cache/queue leak on Demo Role Switch:** Switching between local seeded Auth sessions must call `supabase.auth.signOut()`, clear in-memory/React case & PII state completely, and namespace IndexedDB offline visit queues by `rq_offline_visits:<user_id>` so Agent visits never replay under a Manager/Executive JWT.
2. **`borrower_pii` privilege leak for `l1_manager` / `executive`:** Ensure `CasesAdapter` never selects `borrower_pii` or `loan_accounts` when role is `'l1_manager'` or `'executive'`, and verify local Postgres RLS rejects direct REST fetches anyway.
3. **`guard_paid_closed` trigger violation on Payment Demo:** Direct updates to `cases.status = 'paid'` without a confirmed row in `payments` raise SQLSTATE `23514`; `PayLinkAdapter` must confirm payment via `payments` (`status = 'confirmed'`) + idempotent `payment_events` (`gateway_event_id`) before transitioning case status.
4. **Offline `visits` idempotency retry:** Field agent offline check-ins generate client-side UUIDs (`crypto.randomUUID()`) stored in IndexedDB and insert with upsert/conflict handling (`ignoreDuplicates: true` on `id`) so unstable rural reconnects cannot duplicate check-ins.
5. **Landing Page Footer & Proxy Decoupling:** Verify `apps/landing` contains zero `/api` proxy routes, zero `BackendConfigBar`, zero Supabase client code, and passes Playwright full-scroll bounding-box check on `.ttl-bigmark span` (fixing the clipped wordmark bug).

---

### Task 1: Isolate Workspace & GitHub Baseline Checkpoint (`using-git-worktrees`)

**Files:**
- Verify: `.gitignore` (`main` baseline `519e086`)
- Create worktree: `.worktrees/product-split` on branch `feat/product-split`

**Interfaces:**
- Uses repo-local `.worktrees/product-split` (already gitignored in `.gitignore`).

- [ ] **Step 1: Verify GitHub remote availability (if user created `Yashvadkar/RecoverQ`, push `main` baseline)**

Run:
```powershell
git -C C:\Users\YASH\AIGaming\RecoverQ -c http.sslBackend=openssl ls-remote origin
```
Expected: If repo created, returns commit `519e086` after pushing `main`; if still missing, proceed locally in worktree and push as soon as repo is created.

- [ ] **Step 2: Create isolated worktree `.worktrees/product-split`**

Run:
```powershell
Set-Location C:\Users\YASH\AIGaming\RecoverQ
git worktree add .worktrees\product-split -b feat/product-split
Set-Location .worktrees\product-split
npm install
```
Expected: Worktree checked out at `.worktrees/product-split` on `feat/product-split`; `git rev-parse --git-dir` differs from `git rev-parse --git-common-dir`.

---

### Task 2: Clone Friend's Supabase Migrations & Types Locally + Boot Local Docker Stack

**Files:**
- Create: `supabase/config.toml`
- Create: `supabase/migrations/20261205030830_schema.sql`
- Create: `supabase/migrations/20261205031010_rls.sql`
- Create: `supabase/migrations/20261205034251_grants_service_role.sql`
- Create: `supabase/migrations/20261205044902_intake.sql`
- Create: `supabase/seed.sql`
- Create: `shared/database.types.ts`
- Create: `supabase/functions/paylink/index.ts` (local contract stub implementing signed-token summary & idempotent payment settlement)
- Test: `tests/db/supabase_rls_triggers.test.ts`

**Interfaces:**
- Seeded local test users (`auth.users` + `public.profiles` + `agent_profiles` matching remote UUID patterns for 3 regions / 6 branches):
  - `agent@recoveriq.local` (`role = 'agent'`, branch Pune - Shivajinagar)
  - `l2@recoveriq.local` (`role = 'l2_manager'`, branch Pune - Shivajinagar)
  - `l1@recoveriq.local` (`role = 'l1_manager'`, region Maharashtra)
  - `exec@recoveriq.local` (`role = 'executive'`)
- Exports in `shared/database.types.ts`: exact `Database` type (`public.Tables`, `public.Views.case_overview`, `public.Enums`, `Constants`).

- [ ] **Step 1: Scaffold `supabase/` from exact read-only statements already fetched from `zbpxsnzyzfcrbgcfwlvk`**

Run `C:\Users\YASH\node_modules\.bin\supabase.cmd init` inside worktree, write the 4 verbatim migration `.sql` files from remote `supabase_migrations.schema_migrations`, and write `supabase/seed.sql` seeding the 3 remote regions, 6 remote branches, 4 role auth users + profiles, 12 overdue cases across Maharashtra/Gujarat/Karnataka via `public.intake_overdue_accounts`, sample visits, multilingual borrower notes (with `-1`/`0`/`1` sentiment), PTPs, disputes, and `weight_proposals`.

- [ ] **Step 2: Write failing integration test verifying local Supabase RLS, `borrower_pii`, `guard_paid_closed`, and SHA-256 `audit_log`**

Create `tests/db/supabase_rls_triggers.test.ts` testing:
1. `test_anon_cannot_select_cases_or_borrowers`
2. `test_executive_and_l1_denied_borrower_pii_but_allowed_case_overview`
3. `test_agent_sees_only_assigned_cases_and_inserts_idempotent_visit`
4. `test_guard_paid_closed_rejects_paid_without_confirmed_payment_and_passes_after_confirm`
5. `test_config_default_missed_emis_recomputes_is_default_and_appends_hash_chained_audit_log`

- [ ] **Step 3: Run test to verify failure before starting local Supabase**

Run: `npx vitest run tests/db/supabase_rls_triggers.test.ts`
Expected: FAIL because local Supabase Postgres container (`127.0.0.1:54321`) is not booted yet.

- [ ] **Step 4: Boot Docker Desktop local Supabase stack and apply local migrations + seed**

Run:
```powershell
C:\Users\YASH\node_modules\.bin\supabase.cmd start
C:\Users\YASH\node_modules\.bin\supabase.cmd db reset
```
Expected: Local API (`http://127.0.0.1:54321`), Studio (`http://127.0.0.1:54323`), and Postgres (`54322`) healthy with zero migration errors.

- [ ] **Step 5: Run DB verification suite & commit**

Run: `npx vitest run tests/db/supabase_rls_triggers.test.ts`
Expected: 5/5 PASS. Commit `chore: clone remote supabase schema locally and verify RLS/triggers`.

---

### Task 3: Extract Shared Design System (`shared/tokens.css`) & Build Lean Dual-App Structure

**Files:**
- Create: `shared/tokens.css`
- Create: `apps/landing/package.json`, `apps/landing/vite.config.ts`, `apps/landing/index.html`, `apps/landing/tsconfig.json`, `apps/landing/src/main.tsx`, `apps/landing/src/App.tsx`, `apps/landing/src/components/RecoverIQLanding.tsx`
- Create: `apps/portal/package.json`, `apps/portal/vite.config.ts`, `apps/portal/index.html`, `apps/portal/tsconfig.json`, `apps/portal/src/main.tsx`
- Modify: root `package.json` (orchestration scripts `dev`, `dev:landing`, `dev:portal`, `build:all`, `test`)

**Interfaces:**
- Root Vite ports: `apps/landing` on `5173` (`strictPort: true`), `apps/portal` on `5174` (`strictPort: true`).
- `@shared` alias resolving cleanly in both Vite configs and TS paths to `../../shared`.
- `apps/landing` env contract: `.env.example` with `VITE_PORTAL_URL=http://localhost:5174` (zero `/api` proxy, zero `VITE_SUPABASE_*` keys).
- `apps/portal` env contract: `.env.example` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ENABLE_DEMO_SWITCHER=true`, `VITE_LANDING_URL=http://localhost:5173`.

- [ ] **Step 1: Write `shared/tokens.css` from `DESIGN.md` and `PALETTES.teal` + utility classes (`.rq-tabular`, focus rings, `@container` table primitives)**
- [ ] **Step 2: Configure root `package.json` scripts and Vite/TS configs for `apps/landing` and `apps/portal`**
- [ ] **Step 3: Verify `tsc -b` across both apps passes cleanly**

Run: `npm run typecheck:all`
Expected: PASS with 0 errors. Commit `chore: scaffold apps/landing, apps/portal, and shared tokens`.

---

### Task 4: Decouple & Visually Upgrade `apps/landing` (`getlayers.ai` Enhancements + Clip-Free Footer)

**Files:**
- Modify: `apps/landing/src/components/RecoverIQLanding.tsx`
- Modify: `apps/landing/src/App.tsx`
- Create: `apps/landing/src/components/EscalationMeterSection.tsx` (Relay-inspired interactive DPD/Missed-EMI drag simulator showing live threshold routing without backend calls)
- Create: `apps/landing/src/components/AuditLatticePreview.tsx` (Artefakt + Calder Venn hash-seal visual card)
- Test: `tests/landing/landing_isolation.test.tsx` (Vitest) + Playwright geometry verification

**Interfaces:**
- Remove `RecoverCasesConsole` imports (`BackendConfigBar`, `CasesPanel`, `FollowUpsPanel`) and `recoveryCasesApi` completely from `apps/landing`.
- Nav CTAs (`Staff Login` -> `${portalUrl}/login`, `Request Pilot` / `Borrower Pay Demo` -> `${portalUrl}/pay/demo`) point cleanly to `apps/portal`.
- Export static showcase `HeroPreviewDashboard` + interactive `EscalationMeterSection` + `HalftoneSentimentCard` (Kelder-inspired) + `AuditLatticePreview` (Artefakt/Calder Venn hash decode) + fixed `.ttl-bigmark` (`end: "bottom bottom"` so footer wordmark never clips).

- [ ] **Step 1: Write failing isolation & behavior test `tests/landing/landing_isolation.test.tsx`**
  - Assert `apps/landing` source files contain zero imports from `recoveryCasesApi` or `RecoverCasesConsole`, zero `/api/v1` strings, render CTAs linking to `VITE_PORTAL_URL`, and `EscalationMeterSection` switches channel from `digital` (`risk < 60`) to `field` (`risk >= 60`) cleanly when slider changes.
- [ ] **Step 2: Run test to verify failure** -> `npx vitest run tests/landing/landing_isolation.test.tsx` -> FAIL.
- [ ] **Step 3: Refactor `RecoverIQLanding.tsx` & `App.tsx`, extract CSS tokens to `shared/tokens.css` + scoped landing styles, add `EscalationMeterSection` (`Relay`) & `AuditLatticePreview` (`Artefakt`/`Calder Venn`), and fix `.ttl-bigmark` ScrollTrigger end bounds (`House`)**
- [ ] **Step 4: Run Vitest + build + commit**
  - Run: `npx vitest run tests/landing/landing_isolation.test.tsx && npm run build:landing`
  - Expected: PASS cleanly. Commit `feat(landing): decouple backend, add Relay/Kelder/Calder-Venn showcases, fix footer clip`.

---

### Task 5: Build Partner-Proof Supabase & Adapter Layer (`apps/portal/src/services/`)

**Files:**
- Create: `apps/portal/src/lib/supabase.ts`
- Create: `apps/portal/src/services/adapters/types.ts`
- Create: `apps/portal/src/services/adapters/authAdapter.ts`
- Create: `apps/portal/src/services/adapters/casesAdapter.ts`
- Create: `apps/portal/src/services/adapters/fieldAdapter.ts`
- Create: `apps/portal/src/services/adapters/governanceAdapter.ts`
- Create: `apps/portal/src/services/adapters/paylinkAdapter.ts`
- Create: `apps/portal/src/services/offline/visitOutbox.ts` (IndexedDB queue namespaced by `user_id` with idempotent client UUIDs)
- Test: `tests/portal/adapters.test.ts`

**Interfaces:**
```ts
export type AppRole = Database["public"]["Enums"]["user_role"]; // "agent" | "l2_manager" | "l1_manager" | "executive"

export interface AuthAdapter {
  getSessionProfile(): Promise<AuthenticatedStaff | null>;
  signInWithPassword(email: string, password: string): Promise<AuthenticatedStaff>;
  signInDemoRole(role: AppRole): Promise<AuthenticatedStaff>; // throws outside DEV / without flag
  signOut(): Promise<void>;
}

export interface CasesAdapter {
  listCases(role: AppRole, filters?: CaseFilter): Promise<CaseSummaryRow[]>;
  getCaseDetail(caseId: string, role: AppRole): Promise<CaseDetailBundle>; // fetches borrower_pii ONLY for agent/l2_manager
  subscribeCaseChanges(onChange: () => void): () => void;
}

export interface FieldAdapter {
  recordVisitCheckIn(input: VisitCheckInInput, userId: string): Promise<VisitSyncResult>;
  syncOfflineVisits(userId: string): Promise<number>;
  addBorrowerNote(input: BorrowerNoteInput, userId: string): Promise<void>;
  createPromiseToPay(input: PtpInput, userId: string): Promise<void>;
  raiseDispute(input: DisputeInput, userId: string): Promise<void>;
}

export interface PayLinkAdapter {
  fetchPublicCaseSummary(caseId: string, token: string): Promise<PublicPaySummary>;
  submitDemoPaymentConfirmation(caseId: string, token: string, amount: number, method: string): Promise<PaymentReceipt>;
}
```

- [ ] **Step 1: Write failing unit/contract tests (`tests/portal/adapters.test.ts`)**
  - Test `getCaseDetail` does NOT issue a `borrower_pii` or `loan_accounts` query when `role === 'executive'` or `'l1_manager'`.
  - Test `visitOutbox` namespaces IndexedDB stores by `user_id` (`rq_offline_visits:<user_id>`) and deduplicates by client-generated UUID on retry.
  - Test `signInDemoRole` rejects when `VITE_ENABLE_DEMO_SWITCHER !== 'true'`.
- [ ] **Step 2: Run test to verify failure** -> `npx vitest run tests/portal/adapters.test.ts` -> FAIL.
- [ ] **Step 3: Implement `supabase.ts`, typed adapters, and `visitOutbox.ts` cleanly**
- [ ] **Step 4: Verify tests pass & commit** -> `npx vitest run tests/portal/adapters.test.ts` -> PASS. Commit `feat(portal): add typed Supabase adapters, PII role guards, and IndexedDB visit outbox`.

---

### Task 6: Build `apps/portal` Shell, Auth Screen, Role Routing & Modern-Web Accessibility (`react-router`)

**Files:**
- Create: `apps/portal/src/router.tsx` (`createBrowserRouter` Data Mode)
- Create: `apps/portal/src/context/AuthContext.tsx` (reacts to `supabase.auth.onAuthStateChange`, resets caches cleanly on switch)
- Create: `apps/portal/src/components/PortalShell.tsx` (`#0c2f35` obsidian navigation rail, single `<nav>` with `aria-current="page"`, mobile drawer, Realtime live indicator badge, role pill)
- Create: `apps/portal/src/pages/LoginPage.tsx` (accessible sign-in form + local-dev 4-role quick-switch cards)
- Create: `apps/portal/src/styles/portal.css` (imports `@shared/tokens.css`, `@container` responsive tables, native `dialog:modal` overscroll rules, `:user-invalid` validation styles)
- Test: `tests/portal/auth_routing.test.tsx`

**Interfaces:**
- Protected route loaders check session; unauthenticated access to `/worklist`, `/branch`, `/region`, `/governance` redirects cleanly to `/login`. Role guard ensures an `agent` navigating directly to `/governance` sees clear access boundary notice / redirects to `/worklist`.

- [ ] **Step 1: Write failing route/role guard test `tests/portal/auth_routing.test.tsx`**
- [ ] **Step 2: Run test -> FAIL**
- [ ] **Step 3: Implement `PortalShell.tsx`, `AuthContext.tsx`, `LoginPage.tsx`, `portal.css`, and `router.tsx`**
- [ ] **Step 4: Run tests & commit** -> `npx vitest run tests/portal/auth_routing.test.tsx`. Commit `feat(portal): add AuthContext, role-protected router, and Bento/SaaS shell`.

---

### Task 7: Build Operational Agent & L2 Manager Surfaces (`/worklist` & `/branch`) with Behavioral & XAI Ergonomics

**Files:**
- Create: `apps/portal/src/pages/WorklistPage.tsx`
- Create: `apps/portal/src/components/CaseInspectorDrawer.tsx` (adjacent Risk Score + `reasons` chips per `PMID 35812230`, timeline `case_events`, `borrower_pii` conditional display, compliance rail showing `quiet_hours` + `nudge_caps`)
- Create: `apps/portal/src/components/VoiceNoteForm.tsx` (Web Speech API `SpeechRecognition` for `en-IN`, `hi-IN`, `mr-IN`, `ta-IN` with graceful typed fallback, auto sentiment tag `-1`/`0`/`1`, `KeyboardEvent.isComposing` guard)
- Create: `apps/portal/src/components/GpsVisitDialog.tsx` (native `<dialog>` `showModal()`, `navigator.geolocation` capture + offline IndexedDB fallback badge)
- Create: `apps/portal/src/pages/BranchManagerPage.tsx` (agent workload/pin-code table `@container` responsive, broken PTP escalation alerts, disputes routing, `nudges` status log)
- Test: `tests/portal/worklist_branch.test.tsx`

**Interfaces:**
- Behavioral micro-sprint widget (`WorklistPage`): highlights top 3 highest-priority cases first (Behavioral Nudge Engine cognitive-load reduction) while keeping full sortable/searchable `<search>` queue below.

- [ ] **Step 1: Write failing tests for adjacent risk reasons rendering, GPS offline fallback queueing, Speech-to-Text fallback typing, and `l2_manager` branch controls**
- [ ] **Step 2: Run tests -> FAIL**
- [ ] **Step 3: Implement `WorklistPage.tsx`, `CaseInspectorDrawer.tsx`, `VoiceNoteForm.tsx`, `GpsVisitDialog.tsx`, and `BranchManagerPage.tsx`**
- [ ] **Step 4: Run tests & commit** -> `npx vitest run tests/portal/worklist_branch.test.tsx`. Commit `feat(portal): implement agent worklist, GPS/STT intake, and L2 branch management`.

---

### Task 8: Build L1 Manager Regional Sentiment (`/region`), Executive Governance (`/governance`) & Public Borrower `/pay/:caseId`

**Files:**
- Create: `apps/portal/src/pages/RegionSentimentPage.tsx` (City & State Sentiment heatmap/cards computed from `borrower_notes.sentiment` + masked cases, non-fabricated `agent_profiles.recovery_score` leaderboard, `weight_proposals` "for vs against" human-in-the-loop review cards per `PMID 41417472` & `PMID 21077562`)
- Create: `apps/portal/src/pages/GovernancePage.tsx` (editable `config` rules card via service/stub adapter: `default_missed_emis`, `field_risk_threshold`, `quiet_hours`, `nudge_caps`; `Artefakt`-inspired hash-chained `audit_log` explorer verifying chronological `prev_hash -> row_hash` links cleanly)
- Create: `apps/portal/src/pages/PublicPayPage.tsx` (`/pay/:caseId` using `Klatt, 2024` gist-first framing & `Johnson, 2012` 3-choice self-cure architecture + `Calder Venn` stamped confirmation receipt card wired via `PayLinkAdapter`)
- Test: `tests/portal/governance_pay.test.tsx`

- [ ] **Step 1: Write failing tests checking `executive` masks all PII in UI, City/State sentiment aggregates `borrower_notes.sentiment`, audit explorer marks truncated sets accurately, and `/pay/:caseId` transitions via `PayLinkAdapter`**
- [ ] **Step 2: Run tests -> FAIL**
- [ ] **Step 3: Implement `RegionSentimentPage.tsx`, `GovernancePage.tsx`, and `PublicPayPage.tsx`**
- [ ] **Step 4: Run tests & commit** -> `npx vitest run tests/portal/governance_pay.test.tsx`. Commit `feat(portal): add City/State sentiment, audit chain explorer, config editor, and borrower PayLink view`.

---

### Task 9: Cold Verification, Playwright Browser Audit & GitHub Backup Push

**Files:**
- Create: `tests/e2e/cold_verify_split.spec.ts` (Playwright browser verification script covering both `apps/landing` on `5173` and `apps/portal` on `5174`)

- [ ] **Step 1: Run full unit + Postgres integration tests and production builds for both apps**

Run:
```powershell
npx vitest run
npm run build:all
```
Expected: All Vitest suites PASS; `apps/landing/dist` and `apps/portal/dist` build with 0 errors.

- [ ] **Step 2: Run Playwright E2E check across live local Vite servers + local Docker Supabase**
  - Verify `apps/landing`: zero `/api` network calls, hero Escalation Drag Slider updates track live, footer wordmark `.ttl-bigmark` bounding box renders cleanly at bottom scroll without vertical clipping, `"Staff Login"` navigates to `apps/portal`.
  - Verify `apps/portal`: test Demo Switcher sign-in for `agent`, `l2_manager`, `l1_manager`, and `executive` against local Supabase (`127.0.0.1:54321`), verify `executive` renders masked borrower names (zero PII network responses), verify offline GPS visit queues & flushes when reconnected, verify `/pay/:caseId` confirmation flow, verify zero console/runtime errors across desktop & mobile (`390x844`) viewports.
- [ ] **Step 3: Push feature branch & clean baseline to private GitHub `Yashvadkar/RecoverQ` (once repo exists)**

Run:
```powershell
git -c http.sslBackend=openssl push -u origin main
git -c http.sslBackend=openssl push -u origin feat/product-split
```
Expected: Clean remote push with zero `.zip`/`.mp4`/secrets in commit history.
