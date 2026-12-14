---
title: "Building Shell: The Union's Tuck Threw in Cell Laying"
type: issue
area: building-shell
status: resolved
date: 2026-11-14
verified_by:
  - apps/building-shell/tests/tuck.test.ts
  - "ISSUE-building-shell-union-tuck.md: the split-band courtyards a tuck once made throw build"
  - "ISSUE-building-shell-union-tuck.md: the pinned cases the tuck pass cured are clean"
---

# The union's tuck threw in Cell laying

This note merges two issue notes that turned out to describe one defect. They were the Cell side and ShellEdge
mismatch (the Court25 class) and two Cells running the same way along one NetEdge (the U8 class). Both were opened by
WP-C1 (BSA.D268) and both are now resolved.

## What threw

Cell laying (`cells.ts`, deleted by the Cell removal) threw one of two errors:

```
cell <id>: side <a>-<b> (<x>, <y>, <z>) to (<x>, <y>, <z>) reads ShellEdge <n>, its NetEdge -1
vertex <id> at (<x>, <y>, <z>): two Cells run the same way along one NetEdge
```

Some inputs threw neither. They built silently with overlapping Cells and one or two Unclassified Edges.

## Cause (BSA.F87)

Manifold's union sometimes leaves a **tuck**. The closed surface turns back on itself through 180 degrees at a **fold**
edge and tucks part of its area away in zero volume. A tuck is two layers on one plane, facing opposite ways over the
same ground. Each layer is part of a real face:

- the lower layer is a lower storey's Gable, Cheek or courtyard cut face (`Internal`) on a wall line;
- the upper layer is the Wall of a taller Ring on the storey above, whose end lies inside the gable's span.

Cells were laid on both layers. Which error appeared depended on where the lattice fell on the tuck:

- the mismatch, where a Cell side lay on a ShellEdge in one layer and was interior to the other;
- the two-Cells clash, where both layers shared an interior side.

The fold itself was an Unclassified Edge. Cleaning's sheet removal (`removeSheets` in
[clean.ts](../../apps/building-shell/src/clean.ts)) did not remove the tuck, because each layer is edge-connected to
real surface on its own plane.

Why Manifold leaves the tuck is not established. It depends on raw parts away from the contact, so no rule predicts it
from the inputs.

## Remedy (BSA.D272, the user's ruling)

The tuck is **labelled, not removed**. No triangle is deleted and nothing is welded. The pass is
[tuck.ts](../../apps/building-shell/src/tuck.ts), run between the imprint and the re-tag pass in
[union.ts](../../apps/building-shell/src/union.ts).

- **Found exactly.** A plane holds a tuck when the mesh covers it from both sides and a fold joins the two orientations.
  A fold is a mesh edge with a triangle of each orientation on its two sides. Coplanar opposite faces with no fold
  between them, such as near-touching islands, are not a tuck. The tuck is the ground both orientations' triangles
  hold, and its outline is read as the imprint reads winner boundaries.
- **Cut.** Both layers are cut along the outline by the imprint's own cut (`cutAlongBoundaries` in
  [imprint.ts](../../apps/building-shell/src/imprint.ts)), and a neighbour that shares a cut edge is split too. Outline
  corners are made at one exact position on both layers. The cut mesh must come back from `Manifold.ofMesh` closed, with
  the same genus.
- **Labelled.** After the re-tag, every triangle of either layer that lies in the tuck takes the new face kind `Tuck`.
  It keeps its storey, wall, plane and part. The rest of each real face keeps its own kind, identity and provenance.
- **No Cells.** The shell lays no Cells on any face (Cell removal decision 1); the tuck's two layers carry no ShellEdge.
- **Rims read through.** On a rim line, one layer meets a real face X and the other meets a real face Y. The true
  building has one edge there, X against Y. That edge is one ShellEdge with faces X and Y and the kind the Edge table
  gives the pair. A rim where both layers meet the same face is not an edge,
  and neither is the fold. Both are in [edges.ts](../../apps/building-shell/src/edges.ts).
- **Guarded.** A fold left between two faces that are not both `Tuck` is a hard error that names its place and faces.
- **Reported.** `ShellReport.tucks` counts the tucks, and the viewer draws `Tuck` in its own colour.

## The fixtures

The 9 split-band courtyards WP-C1 left red now build. Their tests are in
[robustness.test.ts](../../apps/building-shell/tests/robustness.test.ts):

- 7 threw the mismatch: `s6h250`, `s6h263` and `s6h300/SplitCourt8`, `s12h250` and `s12h300/SplitCourt20`,
  `s13h263/SplitCourt38`, and `s13h300/SplitCourt11`;
- 2 threw the clash: `s13h250` and `s13h300/SplitCourt38`.

These pins of the same cause were cured:

- `s6h263/U8` and `s6h300/U8` build clean;
- `s1h250/Court29`, `s1h300/Court29`, `s10/Court35` at all three heights, and `CoveredRiseOnCutLine` build clean;
  their surviving Internal cut face was a tuck's lower layer;
- `s13h250/Court21`, `s13h300/Court21` and `CoveredRiseCellClash` build, and keep the one exposed Cheek of the Cheek
  class.

BSA.F87's reduced inputs, its silent variants and their x-mirrors are held in
[tuck.test.ts](../../apps/building-shell/tests/tuck.test.ts). The covered-storey roofs spec cured every one of them
(BSA.D378): decision 14, as BSA.D375 amends it, keeps a gable whole under the storey above, so no gable ends at the
tower's corner and no fold forms. Each now builds closed with no tuck, and the labelling is held on `U8Seed6h300`, which
still tucks.

## `U8Seed6h300`'s tuck under the plate outline (BSA.F126)

[U8Seed6h300](../../apps/building-shell/golden/U8Seed6h300.json) is the golden fixture whose tuck the covered-storey roofs
plate outline (BSA.D370) changed. Its tuck count is unchanged and no tuck is new, but each of its two layers on the plane
`y = 550` (storey 1 facing -y, storey 2 facing +y) grows from 6,516.1 cm² to 19,548.3 cm². The outline change moves the
faces Manifold tucks; the cause of a tuck is still unknown (BSA.F87).

## The tucks the covered-storey roofs spec added (BSA.F129, BSA.D384)

The covered-storey roofs spec raised the tucked split-court builds from 4 to 97, and gave draft 10
([GableUnderTowerCorner](<../../examples/NarrowUpperStorey-draft.input (10).json>)) a tuck it did not have. Prediction 49
(no fixture gains a tuck) failed for these builds, and BSA.D383 amended it: a new tuck is explained and labelled, and
prevented only where prevention is cheaper than labelling.

**The mechanism (BSA.F129).** Every new tuck lies where a storey's gable piece faces a passing Ring's upper wall prism
back to back. The two faces are coplanar and opposite, and the contact between them is bare: no third part of the
union holds it. The contact is not new. At `513b6c5` it lay on the same planes with the same overlaps (draft 10's is
122,779.1 cm² in both trees), but the storey's hip solid held 50 to 75% of it on both sides. Spec decision 2 ends the
hip solid at the wall line, so nothing holds it now. Draft 10's tuck is this contact on `y = 2000`, where its N gable on the
abutted stretch x 500 to 1000 lies back to back with ring 3's S wall: the storey 1 layer faces +y and the storey 2 layer
faces -y, each 122,779.1 cm² over z 500 to 750.

**The figures (BSA.F129).** Over 2,421 split-court builds (seeds 1 to 13, at 250, 263 and 300 cm, with their one-pitch
twins):

| tree | contacts of this kind | bare | tucked | builds that tuck |
|---|---|---|---|---|
| head | 1,492 | 1,492 | 111 | 97 |
| `513b6c5` | 1,470 | 27 | 4 | 4 |

- Every Tuck face in both trees lies on this contact kind. Gable/Gable, Cheek/Gable and Wall/Wall contacts never tuck.
- A bare contact tucks only sometimes. Whether it does depends on parts away from it: dropping draft 10's storey-1 wall
  prism, its hip solid or its storey-2 tower removes its tuck (BSA.F87). Which of two bare contacts tucks is Manifold's
  choice: `s2h250/SplitCourt8` and its unsplit twin have the same bare contacts and tuck on different ones, so the twin
  builds two Tuck faces of 10,547 cm² each that the split fixture does not. No half of that split is held by the storey
  above, so BSA.D377's exemption does not cover it.
- No prevention is clearly cheap. Embedding, trimming or pushing a part each adds faces to tag and moves the contact to
  the upper plate, a known tuck site; burying the contact again would change spec decision 2's outline.

**Accepted as labelled artefacts (BSA.D384).** The tuck pass already labels both layers `Tuck` and
them, which covers all 97 builds, so no prevention is made. The rise from 4 to 97 tucked builds is a known cost for the
Cell-free unit and for the MCF reading of the shell.

**The red tests.** Eight tests of the correct result stay red under this note, until a tuck is prevented. None is a
pin: each asserts what the correct build is.

- `GableUnderTowerCorner builds with no tuck (prediction 49)` in
  [covered-storey.test.ts](../../apps/building-shell/tests/covered-storey.test.ts).
  The U3 crickets (BSA.D424) leave it two tucks where it had none without them, so the test stays red under this note.
- The six split-band courtyards `s6h250/SplitCourt8`, `s6h263/SplitCourt8`, `s6h300/SplitCourt8`,
  `s12h250/SplitCourt20`, `s12h300/SplitCourt20` and `s13h300/SplitCourt11`, each as `split-band courtyard <key> builds`
  in [robustness.test.ts](../../apps/building-shell/tests/robustness.test.ts). They tucked until the holed roof (holed
  roof decision 48) left them none, and `TUCKS_GONE_WITH_THE_CUT` there states that none is the correct result.
- `SplitCourt8, at one pitch, with no half held by the storey above, builds its unsplit twin's canonical shell` for
  seed 2 at 250 cm storeys, in the same file.

