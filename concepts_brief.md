# RecoverIQ Landing vs Product Portal Separation

* **Author:** Yashvadkar
* **Date:** 2026-12-05

## Overview

`RecoverQ` currently embeds live case-worklist controls (`BackendConfigBar`, `CasesPanel`, `FollowUpsPanel`) and an Express `/api/v1` proxy inside a fixed-height preview frame in the marketing landing page (`src/components/RecoverIQLanding.tsx`). At the same time, backend development has moved to a live Supabase PostgreSQL 17.12 project (`RecoverIQ`, ref `zbpxsnzyzfcrbgcfwlvk`, `ap-south-1`) with 4 applied migrations (`schema`, `rls`, `grants_service_role`, `intake`), 18 RLS-enabled tables, 4 staff roles (`agent`, `l2_manager`, `l1_manager`, `executive`), hash-chained `audit_log`, and 0 deployed Edge Functions.

This proposal splits `RecoverQ` into two independent frontend Vite applications—a public marketing showcase (`apps/landing`) and an operational collections product portal (`apps/portal`)—backed by a local read-only clone of the Supabase schema (`supabase/`), preserving remote Supabase untouched and keeping thin adapter boundaries while partner backend endpoints evolve.

## Analysis

An EGM 3-lens review (`egm-design`, `egm-zoom-out`, `egm-implementation-readiness` synthesized in-context because external worker dispatch is unavailable in this environment) identified four core engineering contradictions and risks:

1. **Workspace Over-Engineering vs. Build Friction:** Creating compiled internal npm/pnpm packages (`packages/theme`, `packages/supabase-types`) before a third consumer exists forces TypeScript project references and build-ordering issues on Windows (the root `tsconfig.json` relies on `noEmit: true` and `allowImportingTsExtensions: true`). Using a lean two-app layout (`apps/landing`, `apps/portal`, `shared/`, `supabase/`) with Vite path aliases removes build-graph complexity while maintaining independent builds and deployments.
2. **Legacy Schema Collision:** Existing code (`src/types/recoveriq.ts`, `src/services/recoveryCasesApi.ts`, `src/components/RecoverCasesConsole.tsx`, `backend/RecoverIQ_fix_batch1/`) targets an incompatible Express model (`recovery_cases`, `org_id`, uppercase roles `AGENT`/`L1_MANAGER`). Extending those files against Supabase creates translation shims and misses PII isolation, `config`, `weight_proposals`, `payment_events`, and `audit_log`. Legacy files must be archived out of active `vite.config.ts` proxy paths.
3. **RLS & Security Deadlocks on `/pay/:caseId` and Demo Role Switching:** Remote `rls` revokes all access from `anon` and limits `payments`, `nudges`, and `cases` writes to `service_role` (with `borrower_pii` and `loan_accounts` restricted strictly to `agent` and `l2_manager`). Putting `service_role` keys in Vite or faking role switching in a React dropdown violates PII security and breaks real RLS testing. Instead:
   - Demo Role Switching (`VITE_ENABLE_DEMO_SWITCHER=true` in dev only) must execute genuine `supabase.auth.signInWithPassword(...)` sessions against 4 local seeded users, clearing UI query caches and isolating offline IndexedDB namespaces per `user_id`.
   - Public Borrower Self-Cure (`/pay/:caseId?t=<token>`) must target a signed-token Edge Function adapter contract (`supabase/functions/paylink/`) with local demo fallback until server functions deploy.
4. **Database Verification Without Docker Running Yet:** Docker Desktop (`4.101.0` in winget) and Supabase CLI are not installed on this Windows host, and the GitHub PAT returned HTTP 403 on `POST /user/repos` (`administration=write` missing). Using `@electric-sql/pglite` in Vitest allows executing the exact 4 exported SQL migrations, `security_invoker` `case_overview` view (`20261205031010_rls` verified `with (security_invoker = true)`), `guard_paid_closed` trigger, and SHA-256 `audit_log` chain locally before Docker Desktop is installed.
5. **Partial Audit Chain Verification Caveat:** Because `audit_log` is RLS-restricted (`executive` select-only) and queries may paginate, browser views must treat client-side hash checking as best-effort per full chronological range or delegate verification to a server RPC.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  - Isolate `apps/landing` (`5173`) from backend proxies/consoles while preserving the teal editorial palette via shared `shared/tokens.css`.
  - Build `apps/portal` (`5174`) directly against the PostgreSQL 17.12 Supabase schema (`agent`, `l2_manager`, `l1_manager`, `executive` workspaces + `/pay/:caseId` self-cure route) using semantic tables, native `<dialog>`, and form accessibility practices.
  - Export and lock the partner's 4 remote Supabase migrations locally under `supabase/migrations/` without touching remote Supabase.
  - Back up clean baseline commits to private `Yashvadkar/RecoverQ` and isolate implementation inside a git worktree branch.
* **Out-of-Scope Non-Goals:**
  - Mutating remote Supabase project `zbpxsnzyzfcrbgcfwlvk`.
  - Shipping `service_role` keys or maintaining dual Express + Supabase write paths in `apps/portal`.
  - Live production Razorpay/WhatsApp billing credentials or internal `packages/*` npm workspaces before a third app exists.

## Alternatives Weighed

- **Full npm/pnpm Workspace with Compiled `packages/*`:** Rejected (YAGNI): adds `composite` TypeScript build chains and Windows symlink headaches for only two Vite frontends.
- **Single Vite SPA with `/app/*` Route Split:** Rejected by author: user requested separate landing and product builds like Credgenics (`www.credgenics.com` vs `app.credgenics.com`), though Vite aliasing keeps migration between options reversible.
- **Keep Existing `RecoverCasesConsole.tsx` + Shims:** Rejected by Goldfish review: incompatible Express types (`recovery_cases`, uppercase roles) would introduce permanent schema drift and expose `borrower_pii` inconsistently.

## Key Decisions & Staging for Next Steps

1. **Repo & Git Backup First:** User must create empty private `Yashvadkar/RecoverQ` on GitHub (or add `administration:write` PAT scope) so local `main` (`519e086`) pushes cleanly via `http.sslBackend=openssl`; then create `.worktrees/credgenics-split` via `using-git-worktrees`.
2. **Local DB Verification Chain:** Export the 4 live migrations (`20261205030830_schema`, `20261205031010_rls`, `20261205034251_grants_service_role`, `20261205044902_intake`) locally under `supabase/migrations/`, test via PGlite (`@electric-sql/pglite`), and run `supabase start` once Docker Desktop + Supabase CLI are installed on Windows.
3. **Theme & UI Contract:** Extract semantic `--rq-*` variables from `RecoverIQLanding.tsx` (`PALETTES.teal`) into `shared/tokens.css`; adopt React Router (`createBrowserRouter`), `@supabase/supabase-js` (`Database` typed client), native `<dialog>` overlays, and `@container`-responsive semantic `<table>` grids in `apps/portal`.
