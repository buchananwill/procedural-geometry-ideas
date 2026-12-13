---
title: "Building Shell: Cell Removal — Fixed Design Decisions"
type: decision-spec
area: building-shell
status: proposed
date: 2026-12-13
depends_on: ["./building-shell-prototype-decisions.md"]
---

# The shell drops its Cells

The user ruled that the building shell drops its Cells (BSA.D398, amending BSA.D381). The C++ arc MCF (Piste Perfect)
owns the Cell cut and everything downstream of it in C++ (BSA.D379, MCF.D3), and asked whether the shell could drop
Cells from its document and goldens. This unit runs on `feature/covered-storey-roofs` after U2 of the
[covered-storey roofs spec](./building-shell-covered-storey-roofs-decisions.md) lands with its own golden re-export, and
before U3. U3 and U4 then never build Cells.

The spec settles every reader of a Cell: for each, whether it is removed, kept with a new source, or kept as it is, and
why. It fixes declarations (§1, in code blocks) and behaviour (§2, numbered requirements), and carries no function
bodies. §5 names the searches that found the readers and the measurements behind §2.

## 1. Type Roster

**[cells.ts](../../apps/building-shell/src/cells.ts)** — deleted whole: `ShellCell`, `FaceFrame`, `FrameTable`,
`layCells`, `edgePoints`, `splitAtHoles`, `contourLobes`, `withBoundaryPoints`, `interiorSideKind`, `assembleNetEdges`,
`cornerBisector`, `fanTriangleOf`, `placeRun`, `CellNet`, `CellRun`, `RunPlace`, `CornerAt`, `VertexSheet`,
`OriginRecord`, `originRecord`, `vertexRecords` and every helper type in it.

**[vertices.ts](../../apps/building-shell/src/vertices.ts)** (new): the vertex records, moved out of `cells.ts` and
reduced to what needs no Cell.

```ts
import type {EdgeAssembly, MeshOrigin, ShellVertex, VertexRegistry} from './edges.ts';
import type {FaceAssembly, FaceSource} from './faces.ts';

/** Per vertex id: the ShellEdges the vertex lies strictly inside, as a T-point (journal decision 96, F1). */
export function insideEdges(ea: EdgeAssembly, reg: VertexRegistry): number[][];

/** One vertex's faces, sheet by sheet (journal decisions 100, 110 and 140). */
export function vertexFaces(src: FaceSource, asm: FaceAssembly, ea: EdgeAssembly, o: MeshOrigin, inside: readonly number[]): number[];

/** Every ShellEdge endpoint's record, indexed by its registry id. */
export function vertexRecords(src: FaceSource, asm: FaceAssembly, ea: EdgeAssembly, reg: VertexRegistry): ShellVertex[];
```

**[edges.ts](../../apps/building-shell/src/edges.ts)** (changed).

```ts
export interface ShellVertex {
  id: number;
  p: Vec3;            // on the 1/1024 cm grid
  faces: number[];    // counter-clockwise seen from outside, sheet by sheet
  // was: also edges: number[] (NetEdge ids) and cells: number[] (Cell ids)
}
export interface MeshOrigin { vertices: NonEmpty<number>; point: Vec3 }  // was: {at: 'mesh'; vertices; point; inside?: number[]}
export interface VertexRegistry { positions: Vec3[]; origins: MeshOrigin[]; byKey: Map<string, number> }  // was: origins: VertexOrigin[]
export function vertexAt(reg: VertexRegistry, p: Vec3, origin: MeshOrigin): number;                      // was: origin: VertexOrigin
export interface FaceFan { halves: number[]; faces: number[] }                                           // was: also faceAt: number[]
// deleted: NetEdge, EdgeOrigin, FaceOrigin, VertexOrigin, findVertex
```

**[faces.ts](../../apps/building-shell/src/faces.ts)** (changed).

```ts
export interface ShellFace {
  // ...every other field unchanged...
  /** The distinct Ring sides its wall stands on, ascending by model index then side; empty for every kind but Wall and Gable. */
  sources: SideSource[];  // was: CellSource[], the distinct sources of the face's Cells
}
```

**[provenance.ts](../../apps/building-shell/src/provenance.ts)** (changed).

```ts
export interface SideSource { ringModelIndex: number; side: number }  // was: CellSource
export interface SourceSpan { lo: number; hi: number; source: SideSource }
/** A Wall or Gable face's sources, read from its own extent along its wall line; [] for every other kind. */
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
export interface ShellBuild { shell: BuildingShell; union: ShellUnion; faces: FaceAssembly; edges: EdgeAssembly }  // was: also frames: FrameTable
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

**The viewer** (changed).

```ts
// viewer/readout.ts
export type Hit = {kind: 'vertex'; id: number} | {kind: 'edge'; id: number} | {kind: 'surface'; face: number};  // was: surface also carried cell: number | null
// deleted: cellLines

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
// deleted — viewer/scene.ts: the tint, cellPick and outlines layers, 'cellPick' in PickLayer, LINE_BIAS.outlines
```

**[pin-table.ts](../../apps/building-shell/tests/pin-table.ts)** (changed).

```ts
export type DefectCause =
  | 'roof-gable algorithm B, Cheek class'
  | "decision 132's cut rule exposes algorithm B's Cheek class (a regression)"
  | 'roof-gable algorithm B, cut-piece overshoot'
  | 'cleanMesh stuck cap'
  | 'a Gable-Wall edge, Unclassified (SplitCourt9 class)';
// was: also the Court25 class, the U8 class and "a Cell corner in no triangle of its face's fan", each read from a Cell-laying message
```

**Issue note** (new): [ISSUE-building-shell-low-pitch-upper-corner.md](./ISSUE-building-shell-low-pitch-upper-corner.md)
— the Unclassified Edge the low-pitch upper-storey cases show once Cell laying no longer throws first.

## 2. Decisions

**What goes**

1. **The shell lays no Cells.** No record, report field, convention, view or test of the shell reads a Cell, a
   NetEdge or a lattice frame, because MCF owns the Cell cut and everything downstream of it (BSA.D379) and the user
   ruled the drop (BSA.D398).
2. **`BuildingShell` loses `cells` and `netEdges`, and `ShellBuild` loses `frames`.** The shell file is then faces,
   ShellEdges, vertices and the report.
3. **`ShellReport.partialCells` is deleted**: it counted Cells and nothing else.
4. **`CONVENTION_UNDERSIDE_ROOF_INTERIOR` is deleted**: it named the `RoofInterior` kind on an Underside Cell's interior
   side, and only Cells emitted that side.
5. **`CONVENTION_ROOF_LINES_CUT`, `ROOF_LINE_KINDS` and `cutsRoofCell` are deleted**: they compared the shell's exact
   Cell cut with the C++ staircase, and with no Cells the shell makes no cut to compare.
6. **`CONVENTION_CHEEK` and `CONVENTION_CORNER_BY_GEOMETRY` are kept as they are**: they name a face kind and a ShellEdge
   kind, neither of which reads a Cell.
7. **`newEdgeKinds` reads ShellEdges alone, and its value is unchanged on every fixture.** A NetEdge's kind was its
   ShellEdge's, or one of the five interior kinds (`WallHorizontal`, `WallVertical`, `GableHorizontal`, `GableVertical`,
   `RoofInterior`), none of them in `NEW_EDGE_KINDS`.
8. **`EDGE_KINDS` keeps all 21 members and the palette keeps a colour for each**, though no ShellEdge is ever
   `WallHorizontal` or `RoofInterior`: the list mirrors the C++ `EModularEdgeKind`, which C++ outputs and the canonical
   diff carry.

**What Cell laying's hard errors become**

9. **Every hard error raised in Cell laying, NetEdge assembly or the vertex records' Cell runs is deleted with its code,
   and nothing replaces it.** Each checked the lattice's agreement with the faces. The defect found under the only
   pinned ones (decision 11) is flagged by an invariant that stays.
10. **The 13 pitch-end fixtures whose only defect was a Cell-laying throw are cures.** Their pins leave
    `PITCH_END_DEFECTS`, so the pitch-end test asserts every invariant for them: `G5.86`, `G5.865`, `G5.87`, `G6.015` and
    `G6.02` at `h250` and `h300`, and `G6.15h250`, `G6.27h250` and `G6.38h250`.
11. **The 16 upper-storey pitch-end fixtures become tests of the correct result: red, under the new open issue note,
    and never re-pinned.** Built without Cells, each shows one Unclassified Edge, vertical at (400, 200), from the lower
    roof (z 270.5 to 273.4 at 250 cm, 320.5 to 321.1 at 300 cm) to z 500 or 600. They are `G5.86`, `G5.865`, `G5.87`,
    `G6.015` and `G6.02` at `h250u` and `h300u`, and `G6.15`, `G6.27`, `G6.38`, `G6.48`, `G6.57` and `G6.66` at `h250u`.
12. **`ApexEdge5` and `OverhangApexOnEave5` keep their pins without the NetEdge lines.** Each drops its eight lines on
    interior and boundary NetEdges and keeps its Unclassified Edge line. Those lines came from an invariant this unit
    deletes, so the edit removes the verdict of a deleted check and pins nothing new.
13. **The counts in decisions 10 to 12 were measured at `5cbd4b9`, before U2.** The implementer measures again on
    the unit's base with the same harness (§5). A fixture whose outcome without Cells differs from this record goes to
    the lead before any test changes.

**Face provenance**

14. **`ShellFace.sources` keeps its shape, its order and, as measured, its values, with a new source.** It is read from
    the face's own extent (`faceSources`), not from its Cells.
    - The extent is `[lo, hi]` along the face's wall line: world x for a face facing ±y, world y for one facing ±x.
    - It is cut at `sourceBoundaries(spans, reachesOut(face))`.
    - Each piece longer than `SHELL_TOLERANCE_CM` takes `sourceAt` at its middle.

    This is the Cells' own rule with each Cell replaced by the whole of the face between two provenance boundaries.
15. **A Wall or Gable piece that no span holds is a hard error naming the face and its storey**, as a Cell that no span
    held was. Provenance stays signalled, not silent.
16. **What the document keeps of face provenance is stated so MCF can be asked before it changes.**
    - Per face: its `tag` (kind, storey, wall, plane, part) and its `sources`.
    - Per ShellEdge: its two faces.
    - In the union file: every faceID's tag and plane.
    - Nothing finer than a face: the per-Cell source, the C++ `FBuildingShellCellSource`, is MCF's.
17. **`CellSource` is renamed `SideSource`**, since it names a Ring side and no Cell carries it.
18. **A click on a face in the viewer selects `sources[0]`**, the face's lowest-index Ring. This is viewer editing
    decision 15 as written. It changes behaviour only on a face with two sources, where a Cell used to name the Ring
    under the cursor.

**Vertices**

19. **A ShellVertex is exactly a ShellEdge endpoint, and its id is unchanged.** `buildShellEdges` registers every
    endpoint before Cell laying registers any vertex of its own, so every `ShellEdge.v` keeps its value. Lattice corners
    and lattice or split-line crossings are no longer vertices.
20. **A ShellVertex lists its faces only.** To read the ShellEdges at a vertex, filter `edges` by `v`, as the viewer's
    readout does.
21. **A vertex's faces are its sheets' faces, the sheets in order of lowest face id**, as before.
    - A fan's faces run counter-clockwise from outside, starting at the fan's lowest face id. Before, a fan started after
      the face with no Cells (Ground).
    - A T-point's extra sheet is the two faces, lower first, of a ShellEdge it lies inside that no fan reaches.
22. **A T-point is a ShellEdge end further than `SHELL_TOLERANCE_CM` from both ends of another ShellEdge and within
    `SHELL_TOLERANCE_CM` of its line** (`insideEdges`). This is the rule `edgePoints` applied, computed now without the
    origin mutation.
23. **Only a mesh vertex can be registered**, so `vertexAt`'s branches for edge and face origins, and `originRecord`'s
    checks on them, go with those origins.

**Tucks, the fixture and the C++ replay**

24. **The tuck labelling is kept as it is.** Tuck faces stay in the document, and rim Edges are read through the tuck
    as now. Only the words "given no Cells" go from its docs (`shell.ts`, `tuck.ts`, `golden.ts`, `palette.ts`).
25. **`ShellFixture.cellSize` and the wire's `cellSizeCm` are kept as they are.** The C++ lays its Cells on that size
    (`FBuildingShellInput`) and the viewer's editor snaps Ring rectangles to it (viewer editing decision 5). The shell's
    pipeline no longer reads it.
26. **`cppReplayability` and its reason strings are kept as they are.** "corner off the Cell lattice" names the C++
    replay's lattice.
27. **The canonical form and its diff are kept as they are**, since they already exclude Cells and vertices.
28. **No input file and no union file changes by a byte**: neither holds a Cell.

**The golden re-export**

29. **`GOLDEN_SCHEMA` becomes `building-shell/golden@2`.** The shell files and the manifest's report lose keys, so a
    reader of `@1` fails loudly and does not read a missing field as zero.
30. **The re-export is its own commit, made after the code change passes and after U2's own re-export.** Every byte of
    difference is one of these:
    - `cells` and `netEdges` removed from each shell file;
    - `report.partialCells` removed, in the shell file and the manifest;
    - the two Cell conventions removed from `report.newConventions`;
    - every vertex beyond the ShellEdge endpoints removed, and each kept vertex's `edges` and `cells` removed;
    - each kept vertex's `faces` the same multiset, and a cyclic rotation of the old list wherever the vertex has one
      sheet;
    - the manifest's schema tag;
    - `G5.86h250` moving from a refused entry to a clean one, with its shell and union files new;
    - `ApexEdge5`'s violations losing their eight NetEdge lines;
    - `low-pitch pocket` moving from the live residue classes to the retired ones.
31. **A difference outside that list is a finding, and nothing is re-exported until the lead rules on it.** This
    includes any face, ShellEdge, `sources`, `newEdgeKinds`, union-stage or input byte, as in covered-storey roofs
    decision 48.
32. **The attribution is checked by a script against the previous commit's `golden/`.** Its output goes in the
    implementer's report: per file, the transformations that account for it and an empty residual. Vertices with more
    than one sheet are listed by fixture and id. The script is not committed.
33. **`G5.86h250` is promoted to a clean golden under its own name (`CELL_REMOVAL_PROMOTIONS`), and `low-pitch pocket`
    is retired (`RETIRED_BY_CELL_REMOVAL`).** This follows `HOLED_ROOF_PROMOTIONS` and `RETIRED_BY_HOLED_ROOF`. The
    constant's doc states that the class keeps its 16 upper-storey members outside the golden set, red under the issue
    note.

**The viewer**

34. **The viewer drops every Cell view**:
    - the Cell outline layer;
    - the partial-Cell tint;
    - NetEdge-kind outline colouring;
    - the Cell pick mesh and the Cell readout;
    - the `Cells` and `Partial Cells` legend groups, and NetEdge counts in the Edge and defect entries;
    - the `partialCells` report line, and the Cell count in the build line.
35. **A surface hit reads the face mesh alone**, so it needs the Faces layer on. Before, the Cell outline layer alone
    could pick a surface.
36. **The vertex readout lists the kinds of the ShellEdges ending at the vertex, and its face count.**
37. **The palette's ΔE floors are measured over the fill shades alone**, now that no tint is drawn.
    `EDGE_KIND_LIES_ON` keeps every row, and its doc drops the Cell-side clause of decision 25.
38. **The palette test's "Edge kinds that meet" set is read from ShellEdges sharing a vertex**, and its lower bound,
    40 today, is measured again over that set.

**Tests**

39. **Every assertion that reads a Cell, a NetEdge, a frame, `partialCells`, a vertex's `edges` or `cells`, or a
    deleted convention is deleted.**
    - A test left with no assertion keeps its build's invariant check where it had one, and is otherwise deleted.
    - A test name that described Cells is renamed for what the test still asserts.
40. **`invariantViolations` keeps prototype decision 32's checks that need no Cell**:
    - status, closure and genus per component;
    - near contact, `survivingInternal` and `cheeks`;
    - face loops, tag planes and winning regions;
    - Unclassified Edges and same-identity Edges;
    - unique grid vertices, and vertices that name only real faces.

    It drops the Cell plane, inside, winding and tiling checks, NetEdge pairing and `cyclicOrderViolations`.
41. **[cells.test.ts](../../apps/building-shell/tests/cells.test.ts) is deleted, and a new `tests/vertices.test.ts`
    holds decisions 19 to 23.**
    - `originRecord`'s test is deleted with the edge and face origins it read.
    - The F1 T-point and F3 face-twice vertex checks move there from `shell.test.ts`, without their NetEdge lines.
    - It adds the rotation rule on one fan, and the endpoint-only vertex set with unchanged ids.
    - `shell.test.ts`'s ground-corner order test stays where it is: it reads the order up to rotation.
42. **The provenance tests check `face.sources` against an independent reading of each face's extent**, which never
    calls `makeSourceSpans`.
    - The `input@1` mapping test compares faces' sources.
    - The F9 T-probe asserts its split at y = 250 through `sourceAt` on the pipeline's spans at y = 240 and y = 260.
43. **Six other test files change as follows**:
    - `port.test.ts` drops its `netEdges`, `cells` and `partialCells` columns, measures `vertices` again as the
      ShellEdge endpoint count, and reads storey 0's Roof plan area from its Roof faces.
    - `mirror-oracle.ts` compares faces and ShellEdges only.
    - `tuck.test.ts` drops its Cell-overlap helpers and the rim test's NetEdge lines, and keeps "no ShellEdge names a
      Tuck face".
    - The report pins in `shell.test.ts` drop `partialCells` and the two conventions.
    - `export.test.ts` lists the shell's and the report's new keys.
    - `robustness.test.ts` keeps `holds` on the F37 box and the G3 fixture, and drops their Cell assertions.
44. **The suite's figure is stated as a count passed plus the named reds.** The reds expected are U2's baseline reds
    and the 16 tests of decision 11, under their issue note.

**Before the document changes**

45. **MCF is asked before the code lands (BSA.D379, BSA.D398)**, about:
    - `cells`, `netEdges` and `partialCells` leaving the document;
    - `sources` kept with its shape and values from the face's extent;
    - vertices becoming the ShellEdge endpoints, with the new rotation of their faces;
    - the two Cell conventions leaving `newConventions`;
    - the schema tag `golden@2`.

    If MCF reads any of these, this spec returns to `iterating`.

## 3. Deferred

- **Renaming `cellSize` and `cellSizeCm`.** They are the C++ input's field, owned jointly with MCF.
- **The experiments' scripts that read `shell.cells`**
  ([experiments/](../../apps/building-shell/experiments/), outside the typecheck). They are left as records of past
  measurements.
- **A viewer click that names the Ring under the cursor on a face with two sources.** It needs the hit point and the
  fixture's spans, and nothing asks for it.
- **Ordering the ShellEdges around a vertex.** Nothing reads that order.
- **The fix for decision 11's Unclassified Edge.** It belongs to its issue note.

## 4. Retirement

- **Deleted:** [cells.ts](../../apps/building-shell/src/cells.ts) and
  [cells.test.ts](../../apps/building-shell/tests/cells.test.ts), with every declaration that §1 marks deleted.
- **Amended in place when this spec completes, each amendment citing it:**
  - [prototype decisions](./building-shell-prototype-decisions.md):
    - decisions 22 to 25 are struck;
    - decision 23's provenance becomes face provenance by decision 14;
    - the Cell parts of decisions 26 to 29 go;
    - decision 32 is amended by decision 40;
    - decision 33's declarations follow §1, as do the `NetEdge` and `ShellVertex` declarations and journal decisions 58
      to 60's text.
  - [gable rise decisions](./building-shell-gable-rise-proposal.md) 13 and 14: "Cell provenance" reads "face
    provenance".
  - [covered-storey roofs decisions](./building-shell-covered-storey-roofs-decisions.md) 50 and 67 lose "and every
    Cell".
  - The [union tuck note](./ISSUE-building-shell-union-tuck.md) loses "lays no Cells on them".
  - The project [CLAUDE.md](../../CLAUDE.md) building-shell row reads "faces, Edges" for "faces, Edges, Cells".
- **Doc comments that cite the shell's Cells** in `src/` and `tests/` are corrected in the same change, among them
  `storey.ts`'s `LatticeAxis` note and `robustness-fixtures.ts`'s `SplitLine` note. `golden.ts`'s `CPP_CELL_CM` and its
  doc stay: they name the C++ replay's lattice.

## 5. How the readers were found, and the measurements

**Searches** (ripgrep, on the working tree at `2721dd8` with U2's uncommitted revision in progress):
- `[Cc]ell` in `apps/building-shell/{src,tests,scripts}` and `index.html`. No match in `scripts/` or `index.html`.
- `\.cells|netEdges|NetEdge|\.sources|partialCells|\.frames|CellSource|v\.edges|vertices` in `tests/`.
- `newConventions|CONVENTION_|partialCells|ROOF_LINE_KINDS` in `*.ts`.
- `cells\.ts'` for importers: `shell.ts`, `cells.test.ts` and `robustness.test.ts`.
- `LAYER_KEYS|highlightPartial|netKindOutlines|cellOutlines` for the viewer's toggles.
- `lighten|tintShades|partialColour|PARTIAL_LIGHTEN|OUTLINE_COLOUR|triangulatePolygon` for palette and buffers dead
  code.
- `findVertex|meshOrigin|\.faceAt|EdgeOrigin|FaceOrigin|VertexOrigin` for the vertex origins.
- `sources|cells|vertices` in `src/wire/`.
- `throws: ` in `tests/` for pinned Cell throws.
- `\bCells?\b|partialCells|NetEdge` in `docs/notes/building-shell-*{decisions,proposal}.md` for amendments.

**Measurements**, run by the spec writer on 2026-12-13 against `5cbd4b9`, the tree that BSA.F130 verifies, since the
working tree held U2 mid-revision:
- The tree was a `git archive` copy at `C:\Users\thele\AppData\Local\Temp\claude\s\255980749921\scratchpad\base`.
- The command, from its `apps/building-shell`, was
  `node --experimental-strip-types measure-cellfree.ts <golden|pitch|nudge>`.
- Each fixture was built twice: through `buildShellDetailed`, and through step 4 without Cells
  (`assembleFaces`, `buildShellEdges`, `reduceFaceLoops`). Both ran `invariantViolations`, whose Cell checks are empty
  on the second build.
- The Cells' `face.sources` were compared with decision 14's rule.

| Set | Fixtures | Same outcome | Outcome differs | Throws only in Cell laying | Wall and Gable faces, sources differing |
|---|---|---|---|---|---|
| Pitch ends | 298 | 269 | 0 | 29 (decisions 10 and 11) | 1,974, 0 |
| δ-nudges | 84 | 82 | 2 (decision 12) | 0 | 724, 0 |
| Golden set | 108 | 106 | 1 (`ApexEdge5`) | 1 (`G5.86h250`) | 1,098, 0 |

- **No test is red at `5cbd4b9` because Cells throw.** Every Cell-only throw measured is a pin, so its test is green.
- **This was not measured on the other sweeps** (random seeds, courtyards, split courts). There, BSA.F130 names the
  twelve reds (eight tucks, three `viewer-facts`, `uniform-1-129`), and none is a Cell throw.
- **At `55361db` (U2 revision 2), BSA.F131 records seven test files failing to collect through `cells.ts` throws.**
  BSA.F132 attributes those throws to decision 19's inside rule, which U2's revision 3 fixes. They are not this unit's.
