export type PortalKind = "nextjs" | "vite"

export interface PortalTargets {
  baseUrl: string
  kind: PortalKind
  loginUrl: string
  agentUrl: string
  branchManagerUrl: string
  regionManagerUrl: string
  executiveUrl: string
  payDemoHref: string
  payDemoLabel: string
  isExternalNextApp: boolean
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "")
}

export function resolvePortalTargets(env?: {
  portalUrl?: string
  portalKind?: string
}): PortalTargets {
  const rawUrl = env?.portalUrl || "http://localhost:3000"
  const baseUrl = normalizeUrl(rawUrl)
  const inferredKind: PortalKind =
    env?.portalKind === "vite" || env?.portalKind === "nextjs"
      ? env.portalKind
      : baseUrl.includes(":5174")
        ? "vite"
        : "nextjs"

  const isNext = inferredKind === "nextjs"

  return {
    baseUrl,
    kind: inferredKind,
    loginUrl: `${baseUrl}/login`,
    agentUrl: isNext ? `${baseUrl}/agent` : `${baseUrl}/worklist`,
    branchManagerUrl: isNext ? `${baseUrl}/manager` : `${baseUrl}/branch`,
    regionManagerUrl: isNext ? `${baseUrl}/manager` : `${baseUrl}/region`,
    executiveUrl: isNext ? `${baseUrl}/executive` : `${baseUrl}/governance`,
    // Shubham's Next.js app generates Razorpay payment short links dynamically via collectPayment instead of a static /pay/demo route.
    payDemoHref: isNext ? "#architecture-previews" : `${baseUrl}/pay/demo`,
    payDemoLabel: isNext ? "Interactive Threshold Demo" : "Borrower Pay Demo",
    isExternalNextApp: isNext,
  }
}

export const PORTAL_TARGETS = resolvePortalTargets({
  portalUrl: import.meta.env.VITE_PORTAL_URL,
  portalKind: import.meta.env.VITE_PORTAL_KIND,
})
