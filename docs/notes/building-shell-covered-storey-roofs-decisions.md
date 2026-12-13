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
- crickets keep every roof-to-wall junction draining.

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

**`apps/building-shell/src/cricket.ts`** (new): crickets.

```ts
import type {Piece} from './roof/algoB.ts';
import type {LineId} from './ring-forms.ts';
import type {ShellFixture} from './fixture.ts';
import type {StoreyPlan} from './storey.ts';

/** A straight stretch where a storey's roof meets a wall standing out of it and falls toward that wall. */
export interface Junction {
  line: LineId;              // the protected wall's line, facing out of the wall into the roof
  lo: number; hi: number;    // the anchors, along the line
  loZ: number; hiZ: number;  // the roof's height above the plate at each anchor
  wallTop: number;           // the protected wall's lowest top over [lo, hi], above the plate
}

/** One upper bound on a cricket's pitch, in degrees; undefined where it does not bind. */
export type CricketBound = (plan: StoreyPlan, j: Junction) => number | undefined;
export const CRICKET_BOUND_NAMES = ['wallTop', 'sinkPitch', 'sinkRidge'] as const;
export type CricketBoundName = typeof CRICKET_BOUND_NAMES[number];
export const CRICKET_BOUNDS: Readonly<Record<CricketBoundName, CricketBound>>;

export const CRICKET_TOP_MARGIN_CM: number;  // the ridge's clearance below the wall top; measured
export const CRICKET_EMBED_CM: number;       // the back face's depth inside the protected wall

export interface CricketPiece { junction: Junction; deg: number; bound: CricketBoundName; piece: Piece }
export function storeyJunctions(f: ShellFixture, plan: StoreyPlan): Junction[];
export function cricketPieces(f: ShellFixture, plan: StoreyPlan, above: readonly StoreyPlan[]): CricketPiece[];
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
    2026-12-12, BSA.D377).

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
    pieces and rises.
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

26. **A junction** (`storeyJunctions`) is a maximal straight stretch of an outline wall of an island of storey
    n + 1's plan, facing out of the island. Along it, storey n's roof as cut meets the wall below `stackTopAt`, and a
    roof face falls toward the wall: its downhill direction points into the wall.
27. **One cricket stands on each junction**, wherever the junction lies: inside storey n's roof or along an abutment
    at its plate.
28. **A cricket's anchors are the junction's ends**, at the roof's height there. That is the wall's vertical edge,
    the end of the roof surface, or where the roof stops falling toward the wall, whichever comes first. So no
    horizontal stretch of junction is left outside the cricket. AMENDED 2026-12-13 (BSA.D420): the rakes start
    `CRICKET_SINK_CM` (1 cm) under each anchor, since exact anchors graze the face beside them at every depth
    (BSA.F141); a horizontal stub of `CRICKET_SINK_CM` / tan(pitch) stays at each anchor.
29. **A cricket's two rakes take one pitch.** Its ridge stands where they meet, off-centre when the anchors' heights
    differ.
30. **A cricket's pitch is the least of its `CRICKET_BOUNDS`:**
    - `wallTop`: the whole back face, ridge included, stays `CRICKET_TOP_MARGIN_CM` below `stackTopAt`;
    - `sinkPitch`: no steeper than the lowest pitch among the roof faces it sinks into (AMENDED 2026-12-13, BSA.D420:
      the faces along the junction and the face beside each anchor);
    - ~~`sinkRidge`: the ridge no higher than the highest point of the roof surface it sinks into.~~ REPLACED
      2026-12-13 (BSA.D420) by `buried`: the steepest pitch at which `buryDepth` still buries the cricket with its
      ridge raised `CRICKET_TOP_MARGIN_CM`. `sinkRidge` set the pitch at the burial threshold, the zero-width burial
      decision 19 refuses (BSA.F141).
31. **A cricket's ridge may stand above storey n + 1's plate** where the stack stands higher.
32. **A junction whose bounds allow no positive pitch builds no cricket.** That roof meets its wall above the wall's
    top, which the covered-storeys ruling 3 governs. AMENDED 2026-12-13 (BSA.D420): so does a junction where no
    positive pitch is buried; a bound never reads as absent.
33. **A cricket is built by `gablePiece` as a `Piece`** on a made wall (`NO_WALL`, as a covered rise's is), on the
    junction's line moved `CRICKET_EMBED_CM` into the stack. Its rakes are the planes z = anchor height +
    tan(pitch) × distance along the line from that anchor, keyed into the storey's Building as gable rise decision 9
    keys a rise's.
34. **A cricket's sloped faces are tagged Roof, and its back face and band ends Cheek.** A cricket is not among
    `storeyPieces`, so it promotes no line and makes no Gable zone.
35. **Crickets are not editable in this app.** Each bound is a named entry of `CRICKET_BOUNDS`, as the rise limits
    are of `RISE_LIMIT_POLICIES`, so each maps to one grammar entry in the C++ port.
71. **A junction is also where a storey's roof meets a lower storey's Gable face standing above it, the roof falling
    toward the face** (added 2026-12-12, BSA.D380). The cricket that stands there protects a gable, not a wall.
72. **A cricket against a gable follows that gable.**
    - Its rakes are the gable's two rake planes.
    - It has an end plane at the rakes' pitch, the shallower where they differ, rising from the far wall of the roof it
      stands on (the wall facing back across its band, as `farWall` finds it).
    - It ends at its `buryDepth`.
    - `CRICKET_BOUNDS`' `sinkPitch` and `sinkRidge` do not bound it, since its end plane buries it.
    - The anchors are where the gable face emerges from the roof below it.
73. **A cricket against a gable reads that gable as claimed, from its storey's plan.** A wedge's host leaves out the
    crickets that protect it, so neither waits on the other in the build's order.
74. **A cricket against a wall standing out of a roof keeps the rules of the crickets above unchanged.**
75. **Test: `ColumnBesideTallGable`**, adopted from `examples/NarrowUpperStorey-draft.input (11).json`. It holds three
    layouts of one plan at y offsets of 0, 2000 and 4000.
    - **Case #1:** a 45° slab `[0,0,1000,1000]` with a 22.5° box on its left half.
    - **Case #2:** a two-storey column beside an 18° wing gabled against it.
    - **Case #3:** the slab split, its covered half stacked with the box into a column, beside a 45° wing gabled
      against it.

    Case #3's top surface, moved by −4000 in y, equals case #1's to 0.1 cm everywhere over `[0,0,1000,1000]`.

**Order**

36. **The order of the build.** Each storey's plan (plate Rings, roof Building, clipped claims, solve) is made on its
    own. Drops are then decided from the bottom up. Then, from the top storey down, each storey takes its cuts, its
    wedges' ends and its crickets, so every host and stack a storey reads is final. The parts then go through the one
    union, and the stranded check runs after it.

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
57. **Changed: no horizontal output edge joins a Roof face of storey n, falling toward the wall, to a Wall face of a
    storey above n.** The exception is a junction whose bounds allow no positive cricket pitch, each named per
    fixture. AMENDED 2026-12-13 (BSA.D420): also a junction where no positive pitch is buried, and the stub of
    decision 28 at each anchor.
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
    - for a cricket, the Ring whose wall it protects;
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
