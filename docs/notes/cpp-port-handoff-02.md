---
title: "C++ port handoff 2: holes in the skeleton, and the building shell since adf5dac"
type: technical-reference
area: straight-skeleton
status: active
date: 2026-11-19
---

# C++ port handoff 2: holes in the skeleton, and the building shell since `adf5dac`

## 0. Scope and how to read

**Who this is for.** Two port arcs in the Piste Perfect project, which read this repository at a named commit through
`git show`:

- **The skeleton port**, `Source/PistePerfect/{Public,Private}/Geometry/Skeleton/`. Its vendored reference README
  (`Notes/technical-reference/proc-geo-ts/README.md`) states that the port **conforms to `f7b6091`** (2026-09-27), from
  the first handoff, [cpp-port-handoff.md](./cpp-port-handoff.md), now archived.
- **The building-shell port**, whose specs (`Notes/buildables/building-shell-*-decisions.md`) read the prototype **at
  `adf5dac`** (2026-11-08), one commit after port-ready was declared at `f1d91fb` (BSA.D167). Four later rule changes
  reached it by message, as context and not as code, the last at `888c556` (MBU.F9, F11, F22, F29 in its
  `modular-building-ux-journal-01.md`).

**What to read at.** `main` at `6e3ee95`, a `--no-ff` merge whose tree is that of `1c50a36` (BSA.D369). Everything
below is stated against that tree, by function name and never by line. There is one exception, the `input@2` bump
(BSA.D371, BSA.D372; §1.4), at `dc6cb83` on `feature/skeleton-holes`, after that merge. It changes the building
shell's wire layer, its 58 `.input.json` goldens and its 8 playtest seeds, and nothing else.

**How big the delta is.** Since `f7b6091`, 47 commits touched `packages/core/src` and `packages/test-fixtures/src`, all
between 2026-11-14 and 2026-11-16: 23 of behaviour and 24 of the entropy pass (BSA.D356), which moved no answer. Since
`adf5dac`, 257 commits touched `apps/building-shell/src` and `apps/building-shell/golden`. Over both paths together,
119 files changed, +24,126/−4,100 lines.

**What this document is.** A map and a summary of the rules. **The contracts are the decision specs it cites**, each
`completed`, each with a `verified_by` list in its front matter:

| Roadmap node | Spec | Built at |
|---|---|---|
| 1 | [skeleton-wavefront-order-decisions.md](./skeleton-wavefront-order-decisions.md) | `7b6ef97`, `a997110`, `823211a` |
| 2, 3 | [skeleton-loops-input-decisions.md](./skeleton-loops-input-decisions.md) | `57f6967`, `f008560` |
| between 3 and 4 | [skeleton-edge-acceptance-decisions.md](./skeleton-edge-acceptance-decisions.md) | `420c604`, `8170011`, `3a92a28` |
| 4 | [skeleton-join-and-divide-decisions.md](./skeleton-join-and-divide-decisions.md) | `a8ba71f`, `9164e92` |
| 5 | [skeleton-simultaneous-rings-decisions.md](./skeleton-simultaneous-rings-decisions.md) | `3abb3ac`, `ad45ddd` |
| 6 | [skeleton-loop-consumers-decisions.md](./skeleton-loop-consumers-decisions.md) | `9b5f90c`, `dd191e5` |
| 7 (core part) | [dashboard-holed-fixtures-decisions.md](./dashboard-holed-fixtures-decisions.md) | `9c0389a` |
| after 5 | [skeleton-flat-ring-and-third-front-decisions.md](./skeleton-flat-ring-and-third-front-decisions.md) | `8e14378`, `0bee318` |
| 9 (building shell) | [building-shell-holed-roof-decisions.md](./building-shell-holed-roof-decisions.md) | `a66d122` to `2a5a44d`, `3d546a4` |

The route is [holed-skeleton-roadmap.md](./holed-skeleton-roadmap.md); the destination is
[holed-skeleton-vision.md](./holed-skeleton-vision.md). Three rulings have no spec and are stated in full here: the
causality check by times (BSA.D309, §2.3), the tie-break in two stages (BSA.D335, §2.4), and the holed guard (BSA.D314,
BSA.D318, §3.6). **Where a spec and the code differ, the code wins**, and §12 lists each place.

**Citations.** `BSA.D309` is decision 309 of the building-shell arc; `BSA.F110` is finding 110. In this repository,
`python scripts/journal.py show BSA.D309` prints one entry. Each citation is stated in place with enough of its content
that you need not open it.

**How to verify.** `git log --format='%h %ad %s' --date=short f7b6091..6e3ee95 -- packages/core/src
packages/test-fixtures/src` lists the solver commits, and `git diff f7b6091 6e3ee95 -- <file>` shows any one change.
For the shell, run the same two commands from `adf5dac` over `apps/building-shell/src apps/building-shell/golden`.

**Measured figures on this tree** (BSA.F122, an independent verifier on `07c9f41`, whose code differs from `1c50a36` by
one string and one comment in `apps/building-shell/src/fixture.ts`): core 6,714 passed, 8 failed, 10 skipped;
building-shell 9,886 passed, 1 failed; dashboard 609 passed; typecheck clean on core, test-fixtures and building-shell.
The nine failures are red by design, each with an open issue note (§8.1).

## 1. Corrections to what the ports currently believe

### 1.1 The first handoff's file map is stale

Its §3.16 never listed the holed modules, and the entropy pass split four files into thirteen. §4 here replaces it
whole. The first handoff is set to `archived`: you already conform to everything it specified.

### 1.2 Holes are not the only change: four single-loop behaviours moved

The holed machinery is gated on a step of more than one ring or an input of more than one loop, and on one loop it was
measured byte-identical. **Four changes are not gated, and an unholed input at `f7b6091` can solve differently**:

1. **Stored wavefront links** replace the id arithmetic, and the children of a step are its rings, not id intervals
   (§2.1).
2. **An exterior edge is accepted exactly when its face has closed**, and a ring of births at one node is closed unborn
   (§2.2).
3. **The pairwise fallback orders by place and by nearness along a shared ray** (§2.4).
4. **The causality check compares times, not distances.** This changes diagnostics only, and only under weights (§2.3).

The result also carries new fields and a new definition of `complete` (§2.5).

### 1.3 What the building-shell port's notes say that is now wrong

Read from the port's specs on 2026-11-19. §10 gives the rules that replace each one.

- **Raw-parts decision 2** ("the rest must agree exactly in form and pitch, or the document is refused"): now only the
  pitched runs of one side must agree in pitch. A side that mixes forms is read as a side with runs.
- **Raw-parts decision 6**, and the cut-over spec's reliance on MB.D525 ("each union wall takes the form and pitch of the
  lowest-index Ring side on it"): form is now decided **per extent** of a wall, with gable rises and claimed bands.
  MB.D525 is the whole-wall tie-break the prototype withdrew. The prototype's own spec decision 3 still states the old
  rule and was never amended; treat the gable-rise proposal and the settings spec as the source.
- **Raw-parts decisions 7, 8, 10, 12 and 15** (one hole, cut and spliced; the `Cut` side; the cut's read ends; no Wall
  face on a cut; the Internal zone on a cut piece): **the courtyard cut is deleted.** An island takes any number of
  holes and is roofed by the holed skeleton.
- **Raw-parts decision 13**: still right. A holed island's hip solid stands from the floor, and an island with no hole has
  its bottom at the plate. Its reason is no longer the cut's diagonal but the tuck measured in BSA.D326.
- **Raw-parts decision 14** ("Holes are ignored"): a gable piece's footprint trim now includes the holes.
- **Raw-parts decision 9** ("a skeleton refusal is a hard error naming the storey"): it is now an `IslandRefusal`
  naming the island, its position, its hole count, a kind and a cause (§7.4).
- **The `EBuildingShellKind` roster** lacks `Tuck`, and neither the union spec nor faces-and-cells has the tuck pass.
- **The cut-over spec's golden facts** (73 fixtures, 64 replayable, 4 throwing; Cheek Cells in `Court14Seed1h250`,
  `Court23Seed6h250` and `CourtyardJutCutSwapped`; "Holed Roof faces: none"): now 108 fixtures and 58 replayable, none
  of which throws. Two of those three fixtures are removed, and `CourtyardJutCutSwapped` is renamed and clean. Fifteen
  replayable goldens are holed.
- **The vendored regression set of 30**: 12 are no longer replayable, because they now build a gable rise, and 7
  fixtures are renamed (§10.4).
- **MBU.F9's "`input@1` is unchanged"**: three keys were added to every run, and the format is now `input@2` (§1.4).

### 1.4 The input file is `input@2`

`FShellWireSolvedRun` gains `maxHeightCm`, `facing` and `bStandsApart` (§10.3). The prototype first added them under
`schemaVersion` 1. **On 2026-11-19 the user ruled that it bumps to version 2** (BSA.D371), in line with your wire-input
decision 1: any change to a key increments `SchemaVersion`.

- **The prototype writes 2.** It reads versions 1 and 2 alike, and refuses any other version. A version-1 file is read
  with the three keys optional at their defaults, because your exporter writes version 1 until it has the keys.
- **Owed to you:** the USTRUCT's `SchemaVersion` default becomes 2, and `FShellWireSolvedRun` gains the three fields.
  Whether your reader still reads version 1 is yours to decide.
- **Since `adf5dac`, every `.input.json` golden has changed by the three keys and the version, and by nothing else**
  (§10.3).

### 1.5 The fixture sidecar

The single-loop rosters are unchanged since `f7b6091`: `CLEAN_TEST_POLYGONS` holds 53, `KNOWN_DEFECT_POLYGONS` holds 7,
and `FULL_CORPUS` is the two together. **`HOLED_TEST_POLYGONS` is new**: 21 fixtures in
[holed-fixtures.ts](../../packages/test-fixtures/src/holed-fixtures.ts), a third roster outside `FULL_CORPUS`. Each is
`HoledTestPolygon {name, outline, weights?, holes: SkeletonHole[]}`, solved through
`holedSolveOptions(fixture, options?)`. Its 21 entries are `Holed F1` to `F8`, `F1 stretched`, `F5 mirrored`, `Holed
A`, `A′`, `B`, `C1`, `C2`, `C2′`, `D`, `E`, `F`, `G` and `H`. Your sidecar maps each name to one point array, so it
cannot hold a hole: `regenerate_skeleton_fixtures.py` needs a shape for holes before it can carry this roster.

## 2. What a single-loop input does differently from `f7b6091`

| Change | Commit | Does a one-loop graph change? | Where it was measured |
|---|---|---|---|
| Children of a step are rings, not id intervals | `a997110` | Yes, on incomplete solves only | 68 sweep records: 54 along-edge cells with canonicalisation off, `ladder:1x:s1`, Offset Cross Junction at root and 12 census regions |
| Acceptance by face closure; no in-step acceptance; no birth filters | `8170011` | Yes | `fine:circle48@200000000000`, `ladder:1x:s1/s2`, Offset Cross Junction |
| A ring of births at one node is closed unborn | `8170011` | Yes | `Off-edge Jitter Reflex L` (seed 55433, k=4) at root and 12 census regions; six off-edge plus cells |
| Nearer along a shared ray goes first in the pairwise fallback | `ec96bc4` | Yes, where the fallback runs | along-edge cells, mixed-pitch roofs, five pins rewritten (BSA.D336) |
| Place order before edge ids in the pairwise fallback | `6dab6b0` | Node numbering, and the topology of one cell | 138 along-edge digests; `alongedge:plus:k4:s47514` at 1e-3 |
| Causality check by times, clearance by the slowest wall | `8887d65` | No; diagnostics under weights only | weighted single-loop solves |
| `loops` on the graph and `loopMaps` on the result | `57f6967` | No; added fields | every result |
| Split validation limited to the step | `a8ba71f` | No (measured zero) | none |

The sweep harness has 32,335 records, and every record not named above is byte-identical. Of the 60 single-loop
digests in `full-graph-digest.test.ts`, two moved: Offset Cross Junction's and `Off-edge Jitter Reflex L`'s, both
under `8170011` (§2.2). Every other pin is unchanged.

### 2.1 The wavefront as stored links (node 1)

1. The context holds `wavefront: Wavefront {clockwiseNeighbour: number[]; widdershinsNeighbour: number[]}`, indexed by
   edge id. `NOT_LIVE = -1` marks an exterior slot and a bisector that is not live. A bisector is live from its creation
   until it is accepted (`isLiveBisector`).
2. **At every step boundary**, after `initInteriorEdges` and after each `stepAlgorithm`, four invariants hold. They are
   not required in the middle of a layer.
   - **W1:** every live bisector has exactly one clockwise and one widdershins neighbour, both live, each the other's
     inverse.
   - **W2:** `cp(b) == wp(clockwiseNeighbour[b])`, where `cp` is the clockwise parent and `wp` the widdershins parent.
   - **W3:** a ring is an orbit of `clockwiseNeighbour`, and every step input is a union of whole rings.
   - **W4:** the live segments of exterior edge `E` are exactly the pairs `(from, clockwiseNeighbour[from])` with
     `cp(from) == E`.

   `checkWavefront` is that gate, and the tests run it through the probe (§5.6).
3. **Every event writes the links from its own participants, in the same act.** A neighbour is never recovered by
   searching for a matching parent or by id distance. `clockwiseSpanExcludingAccepted` and
   `clockwiseSpanIncludingAccepted` are deleted. The writers are in §5.3.
4. **A split names the segment it strikes**, as `SplitEvent.struckSegment: WavefrontSegment {exteriorEdge, from, to}`,
   at event generation. At resolution, `struckPiece` reads that segment through the layer's records (§5.3).
5. `activeExteriorEdgeSegments(E)` lists, for each live bisector with `cp == E`, the segment `(id,
   clockwiseNeighbour[id])`, in ascending `from`. **It throws if a segment's `to` is not live**, where it used to drop
   the segment silently.
6. **The neighbour guard** (`linkGuardRefuses`) refuses a split when `from` is the instigator or its clockwise
   neighbour, or `to` is the instigator or its widdershins neighbour.
7. **The children of a one-ring step** (`childrenOfOneRing`) depend on whether the layer bore a partition birth. With
   none, the step has one child holding every outgoing bisector. Otherwise each ring the layer left (`ringsAmong`) is a
   child. Children are ordered by claim, the lowest index in the partition-birth list of any member, then by the
   position of their first member in the outgoing list. **A child is never an id interval.** This is the change that
   moves the 68 incomplete records: the true ring is handed on whole where it used to be shattered.
8. **The partition dedupe** (`selectPartitionEvents`): a birth whose clockwise parent and source node are already kept
   is a duplicate candidate. A maximal run of consecutive candidates is dropped only where `droppableBirths` agrees.
9. **New ids are assigned in the old order**: by creation, by child-step order, and by event resolution order. The
   digests pin ids.
10. **`linkPairCollapse` throws on a non-adjacent pair.** On every roster, neither this throw nor the one in rule 5 is
    reached.

### 2.2 Edge acceptance by face closure

The spec is [skeleton-edge-acceptance-decisions.md](./skeleton-edge-acceptance-decisions.md). The issue it cured,
[ISSUE-skeleton-edge-accepted-before-its-face-closes.md](./ISSUE-skeleton-edge-accepted-before-its-face-closes.md), is
resolved.

1. **`exteriorFaceIsClosed(E)` holds exactly when no live bisector has `E` as its clockwise or its widdershins parent.**
   It reads no topology and no loop.
2. `tryToAcceptExteriorEdge(context, E)` accepts `E` when `E` is an exterior id, the context has at least one interior
   edge, and the predicate holds.
3. **Acceptance is asked at step boundaries only**: `driveSteps` offers every exterior edge after each `stepAlgorithm`.
   The n-gon's two calls in the middle of a step are removed, and within a layer every exterior edge reads as not
   accepted.
4. `hasInteriorLoop` is deleted, with its export.
5. **The accepted-parent birth filters are deleted.** `addBisectionEdge`'s throw on an accepted parent is the only guard
   left, so such a birth is now a step failure.
6. **A ring of births at one node is closed unborn** (spec decision 32, `birthsClosedAtOneNode`). This happens after a
   layer's events resolve and before any birth. A ring made only of that layer's pending births, whose members all share
   one source node, is closed there, and none of it is born. The test reads only the links and the source node, with no
   position and no tolerance, and applies to every step.
7. The run ends when no step input remains. Neither termination nor `complete` reads exterior acceptance.

What moved, each with its cause written at the pin: Offset Cross Junction now has one step failure in place of two, and
33 edges become 34 at the failing floor rungs. `fine:circle48@200000000000` is now complete. Rule 6 removes a mirrored
pair of zero-length bisectors from `Off-edge Jitter Reflex L`: 58 edges become 56, ids fall by two, and the skeleton is
a tree. Its nodes, oracles and tiling are unmoved (BSA.D302).

### 2.3 The causality check compares times (BSA.D309, `8887d65`)

`checkWavefrontCausality` is always on and read-only, and its kind, `causality-violation`, is informational.

1. A node's arrival is `(d, w)`: its distance from its dating wall's supporting line, and that wall's weight. The dating
   wall (`datingWallOf`) is the clockwise parent of the node's first incident interior edge, taking in-edges before
   out-edges. An exterior node is `(0, w)`.
2. Two arrivals compare as `d1·w2` against `d2·w1`, within a tolerance of `δ·min(w1, w2)`. Distances are carried into
   unit space first.
3. **Offset:** a violation when `target·w_s < source·w_t − δ·min(w_s, w_t)`.
4. **Clearance:** a violation when `offset·w_min > clearance·w_node + δ·min(w_node, w_min)`. `w_min` is the smallest
   exterior weight, and clearance is the distance to the nearest exterior segment on any loop.
5. At unit weights this is the old arithmetic, multiplied by 1.0. Unit-weight diagnostics were compared as identical
   over `FULL_CORPUS` at both floors and over 3,200 fuzzed solves.

**The code wins over BSA.D309's text.** The journal says a node at time `t` lies at least `w·t` from every wall of
weight `w`, but the code bounds it by the slowest wall, `w_min·t`. The per-wall reading is false on correct skeletons:
it reported 1,164 of 1,331 correct weighted solves.

### 2.4 The pairwise fallback's order (BSA.D335, two stages; BSA.D347)

This applies only in `resolvePairwise`, the fallback taken when `asWholeEvents` returns null for the layer's window and
again for its earliest arrival moment. The whole-event path keeps its splits in `byEdgeIds` order.

1. **Moments first.** The events are cut into arrival moments by single linkage at the 64-ulp moment bar
   (`arrivalMoments`, `arrivalsShareMoment`). Moments are never reordered.
2. **Stage 1, within a moment** (`ec96bc4`, `nearerAlongSharedBisector`): an event lies on its colliding edges that are
   bisectors, which is both edges of a pair or the instigator of a split. When two events share a bisector `b`, `first`
   must precede `second` exactly when `along_second(b) − along_first(b) > δ`, where `along` projects `position −
   source(b)` onto `b`'s unit basis. It applies to every event kind. `inPrecedenceOrder` applies the relation as a stable
   topological order over the tie-break order. On a cycle, it places the first unplaced event and continues.
3. **Stage 2, the tie-break for pairs that stage 1 leaves unordered** (`6dab6b0`, `byPriorityThenPlace`):
   - first, `comparePriority`;
   - then `inPlaceOrder(events, δ)`, which sorts by `position.x` and cuts into **columns** wherever `x_next − x_prev >
     δ`, then within a column sorts by `position.y` and cuts into **cells** the same way. Left goes first, then lower.
     Two events in one cell compare equal;
   - then `compareEdgeIdLists` on `[instigator, target]`.

The fallback runs on zero layers of `FULL_CORPUS`, `HOLED_TEST_POLYGONS` and the weighted roster at default options
(BSA.F109), so none of their digests moved. The parity risk this order carries is in §9.

### 2.5 The result's new surface

- **`StraightSkeletonGraph.loops: SkeletonLoop[]`**, each `{start, count}`. For a single loop it is
  `[{start: 0, count: numExteriorNodes}]`, and a merged graph from the self-intersecting path carries `[]`.
- **`SkeletonSolveResult.loopMaps: SkeletonLoopMap[] | null`**, each `{vertexToNode, edgeToEdge, reversed}`. It is null
  exactly when `context` is null, and present on every other solve, a single loop's included.
- **`complete` is "no diagnostic of a blocking kind, and at least one interior edge".** At `f7b6091` it was "no
  `step-failure` and no `unresolved-edges`". The blocking kinds are in §7.2. A kind added later blocks until it is
  listed as informational.
- **Seven diagnostic kinds are new** (§7.2). A single loop can reach none of them.
- **Input refusals throw `SkeletonInputRefusal`**, with a kind (§7.1). Their messages are unchanged.
- **`solveSkeletonStepped`** is a new entry (§3.8). `runAlgorithmV5` and `runAlgorithmV5Stepped` are deprecated and
  refuse holes.

## 3. The holed solver

Every rule in this section is reached only by an input with holes or a step of more than one ring, unless it says
otherwise. On one loop each was measured byte-identical.

### 3.1 Input, and the boundary stage (nodes 2 and 3)

**Input.** `solveSkeleton(outline, {holes: SkeletonHole[], ...})`, with `SkeletonHole {vertices; weights?}`. Holes may
be wound either way. A hole's weights mean what `options.weights` means for the outline.

**`prepareBoundary` runs in this order:**

1. **Per loop, by throw:** `too-few-vertices`, then `non-finite-vertex`. A hole's message is prefixed `Hole k: `, where
   `k` is the caller's hole index. The outline's message is word for word the single-loop text.
2. **One global normalisation**, from the bounding box of all loops together.
3. **The weight door** (`weightsAtTheDoorForLoops`): per loop, `weight-count` and then `weight-not-finite-positive`.
   Then the global ratio `maxWeightRatio(δ)` over every edge of every loop (`weight-ratio`). Then, per loop,
   `weight-change-without-corner`, reading `Δw` over the global smallest weight.
4. **Per loop, canonicalisation then winding.** Each loop is canonicalised at the one noise floor, its pins its own
   weight-change vertices, and no loop goes below 3 vertices. The outline is wound clockwise and each hole
   counter-clockwise. A reversed loop's weights go through `reverseWeights` (`w'[j] = w[(n−2−j) mod n]`). Each loop
   gets its own `vertices-canonicalised` and `winding-normalised` diagnostics.
5. **With `normaliseWinding: false`**, a holed input with a mis-wound loop is refused as `mis-wound-loop`. A hole with
   degenerate area is refused first, as `loop-conflict` / `degenerate-hole` (spec decision 50). A single loop solves
   with the winding given.
6. **The loop table and the loop maps** are built (§3.2).
7. **Loop relations, for holed inputs only.** They are read on the solved loops, in unit space, at δ.
   `findLoopConflict` returns the first conflict, in this order, and it is thrown as `loop-conflict`:
   1. `self-crossing`, by `findFirstCrossing(loop, δ)`;
   2. `degenerate-hole`: a hole with `|signedArea| < degenerateAreaBar(δ, perimeter)`, which is `δ·perimeter/2`;
   3. `crossing`: edges of two loops that cross and are not an endpoint touch at δ;
   4. `contact`: two edges, not crossing, whose least endpoint-to-segment distance is **strictly less than δ**. This is
      asked of every pair of loops, and within a loop of every two edges that share no vertex (a pinch);
   5. `hole-outside-outline`: the hole's vertex 0 is not inside the outline;
   6. `hole-inside-hole`.

   Each message names the caller's own vertex indices.
8. **`decomposePolygon` runs only on a single loop.** A self-crossing loop of a holed input is refused.

`groupLoopsByNesting` (a caller-side helper that groups loops by nesting depth) refuses a crossing or a contact by a
plain `Error`. The solver never calls it.

### 3.2 The loop table and initialisation

1. Loop 0 is the outline, and loop `k` is hole `k−1`. Loops are contiguous from 0, each `count ≥ 3`, and the counts sum
   to `numExteriorNodes`. **An exterior node's id equals its exterior edge's id.**
2. Exterior ids run outline first, then each hole in the order given, each loop in its solved vertex order. **The
   outline's ids are exactly the single-loop ids.**
3. `adjacentExteriorEdge(graph, e, Clockwise) = start + (e − start + 1) mod count`, the edge leaving `e`'s target, and
   `Widdershins` is the edge arriving at `e`'s source. Both, and `loopOfExteriorEdge`, throw on a non-exterior id and on
   an empty `loops`.
4. `initBoundingPolygon(nodes, weights?, loops?)`: an omitted table is one loop of all nodes. A caller's table that does
   not tile the nodes is thrown as `loop-table`.
5. `initInteriorEdges` builds one ring per loop, in loop order and in exterior id order. The bisector at local vertex `j`
   of loop `k` has source node and clockwise parent `start_k + j`, and its widdershins parent is the adjacent edge. The
   first links wrap within each loop (`linkInitialRings`). The root step input holds every bisector.
6. A bisector's first `maxOffset` tests every exterior edge of every loop. Hole bisectors take their direction from
   `addBisectionEdge` unchanged. With holes wound counter-clockwise, a corner convex in the hole's own shape is reflex in
   the region.
7. **Loop map** (`buildLoopMap`): `vertexToNode[i]` is `start + v`, or `start + m−1−v` when reversed, or
   `REMOVED_VERTEX_INDEX` (−1). `edgeToEdge[i]` is the solved edge leaving vertex `i`'s survivor. A removed vertex takes
   the nearest surviving vertex before it, cyclically. A reversed edge `c` maps to `m−2−c (mod m)`.

### 3.3 Join and divide (node 4)

1. **A step's rings are `ringsOfWavefront(context, input.interiorEdges)`**, the orbits of the stored links.
   `ringsOfSubPolygon` is deleted.
2. **Dispatch** (`handleAlgorithmStepInput`): `beginStep` sets `context.step` (§5.5). With more than one ring, the step
   is refused as `multi-ring-step-refused` if any ring has fewer than 3 bisectors, and otherwise always goes to
   `handleInteriorNGon`, never to the pair or triangle handler. With one ring, it dispatches by edge count as before.
3. **Adjacency of an interior pair is read from the links** when the event is resolved, never from the cached event type
   or a shared parent.
4. **The struck-segment search is limited to the step**: `validateSplitReachesEdge` considers only segments whose `from`
   is a member of `context.step`. It returns **every** validating segment in ascending `from`. The incenter paths take
   the first one the neighbour guard does not refuse. The direct-strike path in `generateSplitEventFromTheEdgeItself`
   takes the first validating segment unguarded, because guarding it moves seven complete sweep cells (BSA.F98).
5. **The children of a step of several rings are its components** (`componentsOfRings`). The rings left by the layer are
   placed at the layer time `t`, the earliest arrival among its events, by `ringPolygonAt`. A bisector born in this
   layer stands at its source node. An older one stands at `wavefrontVertexAt(id, t)`, its source moved along its basis
   by `(t − birthTime)·weight(cp)` from its clockwise parent's line. A bisector with antiparallel parents stays at its
   source.
6. **Classification, for each ring of 3 or more:**
   1. Refuse it if its polygon crosses itself (`findFirstCrossing` at δ). This is read before the area.
   2. Refuse it if `|signedArea| ≤ degenerateAreaBar(δ, perimeter)`. Flat rings are removed before this point (§3.5).
   3. Negative area is **outer** and positive is **inner**.
   4. Each outer ring founds a component. An inner ring's **witness** is the source node of `cp(ring[0])`. Refuse if the
      witness lies within δ of any outer polygon's edge. Otherwise the inner ring joins the outer ring of least
      `|area|` that contains the witness, and is refused if none does.

   Each refusal is `multi-ring-step-refused`.
7. **A ring of exactly two** left by a multi-ring layer is its own component, unclassified, and goes to
   `handleInteriorEdgePair` as a single loop's corridor does.
8. **A multi-ring step with no event is refused**, and it never climbs the terminal ladder.
9. **The partition order** (`partitionArc`, which replaces `partitionSpan`): walk a pending birth's ring clockwise
   through the layer's links, summing the gap between consecutive clockwise parents. The gap is the number of
   `adjacentExteriorEdge` steps within one loop, 1 between two loops, and 0 for an unlinked token. On one loop this
   equals `(ws − cw + n) mod n` exactly. Partition births are sorted by `partitionArc` ascending, ties by clockwise
   parent id, then deduplicated (§2.1, rule 8).
10. **`refuseStep(context, kind, reason)`** pushes `{kind, detail: "Step [sorted member ids]: reason"}` and throws the
    same text. `stepAlgorithm` records the throw as a `step-failure` with identical detail, and the step leaves no
    child. The result is incomplete, never thrown at the caller (§7.3).

### 3.4 Simultaneous events across rings (node 5)

1. The layer's event set is formed as before: `layerWindow`, then `asWholeEvents`. If that is null, the set is narrowed
   to `earliestArrivalMoment` and `asWholeEvents` is tried again.
2. **`asWholeEvents`** clusters the layer's pair events with `clusterCoincidentMerges` at δ. A merge whose edges all lie
   on one ring is placed `ring`. On a multi-ring step, a merge for which `crossRingRuns` is defined is placed `cross`.
   Any other merge makes the whole layer return null, as does `mergesShareAnEdge`.
3. **`crossRingRuns`** is defined only when the merge's members touch exactly two rings and each ring holds exactly one
   contiguous run of members, neither run being its whole ring. It returns `[R1, R2]` in step-ring order, each run in
   clockwise order.
4. **A cross-ring vertex event bears two bisectors**, `[X, Y]`, both partition births:
   - `X = {cw: cp(last R1), ws: wp(first R2)}`, linked between the widdershins neighbour of first R2 and the clockwise
     neighbour of last R1;
   - `Y = {cw: cp(last R2), ws: wp(first R1)}`, linked symmetrically.

   On two single arrivals this equals `linkVertexToVertex`. A head-on meeting of two rings is this case, and there is no
   separate head-on path.
5. **The order within a layer resolved whole** (`resolveWhole`): merges first, in clustering order. Then splits, sorted
   by `byEdgeIds` and each sited by `coincidentEventPositions` at δ. A split whose instigator a merge consumed is void.
6. **The piece rule** (`struckPiece`): when a split's struck segment has been cut into several pieces earlier in the
   layer, take a piece whose `from` lies on the instigator's ring. Among several, take the first that holds the strike
   by position along the edge. If none of those holds it, take the first piece of all that holds it (BSA.D314). With no
   piece on the ring, take the first that holds the strike. `isJoin` is deleted: **no rule reads join against divide.**
7. **What stays refused** is `simultaneous-across-rings` (§8.3). It is decided once the event set is final and before
   any event is resolved.

### 3.5 Flat-ring termination and the third front (BSA.D348)

Both rules are reached only on a step of more than one ring. A one-ring step keeps its dispatch, even when it holds a
flat ring.

**Flat rings** (`closeFlatRings`, in `childrenOfSeveralRings`, after `bearBirths` and before the components are read):

1. A **candidate** is a ring of 3 or more that the layer left, with `!(|signedArea| > degenerateAreaBar(δ,
   perimeter))`. The ring is placed at the layer time as in §3.3, and its sign is not read.
2. **All or nothing per layer.** Every candidate is tested by `flatRingVerdict`. The first that fails refuses the step as
   `multi-ring-step-refused`, naming the failing clause, before any ring is closed. Otherwise every candidate is closed
   and leaves no child.
3. **`flatRingVerdict`'s clauses run in this order, and the first failure is named** (`FlatRingClause`):
   `segment-against-wall`, `segment-off-front`, `stretch-cover-count`, `stretch-same-way`,
   `stretch-walls-not-antiparallel`, `stretches-meet`, `not-a-tree`, `not-one-line`, `stretch-under-bar`,
   `level-not-newborn`, `level-off-stretch`, `level-doubled`. Spec decisions 10 to 27 give each predicate.
   `node-off-stretches` was removed because it held by construction (BSA.D351). **`FLAT_STRETCH_BAR_FLOORS = 4`** is
   provisional, and so far it has decided nothing: the build saw no stretch shorter than 12,207 floors.
4. **Wiring** (`closeFlatRing`): each cluster of members becomes one node. A non-level member ends at its cluster's
   node, and one whose target equals its source is marked `culled`. A level member ends at the far node of its stretch.
   A stretch that no level member runs along is born as one interior edge `{cw: clockwiseWall, ws: widdershinsWall}`.
   Every member is accepted and retired, and nothing is linked.

**The third front** (`withThirdFronts`, `thirdFrontOf`, `bisectionsForMergeOnWall`): this applies to a merge `M` of a
layer resolved whole, on a step of several rings.

5. `S(M)` is every split whose instigator is in `M` and neither end of whose struck segment is.
6. **Refused as `simultaneous-across-rings`**, in this order (spec decision 44):
   - (a) the splits of `S(M)` strike more than one wall;
   - (b) a one-ring merge whose run is its whole ring;
   - (d) a gap between same-facing parallel walls of unequal weight, or a gap that grazes;
   - (c) not exactly one gap faces the wall.
7. **The facing test** (`wallFacingGap`): each gap has a direction `v` (`gapDirection`). With `cos = v̂ · n̂_wall`, the
   gap faces the wall when `cos < −ρ`, is clear when `cos > +ρ`, and otherwise grazes and is refused. `ρ` is
   `angularResolution(δ)`.
8. **Resolution:** the clear gaps are borne as for any merge. The facing gap is not born. Two bisectors are born at the
   merge node instead, `{cw: gap.clockwiseWall, ws: wall}` and `{cw: wall, ws: gap.widdershinsWall}`, linked as a cut
   on the struck piece. The splits of `S(M)` are void.
9. In a layer **not** resolved whole, a third-front meeting stays refused under node 5's decision 22. BSA.D367 narrowed
   that decision to such layers, keeping its text.

### 3.6 The holed guard (BSA.D314, BSA.D318)

`holedSkeletonViolations` runs in `verifySolvedGraph` only when `graph.loops.length > 1`, on the unit-space graph before
denormalisation. **Its findings are pushed only when the result is not already blocked and has an interior edge**, and
it changes nothing in the graph. Every check skips culled and unresolved edges. An **arc** is a node pair joined by a
non-culled edge that is not a self-loop.

| Kind | Blocks? | Condition |
|---|---|---|
| `holed-topology-violation` | Yes | The arcs are not one component; or the cycle rank `arcs − nodes + components` ≠ the hole count; or an arc's records name more than one wall pair |
| `holed-equal-time-violation` | Yes | At an interior node, the worst `gapOnFasterWall` over its walls exceeds δ |
| `holed-time-order-violation` | Yes | An edge's `gapOnFasterWall(source, target)` exceeds δ, with each node's time read from its lowest-id wall |
| `holed-planarity-violation` | Yes | Two arcs longer than δ cross, each one's ends lying more than δ from the other's line, on opposite sides |
| `holed-unculled-self-loop` | No | A non-culled interior edge with `target == source` |

`gapOnFasterWall(later, earlier) = (d_l·w_e − d_e·w_l) / min(w_l, w_e)`. **The code wins over BSA.D318:** it ordered
"no two arcs cross or overlap", but the collinear-overlap half is not built, because at δ it flagged 153 sound jittered
solves. **The guard is a check on the answer, not a refusal of the input.** It does not run on a single loop; BSA.D314
recommended the same check there, and it is not built.

### 3.7 Loop-aware consumers (node 6)

1. **The node after exterior edge `e` is `graph.edges[e].target`**, never `(e + 1) % numExteriorNodes`.
2. **Offset projection** returns a flat ring list. Outer rings are clockwise. A ring round a hole is counter-clockwise
   and holds hole edges only. At offset 0 there is one ring per loop, in loop order. At or past `computeMaxOffset` the
   list is `[]`.
3. **Strips** (`computeStrips`): runs are grouped per loop and never span loops. `mergeShortRuns` works per loop with a
   floor of two runs per loop. Corners are per loop. With default options there are `numExteriorNodes` strips, strip `i`
   on edge `i`. A result with a context and an empty loop table is refused by name.
4. **The tiling identity on a holed result:** `Σ stripArea + Σ(−signedArea(ring)) = area(outline) − Σ area(hole)`.
5. **Tree consumers refuse holes**: `requireSingleLoopResult` throws in `buildSkeletonTree`, through it in
   `extractSpine`, and in `subdivideRecursively` when `options.holes` is not empty. Parcel slicing is unchanged.

### 3.8 The stepped entry (node 7, core part)

`solveSkeletonStepped(vertices, options?)` returns `{snapshots, result, firstFailedSnapshot}`. It runs `solveSkeleton`'s
pipeline with an observer and throws exactly what `solveSkeleton` throws. Its `result` deep-equals `solveSkeleton`'s.
Snapshot 0 follows initialisation, and there is one more per step boundary, each denormalised once. `firstFailedSnapshot`
is the index of the snapshot after the first step that recorded an error, or null. The observer only reads.

### 3.9 Not built: contact between loops (node 8)

[skeleton-loop-contact-decisions.md](./skeleton-loop-contact-decisions.md) is approved and **not built**, and nothing
calls for it yet. Contact between loops is still refused as `loop-conflict` / `contact`.

## 4. The solver's file map at `6e3ee95`

There are 48 files under `packages/core/src/straight-skeleton/`. The solver imports one file outside that directory,
`../shared/types.ts` (`Vector2`). **New** means absent at `f7b6091`. The C++ column is your file per the first
handoff's §3.16. "Roof" says whether `solveSkeleton` on a roof outline runs the file: **yes** for every solve, **holed**
only with holes, **no** never.

### 4.1 Entry and boundary

| TypeScript | Role; key names | New? | C++ | Roof |
|---|---|---|---|---|
| [solve-entry.ts](../../packages/core/src/straight-skeleton/solve-entry.ts) | The four entries and the pipeline: `solveSkeleton`, `solveSkeletonStepped`, `runAlgorithmV5`, `runAlgorithmV5Stepped`; `solveUnitPolygon`, `verifySolvedGraph`, `summarise` | New (split from the termination file) | `SkeletonAlgorithmTerminationCases` | yes |
| [boundary-stage.ts](../../packages/core/src/straight-skeleton/boundary-stage.ts) | `prepareBoundary` (§3.1), `weightsAtTheDoorForLoops`, `canonicaliseForSolve`, `assertWeightsChangeOnlyAtVisibleCorners`, `refuseInLoop`, `buildLoopMap`, `reverseWeights` | New (split; the loop parts are new behaviour) | `SkeletonAlgorithmTerminationCases` | yes |
| [input-refusal.ts](../../packages/core/src/straight-skeleton/input-refusal.ts) | `SkeletonInputRefusal` (§7.1) | New | none | yes |
| [skeleton-loops.ts](../../packages/core/src/straight-skeleton/skeleton-loops.ts) | `findLoopConflict`, `isDegenerateHole`, `groupLoopsByNesting`, `loopName`, `loopRefusalPrefix` | New | none | holed |
| [normalisation.ts](../../packages/core/src/straight-skeleton/normalisation.ts) | Unit extent; `denormaliseContext` is new | — | `SkeletonNormalisation` | yes |
| [canonicalisation.ts](../../packages/core/src/straight-skeleton/canonicalisation.ts) | `canonicalisePolygon`, `REMOVED_VERTEX_INDEX`, `SKELETON_NOISE_FLOOR` | — | none yet (needed for rooflines) | yes |
| [polygon-decomposition.ts](../../packages/core/src/straight-skeleton/polygon-decomposition.ts) | `decomposePolygon`, `findFirstCrossing`, `isEndpointTouch`; also used by the ring and loop checks | — | `SkeletonPolygonDecomposition` | yes |
| [graph-merge.ts](../../packages/core/src/straight-skeleton/graph-merge.ts) | Merge of decomposed sub-graphs; carries `loops: []` | — | none (roadmap decision 9) | no |

### 4.2 Steps and initialisation

| TypeScript | Role; key names | New? | C++ | Roof |
|---|---|---|---|---|
| [step-driver.ts](../../packages/core/src/straight-skeleton/step-driver.ts) | `handleAlgorithmStepInput` (dispatch by ring count, then arity), `stepAlgorithm`, `driveSteps` (the one step loop), `runSimplePolygon`, `runSimplePolygonStepped` | New (split) | `SkeletonAlgorithmTerminationCases` | yes |
| [step-scope.ts](../../packages/core/src/straight-skeleton/step-scope.ts) | `beginStep`, `endStep`, `currentStepMembers`, `refuseStep` | New | none | yes |
| [solver-context.ts](../../packages/core/src/straight-skeleton/solver-context.ts) | `makeStraightSkeletonSolverContext`. Changed: `wavefront`, `step`, `probe`; `validateSplitReachesEdge` returns `WavefrontSegment[]`; `wavefrontVertexAt` | — | `SkeletonSolverContext` | yes |
| [graph-helpers.ts](../../packages/core/src/straight-skeleton/graph-helpers.ts) | `initBoundingPolygon(nodes, weights?, loops?)`, `adjacentExteriorEdge`, `loopOfExteriorEdge`, `nextInLoop`, `previousInLoop`, `loopTableBreach`, `skeletonHoleCount` | — | `SkeletonGraphHelpers` | yes |
| [algorithm-helpers.ts](../../packages/core/src/straight-skeleton/algorithm-helpers.ts) | `addBisectionEdge`, `initInteriorEdges` (one ring per loop), `tryToAcceptExteriorEdge` (by face closure) | — | `SkeletonAlgorithmHelpers` | yes |

### 4.3 The n-gon and its events

| TypeScript | Role; key names | New? | C++ | Roof |
|---|---|---|---|---|
| [algorithm-complex-cases.ts](../../packages/core/src/straight-skeleton/algorithm-complex-cases.ts) | `handleInteriorNGon` as eight phases: `layerWindow`, `terminalLadderLayer`, `resolveLayerEvents`, `refuseUnsettledLayer`, `resolvePairwise` / `resolveWhole`, `bearBirths`, `childrenOfOneRing` / `childrenOfSeveralRings`; `createCollisions`, `selectPartitionEvents`, `orderChildren` | — | `SkeletonAlgorithmComplexCases` | yes |
| [event-order.ts](../../packages/core/src/straight-skeleton/event-order.ts) | `arrivalMoments`, `inArrivalOrder`, `earliestArrivalMoment`, `nearerAlongSharedBisector`, `inPlaceOrder`, `inPrecedenceOrder`, `byEdgeIds`, `comparePriority`, `compareEdgeIdLists` | New (split; the two §2.4 rules are new behaviour) | `SkeletonAlgorithmComplexCases` | yes |
| [whole-events.ts](../../packages/core/src/straight-skeleton/whole-events.ts) | `asWholeEvents`, `WholeMerge` with `MergePlacement`, `withThirdFronts`, `thirdFrontOf`, `wholeLayerRefusal`, `pairwiseLayerRefusal`, `bisectionsOfWholeMerge` | New (split; cross-ring and third-front parts are holed) | `SkeletonAlgorithmComplexCases` | yes (refusals and third fronts holed) |
| [coincident-events.ts](../../packages/core/src/straight-skeleton/coincident-events.ts) | `clusterCoincidentMerges`, `coincidentEventPositions`, `chargeSitingResidual`, `mergesShareAnEdge` | — | `SkeletonCoincidentEvents` | yes |
| [vertex-event.ts](../../packages/core/src/straight-skeleton/vertex-event.ts) | `contiguousRuns`, `crossRingRuns`, `mergeGaps`, `bearGaps`, `gapDirection`, `wallFacingGap`, `bisectionsForMerge`, `bisectionsForMergeOnWall` | New (split; cross-ring and wall parts are holed) | `SkeletonCoincidentEvents` | yes |
| [collision-helpers.ts](../../packages/core/src/straight-skeleton/collision-helpers.ts) | Event pricing; `arrivalsShareMoment`, `compareArrivals`, `byArrival`, `laterArrival`, `nodeBirthArrival`, `collideInteriorEdges`; adjacency by `areNeighbours` | — | `SkeletonCollisionHelpers` | yes |
| [collision-handling.ts](../../packages/core/src/straight-skeleton/collision-handling.ts) | `handleCollisionEvent(event, context, layer: LayerLinks)`; the third parameter is new | — | `SkeletonCollisionHandling` | yes |
| [generate-split-event.ts](../../packages/core/src/straight-skeleton/generate-split-event.ts) | `generateSplitEvent`, `generateSplitEventFromTheEdgeItself`, `findOffsetViaIncenter`, `findOffsetByDirectStrike`, `firstUnrefused`; the guard is `linkGuardRefuses` | — | `SkeletonSplitEvents` | yes |
| [ring-components.ts](../../packages/core/src/straight-skeleton/ring-components.ts) | `ringPolygonAt`, `ringArea`, `componentsOfRings` | New | none | holed |
| [flat-rings.ts](../../packages/core/src/straight-skeleton/flat-rings.ts) | `flatRingVerdict`, `closeFlatRings`, `closeFlatRing`, `FlatRingClause` | New | none | holed |

### 4.4 The wavefront links

| TypeScript | Role; key names | New? | C++ | Roof |
|---|---|---|---|---|
| [wavefront-links.ts](../../packages/core/src/straight-skeleton/wavefront-links.ts) | `NOT_LIVE`, `makeWavefront`, `openWavefrontSlot`, `orbit`, `linkInitialRings`, `retireBisector(s)`, `areNeighbours`, `isLiveBisector`, `exteriorFaceIsClosed`, `ringsOfWavefront`, `ringsAmong`, `wavefrontSegmentsOf`, `linkGuardRefuses` | New. **Runs on every input** | none | yes |
| [layer-links.ts](../../packages/core/src/straight-skeleton/layer-links.ts) | `LayerLinks`; `linkPairCollapse`, `linkVertexToVertex`, `linkSplit`, `linkMergeGap`, `linkMergeGapOnWall`; `linkBirth`, `settleLayerLinks`, `birthsClosedAtOneNode`, `droppableBirths`, `partitionArc`; internal `bracketOf`, `linkGap`, `cutSegment`, `struckPiece`, `MAX_CUTS_WALKED` | New. **Runs on every input** | none | yes |

### 4.5 Terminal cases

| TypeScript | Role; key names | New? | C++ | Roof |
|---|---|---|---|---|
| [algorithm-termination-cases.ts](../../packages/core/src/straight-skeleton/algorithm-termination-cases.ts) | The pair and the triangle only: `handleInteriorEdgePair`, `handleInteriorEdgeTriangle`, `solveTerminalPoint` | — (lost about 1,400 lines to the splits) | `SkeletonAlgorithmTerminationCases` | yes |
| [terminal-ladder.ts](../../packages/core/src/straight-skeleton/terminal-ladder.ts) | `climbTerminalLadder`, `applyDegenerateClosure`, `solveDegenerateClosure`, `solveParallelClosure`, `findCoaxialCompletion` | New (moved verbatim) | `SkeletonAlgorithmTerminationCases` | yes |

### 4.6 Consumers

| TypeScript | Role | New? | C++ | Roof |
|---|---|---|---|---|
| [offset-projection.ts](../../packages/core/src/straight-skeleton/offset-projection.ts) | Offset rings per loop; `requireProjectableResult`, `requireSingleLoopResult` (new). Its private `WavefrontSegment` is a different type from `types.ts`'s: do not merge them | — | `SkeletonOffsetProjection` | consumer |
| [strip-decomposition.ts](../../packages/core/src/straight-skeleton/strip-decomposition.ts) | `computeStrips`, per loop (`groupLoopIntoRuns`, `mergeShortRunsOfLoop`) | — | `SkeletonStripDecomposition` | consumer |
| [parcel-slicing.ts](../../packages/core/src/straight-skeleton/parcel-slicing.ts) | Comments only | — | `SkeletonParcelSlicing` | consumer |
| `skeleton-tree.ts`, `spine.ts`, `region.ts`, `recursive-subdivision.ts` | Recursion substrate; the tree refuses holes | — | none yet | no |

### 4.7 Diagnostics and foundations

| TypeScript | Role; key names | New? | C++ | Roof |
|---|---|---|---|---|
| [causality-check.ts](../../packages/core/src/straight-skeleton/causality-check.ts) | `checkWavefrontCausality` (§2.3) | — (absent from the first handoff's map) | your causality audit (`SkeletonCausalityAudit.h`, inferred) | yes |
| [holed-guard.ts](../../packages/core/src/straight-skeleton/holed-guard.ts) | `holedSkeletonViolations` (§3.6) | New | none | holed |
| [diagnostic-kinds.ts](../../packages/core/src/straight-skeleton/diagnostic-kinds.ts) | `INFORMATIONAL_DIAGNOSTIC_KINDS`, `isBlockingDiagnosticKind`, `STEP_REFUSAL_KINDS` | New | none | yes |
| [wavefront-check.ts](../../packages/core/src/straight-skeleton/wavefront-check.ts) | `checkWavefront` (W1–W4), `WavefrontProbe`, `setWavefrontProbe` | New | none | test only |
| [wall-time.ts](../../packages/core/src/straight-skeleton/wall-time.ts) | `distanceToWallLine`, `inwardDistanceFromWall`, `wallsAreAntiparallel`, `datingWallOf`, `gapOnFasterWall` | New (merges private copies) | none | yes |
| [planar-geometry.ts](../../packages/core/src/straight-skeleton/planar-geometry.ts) | `segmentSegmentIntersection`, `signedArea`, `ringPerimeter`, `isClockwise`, `isPointInPolygon`, `distanceToSupportingLine`, `distanceToSegment` | New (moved verbatim from `random-polygon`, `stroke-spline` and `terrain`, which now re-export it) | your planar primitives | yes |
| [verdict.ts](../../packages/core/src/straight-skeleton/verdict.ts) | `Verdict<T, R>`, `accept`, `refuse`, `formatRing`: one idiom for every refusal of the event path | New | none | yes |
| `types.ts`, `constants.ts`, `core-functions.ts`, `intersection-edges.ts`, `debug-helpers.ts`, `logger.ts` | As before | — | as in §3.16 | — |

### 4.8 Renamed, moved and deleted since `f7b6091`

No file was renamed in git's sense: every move was a split. `wavefront.ts` was added after `f7b6091`, split into five
modules, and then deleted.

| Before | Now |
|---|---|
| `areSimultaneousArrivals` (internal) | `arrivalsShareMoment` (`collision-helpers.ts`) |
| `byEventPriority` | `byEdgeIds` (`event-order.ts`) |
| `arrivalOffsetOfPair` | `laterArrival` |
| `distanceFromEdgeLine`, `distanceFromWallLine` | `inwardDistanceFromWall` (`wall-time.ts`) |
| `deriveOffsets` (`causality-check.ts`) | `deriveArrivals` |
| `firstIncidentParentEdge`, `nodeOffset` | `datingWallOf`, `nodeBirthArrival` (inferred from commit messages) |
| `multiRingRefusal` | `wholeLayerRefusal` and `pairwiseLayerRefusal` (`whole-events.ts`) |
| `bisectionsForCrossRingMerge` | folded into `bearGaps` (`vertex-event.ts`) |
| `beginLayerLinks`, `layerOf`, module `WeakMap`s | `new LayerLinks(context)` (§5.2) |
| the probe as a module global | `context.probe` (§5.6) |
| plain `Error` input refusals | `SkeletonInputRefusal` |
| an inline blocking list in `solveSkeleton` | `isBlockingDiagnosticKind` |
| three step loops | `driveSteps` |

**Deleted:** `NO_COLLISION_SENTINEL`, under which `CollisionCacheEntry` became `CollisionEvent[]`; `hasInteriorLoop`;
`ringsOfSubPolygon`; and from `GraphHelpers`, `clockwiseSpanExcludingAccepted`, `clockwiseSpanIncludingAccepted`,
`clockwiseVertexAtOffset` and `widdershinsVertexAtOffset`. `CollisionEvent.collidingEdges` is narrowed to `[instigator,
target]`, and `CollisionEvent` is now the union `PairEvent | SplitEvent | UnresolvableEvent`.

**Constants:** one value is added to `constants.ts`, `FLAT_STRETCH_BAR_FLOORS = 4`. `POINT_ON_RAY_SINE_BAR` and
`ZERO_RATE_SINE_BAR` moved in with their values (`1e-8`) unchanged. `NO_COLLISION_RESULTS` and
`TRIANGLE_INTERSECT_PAIRINGS` moved out. No other constant's value or bound function changed. New elsewhere:
`NOT_LIVE = -1`, `MAX_CUTS_WALKED = 64` and `MINIMUM_LOOP_SIZE = 3`.

## 5. Ownership and scope (BSA.D360)

### 5.1 The stored links

The context owns `wavefront` by value. It is created by `makeWavefront` in `makeStraightSkeletonSolverContext`, grown by
`openWavefrontSlot` when a bisector id is created, and first written by `linkInitialRings`. **During a layer, the arrays
hold negative tokens (−2 and below) at live bisectors' slots**, so the element type must be signed, and every reader
treats a negative value as "not a live id". The pair and triangle handlers, the terminal ladder's closure and
`closeFlatRing` only retire bisectors; they write no new links.

### 5.2 `LayerLinks`

- **Constructed once per `handleInteriorNGon` call**, a stack object that holds a back-reference to the context, and
  passed by reference to every reader and writer of pending births in that call. The pair and triangle handlers never
  construct one. In C++ it maps to a stack `FLayerLinks` passed as `FLayerLinks&`.
- **It holds** `nextToken`, which starts at −2 and falls by one per pending birth; `pending: token → {clockwise,
  widdershins, params}`; `tokenOf: BisectionParams → token`; `clockwiseSuccessor` and `widdershinsSuccessor: retired id
  → token`; and `divisions: before-token → {edge, position, after}`.
- **`tokenOf` is keyed by the identity of the params object**, and so are the sets returned by `droppableBirths`,
  `birthsClosedAtOneNode` and `selectPartitionEvents`. Two births can have equal fields, so a port needs a stable handle
  per params, not value equality. This is read from the code, not measured.
- **Its methods are `clockwiseOf`, `widdershinsOf`, `setClockwise` and `setWiddershins`.** A token reads and writes its
  pending entry, and an id of 0 or more reads and writes the context's stored arrays.
- **The order inside one call:**
  1. read rings from the stored links;
  2. create the events and choose the layer;
  3. ask the refusals, before any write;
  4. resolve the events, each writing pending births;
  5. in `bearBirths`, close the rings of births at one node, read the partition order, create each kept birth and
     replace its token with `linkBirth`, then `settleLayerLinks`, which splices out every token never born and resets
     the object;
  6. read the children from the stored links only.
- **Settling is not in a `finally`.** A throw after the first pending write, such as `linkPairCollapse`'s adjacency
  throw or `addBisectionEdge`'s accepted-parent throw, abandons the layer unsettled and may leave tokens in the stored
  arrays. The step is then recorded as a `step-failure`. The named refusals all fire before any write, so they leave no
  token. **A C++ destructor that settles on unwind would change behaviour on that failure path.** This is read from the
  code, not exercised.

### 5.3 The link writers: a gap and a cut over a `Bracket`

`bracketOf(layer, lastArrival, firstDeparture)` reads `{lastArrival, firstDeparture, clockwise, widdershins}` **before
anything is retired**. `clockwise` is lastArrival's clockwise neighbour, and `widdershins` is firstDeparture's
widdershins neighbour.

- **A gap** (`linkGap`) is one pending birth between `bracket.widdershins` and `bracket.clockwise`. It is recorded as
  lastArrival's clockwise successor and firstDeparture's widdershins successor.
- **A cut** (`cutSegment`) is two pending births. `before` goes between `piece.from` and `bracket.clockwise`, `after`
  between `bracket.widdershins` and `piece.end`. Both successors are recorded, and `divisions[before] = {edge, position,
  after}`.

**Each writer's own order of read, retire and link is a hard constraint:**

| Writer | Order |
|---|---|
| `linkPairCollapse` | Throws unless the two are clockwise neighbours; bracket; retire both; gap |
| `linkVertexToVertex` | Both brackets read first; retire both; gap `first`, gap `second` |
| `linkSplit` | Struck piece on the instigator's ring; bracket; retire the instigator; cut. It divides a ring when instigator and segment share one, and joins two rings when they do not: the same rewrite |
| `linkMergeGap` | Bracket; gap. No retire: the merge retires its arrivals after every gap is linked |
| `linkMergeGapOnWall` | Struck piece, with the striker's ring the union of the rings through both arrivals; bracket; cut. No retire |

`struckPiece` reads a segment named at the layer's start through the layer's records. It reads each end through its
successor (`successorOn`, one lookup, never a walk), then walks this layer's cuts of that edge (`divisions`) into
pieces, then applies the piece rule (§3.4, rule 6). **`MAX_CUTS_WALKED = 64`** bounds that walk. Only a cycle of cuts,
made by broken links, reaches it, and the walk then ends where it stands.

### 5.4 `orbit`

`orbit(next, start)` yields the ids after `start` round its ring. **It stops at `NOT_LIVE`, or before any id already
yielded, `start` included.** It walks `ringThrough`, `droppableBirths`, `birthsClosedAtOneNode`, `partitionArc` and
`ringsOfWavefront`. This revisit guard replaced the hop caps of `partitionArc` and `droppableBirths`. It differs from
them only on links already broken; that is the implementer's reading and is not measured. In C++, a visitor or a small
iterator with a visited set will do.

### 5.5 `context.step`

`StepScope {members: ReadonlySet<number>}` is set by `beginStep` at the top of `handleAlgorithmStepInput`, before the
step's rings are read. `endStep` clears it in that function's `finally`. It is null between steps.
`validateSplitReachesEdge` reads it, and so does `refuseStep`, which names the members. One step at a time per context,
never nested: in C++ an optional on the context, set by a scope guard.

### 5.6 `context.probe`

`WavefrontProbe` has four optional callbacks: `stepBoundary`, `solveFinished`, `flatRingClosed` and
`thirdFrontResolved`. Each context copies it once at construction from the process-wide install, `setWavefrontProbe`.
**It is null in every production solve**: tests install it, and every install only records. A port can omit it without
changing any answer.

## 6. The public API at `6e3ee95`

The barrel ([index.ts](../../packages/core/src/index.ts)) has four groups: **Solve**, **Consumers**, **Diagnostics**
and **Internals**, 446 names in all. Removed since `f7b6091`: `NO_COLLISION_SENTINEL` and `hasInteriorLoop`.

```ts
solveSkeleton(vertices: Vector2[], options?: SolveSkeletonOptions): SkeletonSolveResult
solveSkeletonStepped(vertices: Vector2[], options?: SolveSkeletonOptions): SteppedSkeletonSolveResult
/** @deprecated */ runAlgorithmV5(nodes, options?: PerceptualFloorOptions & WeightOptions): StraightSkeletonSolverContext
/** @deprecated */ runAlgorithmV5Stepped(nodes, options?): SteppedAlgorithmResult

SolveSkeletonOptions = PerceptualFloorOptions & WeightOptions & HoleOptions
                     & { normaliseWinding?: boolean /* default true */; noiseFloor?: number }
HoleOptions          = { holes?: readonly SkeletonHole[] }
SkeletonHole         = { vertices: readonly Vector2[]; weights?: readonly number[] }

SkeletonSolveResult  = { graph; context | null; complete; diagnostics; normalisation;
                         weights /* every loop's, in exterior id order */; loopMaps: SkeletonLoopMap[] | null }
StraightSkeletonGraph gains   loops: SkeletonLoop[]       // { start, count }
SkeletonLoopMap      = { vertexToNode: number[]; edgeToEdge: number[]; reversed: boolean }
SteppedSkeletonSolveResult = { snapshots: StraightSkeletonGraph[]; result; firstFailedSnapshot: number | null }
```

**Internal contracts you will meet:** `StraightSkeletonSolverContext` gains `wavefront`, `step` and `probe`.
`GraphHelpers.validateSplitReachesEdge` returns `WavefrontSegment[]` where it returned `boolean`, and
`GraphHelpers.wavefrontVertexAt(bisectorId, time)` is new. `SplitEvent` carries a required `struckSegment`. Every
handler returns `AlgorithmStepInput[]`.

## 7. Status types for the port

### 7.1 `SkeletonInputRefusal`

`class SkeletonInputRefusal extends Error {kind; loop?; index?}`, in
[input-refusal.ts](../../packages/core/src/straight-skeleton/input-refusal.ts). `loop` is 0 for the outline and `k+1`
for the caller's hole `k`. `index` is the caller's own vertex or weight index, before any renumbering. Its messages are
unchanged from the plain `Error`s it replaced, and `name` is left as `"Error"`. **It is thrown before any solve runs.**
`refuseInLoop` rewraps a per-loop refusal with the loop and the `Hole k: ` prefix.

| Kind | Condition | Thrown by |
|---|---|---|
| `too-few-vertices` | A loop has fewer than 3 vertices | `assertLoopIsSolvable` (`loopSolvabilityComplaint`) |
| `non-finite-vertex` | A coordinate is not finite; the first such vertex is named | `assertLoopIsSolvable` |
| `weight-count` | Weights given, but their count ≠ the loop's vertex count | `resolveWeightArray`; `initBoundingPolygon` |
| `weight-not-finite-positive` | A weight is not finite, or ≤ 0 | `assertWeightsAreFinitePositive` |
| `weight-ratio` | Over every loop, `max/min > maxWeightRatio(δ)`, about 9.95e7 at the library floor. No loop or index; the message names both extremes | `assertWeightRatioIsInContract` |
| `weight-change-without-corner` | The weight changes at a vertex whose turn sine is below `minWeightTurnSine(δ, Δw / slowest)` | `assertWeightsChangeOnlyAtVisibleCorners` |
| `mis-wound-loop` | `normaliseWinding: false`, the input has holes, and a loop is wound the wrong way | `prepareBoundary` |
| `loop-conflict` | `findLoopConflict` finds a conflict (§3.1, rule 7), or a mis-wound hole is degenerate | `prepareBoundary` |
| `loop-table` | A caller's loop table does not tile the nodes, or has a count below 3 | `validatedLoops` (`initBoundingPolygon`) |
| `holes-on-legacy-entry` | Non-empty `holes` on `runAlgorithmV5` (thrown) or `runAlgorithmV5Stepped` (returned on `error`) | `legacyHolesComplaint` |

Core's tests assert the message text and never `.kind`. A port that takes the kinds as an enum should add a kind-level
test. Whether these ten names are final is open (§13).

### 7.2 Diagnostics

`SkeletonDiagnosticKind` has 14 members, declared in `types.ts`. The last seven are new since `f7b6091`.

| Kind | Blocks `complete`? |
|---|---|
| `winding-normalised`, `vertices-canonicalised`, `self-intersecting`, `coaxial-completion`, `causality-violation`, `holed-unculled-self-loop` | No (`INFORMATIONAL_DIAGNOSTIC_KINDS`) |
| `step-failure`, `unresolved-edges`, `simultaneous-across-rings`, `multi-ring-step-refused`, `holed-topology-violation`, `holed-equal-time-violation`, `holed-time-order-violation`, `holed-planarity-violation` | Yes |

`complete = !diagnostics.some(isBlockingDiagnosticKind) && graph.interiorEdges.length > 0`. `requireProjectableResult`
throws on an incomplete result, so the consumers refuse it. **The order of diagnostics on a result** is: the boundary's
reports, per loop; then the step failures; then the solve's own diagnostics, which include the `refuseStep` pushes; then
causality; then `unresolved-edges`; then the holed guard's findings.

### 7.3 How a step refusal reaches the caller

`refuseStep` pushes a diagnostic of kind `simultaneous-across-rings` or `multi-ring-step-refused` and throws.
`stepAlgorithm` catches the throw for that one input and records a `step-failure` with identical detail. The refused
step leaves no child, so its bisectors end untargeted and `unresolved-edges` follows. **Nothing is thrown to the caller
of `solveSkeleton`: the refusal is a diagnostic on an incomplete result.** A refusal comes before the layer changes any
link, node or acceptance. The legacy `runAlgorithmV5` has no diagnostics channel, so there the step is silently
skipped.

### 7.4 Building-shell's `IslandRefusal`

`class IslandRefusal extends Error`, in `apps/building-shell/src/errors.ts`, with `name = 'IslandRefusal'` and the fields
`island` (its index in the Building's comps), `at` (the outer loop's vertex 0), `holes`, `kind: RefusalKind`, `reason`
(the cause in the user's terms) and `detail` (the solver's own message). `solveRoofParts` throws it with the message
`solveRoofParts: island <i> at (<x>, <y>) with <h> holes cannot be roofed: <cause> [<kind>: <message>]`. `planBuilding`
prefixes `<label> storey <n>: ` and keeps the class. **The roof classifies by type and kind, no longer by substring**
(BSA.D363).

| `RefusalKind` | From | Cause text |
|---|---|---|
| `door-loops` (new) | `loop-conflict` | "two of the island's loops touch or cross, which the roof solver does not take yet" |
| `door-turn` | `weight-change-without-corner` | "…a pitch may change only at a visible corner" |
| `door-ratio` | `weight-ratio` | "its walls' pitches differ by more than the roof solver takes" |
| `door-other` | `weight-count`, `weight-not-finite-positive` | "the roof solver refused its input" |
| `threw` | the other five input kinds; any other throw; a `computeStrips` throw | "the roof solver failed" |
| `unmapped` | A strip maps to no wall, or `loopMaps.length ≠ 1 + holes` | "a roof face lies on none of the island's walls" |
| `strip-missing` (new) | Strip count ≠ solved edge count, an edge with 0 or 2+ strips, or a strip of fewer than 3 points | "a wall has no roof face, or more than one" |
| `incomplete` | `complete: false`; **or, on a holed island only, any `causality-violation`** | each blocking diagnostic, through `DIAGNOSTIC_CAUSES` |

`REFUSED_BY_THE_ROOF = 'causality-violation'` is the one kind the roof reads differently from core: informational in
core, refused on a holed island. On a single-loop island the roof counts it and continues. `strip-missing` applies to
single-loop islands too, though no strip was empty in 14,626 measured. One narrow difference from the old substring
classifier: a throw that is not an input refusal and whose text contains "eight" or "ratio" was `door-other` and is
now `threw`. No constructed input reaches one.

## 8. Known defects a port inherits

### 8.1 The nine red-by-design tests

Under BSA.D266 and BSA.D336, a defect is either a red test of the correct result with an open issue note, or a named
guard with a test green on it. These nine are of the first kind.

**The port does not carry these nine tests** (BSA.D373, the user's ruling, 2026-11-19). In a C++ suite heading past
10,000 tests, a standing red would only be noise. They are left out, never inverted: do not write a test that is green
on the defect, such as an expected failure or a pinned wrong answer, because it would turn red when the defect is
cured. The open issue note is the record of each defect. When a cure lands upstream, its test turns green here, and the
handoff that carries the cure brings that green test to you. The named guards of §8.3, with their green tests, are
still yours to port.

| Test | File | Input | What the solver does | Issue |
|---|---|---|---|---|
| `1. weighted holed … (fuzz 199)` | `weighted-time-order.test.ts` | Weighted outline of 5, one weighted hole | Edges 26 and 29 run backwards in time; the holed guard makes it incomplete | [weighted-edge-runs-backwards](./ISSUE-skeleton-weighted-edge-runs-backwards-in-time.md) |
| `2a. weighted holed, a step failure (fuzz 800)` | same | Weighted outline of 5, one hole | "Unable to generate any collisions" | same |
| `2b. … refused after a missed corridor event (fuzz 139)` | same | Outline of 8, two weighted holes | A corridor event is missed; the ring left crosses itself and is refused | same |
| `3a. weighted single loop … (fuzz 147)` | same | Weighted single loop of 7 | Complete, but bisectors 16 and 17 run back in time. Confirmed cause: a secondary reflex bisector is never asked for splits | same |
| `3b. weighted single loop, incomplete (fuzz 138)` | same | Weighted single loop of 8 | Step failure; four edges unresolved | same |
| `no interior edge that is not culled ends at its own source` | `straight-bisector.test.ts` | 16-vertex single loop, seed 795 | Edge 43 is an un-culled self-loop between two collinear walls; complete, with no diagnostic | [straight-bisector-between-collinear-walls](./ISSUE-skeleton-straight-bisector-between-collinear-walls.md) |
| `two holes in an outline with two wings solve completely` (K3) | same | Seed 10, two holes | A ring of two straight bisectors the pair handler cannot close | same |
| `three holes in a row in a long rectangle solve completely` (K3) | same | Three holes in a row | The triangle handler fails | same |
| `solves complete, with a sound roof` (`uniform-1-129`) | `apps/building-shell/tests/holed-grid-fuzz.test.ts` | A grid draw at 30°, two holes | A ring of two straight bisectors between collinear west-facing walls; step failure | [grid-draw-straight-bisector-pair](./ISSUE-skeleton-grid-draw-straight-bisector-pair.md) |

Two single-loop defects are among these: 3a, 3b and the self-loop. The weighted defect occurs in 4.25% of weighted
single loops and 10.5% of weighted holed solves (BSA.F102). **A cure changes how single-loop events resolve, so each is
the user's to rule** (BSA.D301, BSA.D309). The umbrella note on collinear walls is partly stale. Its K1 test has been
green since `ec96bc4`, and its diagnosis of K1 still describes the old edge-id tie-break.

### 8.2 Open issue notes

Four are open: the three named in §8.1 and
[ISSUE-skeleton-three-run-vertex-event-refused.md](./ISSUE-skeleton-three-run-vertex-event-refused.md) (§8.3). The eight
resolved notes since `f7b6091` each carry `verified_by`. Their cures are the rules in §2 and §3, and the tuck and holed
roof in §10.

### 8.3 Valid inputs still refused by name

| Refusal | Condition | Kind | Specimen | Green test |
|---|---|---|---|---|
| Node 5, decision 21 (`pairwiseLayerRefusal`) | A merge across rings that is not one run on each of two rings: three runs or more, two runs on one ring plus a third ring, or a run that is its whole ring | `simultaneous-across-rings` | **`uniform-1-523`** and **`uniform-1-1977`**: a wing's two root corners and a courtyard's corner meet at one point at `t = 100`. The wing's corners are two runs on the joined ring | `holed-simultaneous-rings.test.ts` "the refusal specimen…"; `holed-roof.test.ts` `GridDraw523`, `GridDraw1977` |
| Decision 21, second clause | Merges that share a bisector, plus an event across two rings | same | none kept | none by text |
| Decision 22 (narrowed by BSA.D367) | A third-front meeting in a layer **not** resolved whole | same | none kept | none by text |
| Flat-ring spec decision 44 | A third-front meeting the facing test cannot resolve (§3.5, rule 6) | same | none kept | `wallFacingGap` unit tests |
| Flat-ring spec decision 28 | A flat-by-area ring that fails `flatRingVerdict` | `multi-ring-step-refused` | `Holed A` jittered, seed 0 (`not-one-line`) | `holed-flat-and-third-front.test.ts` |
| Join and divide, decision 16 | A ring that crosses itself, is degenerate, or whose inner witness lies near or outside every outer ring | same | weighted fuzz 139, which is red test 2b | `holed-join-divide.test.ts` (the crossing clause) |
| Join and divide, dispatch | A multi-ring step with a ring of fewer than 3, or with no event | same | none kept | none by text |

**The issue note for the three-run refusal** is the first row's: the true skeleton is not derived, and a cure would
need an angular pairing round the node. Building-shell's `HOLED_REFUSALS` holds the two grid draws as `GridDraw523` and
`GridDraw1977`, refused through `IslandRefusal` with kind `incomplete`, the skeleton kind carried in the message.
`HOLED_REFUSAL_ISSUES['multi-ring-step-refused']` points at a resolved note, and no entry uses that kind (BSA.D368).
**The holed guard's known misses** are collinear overlaps and T-junctions: 7 on exact input and 29 on jittered input,
listed in the umbrella note.

## 9. The tie-break's parity risk (BSA.D347)

**The user kept stage 2 of BSA.D335 on 2026-11-15**, over reverting to edge-id order and over diagnosing first.
`inPlaceOrder` compares float64 positions against single-linkage cuts at δ. An ulp of difference in a coordinate near a
cut can move an event to another column or cell and swap the ids of the nodes it creates. One ulp flips it on a
synthetic pair at the floor (BSA.F109). Stage 1's `> δ` test along a ray has the same property, more weakly.

**So a byte comparison of node numbering between the TypeScript and the C++ is at risk wherever the pairwise fallback
meets such a tie.** This is the lead's reasoning, not a measurement. FMA contraction, a different `hypot` or a different
evaluation order are the likely sources (your roadmap decision 20 governs contraction).

**Exposure:**

- **None on the rosters.** The fallback runs on zero layers of `FULL_CORPUS`, `HOLED_TEST_POLYGONS`, the weighted roster
  and the off-edge cells at default options. Their digests, and the building-shell goldens, did not move under either
  stage (BSA.F108).
- **Present on the along-edge jitter cells, the fuzzes and the tie fixtures.** In 160 rotated along-edge solves, 100
  renumber under place order and 113 under edge-id order.
- **The order is not purely cosmetic.** `alongedge:plus:k4:s47514` at 1e-3 is a tree under place order and not under
  edge-id order, for a reason nobody has traced (BSA.F110).

`fallback-place-order.test.ts` is the one test that pins numbering by place. Compare geometry, not ids, on any input
that reaches the fallback.

## 10. The building shell since `adf5dac`

The shell's own decision record is [building-shell-prototype-decisions.md](./building-shell-prototype-decisions.md)
with [building-shell-gable-rise-proposal.md](./building-shell-gable-rise-proposal.md),
[building-shell-gable-stretch-settings-decisions.md](./building-shell-gable-stretch-settings-decisions.md) and
[building-shell-holed-roof-decisions.md](./building-shell-holed-roof-decisions.md). **The port has none of what follows
as code.** It had the rules up to `888c556` by message, as context.

### 10.1 Rules that reached the port only as context, up to `888c556`

- **Form per extent and gable rises** (gable rise decisions 1 to 21; BSA.D203–D211). `extentsOf` and `unionWallExtents`
  in `src/ring-forms.ts` cut each union wall at every Ring side end and run end on its line. On each piece the
  lowest-index Ring whose side lies there wins. When every extent is gable, the wall is a whole-wall gable at the pitch
  of its lowest-index extent. Otherwise the wall is a hip at the pitch of its lowest-index hip extent, and each gable
  extent is a **rise**: one more gable `Piece`, built outside the roof solve by the unchanged `gablePiece`. A rise's
  limit comes from walking inward over the hip roof to the first falling face that is in the finished building and not
  replaced by a gable over the walk line. A rise that meets a gabled wall runs to it and ends there. **A rise whose
  lowest cap is at or below `RISE_MIN_CAP_CM = 5` above its plate builds no piece.** A None side that wins its own
  extent is refused.
- **Claimed bands** (BSA.D218–D224). A gable belongs to the Ring side that asked for it. Algorithm B keeps a line extent
  exactly where the claimed bands that count on it tile its span end to end, within `ALONG_EPS = 1e-9`, all at one pitch
  and none standing apart. Otherwise the extent's walls become hips and each band is a rise. A claimed band on no union
  wall is still built, as a covered rise.

### 10.2 Rules that never reached the port

- **The two-pitch sub-rule is removed** (BSA.D264, `51a233e`). An extent claimed gable at two or more pitches is given
  up, and each band becomes a rise at its own Ring's pitch.
- **Per-stretch gable settings** (settings spec decisions 1 to 25, `32eeb2a` to `e2052d9`). A gable stretch carries
  `maxHeight`, `limit` (only `ridgeSlope`), `facing` (`centreLine`, `whole` or `split`) and `apart`. The defaults
  reproduce the old roof byte for byte. A hip run carrying any setting is refused. **For your exporter (BSA.D256 M1): a
  stretch standing apart that the file splits into several runs builds several gables, because `input@1` cannot group
  runs.** Do not split such a stretch.
- **Fully internal Rings are dropped** (BSA.D271, `8025ead`). `internalRings` in `src/fixture.ts` tests Rings from the
  last index down. A Ring is dropped when, on every storey of its extent, its rectangle lies within the union of the
  Rings still kept. A Ring of zero area or zero storeys is dropped. No other Ring is renumbered.
  `ShellReport.droppedRings` lists the dropped Rings, ascending, as the file's model indices when the shell is built
  from `input@1`. **`BandPitchConflict` and two others are replayable goldens with a dropped Ring**, so a port without
  the drop builds an extra Ring there.
- **The union tuck pass** (BSA.D277, `150e45c`, in `unionRawParts` in `src/union.ts`). The pipeline runs union, clean,
  imprint, then `findTucks`, `cutTuckOutlines`, the re-tag, and `labelTucks`.
  - `findTucks` finds tucks on each plane covered from both orientations and holding a fold: a point is in a tuck where
    triangles of both orientations hold it.
  - The tuck's outline is cut through both layers. Every triangle whose centroid lies in the tuck takes **`kind:
    'Tuck'`**, keyed by `(Tuck, storey, oriented plane)`.
  - A Tuck face carries no Cells. Its loops are left whole, and a manifold edge between two Tuck faces is no ShellEdge.
  - A rim is read through the tuck: one ShellEdge is formed between the real faces on either layer.
  - **New hard error:** a fold between two faces that are not both Tuck. `ShellReport.tucks` counts tuck regions per
    plane.
  - Only `U8Seed6h300` holds a Tuck, and it is not replayable.
- **The holed roof** (holed roof decisions 1 to 59, BSA.D321–D327):
  - **The courtyard cut is deleted.** `Form` is `'hip' | 'gable' | 'mono'`. `courtyard.ts`, `selectCut`,
    `spliceCourtyard`, the cut piece and the Internal gable zone are gone, along with four cut hard errors.
  - **The holed `Comp`** is `{walls, outer, holes}`. `Wall` gains `loop` (0 is the outer loop, `k` is hole `k−1`) and
    `edge`. Walls run outer first, then each hole. The outer loop is counter-clockwise and the holes clockwise, so every
    left normal points inward.
  - **Hole ownership:** each hole joins the outer loop of least area that contains its vertex 0, by `pointInPoly`. The
    roof does not call core's `groupLoopsByNesting`, which refuses `GapAligned` and `GapOffset`.
  - **The solve** is `solveSkeleton(outer, {weights: w[0], holes: holes.map((h, k) => ({vertices: h, weights:
    w[k+1]}))})`, with `w[k][j] = 1 / tan(pitch)`. Strips are mapped to walls through `loopMaps[loop].edgeToEdge`.
    Every solved edge has exactly one strip, and every strip at least 3 points (`strip-missing`).
  - **On a holed island a `causality-violation` refuses.** Every wall takes its own union wall's pitch, a courtyard
    wall's included, so a mixed-pitch courtyard is roofed by the weighted holed solve.
  - **Algorithm B with no cut** (`src/roof/wall-line.ts`): `extentOf` takes breaks from every loop's vertices, and
    `farWall` breaks a tie by wall order.
  - **Raw solids:** a holed island's hip solid stands from the floor, and an island with no hole has its bottom at the
    plate (decision 25 reversed, BSA.D326). A gable piece's footprint trim includes the holes.
  - **Numbering:** walls are numbered storey-wide in Comp order, outer loop then holes. On a holed island and every
    later island, wall ids, plane ids and faceID order move, as a bijection.
  - **Closed-form oracle:** an all-hip island at one pitch θ has `z(p) = plate + tan θ · d∞(p)`, where `d∞` is the L∞
    distance to the nearest wall.
  - **Eleven holed goldens also need core's flat-ring and third-front rules** (§3.5). A C++ skeleton without those rules
    refuses them.

### 10.3 Wire format

- **`input@2`** (§1.4): `schemaVersion` is 2, and `FShellWireSolvedRun` gains `maxHeightCm` (≥ 0, where 0 means none),
  `facing` (`'CentreLine' | 'Whole' | 'Split'`, default `CentreLine`) and `bStandsApart` (default false). `limit` is not
  on the wire. **Every `.input.json` changed, and only by these three keys and the version.** A version-1 file still
  reads.
  - The reader's "side j's runs disagree" is narrowed to "hip runs disagree in pitch". A run that is not GableEnd and
    carries a setting is refused.
  - The None-winner refusal is per extent, and its message gains `over [lo, hi]`.
  - `cppReplayabilityOf` gains the reason `BUILDS_A_RISE`.
- **Shell golden:** `report` gains `tucks` and `droppedRings`, in this order: `conflicts, survivingInternal,
  unclassifiedEdges, cheeks, tucks, partialCells, newEdgeKinds, newConventions, droppedRings`. A face's `tag.kind` may
  be `'Tuck'`.
- **Union golden:** the keys are unchanged. `unionOutput` is the mesh after the tuck cut, and its tags may carry `Tuck`.
- **Manifest:** `building-shell/golden@1`. The residue classes retired by this work keep their names so that the schema
  still accepts them.

### 10.4 The golden set

| | `adf5dac` | `6e3ee95` |
|---|---|---|
| Fixtures | 73 | 108 |
| Replayable, clean | 52 | 56 |
| Replayable, defect | 8 | 2 (`ApexEdge5`, `BridgeOverBlockAt45`) |
| Replayable, throwing | 4 | 0 |
| Not replayable | 9 | 50 |

- **Renamed** (holed roof decision 47). Git detects no renames, because each file's `fixture` field changed:

  | At `adf5dac` | At `6e3ee95` |
  |---|---|
  | `CutPitchConflict` (×3) | `BandPitchConflict` (×3) |
  | `CutOvershootProbe` | `OffCentreCourtyard` |
  | `SplitBandFreeCut` | `SplitBandMixedPitch` |
  | `SplitBandFreeCut45` | `SplitBand45` |
  | `CourtyardJutCutSwapped` | `CourtyardJutSwapped` |

  All are replayable and clean. A renamed input differs from its old file only by its name, the three wire keys and
  the version.
- **Of your 30 vendored goldens:**
  - Four `Port*` goldens and `AsymmetricLScrambled`, plus six Ring-conflict goldens (`PitchRingConflict` ×3,
    `StoreyRingConflict` and its `FileReversed`, `OverlapRingConflictSwapped`): the same geometry, with new keys only.
  - `HoleRingConflict` (×3), and the four renamed `CutPitchConflict` and `CourtyardJutCutSwapped` goldens: content
    changed, still replayable.
  - **Twelve are no longer replayable, because they build a rise:** `DistantRingConflict`, `FlushRingConflict` and
    `ThreeRingConflict` (×3 each), and `OverlapRingConflict`, `OverlapRingConflictFileReversed` and
    `StoreyRingConflictSwapped`. Their input files are deleted.
- **New and replayable:** `FlushT`, and the 15 holed goldens: `CourtyardWingsBothSides`, `CourtyardJutWing`,
  `TwoCourtyards`, `CourtyardInCourtyard`, `CourtL`, `JutMidWall`, `BandRunsOnPastWing` and its `MirrorY`,
  `JutAlignedS`, `JutAlignedN`, `JutBelowWing` and its `MirrorY`, `TwoHolesProbe`, `TwoCourtyardsDraft` and
  `CourtL-draft`. The last eleven need §3.5.
- **Removed:**
  - `Court23Seed6h250`, `Court25Seed1h250`, `SplitCourt10Seed2h250`, `Court35Seed11h250` and `SplitCourt9Seed7h250`:
    their residue classes emptied.
  - `Court14Seed1h250`, replaced by `Court14Seed7h250`.
  - `SB400-600B100S500g60r0`, re-authored as `…r024`.
- **Changed only by the new keys:** 70 files. For an input file, the new keys and the version. **Changed in content:** 21 fixtures, shell and union both. These are
  every courtyard golden (holed roof) and the Ring-conflict goldens (form per extent). Of the 20 courtyard goldens, 17
  changed in numbering only. `CutOvershootProbe` and `CourtyardAt22.5-45s` each lose a surviving Internal face and
  three Unclassified Edges, and `Court14Seed7h250` loses a Cheek and a Gable (BSA.D325).

### 10.5 `src/roof/`

Only the holed roof and the entropy pass touched it, and `surface.ts` is untouched. In `model.ts`, `Form` loses
`'cut'`; `Comp` loses `ring` and gains `outer` and `holes`; and `compLoops`, `loopWalls`, `RawComp` and `PinchError`
are new. In `skeleton.ts` the solve takes holes, matches walls through `loopMaps` and classifies by kind. In `algoB.ts`
the cut branch of `buildPieces` and `literalCut` are deleted, `extentOf`, `endWall` and `farWall` move to
`wall-line.ts`, and `solveRoofParts` throws `IslandRefusal`. Copy-integrity still pins the tally `pass 44, cheek 6,
fail 3` and its 53 verdicts.

## 11. What to port, and what each piece needs

**For a single-loop roofline to match the reference again:** §2 entire. The pieces are the stored links
(`wavefront-links.ts`, `layer-links.ts`), the step scope, face-closure acceptance and the same-node rule, the two
ordering stages (`event-order.ts`), and the causality check by times. The first handoff's `canonicalisation.ts`, which
it marked as needed for rooflines, is a prerequisite you already have.

**For holed roofs:** §3, in roadmap order. Node 1, the links, comes first, because every later node reads rings from
them. Then the loop input and boundary; join and divide; simultaneous rings; the holed guard; the consumers; and flat
rings with the third front, which eleven holed goldens need. Node 8 is not built (§3.9).

**For the shell:**

- §10.2's Ring drop and tuck pass, which change replayable goldens and the report;
- the holed roof, which needs the holed skeleton;
- the rises, claimed bands and settings, which are needed before the 50 rise-building fixtures become replayable.

**The conformance kit adds:**

- `wavefront-order*.test.ts` (W1–W4 at every boundary, through the probe);
- `skeleton-edge-acceptance.test.ts`;
- `skeleton-loops-input.test.ts` (refusals, gate 46);
- `holed-join-divide.test.ts` (Holed F1 in closed form: 16 nodes, and 8 interior nodes at tabled times);
- `holed-simultaneous-rings.test.ts` (closed forms A to H);
- `holed-flat-and-third-front.test.ts`;
- `holed-guard.test.ts`;
- `weighted-causality-check.test.ts`;
- `near-first-rule.test.ts`;
- `level-ridge-tie.test.ts`;
- `solve-skeleton-stepped.test.ts`;
- `HOLED_PINNED_DIGESTS` in `full-graph-digest.test.ts`.

Every file is in `packages/core/tests/straight-skeleton/`. The invariant tests port without translation, and the
closed forms port as numbers. A digest ports only with bit-identical arithmetic. **Leave out the nine red-by-design
tests of §8.1** (BSA.D373):

- `weighted-time-order.test.ts` entire: its five tests are the five red ones.
- Three tests of `straight-bisector.test.ts`: `no interior edge that is not culled ends at its own source`, and `two
  holes in an outline with two wings solve completely` and `three holes in a row in a long rectangle solve completely`.
  The same file's `K1: the skeleton is a tree and no two of its arcs overlap` has been green since `ec96bc4`, and is
  ported, along with its `overlappingArcs` instrument check.
- Building-shell's `uniform-1-129` case in `holed-grid-fuzz.test.ts`.

## 12. Where the spec and the code differ

1. **BSA.D309:** clearance is bounded by the slowest wall, `w_min·t`, not by `w·t` per wall (§2.3).
2. **BSA.D318:** the collinear-overlap half of the planarity check is not built (§3.6).
3. **Join and divide, decision 16:** the code refuses a self-crossing ring before reading its area, which the decision
   does not list (BSA.D309 added it). The code also tests an inner ring's witness against every outer ring, containing
   or not.
4. **Simultaneous rings, decision 22:** it governs only a layer not resolved whole (BSA.D367). A layer resolved whole
   goes to the third-front rule.
5. **Flat rings, decision 17:** `node-off-stretches` is removed (BSA.D351).
6. **The piece rule's fallback** goes beyond the spec text (BSA.D314; §3.4, rule 6).
7. **The prototype's spec decision 3** still states the whole-wall form rule. The code follows the gable-rise proposal
   and the settings spec.
8. **Holed roof decision 16's cause texts** differ from the code's `DIAGNOSTIC_CAUSES` wording. The code's text is what
   a refusal carries.

## 13. Open for the user, and for the port lead

None of these is decided here.

- **Whether the ten `SkeletonInputRefusal` kinds keep their names** before the port takes them as an enum (BSA.D363
  accepted them as the implementer's coinage).
- **The weighted defect**, whose cure moves single-loop events (BSA.D309). BSA.F115 shows the primary-only rule could be
  relaxed narrowly, at zero offset.
- **The collinear-walls family** (K1, K3, the self-loop, K2), whose cure changes one-ring steps (BSA.D301).
- **A holed guard for single loops**, recommended in BSA.D314 and not built.
- **The along-edge class with canonicalisation off** is still wrong below magnitude 0.1 (BSA.F110).
- **The limit defaults of gable rise decisions 11 and 12** are still provisional (BSA.D204).
- **The fixture sidecar's shape for holes** (§1.5).

## 14. Flags: what this document interpreted

- **The two sync points** are read from the port's notes: the vendored README's "C++ port conforms to `f7b6091`", and
  the building-shell specs' "at `adf5dac` only". If a later sync happened that those files do not record, the delta
  here is too long, never too short.
- **The figures in §2's table, and every count in §10.4**, come from the implementers' measurements recorded in the
  journal or from a researcher's diff of the two manifests. None was re-run for this document. The suite figures are
  BSA.F122's.
- **The C++ column of §4** is the first handoff's §3.16. `causality-check.ts` had no row there, and its mapping to
  `SkeletonCausalityAudit.h` is inferred from that handoff's §4.1.
- **Four renames in §4.8** are inferred from commit messages and not confirmed by reading both bodies:
  `firstIncidentParentEdge`, `nodeOffset`, `DerivedArrival` → `WallReading`, and `assertVerticesAreFinite`.
- **§5.2's two risks**, the identity-keyed maps and the unsettled layer on a throw, are read from the code and not
  exercised.
- **§9's risk** is the lead's reasoning in BSA.D347. Whether the shell goldens' vertex or face order inherits skeleton
  node numbering was not checked. No golden byte moved under either tie-break stage, but that shows only that the
  rosters never reach the fallback.
- **BSA.D363 records building-shell at 9,887 passed and BSA.F122 at 9,886.** The one-test difference was not traced.
  This document uses F122's figure because its run was independent.
