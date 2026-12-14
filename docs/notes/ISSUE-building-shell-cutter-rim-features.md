---
title: "Building Shell: the cut's 1 cm rim puts features between the cleaning tolerance and the shell tolerance into a few builds"
type: issue
area: building-shell
status: open
date: 2026-12-13
part_of: ["./building-shell-covered-storey-roofs-decisions.md"]
---

# Building Shell: the cut's 1 cm rim puts features between the cleaning tolerance and the shell tolerance into a few builds

Found by the verification of covered-storey roofs U2 (BSA.F131, BSA.F132) and traced by its third revision (BSA.D397). Decision 23
cuts storey n's roof parts with the storey above's island prism inset `CUTTER_INSET_CM` = 1 cm, from 1 cm over the plate. The
cutter's corners and its bottom edge therefore stand 1 cm from the island's wall and 1 cm over the plate, and a roof feature near
them can come out between `CLEAN_TOLERANCE_CM` (0.0039 cm) and `SHELL_TOLERANCE_CM` (0.01 cm). The cleaning does not merge a
feature that size, and the Edge classification (decision 20) reads it as Indeterminate. This is decision 122's G5 class, "roof
features 0.004 to 0.012 cm across", which `NUDGE_DEFECTS` and `PITCH_END_DEFECTS` already pin; the cut moves where its members are.

**The rim itself is no longer a defect.** Revision 3 cured three other mechanisms of the cut (see "Cured" below). What stays open
is the class in this note, in 23 builds.

## The red tests

Each asserts the correct result: a clean build, every invariant. None is a pin of its defect.

| Test | Case | What it reads |
|---|---|---|
| pitch sweep, 300 and 250 cm | `P45.258u` | 2 Unclassified Edges, at (400, 0, base) to (400, 200, ·) and to (500, 100, ·) |
| pitch ends | `G5h250u`, `G5h260u`, `G5h270u`, `G5h280u`, `G5h290u`, `G5h300u` | 1 Unclassified Edge, vertical at (400, 200), from the lower roof up to the upper storey's plate |
| pitch ends | `G6.015h250u`, `G6.015h300u`, `G6.57h250u`, `G6.9h250u` | pinned before, signature moved by a float32 hair; the pin is removed; now 1 Unclassified Edge, vertical at (400, 200), where the Cells' throw was |
| widened pitch sweep | `BridgeOverBlock@22.5`, `@22.5/7r`, `/30r`, `/45r`, `/60r`, `/75r` | `cleanMesh`: cap 42 can neither flip nor merge its apex into its long edge, at (200, 200, 332.84) |
| widened pitch sweep | `BridgeOverBlock@44`, `@49`, `@63`, `@64` | pinned before, SoffitJunction ends moved by 1/1024 cm; the pin is removed (the genus is the old defect) |
| nudges at 250 cm | `RidgeEdge5` | pinned before, 2 Unclassified Edges, now 1; the pin is removed |

## Mechanisms, measured

- **`P45.258u`.** The hip's S slope is 1.009 high per cm, so the cutter's bottom edge (1 cm in, 1 cm up) lies 0.009 cm under the
  roof surface, 0.0045 cm normal to it. The union has a vertex at (400, 0.995, 300.995) on the roof-wall line, so the Wall
  triangle beside it has its opposite vertex within 0.0045 cm of the roof plane, and the shape reads Indeterminate. With the cutter
  starting 4 cm over the plate the case builds clean at both heights; no start clears the Bridge or `G5` cases.
- **`BridgeOverBlock@22.5`.** The cutter's corner at (199, 199) puts a vertex at (200, 199, 332.43) on the roof-wall line of the
  tower's wall, 1 cm from the hip diagonal's kink at (200, 200, 332.84). The Wall face's triangulation then has a triangle with
  its long edge from that vertex to the wall's top corner and the kink as its apex, 0.003 cm off the edge, which is a cap the
  cleaning's flip and merge both refuse.
- **`G5h250u` to `G5h300u`.** The hip diagonal ends at a vertex (200, 199.9935, 267.4975), 0.0065 cm from the island's corner
  (200, 200, 267.498): two vertices apart by more than the cleaning merges and less than the shell resolves. The Cells interpolated
  along the diagonal to (100, 99.997), which lay on no ShellEdge, and threw; the Cell removal (BSA.D398) deleted that throw and the
  Edge remains: 1 Unclassified Edge, vertical at (400, 200), from the lower roof (z 267.498 in `G5h250u` to 321.074 in `G6.015h300u`)
  up to the upper storey's plate at twice the storey height. It is the family `PITCH_END_DEFECTS` pinned as a low-pitch pocket.

No inset or start tried clears all of them (0.5, 2 and 3 cm for both lengths each move the members and none clears the set).

## Cured by the same revision

- `Seed11Fuzz10` (300 cm): the cut condition read the roof only along the island's outline, so a 52.5 degree roof 0.26 cm under
  the plate at the outline stood 1.04 cm through it at the cutter's outline, and the rim showed its cut face above the storey over
  it. The condition now reads the roof along the cutter's outline too (decision 23: every cut face lies inside the stack).
- `Court25`, `Court0`, `Court17` and the eight conflict pins of `GABLE_RISE_CONFLICTS` and `GABLE_RISE_SPLIT_CONFLICTS`: a gable
  kept under the storey above's flush wall (BSA.D375) has its raw face on the wall's plane, so the rim of it the cut leaves lies
  under the wall as a second identity on one plane. The conflict report read it only where an output triangle's centroid fell in
  the overlap, which the cut's triangulation made 148 of 660 random builds do. The rim's face on a covered wall stretch is now
  Internal, and an Internal triangle a real face holds takes that face in the re-tag pass. All nine pins are cured and removed.
- Thirteen `PITCH_END_DEFECTS` pins moved by the cut build clean and are removed.

## The crickets add six BridgeOverBlock reds and some more (U3 rebuild, BSA.D421)

The crickets stand on the towers' inner walls of `BridgeOverBlock`, and the cricket's part meets the roof's contact ring with the floor above, the
class above. Each asserts the correct result and is red:

- `BridgeOverBlock@40`, `@41`, `@42`, `@43`, `@44` and `@75/30s` in the widened pitch sweep: `cleanMesh`: a cap can neither flip nor merge its apex,
  at the corner of the contact ring (`@40`: (297.94, 299.13, 499.998)).
- `Seed4Fuzz134` at 250, 263 and 300 cm, in `clean.test.ts` (the move bound) and in the four C2 and F-D tests of `robustness.test.ts` (two heights each): the same refusal at
  (180, 300, 594.45), a cap beside a small cricket; and `Fuzz68` (seed 3, both heights), a 10 cm cricket's cap at (284.6, 155.6, 404.4).

The `BridgeOverBlock@22.5` family's six cases are the same refusal as before the crickets.

## What fixing this would take

A change to decision 23's constants or to the cleaning's tolerances, which is the lead's. Either raise `CLEAN_TOLERANCE_CM` toward
`SHELL_TOLERANCE_CM`, closing the window for all of G5, or choose the cutter's inset and start so that no roof of the wire's
5 to 75 degree range puts its bottom edge on the roof surface. Neither is measured.
