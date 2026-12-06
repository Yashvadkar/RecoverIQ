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
