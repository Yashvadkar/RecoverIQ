import type { gsap as GsapType } from "gsap"
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger"

export interface StationMeta {
  id: string
  label: string
  beats?: number
}

export interface StationSlice {
  id: string
  index: number
  startProgress: number
  dwellStartProgress: number
  dwellEndProgress: number
  endProgress: number
  dwellCenterProgress: number
  beatCenters: number[]
}

export interface CorridorLayout {
  totalScrollPx: number
  slices: StationSlice[]
  snapTargets: number[]
}

export interface CorridorTimelineOptions {
  gsap: typeof GsapType
  ScrollTrigger: typeof ScrollTriggerType
  runway: HTMLElement
  viewport: HTMLElement
  stations: HTMLElement[]
  gridEl: HTMLElement | null
  progressEl: HTMLElement | null
  onStationChange: (activeId: string, progress: number) => void
  onFeatureBeatChange: (beat: number) => void
  onJourneyStep?: (step:number) => void
  onDialProgress: (progress: number) => void
}

export interface CorridorController {
  slices: StationSlice[]
  scrollToStation: (rawId: string, behavior?: ScrollBehavior, beatIndex?: number) => boolean
  refresh: () => void
  destroy: () => void
}

export const CORRIDOR_STATION_CATALOG: readonly StationMeta[] = [
  { id: "hero-entry", label: "Overview" },
  { id: "console-stage", label: "Console" },
  { id: "benefits", label: "Why" },
  { id: "journey", label: "Journey", beats: 5 },
  { id: "pillars", label: "Pillars", beats: 3 },
  { id: "architecture-previews", label: "Simulator" },
  { id: "coverage", label: "Compliance" },
  { id: "pricing", label: "Model" },
  { id: "faq", label: "FAQ" },
  { id: "cta", label: "Pilot" },
  { id: "operating", label: "Stack" },
  { id: "resources", label: "Briefs" },
  { id: "footer", label: "Footer" },
] as const

const ANCHOR_ALIAS_MAP: Record<string, string> = {
  "": "hero-entry",
  top: "hero-entry",
  dashboard: "hero-entry",
  "hero-entry": "hero-entry",
  console: "console-stage",
  "console-stage": "console-stage",
  benefits: "benefits",
  features: "pillars",
  pillars: "pillars",
  previews: "architecture-previews",
  "architecture-previews": "architecture-previews",
  coverage: "coverage",
  pricing: "pricing",
  faq: "faq",
  "get-started": "cta",
  cta: "cta",
  operating: "operating",
  resources: "resources",
  footer: "footer",
}

const RUNWAY_PX_PER_UNIT = 950
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** Normalizes hash anchors (including legacy `data-sec` links) to canonical `data-station` keys. */
export function resolveStationKey(rawId: string): string {
  const cleaned = rawId.trim().replace(/^#/, "").toLowerCase()
  return ANCHOR_ALIAS_MAP[cleaned] ?? cleaned
}

/** Computes normalized `[0..1]` Z-approach, dwell, exit, beat stops, and snap targets for mounted stations. */
export function computeCorridorLayout(mountedIds: string[]): CorridorLayout {
  const mountedSet = new Set(mountedIds.filter(Boolean))
  const ordered = CORRIDOR_STATION_CATALOG.filter((item) => mountedSet.has(item.id))

  if (ordered.length === 0) {
    return { totalScrollPx: 0, slices: [], snapTargets: [] }
  }

  if (ordered.length === 1) {
    const only = ordered[0]
    const slice: StationSlice = {
      id: only.id,
      index: 0,
      startProgress: 0,
      dwellStartProgress: 0,
      dwellEndProgress: 1,
      endProgress: 1,
      dwellCenterProgress: 0,
      beatCenters: only.beats && only.beats > 1 ? [0.2, 0.5, 0.8] : [],
    }
    return { totalScrollPx: RUNWAY_PX_PER_UNIT, slices: [slice], snapTargets: [0] }
  }

  const weights = ordered.map((s) => (s.beats && s.beats > 1 ? s.beats * .6 : 1.0))
  const totalWeight = weights.reduce((sum, w) => sum + w, 0)
  const totalScrollPx = Math.round(totalWeight * RUNWAY_PX_PER_UNIT)

  let cursor = 0
  const slices: StationSlice[] = ordered.map((meta, index) => {
    const span = weights[index] / totalWeight
    const baseStart = cursor
    const baseEnd = cursor + span
    cursor = baseEnd

    const bleed = Math.min(span * 0.16, 0.014)
    const isFirst = index === 0
    const isLast = index === ordered.length - 1

    const startProgress = isFirst ? 0 : clamp01(baseStart - bleed)
    const endProgress = isLast ? 1 : clamp01(baseEnd + bleed)
    const effSpan = Math.max(0.0001, endProgress - startProgress)

    const dwellStartProgress = isFirst ? 0 : clamp01(startProgress + effSpan * (isLast ? 0.34 : 0.26))
    const dwellEndProgress = isLast ? 1 : clamp01(endProgress - effSpan * (isFirst ? 0.34 : 0.26))
    const dwellCenterProgress = isFirst
      ? 0
      : isLast
        ? clamp01((dwellStartProgress + 1) / 2)
        : clamp01((dwellStartProgress + dwellEndProgress) / 2)

    const beatCenters: number[] = []
    if (meta.beats && meta.beats > 1) {
      const dwellSpan = Math.max(0.0001, dwellEndProgress - dwellStartProgress)
      for (let b = 0; b < meta.beats; b++) {
        const t = 0.16 + (0.68 * b) / (meta.beats - 1)
        beatCenters.push(clamp01(dwellStartProgress + dwellSpan * t))
      }
    }

    return {
      id: meta.id,
      index,
      startProgress,
      dwellStartProgress,
      dwellEndProgress,
      endProgress,
      dwellCenterProgress,
      beatCenters,
    }
  })

  const snapTargets: number[] = []
  slices.forEach((slice, idx) => {
    if (idx === 0) {
      snapTargets.push(0)
      return
    }
    if (idx === slices.length - 1) {
      snapTargets.push(1)
      return
    }
    if (slice.beatCenters.length > 0) {
      snapTargets.push(...slice.beatCenters)
      return
    }
    snapTargets.push(slice.dwellCenterProgress)
  })

  return { totalScrollPx, slices, snapTargets }
}

/** Resolves whichever station is active in Z=0 dwell (or nearest dwell boundary during cross-fades). */
export function findActiveStationIndex(slices: StationSlice[], progress: number): number {
  if (slices.length === 0) return -1
  const p = clamp01(progress)
  if (p <= 0) return 0
  if (p >= 1) return slices.length - 1

  for (const slice of slices) {
    if (p >= slice.dwellStartProgress && p <= slice.dwellEndProgress) {
      return slice.index
    }
  }

  let bestIdx = 0
  let bestDist = Infinity
  for (const slice of slices) {
    const d =
      p < slice.dwellStartProgress
        ? slice.dwellStartProgress - p
        : p > slice.dwellEndProgress
          ? p - slice.dwellEndProgress
          : 0
    if (d < bestDist) {
      bestDist = d
      bestIdx = slice.index
    }
  }
  return bestIdx
}

/** Computes the normalized timeline fraction for jumping cleanly into a station (landing on Beat 01 or specified beat for multi-beat stations). */
export function resolveStationTargetProgress(slice: StationSlice, totalSlices: number, beatIndex = 0): number {
  if (slice.index === 0) return 0
  if (slice.index === totalSlices - 1) return 1
  if (slice.beatCenters.length > 0) {
    const safeIdx = Math.min(slice.beatCenters.length - 1, Math.max(0, beatIndex))
    return slice.beatCenters[safeIdx]
  }
  return slice.dwellCenterProgress
}

/** Maps corridor progress inside the `pillars` dwell plateau to feature scene index `0..beatCount-1`. */
export function findActiveFeatureBeat(
  slice: StationSlice | undefined,
  progress: number,
  beatCount = 3,
): number {
  if (!slice || beatCount <= 1) return 0
  const span = Math.max(0.0001, slice.dwellEndProgress - slice.dwellStartProgress)
  const localT = clamp01((progress - slice.dwellStartProgress) / span)
  return Math.min(beatCount - 1, Math.max(0, Math.floor(localT * beatCount)))
}

/** Builds the pinned GSAP + ScrollTrigger Z-corridor controller across mounted stations. */
export function buildCorridorMasterTimeline(opts: CorridorTimelineOptions): CorridorController {
  const { gsap, ScrollTrigger, runway, viewport, stations, gridEl, progressEl } = opts
  const mountedIds = stations.map((el) => el.dataset.station ?? "").filter(Boolean)
  const layout = computeCorridorLayout(mountedIds)

  const sliceById = new Map(layout.slices.map((s) => [s.id, s]))
  const orderedEls = layout.slices
    .map((s) => stations.find((el) => el.dataset.station === s.id))
    .filter((el): el is HTMLElement => Boolean(el))

  let currentActiveId = layout.slices[0]?.id ?? "hero-entry"
  let currentBeat = 0

  const isStationPromoted: Array<boolean | null> = layout.slices.map(() => null)
  const syncStationWindow = (p: number, activeId: string) => {
    for (let i = 0; i < orderedEls.length; i++) {
      const el = orderedEls[i]
      const slice = sliceById.get(el.dataset.station ?? "")
      if (!slice) continue
      const inWindow =
        slice.id === activeId ||
        (p >= slice.startProgress - 0.015 && p <= slice.endProgress + 0.015)
      if (isStationPromoted[i] !== inWindow) {
        isStationPromoted[i] = inWindow
        el.style.willChange = inWindow ? "transform, opacity" : "auto"
      }
    }
  }

  const syncStationInteractivity = (activeId: string) => {
    orderedEls.forEach((el) => {
      const isActive = el.dataset.station === activeId
      el.style.pointerEvents = isActive ? "auto" : "none"
      if (isActive) {
        el.dataset.active = "true"
      } else {
        delete el.dataset.active
      }
    })
  }

  const tl = gsap.timeline({ paused: true })
  // Anchor total duration at exactly 1.0 so ScrollTrigger fractions match computeCorridorLayout.
  tl.to({}, { duration: 1 }, 0)

  if (gridEl) {
    // Animate GPU transform instead of backgroundPositionY to avoid main-thread floor grid repaints per scroll frame.
    tl.fromTo(
      gridEl,
      { y: 0, rotationX: 68, transformPerspective: 620, transformOrigin: "50% 100%" },
      { y: 128, rotationX: 68, transformPerspective: 620, transformOrigin: "50% 100%", ease: "none", force3D: true, duration: 1 },
      0,
    )
  }
  if (progressEl) {
    tl.fromTo(progressEl, { scaleX: 0 }, { scaleX: 1, ease: "none", force3D: true, duration: 1 }, 0)
  }

  // A single reversible move into reading position. Keep the caption stationary.
  const consoleWrap = orderedEls[0]?.querySelector<HTMLElement>(".ttl-device--merged")
  if (consoleWrap) {
    tl.fromTo(consoleWrap,
      { transformPerspective: 1600, rotationX: 3, y: 14, scale: 0.975 },
      { rotationX: 0, y: 0, scale: 1, duration: layout.slices[0].dwellEndProgress, ease: "sine.inOut" },
      0,
    )
  }

  orderedEls.forEach((el, idx) => {
    const slice = sliceById.get(el.dataset.station ?? "")
    if (!slice) return
    const isFirst = idx === 0
    const isLast = idx === orderedEls.length - 1

    if (slice.id === "benefits") {
      const words = el.querySelectorAll(".ttl-bword")
      const duration = slice.dwellEndProgress - slice.dwellStartProgress
      if (words.length) tl.fromTo(words, { opacity: .64 }, {
        opacity: 1, duration: duration * .22, stagger: { amount: duration * .65 }, ease: "sine.out",
      }, slice.dwellStartProgress)
    }
    if (isFirst) {
      gsap.set(el, { z: 0, scale: 1, opacity: 1, force3D: true })
    } else {
      gsap.set(el, { z: -860, scale: 0.62, opacity: 0, force3D: true })
      const approachDur = Math.max(0.005, slice.dwellStartProgress - slice.startProgress)
      tl.fromTo(
        el,
        { rotationY: idx % 2 ? 4 : -4, rotationX: 3, z: isLast ? -680 : -860, scale: isLast ? 0.72 : 0.62, opacity: 0 },
        { rotationY: 0, rotationX: 0, z: 0, scale: 1, opacity: 1, ease: "sine.out", force3D: true, duration: approachDur, immediateRender: false },
        slice.startProgress,
      )
    }

    if (!isLast) {
      const exitDur = Math.max(0.005, slice.endProgress - slice.dwellEndProgress)
      tl.to(
        el,
        {
          ...(isFirst ? { y: -24, z: 0, scale: 1.025, ease: "sine.inOut" }
            : { rotationY: idx % 2 ? -3 : 3, rotationX: -2, z: 360, scale: 1.12, ease: "sine.in" }),
          opacity: 0, force3D: true, duration: exitDur, immediateRender: false,
        },
        slice.dwellEndProgress,
      )
    }
  })

  syncStationInteractivity(currentActiveId)
  syncStationWindow(0, currentActiveId)
  opts.onStationChange(currentActiveId, 0)

  const journey = sliceById.get("journey")
  let lastStep = -1
  const pillarsSlice = sliceById.get("pillars")
  const opSlice = sliceById.get("operating")
  let jumpTween: gsap.core.Tween | null = null

  const trigger = ScrollTrigger.create({
    trigger: runway,
    pin: viewport,
    start: "top 64px",
    end: `+=${Math.max(900, layout.totalScrollPx)}`,
    scrub: 0.75,
    anticipatePin: 1,
    animation: tl,
    onUpdate: (self) => {
      const p = self.progress
      const activeIdx = findActiveStationIndex(layout.slices, p)
      const activeSlice = layout.slices[activeIdx]
      const activeId = activeSlice?.id ?? currentActiveId

      if (activeId !== currentActiveId) {
        currentActiveId = activeId
        syncStationInteractivity(activeId)
        opts.onStationChange(activeId, p)
      }
      syncStationWindow(p, activeId)

      if (journey && p >= journey.startProgress && p <= journey.endProgress) {
        const next = findActiveFeatureBeat(journey, p, 5)
        if (next !== lastStep) { lastStep = next; opts.onJourneyStep?.(next) }
      }
      if (pillarsSlice && p >= pillarsSlice.startProgress && p <= pillarsSlice.endProgress) {
        const beat = findActiveFeatureBeat(pillarsSlice, p, 3)
        if (beat !== currentBeat) {
          currentBeat = beat
          opts.onFeatureBeatChange(beat)
        }
      }

      if (opSlice) {
        const localOp = clamp01((p - opSlice.startProgress) / Math.max(0.001, opSlice.endProgress - opSlice.startProgress))
        opts.onDialProgress(localOp)
      }
    },
  })

  const scrollToStation = (rawId: string, behavior: ScrollBehavior = "smooth", beatIndex = 0): boolean => {
    const resolved = resolveStationKey(rawId)
    const slice = sliceById.get(resolved)
    if (!slice) return false

    const targetProgress = resolveStationTargetProgress(slice, layout.slices.length, beatIndex)
    const targetY = Math.round(trigger.start + targetProgress * (trigger.end - trigger.start))

    jumpTween?.kill()
    jumpTween = null

    if (behavior === "auto" || typeof window === "undefined") {
      window.scrollTo({ top: targetY, behavior: "auto" })
      trigger.update()
      return true
    }

    const proxy = { y: window.scrollY }
    let expectedY = Math.round(proxy.y)
    window.scrollTo({ top: expectedY, behavior: "auto" })
    jumpTween = gsap.to(proxy, {
      y: targetY,
      duration: 0.55,
      ease: "power2.inOut",
      onUpdate: () => {
        // Yield immediately if a user wheel gesture or external scrollTo moved the page away
        if (Math.abs(window.scrollY - expectedY) > 40) {
          jumpTween?.kill()
          jumpTween = null
          return
        }
        expectedY = Math.round(proxy.y)
        window.scrollTo({ top: expectedY, behavior: "auto" })
      },
      onComplete: () => {
        if (Math.abs(window.scrollY - expectedY) <= 40) {
          window.scrollTo({ top: targetY, behavior: "auto" })
        }
        jumpTween = null
      },
    })
    return true
  }

  return {
    slices: layout.slices,
    scrollToStation,
    refresh: () => trigger.refresh(),
    destroy: () => {
      jumpTween?.kill()
      jumpTween = null
      trigger.kill()
      tl.kill()
      if (consoleWrap) gsap.set(consoleWrap, { clearProps: "transform" })
      orderedEls.forEach((el) => {
        el.querySelectorAll<HTMLElement>(".ttl-bword").forEach(word => word.style.removeProperty("opacity"))
        el.style.pointerEvents = ""
        el.style.willChange = ""
        el.style.transform = ""
        el.style.opacity = ""
        el.style.filter = ""
        delete el.dataset.active
      })
      if (gridEl) {
        gridEl.style.transform = ""
      }
    },
  }
}
