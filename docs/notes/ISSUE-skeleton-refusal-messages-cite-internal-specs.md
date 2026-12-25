---
title: "Skeleton: four refusal messages cite internal specs, and the dashboard shows them to visitors"
type: issue
area: straight-skeleton
status: open
date: 2026-12-25
priority: low
---

# Skeleton: four refusal messages cite internal specs, and the dashboard shows them to visitors

Found on 2026-12-24 while fixing the same fault in the dashboard. A site that embeds the dashboard reported that the
parcels report cited `BSA.D282`. That text was the dashboard's own, and `@proc-geo/dashboard` 0.3.1 replaced it. **Core's
diagnostics carry citations of the same kind, and they are unchanged.** The dashboard shows a core refusal word for
word, so a visitor whose holed shape is refused can read "(decision 21)", which they have no way to follow. An npm user
of `@proc-geo/core` sees the same text on `result.diagnostics`.

## The messages

All four are the `detail` of a `simultaneous-across-rings` diagnostic, and of the `step-failure` that repeats it. The
first three are reasons, and the fourth is the sentence that follows whichever reason applies.

| Where | What it cites |
|---|---|
| `wholeLayerRefusal`, [whole-events.ts](../../packages/core/src/straight-skeleton/whole-events.ts) | `(flat-ring and third-front spec, decision 44)` |
| `pairwiseLayerRefusal`, same file, two messages | `(decision 21)` |
| `pairwiseLayerRefusal`, same file | `(decision 22)` |
| `refuseUnsettledLayer`, [algorithm-complex-cases.ts](../../packages/core/src/straight-skeleton/algorithm-complex-cases.ts) | `in a form the simultaneous-rings spec refuses by name` |

They were found by a scan of every string, template and JSX text in `packages/core/src`, `packages/dashboard/src` and
`apps/demo/src`. Nothing else shown to a user cites a decision, a finding or a spec.

## To reproduce

Solve grid draw `uniform-1-523`, the dashboard's `REFUSAL_SPECIMEN`
([holed-specimens.ts](../../packages/dashboard/tests/fixtures/holed-specimens.ts)), and read the result's diagnostics.

## What a fix has to change with the wording

The citations are how two suites tell one refusal from another, so removing them alone turns tests red or, worse, makes
one pass without checking anything:

- [holed-simultaneous-rings.test.ts](../../packages/core/tests/straight-skeleton/holed-simultaneous-rings.test.ts)
  expects the detail to contain `(decision 21)`.
- [holed-grid-fuzz.test.ts](../../apps/building-shell/tests/holed-grid-fuzz.test.ts) expects `(decision 21)` on two
  draws. Its `refusedByTheRules` finds a decision 44 refusal by the text `third-front spec, decision 44)`, and the test
  that uses it asserts that **no** draw matches. If the wording changes and the matcher does not, that test stays green
  whatever the solver does.

A machine-readable reason on the diagnostic, such as a code beside `kind`, would let the tests stop reading prose. That
adds to core's public types, so it is a choice to make and not a detail of the fix.

**Not checked:** whether the C++ port in the Piste Perfect repo matches on this wording.

The fix ships in a release of `@proc-geo/core`. The dashboard's own text is held free of such citations by
[shown-text.test.ts](../../packages/dashboard/tests/components/shown-text.test.ts), which could be the model for a test
of core's messages.
