import { afterAll, describe, expect, it, vi } from "vitest"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import {
  CORRIDOR_STATION_CATALOG,
  buildCorridorMasterTimeline,
  computeCorridorLayout,
  findActiveFeatureBeat,
  findActiveStationIndex,
  resolveStationKey,
  resolveStationTargetProgress,
} from "../../apps/landing/src/components/corridorTimeline"

describe("corridorTimeline math & station registry", () => {
  afterAll(async () => {
    ScrollTrigger.disable()
    gsap.ticker.sleep()
    await new Promise((r) => setTimeout(r, 80))
  })
  it("normalizes legacy anchor hashes and unknown IDs deterministically", () => {
    expect(resolveStationKey("")).toBe("hero-entry")
    expect(resolveStationKey("#top")).toBe("hero-entry")
    expect(resolveStationKey("#dashboard")).toBe("hero-entry")
    expect(resolveStationKey("#features")).toBe("pillars")
    expect(resolveStationKey("#previews")).toBe("architecture-previews")
    expect(resolveStationKey("#get-started")).toBe("cta")
    expect(resolveStationKey("pricing")).toBe("pricing")
  })

  it("allocates 13 contiguous slices ending with final snapTarget === 1", () => {
    const allIds = CORRIDOR_STATION_CATALOG.map((s) => s.id)
    const layout = computeCorridorLayout(allIds)

    expect(layout.slices).toHaveLength(13)
    expect(layout.slices[0].dwellStartProgress).toBe(0)
    expect(layout.slices[0].dwellCenterProgress).toBe(0)
    expect(layout.slices[12].dwellEndProgress).toBe(1)
    expect(layout.slices[12].endProgress).toBe(1)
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
    expect(findActiveStationIndex(layout.slices, 1)).toBe(12)
    expect(findActiveStationIndex(layout.slices, pillars.dwellCenterProgress)).toBe(pillars.index)
    expect(findActiveFeatureBeat(pillars, pillars.beatCenters[0], 3)).toBe(0)
    expect(findActiveFeatureBeat(pillars, pillars.beatCenters[1], 3)).toBe(1)
    expect(findActiveFeatureBeat(pillars, pillars.beatCenters[2], 3)).toBe(2)
  })

  it("keeps S0 active past dwellEndProgress until the visual crossfade midpoint before S1", () => {
    const allIds = CORRIDOR_STATION_CATALOG.map((s) => s.id)
    const layout = computeCorridorLayout(allIds)
    const s0 = layout.slices[0]
    const s1 = layout.slices[1]

    // Immediately after S0 dwell ends (still before S1 even begins approaching), S0 must stay active
    expect(findActiveStationIndex(layout.slices, s0.dwellEndProgress + 0.001)).toBe(0)
    // Midway between S0 dwellEnd and S1 dwellStart sits the balanced crossfade boundary
    const midpoint = (s0.dwellEndProgress + s1.dwellStartProgress) / 2
    expect(findActiveStationIndex(layout.slices, midpoint - 0.002)).toBe(0)
    expect(findActiveStationIndex(layout.slices, midpoint + 0.002)).toBe(1)
  })

  it("resolveStationTargetProgress targets Beat 01/03 for multi-beat stations rather than Beat 02", () => {
    const allIds = CORRIDOR_STATION_CATALOG.map((s) => s.id)
    const layout = computeCorridorLayout(allIds)
    const pillars = layout.slices.find((s) => s.id === "pillars")!
    const footer = layout.slices[layout.slices.length - 1]

    expect(resolveStationTargetProgress(layout.slices[0], layout.slices.length)).toBe(0)
    expect(resolveStationTargetProgress(pillars, layout.slices.length)).toBe(pillars.beatCenters[0])
    expect(resolveStationTargetProgress(pillars, layout.slices.length)).not.toBe(pillars.dwellCenterProgress)
    expect(resolveStationTargetProgress(footer, layout.slices.length)).toBe(1)
  })

  it("configures continuous non-snapping smooth Scrub (scrub >= 0.7) without wheel-fighting snap", () => {
    gsap.registerPlugin(ScrollTrigger)
    const createSpy = vi.spyOn(ScrollTrigger, "create")
    const origScrollTo = window.scrollTo
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo

    const runway = document.createElement("div")
    const viewport = document.createElement("div")
    const stations = CORRIDOR_STATION_CATALOG.map((meta) => {
      const el = document.createElement("section")
      el.dataset.station = meta.id
      viewport.appendChild(el)
      return el
    })
    runway.appendChild(viewport)
    document.body.appendChild(runway)

    try {
      const ctrl = buildCorridorMasterTimeline({
        gsap,
        ScrollTrigger,
        runway,
        viewport,
        stations,
        gridEl: null,
        progressEl: null,
        onStationChange: () => {},
        onFeatureBeatChange: () => {},
        onDialProgress: () => {},
      })
      const vars = createSpy.mock.calls[createSpy.mock.calls.length - 1]?.[0] as {
        scrub?: number
        snap?: unknown
        onUpdate?: (self: { progress: number }) => void
      }
      expect(typeof vars.scrub).toBe("number")
      expect(vars.scrub!).toBeGreaterThanOrEqual(0.7)
      expect(vars.snap).toBeUndefined()
      ctrl.destroy()
    } finally {
      createSpy.mockRestore()
      window.scrollTo = origScrollTo
      runway.remove()
    }
  })

  it("uses GPU y-transform on gridEl, culls off-window stations, and avoids redundant onStationChange calls", () => {
    gsap.registerPlugin(ScrollTrigger)
    const createSpy = vi.spyOn(ScrollTrigger, "create")
    const origScrollTo = window.scrollTo
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo

    const runway = document.createElement("div")
    const viewport = document.createElement("div")
    const gridEl = document.createElement("div")
    const stations = CORRIDOR_STATION_CATALOG.map((meta) => {
      const el = document.createElement("section")
      el.dataset.station = meta.id
      viewport.appendChild(el)
      return el
    })
    runway.appendChild(gridEl)
    runway.appendChild(viewport)
    document.body.appendChild(runway)

    const onStationChange = vi.fn()
    try {
      const ctrl = buildCorridorMasterTimeline({
        gsap,
        ScrollTrigger,
        runway,
        viewport,
        stations,
        gridEl,
        progressEl: null,
        onStationChange,
        onFeatureBeatChange: () => {},
        onDialProgress: () => {},
      })

      // At progress=0, distant off-window station (`footer`) should drop GPU promotion (willChange=auto) & keep opacity=0
      expect(stations[0].style.willChange).toBe("transform, opacity")
      expect(stations[stations.length - 1].style.willChange).toBe("auto")
      expect(stations[stations.length - 1].style.opacity).toBe("0")

      // Drive timeline to end: gridEl must use transform (y), never main-thread backgroundPositionY
      const vars = createSpy.mock.calls[createSpy.mock.calls.length - 1]?.[0] as {
        animation?: gsap.core.Timeline
        onUpdate?: (self: { progress: number }) => void
      }
      vars.animation?.progress(1)
      expect(gridEl.style.backgroundPositionY).toBe("")

      // Calling onUpdate repeatedly within hero dwell must not re-fire onStationChange unnecessarily
      const initialCalls = onStationChange.mock.calls.length
      vars.onUpdate?.({ progress: 0.01 })
      vars.onUpdate?.({ progress: 0.02 })
      expect(onStationChange).toHaveBeenCalledTimes(initialCalls)

      ctrl.destroy()
    } finally {
      createSpy.mockRestore()
      window.scrollTo = origScrollTo
      runway.remove()
    }
  })
})
