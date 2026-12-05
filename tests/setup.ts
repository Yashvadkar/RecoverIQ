import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

if (typeof window !== "undefined") {
  if (typeof window.matchMedia !== "function") {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    })
  }
  if (typeof globalThis.IntersectionObserver === "undefined") {
    globalThis.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
      root = null
      rootMargin = ""
      thresholds = []
    } as unknown as typeof IntersectionObserver
  }
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  }
  const OrigRequest = globalThis.Request
  if (typeof OrigRequest === "function") {
    globalThis.Request = class extends OrigRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        if (init && "signal" in init) {
          const { signal: _s, ...rest } = init
          super(input, rest)
        } else {
          super(input, init)
        }
      }
    } as typeof Request
  }
}

afterEach(() => {
  if (typeof document !== "undefined") {
    cleanup()
  }
})
