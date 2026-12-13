---
title: "Building Shell: Covered-Storey Roofs — Fixed Design Decisions"
type: decision-spec
area: building-shell
status: approved
date: 2026-12-12
depends_on: ["./building-shell-prototype-decisions.md", "./building-shell-gable-rise-proposal.md"]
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

**`apps/building-shell/src/cricket.ts`** (new; AMENDED 2026-12-13, BSA.D424): crickets.

```ts
import type {Piece} from './roof/algoB.ts';
import type {HeightPlane} from './roof/model.ts';
import type {LineId} from './ring-forms.ts';
import type {BuildingShell} from './shell.ts';
import type {StoreyPlan} from './storey.ts';
import type {Stub} from './trough.ts';

/** A junction's back side: a roof falling toward the trough, or a vertical face standing over it, its top along the line the lowest of `top`. */
export type JunctionBack = {kind: 'roof'} | {kind: 'face'; top: HeightPlane[]};  // a Wall's top: one level plane; a Gable's: its two rakes

/** An inverse ridge of the cricket-free shell, read onto the plan of its owner storey (decisions 26 and 33). */
export interface Junction {
  line: LineId;            // the trough's line, facing from its back side into its front side, which is a roof
  lo: number; hi: number;  // the tips, along the line                     was: the anchors
  z: number;               // the trough's height above the owner's plate   was: loZ, hiZ
  back: JunctionBack;      //                                               was: wallTop, the protected wall's lowest top
}

/** One upper bound on a cricket's pitch, in degrees; 90 where it does not apply. */
export type CricketBound = (plan: StoreyPlan, j: Junction, above: readonly StoreyPlan[]) => number;  // was: (plan, j) => number | undefined
export const CRICKET_BOUND_NAMES = ['wallTop', 'sinkPitch', 'buried', 'noInverseRidge'] as const;     // was: [..., 'sinkRidge']
export type CricketBoundName = typeof CRICKET_BOUND_NAMES[number];
export const CRICKET_BOUNDS: Readonly<Record<CricketBoundName, CricketBound>>;

export const CRICKET_TOP_MARGIN_CM: number;  // the ridge's clearance under a face's top, and the burial bound's raise: 0.1
export const CRICKET_EMBED_CM: number;       // the back face's depth inside a face it stands against: 0.5
export const CRICKET_SINK_CM: number;        // how far under a tip the rakes start: 1
// CRICKET_STUB_CM is struck (BSA.D425): the exempt length is each cricket's own stub, `cricketStubs`

/** Both stubs of every cricket of `plans` (BSA.D425): what `inverseRidges` exempts on a built shell. */
export function cricketStubs(plans: readonly StoreyPlan[]): Stub[];

export interface CricketPiece { junction: Junction; deg: number; bound: CricketBoundName; piece: Piece }  // bound: no longer optional

/** The junctions storey `n` owns (decision 33): the inverse ridges of the cricket-free shell, read onto `plans`, every storey's as cut and ended. */
export function storeyJunctions(shell: Pick<BuildingShell, 'faces' | 'edges'>, plans: readonly StoreyPlan[], n: number): Junction[];
/** One cricket per junction, ended at its `buryDepth`; `above` is the storeys over `plan`, lowest first, each as cut and ended. */
export function cricketPieces(plan: StoreyPlan, junctions: readonly Junction[], above: readonly StoreyPlan[]): CricketPiece[];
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
    1 cm sink BSA.D420 adopted.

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
    band-wide and parallel to its wall, lies inside its host. Wedges are algorithm B's gable pieces, rises and
    crickets. Its `Piece.farDist` is the lesser of that depth and its far wall's, so the ending is one vertical cut.
18. **A wedge's host** is its storey's own hip roof and every part of every storey above, as finally built. A wedge
    is never buried in another wedge of its own storey. AMENDED 2026-12-13 (BSA.D420): a cricket's host is its
    storey's roof as cut, with its wedges ended, plus every part of every storey above; the rule above holds for gable
    pieces and rises. AMENDED 2026-12-13 (BSA.D424): a cricket's storey is its owner (decision 33), and no host, a
    wedge's or a cricket's, holds a cricket (decision 73).
19. **A section is inside the host where every point lies at least `SHELL_TOLERANCE_CM` inside it** (AMENDED
    2026-12-13, BSA.D396; it read "inside it or within `SHELL_TOLERANCE_CM` of its surface", which BSA.F132 measured
    ending almost every wedge a hair short of a coplanar run). A grazing or coplanar run is no burial, so such a wedge
    runs on hidden. A wedge buried at a step ends `SHELL_TOLERANCE_CM` past its burial depth, so its end face lies
    inside the host.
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
31. **A cricket's ridge may stand above storey n + 1's plate** where the stack stands higher.
32. **A junction whose bounds allow no positive pitch builds no cricket, and keeps its trough.** The standard
    invariant (decision 76) then names it, and every test whose fixture holds one is red under an issue note.
    `wallTop` always allows a positive pitch, since the rakes start `CRICKET_SINK_CM` under a face whose top stands at
    or above the trough. No junction where no positive pitch is buried was found in BSA.F141's set, where every one of
    1,615 crickets was placed. AMENDED 2026-12-13 (BSA.D424): it exempted such a junction from prediction 57; under the
    principle no trough is exempt.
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
34. **A cricket's sloped faces are tagged Roof of its owner storey, and its back face, end face and band ends Cheek.**
    A cricket is not among `storeyPieces`, so it promotes no line and makes no Gable zone. AMENDED 2026-12-13
    (BSA.D424): the end face, and the owner storey.
35. **Crickets are not editable in this app.** Each bound is a named entry of `CRICKET_BOUNDS`, as the rise limits
    are of `RISE_LIMIT_POLICIES`, so each maps to one grammar entry in the C++ port. AMENDED 2026-12-13 (BSA.D424):
    the names are `wallTop`, `sinkPitch`, `buried` and `noInverseRidge`.
71. **A roof against a Gable face standing above it is a junction like any other** (decision 26), its back side the
    Gable face, whichever storey the gable belongs to. REPLACED 2026-12-13 (BSA.D424): it read "a junction is also
    where a storey's roof meets a lower storey's Gable face standing above it ... the cricket there protects a gable,
    not a wall" (BSA.D380); decision 26 now finds it with every other trough.
72. **A cricket against a gable takes every cricket's shape** (decision 29): its own two rakes from the trough's tips
    to a ridge over its centre, under `wallTop` read on the gable's rakes. REPLACED 2026-12-13 (BSA.D424): it read
    "a cricket against a gable follows that gable", taking the gable's two rakes and an end plane rising from the far
    wall, with no `sinkPitch` or `sinkRidge` bound. On case #3 of `ColumnBesideTallGable` that copied case #1's level
    trough between the column's roof and the cricket (BSA.D422).
73. **No host holds a cricket.** The host of a wedge and the host of a cricket are both read without any cricket, of
    any storey, so a cricket never waits on a wedge or on another cricket, and every cricket of a build is made from
    its plans as cut and ended and its cricket-free shell alone. REPLACED 2026-12-13 (BSA.D424): it read "a cricket
    against a gable reads that gable as claimed, and a wedge's host leaves out the crickets that protect it".
74. **Every cricket keeps one set of rules, whatever its trough's two sides:** a roof against a Wall, a Gable, a Cheek
    or another roof. REPLACED 2026-12-13 (BSA.D424): it read "a cricket against a wall standing out of a roof keeps the
    rules of the crickets above unchanged".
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

**Order**

36. **The order of the build.** Each storey's plan (plate Rings, roof Building, clipped claims, solve) is made on its
    own. Drops are then decided from the bottom up. Then, from the top storey down, each storey takes its cuts and its
    wedges' ends, so every host and stack a storey reads is final. The parts then go through the union, which gives
    the cricket-free shell. Its inverse ridges are the junctions (decision 26); each storey takes the crickets it owns,
    and every part goes through the union again. The stranded check runs after the last union.
    - A build whose cricket-free shell has no inverse ridge is that shell, unioned once.
    - The second union adds the crickets' parts alone: every other part, and every plan, is the first union's.
    - A throw in the first union is the build's throw.
    - AMENDED 2026-12-13 (BSA.D424): it read "each storey takes its cuts, its wedges' ends and its crickets ... the
      parts then go through the one union". A junction is read off a built shell, so the crickets wait on a first
      union.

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
    - Its pitch comes from the `wallTop` bound: about 10.8° less the margin.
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
    is equal field by field).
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
    beyond its own storey's ridge.
66. **The perturbation test on `TowerThroughPlate` at k = 4.** One Ring is varied at a time, in each of:
    - the tower's storey count over 4, 5 and 6;
    - the tower's pitch over 15.5°, 22.5° and 45°;
    - the tower's sides between hip and gable;
    - Ring 1's storey count over 1 and 2;
    - Ring 1's pitch over 22.5° and 45°.

    In every variant, the top surface over Ring 0, outside the varied Ring's plan and its crickets' plan rectangles,
    equals Ring 0 built alone, to 0.1 cm.

## 3. Deferred

- **Authored sections.** Rings ending on the same storey still share a solve, so the church of the covered-storeys
  findings stays wrong (800 cm over the nave against 550). That needs the user's authored sections.
- **A cut for an island its roof meets partly above and partly below the stack's top.** The connectivity rule is
  exact there. The stranded warning reports what all-or-nothing misses.
- **Unequal cricket pitches.** The piece machinery already builds unequal rakes; the input carries one pitch.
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
- **Amended in place when this spec completes, each citing it:**
  - prototype decisions 2 and 4: the plan for wall prisms is the union, the roof is over plate Rings, and no storey
    is roofed as if it were the top;
  - gable rise decision 12: the wall-top cap is struck;
  - BSA.D204's wall-top cap default.
- **The covered-storeys findings** (`building-shell-covered-storeys-and-sections-findings.md`):
  - its "Raised and not yet ruled" items on the roof drop and the swallowing setback are marked ruled here;
  - `experiments/covered-storeys-and-sections/roof-drop.patch` is superseded.
