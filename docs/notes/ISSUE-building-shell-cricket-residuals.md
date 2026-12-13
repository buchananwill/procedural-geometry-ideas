---
title: "Building Shell: what the rebuilt crickets leave open (BSA.D424 to BSA.D430)"
type: issue
area: building-shell
status: open
date: 2026-12-13
part_of: ["./building-shell-covered-storey-roofs-decisions.md"]
---

# Building Shell: what the rebuilt crickets leave open

U3's rebuild (BSA.D424, BSA.D425, BSA.D426) builds a cricket on every inverse ridge of the cricket-free shell. Measured over 5,376 builds
(the covered-storey fixtures, the regression seeds and every robustness group but the golden and the named rosters, `Saved/u3/rebuild-runs/`), the
cricket-free shells hold 2,222 inverse ridges in the 5,358 builds that build (18 throw). The crickets cure all but 9: 5 are left and 4 created, all in the
nudge, pitch-end, sweep and roster-pitch groups, each a trough under 1 cm deep or one no pitch buries (class 1), and none is a cricket's own doing. This note holds the red tests
that remain and the rules the user ruled after the rebuild's specification (BSA.D429, BSA.D430), which the build breaks and which the next
session specifies.

## The red tests

Each asserts the correct result. None is a pin of its defect.

| Class | Test | What it reads |
|---|---|---|
| 1. No pitch buries the cricket (decision 32) | the nudge cases `RidgeEdge8`, `RidgeEdge12`, `ApexEdge12`, `OverhangApexOnEave12`; the pitch end `G74h250u`; the sweep `P56.330u`; the roster pitch `Overhang@40` | a trough under 1 cm deep, or one at the lower roof's own ridge, where the cricket is under the roof at its start and stands out past the ridge at every pitch, so `buried` is 0 and the trough is kept |
| 2. A cricket the cleaning refuses | `BridgeOverBlock@40` to `@44` and `@75/30s` in the widened pitch sweep; `Seed4Fuzz134` at 250, 263 and 300 cm in `clean.test.ts` and in the four C2 and F-D tests of `robustness.test.ts`; `Fuzz68` (seed 3, both heights) | `cleanMesh`: a cap can neither flip nor merge its apex, at a corner of the roof's contact ring with the floor above or beside a small cricket; joined to [the cutter-rim note](./ISSUE-building-shell-cutter-rim-features.md) |
| 3. A tuck | `GableUnderTowerCorner builds with no tuck (prediction 49)` | two tucks, none without the crickets: BSA.F87's back-to-back gable contact, in [the tuck note](./ISSUE-building-shell-union-tuck.md), where its other red tests are listed |
| 4. A coplanar conflict | `OppositeGablesTPartFacing keeps spec decision 32's invariants, with its pinned Cheeks and conflicts only (decision 20)` in `rise.test.ts`, and any test that asserts an empty `conflicts`; measured on `Seed2Fuzz109` and `Seed3Fuzz3` (both heights) and `SplitBandAllGable75` | a cricket's Cheek lies on the plane of another face and the other wins, the report naming the conflict: its embed strip, kept whole beyond its island (decision 33), has its bottom on an overhanging storey's Underside (`Seed2Fuzz109`, `Seed3Fuzz3`), and a band end or back face lies on a Gable's plane (`OppositeGablesTPartFacing`, `SplitBandAllGable75`) |
| 5. An Unclassified Edge | `Court3` (seed 1, both heights) | one, on the wall x = 150, from the cricket's ridge (z 342.3) down to the plate |
| 6. A BSA.D429 or BSA.D430 rule broken | `ColumnBesideGable35 (examples/NarrowUpperStorey-draft.input (12).json): no vertical face in view, no ridge end loose` in [cricket.test.ts](../../apps/building-shell/tests/cricket.test.ts) | the cricket's ridge ends in the 22.5 degree roof 141 cm from its wall; its other end stands on the gable's face 41.9 cm under the 35 degree gable's apex |
| 7. A pre-cricket defect, read with crickets off | `GapAligned1` and `GapAligned3` in `near-touching islands (journal decision 150, F6)` in [robustness.test.ts](../../apps/building-shell/tests/robustness.test.ts) | the robustness sweeps build every generated layout with crickets off (covered-storey roofs decision 35, BSA.D431), where a build is its first union. The two islands' eaves, 1/1024 and 3/1024 cm apart, meet in a level trough that only a cricket bridges, so the cricket-free shell fuses them into one component: `genus per component 0, expected 0,0: genus 0 at (0, 0, 0)`, the signature they read before the crickets (BSA.D424). With crickets on, both build two components, clean, and the golden `GapAligned1` asserts that. The tests stay as they are: each asserts the correct result for a build that is meant to hold troughs, so it is red by the option and not by a bug, and it is not re-pinned (BSA.D266). The `GapOffset` cases are unaffected (measured: the other eight cases of the group pass crickets off). Both stay red while this pair builds with crickets off |

The legacy signature pins of the `BridgeOverBlock` family (`@45` to `@51`, `@45/7r` and its siblings, `@60/45s`, `@75/45s`) are stale again: the
draft's re-pin recorded stubs of 0.1 cm, the sink is now 1 cm, and the genus and the SoffitJunction ends moved. They are not re-pinned (the project
rule), and each reads the same defect, a roof meeting the floor above.

## What the measure says of BSA.D429 and BSA.D430

Over the same builds, 2,213 crickets are built and 2,208 build a part (5 are wholly under the roof, their stubs recorded).

- **BSA.D429, a vertical face a cricket leaves in view:** 2 crickets, in `GapAligned1` and `GapAligned3`, where the cricket bridges the gap between two islands.
- **BSA.D429, a ridge end that meets no apex, ridge or existing vertical face:** 2,789 of 4,366 ridge ends, in 2,183 of the 2,208 crickets with a part.
  A cricket ends its ridge where it is buried, so every roof against a roof cricket ends both ends in the roof, and a cricket against a wall meets
  the wall at one. 25 crickets leave no ridge in view, all in the `BridgeOverBlock` family.
- **BSA.D430 (a), a gable's apex:** all 22 crickets against a Gable face miss it: `ColumnBesideTallGable` case #3, `ColumnBesideGable35`,
  `GableUnderTowerCorner` and the `Court1`, `Court13`, `Court25`, `Court32`, `SplitCourt1`, `SplitCourt19`, `SplitCourt25`, `SplitCourt37`, `U1`, `U13`,
  `U25` and `U32` builds.
- **BSA.D430 (b), a ridge higher than the roof's:** none. No cricket's ridge stands higher than the highest point of a roof face beside its trough; the
  least margin is 0.1 cm (case #1's ridge, 603.44 cm, under the box roof's 603.55 cm).
- **BSA.D430 (c), the outer tips:** the rakes start 1 cm under the trough, so a level stub of 1 / tan(pitch) is left at each tip. 1,699 crickets leave
  2 cm or less (pitch from 26.6 degrees), 474 leave 2 to 10 cm, 35 leave over 10 cm (the shallowest, 0.93 degrees in `P51.486u`, leaves 61 cm), and 5
  leave the whole trough.
- **Draft 12 (`ColumnBesideGable35`):** the cricket is at 22.5 degrees (`sinkPitch`) under a 35 degree gable. It breaks BSA.D429's loose end and
  BSA.D430 (a), keeps (b), and leaves a 2.4 cm stub at each tip for (c).
