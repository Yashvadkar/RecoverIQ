# Goldfish Annotated Review Report

**Target:** `docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md` (`Lines 1-298`)  
**Reviewers:** `egm-implementation-readiness`, `egm-codebase-details`, `egm-design` (Round 1 — All 3 completed)

---

## Prioritized Findings & AI Suggestions

### [Issue 1] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`] - Severity: Blocker
* **Affected Scope:** [Lines 7, 65-74, 167-207, 246, 262-263](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L65-L74) (`Task 2`, `Task 5`, `Task 7`, `Task 8`)
* **Discrepancy Description:** UI mutation workflows violate cloned RLS/grants (`config`, `weight_proposals`, `cases`, `disputes`, `promises_to_pay`, `nudges`, `intake`) and `GovernanceAdapter` is omitted from Task 5 Interfaces. In `20261205031010_rls.sql`, `authenticated` can only `INSERT` into `visits`, `borrower_notes`, `promises_to_pay`, and `disputes`; there are zero `UPDATE`/`DELETE` grants or `nudges`/`cases`/`config`/`weight_proposals` write permissions, yet Tasks 7 and 8 mutate those tables without Edge Functions or server RPCs (only `paylink` exists in Task 2).
* **Rationale:** Browser clients hitting PostgREST directly will fail with `42501 permission denied`, while local UI stubs bypass Postgres triggers (`recompute_default_flags()`, `guard_paid_closed()`, and hash-chained `audit_log`).
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified directly in remote migration SQL (`20261205031010_rls`). Adding local-only Edge Functions (`supabase/functions/governance/index.ts`, `branch-cases/index.ts`, `nudges/index.ts`, `intake/index.ts`) that verify `supabase.auth.getUser()` + DB `profiles.role` scope server-side before invoking `service_role` keeps remote Supabase untouched while making every Task 7–8 mutation execute against real Postgres triggers.
* ***Proposed Edit:***
  * Location: `Task 2 Files` & `Task 5 Interfaces` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Add local Edge Functions `supabase/functions/governance/index.ts` (update `config`, review `weight_proposals`), `supabase/functions/branch-cases/index.ts` (assign agent/channel, escalate broken PTP, route dispute), `supabase/functions/nudges/index.ts` (quiet-hours/cap/consent-checked nudge dispatch), and `supabase/functions/intake/index.ts` (wraps `public.intake_overdue_accounts`), each authenticating the user's Bearer JWT + `profiles.role` before `service_role` execution and returning shared CORS headers; define explicit `GovernanceAdapter` interface in Task 5 (`updateConfig`, `reviewWeightProposal`, `fetchAuditLogSlice`, `submitIntakeBatch`).

### [Issue 2] [`egm-design`] - Severity: Blocker
* **Affected Scope:** [Lines 7, 67, 243, 246, 263](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L243-L263) (`Task 2`, `Task 7`, `Task 8`)
* **Discrepancy Description:** RBI quiet-hours contradiction (`21:00–08:00` seeded in remote `20261205030830_schema.sql` vs `19:00–08:00 IST` RBI Responsible Business Conduct mandate) and zero SQL/Edge-Function enforcement of `quiet_hours`, `nudge_caps`, or `borrowers.nudge_consent` on `nudges`.
* **Rationale:** If local `seed.sql` and `nudges` dispatch inherit `21:00` or fail to enforce caps/consent, contact actions between 19:00 and 21:00 IST violate `FINTECH.pdf` compliance requirements and RBI directions.
* ***AI Suggestion:*** ESCALATE
* ***Justification:*** The `21:00–08:00` window lives inside the partner's remote migration `20261205030830_schema`, and our constraint is never to mutate remote Supabase or alter cloned schema semantics silently. We should preserve verbatim remote `20261205030830_schema.sql`, decide whether local `supabase/seed.sql` overrides `config['quiet_hours']` to `{"start":"19:00","end":"08:00","tz":"Asia/Kolkata"}` with an alert to the backend partner, and enforce `quiet_hours` + `nudge_caps` + `borrowers.nudge_consent` inside `supabase/functions/nudges/index.ts` (recording `status = 'blocked'` + `blocked_reason`).
* ***Proposed Edit:***
  * Location: `Task 2 (seed.sql & nudges function)` & `Task 7 / Task 8` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Confirm override of local `seed.sql` `quiet_hours` to `"start": "19:00", "end": "08:00", "tz": "Asia/Kolkata"` (flagging `21:00` in upstream schema to backend partner) and enforce IST quiet hours, `nudge_caps`, and `nudge_consent` inside `supabase/functions/nudges/index.ts`.

### [Issue 3] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`] - Severity: Blocker
* **Affected Scope:** [Lines 66, 73, 152, 203-206, 264, 290](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L203-L206) (`Task 2`, `Task 4`, `Task 5`, `Task 8`, `Task 9`)
* **Discrepancy Description:** `/pay/:caseId` contract is underspecified and blocked across four boundaries: (1) `supabase/config.toml` omits `[functions.paylink] verify_jwt = false`, causing HTTP 401 on unauthenticated borrower visits; (2) `Task 4` links `/pay/demo` (`"demo"` is not a UUID and lacks `?t=<signed_token>`); (3) `PayLinkAdapter` omits *Lock Promise-to-Pay* and *Submit Hardship* methods even though `DESIGN.md` commits to 3 self-cure options and `promises_to_pay.created_by` / `disputes.raised_by` are `NOT NULL references public.profiles(id)`; (4) `submitDemoPaymentConfirmation` lacks client idempotency key (`gateway_event_id`) and server-side bounds checking (`0 < amount <= overdue_amount`).
* **Rationale:** Without explicit token cryptography (`PAYLINK_HMAC_SECRET`), `/pay/demo` resolution, `verify_jwt = false`, profile FK attribution for unauthenticated borrowers, and idempotency keys, all 3 `/pay` self-cure paths will fail FK/JWT checks.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified against `20261205030830_schema` (`created_by`/`raised_by` `NOT NULL`) and `DESIGN.md` line 48. Setting `verify_jwt = false` on `[functions.paylink]`, verifying HMAC-SHA256 `(case_id, exp)` tokens (plus a deterministic seeded dev `/pay/demo` slug lookup resolved via dev-only `paylink` route), validating `0 < amount <= overdue_amount`, attributing borrower-submitted PTP/disputes to `cases.assigned_agent_id` (falling back to a seeded system borrower-portal profile) with `case_events` metadata `{ actor_origin: 'borrower_self_cure' }`, and adding HTTP Deno/Vitest tests resolves every defect.
* ***Proposed Edit:***
  * Location: `Task 2`, `Task 4`, `Task 5`, `Task 8` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Configure `[functions.paylink] verify_jwt = false` in `supabase/config.toml`; specify `PAYLINK_HMAC_SECRET` signing/verification, `GET /paylink?caseId=...&t=...` (with `caseId=demo` resolving to a seeded digital-track showcase case in dev), and `POST /paylink` actions (`confirm_payment` with `idempotencyKey`, `schedule_ptp`, `submit_hardship`); add `submitBorrowerPtp` and `submitBorrowerHardship` to `PayLinkAdapter`.

### [Issue 4] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`] - Severity: Blocker
* **Affected Scope:** [Lines 65-114](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L65-L114) (`Task 2`)
* **Discrepancy Description:** `supabase/` export, `seed.sql` schema/GoTrue requirements, and `shared/database.types.ts` generation order are incomplete:
  1. Missing verbatim SQL export serialization instructions (turning JSON `statements` array into valid `;`-terminated SQL) and missing `major_version = 17` + `site_url = "http://localhost:5174"` in `supabase/config.toml`.
  2. `seed.sql` omits exact details for the 3 regions and 6 branches, omits exact dev passwords for the 4 role users, omits required non-null GoTrue `auth.users` token columns (`''`), `auth.identities` rows, and `extensions.crypt`/`extensions.gen_salt` schema qualification, seeds only 1 `agent`, uses fragile fixed dates rather than `current_date - interval`, and relies solely on `intake_overdue_accounts` (which leaves `assigned_agent_id = NULL`, `risk_score = NULL`, and 0 rows in `risk_scores`, `payments`, and `nudges`).
  3. `shared/database.types.ts` is listed before `supabase start` without specifying `supabase gen types typescript --local` UTF-8 export after DB boot, and Task 2 tests #4/#5 lack `service_role` / `supabase status -o env` provisioning.
* **Rationale:** Implementing Task 2 as written causes GoTrue HTTP 500 crashes, zero visible cases for `agent@recoveriq.local`, PowerShell UTF-16 `.ts` syntax errors, and untestable DB integration suites.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** We already queried the 3 regions (`Gujarat`, `Karnataka`, `Maharashtra`), 6 branches (`Ahmedabad - Navrangpura 380009`, `Surat - Athwa 395001`, `Bengaluru - Indiranagar 560038`, `Mysuru - Saraswathipuram 570009`, `Nagpur - Sitabuldi 440012`, `Pune - Shivajinagar 411005`), and full SQL statements verbatim. Embedding exact migration export steps, `supabase/config.toml` values, complete `auth.users` + `auth.identities` + 3-agent + post-intake `risk_scores`/`cases`/`payments`/`nudges` seed rules, post-boot `gen types` UTF-8 output, and local `.env` extraction resolves the entire blocker.
* ***Proposed Edit:***
  * Location: `Task 2` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L63-L115`)
  * Change: Specify `major_version = 17`, `site_url = "http://localhost:5174"`, `additional_redirect_urls = ["http://localhost:5173", "http://localhost:5174"]`; serialize the 4 exported SQL migrations cleanly; seed all 3 regions & 6 branches verbatim, 3 agents + `l2_manager` + `l1_manager` + `executive` via valid `auth.users` (`''` tokens, `extensions.crypt`) + `auth.identities`, post-intake updates + `risk_scores`/`payments`/`nudges`; move `supabase gen types typescript --local` UTF-8 generation and `.env.local` + `TEST_SUPABASE_SERVICE_ROLE_KEY` extraction immediately after `supabase start && supabase db reset`; use `data.length === 0` assertions for RLS `SELECT` denials.

### [Issue 5] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`] - Severity: Blocker
* **Affected Scope:** [Lines 9, 50-60, 99, 120-161, 283-290](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L120-L161) (`Task 1`, `Task 2`, `Task 3`, `Task 4`, `Task 9`)
* **Discrepancy Description:** Package installation ordering, test runner configs, TypeScript compilation strategy, root file archival, and Vite env scoping are broken:
  1. `package.json` lacks `@supabase/supabase-js`, `react-router`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `idb`, `fake-indexeddb`, `@playwright/test`, and `concurrently`; Task 1 runs `npm install` and Task 2 runs `vitest` before dependencies or `vitest.config.ts`/`playwright.config.ts` exist (and Vitest's default glob will crash trying to execute Task 9's `tests/e2e/*.spec.ts`).
  2. Task 3 copies `RecoverIQLanding.tsx` (which imports `RecoverCasesConsole` and `recoveryCasesApi`) and runs `npm run typecheck:all` (`tsc -b`), failing with `TS2307` because decoupling waits until Task 4, `noEmit: true` + `allowImportingTsExtensions` conflict with `tsc -b`, and root scripts omit `typecheck:all` and `build:landing`.
  3. Root legacy entrypoints (`src/`, `index.html`, `vite.config.ts` with `/api` proxy, `tsconfig.json`) remain unarchived, and app Vite configs lack explicit `envDir` isolation.
* **Rationale:** Execution will fail immediately on Tasks 2, 3, 4, and 9 unless dependency setup, config isolation, and Task 3/4 ordering are fixed first.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified directly in `package.json`, `tsconfig.json`, `vite.config.ts`, and `RecoverIQLanding.tsx` lines 24–25. Installing pinned workspace dependencies + writing `vitest.config.ts` (`exclude: ['tests/e2e/**']`, `@shared` alias, per-suite `node` vs `jsdom` + `fake-indexeddb`) & `playwright.config.ts` in Task 1/3, replacing `tsc -b` with explicit per-app `tsc --noEmit` scripts (`typecheck:landing`, `typecheck:portal`, `typecheck:all`), scaffolding `apps/landing` stripped of `RecoverCasesConsole` directly in Task 3 (creating `apps/portal/src/App.tsx` placeholder cleanly), archiving/removing legacy root `src/` & `vite.config.ts`, and locking `envDir: __dirname` eliminates every build/test error.
* ***Proposed Edit:***
  * Location: `Task 1`, `Task 2`, `Task 3`, `Task 4` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Specify dependency installation & `vitest.config.ts` / `playwright.config.ts` upfront; list exact root scripts (`dev`, `dev:landing`, `dev:portal`, `typecheck:all`, `build:landing`, `build:portal`, `build:all`, `test`, `test:db`, `test:e2e`); use `tsc --noEmit` per app; decouple `RecoverIQLanding.tsx` imports cleanly during extraction into `apps/landing` and remove/archive stale root `src/`, `index.html`, `vite.config.ts`, `tsconfig.json`.

### [Issue 6] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Blocker
* **Affected Scope:** [Lines 179-207, 210, 243, 262](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L179-L210) (`Task 5`, `Task 7`, `Task 8`)
* **Discrepancy Description:** Missing TypeScript DTO definitions, unspecified DB `jsonb` payloads (`risk_scores.reasons`, `weight_proposals`, `case_events.payload`), and undocumented `case_overview` vs `cases` join boundary. Specifically, `20261205031010_rls.sql` `case_overview` does not select `borrower_id` or `account_id`, so `CasesAdapter.getCaseDetail` for `'agent'`/`'l2_manager'` must fetch `borrower_id`/`account_id` from `public.cases` before conditionally reading `borrower_pii` and `loan_accounts`.
* **Rationale:** Without explicit field schemas for DTOs and JSONB columns, Tasks 2 (`seed.sql`), 5 (adapters), 7 (`CaseInspectorDrawer`), and 8 (`RegionSentimentPage`) cannot agree on property names.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified directly against `public.case_overview` in `20261205031010_rls`. Adding exact TypeScript interfaces to `Task 5` (`shared/contracts.ts` + `adapters/types.ts`) for `RiskReasonItem` (`factor`, `impact`, `detail`), `WeightProposalPayload` (`dpd`, `missedEmis`, `overdueRatio`, `brokenPtp`, `sentiment`), `CaseSummaryRow`, `CaseDetailBundle`, `AuthenticatedStaff`, `PublicPaySummary`, `PaymentReceipt`, and documenting the `cases` -> conditional `borrower_pii` + `loan_accounts` query eliminates all schema guesswork.
* ***Proposed Edit:***
  * Location: `Task 5 Interfaces` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L178-L208`)
  * Change: Specify concrete TypeScript contracts for all adapter DTOs, `risk_scores.reasons` / `weight_proposals` JSONB structures, the Realtime channel subscription list (`cases`, `payments`, `visits`), and the exact `cases` (`borrower_id`, `account_id`) -> conditional `borrower_pii` & `loan_accounts` query separation for `'agent' | 'l2_manager'` vs `'l1_manager' | 'executive'`.

### [Issue 7] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`] - Severity: Major
* **Affected Scope:** [Lines 25, 28, 175, 195-201, 211, 245](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L195-L212) (`Review Focus`, `Task 5`, `Task 7`)
* **Discrepancy Description:** Offline GPS `visits` synchronization has four unaddressed failure modes: (1) `visits.lat`/`lng` are `NOT NULL` in `schema.sql`, with no fallback defined when browser geolocation denies permission or times out; (2) `syncOfflineVisits(userId): Promise<number>` cannot report permanent `42501` RLS errors (e.g., if a case is reassigned while the agent is offline — "poison pill" queue deadlock); (3) client fails to record physical `checked_in_at` timestamp (Postgres `default now()` would stamp late-night sync time); (4) IndexedDB DB-per-user vs objectStore-per-user schema topology is ambiguous.
* **Rationale:** Field reliability under weak connectivity is an essential PS-001 requirement and breaks if retries hang, duplicate, or mis-timestamp physical visits.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified against `20261205030830_schema` (`lat`/`lng` `NOT NULL`, client UUID comment) and `20261205031010_rls` (`visits_insert` checks `cases` visibility). Using one IndexedDB database (`recoveriq_outbox_v1`) with store `visits` keyed by `[userId, id]` (cleanly avoiding dynamic objectStore schema version conflicts), capturing `checked_in_at = new Date().toISOString()` at button press, using branch coordinates with an explicit `gps_fallback_branch` outcome tag if geolocation fails/denies, inserting with `{ onConflict: 'id', ignoreDuplicates: true }`, and returning `{ synced, failedPermanent, pending }` to quarantine `42501`/`23xxx` errors resolves every offline failure mode.
* ***Proposed Edit:***
  * Location: `Task 5` & `Task 7` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Specify `recoveriq_outbox_v1` IndexedDB key structure, client-captured `checked_in_at`, explicit branch-centroid + outcome fallback when geolocation fails, `{ onConflict: 'id', ignoreDuplicates: true }`, and structured `VisitSyncSummary` quarantine handling for permanent RLS/constraint rejections.

### [Issue 8] [`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`] - Severity: Major
* **Affected Scope:** [Lines 18, 29, 121-162, 263, 289](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L141-L162) (`Task 3`, `Task 4`, `Task 8`, `Task 9`)
* **Discrepancy Description:** Landing page refactor & animation architecture lacks exact file/formula/DOM guarantees:
  1. `HalftoneSentimentCard.tsx` is referenced in Task 4 `Interfaces` but omitted from `Files`, and `apps/landing/.env.example` & `apps/portal/.env.example` are missing from Task 3 `Files`.
  2. `HeroPreviewDashboard` export vs `Dashboard`, lingering `"Vaultline"`/`"FDIC"`/"Express + TS" copy, and exact `"Request Pilot"` CTA routing (`#get-started` vs `/pay/demo`) are ambiguous.
  3. `EscalationMeterSection` formula mapping DPD & Missed EMIs to `risk` (`0..100`) & `is_default` is unspecified, `--ttl-*` vs `--rq-*` CSS token alignment & `index.html` font strategy (`Inter Tight` vs zero-fetch system stack) are unstated.
  4. Fixing `.ttl-bigmark` requires addressing width overflow (`clamp(42px, 12.8vw, 210px)` + `.18em` bottom padding + `scrub: 0.2` + `transitionend` refresh) alongside `end: "bottom bottom"`; adding `Kelder`/`Artefakt` visual polish needs GPU/a11y rules (CSS `radial-gradient` dots instead of extra DOM elements, `rAF` CSS variables, immutable DOM hash text inside `aria-hidden` decode effect, `prefers-reduced-motion`).
* **Rationale:** Leaves layout polish, accessibility, performance on mobile (`390x844`), and Playwright timing checks unreliable.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Directly verified against `RecoverIQLanding.tsx` lines 148–165, 1943–1958, 2234–2706 and `App.tsx` lines 89, 134, 148. Pinning exact file lists, the deterministic `EscalationMeter` risk formula, `PALETTES.teal` alias mapping in `shared/tokens.css`, CTA/copy updates, and GPU/a11y constraints removes guesswork.
* ***Proposed Edit:***
  * Location: `Task 3`, `Task 4`, `Task 8`, `Task 9` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Add `.env.example` files and `HalftoneSentimentCard.tsx` to `Files`; specify CSS variable bridge (`--ttl-*` reading `--rq-*`), keep `"Request Pilot"` for inline pilot email intake while adding `"Staff Login"` -> `${portalUrl}/login` and `"Borrower Pay Demo"` -> `${portalUrl}/pay/demo` + clean footer links; define deterministic slider formula; tighten `.ttl-bigmark` font/padding/refresh rules and GPU/a11y rules for `Kelder`/`Artefakt`.

### [Issue 9] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Major
* **Affected Scope:** [Lines 185, 212, 222-270](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L222-L270) (`Task 5`, `Task 6`, `Task 7`, `Task 8`)
* **Discrepancy Description:** Operational portal role rules, client logic, and frozen-schema gaps are underspecified:
  1. Task 6 omits the complete role-route permission matrix (`/` redirects, `l2_manager` home route, unauthorized navigation UX) and omits Realtime channel cleanup (`supabase.removeAllChannels()`) before Demo Switcher `signOut()`.
  2. Task 5 test line 212 omits `import.meta.env.DEV` in the Demo Switcher production dead-code guard.
  3. Task 7/8 omit exact formulas/fallbacks for: nullable `cases.risk_score` sorting in the top-3 micro-sprint queue, pin-code/DPD/capacity matching rule + note that remote `agent_profiles` has no IIBF column (`certification` pill tracked as static/verified demo metadata or deferred without altering remote schema), Speech-to-Text `SpeechRecognition` TypeScript interface & sentiment keyword rule (`-1`/`0`/`1`), IST quiet-hours window calculation, City/State sentiment aggregation via `case_overview` join (never `borrower_pii`), and `GovernancePage` hash-chain adjacency check (`row[i].prev_hash === row[i-1].row_hash` on unpaginated slices, since browser JS cannot recompute Postgres `jsonb::text` / `extract(epoch)` digests).
* **Rationale:** Prevents silent security leaks, TypeScript ambiguity, and subjective heuristic implementations.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Verified against `20261205030830_schema.sql` and `concepts_brief.md` line 22. Documenting the exact role-route matrix, `import.meta.env.DEV` guard, `removeAllChannels()` reset, deterministic rules/formulas, and the frozen-schema IIBF & `audit_log` caveats makes Tasks 6–8 100% deterministic.
* ***Proposed Edit:***
  * Location: `Task 5`, `Task 6`, `Task 7`, `Task 8` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Specify explicit role-route table (`agent -> /worklist`, `l2_manager -> /branch`, `l1_manager -> /region`, `executive -> /governance`, access notice on unauthorized path), `import.meta.env.DEV && VITE_ENABLE_DEMO_SWITCHER === 'true'` guard + `removeAllChannels()`, deterministic top-3 sprint sort (null `risk_score` last), pin-code/bucket/capacity allocation rule + IIBF schema caveat, multilingual keyword sentiment fallback + editable selector, `case_overview` join for regional sentiment index, and `prev_hash === prior.row_hash` continuity verification with clear slice warning.

### [Issue 10] [`egm-implementation-readiness`] - Severity: Major
* **Affected Scope:** [Lines 88-96, 276-291](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L276-L291) (`Task 2`, `Task 9`)
* **Discrepancy Description:** Test harness execution requirements are incomplete: Task 2 omits how `supabase_rls_triggers.test.ts` retrieves the local `service_role` key (`supabase status -o env`), and Task 9 omits Playwright CLI syntax (`npx playwright test`), Chromium `geolocation` mocking (`grantPermissions`, `setGeolocation`), offline toggle (`context.setOffline`), network response assertion verifying zero `borrower_pii`/`loan_accounts` responses for `executive`, and post-test `supabase db reset` / `dist/` demo-secret scan.
* **Rationale:** Automated test suites cannot run reproducibly in CI or subagent runs without explicit harness configuration and cleanup.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Pinning exact Vitest & Playwright commands, environment inputs, and security assertions makes verification deterministic and passes `implementation-readiness-standard.md`.
* ***Proposed Edit:***
  * Location: `Task 2` & `Task 9` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Specify `supabase status -o env` -> Node-only test env for `service_role` checks; list `npx playwright test` with Chromium geolocation/offline emulation, `page.on('response')` PII leak assertion for `executive`, `apps/portal/dist/` grep check for demo credentials, and clean DB reset.

### [Issue 11] [`egm-implementation-readiness`, `egm-codebase-details`] - Severity: Nit
* **Affected Scope:** [Lines 42-48, 86, 106-107, 124, 136, 160](docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md#L42-L160) (`Task 1`, `Task 2`, `Task 3`, `Task 4`)
* **Discrepancy Description:** Minor portability and clarity slips: Task 2 hardcodes `C:\Users\YASH\node_modules\.bin\supabase.cmd` instead of `npx supabase` (with fallback note), Task 1 Step 1 Expected mentions pushing `main` without the `git push` command, and Task 3 line 124 script summary omits `typecheck:all` and `build:landing`.
* **Rationale:** Small script hygiene improvement.
* ***AI Suggestion:*** PROPOSE FIX
* ***Justification:*** Aligning script lists and using portable `npx supabase` keeps instructions accurate across worktrees and machines.
* ***Proposed Edit:***
  * Location: `Task 1`, `Task 2`, `Task 3` (`docs/superpowers/plans/2026-12-05-recoveriq-product-split-plan.md`)
  * Change: Use `npx supabase` consistently (noting `C:\Users\YASH\node_modules\.bin\supabase.cmd` resolves via ancestor `node_modules`), include explicit `git push -u origin main` check in Task 1 Step 1, and list every root script cleanly.
