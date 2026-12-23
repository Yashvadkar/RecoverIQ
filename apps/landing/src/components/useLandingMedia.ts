import { useMemo, useSyncExternalStore } from "react"

function useMediaQuery(query: string, serverValue: boolean) {
  const media = useMemo(() => {
    const list = typeof window === "undefined" ? undefined : window.matchMedia?.(query)
    return {
      subscribe(notify: () => void) {
        list?.addEventListener("change", notify)
        return () => list?.removeEventListener("change", notify)
      },
      snapshot: () => list?.matches ?? serverValue,
    }
  }, [query, serverValue])
  return useSyncExternalStore(media.subscribe, media.snapshot, () => serverValue)
}

// Avoid starting animations during hydration. In the Vite client, read both
// preferences before the first layout effect builds any ScrollTriggers.
export function useLandingMedia() {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)", true)
  const wide = useMediaQuery("(min-width: 900px)", false)
  return { reduced, wide }
}
