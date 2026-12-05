# RecoverIQ Deep Research, Competitor Reverse-Engineering & Strategic Report

**Prepared for:** Team Aether (`RecoverQ` / Quasar 5.0 PS-001)  
**Date:** November 30, 2026  
**Scope:** Multi-source market/regulatory intelligence (`last30days v4.8.1`, `Agent-Reach 1.6.1`, web research), non-destructive HTTP/JS static reverse engineering (`rea-agents@7.0.0`, live CSP/bundle AST extraction), 17-point PS-001 codebase audit of `RecoverQ`, and Blue-Ocean strategic roadmap.  
**Advisory Frameworks Applied:** Reality Checker, Backend Architect, Legal Compliance Checker, Security Compliance Auditor, Behavioral Nudge Engine, and Consulting Strategic Analysis (SWOT + Competitor Value Matrix).

---

## 1. Executive Summary

Indian and global debt-collection software is bifurcating rapidly across three dimensions: **regulatory liability**, **agentic voice/omnichannel orchestration**, and **client-side/API security**. While legacy and mid-market platforms compete on sheer outbound call volume and field-agency breadth, recent events in 2025–2026 expose critical vulnerabilities across incumbents that create a clear **Blue-Ocean wedge** for Team Aether's `RecoverQ` platform:

1. **Compliance Is Now a Hard Technical Gate, Not a PDF Policy:** Under RBI's Responsible Business Conduct directions and the upcoming **January 1, 2027 Loan Recovery Guidelines**, banks and NBFCs bear strict **vicarious liability** for partner misconduct—mandating **08:00–19:00 IST** contact windows, **IIBF certification**, police verification, authorization letters, call recording, advance notice before field visits, and zero third-party shaming or contact-list harassment.
2. **Catastrophic Security Failures Among Incumbents:** Reverse engineering and November 2026 security disclosures revealed systemic client-side and API flaws even in tier-1 platforms. Most notably, **Credit Nirvana (Perfios)** suffered two severe vulnerabilities reported in May 2026 and disclosed November 18, 2026 (**CVE-2026-110474**, CVSS **8.7**; **CVE-2026-110475**, CVSS **9.3**; CERT-In `CIVN-2026-0523`), exposing **6.6 million borrower accounts** and **315,000 call recordings** via hardcoded client-side API keys and broken Keycloak identity trust. Meanwhile, static analysis of **DPDzero** (`app.dpdzero.com`) shows browser `localStorage`-cached UI permissions and client-side CIDR checking via `api.ipify.org`.
3. **Production Architecture Patterns Observed Across Rivals:**
   - **Credgenics** runs an expansive React/Webpack SPA backed by **37+ microservice prefixes** under `apiprod.credgenics.com` (`/helicarrier`, `/devastator`, `/manhattan`, `/ians`, `/vernac`, `/litigation`, `/fos/agent/tracking`, `/v2/speedpost-upload`), integrating **Ozonetel CloudAgent** and **AyeFin Dialer** in CSP `frame-ancestors` alongside Microsoft MSAL v2.35 and Google GSI.
   - **DPDzero** operates a modern Vue 3 + Vuetify + Pinia + Vue Flow + JsSIP (WebRTC softphone) stack on Vite/Rolldown with **213 extracted endpoints**, dual AI systems (**Tenali** + **Tara**), **superagent live call barge-in** (`/superagent/live-monitoring/calls/{id}/join`), `dial-sense-configs`, `churn-strategy-config`, and `telecalling-autopilot`.
   - **collect.AI (Germany, Aareal Bank Group)**—not to be confused with the unrelated Indian site **CollectAI.in**—runs a dual GraphQL (`apollo-client`) + RTK Query (`yarpi/` and `yarpi-core/`) dashboard with `x-merchantid` tenant scoping, AWS Cognito TOTP MFA, EU PostHog, and ML claim predictions (`PROFETISA_OUTSTANDING_CLAIMS_PREDICTION`).
4. **Honest Verdict on `RecoverQ` Today:** Under a strict Reality Checker audit of all **17 Essential Requirements** in `FINTECH.pdf`, `RecoverQ` already has strong full-stack foundations in shared TypeScript schemas (`src/types/recoveriq.ts`, `packages/shared-types/src/index.ts`), explainable rule-based risk scoring, strict INR formatting/availability guards (`services/riskAvailability.ts`), IST `08:00–19:00` contact-window checks, and UI role masking. However, **several flagship PS-001 features remain simulated, partial, or UI-only**: regional state sentiment (`STATES` hardcoded array), multilingual voice-to-text (`ScenePhone` uses a 900ms fake timer while the console uses a text form), live browser GPS capture, live payment gateway links + receipt webhooks, pin-code allocation, configurable missed-EMI threshold controls, IndexedDB/Service Worker offline sync, and true server-enforced RBAC.

---

## 2. Integrated Tooling & Honest Channel Limitations

All three requested open-source research and reverse-engineering tools were integrated into the local Antigravity environment under single-entrypoint skill compliance (`C:\Users\YASH\.gemini\config\plugins\agency-ecc\rules\AGENTS.md`).

### 2.1 Tool Integration Status

| Tool | Version / Artifact | Local Installation & Config Path | Verification Result |
| :--- | :--- | :--- | :--- |
| **`last30days-skill`** | `v4.8.1` | Cloned to `C:\Users\YASH\.gemini\`; entrypoint skill at `C:\Users\YASH\.gemini\config\skills\last30days\SKILL.md`; raw outputs in `C:\Users\YASH\Documents\Last30Days` | Executed 1 bare run + 2 host `--plan -` runs (`zero` LAW 7 errors on planned runs). |
| **`Agent-Reach`** | `1.6.1` | Installed via `pip`; English entrypoint skill promoted to `C:\Users\YASH\.gemini\config\skills\agent-reach\SKILL.md` | `agent-reach doctor` returned `schema_version: 1, ok: true`. Active keyless channels: `web`, `github`, `youtube`, `v2ex`. Note: `agent-reach check-update` is not a valid CLI subcommand in v1.6.1 (`BAD_INPUT`). |
| **`REA` (`rea-agents`)** | `7.0.0` | Permanent install under `C:\Users\YASH\.gemini\tools\rea` (33 packages) paired with official Node `v26.13.1` (`C:\Users\YASH\.gemini\tools\node-v26.13.1-win-x64`, SHA256 `E2EDDA75BFB089654705CF65A13B58933BFD5F57148E8EBDA916F58A2474F1F7`); wired into `C:\Users\YASH\.gemini\config\mcp_config.json` (L194–L202); skill at `C:\Users\YASH\.gemini\config\skills\reverse-engineer-anything\SKILL.md` | `rea.mjs --version` -> `7.0.0`; `mcp doctor --json` -> `healthy: true`, `274/274` tools, `6/6` prompts, `request_flow.ok: true`. |

### 2.2 Explicit Channel Coverage, Blocks & Methodological Limits

In strict adherence to empirical accuracy, the following gaps and boundaries were encountered during execution:

- **Unconfigured / Gated Social Channels (`Agent-Reach` & `last30days`):** Twitter/X, Reddit (403/throttled without cookies), Facebook, and Instagram channels require browser/login cookies and were not configured. Market chatter came from **Hacker News**, **GitHub**, **YouTube** (including auto-generated transcripts), and direct web crawls via Jina Reader / `search_web`. Global retail-collections startups (`TrueAccord`, `InDebted`, `Receeve`) had thin 30-day HN/YouTube signal (`trueaccord-indebted-receeve-debt-collection-raw.md` returned 3 HN stories + 1 off-topic YouTube match).
- **Origin Blocks, Geo-Gates & Redirects Observed on Rival Domains:**
  - `trueaccord.com/app/login`: Returned **HTTP 451** (Unavailable For Legal Reasons / US geo-restriction outside US).
  - `docs.trueaccord.com`: Protected behind a **password lock**.
  - `spocto.com`: Jina Reader received a **CloudFront HTTP 403**, whereas direct User-Agent HTTP probing succeeded with **HTTP 200**.
  - `www.receeve.com`: Permanently redirects to `https://www.indebted.co/solution/receive/` following InDebted's December 2024 acquisition.
  - `nucleussoftware.com/products/finnone-neo-collections`: Triggered a **PNG redirect** during Jina crawl.
  - `collect.dpdzero.com`: Resolved to **NXDOMAIN**; the live SaaS portal sits at `app.dpdzero.com`.
- **REA Static Analysis Ceilings:** All JavaScript bundles and HTML shells were analyzed passively as **inert static text** without executing bootstrap code, authenticating, or bypassing access controls. Both `dpdzero_site` and `collect_ai_de` hit REA's default per-file static graph caps (`max_semantic_nodes_per_file=20000`, `max_semantic_unknowns_per_file=20000`, `semantic_precision.alias_selections=512`), yielding `"partial"` semantic graph coverage alongside omitted inline HTML `<script>` blocks (`22` inline blocks in `dpdzero_site/index.html`, `11` in `collect_ai_de/index.html`).

---

## 3. Regulatory, Threat Model & Grassroots Market Reality (2025–2027)

### 3.1 RBI Directions & Upcoming January 1, 2027 Guidelines

Combining official RBI Responsible Business Conduct rules with November 2026 coverage captured via `last30days` (`rbi-digital-lending-recovery-agents-india-raw.md`, specifically `NewsX Live` on Nov 25, 2026 and legal explainers across `8,444` YouTube views):

- **Strict Contact Hours:** Calls and physical visits are strictly restricted to **08:00–19:00** across all days.
- **Zero Harassment & Third-Party Privacy:** Agents are explicitly banned from threatening/intimidating language, anonymous/persistent calling, publicly humiliating borrowers, or **contacting family members, friends, or colleagues to shame debtors**. Real-world YouTube borrower comments (`m16_k_NUprI`: *"Contct list par call karte hain"*, *"20 hjat liya ab 40 ho gya"*) highlight rampant abusive contact-list scraping among predatory apps and extreme borrower distrust.
- **Credentialing & Evidence Trail:** Banks/NBFCs bear **vicarious liability** and must ensure mandatory **IIBF certification**, police verification, formal authorization letters, advance visit notice, and recorded communication logs so complaints follow structured Bank -> RBI Ombudsman escalation.
- **Legal Misinformation Clarity (`VINAY LLB`):** Borrowers routinely fear arbitrary police visits; coercive police involvement applies narrowly under **NI Act Section 138** (cheque bounce), **Payment & Settlement Systems Act Section 25** (ECS bounce), **BNS Section 318** (forged KYC/fraud), or **SARFAESI Act Section 14** (DM-ordered secured asset possession)—never routine civil EMI delinquency.

### 3.2 Breach Case Study: Credit Nirvana (CVE-2026-110474 & CVE-2026-110475)

Captured via `last30days` HN telemetry (`ai-debt-collection-platforms-india-credgenics-dpdzero-rbi-raw.md`) referencing the November 18, 2026 disclosure (`eaton-works.com/2026/11/18/credit-nirvana-hack/`, WIRED, and CERT-In advisory **`CIVN-2026-0523`**; reported May 30, 2026, patched June 2, 2026):

- **CVE-2026-110474 (CVSS 8.7 High):** An API key was hardcoded directly inside client-side JavaScript for Credit Nirvana's AWS Cognito-backed Agentic AI Call Center, exposing **315,000 call recordings** tied to **Aditya Birla Capital**.
- **CVE-2026-110475 (CVSS 9.3 Critical):** An unauthenticated endpoint (`_users-list_`) leaked **>10,000 internal/agent user records**, paired with a **Keycloak authentication bypass** where backend APIs ignored the cryptographic `Authorization-Token` signature and trusted client-supplied `userName` + `CN-Token` headers—exposing **6.6 million borrower accounts** across Aditya Birla Capital (`CollectionWorkz`), **BharatPe**, **IARC**, **CIBIL credit reports**, receipts/cheques, and **SlashRTC** dialer admin consoles.

**Architectural Lesson for `RecoverQ`:** Putting secrets in frontend JS (`VITE_*`), failing to verify cryptographic JWT claims server-side (`x-user-role` header spoofing), or trusting client-supplied `permissions` in `localStorage` turns a multi-lender SaaS recovery platform into a catastrophic mass-PII breach target.

---

## 4. Reverse-Engineered Competitor Teardowns (Pros, Cons & Observed Internals)

### 4.1 Credgenics (`www.credgenics.com`, `app.credgenics.com`, `docs.credgenics.com`)

**Positioning & Scale:** India's dominant end-to-end digital + physical debt resolution platform (`FY25 ₹220 Cr` revenue, `+40% YoY`, `₹25 Cr PBT`; `$79M–$103M` raised at `$340M` valuation; **150+ lenders**, `$250Bn+` loans touched in FY24, `100Mn+` accounts; expanded field coverage to **18,000+ pin codes** via **Arrise / CG Setu**).

**Observed Tech Stack & Internals (`credgenics_app` & `credgenics_routes_v2.json`):**
- **Marketing & Docs:** Webflow behind Cloudflare (`cf-ray: ...-BOM`) + Google Translate widget; public REST/Webhook API docs (`docs.credgenics.com`).
- **Live SaaS App (`app.credgenics.com/login`):** React/Webpack SPA (`runtime.b8c7ca15.bundle.js`, `main.6668e8ae.bundle.js` = `483,305` B, `cryptojs`, `7` `base-*` chunks), enterprise SSO via **Microsoft MSAL Browser v2.35** (Azure AD SAML) + **Google GSI**, telemetry via **PostHog** + legacy **GA (`UA-179695467-1`)**.
- **CSP `frame-ancestors` Dialer Leak:** Explicitly embeds **Ozonetel CloudAgent** (`agent.cloudagent.ozonetel.com`) and **AyeFin Dialer** (`dialer.ayefin.com:8443`).
- **Service Topology:** Static bundle scan extracted **41 `credgenics.com` URLs** and **37+ backend microservice prefixes** under `https://apiprod.credgenics.com`: `/helicarrier` (Universal Comm API w/ DND filtering), `/devastator`, `/manhattan`, `/ians`, `/vernac` (vernacular layer), `/litigation`, `/notice`, `/settlement`, `/fos/agent/tracking`, `/two-way-communication`, `/workflow-controller`, `/payment`, `/payment-v2`, `/datascience`, `/ai`, `/scrape`.
- **Workflow & Legal Endpoints:** **18 `/v1/` routes** and **14 `/v2/`–`/v3/` routes** including `/v1/litigation-dashboard/case-volume-overview`, `/v1/dashboard/dashboard-tiles`, `/v2/speedpost-upload` (India Post LRN legal notices), `/v2/document-upload-signed-s3-url`, `/v2/visit/bulk`, `/v3/legal/legal-portfolio`, and eCourts CNR (`cnr_number`) tracking alongside **Billzy** payments and **CG Swara** voice AI.

| Pros | Cons |
| :--- | :--- |
| Deepest India-specific legal & postal stack (India Post LRN notices, eCourts CNR litigation dashboards, advocate empanelment). | Monolithic enterprise footprint: 37+ internal microservice domains and heavy multi-chunk SPA increase onboarding friction and configuration complexity. |
| Massive hybrid reach (**CG Collect** + **CG Setu** across 18,000+ pin codes) backed by profitable unit economics (₹25 Cr PBT). | Relies heavily on third-party CTI iframe integrations (Ozonetel, AyeFin) rather than a single lightweight WebRTC pipeline. |
| Mature S3 signed-URL document workflows, Billzy payments, DND-aware `/helicarrier` communications, and MSAL/SAML SSO. | High ACV and enterprise sales cycle leave smaller NBFCs, MFIs, and hackathon-agile digital lenders underserved. |

---

### 4.2 DPDzero (`www.dpdzero.com`, `app.dpdzero.com`)

**Positioning & Scale:** AI-first Indian collections challenger founded 2022 (`FY25 ₹24 Cr+` revenue, `~$11M` total raised including `$7M` Series A in Aug 2025); claims `₹20,000 Cr+` annual portfolio handled, `2M+` monthly interactions, `20L+` daily outbound calls, `+35%` efficiency, `-25%` flow rates, 8+ Indian languages Voice AI + native FOS app. Note: `collect.dpdzero.com` returns `NXDOMAIN`.

**Observed Tech Stack & Internals (`dpdzero_routes.txt`, `app_auth.js`, `app_comm.js`, `app_ipWhitelist.js`, REA):**
- **Marketing & Live App:** Marketing on Webflow + Cloudflare (`BOM`) + GSAP 3.15 + Swiper 12. Production app runs **Vue 3 + Vuetify + Pinia + Vue Flow (`@vue-flow`) + JsSIP (in-browser WebRTC SIP softphone) + `direct-s3-upload`**, bundled with Vite/Rolldown (`app_index.js` = `473,595` B, `app_api.js` = `84,219` B).
- **REA Static Metrics (`dpdzero_site`):** `11` relevant files, `9` parsed JS files (`1,138,903` bytes), `248,590` AST nodes visited, **`12,488` findings**, **`242` modules**, `0` parse failures (semantic graph capped at `20,000` nodes/file with `63,682` semantic unknowns and `1` app unknown). **Release Exposure Audit:** `0` exposed credentials/maps found directly, `2` `not_observed`, `7` `unknown` (3 source maps & 2 >262KB text members exceeded default caps), `1` `not_assessed`.
- **Auth & Security Quirks:** `app_auth.js` implements HttpOnly rotating session cookies (`/api/cookie/token`, `/api/cookie/rotate-cookie`, `/api/send-magic-email`, Google GSI), **but stores UI `permissions` in `localStorage`**. Meanwhile `app_ipWhitelist.js` performs **client-side CIDR evaluation** against `https://api.ipify.org?format=json` and `localStorage` state.
- **213 Extracted API Endpoints:** Reveals **dual AI engines** (**Tara** visual workflows `/tara/workflows` and **Tenali** copilot/rostering `/tenali`, `/tenali/prompt`, `/tenali/roster-allocation`), **supervisor live call barge-in/join** (`/superagent/live-monitoring/calls/${n}/join`, `/end`, `/active`, `/logged-in-agents-mix`), `/allocation-strategies/dial-sense-configs`, `churn-strategy-config`, `immediate-time-window`, `abandoned-call-transfer-logs`, `/telecalling-autopilot/config`, `/lead-management/agent-location`, `/translate-text`, `/data-configs/risk-cohorts`, `/disputes`, `/ptps`, `/payment-links`, and granular telecaller break auditing (`/user-break-sessions`, `/remaining-breaks`, `/get-autologout-time`).

| Pros | Cons |
| :--- | :--- |
| Cleanest modern SPA stack among Indian rivals (Vue 3, Vue Flow strategy builder, native JsSIP WebRTC softphone removing external CTI iframes). | Client-side IP allowlisting (`ipify.org`) and `localStorage` permission caching weaken defense-in-depth if backend checks slip. |
| Rich AI & supervisor tooling (**Tara** + **Tenali**, Dial-Sense, telecalling autopilot, live call barge-in `/join`, telecaller break tracking). | Younger enterprise track record (`₹24 Cr+` vs Credgenics `₹220 Cr`) and shallower court-litigation / postal-notice workflow than Credgenics. |
| Strong omnichannel execution (2-way WhatsApp S3 media, translation endpoint, instant payment links, PTP & dispute workflows). | Heavy operational complexity (`213+` endpoints across pool sheets, autopilot, break timers) assumes dedicated collections ops teams. |

---

### 4.3 Credit Nirvana / Perfios (`creditnirvana.ai`)

**Positioning & Scale:** Enterprise AI debt-collection & litigation platform owned by Perfios; markets **1,000+ financial institutions** (Perfios ecosystem), **18+ countries**, `62M+` / `$21B+` AUM, **20 modules**, **ORCA** strategy engine (Objective + Author modes), and **Maestro** Voice AI (`11` languages, `<330ms` latency, Voice Co-Browsing launched Oct 2026).

**Observed Tech Stack & Weakness (`creditnirvana_site` & Nov 2026 Breach):**
- **Web & Security Hygiene:** WordPress + Elementor 4.4.2 + FluentForm + GSAP 3.13 + AnimateGL on Apache/2.4.71 Debian; marketing origin lacks HSTS, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy`. Live FAQ accordions on the homepage publicly ship **`"Lorem ipsum dolor sit amet..."` placeholder copy**.
- **Catastrophic May/Nov 2026 Security Failure:** **CVE-2026-110474** (CVSS `8.7` — hardcoded client JS API key leaking `315k` Aditya Birla Capital voice recordings) & **CVE-2026-110475** (CVSS `9.3` — unauthenticated `_users-list_` + Keycloak token bypass trusting `userName` & `CN-Token`, exposing **`6.6M` borrower accounts**, BharatPe/IARC/CollectionWorkz data, and CIBIL reports).

| Pros | Cons |
| :--- | :--- |
| Unmatched distribution via **Perfios** (1,000+ lenders) and broad 20-module enterprise depth (**ORCA** strategy + **Maestro** sub-330ms Voice AI). | **Severe trust deficit:** CVE-2026-110474 & CVE-2026-110475 exposed 6.6M borrower records + CIBIL data via rookie client-key & auth bypass flaws. |
| Multi-country maturity across secured/unsecured portfolios and low-latency Voice Co-Browsing. | Poor outward web engineering hygiene (Apache missing security headers, unedited `Lorem ipsum` FAQ accordion live in production). |

---

### 4.4 Spocto X / Yubi (`spocto.com`, `go-yubi.com`)

**Positioning & Stack:** Debt recovery & risk intelligence arm within the Yubi ecosystem. Modules include **Spocto Score**, **Recommendation Guru**, **Smart Collect**, **YuVoice** (voice bots), **YuVin** (video), **Call/Field Plus**, **Smart Settle**, **Smart Legal**, **Vigil** (RBI GRC monitoring), and **YuCI** (real-time conversational QA & harassment detection), backed by Temporal/Java Spring-Boot orchestration.
- **Observed Web Posture Contrast:** `spocto.com` blocked Jina Reader with CloudFront 403 yet returned HTTP 200 to direct UA probes—serving a legacy WordPress + Contact Form 7 + HubSpot stack that double-loads **both jQuery `3.7.1` & `3.1.1`** and **Bootstrap `5.3.2` & `4.3.1`**. Conversely, parent `go-yubi.com` runs **Astro v6.2.2** behind CloudFront with gold-standard strict CSP, HSTS-preload, and Permissions-Policy headers.

| Pros | Cons |
| :--- | :--- |
| Strongest dedicated **AI Harassment & Compliance QA** story (**Vigil** RBI GRC + **YuCI** real-time conversational auditing). | Fragmented legacy frontend (`spocto.com` duplicate jQuery/Bootstrap WordPress bloat) vs modern Yubi umbrella (`go-yubi.com`). |
| Tight ecosystem synergy with Yubi institutional debt/co-lending rails and video collections (**YuVin**). | Enterprise-only procurement wrapped inside Yubi's institutional stack; less transparent self-serve developer onboarding. |

---

### 4.5 Nucleus Software FinnOne Neo Collections (`mCollect`)

**Positioning & Stack:** Established core-banking & lending suite module targeted at traditional Tier-1 banks and large NBFCs. `nucleussoftware.com/products/finnone-neo-collections` returned a PNG redirect to Jina Reader. Strengths center on deep CBS/LMS integration, offline mobile field collections (**`mCollect`**), route optimization, QR/UPI field capture, and audit trails; weaknesses stem from legacy Java/enterprise customization cycles and lack of agile LLM/voice-first developer ergonomics.

| Pros | Cons |
| :--- | :--- |
| Battle-tested enterprise core-banking/LMS integration and offline-capable **`mCollect`** field app with QR/UPI receipts. | Heavy legacy deployment footprint, slow customization cycles, and minimal agile AI/self-serve omnichannel UX. |

---

### 4.6 InDebted / Receive (`indebted.co` + `receeve.com`)

**Positioning & Scale:** Global consumer-centric collector (`$130M+` raised across 6 regions, `4.8–4.9` Google rating across `2,700+` reviews, clients like Klarna and Affirm). **Acquired Receeve in Dec 2024**; `www.receeve.com` now redirects straight to `https://www.indebted.co/solution/receive/`. Markets managed third-party **Collect** plus first-party **Receive** (`-35%` cost, `+15%` cash claimed) + **Voice** + **Comply**.
- **Observed Tech Stack:** S3 + CloudFront + Netlify + AlpineJS 3.14 with strict HSTS/XFO/Permissions-Policy. Its CSP reveals live production dependencies on **Twilio WebSockets (`wss://*.twilio.com`)**, **Genesys PureCloud (`*.mypurecloud.com.au`)**, **Salesforce**, **FrontApp / Ably Realtime**, **Datadog**, and **Bugsnag**.

| Pros | Cons |
| :--- | :--- |
| Best-in-class empathetic consumer UX (4.8–4.9 stars) proving dignified digital nudges maximize liquidation without coercion. | **Zero India regulatory or FOS stack:** Built for US/AU/UK/EU markets—no RBI 08:00–19:00 enforcement, IIBF tracking, Hindi/regional dialects, or India field recovery. |
| Strong security header discipline and clean SaaS ecosystem integrations (Salesforce, Genesys, Twilio, Ably). | Receive is newly integrated post-acquisition; primarily structured around western FDCPA/GDPR regimes rather than Indian NBFC realities. |

---

### 4.7 TrueAccord (`trueaccord.com`, `docs.trueaccord.com`)

**Positioning & Scale:** US digital-first debt collection benchmark (`25M+` accounts/day, `95+` clients, `+25%` liquidation claimed, `4.6` stars across `1,637` Google reviews), powered by **HeartBeat™** decisioning and **Retain AI** on AWS ECS/EKS/RDS/DocumentDB.
- **Observed Tech Stack & Access Limits:** WordPress/Elementor on WP Engine + OpenResty + CloudFront. CSP `frame-ancestors` exposes **Twilio Flex (`flex.twilio.com`)**. Both `/app/login` (**HTTP 451** outside US) and `docs.trueaccord.com` (**password-locked**) restrict public visibility.

| Pros | Cons |
| :--- | :--- |
| Proven machine-learning channel/timing optimization (**HeartBeat™**) at huge digital consumer volume (25M+ accounts/day). | Pure US geo-fenced footprint (HTTP 451 outside US); **zero field-agent ops** and no Indian UPI/regional voice/RBI stack. |

---

### 4.8 Skit.ai (`skit.ai`)

**Positioning & Stack:** Specialized conversational Voice AI vendor running WP Engine/Cloudflare. Markets a **"Seven Specialists"** multi-agent voice architecture (*Manager, Collector, Analyst, Auditor, Coach, Scrubber, Tracer*) serving `53,000+` creditors and `$1B+` resolved, including India deployments (`₹600 Cr` collected on `₹732 Cr` portfolio, Hindi/regional languages).

| Pros | Cons |
| :--- | :--- |
| Modular multi-agent Voice AI architecture with explicit **Auditor/Scrubber** compliance roles and strong Indian + US voice proof points. | Point solution (Voice AI layer) rather than a full end-to-end Loan Recovery OS covering FOS GPS, state-by-state delinquency maps, or court/postal workflows. |

---

### 4.9 `collect.AI` (Germany, `collect.ai`) vs `CollectAI.in` (India, `collectai.in`)

Static and live portal inspection proved these are **two completely separate companies**:

1. **`collect.AI` (Germany — Aareal Bank Group):** Founded 2016 (Otto Group -> Aareal Bank), handles `€20B+` receivables across `260M` GDPR events.
   - **Observed Internals (`app.collect.ai`, `dashboardApi.js`, `env.js`, `iam.js`, REA):** React + MUI + Redux + **Apollo GraphQL** (`/graphql`) + **RTK Query** calling **`yarpi/`** and **`yarpi-core/`** endpoints (`/claim/kpi/overview`, `/claim/ttc/overview` Time-to-Collect, `/claim/contact-data/quality`, `/feedback/intent/overview`, `/feedback/nps/overview`, `/workflows/kpi/drilldown`) scoped via **`x-merchantid`** header; **AWS Cognito TOTP MFA** (`/cognito/totp-secret-code`); EU PostHog; `/env.js` reveals feature flag **`PROFETISA_OUTSTANDING_CLAIMS_PREDICTION`**.
   - **REA Static Metrics (`collect_ai_de`):** `10` files, `8` JS files (`1,455,044` bytes), `296,677` AST nodes, `713` findings, `0` parse failures; exposure audit found `0` exposed credentials, `2` `not_observed`, `7` `unknown` (11 skipped maps & 2 >262KB text members), `1` `not_assessed`.
2. **`CollectAI.in` (India):** Marketing site hosted on **Nginx** backed by PHP (`contact-submit.php`) with vanilla-JS illustrative calculators and unreplaced GA placeholders (`REPLACE_GA4_MEASUREMENT_ID`). No live SaaS web app was discovered.

| Platform | Pros | Cons |
| :--- | :--- | :--- |
| **`collect.AI` (DE)** | Strict GDPR + Aareal Bank compliance; crisp **Time-to-Collect (TTC)** & **Dispute/NPS analytics**; clean Cognito MFA & multi-tenant GraphQL/REST split. | European DACH focus; lacks Indian vernacular voice, UPI/Speedpost, and physical FOS tooling. |
| **`CollectAI.in` (IN)** | Clean lightweight India landing narrative. | Static PHP brochure site with placeholder GA tag (`REPLACE_GA4_MEASUREMENT_ID`) and no verifiable live collection SaaS engine. |

---

## 5. Master Competitor Comparison Matrix

| Platform | Primary Market | Observed Frontend / Cloud Stack | AI & Voice Architecture | Compliance & FOS Support | Primary Structural Vulnerability / Gap |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Credgenics** | India Enterprise | Webflow + Cloudflare; React/Webpack SPA + MSAL v2.35 + 37+ `apiprod` services; Ozonetel/AyeFin CTI | CG Swara Voice AI + `/vernac` + `/datascience` + `/ai` | 18k+ pin codes (CG Setu), India Post LRN, eCourts CNR | Heavy enterprise complexity; third-party iframe CTI reliance; costly for mid/small lenders |
| **DPDzero** | India Digital / NBFC | Webflow + Cloudflare; Vue 3 + Vuetify + Pinia + Vue Flow + JsSIP (WebRTC); Vite/Rolldown | **Tara** (workflows) + **Tenali** (copilot/roster) + Dial-Sense Voice AI (8+ langs) | Live barge-in (`/join`), `/agent-location`, native FOS app, break tracking | Client-side IP whitelist (`ipify.org`) & `localStorage` `permissions` caching |
| **Credit Nirvana** | India / Global Banks (Perfios) | WordPress + Elementor 4.4.2 + Apache/2.4.71 Debian (marketing missing HSTS/XFO) | **ORCA** strategy + **Maestro** (`<330ms`, 11 langs, Co-Browsing) | Enterprise bank suite (20 modules, Perfios integration) | **CVE-2026-110474 & 110475 (6.6M accounts breached)**; live FAQ `Lorem ipsum` |
| **Spocto X / Yubi** | India Enterprise | `spocto.com` WP (dup jQuery/BS) vs `go-yubi.com` Astro v6.2.2 strict CSP; Java/Temporal | **Spocto Score**, **YuVoice**, **YuVin** video, **YuCI** QA | **Vigil** (RBI GRC) + **Smart Legal** + Call/Field Plus | Legacy fragmentation on `spocto.com`; heavyweight Yubi procurement |
| **Nucleus `mCollect`** | Tier-1 Core Banks | Enterprise Java/LMS + Android offline FOS | Basic rule/route allocation | Deep CBS audit trail, offline receipts, QR/UPI | Legacy UX & slow innovation cycle |
| **InDebted / Receive** | US / UK / AU / EU | S3 + CloudFront + Netlify + AlpineJS; Twilio WS, Genesys, Salesforce, Ably | Receive / Voice ML + Comply | Consumer-first ethical UX (4.8–4.9 stars); GDPR/FDCPA | **No India RBI/IIBF/FOS/regional UPI stack** |
| **TrueAccord** | US Digital Retail | WP Engine + OpenResty + CloudFront; AWS ECS/EKS; Twilio Flex | **HeartBeat™** + **Retain AI** | FDCPA/Reg F digital consent & self-serve portal | Geo-locked (HTTP 451 outside US); **zero field ops** |
| **Skit.ai** | India & US Voice | WP Engine + Cloudflare | "Seven Specialists" Voice AI | Built-in **Auditor & Scrubber** roles; Hindi/regional voice | Voice point solution only—no LMS, FOS GPS, or state risk OS |
| **`collect.AI` (DE)** | DACH / Europe | React + MUI + Redux + Apollo GraphQL + RTK Query (`yarpi/`); AWS Cognito MFA | **PROFETISA** claim prediction + scenario designer | Strict GDPR (260M events), bank-grade MFA & TOTP | No India collections/FOS/RBI capabilities |
| **`RecoverQ` (Team Aether)** | Hackathon MVP (India) | React 18/Vite SPA + Express/Node backend + shared `@recoveriq/shared-types` | Rule-based Explainable Risk Score + Sentiment prototype | **08:00–19:00 IST** window guard, IIBF/consent banner, role masking UI | Key PS features simulated/missing (live voice STT, GPS, gateway PayLinks, offline sync, server RBAC) |

---

## 6. Deep Audit of `RecoverQ` (`C:\Users\YASH\AIGaming\RecoverQ`)

### 6.1 17-Point Quasar 5.0 PS-001 Traceability Matrix

Applying the **Reality Checker** standard ("NEEDS WORK by default unless backed by verified runtime code"), here is the honest status of every Essential Requirement in `FINTECH.pdf` across `RecoverQ`'s frontend (`src/`) and backend (`backend/RecoverIQ_fix_batch1/`):

| # | PS-001 Essential Requirement | Audit Status | Evidence Observed in Codebase |
| :-: | :--- | :--- | :--- |
| 1 | End-to-end digital + field recovery platform | **PARTIAL** | Console + Landing + Express API cover core case CRUD, risk scoring, and visit logging; field dispatch lacks real mobile sync/route automation. |
| 2 | Early default risk detection & delinquency flagging | **LIVE** | Backend `services/riskAvailability.ts` + `tests/riskAndCurrency.test.ts` + deterministic explainable factor breakdown implemented. |
| 3 | Automated missed-EMI trigger logic (configurable N+ missed EMIs) | **PARTIAL** | Backend processes missed-EMI counts in scoring/cases, but lacks an admin **configurable threshold UI** (e.g. change `N=2` EMIs -> auto-escalate rule builder). |
| 4 | State-by-state & city sentiment / delinquency analytics | **SIMULATED** | Frontend uses a hardcoded `STATES` array rather than dynamic DB-aggregated state/city risk & NLP sentiment telemetry. |
| 5 | Omnichannel outreach triggers (WhatsApp, SMS, Email, IVR/Calls) | **PARTIAL** | Interaction logs & communication workflows exist in console/API, but real provider webhooks (WhatsApp BSP / telephony dialer) are stubbed/mocked. |
| 6 | Automated PayLink generation + payment receipts | **SIMULATED** | UI supports payment action concepts, but lacks live Razorpay/Cashfree/UPI PayLink generation, signed receipt PDFs, and **idempotent webhook reconciliation**. |
| 7 | Regional language support & Voice-to-Text sentiment logging | **SIMULATED** | Landing `ScenePhone` plays a **900ms fake timer animation** (`RecoverIQLanding.tsx`); console (`RecoverCasesConsole.tsx`) only accepts manual text entry—no Web Speech/Whisper STT or multi-language translation. |
| 8 | FOS (Field Agent) check-in & live GPS verification | **PARTIAL** | Visit check-ins can be logged via console forms, but **live browser `navigator.geolocation` GPS capture** & geofence/photo proof checks are absent. |
| 9 | Smart pin-code / geography-based case allocation | **MISSING** | No automated pin-code clustering, agent capacity/IIBF matching, or shift-routing engine exists yet. |
| 10 | Explainable risk scoring ("Why is score X?") | **LIVE** | Deterministic factor weights + availability breakdown returned and rendered cleanly (`risk_currency_preflight.sql`, `recoveryCases.ts`). |
| 11 | Strictly enforced INR currency & availability invariants | **LIVE** | Verified by unit tests (`tests/riskAndCurrency.test.ts`) and SQL preflight checks (`risk_currency_preflight.sql`). |
| 12 | RBI compliant calling window (`08:00–19:00 IST`) | **LIVE** | Server/frontend time-window enforcement checks IST `08:00–19:00` before permitting contact actions. |
| 13 | Agent compliance tracking (IIBF certification & audit logs) | **PARTIAL** | Compliance fields & audit timelines appear in models/UI, but lack strict hard-block assignment gates when IIBF cert is expired or authorization PDF is missing. |
| 14 | Role-based access control (Admin / Manager / Legal / Field Agent) | **PARTIAL (UI ONLY)** | Frontend performs **role masking** across views, but **server-side cryptographic RBAC / JWT middleware enforcement** is missing or weak against header/role tampering. |
| 15 | Recovery analytics dashboard (Liquidation, PTP, Roll-Rate) | **LIVE** | Case metrics, statuses, and analytics visualizations render in `RecoverCasesConsole.tsx` backed by `recoveryCasesApi.ts`. |
| 16 | Offline-first FOS mobile sync (low-connectivity areas) | **MISSING** | No **IndexedDB** local queue or **Service Worker** background mutation sync when field agents drop offline. |
| 17 | Secure deployment & audit-ready data protection | **PARTIAL** | `rea audit-release-exposure` on `RecoverQ\dist` found `0` exposed credentials (`2` `not_observed`, `7` `unknown`, `1` `not_assessed`), yet missing real JWT auth & server RBAC prevents production sign-off. |

### 6.2 SWOT Analysis (`RecoverQ` vs Incumbents)

| **Strengths (Internal)** | **Weaknesses (Internal)** |
| :--- | :--- |
| - Clean shared TypeScript contracts (`@recoveriq/shared-types`) across frontend and Express API.<br>- Deterministic, explainable risk scoring + verified INR/availability tests (`tests/riskAndCurrency.test.ts`).<br>- Built-in RBI `08:00–19:00 IST` window enforcement + modern editorial UI avoiding generic fintech template clutter. | - Critical hackathon demo risks: hardcoded `STATES`, 900ms fake voice timer in `ScenePhone`, no real GPS capture, no live PayLink webhooks.<br>- UI-only role masking without hard server-enforced JWT RBAC (vulnerable to the exact class of trust failure seen in DPDzero/Credit Nirvana).<br>- Zero offline IndexedDB/SW resilience for rural/semi-urban FOS visits. |
| **Opportunities (External)** | **Threats (External)** |
| - **Credit Nirvana's 6.6M-account breach** & **Jan 1, 2027 RBI directions** make *"Security + Provable Non-Harassment Compliance"* the #1 CISO/CRO buying criteria.<br>- Mid-market NBFCs & digital lenders priced out of Credgenics (`₹220 Cr` enterprise lock-in) need fast-deploying transparent SaaS.<br>- TrueAccord/InDebted do not operate in India, leaving empathetic self-serve negotiation under-built for UPI/WhatsApp India. | - Credgenics (`18k+` pin codes, `37+` services) and DPDzero (`213` endpoints, JsSIP + Tara/Tenali) iterate rapidly and lock in lenders.<br>- Regulatory penalties on vicarious lender liability mean CISOs will reject any demo platform lacking cryptographic auditability and RBAC. |

---

## 7. Blue-Ocean Positioning & Actionable Roadmap for Team Aether

### 7.1 Strategic Positioning: *"The Glass-Box, Compliance-Verified Recovery OS"*

Do **not** pitch `RecoverQ` as *"another AI dialer that makes 20 lakh calls a day."* DPDzero and Credgenics already fight that Red-Ocean volume war, and RBI's 2027 rules + Nov 2026 public backlash punish aggressive call blasting.

Instead, position `RecoverQ` around **Three Competitor-Derived Differentiators**:
1. **Zero-Trust Security by Design (Anti-Credit-Nirvana Moat):** Every endpoint validates signed short-lived **HttpOnly JWT claims**, never `localStorage` permission flags (DPDzero gap) or client-supplied `userName` / `CN-Token` headers (Credit Nirvana CVE-2026-110475), with field-level PII redaction for FOS views.
2. **Pre-Action Cryptographic Compliance Firewall (Anti-Harassment Moat):** Inspired by Spocto's *Vigil/YuCI* and Skit's *Auditor/Scrubber*, enforce RBI rules **in code before dispatch**: fail-closed `08:00–19:00 IST` lock, automatic daily contact-frequency caps per borrower, mandatory active IIBF credential check, and immutable borrower-consent audit trails.
3. **Empathetic Self-Serve First (InDebted/TrueAccord Localized for UPI India):** Pair explainable delinquency drivers with dignity-first **WhatsApp/UPI interactive hardship & PayLink negotiation** (Time-to-Collect & Sentiment tracking inspired by `collect.AI`'s `yarpi/` analytics) before escalating to a human FOS visit.

### 7.2 Prioritized Execution Roadmap

#### Priority 0 (Pre-Hackathon Pitch / Demo Blockers — High Jury Impact)
1. **Replace Simulated `ScenePhone` & Text-Only Intake with Real Browser STT + Sentiment:** Integrate Web Speech API / Whisper fallback directly inside `RecoverCasesConsole.tsx` supporting English/Hindi/regional selection (`hi-IN`, `mr-IN`, `ta-IN`, `en-IN`), logging transcript + detected stress/dispute keywords.
2. **Dynamic DB-Backed State Sentiment (`STATES` Removal) + Pin-Code Mapper:** Aggregate real case delinquency + interaction sentiment per state/city from Postgres/API instead of the hardcoded `STATES` constant, and add deterministic pin-code + IIBF-expiry agent matching.
3. **Live Browser GPS Check-In + Mock-Webhook Payment Flow:** Capture `navigator.geolocation` lat/lng + accuracy radius on FOS check-ins, and wire an end-to-end **UPI QR / PayLink generator + idempotent webhook simulator (`Idempotency-Key`)** generating downloadable stamped receipts.
4. **Hard Server-Side JWT RBAC:** Replace UI-only role masking with Express RBAC middleware verifying signed JWT claims per route (`ADMIN`, `MANAGER`, `LEGAL`, `FIELD_AGENT`) and stripping unauthorized borrower contact/KYC fields from `FIELD_AGENT` payloads.

#### Priority 1 (Post-Hackathon Production Pilot Readiness)
5. **Configurable Rule Engine UI:** Expose an admin builder for missed-EMI thresholds (`N+ EMIs`), quiet-hour overrides (blocked > `19:00`), and cooling-off intervals per risk cohort.
6. **Offline-First FOS Progressive Web App (PWA):** Implement **IndexedDB** (`idb`) mutation queuing + Service Worker background sync for rural check-ins and receipts when connectivity drops.
7. **Browser-Native WebRTC Calling + Automated PII Redaction:** Adopt DPDzero's lightweight JsSIP/WebRTC pattern (avoiding third-party iframe CTI leaks) with automated audio sentiment + abuse detection flagging RBI violations in real time.

#### Priority 2 (Enterprise Moat)
8. **Legal & Postal Automation:** Add eCourts CNR status hooks, India Post LRN notice tracking, and signed S3/object-storage evidence bundles matching Credgenics' legal auditability without its 37-service sprawl.

---

## 8. Evidence & Artifact Index

All raw telemetry, scripts, static extracts, and tool outputs generated during this investigation remain stored cleanly outside the application source tree:

- **`last30days` Research Dumps:**
  - `C:\Users\YASH\Documents\Last30Days\ai-debt-collection-platforms-india-credgenics-dpdzero-rbi-raw.md` (`13,916` B)
  - `C:\Users\YASH\Documents\Last30Days\trueaccord-indebted-receeve-debt-collection-raw.md` (`3,422` B)
  - `C:\Users\YASH\Documents\Last30Days\rbi-digital-lending-recovery-agents-india-raw.md` (`210` lines)
- **Live HTTP/CSP Probes, Downloaded Rival Bundles & Extracted Route Inventories:**
  - `C:\Users\YASH\.gemini\antigravity\brain\f83bb149-193b-46a2-9c18-e09b87a823fb\scratch\rival-bundles\portal_probes.json`
  - `C:\Users\YASH\.gemini\antigravity\brain\f83bb149-193b-46a2-9c18-e09b87a823fb\scratch\rea-outputs\bundle_static_extract.json`
  - `C:\Users\YASH\.gemini\antigravity\brain\f83bb149-193b-46a2-9c18-e09b87a823fb\scratch\rea-outputs\dpdzero_routes.txt` (`213` endpoints)
  - `C:\Users\YASH\.gemini\antigravity\brain\f83bb149-193b-46a2-9c18-e09b87a823fb\scratch\rea-outputs\credgenics_routes_v2.json` (`41` URLs, `18` `/v1/` routes, `14` `/v2`/`/v3/` routes)
- **REA (`7.0.0`) Exposure Audits & JS Application Analyses:**
  - `recoveriq_exposure.json`, `credgenics_exposure.json`, `dpdzero_exposure.json`, `collectai_de_exposure.json`
  - `recoveriq_summary.json`, `credgenics_summary.json`, `dpdzero_analysis.json`, `collectai_de_analysis.json`, `collectai_in_summary.json`
