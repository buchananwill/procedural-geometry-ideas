---
title: "Building Shell: Covered-Storey Roofs — Fixed Design Decisions"
type: decision-spec
area: building-shell
status: completed
date: 2026-12-12
depends_on: ["./building-shell-prototype-decisions.md", "./building-shell-gable-rise-proposal.md"]
verified_by: [apps/building-shell/tests/covered-storey.test.ts, apps/building-shell/tests/cricket.test.ts, apps/building-shell/tests/cricket-sweep.test.ts, apps/building-shell/tests/cricket-ridge.test.ts, apps/building-shell/tests/cricket-guard.test.ts, apps/building-shell/tests/trough.test.ts, apps/building-shell/tests/point-sinks.test.ts, apps/building-shell/tests/surface-walk.test.ts, apps/building-shell/tests/covered-predictions.test.ts, apps/building-shell/tests/covered-locality.test.ts]
---

# Covered-storey roofs

Prototype decision 4 roofs every storey as if it were the top storey, and lets the union remove what lies inside the
storey above. That premise fails in three measured ways:
- **Nested gables.** One Ring over several storeys gabled on a wall nests a lower storey's gable inside the top one
  (a 1000 cm square at 45° over two storeys: a 62,500 cm² Gable of storey 0 inside the 250,000 cm² true gable).
- **Plan merge.** The per-storey plan merge lets a Ring that continues upward shape the roof of a Ring that stops.
  Example: `NarrowUpperStorey-draft.input (6)`, where the tower's 22.5° N wall flattens ring 0's 60° N slope by up to
  207 cm.
- **Breakthrough.** A lower roof can break through the storey above it.

This spec replaces the premise with rules the user ruled on 2026-12-12, in one design conversation:
- a storey's roof is solved over the Rings that end on it;
- a wedge starts only on an exposed wall top, and ends where it is first buried;
- an upper storey cuts the roofs below it;
- a plate nothing exposes builds no roof;
- crickets keep every roof-to-wall junction draining (AMENDED 2026-12-13, BSA.D424: every level trough where two
  falling surfaces meet, a roof against a roof included).

It fixes declarations (§1, in code blocks) and behaviour (§2, numbered requirements), and carries no function bodies.

## 1. Type Roster

**`apps/building-shell/src/cover.ts`** (new): what stands over a storey's plate.

```ts
import type {Pt, Wall} from './roof/model.ts';
import type {ShellFixture, StoreyRing} from './fixture.ts';
import type {StoreyPlan} from './storey.ts';

/** One island of a storey's plan. */
export interface PlanIsland {
  storey: number;   // the storey whose plan holds it
  island: number;   // its index among that plan's islands
  loops: Pt[][];    // its outer loop (CCW), then its holes
}

/** Storey n's plate Rings: those whose top storey is n, less any whose rectangle storey n + 1's plan wholly holds. */
export function plateRings(f: ShellFixture, n: number): StoreyRing[];

/** How a roof wall's top stands against storey n + 1 at plan point `p` on the wall. */
export type WallTopCover = 'exposed' | 'covered' | 'abutted';
export function wallTopCover(f: ShellFixture, n: number, w: Wall, p: Pt): WallTopCover;

/** The world height at which the stack of storeys above storey n stops standing at `p`, on a PlanIsland's outline. */
export function stackTopAt(f: ShellFixture, n: number, p: Pt): number;

/** Why an island of a storey's roof Building builds no roof part; 'kept' where it builds them. */
export type RoofDrop = 'kept' | 'covered' | 'swallowed';

/** The islands of storey n + 1's plan whose cut applies to storey n's roof parts. */
export function cutIslands(f: ShellFixture, plan: StoreyPlan): PlanIsland[];

/** A cutter prism's inset inside its island, and its start above the plate. */
export const CUTTER_INSET_CM: number;
```

**`apps/building-shell/src/bury.ts`** (new): where a wedge ends.

```ts
import type {Piece} from './roof/algoB.ts';
import type {StoreyPlan} from './storey.ts';

/** The depth from its wall at which a wedge's whole cross-section first lies inside its host; undefined if never. */
export function buryDepth(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[]): number | undefined;
```

**`apps/building-shell/src/trough.ts`** (new, AMENDED 2026-12-13, BSA.D424): the inverse ridges of a built shell, the one
definition the junctions (decision 26) and the standard invariant (decision 76) read. Its code is in
`Saved/u3/respec-measure.md`, measured as a test-side check.

```ts
import type {BuildingShell} from './shell.ts';
import type {ShellKind, Vec3} from './tags.ts';

export const LEVEL_TOL_CM: number;  // an edge is level where its ends' heights differ by no more: SHELL_TOLERANCE_CM
export const FALL_TOL: number;      // a face falls toward an edge where it rises more than this per cm into the face: 1e-6

/** One face of an inverse ridge: its id in the shell, its kind and storey. */
export interface TroughSide { face: number; kind: ShellKind; storey: number }

/** A maximal straight level run of ShellEdges, each with both its faces falling toward it, from `a` to `b`. */
export interface InverseRidge { a: Vec3; b: Vec3; length: number; edges: number[]; sides: TroughSide[] }

/** A cricket's stub: the level stretch it leaves at one tip, from the tip along its junction for sink / tan(pitch) (BSA.D425). */
export interface Stub { a: Vec3; b: Vec3 }

/** Every inverse ridge of `shell` that lies within none of `stubs`.  was: longer than `minLength` (CRICKET_STUB_CM) */
export function inverseRidges(shell: Pick<BuildingShell, 'faces' | 'edges'>, stubs: readonly Stub[]): InverseRidge[];
```

**`apps/building-shell/src/cricket.ts`** (new; AMENDED 2026-12-13, BSA.D424; AMENDED 2026-12-13, BSA.D433): crickets, placed
by construction. The prototype that measured this roster is in `Saved/session-9/placement-measure.md`.

```ts
import type {Piece} from './roof/algoB.ts';
import type {LineId} from './ring-forms.ts';
import type {StoreyPlan} from './storey.ts';
import type {Stub, TroughShell} from './trough.ts';

/** A junction's back side: a roof falling toward the trough, or the vertical faces standing over it, by the cricket-free shell's face ids. */
export type JunctionBack = {kind: 'roof'} | {kind: 'face'; faces: number[]};  // was: {kind: 'face'; top: HeightPlane[]}

/** An inverse ridge of the cricket-free shell, read onto the plan of its owner storey (decisions 26 and 33). */
export interface Junction {
  line: LineId;            // the trough's line, facing from its back side into its front side, which is a roof
  lo: number; hi: number;  // the tips, along the line                     was: the anchors
  z: number;               // the trough's height above the owner's plate   was: loZ, hiZ
  back: JunctionBack;
}

/** What one side of a trough offers the ridge (decision 30): the top of a vertical face it meets, or the peak of a roof it climbs. */
export interface CricketTarget {
  kind: 'face' | 'peak';
  z: number;   // above the owner's plate
  at: number;  // in plan, from the trough's line into the side
}

/** Where a cricket's ridge stands, and where it ends (decisions 29, 30 and 33). */
export interface CricketRidge {
  at: number;                     // along the line: the apex of the Gable face behind the trough, or the band's middle
  z: number;                      // above the owner's plate: the lower target less CRICKET_TOP_MARGIN_CM
  back: CricketTarget;
  front: CricketTarget;
  backEnd: number;                // in plan, from the line into the back side: CRICKET_EMBED_CM against a face
  frontEnd: number;               // in plan, from the line into the front side
}

export const CRICKET_TOP_MARGIN_CM: number;  // the ridge's clearance under its target: 0.1  (was: under a face's top, and the burial bound's raise)
export const CRICKET_EMBED_CM: number;       // the back face's depth inside a face it stands against: 0.5
export const CRICKET_SINK_CM: number;        // how far under a tip the rakes start: 1
export const CRICKET_UPRIGHT: number;        // a face is upright where its normal's z is under this: 1e-3 (BSA.D445); no cricket face is, and no apex gives an upright rake
// CRICKET_STUB_CM is struck (BSA.D425): the exempt length is each cricket's own stub, `cricketStubs`
// CricketBound, CRICKET_BOUND_NAMES, CricketBoundName and CRICKET_BOUNDS are struck (BSA.D433): no bound is searched

/** Both stubs of every cricket of `plans` (BSA.D425), each at its own tip's pitch: what `inverseRidges` exempts on a built shell. */
export function cricketStubs(plans: readonly StoreyPlan[]): Stub[];

/** One cricket: its junction, its ridge, the pitch of the rake from each tip, and its piece. */
export interface CricketPiece { junction: Junction; ridge: CricketRidge; deg: {lo: number; hi: number}; piece: Piece }  // was: deg: number; bound: CricketBoundName

/** The junctions storey `n` owns (decision 33): the inverse ridges of the cricket-free shell, read onto `plans`, every storey's as cut and ended. */
export function storeyJunctions(shell: TroughShell, plans: readonly StoreyPlan[], n: number): Junction[];
/** Decision 30: what one side of junction `j` offers, read along the shell's top at `at` along the line; `plate` is the owner's. */
export function sideTarget(shell: TroughShell, j: Junction, plate: number, at: number, side: 'back' | 'front'): CricketTarget;
/** Decisions 29, 30 and 33: the ridge of junction `j`; undefined where its lower target stands no higher than the trough (decision 32). */
export function cricketRidge(shell: TroughShell, j: Junction, plate: number): CricketRidge | undefined;
/** One cricket per junction that has a ridge, built from the cricket-free shell alone.  was: (plan, junctions, above), ended at its `buryDepth` */
export function cricketPieces(plan: StoreyPlan, junctions: readonly Junction[], shell: TroughShell): CricketPiece[];
```

**`apps/building-shell/src/storey.ts`** (changed).

```ts
export interface StoreyPlan {
  label: string; storey: number; floor: number; plate: number;
  /** The roof's Building: the union outline of the storey's plate Rings; no island where it has none. */
  building: Building;       // was: the union outline of every Ring on the storey, for roof and wall prisms alike
  /** The wall prisms' Building: the union outline of every Ring on the storey. */
  wallBuilding: Building;   // new
  roof: RoofParts;
  rises?: RisePiece[];
  crickets?: CricketPiece[];  // new
  drops: RoofDrop[];          // new: per island of `building`
  cuts: PlanIsland[];         // new: the islands cut out of this storey's roof parts
}
```

**`apps/building-shell/src/rise.ts`** (changed).

```ts
export const RISE_CAP_NAMES = ['maxHeight', 'floor'] as const;  // was: ['maxHeight', 'floor', 'wallTop']
```

STRUCK 2026-12-13 (BSA.D400): `rise.ts` is unchanged; `RISE_CAP_NAMES` keeps `'wallTop'` (decision 20 struck).

**`apps/building-shell/src/shell.ts`** (changed).

```ts
export interface PlateIslandRef { storey: number; island: number }
export interface ShellReport {
  // ...every existing field...
  swallowed: PlateIslandRef[];      // new: warning, plate islands under a lower storey's roof
  stranded: {storey: number}[];     // new: warning, roof pieces cut off above an upper storey
  pointSinks: Vec3[];               // new (BSA.D425): warning, points of the roof nothing drains from, snapped, x then y then z
}
export interface ShellBuild {
  // ...every existing field...
  /** Decision 36: the first union's shell, every cricket left out; `shell` itself where the build has no junction. */
  cricketFree: BuildingShell;       // new (AMENDED 2026-12-13, BSA.D424)
}

/** Decision 35 (BSA.D431): a build's options. Off, `crickets` places none, and the build is its first union. */
export interface BuildOptions { crickets: boolean }                     // new (AMENDED 2026-12-13, BSA.D433)
export const DEFAULT_BUILD_OPTIONS: Readonly<BuildOptions>;            // {crickets: true}
export function buildShellDetailed(fixture: ShellFixture, options?: BuildOptions): Promise<ShellBuild>;  // was: (fixture)
export function buildShell(fixture: ShellFixture, options?: BuildOptions): Promise<BuildingShell>;       // was: (fixture)
```

**`apps/building-shell/src/union.ts`** (changed; AMENDED 2026-12-13, BSA.D433).

```ts
export function unionStaged<TShell extends TroughShell>(wasm: Wasm, label: string, plans: StoreyPlan[], read: (first: ShellUnion) => TShell,
  options?: BuildOptions): StagedUnion<TShell>;                                                          // was: no options
export function unionShellStaged<TShell extends TroughShell>(fixture: ShellFixture, read: (first: ShellUnion) => TShell,
  options?: BuildOptions): Promise<StagedUnion<TShell>>;                                                 // was: no options
```

**`apps/building-shell/src/viewer/toggles.ts`** (changed; AMENDED 2026-12-13, BSA.D433).

```ts
export interface ToggleState {
  // ...every existing field...
  crickets: boolean;  // new: the build option the shown fixture is built with; true by default
}
export const setCrickets: (state: ToggleState, on: boolean) => ToggleState;
```

## 2. Decisions

**The roof's outline**

1. **A storey's plate Rings** are the Rings whose top storey it is, less any Ring whose rectangle storey n + 1's plan
   wholly holds (`plateRings`). The exclusion is what makes one Ring over several storeys build the same shell as the
   same Ring split into stacked Rings.
2. **A storey's roof is solved over its plate Rings alone** (`StoreyPlan.building`). A Ring passing through the storey
   takes no part in its roof outline, its gable claims (`unionWallForms`, `claimedWalls`, `coveredBands`) or its
   skeleton.
3. **A storey's wall prisms are built over every Ring standing on it** (`StoreyPlan.wallBuilding`), as today.
4. **A Wall face's `FaceTag.wall` indexes `wallBuilding.walls`**, a Gable or Cheek face's indexes `building.walls`, and
   the viewer's readout looks each up in its own Building.
5. **A storey with no plate Ring builds no roof part.** This covers every storey but the top of a Ring that spans
   several.
6. **Plate Rings that end on the same storey still share one solve**, so BSA.D243 rule 3 stands unchanged: a gable
   stretch under a neighbouring Ring of the same storey is built.
7. **Cover, abutment and stack heights are read from the storey plans, never from a Ring's own extent.**
8. **A fixture's top storey is solved over the same outline as today**, since every Ring standing on it ends there.
69. **Splitting a Ring leaves its shell unchanged except where the storey above wholly holds one half** (added
    2026-12-12, BSA.D377). That split turns a slab with a box on it into a column beside a wing, and the two may roof
    differently. The robustness twin test skips exactly those splits and asserts every other.
70. **Test: the column and the wing.** Take a one-storey Ring R `[0,0,1000,400]` under a one-storey Ring C
    `[0,0,500,400]`, all walls at 45°, against the same plan drawn as R1 `[0,0,500,400]` and R2 `[500,0,1000,400]`
    under C, and as a two-storey X `[0,0,500,400]` beside R2. Once crickets are built, all three top surfaces agree to
    0.1 cm, because the cricket on R2's wall against the column is the gable the slab's continuing ridge makes (added
    2026-12-12, BSA.D377). AMENDED 2026-12-13 (BSA.D424): they agree to 0.1 cm outside that cricket's plan rectangle,
    and within it the cricket's rakes stand `CRICKET_SINK_CM` under the slab's slopes. The cricket is on the junction
    x = 500, y 0 to 400, at R2's plate, at 45° (`sinkPitch`), so its rakes are the slab's S and N slopes lowered by the
    1 cm sink BSA.D420 adopted. AMENDED 2026-12-13 (BSA.D433): it read "at 45° (`sinkPitch`)". The cricket's ridge
    stands at y = 200, 0.1 cm under R2's ridge, the peak its front walk climbs to (450 cm at x = 700), so both rakes
    take 45.13° and stand from 1 cm to 0.1 cm under the slab's slopes; its back is the column's wall.

**Plate islands that build no roof**

9. **An island of the roof Building that storey n + 1's plan wholly holds builds no roof part** (`RoofDrop`
   `'covered'`), silently. The test is on plate area, never on wall tops, so a storey under a frame of Rings with an
   open well keeps its roof.
10. **An island is swallowed** (`'swallowed'`) when its plate area outside storey n + 1's plan lies wholly under a
    lower storey's kept roof as solved. As solved means the hip roof raised by its algorithm B gable pieces and
    rises, before any cut or ending.
11. **A swallowed island builds no roof part and is named in `ShellReport.swallowed`** as a warning; its wall prisms
    are built.
12. **Drops are decided from the bottom storey up**, so a roof that is itself dropped swallows nothing.

**Where a wedge starts**

13. **`wallTopCover` reads storey n + 1's plan `WALL_LINE_EPS` either side of the wall:**
    - `'covered'` where it holds the point just inside the wall;
    - `'abutted'` where it holds only the point just outside;
    - `'exposed'` where it holds neither.
14. **A covered stretch of wall top starts no gable that would rise through the storey covering it** (AMENDED
    2026-12-12, BSA.D375).
    - A claimed band keeps a covered stretch where its rake over that stretch, as claimed whole, stands no higher than
      the wall plate of the topmost covering storey (`stackTopAt`) at any point of it. Where the stretch reaches the
      middle of the wall, both rakes and their apex are compared. Its corner then lies hidden inside the storey above,
      and the gable runs its wall's full length.
    - Otherwise the whole covered stretch is clipped, before `claimedWalls` reads the band, for algorithm B's gables,
      rises and covered rises alike.
    - The test is all or nothing per covered stretch, as the cut is per island.
15. **A clipped band follows the existing rules.** Algorithm B keeps an extent only where the bands tile its span;
    otherwise each band is a rise. A rise's rake at a clipped end takes the rise's own pitch, and the end wall's
    plane only at a convex corner (gable rise decision 10).
    - Test: `GableUnderTowerCorner`, adopted from `examples/NarrowUpperStorey-draft.input (10).json`, keeps its N
      gable over x 0 to 2000, so its N and S gables share one ridge at x = 1000.
    - Test: `NarrowUpperStorey` at 60° is clipped. `TallerUpper` at 30° keeps its whole gable.
16. **Opposite gables are unchanged** (BSA.D231, BSA.D243 rules 1 and 2): a slope a gable replaces over the walk line
    does not limit, and the rises are matched by band, never by height.

**Where a wedge ends**

17. **Every wedge ends at its `buryDepth`**: the first depth from its wall at which its whole cross-section,
    band-wide and parallel to its wall, lies inside its host. Wedges are algorithm B's gable pieces and rises. Its
    `Piece.farDist` is the lesser of that depth and its far wall's, so the ending is one vertical cut. AMENDED
    2026-12-13 (BSA.D433): it read "gable pieces, rises and crickets". A cricket's ends are read in closed form off the
    cricket-free shell (decision 33), so no cricket reads `buryDepth`, at any pitch.
18. **A wedge's host** is its storey's own hip roof and every part of every storey above, as finally built. A wedge
    is never buried in another wedge of its own storey. AMENDED 2026-12-13 (BSA.D420): a cricket's host is its
    storey's roof as cut, with its wedges ended, plus every part of every storey above; the rule above holds for gable
    pieces and rises. AMENDED 2026-12-13 (BSA.D424): a cricket's storey is its owner (decision 33), and no host, a
    wedge's or a cricket's, holds a cricket (decision 73). AMENDED 2026-12-13 (BSA.D433): a cricket has no host. It
    reads the cricket-free shell alone (decisions 30 and 33), and no wedge's host holds a cricket.
19. **A section is inside the host where every point lies at least `SHELL_TOLERANCE_CM` inside it** (AMENDED
    2026-12-13, BSA.D396; it read "inside it or within `SHELL_TOLERANCE_CM` of its surface", which BSA.F132 measured
    ending almost every wedge a hair short of a coplanar run). A grazing or coplanar run is no burial, so such a wedge
    runs on hidden. A wedge buried at a step ends `SHELL_TOLERANCE_CM` past its burial depth, so its end face lies
    inside the host. AMENDED 2026-12-13 (BSA.D433): a cricket keeps the same clearance, read on the shell: each end
    stands where the shell's top first stands `SHELL_TOLERANCE_CM` over the ridge (decision 33).
20. ~~**The wall-top cap is deleted** (`wallTopCap`, BSA.D204, F72). The floor cap and the `maxHeight` cap stay.~~
    STRUCK 2026-12-13 (BSA.D400): the cut and the wedge ends do not replace the cap for a rise taller than the storey
    it passes through (BSA.F132, `SetBackCappedRise` breaks through by 149.7 cm), so the cap stays, with the floor and
    `maxHeight` caps.

**The cutter**

21. **`stackTopAt`** is the plate of the highest storey m ≥ n + 1 such that the plans of storeys n + 1 to m each
    hold the point.
22. **The cut condition.** An island of storey n + 1's plan cuts storey n's roof parts only if, at every point of its
    outline inside storey n's roof footprint, storey n's roof as solved stands no higher than `stackTopAt` there.
    Otherwise it cuts nothing, all or nothing per island (`cutIslands`). The same holds at every point of the cutter's
    outline, inset `CUTTER_INSET_CM`, where the cut faces stand (AMENDED 2026-12-13, BSA.D403).
23. **A cut subtracts the island's prism from every roof part of storey n**: hip solids, gable pieces, rises and
    crickets. The prism is inset `CUTTER_INSET_CM` and runs without limit upward from plate n + `CUTTER_INSET_CM`.
    Every cut face lies inside the stack and is tagged Internal, so one that survives is counted by
    `survivingInternal`. A gable piece's face on the plane a cut island's wall stands on, over that wall's span, is
    tagged Internal too; and the re-tag pass gives an Internal output triangle that a real raw face holds that face's
    tag (AMENDED 2026-12-13, BSA.D403).
24. **An island that does not reach down to plate n cuts nothing.** An overhang above a gap is the floor cap's.
25. **The stranded check.** After the union, each connected piece of storey n's roof parts minus the parts of the
    storeys above is examined. A piece that touches none of storey n's plate is named in `ShellReport.stranded` as a
    warning, and no geometry changes.

**Crickets**

AMENDED 2026-12-13 (BSA.D424): the crickets are re-specified around the user's drainage principle (BSA.D422,
BSA.D423): **no horizontal edge may sit at the minimum meeting of two falling surfaces.** A ridge is level and drains;
an inverse ridge pools water, and a cricket is wrong if it leaves or creates one. The pitch rules serve that principle
and yield to it. The measurement behind this amendment is `Saved/u3/respec-measure.md`.

AMENDED 2026-12-13 (BSA.D433): a cricket is **placed by construction** (BSA.D432). Steps 1 to 4 of the user's algorithm
stand as `767c1b2` builds them: the cricket-free shell, its level edges, the concave ones, their midpoints. Step 5 is
decisions 29, 30 and 33: each end of the ridge is a target point read off the cricket-free shell, and the pitch, the
faces and the ends follow in closed form, with no bound searched and no burial read. The user's rules govern it: a
cricket creates no vertical face, and its ridge meets an apex, a ridge or a vertical face at each end (BSA.D429);
against a gable it attaches to the apex, against a roof it stands no higher than the roof's ridge, and its tips reach
the trough's tips (BSA.D430). The measurement behind this amendment is `Saved/session-9/placement-measure.md`.

26. **A junction is an inverse ridge of the cricket-free shell** (`storeyJunctions`, reading `trough.ts`'s
    `inverseRidges`). An inverse ridge is a maximal straight run of output ShellEdges, each level to `LEVEL_TOL_CM`,
    whose two faces both fall toward it, and which lies within no cricket's stub (decision 28). The cricket-free shell
    is the build's shell with every cricket left out (decision 36), so it has no stub, and every such run on it is a
    junction, however short. AMENDED 2026-12-13 (BSA.D425): it read "longer than `CRICKET_STUB_CM`", a corpus-wide
    11.44 cm.
    - A face falls toward a level edge where it rises, moving from the edge into the face square to it, by more than
      `FALL_TOL` per cm. A vertical face standing above the edge rises; a face that faces down falls toward nothing.
    - So a junction is a roof against a Wall, Gable or Cheek face standing above it, a roof against a roof of a storey
      above, or a roof against a roof of its own storey (two islands' eaves, or a gable piece or rise against the hip
      roof or another wedge).
    - A trough that drains off one end is a junction: it is the hazard crickets eliminate (BSA.D423).
    - REPLACED 2026-12-13 (BSA.D424): it read "a maximal straight stretch of an outline wall of an island of storey
      n + 1's plan, facing out of the island, along which storey n's roof as cut meets the wall below `stackTopAt` and
      a roof face falls toward the wall". That plan stretch finds no trough of a roof against a roof (BSA.D422).
    - AMENDED 2026-12-13 (BSA.D461): **a level ShellEdge no longer than `LEVEL_TOL_CM` (0.01 cm) is no trough edge**
      (`isTroughEdge`): it is a point of the mesh. The floor is tested on each edge before the runs join, so a run of
      edges that are each no longer than the floor is no junction, however many there are. It read "however short" of
      every run. The floor hides no trough that can take a cricket: the shortest of the 2,349 troughs measured is
      0.01015 cm (BSA.D444), and a cricket on a run under the floor would rake at about 89.7°, the vertical face
      BSA.D429 forbids.
27. **One cricket stands on each junction**, wherever it lies, and every cricket is built, to stress-test the
    algorithm (BSA.D423). AMENDED 2026-12-13 (BSA.D424): it read "inside storey n's roof or along an abutment at its
    plate"; a junction now lies wherever the shell has a trough.
28. **A cricket's tips are its junction's ends, at the trough's height.** Its rakes start `CRICKET_SINK_CM` (1 cm)
    under each tip (BSA.D420), so the band ends lie under the faces beside the tips (BSA.F141), and a level stub of
    `CRICKET_SINK_CM` / tan(pitch) stays at each tip.
    - **The exempt length is each cricket's own stub** (BSA.D423, BSA.D425): about 1.7 cm at 30°. A level run on the
      built shell is no trough only where it lies within the stubs of the cricket on its junction (`cricketStubs`): it
      is no longer than that cricket's stub, or is that stub. Every longer level run is a trough.
    - A junction no longer than twice its cricket's stub leaves the cricket wholly under the roof, since its ridge
      stands no higher than the trough. That cricket builds no part, as a wedge ended at depth 0 builds none, but its
      stubs are recorded, so its run is exempt as its two stubs.
    - So the short troughs of the corpus take crickets too, to stress-test the algorithm on them: at `58e4125` there
      are 62 level troughs of 11.44 cm or less, 37 of them the random Rings' 10 cm junctions.
    - AMENDED 2026-12-13 (BSA.D424): it named the anchors at the roof's height where the roof meets the wall; a
      junction is now level, so both tips stand at one height.
    - AMENDED 2026-12-13 (BSA.D425): it exempted a corpus-wide `CRICKET_STUB_CM`, the 1 cm sink's stub at 5° (11.44
      cm), and shrank the sink under 5° to keep every stub within it. Both are struck: the sink is 1 cm at every
      pitch.
    - AMENDED 2026-12-13 (BSA.D433): **the sink stays 1 cm, and each tip's stub is `CRICKET_SINK_CM` / tan of that
      tip's own rake**, since under an off-centre apex the two rakes differ (decision 29). With the pitch derived, a
      stub is long only where the cricket's target stands barely over its trough, so that the trough is barely a
      trough. Then the stub is most of a half-band, which is the honest reading: the rake rises 1 cm over the stub.
    - AMENDED 2026-12-13 (BSA.D433): the bullet above on a junction no longer than twice its stub no longer arises.
      A placed cricket's ridge always stands over its trough, so no placed cricket is wholly under the roof. A
      junction whose target stands within the margin of its trough builds none (decision 32): the nudge cases'
      0.006 cm troughs of `ApexEdge12`, `RidgeEdge12` and `OverhangApexOnEave12`, and `RidgeEdge8`'s 200 cm trough
      whose roof in front peaks 0.004 cm over it.
29. **A cricket is a horizontal ridgeline pulled up from the centre of its trough, square to it, its two rakes falling
    at one pitch to the trough's two tips** (BSA.D423).
    - Each rake is the plane z = trough height − `CRICKET_SINK_CM` + tan(pitch) × distance along the line from its
      tip. A trough is level, so the ridge stands over its centre. AMENDED 2026-12-13 (BSA.D425): the sink is 1 cm at
      every pitch.
    - Square to the trough, the cricket reaches into both its sides: `CRICKET_EMBED_CM` into a face, and to its burial
      in a roof.
    - So against a Wall, Gable or Cheek face the cricket stands on the roof side alone, and between two roofs it
      stands on both, buried in each.
    - REPLACED 2026-12-13 (BSA.D424): it read "two rakes take one pitch; the ridge stands where they meet,
      off-centre when the anchors' heights differ"; a level junction's anchors never differ.
    - REPLACED 2026-12-13 (BSA.D433), the whole decision above: **a cricket is a horizontal ridge square to its
      trough, its two rakes falling from the ridge to the trough's two tips.**
    - **The ridge stands over the apex of a Gable face behind the trough where that apex lies inside the band, and over
      the band's middle otherwise** (`CricketRidge.at`). An apex is a Gable face's highest vertex; of several inside
      one band, the highest. Moving the ridge to the apex is the only thing a gable changes. AMENDED 2026-12-13
      (BSA.D445): it read "strictly inside the band". **An apex lies inside the band only if neither rake it would give
      is upright:** a rake's plane is upright where its normal's z is under `CRICKET_UPRIGHT` (1e-3), the one constant
      decision 78's vertical-face reading also reads. An apex whose rake would be upright is no apex inside the band,
      so the next highest is taken, and the band's middle where none remains. The rakes an apex gives depend on the
      ridge's height, so the test is made on the ridge that apex would stand under.
    - **Each rake is the plane z = trough height − `CRICKET_SINK_CM` + tan(pitch) × distance along the line from its
      tip, its pitch fixed by the ridge:** tan(pitch) = (ridge height − trough height + `CRICKET_SINK_CM`) / (distance
      from the tip to `CricketRidge.at`). So the two pitches are equal over the band's middle, and differ under an
      off-centre apex (`CricketPiece.deg`).
    - Square to the trough, the cricket reaches from its back end to its front end (decision 33): into a face by
      `CRICKET_EMBED_CM`, and into a roof to where the roof first stands over the ridge.
30. **A cricket's pitch is the least of its `CRICKET_BOUNDS`:**
    - `wallTop`: where the back side is a face, no point of the cricket's back face stands higher than that face's
      top less `CRICKET_TOP_MARGIN_CM`. A Wall's top is the stack's lowest top over the band (`stackTopAt`); a Gable's
      is its two rakes. It is 90° where the back side is a roof. It keeps the back face inside the face it stands
      against, so no Cheek shows above it.
    - `sinkPitch`: no steeper than the shallowest roof face the cricket sinks into: the faces falling toward the trough
      along it, on each roof side, and the face beside each tip (BSA.D420). A rake no steeper than a face beside its tip
      that rises into the band stays under it, so the stub is the only level edge the cricket leaves there; a face that
      falls into the band is `noInverseRidge`'s. Every roof face has a positive pitch, so it never forbids a cricket.
    - `buried` (BSA.D420): the steepest pitch at which `buryDepth` still buries the cricket, its ridge raised
      `CRICKET_TOP_MARGIN_CM`, in every roof it stands on: one roof against a face, both against a roof.
    - `noInverseRidge`: the steepest pitch at which neither rake meets a face of the host in an inverse ridge. A rake
      falls along the line toward its tip. A host face that falls along the line the other way, toward the cricket's
      centre, meets the rake in a level valley wherever the rake rises above it. So over the cricket's footprint, as
      `buried` ends it, each rake stays under every such face. The draft at `80d4909` created this trough 6 times: in
      `Court31`, `SplitCourt31` and `U31`, where a rake rose over a rise's face, and in `Fuzz117`, over the hip face
      beside a band end.
    - AMENDED 2026-12-13 (BSA.D424): `wallTop` is read on any face, a gable's rakes included, and `buried` on both
      roofs of a roof against a roof. `noInverseRidge` is new, the one bound the principle itself sets. `sinkRidge`
      stays replaced by `buried` (BSA.D420).
    - REPLACED 2026-12-13 (BSA.D433), the whole decision above: **a cricket's ridge stands `CRICKET_TOP_MARGIN_CM`
      under the lower of its two targets** (`cricketRidge`), and its pitch follows (decision 29). No pitch is chosen
      and no bound is searched.
    - **A target is read off the cricket-free shell** (`sideTarget`), by walking its surface on the vertical plane
      square to the trough through `CricketRidge.at`, from the trough into one side, the back or the front. The walk
      follows the upward-facing face it stands on, from face to face where they meet. It never jumps to a higher face
      overhead, so a storey bridging over the roof is no part of the walk.
    - **A `face` target is the back side's alone:** where the surface steps up at the trough's line itself, a Wall,
      Gable or Cheek face stands behind the trough. The target is the lowest the surface stands over the
      `CRICKET_EMBED_CM` strip behind the line, where the cricket's back face stands. Under a gable's apex on a roof
      hipped behind it, that is the apex less the roof's fall over the strip.
    - **A `peak` target is a roof's own top on the walk:** where the surface stops rising, at a ridge, a hip or an
      apex the plane crosses, or at an edge where the shell falls away; or where the roof runs into a vertical face or
      under a ceiling standing above it. Its target is the roof's height there, never the top of the face it runs
      into, so no cricket climbs a wall that stands beyond its trough.
    - **So the production rules hold by construction** (BSA.D430). Against a roof the ridge stands no higher than
      that roof's ridge. Against a gable it attaches to the apex, unless the front roof's ridge is lower. Against a
      wall it stays under the wall's top, so no Cheek shows above the back face.
    - **The side that sets the ridge meets its target within the margin:** its peak, its apex or its face's top. The
      other side's end meets its vertical face, or descends into its roof short of that roof's peak, which BSA.D430
      names as allowed ("it descends into the roof").
    - **Of the four bounds, only `wallTop` survives,** as the `face` target. It is read on the shell's surface over
      the embed strip, not on the face's outline over the band.
      - `buried` and `noInverseRidge` are struck. The ends are found in closed form (decision 33), and over BSA.F142's
        5,376 builds no placed cricket creates a trough.
      - `sinkPitch` is struck. It clamped draft 12 to 22.5° (BSA.D428). It would also stop a cricket meeting the
        ridge BSA.D432 names, wherever the trough is short beside a high ridge.
    - **What fixes the ridge's height against a Wall or Cheek face** (question 1 of BSA.D433): the front roof's peak,
      unless the wall's top over the embed strip is lower. A wall offers any height under its top, so it never
      chooses, and the roof's ridge does. Between two roofs, the lower of their two peaks sets it, whichever storey
      each belongs to. So a short trough under a high ridge takes a steep cricket: 199 of 2,219 crickets stand at 60°
      or more, the steepest at 82.0° on a 10 cm trough under a ridge 34.6 cm up. None is vertical, and each meets its
      ridge.
    - **Worked example, draft 12** (`ColumnBesideGable35`). The trough is x = 500, y 4357.04 to 4642.96, z 500, the
      column's 22.5° E eave against the wing's 35° W Gable face. The apex (500, 4500, 600.104) lies inside the band, so
      the ridge stands at y = 4500. The back target is 599.754: the wing's E hip face falls 0.350 cm from the apex over
      the 0.5 cm embed strip. The front target is the column's ridge, a peak of 603.554 at x = 250. The ridge is
      599.754 − 0.1 = 599.654, set by the back. The pitch is atan((99.654 + 1) / 142.963) = 35.15° on both rakes.
      The front end is 240.61 cm from the line at x = 259.39, where the column's roof stands 0.01 cm over the ridge.
31. **A cricket's ridge may stand above storey n + 1's plate** where the stack stands higher.
32. **A junction whose bounds allow no positive pitch builds no cricket, and keeps its trough.** The standard
    invariant (decision 76) then names it, and every test whose fixture holds one is red under an issue note.
    `wallTop` always allows a positive pitch, since the rakes start `CRICKET_SINK_CM` under a face whose top stands at
    or above the trough. No junction where no positive pitch is buried was found in BSA.F141's set, where every one of
    1,615 crickets was placed. AMENDED 2026-12-13 (BSA.D424): it exempted such a junction from prediction 57; under the
    principle no trough is exempt. REPLACED 2026-12-13 (BSA.D433): it read "whose bounds allow no positive pitch".
    **A junction whose lower target stands no more than `CRICKET_TOP_MARGIN_CM` over its trough builds no cricket, and
    keeps its trough**, since its ridge would stand at or under the trough. A junction whose end the walk finds
    nowhere, or whose section stands out at an end (decision 33's end check), does the same. The standard invariant
    (decision 76) names each, and every test whose fixture holds one is red under an issue note.
    - AMENDED 2026-12-13 (BSA.D461): **`readRidge` refuses, and builds no cricket on, an inverse ridge** that
      - has a side that is neither a Roof nor a Wall, Gable or Cheek face, or no Roof side;
      - lies on no axis within `SHELL_TOLERANCE_CM` (a diagonal trough: the app's walls all run along an axis);
      - has a vertical face that stands slantwise to it, under 0.5 of its normal across its line;
      - has vertical faces and roofs that do not face one way across its line (a wall on each side, or a roof on the
        side of a vertical face that faces the trough).

      The trough stays and decision 76 names it, as for every refusal above. Decision 27's "wherever it lies" holds of
      every junction `readRidge` reads. It read the margin, the end found nowhere and the end check as the refusals.
    - AMENDED 2026-12-13 (BSA.D461): **the backstop guard.** After the second union (decision 36) the build reads the final
      shell, and refuses each cricket whose footprint holds a defect of it: an inverse ridge (decision 76, each cricket's
      own stubs exempt) lying in the plan rectangle of the cricket's piece between its owner's plate and its ridge's
      height, or an upright face (normal z under `CRICKET_UPRIGHT`) of a cricket's raw part, in view, standing in it
      (`heldCrickets`, `cricket-guard.ts`). The second union is then built again, from fresh parts and without the
      refused crickets, and the shell read again, until no cricket holds one; a build that refuses every cricket is its
      first union. Placement reads the cricket-free shell alone, so a defect the cricket itself makes, which BSA.D433
      struck `noInverseRidge` and `buried` for want of one in the corpus, is seen here. **The corpus measures none:** the
      guard refused no cricket in 1,842 builds, the 108 goldens and 1,734 of the cricket sweep's 1,735 layouts (`s2h300/Fuzz5` throws in `cleanMesh` first). The tests keep their
      own readings of the same two things (`cricketEnds`, `inverseRidgeViolations`, BSA.D445).
33. **A cricket belongs to the storey of the roof it stands on: against a face, that roof's storey; between two roofs,
    the lower of their storeys** (its owner). Its host (decision 18) then holds every roof it is buried in, since a
    host holds the owner's roof and every storey above.
    - It is built by `gablePiece` as a `Piece` of its owner, on a made wall (`NO_WALL`, as a covered rise's is), its
      rakes keyed into the owner's Building as gable rise decision 9 keys a rise's.
    - The junction's line faces away from a back face; between two roofs it faces +x or +y, and the roof behind it is
      the back side.
    - The made wall is the junction's line moved into the back side: `CRICKET_EMBED_CM` into a face, or to the depth
      at which the cricket's section, read from the line into the back roof, is first buried (decision 17).
    - Its `farDist` is its `buryDepth` from that wall. From a back roof its section starts buried, stands out over the
      trough and is buried again in the front roof, so that depth is the front end.
    - It is trimmed, as every wedge is, to the owner's roof island its trough lies on, its embed strip kept whole.
    - AMENDED 2026-12-13 (BSA.D424): it read "on the junction's line moved `CRICKET_EMBED_CM` into the stack".
    - AMENDED 2026-12-13 (BSA.D433): **its ends are read in closed form on the walk of decision 30, at
      `CricketRidge.at`, and no `buryDepth` is read.** The bullets above on the made wall and `farDist` read "the
      depth at which the cricket's section ... is first buried" and "its `buryDepth` from that wall", and the
      decision's sentence on its host no longer applies: a cricket has no host (decision 18).
    - **Each end into a roof** (`CricketRidge.backEnd` into a back roof, `CricketRidge.frontEnd`) is where that side's
      walk first stands `SHELL_TOLERANCE_CM` over the ridge. Where the roof is one plane of slope g from the trough,
      that is (ridge − trough + `SHELL_TOLERANCE_CM`) / g, decision 19's clearance on the ridge, the section's highest
      point.
    - **An end against the back face** is `CRICKET_EMBED_CM` behind the line.
    - **A back end never leaves the owner's roof island:** it is the lesser of the walk's reach and the island's
      edge behind the line, since the piece is trimmed to that island. Where a back roof lies on another island, as
      in the near-touching islands' troughs (`GapAligned1`, `GapAligned3`), the end check then refuses the cricket.
    - **The made wall is the line moved `backEnd` into the back side, and `farDist` is `backEnd + frontEnd`.**
    - **The end check:** at each end in a roof, the surface stands over the cricket's section on every line across
      the band of a set: the band's two ends, `CricketRidge.at`, the along-coordinate of every shell vertex inside the
      band, and the nine lines at tenths of the band. The section's height on a line is its rake's there, and the
      surface's is read by the same walk, followed past any peak. A junction whose section stands out on any line
      builds no cricket and keeps its trough (decision 32).
    - AMENDED 2026-12-13 (BSA.D461): **the end check also reads the lines where an edge of a shell face crosses the end**
      (`crossingLines`), and **its surface stops where the walk stops.** The section less the surface is piecewise linear
      along an end and breaks at every such crossing, and a valley's crossing is a local maximum that a vertex or a tenth
      need not meet: the audit's probe 3 stood a section 1.73 cm out of the front roof at x = 35.5 between the lines at
      35 and 38, and the check passed it (F1). `surfaceHeightAt` ends, as `walkSurface` does, at a step up past the line:
      a roof overhead past an eave is no surface the walk stands on, and it was read as burial (probe 1: 200 against
      25; F2). A step up at the line itself is the vertical face behind the trough, whose top the surface goes on over.
      The walk cannot tell a roof overhead from a roof that runs into a vertical face, since a step up reads the same on
      both, so a roof running into a face ends the surface too.
    - AMENDED 2026-12-13 (BSA.D461), the audit's unconfirmed findings, confirmed on hand shells and measured against the
      corpus (none moves a golden or a layout of the sweep):
      - **An end in a roof stands clear** (F21): the surface stands at least `SHELL_TOLERANCE_CM` over the section on
        every line, less 1e-6 cm of round-off, which is decision 19's clearance. It read "over the section" alone, so an
        end inside the clearance passed on every line but the ridge's, where the end is placed at the clearance.
      - **Against a face, the section stands under the top of the face behind the trough** on every line where the walk
        finds a face (F4). A face-backed cricket read its back target at `CricketRidge.at` alone, so faces behind one
        trough of unequal tops along the band left the back strip over the lower. A line with no face behind the
        trough reads no face's top and refuses nothing.
    - AMENDED 2026-12-13 (BSA.D463), T-F14, confirmed on a hand shell (the island's edge 23 cm back over a 30 cm notch of a 600
      cm band, between its lines at 580 and 640: the section stood 1.9 cm over the roof there and the cricket was built):
      **at the back end the check also reads a line `COORD_EPS` either side of every place the island's edge behind
      steps** (`behindMarks`). The end line is one line within a stretch of constant depth, so a stretch narrower than the
      lines above is read at its own ends however short it is, and the crossings of an end are read at each such depth.
    - **The closed form holds where the section's highest point is the last to be buried,** which is where the roof
      in front rises to a ridge parallel to the trough, the target BSA.D432 names. It fails where the walk's peak is a
      hip crossing the band. Then the roof beside the ridge's line stands lower and the end face shows, and
      `buryDepth` buries such a section nowhere either. The end check finds it.
34. **A cricket's sloped faces are tagged Roof of its owner storey, and its back face, end face and band ends Cheek.**
    A cricket is not among `storeyPieces`, so it promotes no line and makes no Gable zone. AMENDED 2026-12-13
    (BSA.D424): the end face, and the owner storey.
    - AMENDED 2026-12-13 (BSA.D461): **decision 23's re-tag rule may give a cricket's back face the tag of the face it lies
      on.** A back face on an island wall line lies on the plane of that wall, whose own zone makes it Gable
      (`gableGenerating` reads the island's walls, a made wall's included), and where a wall of the storey above covers
      that line it is Internal: so a roof-backed cricket whose back end is the island's edge (`islandBehind`), and a band
      end at a tip on an island corner, carry the tag of the face they lie on, not Cheek (F10). Cheek is the rule where
      no face of the island's wall lies on the plane. The hand-off reports the Gable and Internal back face.
35. **Crickets are not editable in this app.** Each bound is a named entry of `CRICKET_BOUNDS`, as the rise limits
    are of `RISE_LIMIT_POLICIES`, so each maps to one grammar entry in the C++ port. AMENDED 2026-12-13 (BSA.D424):
    the names are `wallTop`, `sinkPitch`, `buried` and `noInverseRidge`. AMENDED 2026-12-13 (BSA.D433): no bound is
    searched, so none is named and `CRICKET_BOUNDS` is struck. The port's grammar entries are the target rule (decision
    30) and the three constants `CRICKET_TOP_MARGIN_CM`, `CRICKET_EMBED_CM` and `CRICKET_SINK_CM`.
    - **Crickets have an off switch (BSA.D431):** `BuildOptions.crickets`, a real build option, on by default
      (`DEFAULT_BUILD_OPTIONS`). Every build entry takes it: `buildShell`, `buildShellDetailed`, `unionShellStaged` and
      `unionStaged`. Off, the build places no cricket and returns stage 1's union, and `ShellBuild.cricketFree` is the
      shell itself. It is a build option, not a test hook: in a full UI the user may remove crickets (BSA.D423).
    - **The viewer has a `crickets` toggle**, on by default, which rebuilds the shown fixture with the option.
    - **A build with crickets off holds its troughs,** so it is checked against every standard invariant but decision
      76's: `invariantViolations` leaves the inverse-ridge line out for a build whose options turn crickets off.
    - **The robustness sweeps run with crickets off**, and each holds the 5 s per-test budget: every test of
      `tests/robustness.test.ts` that builds a generated layout. That is the reviewer's sweep, the pitch by
      storey-height grid, the random, courtyard, split-band and U-shape draws, the nudges, the pitch ends, the widened
      pitch sweep, the seeded reproducers and the fuzz. Each asserts every invariant but decision 76's, and asserts
      that its cricket-free shell holds an inverse ridge exactly when its layout is named in `CRICKET_SWEEP_CASES`, so
      that list cannot go stale. A case whose pinned defect was measured with crickets on, and reads otherwise with
      them off, is a finding for the lead, never a re-pin (BSA.D266).
    - **The dedicated cricket sweep runs with crickets on** (`tests/cricket-sweep.test.ts`): every layout named in
      `CRICKET_SWEEP_CASES` (`tests/robustness-fixtures.ts`), the layouts of those generators whose cricket-free shell
      holds an inverse ridge, each checked against every standard invariant, decision 76's included, and against
      BSA.D429 and BSA.D430 (decision 78). Over BSA.F142's 5,376 builds that is 1,675 layouts. It keeps BSA.D423's
      stress test.
    - **Every other test builds with crickets on**, the default: the cricket, trough, covered-storey, shell, golden and
      port tests, and every named-fixture test.
    - **The goldens are built with crickets on.** The golden set is the C++ port's oracle, and the port builds every
      cricket (§3).
71. **A roof against a Gable face standing above it is a junction like any other** (decision 26), its back side the
    Gable face, whichever storey the gable belongs to. REPLACED 2026-12-13 (BSA.D424): it read "a junction is also
    where a storey's roof meets a lower storey's Gable face standing above it ... the cricket there protects a gable,
    not a wall" (BSA.D380); decision 26 now finds it with every other trough.
72. **A cricket against a gable takes every cricket's shape** (decision 29): its own two rakes from the trough's tips
    to a ridge over its centre, under `wallTop` read on the gable's rakes. REPLACED 2026-12-13 (BSA.D424): it read
    "a cricket against a gable follows that gable", taking the gable's two rakes and an end plane rising from the far
    wall, with no `sinkPitch` or `sinkRidge` bound. On case #3 of `ColumnBesideTallGable` that copied case #1's level
    trough between the column's roof and the cricket (BSA.D422). REPLACED 2026-12-13 (BSA.D433): it read "under
    `wallTop` read on the gable's rakes". **A cricket against a gable stands its ridge under the gable's apex**
    (BSA.D430): over the apex's coordinate along the line where the apex lies inside the band (decision 29, AMENDED
    2026-12-13, BSA.D445: no rake it gives is upright),
    the margin under the lowest the shell's top stands over the embed strip behind the apex (decision 30), unless the
    front roof's target is lower. Its pitch is then the gable's own, less the sink, and BSA.D428's 22.5° clamp does not
    arise: draft 12's cricket takes 35.15° against its 35° gable.
    - **An apex off the trough's middle** moves the ridge under it, and the two rakes take unequal pitches. `Court13`
      and `U13`'s apex lies 31.8 cm from one tip and 41.5 cm from the other, so their rakes take 38.02° and 30.92°.
    - **An apex outside the band** cannot take the ridge, whose rakes must reach the trough's tips. Then the ridge
      stands over the band's middle and meets the gable face below its rake, a vertical face (BSA.D429). Over
      BSA.F142's builds, 13 of 22 gable crickets are of this kind, the trough seeing one rake of its gable.
    - **No trough of the corpus spans two apexes:** none of the 22 gable crickets has more than one Gable apex inside
      its band.
73. **No host holds a cricket.** The host of a wedge and the host of a cricket are both read without any cricket, of
    any storey, so a cricket never waits on a wedge or on another cricket, and every cricket of a build is made from
    its plans as cut and ended and its cricket-free shell alone. REPLACED 2026-12-13 (BSA.D424): it read "a cricket
    against a gable reads that gable as claimed, and a wedge's host leaves out the crickets that protect it".
    AMENDED 2026-12-13 (BSA.D433): a cricket reads no host at all. Its junction, its targets and its ends are read off
    the cricket-free shell, and its plan only places its piece.
74. **Every cricket keeps one set of rules, whatever its trough's two sides:** a roof against a Wall, a Gable, a Cheek
    or another roof. REPLACED 2026-12-13 (BSA.D424): it read "a cricket against a wall standing out of a roof keeps the
    rules of the crickets above unchanged". AMENDED 2026-12-13 (BSA.D433): the one set is decision 30's target rule,
    read on each side by what the shell's top does there; only a Gable face behind the trough moves the ridge, to its
    apex (decision 29).
75. **Test: `ColumnBesideTallGable`**, adopted from `examples/NarrowUpperStorey-draft.input (11).json`. It holds three
    layouts of one plan at y offsets of 0, 2000 and 4000.
    - **Case #1:** a 45° slab `[0,0,1000,1000]` with a 22.5° box on its left half.
    - **Case #2:** a two-storey column beside an 18° wing gabled against it.
    - **Case #3:** the slab split, its covered half stacked with the box into a column, beside a 45° wing gabled
      against it.

    **No layout holds an inverse ridge.** Its cricket-free shell has two junctions, and each carries one cricket:
    - Case #1: x = 323.223, y 323.223 to 676.777, z 573.223, where the slab's 45° W face rises through the box's 22.5°
      E face. A roof against a roof: its owner is storey 0, and it is buried in both faces.
    - Case #3: x = 500, y 4250 to 4750, z 500, where the column's 22.5° roof falls to its eave against the wing's W
      Gable face. Against a face: its owner is storey 1, and its back face lies `CRICKET_EMBED_CM` inside the gable.
    - Case #2 has no junction.
    - AMENDED 2026-12-13 (BSA.D433): case #1's ridge stands at y = 500, 0.1 cm under the box's ridge (603.55, its back
      peak), descending into the slab's W face at x = 353.46 in front; both rakes take 10.02°. Case #3's ridge stands
      under the gable's apex at y = 4500, but at 603.45, 0.1 cm under the column's ridge in front, 146.5 cm under the
      45° gable's apex at 750; both rakes take 22.68°. The apex rule yields to the roof's ridge there (decision 30).

    REPLACED 2026-12-13 (BSA.D424): it read "case #3's top surface, moved by −4000 in y, equals case #1's to 0.1 cm".
    The user withdrew that objective (BSA.D422): case #1 itself holds a level trough.
76. **The standard invariants hold no inverse ridge** (added 2026-12-13, BSA.D424). `invariantViolations` reports every
    `inverseRidges` of a build's shell as one violation line, naming its ends, its length and its faces' kinds and
    storeys, in every sweep and fixture test. It reads the output faces and edges, so it finds a trough whatever made
    it: a roof, a wedge or a cricket. It exempts only the build's own crickets' stubs (`cricketStubs` of its plans,
    decision 28). AMENDED 2026-12-13 (BSA.D425): it exempted every run no longer than `CRICKET_STUB_CM`, 11.44 cm.
    - Its positive control is the cricket-free shell (`ShellBuild.cricketFree`) of case #1 of `ColumnBesideTallGable`
      built alone: one inverse ridge at x = 323.223, 353.553 cm long, between Roof of storey 0 and Roof of storey 1.
    - Its negative control is a hipped box `[0,0,1000,600]` at 30°: its ridge is level, both faces fall away from it,
      and it has no inverse ridge.
77. **A point nothing drains from is named in `ShellReport.pointSinks` as a warning, and no geometry changes** (added
    2026-12-13, BSA.D425). The principle reads edges, so crickets can leave a point where water still collects.
    - A point sink is a level set of the built shell: one vertex, or a connected run of level edges at one height,
      a cricket's stubs included. From none of its vertices does any face run downhill: every face at them is a
      vertical face standing above it, or rises away from it, or runs level along the set. At least one face at it is
      a Roof.
    - A face that faces down, a vertical face hanging below the set, or a face falling away from it drains the set,
      so an eave, a ridge, a trough that drains off one end and a stub at a tip that drains are no point sink.
    - `pointSinks` lists one point per sink, its least vertex (x, then y, then z), snapped to the 1/1024 cm grid, in
      that order. It is a warning, as `swallowed` and `stranded` are; no test is red for it.
    - Its named case is `FrameOnPlate`: once the four troughs round its well take crickets, each corner of the well,
      where two crickets' stubs meet, is a point sink, so `pointSinks` names four points.
    - Its cure (a drain or a scupper) is deferred (§3).
78. **The cricket tests and the cricket sweep read BSA.D429 and BSA.D430 off the built shell** (`tests/cricket-ends.ts`,
    `cricketEnds`; added 2026-12-13, BSA.D433). Each reading is a violation line, so a test asserts there are none.
    - **No vertical face:** no upright face of a cricket's part stands in view with an area over 1e-4 cm². A face is
      upright where its normal's z is under `CRICKET_UPRIGHT`, AMENDED 2026-12-13 (BSA.D445): the 1e-3 the test held as
      its own constant, now the one the apex rule (decision 29) reads too.
    - **Each ridge end meets its target.** An end meets where an upright Wall, Gable or Cheek face of no cricket
      stands at its vertex. It meets where a Ridge or Hip edge of no cricket lies within 0.5 cm of it: the ridge
      stands the margin under that ridge, and ends that margin's run short of it. It also meets where it descends
      into a roof, every face at it a Roof, which BSA.D430 allows. Any other end is loose.
    - **No ridge stands above a roof's ridge:** no cricket's ridge stands higher than the top of any Roof face of
      its trough in the cricket-free shell, by more than 0.05 cm.
    - **A gable cricket attaches to its apex:** where the ridge stands under an apex (decision 29) and the back target
      set it, its back end lies within 1 cm of that apex. AMENDED 2026-12-13 (BSA.D445): "the back target set it" reads
      as the apex standing over the ridge by no more than `APEX_SET_BELOW_CM` (`CRICKET_TOP_MARGIN_CM` plus
      `CRICKET_EMBED_CM` times the tangent of the steepest roof the app builds, 75°: 1.97 cm), the fall of the steepest
      roof over the embed strip behind the apex. A ridge further under yields to a lower front target (decision 30) and
      attaches to no apex. "Upright" in the first bullet is `CRICKET_UPRIGHT`: a face whose normal's z is under it.
    - The reading of a ridge end as meeting where it descends into a roof is this spec's reading of BSA.D429 beside
      BSA.D430 (BSA.D433). Where the user's two targets stand at different heights, as on draft 12, a level ridge
      cannot meet both, and BSA.D430 names the descent as allowed.

**Order**

36. **The order of the build.** Each storey's plan (plate Rings, roof Building, clipped claims, solve) is made on its
    own. Drops are then decided from the bottom up. Then, from the top storey down, each storey takes its cuts and its
    wedges' ends, so every host and stack a storey reads is final. The parts then go through the union, which gives
    the cricket-free shell. Its inverse ridges are the junctions (decision 26); each storey takes the crickets it owns,
    and every part goes through the union again. The stranded check runs after the last union.
    - A build whose cricket-free shell has no inverse ridge is that shell, unioned once.
    - A build whose `BuildOptions.crickets` is off is its first union: it reads no junction and places no cricket
      (decision 35; AMENDED 2026-12-13, BSA.D433).
    - The second union adds the crickets' parts alone: every other part, and every plan, is the first union's.
    - A throw in the first union is the build's throw.
    - AMENDED 2026-12-13 (BSA.D424): it read "each storey takes its cuts, its wedges' ends and its crickets ... the
      parts then go through the one union". A junction is read off a built shell, so the crickets wait on a first
      union.
    - AMENDED 2026-12-13 (BSA.D461): **the second union is read and, where a cricket holds a defect, built again**
      (decision 32's backstop guard), from fresh raw parts without the refused crickets. **The shell the junctions are
      read from is the shell the build is made of:** faces and Edges with the faces' loops reduced to the Edges'
      endpoints (`facesAndEdgesOf`), whichever entry the build takes. `buildShellFromUnion` is given the cricket-free
      shell explicitly, and refuses a union that holds crickets without it (F8, F9).
    - AMENDED 2026-12-13 (BSA.D463), S-F3, confirmed by a build that refused every cricket (24 faces and 20 plane clusters
      in the tag table of the first union, 31 and 26 after): **the second union is built from fresh raw parts on a tag
      table of its own**, the storeys' parts again and then the crickets', on every pass, so the first union's tag table
      never holds a cricket's plane, and the identity keys of the union a build that refuses every cricket returns
      are its first union's alone.

**Tests**, each a fixture in `apps/building-shell/src/fixture.ts`:

37. **The stack.** A 1000 cm square gabled W and E at 45° builds identical face lists in three forms: as one Ring
    over three storeys, as three stacked Rings, and as a one-storey Ring under a two-storey Ring. In each, every end
    wall carries exactly one Gable identity, the top storey's.
38. **The split wing.** A two-storey Ring with a one-storey wing beside it builds the same shell as the same building
    with the two-storey Ring split into two stacked Rings.
39. **`TowerThroughPlate`**, adopted from `examples/NarrowUpperStorey-draft.input (6).json`, with the tower's
    storey count k a parameter of the test. The Rings are:
    - Ring 0: `[0,0,2000,2000]`, storeys 0 to 2, S and N at 60°, E and W at 22.5°;
    - Ring 1: `[1500,1500,3500,3500]`, storey 0, at 45°;
    - Ring 2, the tower: `[1600,1600,2200,2200]`, storeys 0 to k − 1, at 22.5°.

    The test runs k from 1 to 6:
    - **k = 3:** the tower and Ring 0 both end on storey 2 and share its solve, as today. The user ruled that shape
      correct.
    - **Every other k:** outside Ring 2's plan and its crickets' plan rectangles, the top surface over Ring 0 equals
      Ring 0 built alone, to 0.1 cm.
40. **`TowerThroughPlateShallow`**, adopted from `examples/NarrowUpperStorey-draft.input (7).json`.
    - It is `TowerThroughPlate` at k = 4, with Ring 1 over storeys 0 and 1 and the tower at 15.5°.
    - Outside Ring 1's and Ring 2's plans and their crickets' plan rectangles, the top surface over Ring 0 equals Ring 0
      built alone, to 0.1 cm.
    - So the 15.5° plane that today spreads from the tower's N wall down to y = 706 is gone.
41. **`TowerInRoof`**, adopted from `examples/NarrowUpperStorey-draft.input (8).json`. The Rings are:
    - Ring 0, as in `TowerThroughPlate`;
    - Ring 1: `[1500,1500,3500,3500]`, storeys 0 and 1, at 22.5°;
    - Ring 2: `[1600,1600,2200,2200]`, storeys 0 and 1, at 18.5°;
    - Ring 3: `[500,1950,1000,3000]`, storeys 0 to 3, at 45°, standing in Ring 0's roof.

    The junction on Ring 3's S wall:
    - its anchors are at (500, 1950) and (1000, 1950), 86.6 cm above Ring 0's plate;
    - its ridge is `CRICKET_TOP_MARGIN_CM` below 1000 cm;
    - no part of it is horizontal.
42. **The front block.** Storey 0 is `[0,0,1000,1000]`, hipped at 30° with S claimed gable; storey 1 is
    `[0,0,1000,400]`, hipped at 30°.
    - No Gable face of storey 0 survives.
    - One cricket stands on storey 1's N wall, anchored at (400, 400) and (600, 400), 230.9 cm above storey 0's plate.
    - Its pitch comes from the `wallTop` bound: about 10.8° less the margin. AMENDED 2026-12-13 (BSA.D433): its ridge
      is set by the back target, storey 1's wall top at 500, and stands at 499.9, under the front target, storey 0's
      roof peaking at 538.68. Its pitch is atan((19.0 + 1) / 100) = 11.29°, BSA.F142's literal reading.
43. **The strip.** Storey 0 is `[0,0,1000,1000]` at 45°, storey 1 is `[50,0,1000,1000]` at 22.5°. Storey 1's island
    cuts, and no part of storey 0's roof stands above storey 1's roof.
44. **The long block.** Storey 0 is `[0,0,2000,1000]` at 45°; a one-storey tower `[700,200,1300,800]` at 45° stands
    on it.
    - The tower cuts nothing: the lower ridge meets its W and E walls at 500 cm, above their 250 cm tops.
    - `stranded` is empty.
    - The lower ridge sinks into the tower's slopes at x = 950 and x = 1050.
45. **The frame.** Storey 0 is `[0,0,1000,1000]` at 45°, under the four frame Rings at 30°. Storey 0 keeps its roof,
    and the well shows its four 45° faces.
46. **The swallowed tower.** Storey 0 is `[0,0,1000,1000]` at 45°, with a one-storey tower `[350,350,650,650]` at 45°
    on it. The tower's island is named in `swallowed` and builds no roof part.
47. **The long-wall gables.** `[0,0,1000,600]` at 45°, gabled on both 1000 cm walls, keeps one continuous ridge at
    500 cm.

**Predictions over the golden set and the fixture roster**, each measured before and after:

48. **Every difference in a re-exported golden fixture is attributed, by fixture, to one prediction of this group.**
    A difference no prediction explains is recorded as a finding and is not re-exported until it is ruled on.
49. **No fixture gains a Cheek, an Unclassified Edge, a surviving Internal face or a tuck, or changes genus.**
50. **Stable: a single-storey fixture keeps every face identity and its plane, every face's area within 1 cm², every
    Edge kind's total length within 0.1 cm.** A wedge that `buryDepth` now ends early changes only
    hidden geometry.
    - A rise with no limit slope rises above its own storey's hip roof the whole way, as BSA.D232's 75° case does, and
      keeps its far-wall gable.
    - Or it re-emerges inside the far gable whose replaced slope left it without a limit.
51. **Stable: a fixture's top storey keeps every Roof and Gable identity it builds.** Its areas may grow where a lower
    storey's part that stood above it is now cut.
52. **A visible change from a wedge ending early is a finding, not a prediction.** No fixture is known to have one; a
    rise using the `whole` or `split` facing strategy, or facing a partial far gable, is where one would show.
53. **Stable: a rise on a storey with no storey above keeps its band, pitch, limit plane and caps** (its `RisePiece`
    is equal field by field). AMENDED 2026-12-13 (BSA.D453): **its `farDist` may shorten where decision 17 ends the
    rise in its own storey's hip roof;** every other field is equal. The parenthesis is false of `farDist` on nine
    top-storey rises (`ThreeRingConflict` and its file-reversed twin, `MidWallRise`, `RiseBeforeTStem`, `FlushTSwapped`,
    `AdjacentRises`, `CourtyardRiseFacingWing`, `FlatTopRise`, `RiseFacingRiseWall`, `RiseBeforeTStemBarRisen`).
54. **Changed: no output Gable face of storey n lies on a stretch of wall top that storey n + 1 covers.** So no end
    wall of a stacked gabled Ring carries more than one Gable identity.
55. **Changed: no output face from storey n's roof parts lies inside an island that cuts storey n**, deeper than
    `CUTTER_INSET_CM` from its outline.
56. ~~**Changed: no horizontal Roof face of storey n stands at storey n + 1's plate.** That flat top was the wall-top
    cap's signature; each rise it capped now sinks into storey n + 1 or rides over its roof.~~ STRUCK 2026-12-13
    (BSA.D400), with decision 20: the cap stays, so its flat top may stand where it binds.
57. **Changed: no fixture's shell holds an inverse ridge** (decision 76): no level output edge has both its faces
    falling toward it, whatever its faces' kinds and storeys, but within a cricket's own stub. REPLACED 2026-12-13
    (BSA.D424): it read "no horizontal output edge joins a Roof face of storey n, falling toward the wall, to a Wall
    face of a storey above n", with junctions whose bounds allowed no positive pitch, and the stub at each anchor, as
    exceptions (BSA.D420). It missed every trough of a roof against a roof, and under the principle no trough is
    exempt. AMENDED 2026-12-13 (BSA.D425): the stub is each cricket's own, not `CRICKET_STUB_CM`.
58. **`ShellReport.swallowed` names an upper storey only where its plate lies wholly under a lower roof that builds no
    gable on a wall top the upper storey covers** (AMENDED 2026-12-12, BSA.D372).
    - The `NarrowUpperStorey` family at 60° (`NarrowUpperStorey`, `NarrowUpperStoreyGabled` and the four `Port`
      fixtures), swallowed today, now emerges. Its lower S gable would rise through the upper storey, so it is clipped
      off the wall top the upper storey covers, and the lower roof there is a hip slope.
    - `TallerUpper`, at 30°, keeps its whole gable below the upper storey's walls (AMENDED 2026-12-12, BSA.D375).
    - `swallowed` is empty on the golden set; test 46 is its case.
    - AMENDED 2026-12-13 (BSA.D453): "swallowed today" is false of `PortPokeOut250` and `PortPokeOut300` at the branch's
      base, `afe94a6`: each built a storey-1 roof there, split by the lower gable. The prediction holds as the head's
      property: the family emerges, its covered gable clipped.
59. **`ShellReport.stranded` is empty on every fixture.** Any piece it names is a case the all-or-nothing cut misses,
    recorded as a finding.
67. **Stable: a multi-storey fixture whose visible shell keeps every face identity, plane and area within 1 cm²,
    every Edge kind's length within 0.1 cm may change only its raw parts and hidden faces** (added
    2026-12-12, BSA.D372).
68. **Changed: a storey whose plate Rings are fewer than the Rings standing on it changes shape over its plate Rings'
    plan, and nowhere else** (added 2026-12-12, BSA.D372). The `Court` fixtures are of this class.

**Locality**

60. **No Ring's storey count, pitch or gable/hip setting may create a non-local feature.** A non-local feature is one
    that appears discontiguous with the Ring that causes it.
61. **A feature's cause** is:
    - for a face, the Ring whose side generates the face's plane;
    - for a cricket, the Ring whose wall it protects (AMENDED 2026-12-13, BSA.D424: the Rings whose sides generate
      its trough's two faces, since a cricket between two roofs protects no wall);
    - for a covered rise, the Ring whose side claims its band.
62. **A feature is local when it stands over the plate island of its cause, or touches its cause's wall in plan.**
    Contiguity alone does not decide it: a face from one Ring's wall can stand over another Ring's plate and touch its
    cause only along a sliver.
63. **Plate Rings that share one plate island are one cause.** A pitch or form on one may reshape the other's slopes
    across the island, as Ring 0 and the tower do in `TowerThroughPlate` at k = 3.
64. **Every output Roof face of storey n, crickets' faces excepted, is generated by a wall of a plate Ring of the
    plate island it stands over.** A Ring passing through storey n, or standing on another storey, generates no
    slope of storey n's roof.
65. **Every output face of storey n's roof parts is connected to that storey's eaves or to a Wall face of that
    storey** through faces of the same storey's roof parts. So nothing reappears detached beyond an upper storey, or
    beyond its own storey's ridge. AMENDED 2026-12-13 (BSA.D453): **or to a Roof face of a storey above it, at a
    valley, over its own plate island.** `FrameOnPlate`, test 45's fixture, contradicted the text above: storey 0's roof
    rises through the frame's well and meets storey 1's roof only at valleys and crickets. A piece reappearing detached
    beyond an upper storey touches only that storey's walls, so the decision still catches it.
66. **The perturbation test on `TowerThroughPlate` at k = 4.** One Ring is varied at a time, in each of:
    - the tower's storey count over 4, 5 and 6;
    - the tower's pitch over 15.5°, 22.5° and 45°;
    - the tower's sides between hip and gable;
    - Ring 1's storey count over 1 and 2;
    - Ring 1's pitch over 22.5° and 45°.

    In every variant, the top surface over Ring 0, outside the varied Ring's plan and its crickets' plan rectangles,
    equals Ring 0 built alone, to 0.1 cm. AMENDED 2026-12-13 (BSA.D453): **outside the varied Ring's plan and every
    cricket's plan rectangle in the build.** A cricket is a local feature of the Rings that cause its trough (decision
    61). The unvaried tower's own W-wall cricket stands west of Ring 1's plan in every Ring 1 variant, so the text
    above made those variants red for a feature Ring 1 does not cause.

## 3. Deferred

- **Authored sections.** Rings ending on the same storey still share a solve, so the church of the covered-storeys
  findings stays wrong (800 cm over the nave against 550). That needs the user's authored sections.
- **A cut for an island its roof meets partly above and partly below the stack's top.** The connectivity rule is
  exact there. The stranded warning reports what all-or-nothing misses.
- **Unequal cricket pitches.** The piece machinery already builds unequal rakes; the input carries one pitch.
  AMENDED 2026-12-13 (BSA.D433): a cricket under an off-centre apex now has unequal rakes, derived (decision 29); an
  authored pitch stays deferred, to the port's UI.
- **A cricket for a trough whose roof in front peaks at a hip crossing the band** (added 2026-12-13, BSA.D433). The
  end check refuses it (decision 33), and its trough stays, red under the cricket residuals issue. Its cure needs
  the target read across the band, not on the ridge's line alone.
- **A cricket across two islands of one storey** (added 2026-12-13, BSA.D433), whose back roof lies on another island
  of its owner's roof, as in `GapAligned1` and `GapAligned3`. One piece is trimmed to one island, so the end check
  refuses it and its trough stays red. Its cure is two pieces, one per island, at one ridge, and is unmeasured.
- **Curing a point sink** (added 2026-12-13, BSA.D424; AMENDED 2026-12-13, BSA.D425). Where a roof's troughs close on
  themselves, as round `FrameOnPlate`'s well, each side takes a cricket, so no level edge is left, but each corner
  where two crickets' tips meet is a point no surface drains from. Decision 77 names each in `ShellReport.pointSinks`;
  a drain or scupper that cures one is deferred out of this arc (BSA.D425).
- **In the C++ port:**
  - every rule of this spec is grammar data;
  - a cricket is mandatory, placed after the roof solve, and its pitch is editable through a UI affordance;
  - `input@1` then needs a cricket record (junction and pitch), and until it has one a game case with an edited
    cricket does not replay byte for byte here, as the rises' replay gap (BSA.F74) is recorded.
- **Fused contact between a wedge and an overhanging floor** (BSA.F71) is unchanged.

## 4. Retirement

- **`wallTopCap`** in `apps/building-shell/src/rise.ts` and its `RISE_CAPS` entry are deleted.
- **Cricket placement by bounds** (added 2026-12-13, BSA.D433), in `apps/building-shell/src/cricket.ts`: `CricketBound`,
  `CRICKET_BOUND_NAMES`, `CricketBoundName`, `CRICKET_BOUNDS`, and the bounds' helpers (`wallTopBound`,
  `sinkPitchBound`, `buriedBound`, `noInverseRidgeBound`, `pitchOf`, `steepestHolding`, `probeSite`, `endedAt`,
  `meetsValley`, `stackTop`, `outlinePlanes`, `sunkPlanes`). `OwnRoof`'s `'roof'` member in `wedge-host.ts` and
  `buryDepth`'s `ownRoof` parameter go with them, since only a cricket read them.
- **`vitest.config.ts`'s `testTimeout` of 120 s** (added 2026-12-13, BSA.D433) is struck back to Vitest's 5 s. It was
  raised for the bisection, and the closed form's slowest build is under a second.
- **Amended in place when this spec completes, each citing it:**
  - prototype decisions 2 and 4: the plan for wall prisms is the union, the roof is over plate Rings, and no storey
    is roofed as if it were the top;
  - gable rise decision 12: the wall-top cap is struck;
  - BSA.D204's wall-top cap default.
- **The covered-storeys findings** (`building-shell-covered-storeys-and-sections-findings.md`):
  - its "Raised and not yet ruled" items on the roof drop and the swallowing setback are marked ruled here;
  - `experiments/covered-storeys-and-sections/roof-drop.patch` is superseded.
