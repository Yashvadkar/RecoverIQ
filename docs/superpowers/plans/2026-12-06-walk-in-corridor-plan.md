# RecoverIQ Landing — Full Pinned 3D Z-Corridor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform [RecoverIQLanding.tsx](file:///C:/Users/YASH/AIGaming/RecoverQ/apps/landing/src/components/RecoverIQLanding.tsx) from vertical up-and-down scrolling into a whole-page pinned 3D Z-corridor ("walk-in" camera fly-through) with 12 spatial stations, interactive dwell plateaus, anchor/rail navigation, and responsive mobile/reduced-motion fallbacks.

**Architecture:** Extract pure station catalog resolution, normalized timeline slice math (`0..1`), and the GSAP + ScrollTrigger pinned 3D master timeline builder into `apps/landing/src/components/corridorTimeline.ts`. Add an accessible `WaypointRail` component (`apps/landing/src/components/WaypointRail.tsx`), refactor `RecoverIQLanding.tsx` to wrap its 12 stations (`S0`–`S11`) inside a pinned `100dvh - 64px` 3D stage on `>= 900px` screens with station-active sub-animations and compact laptop viewport styling, and update `tests/e2e/cold_verify_split.spec.ts` for corridor navigation and settle timing.

**Tech Stack:** React 19, TypeScript ~5.7.2, GSAP ^3.12.7 (`ScrollTrigger`), Vitest ^3.1.1 + Testing Library (`jsdom`), Playwright ^1.52.0.

**Spec:** [2026-12-06-walk-in-corridor-design.md](file:///C:/Users/YASH/AIGaming/RecoverQ/docs/superpowers/specs/2026-12-06-walk-in-corridor-design.md)

## Global Constraints

- Brand & Lockfile (`DESIGN.md`): Preserve `--rq-page: #f5f4ee`, `--rq-paper: #ffffff`, `--rq-deep: #0c2f35`, `--rq-gold: #726321`, `--rq-lilac: #cdc8f6`, crisp `1px solid var(--rq-rule)` borders, and tabular numbers; zero uncoordinated neon glows.
- Landing Isolation (`tests/landing/landing_isolation.test.tsx`): `apps/landing/src` must contain zero references to `RecoverCasesConsole`, `recoveryCasesApi`, `BackendConfigBar`, `/api/v1`, `@supabase/supabase-js`, or `VITE_SUPABASE_`.
- Zero New Heavy Dependencies: Use existing `react`, `gsap`, and `gsap/ScrollTrigger` only.
- Prop Compatibility: Keep `TealTreasuryLandingProps` in `RecoverIQLanding.tsx` and props passed by `apps/landing/src/App.tsx` unchanged.
- Reduced Motion & Narrow Viewports: Disable pinned 3D corridor below `900px` or when `(prefers-reduced-motion: reduce)` matches; fall back cleanly to vertical layout with lightweight motion.
- Footer Integrity: At `window.scrollTo(0, document.body.scrollHeight)`, the Footer station (`footer` / `S11`) must sit settled at `Z = 0`, `scale = 1`, `opacity = 1`, with `.ttl-bigmark span` unclipped (`maxSpanBottom <= boxBottom + 4`).

## Review Focus

- **Nullable section props (`benefits={null}`, `pricing={null}`, etc.):** `computeCorridorLayout` must dynamically compute contiguous `0..1` slices for whatever subset of `[data-station]` nodes is mounted, keeping the first station docked at `Z = 0` at start and the final mounted station resting cleanly at `Z = 0` at `progress = 1.0`. (Pinned in Task 1.)
- **Legacy anchor hash aliases (`#top`, `#dashboard`, `#features`, `#get-started`):** Nav links and footer links use legacy `data-sec` IDs; `resolveStationKey` must normalize aliases cleanly to matching `data-station` keys (`hero-entry`, `pillars`, `cta`, etc.). (Pinned in Task 1 & Task 3.)
- **Slider/input arrow keys vs waypoint rail stepping:** `ArrowDown` / `ArrowUp` inside range sliders (`Days Past Due`, `Missed EMIs`, Coverage) must adjust slider values and never trigger station jumps. (Pinned in Task 2.)
- **Keyboard `Tab` / `focusin` into an inactive background station:** Focusing any interactive control inside a background station must trigger `scrollToStation` so the focused control becomes visible and interactive rather than trapped behind `opacity: 0` / `pointer-events: none`. (Pinned in Task 3.)
- **Short desktop viewports (`1280x800` / `<= 820px` height):** Splitting Hero (`S0`) from Console (`S1`) and compacting vertical paddings must fit every station inside `calc(100dvh - 64px)` cleanly without clipping `.ttl-bigmark` or overlapping cards. (Pinned in Task 4.)

---

### Task 1: Corridor Station Catalog & Timeline Slice Math (`corridorTimeline.ts`)

**Files:**
- Create: `apps/landing/src/components/corridorTimeline.ts`
- Test: `tests/landing/corridor_timeline.test.ts`

**Interfaces:**
- Produces in `apps/landing/src/components/corridorTimeline.ts`:
  - `export interface StationMeta { id: string; label: string; beats?: number }`
  - `export interface StationSlice { id: string; index: number; startProgress: number; dwellStartProgress: number; dwellEndProgress: number; endProgress: number; dwellCenterProgress: number; beatCenters: number[] }`
  - `export interface CorridorLayout { totalScrollPx: number; slices: StationSlice[]; snapTargets: number[] }`
  - `export const CORRIDOR_STATION_CATALOG: readonly StationMeta[]`
  - `export function resolveStationKey(rawId: string): string`
  - `export function computeCorridorLayout(mountedIds: string[]): CorridorLayout`
  - `export function findActiveStationIndex(slices: StationSlice[], progress: number): number`
  - `export function findActiveFeatureBeat(slice: StationSlice | undefined, progress: number, beatCount?: number): number`
  - `export function buildCorridorMasterTimeline(opts: CorridorTimelineOptions): CorridorController`

- [ ] **Step 1: Write the failing unit tests in `tests/landing/corridor_timeline.test.ts`**

```ts
import { describe, expect, it } from "vitest"
import {
  CORRIDOR_STATION_CATALOG,
  computeCorridorLayout,
  findActiveFeatureBeat,
  findActiveStationIndex,
  resolveStationKey,
} from "../../apps/landing/src/components/corridorTimeline"

describe("corridorTimeline math & station registry", () => {
  it("normalizes legacy anchor hashes and unknown IDs deterministically", () => {
    expect(resolveStationKey("")).toBe("hero-entry")
    expect(resolveStationKey("#top")).toBe("hero-entry")
    expect(resolveStationKey("#dashboard")).toBe("hero-entry")
    expect(resolveStationKey("#features")).toBe("pillars")
    expect(resolveStationKey("#previews")).toBe("architecture-previews")
    expect(resolveStationKey("#get-started")).toBe("cta")
    expect(resolveStationKey("pricing")).toBe("pricing")
  })

  it("allocates 12 contiguous slices ending with final snapTarget === 1", () => {
    const allIds = CORRIDOR_STATION_CATALOG.map((s) => s.id)
    const layout = computeCorridorLayout(allIds)

    expect(layout.slices).toHaveLength(12)
    expect(layout.slices[0].dwellStartProgress).toBe(0)
    expect(layout.slices[0].dwellCenterProgress).toBe(0)
    expect(layout.slices[11].dwellEndProgress).toBe(1)
    expect(layout.slices[11].endProgress).toBe(1)
    expect(layout.snapTargets[0]).toBe(0)
    expect(layout.snapTargets[layout.snapTargets.length - 1]).toBe(1)

    const pillars = layout.slices.find((s) => s.id === "pillars")
    expect(pillars?.beatCenters).toHaveLength(3)
    expect(pillars!.beatCenters[0]).toBeLessThan(pillars!.beatCenters[1])
    expect(pillars!.beatCenters[1]).toBeLessThan(pillars!.beatCenters[2])
  })

  it("handles nullable/omitted stations cleanly without scroll gaps", () => {
    const subset = computeCorridorLayout(["hero-entry", "console-stage", "faq", "footer"])
    expect(subset.slices).toHaveLength(4)
    expect(subset.totalScrollPx).toBeGreaterThan(2500)
    expect(subset.slices[0].startProgress).toBe(0)
    expect(subset.slices[3].endProgress).toBe(1)
    expect(subset.snapTargets).toEqual(
      subset.slices.map((s, idx) => (idx === 0 ? 0 : idx === 3 ? 1 : s.dwellCenterProgress)),
    )
  })

  it("resolves active station index and pillars beat (0..2) from scroll progress", () => {
    const allIds = CORRIDOR_STATION_CATALOG.map((s) => s.id)
    const layout = computeCorridorLayout(allIds)
    const pillars = layout.slices.find((s) => s.id === "pillars")!

    expect(findActiveStationIndex(layout.slices, 0)).toBe(0)
    expect(findActiveStationIndex(layout.slices, 1)).toBe(11)
    expect(findActiveStationIndex(layout.slices, pillars.dwellCenterProgress)).toBe(pillars.index)
    expect(findActiveFeatureBeat(pillars, pillars.beatCenters[0], 3)).toBe(0)
    expect(findActiveFeatureBeat(pillars, pillars.beatCenters[1], 3)).toBe(1)
    expect(findActiveFeatureBeat(pillars, pillars.beatCenters[2], 3)).toBe(2)
  })
})
```

- [ ] **Step 2: Run Vitest to confirm failure before implementation**

Run: `npx vitest run tests/landing/corridor_timeline.test.ts`  
Expected: FAIL because `corridorTimeline.ts` does not exist yet.

- [ ] **Step 3: Implement `CORRIDOR_STATION_CATALOG`, pure layout/lookup helpers, and `buildCorridorMasterTimeline` in `apps/landing/src/components/corridorTimeline.ts`**

Approach details to implement:
- `CORRIDOR_STATION_CATALOG` defines the 12 ordered stations matching the spec (`hero-entry` / `Overview`, `console-stage` / `Console`, `benefits` / `Why`, `pillars` (`beats: 3`) / `Pillars`, `architecture-previews` / `Simulator`, `coverage` / `Compliance`, `pricing` / `Model`, `faq` / `FAQ`, `cta` / `Pilot`, `operating` / `Stack`, `resources` / `Briefs`, `footer` / `Footer`).
- `computeCorridorLayout(mountedIds)` filters `CORRIDOR_STATION_CATALOG` to mounted IDs, assigns weighted units (`1.8` units for `pillars` with 3 beats, `1.0` unit per standard station, `~950px` runway per unit). `S0` begins already in dwell (`dwellStartProgress = 0`, `dwellCenterProgress = 0`); intermediate stations have a `0.26` approach, `0.48` dwell plateau, `0.26` exit with neighboring overlap (`~0.14` slice overlap so the camera is never blank); the last station approaches and rests at `dwellEndProgress = 1.0` with no camera exit, and `snapTargets` appends exact `beatCenters` inside `pillars` plus final `1.0`.
- `buildCorridorMasterTimeline` registers GSAP `ScrollTrigger` pinning `opts.viewport` across `opts.totalScrollPx` (derived via `computeCorridorLayout`), sets Z/scale/opacity/blur envelopes (`z: -780 -> 0 -> +340`, `scale: 0.62 -> 1 -> 1.12`, `blur(5px) -> blur(0px) -> blur(0px)`), toggles `data-active` + `aria-hidden` + `pointerEvents` on stations cleanly via `onUpdate`, drives `.ttl-corridor-grid` subtle depth motion, `.ttl-progress` `scaleX`, `onDialProgress`, and `onFeatureBeatChange`, and exposes `scrollToStation(rawId, behavior)` computing exact target scroll `Y` from `trigger.start + targetProgress * (trigger.end - trigger.start)`.

- [ ] **Step 4: Run unit tests to verify Task 1 passes**

Run: `npx vitest run tests/landing/corridor_timeline.test.ts`  
Expected: PASS (`4 passed (4)`).

- [ ] **Step 5: Commit Task 1**

```bash
git add apps/landing/src/components/corridorTimeline.ts tests/landing/corridor_timeline.test.ts
git commit -m "feat(landing): add Z-corridor station layout math and GSAP timeline builder"
```

---

### Task 2: Desktop Right-Edge `WaypointRail` Component

**Files:**
- Create: `apps/landing/src/components/WaypointRail.tsx`
- Test: `tests/landing/waypoint_rail.test.tsx`

**Interfaces:**
- Consumes: `StationMeta` from `apps/landing/src/components/corridorTimeline.ts`
- Produces in `apps/landing/src/components/WaypointRail.tsx`:
  - `export interface WaypointRailProps { stations: StationMeta[]; activeId: string; onSelect: (id: string) => void }`
  - `export function WaypointRail({ stations, activeId, onSelect }: WaypointRailProps): JSX.Element | null`

- [ ] **Step 1: Write the failing component tests in `tests/landing/waypoint_rail.test.tsx`**

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { WaypointRail } from "../../apps/landing/src/components/WaypointRail"

const SAMPLE = [
  { id: "hero-entry", label: "Overview" },
  { id: "console-stage", label: "Console" },
  { id: "benefits", label: "Why" },
]

describe("WaypointRail navigation & keyboard stepping", () => {
  it("marks the active station with aria-current='step' and triggers onSelect on click", () => {
    const onSelect = vi.fn()
    render(<WaypointRail stations={SAMPLE} activeId="console-stage" onSelect={onSelect} />)

    const nav = screen.getByRole("navigation", { name: /section depth waypoints/i })
    expect(nav).toBeInTheDocument()
    const current = screen.getByRole("button", { name: /02.*console/i })
    expect(current).toHaveAttribute("aria-current", "step")

    fireEvent.click(screen.getByRole("button", { name: /03.*why/i }))
    expect(onSelect).toHaveBeenCalledWith("benefits")
  })

  it("steps between stations only when keyboard arrow/page keys fire inside the rail", () => {
    const onSelect = vi.fn()
    render(
      <div>
        <input aria-label="Days Past Due" type="range" min={1} max={150} defaultValue={20} />
        <WaypointRail stations={SAMPLE} activeId="console-stage" onSelect={onSelect} />
      </div>,
    )

    fireEvent.keyDown(screen.getByRole("slider", { name: /days past due/i }), { key: "ArrowDown" })
    expect(onSelect).not.toHaveBeenCalled()

    const railNav = screen.getByRole("navigation", { name: /section depth waypoints/i })
    fireEvent.keyDown(railNav, { key: "ArrowDown" })
    expect(onSelect).toHaveBeenLastCalledWith("benefits")

    fireEvent.keyDown(railNav, { key: "ArrowUp" })
    expect(onSelect).toHaveBeenLastCalledWith("hero-entry")

    fireEvent.keyDown(railNav, { key: "End" })
    expect(onSelect).toHaveBeenLastCalledWith("benefits")
  })
})
```

- [ ] **Step 2: Run Vitest to confirm failure**

Run: `npx vitest run tests/landing/waypoint_rail.test.tsx`  
Expected: FAIL because `WaypointRail.tsx` does not exist yet.

- [ ] **Step 3: Implement `WaypointRail` in `apps/landing/src/components/WaypointRail.tsx`**

Approach details to implement:
- Render `<nav className="ttl-rail" aria-label="Section depth waypoints" onKeyDown={...}>` with one `<button type="button">` per station (`01`..`12`), tooltip label `<span className="ttl-rail-tip">`, dot indicator `<i />`, `aria-label={`${num} ${s.label}`}`, and `aria-current={s.id === activeId ? "step" : undefined}`.
- Handle `ArrowDown`/`PageDown` -> next station, `ArrowUp`/`PageUp` -> previous station, `Home` -> first, `End` -> last (calling `e.preventDefault()` and `onSelect(next.id)` only when keys originate inside the rail).
- Return `null` when `stations.length <= 1`.

- [ ] **Step 4: Run Vitest to confirm Task 2 passes**

Run: `npx vitest run tests/landing/waypoint_rail.test.tsx`  
Expected: PASS (`2 passed (2)`).

- [ ] **Step 5: Commit Task 2**

```bash
git add apps/landing/src/components/WaypointRail.tsx tests/landing/waypoint_rail.test.tsx
git commit -m "feat(landing): add accessible WaypointRail for Z-corridor stations"
```

---

### Task 3: Refactor `RecoverIQLanding.tsx` to Whole-Page Pinned 3D Z-Corridor (Structure A)

**Files:**
- Modify: `apps/landing/src/components/RecoverIQLanding.tsx` (JSX structure lines `1800-2240`, GSAP hook lines `1866-1957`, and `TTL_CSS` lines `2242-2863`)
- Modify: `tests/landing/landing_isolation.test.tsx`

**Interfaces:**
- Consumes: `CORRIDOR_STATION_CATALOG`, `buildCorridorMasterTimeline`, `resolveStationKey` from `./corridorTimeline` and `WaypointRail` from `./WaypointRail`.
- Preserves exported interfaces & symbols: default export `TealTreasuryLanding`, named export `HeroPreviewDashboard`, `TealTreasuryLandingProps`.

- [ ] **Step 1: Add failing Structure A integration & `focusin` auto-jump tests in `tests/landing/landing_isolation.test.tsx`**

Append tests to `tests/landing/landing_isolation.test.tsx` asserting:
- Rendering `<App />` splits hero into `[data-station="hero-entry"]` (no nested `.ttl-device-wrap` inside `hero-entry`) and console into `[data-station="console-stage"]`, mounting all 12 expected `[data-station]` keys (`hero-entry`, `console-stage`, `benefits`, `pillars`, `architecture-previews`, `coverage`, `pricing`, `faq`, `cta`, `operating`, `resources`, `footer`).
- Rendering `<App />` includes `WaypointRail` (`getByRole("navigation", { name: /section depth waypoints/i })`).
- With `window.matchMedia` stubbed to match `(min-width: 900px)` (since `tests/setup.ts` defaults `matchMedia.matches` to `false`), clicking a `WaypointRail` button or dispatching `fireEvent.focusIn` inside `[data-station="architecture-previews"]` triggers `window.scrollTo` toward that station rather than leaving it unreachable, while default `jsdom` fallback (`matchMedia.matches === false`) remains fully interactive.

- [ ] **Step 2: Run landing unit tests to verify the new Structure A assertions fail**

Run: `npx vitest run tests/landing`  
Expected: FAIL on missing `[data-station="console-stage"]` and missing `WaypointRail`.

- [ ] **Step 3: Refactor `RecoverIQLanding.tsx` layout, corridor GSAP orchestration, active-station triggers, and responsive CSS**

Concrete implementation steps inside `apps/landing/src/components/RecoverIQLanding.tsx`:
1. **DOM Structure & 12 Stations:**
   - Keep sticky `<Nav />` above `<main id="main-content">`.
   - Wrap stations in `<div ref={runwayRef} className="ttl-corridor-runway"><div ref={viewportRef} className="ttl-corridor-viewport"><div className="ttl-corridor-grid" aria-hidden="true" /><div ref={stageRef} className="ttl-corridor-stage" onFocusCapture={handleStationFocusIn}>...</div><WaypointRail ... /></div></div>`.
   - Separate `[data-station="hero-entry"][data-sec="dashboard"]` (headline + hero copy + primary/secondary CTAs + crisp "Scroll to walk in" micro-cue) from `[data-station="console-stage"][data-sec="console"]` (`.ttl-device-wrap` + `.ttl-floats`).
   - Tag every section (`benefits`, `pillars` `data-sec="features"`, `architecture-previews` `data-sec="previews"`, `coverage`, `pricing`, `faq`, `cta` `data-sec="get-started"`, `operating`, `resources`, `footer`) with `className="... ttl-corridor-station"`, `data-station="..."`, and a centered `.ttl-station-inner` container so vertical centering and short-screen overflow work cleanly.
2. **Station-Active Sub-Animations:**
   - State `activeStation` (default `"hero-entry"`) and `corridorActive` boolean (true when `(min-width: 900px)` and `!reduced`).
   - Pass `active={corridorActive ? activeStation === "benefits" : undefined}` to `<StatTile />` so `StatTile` animates count-up (`useTween`) on active station entry instead of premature `IntersectionObserver` at `scrollY = 0` (preserving `useSeen` when `active === undefined` on mobile/reduced motion).
   - Add `data-active={activeStation === sId || undefined}` on each station; drive `.ttl-bword` ink-in, `.ttl-stat-rule`, `.ttl-price-check path`, `Dial` rotation (`--dial-rot` / GSAP `onDialProgress`), and 3 Core Pillars (`setFeat(beat)`) directly from `buildCorridorMasterTimeline` inside `gsap.matchMedia()` desktop branch (`corridor`). Keep `IntersectionObserver` feature tracking + lightweight entrance animations inside the `(max-width: 899px)` branch, and static rest inside `(prefers-reduced-motion: reduce)`.
3. **Nav Anchor Routing & `focusin` Guard:**
   - Keep `corridorCtrlRef` holding the `CorridorController` from `buildCorridorMasterTimeline`.
   - Update `go(href)` so in desktop corridor mode `#...` anchors call `corridorCtrlRef.current.scrollToStation(id, reduced ? "auto" : "smooth")` (still triggering `setCtaSignal((s) => s + 1)` on `#get-started` / `#cta`), falling back to `el.scrollIntoView(...)` on mobile or reduced motion.
   - `handleStationFocusIn(e)` inspects `(e.target as HTMLElement).closest("[data-station]")`: if the focused element belongs to a station different from `activeStation`, call `corridorCtrlRef.current?.scrollToStation(stationId, "auto")`.
4. **Scoped 3D Corridor CSS & Compact `1280x800` Fit (`TTL_CSS`):**
   - Under `@media (min-width: 900px)` when `.ttl-root[data-corridor="on"]`:
     - `.ttl-corridor-viewport` occupies `position: relative; width: 100%; height: calc(100dvh - 64px); overflow: hidden; perspective: 1200px;`
     - `.ttl-corridor-stage` fills `100%` with `transform-style: preserve-3d; position: relative;`
     - `.ttl-corridor-station` sits `position: absolute; inset: 0; display: grid; place-items: center; padding: 16px 64px 16px 24px; will-change: transform, opacity, filter; backface-visibility: hidden;`
     - `.ttl-station-inner` enforces `width: 100%; max-height: 100%; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none;`
     - Add subtle vanishing-point `.ttl-corridor-grid` lines using `--ttl-rule`, plus right-edge `.ttl-rail` styles in `--ttl-paper` / `--ttl-gold` / `--ttl-ink` tokens from `DESIGN.md`.
     - Add `@media (max-height: 820px) and (min-width: 900px)` compact rules for `.ttl-dash` (`height: 540px`), `.ttl-cov-items`, `.ttl-price`, `.ttl-faq`, and `.ttl-foot` (`padding-top: 32px; margin-top` reductions) so zero clipping or scrollbars appear on `1280x800` viewports and `.ttl-bigmark` never clips.
   - Under `@media (max-width: 899px), (prefers-reduced-motion: reduce)`: `.ttl-corridor-viewport` and `.ttl-corridor-station` reset cleanly (`position: relative; height: auto; transform: none!important; opacity: 1!important; filter: none!important; pointer-events: auto!important;`), hiding `.ttl-rail`.

- [ ] **Step 4: Run Vitest + Typecheck + Production Build for Landing**

Run:
```bash
npx vitest run tests/landing
npm run typecheck:landing
npm run build:landing
```
Expected: All landing unit tests PASS, `tsc` exits 0, and `vite build` exits 0.

- [ ] **Step 5: Commit Task 3**

```bash
git add apps/landing/src/components/RecoverIQLanding.tsx tests/landing/landing_isolation.test.tsx
git commit -m "feat(landing): implement whole-page pinned 3D Z-corridor choreography"
```

---

### Task 4: Update & Expand Playwright E2E + Run Full Verification Across Viewports

**Files:**
- Modify: `tests/e2e/cold_verify_split.spec.ts:19-52`

**Interfaces:**
- Tests corridor navigation (`#features`, `#previews` / `WaypointRail`, `#get-started`), slider interaction at station `architecture-previews`, `.ttl-bigmark span` unclipped bounding-box at `scrollHeight`, and zero runtime errors across `1280x800`, `1440x900`, and `390x844` mobile fallback.

- [ ] **Step 1: Update Landing E2E assertions in `tests/e2e/cold_verify_split.spec.ts`**

Update the Landing test block (`lines 4-52`, receiving `{ page }, testInfo` so desktop and mobile projects behave cleanly):
- When `testInfo.project.name !== "mobile"` (`desktop` at `1440x900`): navigate to `#previews` via the `WaypointRail` button (`page.getByRole("button", { name: /simulator/i })`), wait for `[data-station="architecture-previews"][data-active="true"]`, then fill `dpdSlider` (`"85"`) and `emiSlider` (`"4"`) and assert `escalation-channel` / `escalation-default-flag`. Also verify clicking `#faq` brings `[data-station="faq"][data-active="true"]` into view, and wait for `[data-station="footer"][data-active="true"]` after `window.scrollTo(0, document.body.scrollHeight)` before checking `.ttl-bigmark span` bounds (`maxSpanBottom <= boxBottom + 4`).
- When `testInfo.project.name === "mobile"` (`390x844` vertical fallback): confirm desktop `.ttl-rail` is not visible, fill sliders directly via normal mobile scroll, scroll to bottom, and check `.ttl-bigmark span` bounds.

- [ ] **Step 2: Verify full monorepo build and full Vitest suite**

Run:
```bash
npm run build:all
npx vitest run tests/landing tests/portal
```
Expected: `npm run build:all` exits 0 (`landing` + `portal`); `npx vitest run tests/landing tests/portal` passes all tests cleanly.

- [ ] **Step 3: Execute Playwright E2E verification + capture desktop (`1440x900`, `1280x800`) & mobile (`390x844`) screenshots**

Run: `npx playwright test tests/e2e/cold_verify_split.spec.ts` (`playwright.config.ts` starts both Vite servers automatically). Additionally verify `1280x800` compact station fit and save visual evidence screenshots under `C:\Users\YASH\.gemini\antigravity\brain\bedd9d07-6f9f-4570-8fcf-d36e185688a0`.  
Expected: Both `desktop` and `mobile` Playwright projects pass with zero console errors, zero forbidden `/api` requests, crisp unclipped `1280x800` & `1440x900` stations, and unclipped `.ttl-bigmark`.

- [ ] **Step 4: Commit Task 4**

```bash
git add tests/e2e/cold_verify_split.spec.ts
git commit -m "test(e2e): verify 3D walk-in corridor waypoints, sliders, and footer settle"
```
