# RecoverIQ Landing — Full Pinned 3D Z-Corridor ("Walk-In") Design Spec

**Date:** 2026-12-06  
**Target Repo / App:** `C:\Users\YASH\AIGaming\RecoverQ` (`apps/landing`)  
**Scope:** Project-sized motion and spatial architecture upgrade for [RecoverIQLanding.tsx](file:///C:/Users/YASH/AIGaming/RecoverQ/apps/landing/src/components/RecoverIQLanding.tsx)  
**Lockfile Reference:** [DESIGN.md](file:///C:/Users/YASH/AIGaming/RecoverQ/DESIGN.md)

---

## 1. Intent & Why

Currently, [RecoverIQLanding.tsx](file:///C:/Users/YASH/AIGaming/RecoverQ/apps/landing/src/components/RecoverIQLanding.tsx#L1867-L1940) uses classic top-to-bottom ("up and down") GSAP `ScrollTrigger` animations: headlines rise vertically from line masks (`yPercent: 118`), cards enter upward (`y: 34` / `y: 60`), hero float cards parallax up (`y: -70`), and the hero console tilts flat as the document scrolls down.

The goal of this redesign is to replace the vertical up-and-down scroll feel with an uninterrupted **walk-in camera effect** ("Structure A"): as the visitor scrolls, they move **forward along the Z-axis** through RecoverIQ's story, live console, core pillars, compliance guarantees, FAQ, and closing footer—as if walking step by step into the platform itself.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Forward Z-Axis Walk-In Feel:** Scrolling down advances the camera forward along Z (`translateZ` + `scale` + `perspective` + crisp depth focus) from one spatial station to the next.
- **Zero Interactive Regression:** Every interactive widget inside the landing page—`HeroPreviewDashboard` (account tabs, internal transfer simulator, range chart), `EscalationMeterSection` (DPD and Missed EMIs sliders), `Coverage` slider, `Pricing` add-on & portfolio stepper, `Faq` accordions, and `Cta` email morph—remains 100% functional at its station.
- **Working Anchors & Waypoint Navigation:** Top navigation links (`#features`, `#coverage`, `#pricing`, `#resources`, `#faq`, `#get-started`) and footer links smoothly move the camera directly to the target station's scroll offset instead of breaking under `position: fixed`/pinned positioning.
- **Accessibility & Mobile Safety:** Full `prefers-reduced-motion: reduce` support and clean `< 900px` narrow-viewport fallback so mobile readers never wrestle with clipped 3D planes.

### Non-Goals
- Redesigning `apps/portal` (`RecoverCases`, auth, borrower PayLink) or changing backend/API isolation boundaries.
- Replacing RecoverIQ's warm paper (`#f5f4ee`) and deep obsidian-teal (`#0c2f35`) brand palette with dark-mode neon or heavy WebGL/Three.js dependencies (GSAP `ScrollTrigger` + CSS 3D transforms already in `package.json` deliver sharper DOM typography and crisp interactive React controls).
- Changing any copy, metrics, or prop signatures on `TealTreasuryLandingProps` in [App.tsx](file:///C:/Users/YASH/AIGaming/RecoverQ/apps/landing/src/App.tsx).

### Anti-Goals
- **Unclickable / drifting interactive forms:** Widgets flying past without a steady dwell plateau at `Z = 0`, making sliders or buttons hard to click.
- **Tall-section clipping on 720px–800px laptop viewports:** Cramming Hero Headline + 650px Dashboard into one `100vh` slot or clipping the `.ttl-bigmark` footer wordmark.
- **Broken keyboard / Playwright focus:** Hiding off-screen stations with `display: none` or `visibility: hidden` such that anchor targets, Tab navigation, or DOM queries break.

---

## 3. Constraints

1. **Brand & Lockfile Compliance (`DESIGN.md`):** Preserve `--rq-page: #f5f4ee`, `--rq-paper: #ffffff`, `--rq-deep: #0c2f35`, `--rq-gold: #726321`, `--rq-lilac: #cdc8f6`, crisp `1px solid var(--rq-rule)` hairline borders, and tabular numbers. No uncoordinated neon glows.
2. **Landing Isolation (`tests/landing/landing_isolation.test.tsx`):** `apps/landing/src` must contain zero references to `RecoverCasesConsole`, `recoveryCasesApi`, `BackendConfigBar`, `/api/v1`, `@supabase/supabase-js`, or `VITE_SUPABASE_`.
3. **E2E Compatibility & Deliberate Test Updates (`tests/e2e/cold_verify_split.spec.ts`):**
   - `window.scrollTo(0, document.body.scrollHeight)` must settle the Footer station (`S11`) cleanly at `Z = 0` (`scale = 1, opacity = 1`) with `.ttl-bigmark span` completely visible and unclipped (`maxSpanBottom <= boxBottom + 4`).
   - All existing interactive targets (`Staff Login`, `Borrower Pay Demo`, `Days Past Due`, `Missed EMIs`, `escalation-channel`, `escalation-default-flag`) remain mounted in the DOM (no conditional unmounting of off-screen stations).
   - **Test Update Policy (My Call — Settled from Builder Check):** Because non-active background stations in a pinned 3D corridor use `opacity: 0` and `pointer-events: none` until approached, Playwright `.fill()` on `S4` sliders (`Days Past Due`, `Missed EMIs`) at `scrollY = 0` would rightly fail visibility checks. Update `tests/e2e/cold_verify_split.spec.ts` (lines 24–35) to click the `#previews` waypoint (or jump to `S4`) before interacting with the sliders, and wait for the Footer station (`S11`) to reach `data-active="true"` after scrolling to bottom before measuring `.ttl-bigmark span` bounds.
4. **No New Heavy Dependencies:** Implement using existing `react`, `gsap`, and `gsap/ScrollTrigger`.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Outcome |
| --- | --- | --- | --- |
| **Option 1: Hybrid Scroll + Z-Depth Sections** | Native vertical scroll; sections scale/translate forward into view instead of rising on `y`. | Preserves simple vertical spacing, but still feels partially like scrolling down a page rather than flying through stations. | Not chosen |
| **Option 2B: Top Showcase Corridor + Scroll Bottom** | Pinned 3D corridor for Hero/Benefits/Pillars, normal scroll for Pricing/FAQ/Footer. | Gives FAQ/Footer natural height, but breaks spatial continuity halfway down the page. | Not chosen |
| **Option 2A: Whole-Page Pinned 3D Z-Corridor (Selected)** | Entire landing page becomes sequential Z-stations inside one pinned `100dvh` 3D stage with dwell plateaus, station snaps, waypoint rail, and mobile/reduced-motion fallback. | True continuous walk-in experience from Hero to Footer; requires splitting Hero Headline and Console, compacting tall stations safely, and routing `#anchor` links to timeline offsets. | **Selected** |

---

## 5. Station Architecture (12 Spatial Stations)

To prevent vertical clipping inside a `100dvh` (`calc(100dvh - 64px)` below `.ttl-nav`) pinned corridor on standard `1280x800` / `1440x900` screens, the hero headline and 650px console bezel are split into two opening stations, and all existing bands map sequentially to 12 stations (`S0`–`S11`):

| # | Station ID (`data-station`) | Anchor (`data-sec`) | Contents | Visual Tone |
| --- | --- | --- | --- | --- |
| 0 | `hero-entry` | `dashboard` (top) | Hero eyebrow glow, perspective architectural grid, `*Every overdue case, one intelligent trail*` headline, copy & primary/secondary CTAs, plus subtle scroll-forward cue | Light `#f5f4ee` |
| 1 | `console-stage` | `console` | Interactive `HeroPreviewDashboard` (`ttl-device-wrap`) + floating `Case reallocation` & `Gateway settlement` cards scaled cleanly to fit `<= 82vh` | Light `#f5f4ee` |
| 2 | `benefits` | `benefits` | *"Why RecoverIQ"* word-reveal statement + 3 `StatTile` counters (`1`, `100%`, `4`) | Light `#f5f4ee` |
| 3 | `pillars` | `features` | **Multi-beat station (3 sub-beats `01 -> 02 -> 03`):** Sticky split layout where walking forward steps through Pillar 1 (`Risk-Based Prioritisation`), Pillar 2 (`Field Enablement & GPS`), and Pillar 3 (`Manager & Sentiment Visibility`) with live scene transitions | Light `#f5f4ee` + Dark phone scene |
| 4 | `architecture-previews` | `previews` | Interactive `EscalationMeterSection` (DPD + Missed EMIs sliders) + `HalftoneSentimentCard` + `AuditLatticePreview` side-by-side grid | Light `#f5f4ee` + Deep `#0c2f35` |
| 5 | `coverage` | `coverage` | Compliance guarantees 4-column strip + interactive Coverage/Allocation dot matrix calculator | Light `#f5f4ee` |
| 6 | `pricing` | `pricing` | *"Business Model — B2B SaaS"* dark obsidian-teal capsule (`#0c2f35`), 3 checklist items, collapsible Architecture accordion, and portfolio cost comparison bar | Deep `#0c2f35` |
| 7 | `faq` | `faq` | *"Problem statement & platform details"* + 6-item compact `<details>` accordion grid (styled comfortably to stay within viewport bounds with internal safe overflow if all 6 are expanded simultaneously) | Light `#f5f4ee` |
| 8 | `cta` | `get-started` | Pointer-lit *"Ready to unify your recovery operations?"* card with morphing email request pill | Soft Glow Mesh |
| 9 | `operating` | `operating` | *"Modular, auditable shared-record stack"* card + scroll-driven rotating radial `Dial` synced directly to corridor Z-progress | Deep `#0c2f35` |
| 10 | `resources` | `resources` | *Team Aether · Quasar 5.0* 4-card Architecture, Market & Impact gallery fanning outward along subtle X/Z offsets as you walk in | Light `#f5f4ee` + Deep cards |
| 11 | `footer` | `footer` | 5-column link grid, legal disclosures, and rising/entering `RecoverIQ` `.ttl-bigmark` wordmark pinned cleanly at full rest at `progress = 1` | Light `#f5f4ee` |

### Viewport Fitting Rule Inside Stations (My Call — Builder Verified)
- Each `.ttl-corridor-station` renders inside `.ttl-corridor-stage` (`height: calc(100dvh - 64px); top: 64px`) on desktop (`>= 900px` with motion enabled).
- Station inner content wraps in a `.ttl-station-inner` flex/grid frame centered vertically with `max-height: 100%` and `overflow-y: auto; overscroll-behavior: contain` only as a safety valve on very short windows (`height < 740px`), while compacting vertical margins for `console-stage`, `coverage`, `pricing`, and `faq` at `<= 820px` viewport height so **zero scrollbars appear on normal `1280x800` and `1440x900` screens**.

---

## 6. 3D Corridor Motion Physics, Depth Cues & Scroll Runway

### Runway & GSAP Master Timeline
- **Dynamic Station Discovery (My Call):** Build the corridor timeline dynamically from currently mounted `[data-station]` elements inside `.ttl-corridor-stage` so optional/nullable props on `TealTreasuryLandingProps` (e.g., `pricing={null}` or `faq={null}`) omit their station cleanly without empty scroll gaps.
- Outer wrapper `.ttl-corridor-runway` computes deterministic scroll runway (`~950px` per standard station, `~1600px` for the 3-beat `pillars` station when mounted) pinned via ScrollTrigger (`pin: ".ttl-corridor-viewport"`, `scrub: 0.35`, `anticipatePin: 1`) inside `gsap.matchMedia()` for `(min-width: 900px) and (prefers-reduced-motion: no-preference)`.

### Station-Active Sub-Animations (My Call)
- Inside a pinned `100dvh` stage, standard viewport `IntersectionObserver` triggers (such as `StatTile` count-up, `.ttl-bword` word ink-in, `.ttl-price-check` checkmarks, `.ttl-dial` rotation, and 3 Core Pillars `setFeat`) would otherwise fire prematurely at `scrollY = 0` while stations are hidden in deep Z-space.
- Each station exposes `data-active="true"` while its Z-envelope is centered at `Z = 0`; `StatTile`, `.ttl-price-check`, `.ttl-bword`, `.ttl-dial`, and the `pillars` (`01 -> 02 -> 03`) index synchronize directly with the master corridor timeline and station-active state in desktop corridor mode (keeping `IntersectionObserver` active for mobile/reduced-motion vertical mode).

### Per-Station Z-Transform Envelope
Every station passes through **4 distinct Z-phases** along a `perspective(1200px)` camera container (`transform-style: preserve-3d`):
1. **Far Horizon (`-2` to `-1` distance):** `translateZ(-780px)`, `scale(0.62)`, `opacity: 0`, `filter: blur(5px)`, `pointer-events: none`.
2. **Walk-In Approach (`-1` to `0`):** Eases forward along Z (`translateZ(-780px -> 0px)`), sharpens (`blur(5px -> 0px)`), rises from `opacity: 0 -> 1`.
3. **Interactive Dwell Plateau (`Z = 0`):** Holds completely flat and steady (`translateZ(0px)`, `scale(1)`, `opacity: 1`, `filter: none`, `pointer-events: auto`) for `~35%` of the station's scroll slice. Interactive buttons, sliders, forms, and accordions feel rock-solid here.
4. **Pass-Camera Exit (`0` to `+1`):** Walks forward past the viewer (`translateZ(0px -> +340px)`, subtle `scale(1 -> 1.12)`, `opacity: 1 -> 0`, `pointer-events: none`), handing focus immediately to the next station arriving from behind it (`overlap` cross-fade so the stage is never blank).
   - **Exception for `S0` (Hero Entry):** Starts already at `Z = 0` (`opacity: 1`) on initial page load so First Contentful Paint is instant with zero hidden-hero delay, then walks forward (`0 -> +340px`) as soon as scrolling begins.
   - **Exception for `S11` (Footer):** Enters from `Z = -600px -> 0px` and **stays rested at `Z = 0`** at `scrollProgress = 1` (never exits off-camera) so `RecoverIQ` `.ttl-bigmark` remains unclipped at bottom scroll.

### Subtle Architectural Depth Cues
Matching RecoverIQ's `editorial-minimal` paper aesthetic (`DESIGN.md`), depth perception is reinforced without neon clutter:
- Subtle vanishing-point floor/perspective grid lines (`.ttl-corridor-grid`) baked in `--ttl-rule` (`#e2e0d6` at low opacity) that subtly pulse/advance `background-position` synced to scroll velocity.
- Background theme polarity gently cross-transitions canvas surface when entering dark station `S6` (`pricing`) and settles back to warm `#f5f4ee` afterward.

### Snapping Behavior
- Soft `ScrollTrigger.snap` (`directional: true`, `delay: 0.14`, `duration: { min: 0.25, max: 0.5 }`, `ease: "power2.out"`) snaps gently toward the nearest station's **dwell-plateau center** (with the final snap target anchored cleanly at `progress = 1.0` for `S11` Footer, plus each of the 3 sub-beats inside `pillars`), only after user wheel/drag input stops.

---

## 7. Navigation, Waypoint Rail & Accessibility

### Station Map & Anchor Routing (`go()`)
- A deterministic `STATION_OFFSETS` map (populated from the master timeline's station center labels, e.g., `dashboard`, `console`, `benefits`, `features`, `previews`, `coverage`, `pricing`, `faq`, `get-started`, `operating`, `resources`, `footer`) replaces naive `el.scrollIntoView()` in desktop corridor mode:
  - Clicking `#features`, `#coverage`, `#pricing`, `#resources`, `#faq`, or `#get-started` computes the exact scroll `Y` position for that label on the `ScrollTrigger` instance (`st.labelToScroll(id)`) and runs `window.scrollTo({ top: targetY, behavior: reduced ? "auto" : "smooth" })`.
  - `#get-started` continues to trigger `setCtaSignal((s) => s + 1)` to morph the CTA button into the email field.

### Right-Edge Waypoint Depth Rail
- Slim vertical depth rail fixed on the right edge (`desktop >= 900px`) showing the 12 stations (`01`..`12`) with concise label tooltips (`Overview`, `Console`, `Why`, `Pillars`, `Simulator`, `Compliance`, `Model`, `FAQ`, `Pilot`, `Stack`, `Briefs`, `Footer`).
- Clicking any dot jumps smoothly via `go("#<station>")`; active station dot highlights in `--ttl-gold` / `--ttl-ink` and updates `aria-current="step"`.

### Keyboard, Screen Reader & Focus Safety
- **Active Pointer & Focus Routing (My Call):** Keep all mounted stations in the DOM without `display: none` or `visibility: hidden` so landmark/heading structure and anchor IDs remain intact. Inactive background/passed stations apply `pointer-events: none` and `aria-hidden="true"` cleanly outside their dwell window—while a `focusin` listener on `.ttl-corridor-stage` detects keyboard `Tab` or programmatic focus entering any station and smoothly scrolls `window` to that station's dwell center (clearing `aria-hidden` and enabling `pointer-events: auto` immediately).
- Additionally, add `ArrowDown` / `ArrowUp` / `PageDown` / `PageUp` station stepping when focus is on the waypoint rail (without intercepting sliders, `<input>`, `<select>`, or buttons).

### Mobile (`<= 899px`) & `prefers-reduced-motion: reduce` Fallback
- Below `900px` **or** when `(prefers-reduced-motion: reduce)` matches:
  - The 3D pinned corridor and `~12,500px` runway turn off cleanly via `gsap.matchMedia()`.
  - `.ttl-corridor-station` flows as a normal responsive vertical stack (`position: relative; height: auto; transform: none; opacity: 1; filter: none; pointer-events: auto`), hiding the desktop waypoint rail and letting native vertical scrolling + `el.scrollIntoView()` run untouched.
  - On narrow screens (`<= 899px`) with motion allowed, sections keep lightweight forward `scale(0.95 -> 1)` / `opacity` reveals instead of heavy pinned `100vh` 3D cages.

---

## 8. Implementation Boundaries (Left to the Builder)

- Whether to decompose corridor timeline orchestration and station metadata into a focused helper module (e.g., `apps/landing/src/components/corridorTimeline.ts`) vs keeping JSX/CSS modular inside `apps/landing/src/components/` is left to the builder (encouraged to extract the timeline/station-config helper to keep `RecoverIQLanding.tsx` maintainable).
- Exact Z-distance constants (`-780px`..`+340px`), blur curve (`5px`..`0px`), and `dwell` percentages may be fine-tuned during visual Playwright verification at `1280x800` and `1440x900` so transitions feel weighted and fast without blur fatigue.
- Update or extend `tests/landing/` and `tests/e2e/cold_verify_split.spec.ts` as needed to cover corridor waypoint jumps (`#features`, `#faq`, `#get-started`), slider interaction inside the `previews` station, and `.ttl-bigmark` visibility at `scrollHeight`.
