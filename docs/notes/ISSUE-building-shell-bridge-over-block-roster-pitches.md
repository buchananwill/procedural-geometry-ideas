---
title: "Building Shell: BridgeOverBlock at mixed pitches, the roof through the bridge floor moved with the plate outline"
type: issue
area: building-shell
status: open
date: 2026-12-12
---

# BridgeOverBlock at mixed pitches, the roof through the bridge floor moved with the plate outline

Found by BSA.D378, which classified the tests the covered-storey roofs spec (U1) left red. The widened pitch sweep
(`rosterPitchCases` in [robustness-fixtures.ts](../../apps/building-shell/tests/robustness-fixtures.ts)) builds
`BridgeOverBlock` with its Rings at two pitches, laid by Ring (`@p/qr`: the even Rings at `p`, the odd at `q`).
`BridgeOverBlock` is two three-storey towers, a one-storey block between them and a bridge on storey 2 over the block.
Its Ring indices are the towers 0 and 1, the block 2, the bridge 3.

## What changed

Covered-storey roofs decisions 1 and 2 solve storey 0's roof over its plate Rings alone. The towers stand through storey
0, so they no longer win the block's union walls, and the block's roof is the block's own at `p` on every side. Before,
the E tower's `q` shaped the block's E side. The sweep's pins carried the Roof-Underside Edges the old roof made (BSA.F52:
the block's hip rises through the tunnel and meets the bridge floor at z = 500, which the pins call real geometry), and
that roof is gone.

Ten pins no longer hold. Each shows the same defect class at other ends, the uniform case at `p`. Each pin is removed from
`ROSTER_PITCH_DEFECTS`, kept there as a comment, so its test is red and asserts the correct result, as the project's pin
rule requires (BSA.D378). Each fails with the same two lines, which differ only in the Edges' ends:

| Case | Shell now | Edges now |
|---|---|---|
| `BridgeOverBlock@45/22.5r`, `@45/30r`, `@45/60r`, `@45/75r` | genus 2, expected 1 | 4 `SoffitJunction` Edges, the ring (250, 250) to (750, 350) at z = 500 |
| `BridgeOverBlock@60/22.5r`, `@60/30r`, `@60/45r`, `@75/22.5r`, `@75/30r`, `@75/45r` | genus 0, expected 1 | 2 `SoffitJunction` Edges, from x = 200 to x = 800, at y = 144.338 and 455.662 (`@60`) or y = 66.987 and 533.013 (`@75`) |

## Three cases that were clean

`BridgeOverBlock@45/7r`, `@60/7r` and `@75/7r` kept every invariant before, since the E tower's 7 degrees shaped a roof
that did not reach the bridge floor. They now measure the uniform `p` shell's genus and Edges (`@45`: genus 2 and four
`SoffitJunction` Edges). They are not pinned, and are red. They are regressions by BSA.D378's definition, and are reported
to the lead.

## What is open

Whether the block's roof meeting the bridge floor at the pitches where the uniform case does so is an accepted fact of
the roster, as BSA.F52 and `ROSTER_PITCH_DEFECTS` record it, or a defect to fix. The uniform cases at 40 degrees and above
stay pinned. Re-pinning the ten is a table edit: the old outcomes are in the comments of `ROSTER_PITCH_DEFECTS`, and the new
ones are the lines above.
