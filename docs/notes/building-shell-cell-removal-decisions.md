---
title: "Building Shell: Cell Removal — Fixed Design Decisions"
type: decision-spec
area: building-shell
status: completed
date: 2026-12-13
depends_on: ["./building-shell-prototype-decisions.md"]
verified_by: [apps/building-shell/tests/provenance.test.ts, apps/building-shell/tests/fold-check.test.ts, apps/building-shell/tests/golden.test.ts]
---

# The shell drops its Cells

The user ruled that the building shell drops its Cells (BSA.D398, amending BSA.D381). The C++ arc MCF (Piste Perfect)
owns the Cell cut and everything downstream of it in C++ (BSA.D379, MCF.D3). This unit runs on
`feature/covered-storey-roofs` from `3a1f058`, where U2 of the
[covered-storey roofs spec](./building-shell-covered-storey-roofs-decisions.md) is closed with its golden re-export
(BSA.D407), and before U3. U3 and U4 then never build Cells. MCF was consulted before this revision and its answers are
folded in (BSA.F135, BSA.D409).

The spec settles every reader of a Cell: for each, whether it is removed, kept with a new source, or kept as it is, and
why. It fixes declarations (§1, in code blocks) and behaviour (§2, numbered requirements), and carries no function
bodies. §5 names the searches that found the readers and the measurements behind §2, each with its tree and command.

## 1. Type Roster

**[cells.ts](../../apps/building-shell/src/cells.ts)** — deleted whole: `ShellCell`, `Axis`, `FaceFrame`, `faceFrame`,
`FrameTable`, `EdgePoints`, `edgePoints`, `SplitLine`, `LatticeAxis`, `LatticeRect`, `SplitTable`, `SpanTable`,
`onSplitLine`, `EdgeCrossing`, `BoundaryPoint`, `SidePoint`, `shoelace`, `onLattice`, `ContourLobe`, `contourLobes`,
`withBoundaryPoints`, `splitAtHoles`, `CellNet`, `layCells`, `interiorSideKind`, `CornerAt`, `vertexRecords`, `CellRun`,
`VertexSheet`, `OriginRecord`, `originRecord`, `cornerBisector`, `fanTriangleOf`, `RunPlace` and every private helper in
it.

**[vertices.ts](../../apps/building-shell/src/vertices.ts)** (new): the vertex records, moved out of `cells.ts` and
reduced to what needs no Cell.

```ts
import type {EdgeAssembly, MeshOrigin, ShellVertex, VertexRegistry} from './edges.ts';
import type {FaceAssembly, FaceSource} from './faces.ts';

/** Per vertex id: the ids of the ShellEdges the vertex lies inside, as a T-point (journal decision 96, F1). */
export function insideEdges(ea: EdgeAssembly, reg: VertexRegistry): number[][];

/** One vertex's faces, sheet by sheet (journal decisions 100, 110 and 140). */
export function vertexFaces(src: FaceSource, asm: FaceAssembly, ea: EdgeAssembly, o: MeshOrigin, inside: readonly number[]): number[];

/** Every ShellEdge endpoint's record, indexed by its registry id. */
export function vertexRecords(src: FaceSource, asm: FaceAssembly, ea: EdgeAssembly, reg: VertexRegistry): ShellVertex[];
```

**[edges.ts](../../apps/building-shell/src/edges.ts)** (changed).

AMENDED 2026-12-13 (BSA.D413): `ShellVertex` is declared in `vertices.ts`, beside `vertexRecords`, which makes it.

```ts
export interface ShellVertex {  // in vertices.ts (BSA.D413)
  id: number;
  p: Vec3;            // on the 1/1024 cm grid
  faces: number[];    // counter-clockwise seen from outside, sheet by sheet
  // was: also edges: number[] (NetEdge ids) and cells: number[] (Cell ids)
}
export interface MeshOrigin { vertices: NonEmpty<number>; point: Vec3 }  // was: {at: 'mesh'; vertices; point; inside?: number[]}
export const meshOrigin = (vertex: number, point: Vec3): MeshOrigin;    // was: returned {at: 'mesh', vertices: [vertex], point}
export interface VertexRegistry { positions: Vec3[]; origins: MeshOrigin[]; byKey: Map<string, number> }  // was: origins: VertexOrigin[]
export function vertexAt(reg: VertexRegistry, p: Vec3, origin: MeshOrigin): number;                      // was: origin: VertexOrigin
export interface FaceFan { halves: number[]; faces: number[] }                                           // was: also faceAt: number[]
export const edgesAtVertex = (edges: readonly ShellEdge[], vertex: number): ShellEdge[];                // new (BSA.D413): decision 37's ShellEdges at a vertex
// deleted: NetEdge, EdgeOrigin, FaceOrigin, VertexOrigin, findVertex
```

**[faces.ts](../../apps/building-shell/src/faces.ts)** (changed).

```ts
export interface ShellFace {
  // ...every other field unchanged...
  /** The distinct Ring sides its wall stands on (`faceSources`), ascending by model index then side; empty for every kind but Wall and Gable. */
  sources: SideSource[];  // was: CellSource[], the distinct sources of the face's Cells
}
```

**[provenance.ts](../../apps/building-shell/src/provenance.ts)** (changed).

```ts
export interface SideSource { ringModelIndex: number; side: number }  // was: CellSource
export interface SourceSpan { lo: number; hi: number; source: SideSource }
export const compareSources = (a: SideSource, b: SideSource): number;
export function sourceAt(spans: readonly SourceSpan[], s: number, reach: boolean): SideSource | null;
/** A point's coordinate along a Wall or Gable face's line: world x on a face facing ±y, world y on one facing ±x. */
export function alongWall(face: ShellFace, p: Vec3): number;  // new
/** A Wall or Gable face's sources, read from its own extent along its line; [] for every other kind. */
export function faceSources(face: ShellFace, spans: readonly SourceSpan[]): SideSource[];  // new
```

**[shell.ts](../../apps/building-shell/src/shell.ts)** (changed).

```ts
export interface ShellReport {
  conflicts: string[]; survivingInternal: number; unclassifiedEdges: number; cheeks: number; tucks: number;
  // partialCells: number — deleted
  newEdgeKinds: EdgeKind[];   // the new kinds this shell emits on a ShellEdge (was: on a ShellEdge or a NetEdge)
  newConventions: string[]; droppedRings: number[]; swallowed: PlateIslandRef[]; stranded: StrandedPiece[];
}
export interface BuildingShell { fixture: string; faces: ShellFace[]; edges: ShellEdge[]; vertices: ShellVertex[]; report: ShellReport }
// was: also netEdges: NetEdge[] and cells: ShellCell[]
export interface ShellBuild {
  shell: BuildingShell; union: ShellUnion; faces: FaceAssembly; edges: EdgeAssembly;
  /** Per face: the spans `makeSourceSpans` reads for it, in the fixture's own Ring indices; [] for every kind but Wall and Gable. */
  spans: SourceSpan[][];  // was: frames: FrameTable
}
export function buildShellFromUnion(fixture: ShellFixture, u: ShellUnion): ShellBuild;  // was: (wasm: Wasm, fixture, u)
// deleted: CONVENTION_UNDERSIDE_ROOF_INTERIOR, CONVENTION_ROOF_LINES_CUT, ROOF_LINE_KINDS, cutsRoofCell
```

**[golden.ts](../../apps/building-shell/src/golden.ts)** (changed).

```ts
export const GOLDEN_SCHEMA = 'building-shell/golden@2';           // was: 'building-shell/golden@1'
export const ShellReportSchema = z.strictObject({/* ... */});    // partialCells deleted
export const RETIRED_BY_CELL_REMOVAL = ['low-pitch pocket'] as const;  // new; joins RETIRED_RESIDUE_CLASSES
// LIVE_RESIDUE_CLASSES loses 'low-pitch pocket'
```

**[golden-fixtures.ts](../../apps/building-shell/tests/golden-fixtures.ts)** (changed).

```ts
/** The residue golden the Cell removal cured, promoted to a clean golden under its name. */
export const CELL_REMOVAL_PROMOTIONS: readonly CleanGolden[];  // new: G5.86h250, genus [0]
// RESIDUE_CLASSES loses its G5.86h250 entry
```

**[wire/dump.ts](../../apps/building-shell/src/wire/dump.ts)** (changed).

```ts
/** A shell built from a file's fixture, every face's sources and the dropped Rings named by the file's own Rings and sides. */
export function withFileModelIndices(shell: BuildingShell, adapted: Pick<AdaptedInput, 'modelIndices' | 'sideSlots'>): BuildingShell;
// unchanged signature; it no longer maps shell.cells, and its local map reads SideSource
```

**The viewer** (changed).

```ts
// viewer/readout.ts
export type Hit =
  | {kind: 'vertex'; id: number}
  | {kind: 'edge'; id: number}
  | {kind: 'surface'; face: number; point: Vec3};  // was: {kind: 'surface'; face: number; cell: number | null}
// deleted: cellLines

// viewer/scene.ts
export interface PickedFace { id: number; distance: number; point: Vec3 }  // was: no point
export type PickLayer = keyof Pick<Layers, 'solid' | 'ground' | 'edges' | 'vertices'>;  // was: also 'cellPick'
// deleted: the tint, cellPick and outlines layers, LINE_BIAS.outlines, a Cell's hit emphasis

// viewer/draft.ts
export function ringOfHit(build: ShellBuild, hit: Hit): number | null;  // signature unchanged; reads build.spans and hit.point

// viewer/toggles.ts
export const LAYER_KEYS = ['faces', 'edges', 'vertices'] as const;  // was: also 'cellOutlines'
export interface ToggleState { layers: Readonly<Record<LayerKey, boolean>>; raw: boolean; storeys: Readonly<Record<number, boolean>> }
// was: also highlightPartial: boolean and netKindOutlines: boolean; deleted: setHighlightPartial, setNetKindOutlines

// viewer/legend.ts
export type LegendGroup = 'Faces' | 'Edges' | 'Vertices' | 'Raw ghosts' | 'Interaction' | 'Orientation' | 'Defects';  // was: also 'Cells', 'Partial Cells'
export interface LegendEntry { group: LegendGroup; label: string; colour: number; casing?: number; count: number | null; note?: LegendNote }  // was: also netCount?: number
export type LegendOptions = Pick<ToggleState, 'layers' | 'raw' | 'storeys'>;  // was: also 'netKindOutlines' | 'highlightPartial'

// deleted — viewer/buffers.ts: cellTriangles, cellOutlineSegments, triangulatePolygon
// deleted — viewer/visibility.ts: cellShown, netEdgeShown
// deleted — viewer/palette.ts: OUTLINE_COLOUR, PARTIAL_LIGHTEN, lighten, partialColour, tintShades
```

**[pin-table.ts](../../apps/building-shell/tests/pin-table.ts)** (changed).

```ts
export type DefectCause =
  | 'roof-gable algorithm B, Cheek class'
  | "decision 132's cut rule exposes algorithm B's Cheek class (a regression)"
  | 'roof-gable algorithm B, cut-piece overshoot'
  | 'cleanMesh stuck cap'
  | 'a Gable-Wall edge, Unclassified (SplitCourt9 class)';
// was: also the Court25 class, the U8 class and "a Cell corner in no triangle of its face's fan", each read by
// `causeOf` from a Cell-laying message; their `CAUSE_CLASSES` rows and `causeOf` branches go with them
```

**[residue-pins.ts](../../apps/building-shell/tests/residue-pins.ts)** (changed): `PITCH_END_DEFECTS` keeps its name
and type and holds no pin; `NUDGE_DEFECTS` keeps every pin.

**[vertices.test.ts](../../apps/building-shell/tests/vertices.test.ts)** (new) and
**[cells.test.ts](../../apps/building-shell/tests/cells.test.ts)** (deleted).

**[ISSUE-building-shell-cutter-rim-features.md](./ISSUE-building-shell-cutter-rim-features.md)** (changed): its rows
for the ten `G5` and `G6` upper-storey reds read the Unclassified Edge that this removal leaves them.

## 2. Decisions

**What goes**

1. **The shell lays no Cells.** No record, report field, convention, view or test of the shell reads a Cell, a NetEdge
   or a lattice frame, because MCF owns the Cell cut and everything downstream of it (BSA.D379) and the user ruled the
   drop (BSA.D398).
2. **`BuildingShell` is its fixture name, faces, ShellEdges, vertices and report.** It has no `cells` and no
   `netEdges`.
3. **`ShellBuild` carries `spans` in place of `frames`.** `spans[f]` is the list `makeSourceSpans` returns for face `f`,
   the very spans its `sources` were read from, so the viewer reads provenance under the cursor from the build alone.
4. **`ShellReport.partialCells` is deleted**: it counted Cells and nothing else.
5. **`CONVENTION_UNDERSIDE_ROOF_INTERIOR` is deleted**: it named the `RoofInterior` kind on an Underside Cell's interior
   side, and only Cells had such a side.
6. **`CONVENTION_ROOF_LINES_CUT`, `ROOF_LINE_KINDS` and `cutsRoofCell` are deleted**: they compared the shell's exact
   Cell cut with the C++ staircase, and with no Cells the shell makes no cut to compare.
7. **`CONVENTION_CHEEK` and `CONVENTION_CORNER_BY_GEOMETRY` are kept as they are**: they name a face kind and a ShellEdge
   kind, neither of which reads a Cell.
8. **`newEdgeKinds` lists the new kinds the shell's ShellEdges carry.** Its value is unchanged on every fixture
   measured (§5), because a NetEdge's kind was its ShellEdge's or one of `WallHorizontal`, `WallVertical`,
   `GableHorizontal`, `GableVertical` and `RoofInterior`, none of which is in `NEW_EDGE_KINDS`.
9. **`EDGE_KINDS` keeps all 21 members, and the palette keeps a colour and an `EDGE_KIND_LIES_ON` row for each**, though
   no ShellEdge is ever `WallHorizontal` or `RoofInterior`. The list mirrors the C++ `EModularEdgeKind`, which C++
   output and the canonical diff carry, and `EDGE_KIND_LIES_ON` is typed over every `EdgeKind`, so its two rows for
   those kinds state where a C++ line of that kind lies.
10. **`buildShellFromUnion` takes the fixture and the union, with no `wasm`**: Cell laying's `CrossSection` was its only
    reader.

**What Cell laying's hard errors become**

11. **Every hard error raised in Cell laying, NetEdge assembly or the vertex records' Cell runs is deleted with its code,
    and nothing replaces it.** Each refused a Cell, a NetEdge or a lattice crossing that did not agree with the faces,
    and with no Cells there is nothing for them to disagree about.
12. **The axis refusal `faceFrame` made for Wall and Gable faces moves into `faceSources`.** A Wall or Gable face whose
    normal has `|n.z| > 1e-6`, or whose larger plan component is under `1 - 1e-6`, is a hard error naming the face, its
    kind and its storey, because the face's sources are read along an axis-aligned wall line. No such face is reached on
    any set measured (§5).
13. **`faceFrame`'s other refusals go with nothing in their place**: a Cheek off an axis-aligned vertical plane, and a
    Roof or Underside face on a vertical plane. Nothing else reads those faces' alignment, and none is reached on any set
    measured (§5).
14. **No sweep check replaces the Cell checks, and on this head none is needed.** Over the 3,862 builds of §5, every
    build in which a Cell check fired or Cell laying threw either builds clean without Cells (the 13 pitch-end pins,
    `G5.86h250` among them) or shows a non-Cell violation without Cells (the ten `G5` and `G6` upper-storey reds,
    `ApexEdge5` and `OverhangApexOnEave5`, each an Unclassified Edge).
15. **The two defect classes the Cell checks caught first keep their own checks.** A tuck left unlabelled is refused by
    `buildShellEdges`' fold error and held by `tuck.test.ts`. A folded roof is held by the roof-coverage property
    (`tests/roof-coverage.ts`), which `mixed-pitch-island`, `mixed-pitch-layouts`, `holed-fixtures` and
    `holed-grid-fuzz` run. ~~The robustness sweeps run neither of these through `invariantViolations`; that is the
    coverage the removal gives up (§3).~~ AMENDED 2026-12-13 (BSA.D412, replacing BSA.D410's amendment, which flagged
    a stacked golden): `invariantViolations` holds a folded roof per storey. A plan point under more than one Roof layer
    of the same storey, or a Roof face that faces down, is a violation; layers of different storeys are not. The bare
    and outside checks of `roofViolations` stay out. The unlabelled tuck needs no sweep check, since `buildShellEdges`
    refuses it on every build.

**The tests the removal moves**

16. **The 13 pitch-end pins are cures, and `PITCH_END_DEFECTS` holds none of them.** `G5.86`, `G5.865`, `G5.87`,
    `G6.015` and `G6.02` at `h250` and `h300`, and `G6.15h250`, `G6.27h250` and `G6.38h250`, each threw only in Cell
    laying and each builds clean without Cells, so the pitch-end test asserts every invariant for them. Each leaves a
    comment in the table naming the Cell removal as its cure.
17. **`G5h250u`, `G5h260u`, `G5h270u`, `G5h280u`, `G5h290u`, `G5h300u`, `G6.015h250u`, `G6.015h300u`, `G6.57h250u` and
    `G6.9h250u` stay red, asserting a clean build, under the cutter-rim issue note.** Each threw in Cell laying, and
    without Cells each shows one Unclassified Edge, vertical at (400, 200), from the lower roof (z 267.498 in `G5h250u`
    to 321.074 in `G6.015h300u`) up to the upper storey's plate at twice the storey height. The removal cures none of
    the 23 cutter-rim reds.
18. **`ApexEdge5` and `OverhangApexOnEave5` keep their pins without their eight NetEdge lines.** Each keeps its
    Unclassified Edge line, the legacy pin, untouched. The NetEdge lines were the verdict of a check this unit deletes,
    so striking them neither re-pins nor adds to a defect pin; each pin's comment cites BSA.D402, which ruled so.
19. **`DefectCause` loses the Court25 class, the U8 class and "a Cell corner in no triangle of its face's fan".** Each
    was read from a Cell-laying message, no pin carries any of them, and their residue classes stay retired in
    `golden.ts` under their names.

**Face provenance**

20. **A Wall or Gable face's `sources` are read from its own extent along its line (`faceSources`), never from Cells.**
    They keep their shape and their order, ascending by model index then side, and they are the shell's and the
    viewer's provenance, so they stay exact (BSA.F133, BSA.D409).
21. **A face's extent is `[lo, hi]`, the least and greatest `alongWall` of its loop vertices, each on the 1/1024 cm
    grid.** `alongWall` is world x on a face facing ±y and world y on one facing ±x, the axis `makeSourceSpans` lays its
    spans on.
22. **The extent is cut at every value of `sourceBoundaries(spans, reachesOut(face))` further than `SHELL_TOLERANCE_CM`
    from both `lo` and `hi`, and each piece between consecutive cuts (or a cut and an end) takes `sourceAt` at its
    middle.** The face's `sources` are those pieces' distinct sources.
23. **A face at most `SHELL_TOLERANCE_CM` across is one piece and takes `sourceAt` at its middle**, since no boundary
    lies further than tolerance from both its ends. It gets a source or a hard error, never `[]`.
24. **A boundary within `SHELL_TOLERANCE_CM` of a face's end is no cut**, so the sliver beyond it joins the piece beside
    it and names no source of its own. A Cell there took the first span within tolerance of its centroid, which at a
    face's high end named the lower span's source; the face rule names only sources the face stands on by more than
    tolerance.
25. **The Cell lattice plays no part in a face's sources.** A boundary near a lattice line is a cut like any other; Cells
    did not cut within tolerance of a lattice line, and the face rule has no lattice to defer to.
26. **A piece whose middle no span holds is a hard error naming the face, its kind, its storey and the piece's
    `[lo, hi]`.** This is a Wall piece in a gap between spans, or a Gable face on a line with no span at all. It matches
    the C++'s `Shell.CellSourceMissing` refusal, which MCF prefers for parity (BSA.F135, BSA.D409).
27. **A Wall face across a gap between two spans of one source is not cut there**, because `sourceBoundaries` cuts only
    between different sources, so the piece's middle may fall in the gap and is then a hard error, never a silent `[]`.
    No such face is reached on any set measured (§5).
28. **On every face measured, `faceSources` equals the Cells' sources** (§5). Both rules cut at the same
    `sourceBoundaries` and read the same `sourceAt`, so they can differ only on a face at most `SHELL_TOLERANCE_CM`
    across, at a boundary within `SHELL_TOLERANCE_CM` of a face's end, or at a boundary within `SHELL_TOLERANCE_CM` of a
    lattice line, and there the face rule is the exact one.
29. **What the document keeps of face provenance**: per face, its `tag` and its `sources`; per ShellEdge, its two faces;
    in the union file, every faceID's tag and plane. Nothing finer than a face is kept: the per-Cell source is the C++
    `FBuildingShellCellSource`, which MCF computes from its own spans (BSA.F135).
30. **`CellSource` is renamed `SideSource`**, since it names a Ring side and no Cell carries it.
31. **`withFileModelIndices` maps each face's `sources` and the report's dropped Rings through the file's model indices
    and side slots, and nothing else.** A shell from `input@1` then names the file's own Rings and sides, as before.

**The viewer's click on a face**

32. **A surface hit carries the point where the pick ray meets the face mesh**, in the shell's own centimetres: the
    scene is z-up and its content group is untransformed, so three.js's hit point is a shell point.
33. **A click on a Wall or Gable face selects the Ring of the source under the cursor**:
    `sourceAt(build.spans[face], alongWall(face, point), reachesOut(face))`. This is BSA.D402's amendment of viewer
    editing decision 15.
34. **Where that reads no source, the click selects the face's `sources[0]`, its lowest-index Ring.**
35. **A click on any other face kind, an Edge or a vertex selects no Ring**, since none carries provenance.

**Vertices**

36. **A ShellVertex is exactly a ShellEdge endpoint, and its id is unchanged.** `buildShellEdges` registers every
    endpoint before Cell laying registered any vertex of its own, so every `ShellEdge.v` keeps its value. Lattice
    corners and lattice or split-line crossings are no longer vertices.
37. **A ShellVertex lists its faces only.** The ShellEdges at a vertex are the ShellEdges whose `v` names it.
38. **A vertex's faces are its sheets' faces, the sheets in order of their lowest face id.**
39. **A fan's faces run counter-clockwise seen from outside, rotated to their least rotation in lexicographic order of
    face id.** The rotation is unique even where one face meets the vertex twice (F3), and the list holds a face once per
    run of its triangles, as `faceFan` lists it.
40. **A T-point's extra sheet is the two faces, lower first, of a ShellEdge it lies inside, wherever its fans do not
    reach both of that ShellEdge's faces.**
41. **A T-point is a ShellEdge end further than `SHELL_TOLERANCE_CM` along another ShellEdge from both its ends, and
    within `SHELL_TOLERANCE_CM` of its line** (`insideEdges`). Every such end is listed, two ends within tolerance of
    each other included. No two such ends are reached on any set measured (§5).
42. **Only a mesh vertex is registered.** `vertexAt`'s branches for edge and face origins, and `MeshOrigin`'s `at` and
    `inside`, go with those origins.
43. **The order of `ShellVertex.faces` may change**, since no C++ reads it (BSA.F135): the golden vertices are read for
    `p` only.

**Tucks, the fixture and the C++ replay**

44. **The tuck labelling is kept as it is.** Tuck faces stay in the document, and rim Edges are read through the tuck
    as now. Only the words "given no Cells" go from the docs of `shell.ts`, `tuck.ts`, `golden.ts` and `palette.ts`.
45. **`ShellFixture.cellSize` and the wire's `cellSizeCm` are kept as they are.** The C++ lays its Cells on that size
    (`FBuildingShellInput`) and the viewer's editor snaps Ring rectangles to it (viewer editing decision 5); the shell's
    pipeline no longer reads it.
46. **`cppReplayability` and its reason strings are kept as they are.** "corner off the Cell lattice" names the C++
    replay's lattice.
47. **The canonical form and its diff are kept as they are**, since they already exclude Cells and vertices.
48. **No input file and no union file changes by a byte**: neither holds a Cell.

**The golden set**

49. **`GOLDEN_SCHEMA` is `building-shell/golden@2`.** The shell files and the manifest's report lose keys, so a reader
    of `@1` fails loudly and never reads a missing field as zero.
50. **Every byte by which the committed `golden/` differs from `3a1f058`'s is one of these**:
    - `cells` and `netEdges` removed from each shell file;
    - `report.partialCells` removed, in each shell file and in the manifest;
    - `CONVENTION_UNDERSIDE_ROOF_INTERIOR` and `CONVENTION_ROOF_LINES_CUT` removed from `report.newConventions`;
    - every vertex beyond the ShellEdge endpoints removed, and each kept vertex's `edges` and `cells` removed;
    - each kept vertex's `faces` the same multiset, and a cyclic rotation of the old list wherever the vertex has one
      sheet;
    - the manifest's schema tag;
    - `G5.86h250` moved from a refused entry to a clean one, with its shell and union files new;
    - `ApexEdge5`'s violations without their eight NetEdge lines;
    - `low-pitch pocket` moved from the live residue classes to the retired ones.
51. **No face, ShellEdge, `sources`, `newEdgeKinds`, union-stage or input byte of `golden/` changes**, as in
    covered-storey roofs decision 48.
52. **`G5.86h250` is a clean golden under its own name (`CELL_REMOVAL_PROMOTIONS`), and `low-pitch pocket` is retired
    (`RETIRED_BY_CELL_REMOVAL`)**, following `HOLED_ROOF_PROMOTIONS` and `RETIRED_BY_HOLED_ROOF`. The constant's doc
    states that every case pinned to the class built clean once Cells were gone.
53. **No golden throws once `G5.86h250` is promoted.** The manifest schema keeps its `error` variant, so a throwing
    build can still be recorded.

**The viewer**

54. **The viewer draws no Cell**: no Cell outline layer, no partial-Cell tint, no NetEdge-kind outline colouring, no
    Cell pick mesh and no Cell readout or Cell hit emphasis.
55. **The legend has no `Cells` or `Partial Cells` group, and no NetEdge count in an Edge or defect entry.**
56. **The report panel has no `partialCells` line, and the build line no Cell count.**
57. **A surface hit reads the face mesh alone**, so it needs the Faces layer on. Before, the Cell outline layer alone
    could pick a surface.
58. **The vertex readout lists the kinds of the ShellEdges whose `v` names the vertex, ascending by ShellEdge id, and its
    face count.**
59. **The palette's ΔE floors are measured over the fill shades alone**, now that no tint is drawn, and
    `EDGE_KIND_LIES_ON`'s doc drops its clause on the face a Cell side lies on.
60. **The viewer's catalogue table (`catalogue-facts.ts`) is regenerated from the re-exported golden set and the pin
    tables**, as BSA.D393 did for U2, so no cured case is labelled as throwing and `PINNED_CASES` lists no pitch-end pin.
61. **The Defect cases group has no throwing case**, since no golden throws, and a manifest entry with an `error` still
    parses as a case with that error and no violations.

**Tests**

62. **An assertion that reads only a Cell, a NetEdge, a frame, `partialCells`, a vertex's `edges` or `cells`, or a
    deleted convention is deleted.** A test left with no assertion keeps its build's invariant check where it had one,
    and is otherwise deleted; a test name that described Cells names what the test still asserts.
63. **A composite assertion loses only its Cell part.** `gable-settings.test.ts`'s `shellKey` and `shellShape` keep the
    mesh, tags, faces with their sources, and Edge kinds; `covered-storey.test.ts`'s `sameShell` keeps faces, Edges and
    the report.
64. **A source check that read Cells' sources reads `face.sources` instead.** `golden.test.ts`'s `AsymmetricLScrambled`
    reads model indices 7 and 20 from its Wall and Gable faces' sources; `internal-rings.test.ts` reads Ring 1 alone
    from its faces' sources and renames only faces' sources in `renamed`; `rise.test.ts`'s `OneBandTwoWalls` asserts its
    front Gable faces west of x 300 and east of x 700 each name `{ringModelIndex: 0, side: 0}` alone.
65. **The provenance tests check `face.sources` against literal expected sources per face**, written from the
    fixture's authored rectangles. The `input@1` mapping test compares faces' sources through `withFileModelIndices`.
    The F9 T-probe asserts that `build.spans` of its Gable face give one side at y = 240 and the other at y = 260, and
    that the face's `sources` name both.
66. **`faceSources` is tested with hand-built spans**: a face cut at one boundary;
    a face at most `SHELL_TOLERANCE_CM` across; a boundary within tolerance of each end; a boundary near a lattice line;
    a Wall piece in a gap, which throws; and a skewed Wall face, which throws.
67. **`vertices.test.ts` holds the vertex rules**: the vertex set is the ShellEdge endpoints with their ids; one fan
    rotated to its least rotation, on a vertex where one face meets it twice; the F1 T-point and F3 face-twice checks
    from `shell.test.ts`, without their NetEdge lines; and the C1 pinch, its faces sheet by sheet.
68. **`ringOfHit` is tested through hit points**: on `SingleStoreyT`, a point on a Wall face of each Ring names that
    Ring; on a face with two sources, a point either side of their boundary names each; a point outside every span
    names `sources[0]`; and a Roof face, an Edge and a vertex name none.
69. **The vertex readout test asserts the apex's ShellEdge kinds as a literal list** containing `Ridge`, and its face
    count.
70. **`edges.test.ts`'s pinch test asserts the origin `{vertices: [13, 26], point: p}`.**
71. **`export.test.ts` lists the shell's keys as `edges`, `faces`, `fixture`, `report` and `vertices`, and the report's
    without `partialCells`.**
72. **`port.test.ts` drops its `netEdges`, `cells` and `partialCells` columns, counts `vertices` as the ShellEdge
    endpoints, and reads storey 0's Roof plan area from its Roof faces.**
73. **`mirror-oracle.ts` compares faces and ShellEdges only.**
74. **`tuck.test.ts` keeps "no ShellEdge names a Tuck face" and drops its Cell-overlap helpers and the rim test's NetEdge
    lines.**
75. **`viewer-toggles`, `viewer-buffers` and `viewer-palette` assert the toggles, buffers and meeting Edge kinds
    without Cells.** The palette's meeting set is the kind pairs of ShellEdges sharing an endpoint over `SHELL_FIXTURES`,
    and its lower bound stays "more than 40", which the 45 pairs measured in §5 meet.
76. **The suite's figure is a count passed plus the named reds, and the reds are U2's own (BSA.D407)**: the 23 cutter-rim
    cases under their issue note and the 8 baseline reds of BSA.F134. The removal adds no red and cures none of them.

**MCF**

77. **MCF was consulted and needs nothing more before this lands** (BSA.F135, BSA.D409). The game never reads the shell
    document; only MCF's C++ test support reads goldens vendored at `8687136`. `face.sources`, `ShellVertex.faces` and
    its order, the `golden@` tag and both Cell conventions are read by no C++, and `FaceTag.part` and `partialCells` by
    test support alone, so each may change.
78. **This unit vendors no golden into the C++ repo.** A re-vendor before MCF's U4 would break MCF's ShellNet loader and
    its `partialCells` sweep gate, so its timing is MCF's (BSA.D409).

## 3. Deferred

- **Renaming `cellSize` and `cellSizeCm`.** They are the C++ input's field, owned jointly with MCF.
- **The experiments' scripts that read `shell.cells` or pass `wasm` to `buildShellFromUnion`**
  ([experiments/](../../apps/building-shell/experiments/), outside the typecheck). They are left as records of past
  measurements.
- **Ordering the ShellEdges around a vertex.** Nothing reads that order.
- ~~**The roof-coverage property in `invariantViolations`.** The Cell checks were the first signal for folded roofs
  (52 of 53 threw in Cell laying, [folded-roof note](./ISSUE-building-shell-mixed-pitch-island-folded-roof.md)); with
  them gone, a folded roof in the robustness sweeps would show only where a sweep runs `roofViolations`, which none does
  today. Adding it is a change to prototype decision 32's invariants, which is the lead's.~~ No longer deferred: the
  lead ruled it in, per storey (BSA.D412, decision 15 as amended).
- **The fix for the ten `G5` and `G6` upper-storey reds.** It belongs to the cutter-rim note.

## 4. Retirement

- **Deleted:** [cells.ts](../../apps/building-shell/src/cells.ts) and
  [cells.test.ts](../../apps/building-shell/tests/cells.test.ts), with every declaration that §1 marks deleted.
- **Amended in place when this spec completes, each amendment citing it:**
  - [prototype decisions](./building-shell-prototype-decisions.md):
    - decisions 22 to 25 are struck;
    - decision 23's provenance becomes face provenance, read from the face's extent;
    - the Cell parts of decisions 26 to 29 go;
    - decision 32 keeps status, closure and genus per component, near contact, `survivingInternal` and `cheeks`, face
      loops, tag planes and winning regions, Unclassified and same-identity Edges, unique grid vertices and vertices
      that name only real faces, and drops the Cell plane, inside, winding and tiling checks, NetEdge pairing and
      `cyclicOrderViolations`;
    - decision 33's declarations follow §1, as do the `NetEdge` and `ShellVertex` declarations and journal decisions 58
      to 60's text.
  - [gable rise decisions](./building-shell-gable-rise-proposal.md) 13 and 14: "Cell provenance" reads "face
    provenance".
  - [covered-storey roofs decisions](./building-shell-covered-storey-roofs-decisions.md) 50 and 67 lose "and every
    Cell".
  - The [union tuck note](./ISSUE-building-shell-union-tuck.md) loses "lays no Cells on them".
  - The [cutter-rim note](./ISSUE-building-shell-cutter-rim-features.md)'s table rows for `G5h250u` to `G5h300u` and
    the four `G6` cases read "1 Unclassified Edge, vertical at (400, 200)" for "a Cells throw", and its `G5` mechanism
    paragraph says the Cells' throw is gone and the Edge remains.
  - The project [CLAUDE.md](../../CLAUDE.md) building-shell row reads "faces, Edges" for "faces, Edges, Cells".
- **Doc comments that cite the shell's Cells** in `src/` and `tests/` are corrected in the same change, among them
  `storey.ts`'s `LatticeAxis` note and `robustness-fixtures.ts`'s `SplitLine` note. `golden.ts`'s `CPP_CELL_CM` and its
  doc stay: they name the C++ replay's lattice.
- **Not created:** the first draft's `ISSUE-building-shell-low-pitch-upper-corner.md`. U2 cured 13 of the 16 cases it
  was to hold, and the cutter-rim note holds the rest.

## 5. How the readers were found, and the measurements

**Searches** (ripgrep, on a `git archive 3a1f058` copy):
- `[Cc]ell` in `apps/building-shell/{src,tests,scripts}` and `index.html`. No match in `scripts/` or `index.html`.
- `\.cells|netEdges|NetEdge|\.sources|partialCells|\.frames|CellSource|v\.edges|vertices` in `tests/`.
- `cells|netEdges|partialCells|highlightPartial|netKindOutlines|cellOutlines` in the test files the first draft did not
  name, which found `viewer-buffers`, `viewer-toggles`, `viewer-palette`, `viewer-readout`, `viewer-draft`,
  `gable-settings`, `covered-storey`, `golden`, `internal-rings` and `rise`.
- `newConventions|CONVENTION_|partialCells|ROOF_LINE_KINDS` in `*.ts`.
- `cells\.ts'` for importers: `shell.ts`, `cells.test.ts` and `robustness.test.ts`.
- `ringOfHit|PickedFace|cellPick|kind: 'surface'|sources` in `src/viewer/`.
- `findVertex|meshOrigin\(|faceAt|\.inside\b|origins\[` for the vertex origins.
- `buildShellFromUnion\(` for the `wasm` parameter's callers: four tests and four experiments.
- `sources|cells|vertices|CellSource` in `src/wire/`, which found `dump.ts`.
- `RESIDUE_CLASSES|RETIRED_BY|low-pitch pocket|Cell outside` for the residue classes.
- `\bCells?\b|partialCells|NetEdge` in `docs/notes/building-shell-*{decisions,proposal}.md` and the issue notes for
  amendments.

**Measurements**, run by the spec writer on 2026-12-13.
- **Tree:** a `git archive 3a1f058` copy at `D:\Coding\cellrm-measure`, with junctions to the repo's `node_modules`,
  removed afterwards. The two `zz-cellrm-*.test.ts` scripts were scratch files in that copy, never committed.
- **Command**, from its `apps/building-shell`:
  `CELLRM_SET=<set> node node_modules/vitest/vitest.mjs run tests/zz-cellrm-measure.test.ts`, one set at a time.
- **What it does:** each fixture's union is taken once. Step 4 then runs twice on it: through `buildShellFromUnion`
  with Cells, and without Cells (`assembleFaces`, `buildShellEdges`, `reduceFaceLoops`). Both run
  `invariantViolations`, whose Cell checks are empty on the second.
- **The sources comparison:** every Wall and Gable face's Cell-derived `sources` against the face rule of §2's face
  provenance, and a tally of the faces where that rule reads none.
- **The vertex comparison:** every endpoint vertex's faces under §2's vertex rules against the Cell-era list.
- **The other tallies:** Wall, Gable and Cheek faces off an axis-aligned vertical plane, Roof and Underside faces on a
  vertical plane, two ShellEdge ends within tolerance of each other inside one ShellEdge, and `newEdgeKinds` read from
  ShellEdges alone against the report's.

The sets: `pitch` is `pitchEndFixtures()`; `nudge` is `nudgeFixtures()`; `golden` is `GOLDEN_FIXTURES`, which repeats
some members of the others; `random` is `randomFixtures` at seeds 1 to 4, 140 each, at 300 and 250 cm; `court`, `split`
and `u` are `randomCourtyardFixtures`, `randomSplitCourtyardFixtures` and `randomUFixtures` at seeds 1 and 2, 40 each, at
300 and 250 cm; `sweep` is `sweepFixtures` at 300 and 250 cm; `grid` is `gridFixtures()`.

| Set | Builds | Same outcome | Differs by Cell lines only | Throws only in Cell laying | Wall and Gable faces | Sources differing | Pieces no span holds |
|---|---|---|---|---|---|---|---|
| pitch | 298 | 275 | 0 | 23 | 2,199 | 0 | 0 |
| nudge | 84 | 82 | 2 (`ApexEdge5`, `OverhangApexOnEave5`) | 0 | 724 | 0 | 0 |
| golden | 108 | 106 | 1 (`ApexEdge5`) | 1 (`G5.86h250`) | 1,103 | 0 | 0 |
| random | 1,120 | 1,120 | 0 | 0 | 10,226 | 0 | 0 |
| court | 160 | 160 | 0 | 0 | 3,687 | 0 | 0 |
| split | 160 | 160 | 0 | 0 | 3,704 | 0 | 0 |
| u | 160 | 160 | 0 | 0 | 3,355 | 0 | 0 |
| sweep | 1,160 | 1,160 | 0 | 0 | 8,512 | 0 | 0 |
| grid | 612 | 612 | 0 | 0 | 4,491 | 0 | 0 |
| **all** | **3,862** | **3,835** | **3** | **24** | **38,001** | **0** | **0** |

- **The 23 pitch-end Cell-only throws** are the 13 pins, which build clean without Cells, and the ten `G5` and `G6`
  upper-storey reds, which show one Unclassified Edge at (400, 200) without Cells. No union and no step 4 without Cells
  threw on any set.
- **The faces where the two source rules could part:** no Wall or Gable face is at most `SHELL_TOLERANCE_CM` across on
  any set, so U2's rim slivers are not Wall or Gable faces here; 1,236 faces have a boundary within tolerance of an end
  (golden 86, court 284, split 308, u 540, random 18); 2 golden faces have a boundary within tolerance of a lattice
  line, off it; 2 golden faces have a piece at most tolerance long between two cuts; no Wall face lies across a gap
  between two spans of one source. Every one of them reads the Cells' sources.
- **Vertices:** 80,716 endpoint vertices, every id and position unchanged. Each one's faces are the Cell-era multiset;
  51 have more than one sheet; of the rest, 30,989 lists are unchanged and every other one is a cyclic rotation.
- **The other tallies are all 0:** Wall, Gable or Cheek faces off an axis-aligned vertical plane; Roof or Underside
  faces on a vertical plane; two ShellEdge ends within tolerance of each other inside one ShellEdge; `newEdgeKinds`
  differing from the report's.
- **Reds:** the pitch-end test is red with Cells for the ten upper-storey cases and red without Cells for those ten and
  the 13 pins, which their removal turns green; `RidgeEdge5` and `P45.258u` at both heights are red with and without
  Cells, the same violation. No other test of these sets is red either way.
- **The palette's meeting set**, run as
  `node node_modules/vitest/vitest.mjs run tests/zz-cellrm-palette.test.ts` in the same tree: over `SHELL_FIXTURES`, the
  Edge-kind pairs meeting at a vertex are 86 read through NetEdges and 45 read from ShellEdges sharing an endpoint.
