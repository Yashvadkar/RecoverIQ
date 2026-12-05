# RecoverIQ Design Lockfile (`DESIGN.md`)

**Locked Archetype:** Hybrid `editorial-minimal` (`apps/landing`) + `enterprise-saas` (`apps/portal`)  
**Theme Polarity:** Light Paper Editorial Canvas (`#f5f4ee` / `#ffffff`) anchored by Deep Obsidian-Teal Surfaces (`#0c2f35`)  
**Density:** Scannable Bento & Precision Tabular (`font-variant-numeric: tabular-nums`)  
**Visual Inspiration Grammar:** `getlayers.ai` (`Relay`, `Kelder`, `Calder Venn`, `Northwall`, `Artefakt`, `House`) + SaaS UI structure (`Refero`, `BentoGrids`, `Saaspo`, `Land-book`)

---

## 18-Token Contract (`shared/tokens.css`)

```css
:root {
  /* Surfaces & Ink */
  --rq-page: #f5f4ee;
  --rq-paper: #ffffff;
  --rq-ink: #10292d;
  --rq-muted: #66726f;
  --rq-rule: #e2e0d6;

  /* Deep Anchors (Nav hero bezel / Compliance & Governance rail) */
  --rq-deep: #0c2f35;
  --rq-deep-ink: #eef2ec;
  --rq-deep-muted: #93aaa6;

  /* Brand & Data Semantic Accents */
  --rq-accent: #0f3238;
  --rq-accent-ink: #ffffff;
  --rq-gold: #726321;
  --rq-lilac: #cdc8f6;
  --rq-lilac-ink: #1e1a44;

  /* Status & Compliance Semantics */
  --rq-good: #236645;
  --rq-warn: #a8642e;
  --rq-bad: #b43c32;
  --rq-chart-1: #0f3238;
  --rq-chart-2: #a8963f;
  --rq-chart-3: #a9a2ee;
}
```

## Psychological & Visual Constraints

1. **Processing Fluency & Typographic Rhythm (Reber et al., 2004):** Maintain generous spacing (`16px–24px` bento gutters, crisp `1px solid var(--rq-rule)` hairline borders instead of blurry heavy drop shadows) so judges and operators scan balances, DPD buckets, and actions at first glance.
2. **Spatial Adjacency for Explainable AI (`PMID 35812230`):** Never hide risk-factor attribution inside a separate modal; render factor pills (`+pts / -pts` from `risk_scores.reasons`) directly beside the Risk Score gauge.
3. **3-Stage Trust Calibration (`PMID 41417472`, `PMID 21077562`):** Always display *(a) Why the score was assigned*, *(b) Safety rails active right now (`quiet_hours`, `guard_paid_closed`, `nudge_caps`)*, and *(c) Human override / proposal controls* (`weight_proposals`) so managers calibrate trust rather than blindly obeying automation.
4. **Dignity-First Stress Framing (`PMID 38075016`, `Johnson et al., 2012`):** Public `/pay/:caseId` self-cure screens deliver essential balance "gist" upfront with clear 2–3 structured choices (Pay in Full / Promise-to-Pay / Request Hardship Support) and zero intimidating or coercive copy.

## Forbidden Patterns

- Do **not** mix uncoordinated neon dark-mode gradients (generic cyberpunk glows) into RecoverIQ's warm paper / obsidian-teal brand palette.
- Do **not** clip rising wordmarks (`House`-style footer reveal) by pinning `end: "top 82%"`; use full scroll reach + clean padding.
- Do **not** hide missing features behind fake timers or unbounded client-side role masking (`borrower_pii` must only render for `agent` and `l2_manager`).
