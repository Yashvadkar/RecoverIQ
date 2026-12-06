import * as React from "react"
import type { StationMeta } from "./corridorTimeline"

export interface WaypointRailProps {
  stations: StationMeta[]
  activeId: string
  onSelect: (id: string) => void
}

/** Right-edge desktop depth waypoint rail with accessible aria-current and arrow/page stepping. */
export function WaypointRail({ stations, activeId, onSelect }: WaypointRailProps): React.JSX.Element | null {
  if (stations.length <= 1) return null

  const activeIdx = Math.max(
    0,
    stations.findIndex((s) => s.id === activeId),
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    let nextIdx = -1
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      nextIdx = Math.min(stations.length - 1, activeIdx + 1)
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      nextIdx = Math.max(0, activeIdx - 1)
    } else if (e.key === "Home") {
      nextIdx = 0
    } else if (e.key === "End") {
      nextIdx = stations.length - 1
    } else {
      return
    }
    e.preventDefault()
    onSelect(stations[nextIdx].id)
  }

  return (
    <nav className="ttl-rail" aria-label="Section depth waypoints" onKeyDown={handleKeyDown}>
      {stations.map((s, idx) => {
        const num = String(idx + 1).padStart(2, "0")
        const isCurrent = s.id === activeId
        return (
          <button
            key={s.id}
            type="button"
            className="ttl-rail-btn"
            data-on={isCurrent || undefined}
            aria-label={`${num} ${s.label}`}
            aria-current={isCurrent ? "step" : undefined}
            onClick={() => onSelect(s.id)}
          >
            <span className="ttl-rail-tip">{s.label}</span>
            <i aria-hidden="true" />
          </button>
        )
      })}
    </nav>
  )
}
