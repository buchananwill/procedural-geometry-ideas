---
title: "Demo: pnpm lint fails on an explicit any in the D0L system page"
type: issue
area: dol-system
status: open
date: 2026-12-25
priority: low
---

# Demo: `pnpm lint` fails on an explicit `any` in the D0L system page

Found on 2026-12-23 while checking the repo for the 0.3.0 release. **`pnpm lint` exits 1, so it cannot be used as a gate
until this is fixed.** Nothing is wrong with the page's behaviour, and the demo is not published.

- **The error:** `lastFittedOutputRef = useRef<any>(null)` in
  [dol-system/page.tsx](../../apps/demo/src/app/dol-system/page.tsx), under `@typescript-eslint/no-explicit-any`. The ref
  is only ever given `dolGeneration.currentTurtleOutput`, so that value's type is the one it needs.
- **A warning beside it:** `openNavbar` in [AppShellLayout.tsx](../../apps/demo/src/app/AppShellLayout.tsx) is assigned
  and never used.

`pnpm lint` covers the demo only. The three published packages have no lint script.
