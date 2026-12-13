---
title: "C++ port handoff: the building shell since 8687136 (covered-storey roofs, the Cell removal, crickets)"
type: technical-reference
area: building-shell
status: active
date: 2026-12-13
---

# C++ port handoff: the building shell since `8687136`

## 0. Scope and how to read

**Who this is for.** The Piste Perfect team that ported this repository's building shell to C++ at
`Source/PistePerfect/{Public,Private}/Buildables/ModularBuilding/Shell/`, its goldens vendored at
`Source/PistePerfectTestSuite/Fixtures/BuildingShellGolden/`, and its decision layer that MCF (modular-building-cell-free)
rebuilt without Cells and merged into the C++ `main` at `5a16153f1` on 2026-12-13.

**What it delivers.** BSA.D456 and BSA.D457. The user, 2026-12-13: wrap up the work finished through cricket placement and
write a hand-off for the C++ port covering the shell and massing fixes and the cricket code; **its lead subject is the bug
that started the arc, coplanar gables clashing where there should be one gable**, whose cure is the priority for the C++
codebase. The selective wall-top cap is deferred (BSA.D456), so the cap stands as built.

**How to read it.**
- §1 states the fork point and how to check it. Read it first: the commit the C++ side holds is **in this branch's
  history since the merge of `main`**, and that changes what a re-vendor means (§5.6).
- §2 is the coplanar-gable fix, written to be portable on its own, ahead of everything else.
- §3 is the rest of the shell and massing delta, by mechanism. §4 is the crickets, written from the landed code.
- §5 is the wire and the goldens, §6 the invariant kit, §7 the residual register, §8 what is send-ready and what waits
  on rises. §9 lists everything this document interpreted.

**What it is not.** It is not a journal. Every `BSA.D<n>` (decision) and `BSA.F<n>` (finding) is a citation into this
repository's building-shell arc journals; each is stated in place with enough of its content that you need not open
them. "Decision N" with no prefix is a decision of the covered-storey roofs spec,
[building-shell-covered-storey-roofs-decisions.md](./building-shell-covered-storey-roofs-decisions.md); "Cell removal
decision N" is one of [building-shell-cell-removal-decisions.md](./building-shell-cell-removal-decisions.md). Both specs
are `implementing`: built and verified, not merged.

**Where the contract is.** The specs state the rules; where a spec and the code differ, this document describes the code
at the branch head and says so (§9). Every claim about code names its file at `89d6ead` on
`feature/covered-storey-roofs`; every claim about history names its commit.

**One warning on citations.** `BSA.D369` to `BSA.D378` and `BSA.F123` to `BSA.F126` named **different entries on two
branches** before `main`'s tail was merged into this one (§1.4). The merge settled them in
[journal-ids.csv](./journal-ids.csv): this branch's entries keep their numbers, and the tail's take `BSA.D468` to
`BSA.D477` and `BSA.F154` to `BSA.F157`. Your own README cites "BSA.D374 to BSA.D376" for `riseReplayable`: those are now
`BSA.D473` to `BSA.D475`. Where this document cites one of the tail's entries it gives the new number.

## 1. The fork point

### 1.1 What the C++ side holds

- **Goldens:** your
  `Source/PistePerfectTestSuite/Fixtures/BuildingShellGolden/README.md` states every vendored file is at
  **`8687136`** (`8687136b1570094ddf83ebdcfba255a510295d5e`, 2026-11-20, "riseReplayable admits 40 rise goldens for the
  C++ port's node 13"). Its manifest carries `riseReplayable` on all 108 entries.
- **Rules:** your shell specs read the prototype through `cpp-port-handoff-02.md` (vendored at
  `Notes/technical-reference/proc-geo-ts/docs/`), which states the shell against `main` at `6e3ee95`, a `--no-ff` merge
  whose tree is `1c50a36`, plus `dc6cb83` (`input@2`); your rises spec
  (`Notes/buildables/building-shell-rises-decisions.md`, `completed`) reads `rise.ts`, `ring-forms.ts`, `storey.ts` and the
  goldens at `8687136`.
- **Your shell code is at the old premise.** `BuildingShellStoreyForms`
  (`Private/.../Shell/BuildingShellStoreyForms.cpp:12-45`) solves a storey's roof over `BuildingShellStoreyRings`
  (`BuildingShellDocument.cpp:26-38`), every Ring that holds the storey, and `BuildingShellClaimedWalls` takes no band
  clip. Nothing in your `Source/PistePerfect` names a cricket, a plate Ring, a stack top or a wall-top cover (searched:
  `[Cc]ricket|PlateRing|StackTop|WallTopCover` over `Source/PistePerfect`, no match). Your `FBuildingShell`
  (`Public/.../Shell/BuildingShell.h:52-65`) holds faces, ShellEdges, source spans, the net and rise planes, and no
  report.

So **the fork point is `8687136`**, and everything this repository did to the shell after it is the delta.

### 1.2 `8687136` is an ancestor of this branch

`8687136` lay on `feature/skeleton-holes`, in an 11-commit tail, `ccf3598..37c7a3f`, that was committed after `main`
merged that branch at `6e3ee95` and was not merged anywhere until the user ruled it (BSA.D465). The tail was merged into
`main` at `0ff4ed8`, and `main` was then merged into this branch (BSA.D467), so `8687136` is in this branch's history.
Check it:

```
git merge-base --is-ancestor 8687136 HEAD     # exits 0 on feature/covered-storey-roofs
git merge-base 8687136 HEAD                   # 8687136
git log --oneline ccf3598..37c7a3f            # the tail
```

That tail holds `dc6cb83` (the `input@2` bump), `8687136` (`riseReplayable`), `4163ee6` (the holed fixtures as JSON),
`a8ededa` (`cpp-port-handoff-02.md`) and journal entries.

### 1.3 The pipeline at `8687136` equals the pipeline at `1c50a36`

`git diff 1c50a36 8687136 -- apps/building-shell/src` touches the wire layer (`src/wire/`), `golden.ts`
(`riseReplayable`), the viewer, and comments only in `fixture.ts`, `provenance.ts`, `ring-forms.ts` and `shell.ts`. No
roof, union or step-4 rule differs. So the **behavioural delta is `1c50a36..89d6ead`**, and since the merge the wire and
the goldens' replay fields are **level** with yours:

- this branch writes `input@2` (`src/wire/input-types.ts:19`, `INPUT_SCHEMA_VERSION = 2`), the one version you read
  (`Public/.../Wire/BuildingShellInput.h:19`, refused otherwise at `BuildingShellReaderRefusals.cpp:130-135`);
- this branch's manifest carries `riseReplayable` on all 108 entries, and `riseReasons` on the 10 that are not
  `riseReplayable` (`golden/manifest.json`): 98 are `riseReplayable`, and 55 of those are `cppReplayable`;
- this branch's golden set holds 98 `.input.json` files, **the same 98 file names as yours, each byte-identical to
  `8687136`'s** (`git diff --stat 8687136 HEAD -- 'apps/building-shell/golden/*.input.json'` is empty).

The replay flags are not the same as yours at nine fixtures, because this branch's shell builds rises where `8687136`'s
did not, or the reverse (the entries differ, and the inputs do not):
- six are `cppReplayable: false` here, reason "a gable rise, which the C++ port does not build yet", where yours are
  `cppReplayable: true`: `NarrowUpperStorey`, `NarrowUpperStoreyGabled`, `PortNarrowUpper300`, `PortNarrowUpperGabled300`,
  `PortPokeOut250` and `PortPokeOut300`. The coplanar-gable fix made them build rises (§2.6). They are `riseReplayable`, so
  their inputs are in the set;
- three are `cppReplayable: true` here, where yours are `false`: `Court5Seed1h300`, `Court14Seed7h250` and
  `StoreyRingConflictSwapped`, whose rise the plate outline clips away;
- `BuriedRise` keeps `cppReplayable: false`, but loses the reason "a gable rise ...", since it builds none here.

**Measured size** of the delta: 133 commits from `1c50a36` to `HEAD`, 30 of them touching `apps/building-shell/src` or
`golden/`; `src` alone 54 files, +3,093/−1,743 (`git diff --shortstat 1c50a36 HEAD -- apps/building-shell/src`).
`packages/core/src/straight-skeleton/` is untouched in that range (core's only changes are the pen-retrace stroke work,
which you vendored on 2026-12-06), so **there is no skeleton delta**.

### 1.4 The journal id collision

`feature/skeleton-holes` held its own `building-shell-arc-journal-06.md` entries (decisions 369 to 373) and a `-07.md`
(374 to 378, findings F123 to F126), while this branch's `-07.md` opened at decision 369 and finding F123 too. The merge kept
both, this branch's `-07.md` as it was and the tail's as `building-shell-arc-journal-7.md`, and settled the ids in
[journal-ids.csv](./journal-ids.csv): the tail's ten decisions and four findings took the next free numbers. So, for example:
- `BSA.D374` is this branch's: the pins the covered-storey spec changes are rewritten to the new values; the tail's
  `riseReplayable` flag ("shown to replay by a port that builds rises, claimed bands and per-stretch settings"; true when
  the base replay conditions hold, each side's runs tile it, and every run end lies on the 50 cm lattice) is now `BSA.D473`;
- `BSA.D375` is this branch's: the user's rule that a gable runs its wall's full length under a covering storey unless it
  would rise through it (§2.3); the tail's rise limits, which are data-chosen policies with the floor cap and the wall-top
  cap as clean-geometry defaults that always apply, are now `BSA.D474`;
- `BSA.D371` is this branch's: each unit re-exports the goldens it changes, with every change attributed; the tail's
  ruling that the input file bumps to `schemaVersion` 2 is now `BSA.D470`.

The tail's own text still cites its entries by the old numbers: a `BSA.D374` inside a tail entry means the tail's entry,
which is now `BSA.D473`.

## 2. The coplanar-gable fix (decisions 1 to 16, and prediction 54)

### 2.1 The bug

Prototype decision 4 roofed **every storey as if it were the top storey** and let the union remove whatever lay inside the
storey above. The spec's opening measures what that does:

- **Nested gables.** A Ring over several storeys, gabled on a wall, builds a gable on that wall at every storey. Each lower
  one lies on the same vertical plane as the top storey's, inside it: a 1000 cm square at 45° over two storeys gives a
  62,500 cm² Gable of storey 0 inside the 250,000 cm² true gable. Two Gable identities on one plane is a coplanar clash
  where there should be one gable.
- **Plan merge.** A storey's roof is solved over every Ring standing on it, so a Ring that continues upward shapes the roof
  of a Ring that stops. In the user's draft `NarrowUpperStorey-draft.input (6)` the tower's 22.5° N wall flattens Ring 0's
  60° N slope by up to 207 cm.

**Your port has both today** (§1.1): `BuildingShellStoreyForms` reads every Ring holding the storey.

### 2.2 The rules

1. **A storey's plate Rings** (decision 1, `plateRings` in [cover.ts](../../apps/building-shell/src/cover.ts)) are the
   Rings whose top storey is n, less any whose rectangle storey n + 1's plan wholly holds (`rectWithinUnion` against
   `storeyRects(f, n + 1)`, in `endingOn`). The exclusion makes one Ring over several storeys build the same shell as the
   same Ring split into stacked Rings.
2. **A storey's roof is solved over its plate Rings alone** (decision 2). A Ring passing through the storey takes no part
   in its roof outline, its gable claims (`unionWallForms`, `claimedWalls`, `coveredBands`) or its skeleton.
   `roofForms(f, n) = storeyForms(plateRings(f, n), coverClip(f, n))` in
   [storey.ts](../../apps/building-shell/src/storey.ts).
3. **The wall prisms stand over every Ring on the storey** (decision 3): `StoreyPlan.wallBuilding = planOutline(f, n)`, the
   union outline of every Ring on storey n (`cover.ts`). `StoreyPlan.building` is the roof's outline. A storey has two
   Buildings now.
4. **`FaceTag.wall` indexes by kind** (decision 4, [tags.ts](../../apps/building-shell/src/tags.ts)): a Wall face's id
   indexes `wallBuilding.walls`; a Gable or Cheek face's indexes `building.walls`.
5. **A storey with no plate Ring builds no roof part** (decision 5): every storey of a multi-storey Ring but its top. Its
   roof Building has no island; its wall prisms stand.
6. **Plate Rings ending on one storey still share one solve** (decision 6), so a gable stretch under a neighbouring Ring of
   the same storey is still built (BSA.D243 rule 3: "a gable stretch is built even where a neighbouring Ring covers all of
   it at plate level").
7. **Cover, abutment and stack heights are read from the storey plans, never a Ring's own extent** (decision 7). A fixture's
   top storey is solved over the same outline as before (decision 8).
8. **A Ring the storey above wholly holds still has its authored sides checked** (`heldRings`, `checkedRings` in
   [ring-forms.ts](../../apps/building-shell/src/ring-forms.ts); BSA.D372: "a refusal does not vanish because a Ring is
   covered"). `planStorey` checks them before it solves.
9. **The parts follow the two outlines** (`buildStoreyParts`, `storey.ts`): one wall prism per island of `wallBuilding`,
   each followed by the hip solids of the roof islands standing on it (`wallIslandOf`), then the storey's wedges. This order
   fixes raw part ids and faceIDs. A holed hip solid's side takes the containing wall of `wallBuilding`'s `Wall` tag
   (`containingWall`, `hipSide`), so it merges with the prism as one identity, and is `Internal` where no wall of the wall
   outline holds it (a Ring passing through fills the roof island's hole there).

### 2.3 Where a wedge starts: the clip (decisions 13 to 16, BSA.D375)

1. **`wallTopCover`** (decision 13, `cover.ts`, `coverAt`) reads storey n + 1's plan `WALL_LINE_EPS` (0.01 cm) either side
   of the wall: `'covered'` where it holds the point just inside, `'abutted'` where it holds only the point just outside,
   `'exposed'` where neither. Only `'covered'` clips; an abutted wall top still starts its gable.
2. **`stackTopAt`** (decision 21, `stackTopOver`): the plate of the highest storey m ≥ n + 1 such that the plans of storeys
   n + 1 to m each hold the point, outlines included and holes' interiors not; storey n's own plate where storey n + 1's
   plan does not hold it.
3. **The clip** (`coverClip`, `clippedBand`, decision 14 as amended by BSA.D375). The user, 2026-12-12: "a gable runs its
   wall's full length where a higher storey covers part of the wall top, unless it would then rise through that storey".
   For each claimed band on a line:
   - cut the band at every corner, along the line, of every loop of every storey plan above n (not only n + 1's);
   - each stretch is covered where `coverAt` on storey n + 1's plan at the stretch's middle says `'covered'`;
   - take maximal runs of stretches of one covered-ness. An uncovered run is kept. A covered run is kept only if **every
     one of its stretches fits**: plate n + the band's profile's highest point over the stretch ≤ `stackTopAt` at the
     stretch's middle + `SHELL_TOLERANCE_CM` (0.01). Otherwise the whole covered run is clipped. All or nothing per covered
     run;
   - the band's **profile** is its gable claimed whole: a rake from each end at the end wall's pitch where that end is a
     convex corner of the storey's Building (`endWallAt` over `b.walls`), at the band's own pitch elsewhere; its highest
     point over a stretch is the higher end or the apex where the rakes meet (`highestOver`);
   - kept stretches that touch merge back into one band, each with the band's settings. A band nothing covers comes back
     whole; a storey with no storey above clips nothing (`keepWhole` in [rise.ts](../../apps/building-shell/src/rise.ts)).
   The clip runs **before** `claimedWalls` reads the bands (`claimedWalls`' `clip` parameter, `rise.ts`), so it governs
   algorithm B's gables, rises and covered rises alike.
4. **A clipped band follows the existing rules** (decision 15): algorithm B keeps an extent only where the bands tile its
   span; otherwise each band is a rise. A rise's rake at a clipped end takes the rise's own pitch, and the end wall's plane
   only at a convex corner (gable rise decision 10). **This is the one place the fix needs rises (§8.2).**
5. **Opposite gables are unchanged** (decision 16, BSA.D231 and BSA.D243 rules 1 and 2).

### 2.4 One identity on the wall: the covered zones (prediction 54, BSA.D416)

Prediction 54: no output Gable face of storey n lies on a stretch of wall top that storey n + 1 covers, so no end wall of a
stacked gabled Ring carries more than one Gable identity. The clip removes the gable where it would show; where a gable is
**kept** under a flush upper wall (2.3's fitting case), its face lies on the upper wall's plane. `coveredZones`
(`storey.ts`) makes such a face `Internal` over the span of every wall of every island of storey n + 1's plan standing on
that plane and facing its way, **cut or not** (`StoreyPlan.upper`, set by `withCutsAndEnds`; BSA.D416, ruling the Opus
audit's F4: "the flush upper wall is the outer surface whether or not its island cuts"). The covered zone wins over every
other zone (`gableGenerating`). The re-tag pass then gives an Internal output triangle the tag of a real face whose raw
triangles hold all of it (§3.3, item 5), so the upper Wall wins with no conflict.

### 2.5 Plate islands that build no roof (decisions 9 to 12)

1. **Covered** (decision 9): an island of the roof Building that storey n + 1's plan wholly holds builds no roof part,
   silently. The test is on plate area (`islandDrop` in `cover.ts`: the island's area less storey n + 1's `wallBuilding`
   is no larger than `NEGLIGIBLE_AREA_CM2` = 1e-4 cm²), never on wall tops, so a plate under a frame of Rings with an open
   well keeps its roof.
2. **Swallowed** (decisions 10 and 11): an island whose plate area outside storey n + 1's plan lies wholly under lower
   storeys' kept roofs **as solved** (the hip roof raised by algorithm B's gable pieces and rises, before any cut or ending;
   [kept-roof.ts](../../apps/building-shell/src/kept-roof.ts), `roofPatches`) by at least `SHELL_TOLERANCE_CM`, read
   exactly as clipped convex patches (`roofAbove`). It builds no roof part, its wall prisms stand, and it is named in
   `ShellReport.swallowed` as a warning. Two lower roofs may swallow an island together (BSA.D372).
3. **Bottom up** (decision 12, `withDrops`): a dropped roof swallows nothing.
4. Prediction 58, corrected by BSA.D372 and BSA.D453: `swallowed` names an upper storey only where its plate lies wholly
   under a lower roof that builds no gable on a wall top the upper storey covers. It is **empty on the whole golden set**
   (BSA.F125); its case is the test fixture `SwallowedTower`.

### 2.6 The fixtures that show it

Each layout below is stated in full, so you can build it without this repository. Ring notation is
`ring([x0, y0, x1, y1], baseStorey, storeys, defaultDeg, sides)`; storeys are 250 cm unless said; the files and tests are at
`89d6ead`.

**Test 37, the stack** (`COVERED_STOREY_FIXTURES` in [fixture.ts](../../apps/building-shell/src/fixture.ts); test
`test 37: the stack` in [covered-storey.test.ts](../../apps/building-shell/tests/covered-storey.test.ts)). A 1000 cm
square gabled W and E at 45°, in three forms: `StackedGableOneRing` (one Ring, storeys 0 to 2), `StackedGableThreeRings`
(three stacked one-storey Rings), `StackedGableOneUnderTwo` (one under a two-storey Ring). **All three build identical face
lists, and each end wall carries exactly one Gable identity, storey 2's.** This is the nested-gable bug's own case.

**Test 38, the split wing** (`test 38: the split wing`). `SplitWingOneRing`: `ring([0,0,1000,1000], 0, 2, 30)` beside
`ring([1000,0,1500,1000], 0, 1, 30)`; `SplitWingStacked`: the same with the two-storey Ring split into two stacked Rings.
**Same shell** (faces, Edges and report).

**Test 42, the front block** (`FrontBlock`): `ring([0,0,1000,1000], 0, 1, 30, {S: gable})` under
`ring([0,0,1000,400], 1, 1, 30)`. The S band `[0, 1000]` is wholly covered and clipped away; **no Gable face of storey 0
survives**, and no conflict.

**`NarrowUpperStorey`** (golden): `ring([0,0,600,600], 0, 1, 60, {S: gable})` under `ring([200,0,400,200], 1, 1, 45)`. The
clip gives `[[0, 200, 60°], [400, 600, 60°]]`: the gable claimed whole would stand 520 cm over the covered stretch against
the 250 cm stack. Algorithm B keeps no piece, and the two bands are rises, each with one rake from its clipped end at 60°
(`rake from 200 on y=0 x[0,600]`, `rake from 400 on y=0 x[0,600]`) and the end wall's plane at its convex corner. Tests
`a band covered in the middle is two bands...`, `bands that no longer tile the span are rises...` and `NarrowUpperStorey at
60 is clipped`.

**`TallerUpper`** (golden): the same at 30°. Its apex is 173 cm, under the 250 cm stack: **the whole gable is kept**
(`[[0, 600]]`), and the covered zone makes its face under the upper wall Internal. U2's re-export records it losing its
coplanar conflict (BSA.D406, prediction 54).

**`GableUnderTowerCorner`** (adopted from the user's draft 10): `ring([0,0,2000,2000], 0, 2, 22.5, {S: gable, N: gable})`,
`ring([1500,1500,3500,3500], 0, 1, 22.5)`, `ring([1600,1600,2200,2200], 0, 3, 18.5)`,
`ring([500,2000,1000,3000], 0, 3, 45)`. The tower covers Ring 0's N wall top over x 1600 to 2000, where the whole gable
stands at most 400 × tan 22.5° = 166 cm against the tower's 250 cm: **the N gable keeps its full length, and the N and S
gables share one ridge at x = 1000**, z = 500 + 1000 tan 22.5°. Storey 1's pieces are `[[0, 2000], [0, 2000]]` with no
rises; the build is closed, with no Internal face, no conflict and no Cheek. It is red for two tucks (§7, class 7).

**Two inline layouts in `covered-storey.test.ts`** pin the profile rule: `MixedEnds`, `ring([0,0,1000,1000], 0, 1, 30,
{S: {form: 'gable', deg: 45}})` under `ring([200,0,800,1000], 1, 1, 30)` at 400 cm storeys, keeps `[[0, 1000]]` (its 30°
end walls hold the apex to 289 cm); `SteepEnds`, the same at 45°, clips to `[[0, 200], [800, 1000]]`. `Stacks<l><r>` (a
gable under two stacks of different heights) is kept where every covered stretch fits under its own stack and clipped whole
where one does not.

**Test 39, the plan merge** (`towerThroughPlate(k)` in `fixture.ts`; test `tests 39 and 40...` in
[cricket.test.ts](../../apps/building-shell/tests/cricket.test.ts)): `ring([0,0,2000,2000], 0, 3, 60, {E: hip 22.5, W: hip
22.5})`, `ring([1500,1500,3500,3500], 0, 1, 45)`, and the tower `ring([1600,1600,2200,2200], 0, k, 22.5)`. For k in 1, 2,
4, 5, 6, the top surface over Ring 0, outside the tower's plan and every cricket's plan rectangle, **equals Ring 0 built
alone to 0.1 cm**, on a 97 cm sample grid. At k = 3 the tower and Ring 0 end on one storey and share its solve, which the
user ruled correct. `TowerThroughPlateShallow` (test 40) adds that the 15.5° plane that spread to y = 706 is gone.

**The C++ in-game regressions** (`PORT_FIXTURES` in `fixture.ts`; in your regression set): `PortNarrowUpper300`,
`PortNarrowUpperGabled300` (upper `[200,0,400,200]`, 300 cm), `PortPokeOut300` (`[150,0,450,200]`, 300 cm),
`PortPokeOut250` (`[100,0,500,200]`, 250 cm), each over `ring([0,0,600,600], 0, 1, 60, {S: gable})`. The clip takes the
lower S gable off the covered stretch, the lower roof there is a hip slope, and **storey 1 now shows wall and roof where
it measured zero** (BSA.F125: `PortNarrowUpper300` 25,981 cm² of storey-1 wall; `NarrowUpperStorey` 18,042 cm² each side).
All four now build rises, so the four regression goldens' `.input.json` files left this branch's golden set (BSA.D374)
until the merge of `main` brought `riseReplayable` (BSA.D473), which admits them again (BSA.D467); `TallerUpper.input.json`
is back (BSA.D453).

### 2.7 Porting it on its own

The fix was built and verified alone as unit U1: commits `73bd24b` (plate outline and drops), `d6e6e9c`, `d38d28c` (held
Rings checked), `b854a04` (the clip of BSA.D375 and `stackTopAt`), `0206358` (review answered), and the golden
re-exports `e5a732c`, `9b57d58`, `d905f8f`. **`0206358` is the oracle tree for decisions 1 to 16 alone**: verified at
building-shell 9,801 passed and 12 failed, every red expected (BSA.F130: eight tuck tests, three stale viewer-facts tests,
the baseline `uniform-1-129`), and its golden bytes equal `d905f8f`'s (`git diff --shortstat d905f8f 0206358 --
apps/building-shell/golden` is empty). Those goldens are `golden@1`, carry Cells, and are written as `input@1`.

What a port of 2.2 to 2.5 alone needs, in your files:
- `BuildingShellStoreyForms` takes the plate Rings, not `BuildingShellStoreyRings`; a second Building, the wall outline,
  feeds the wall prisms (`BuildingShellSolids` / the storey's prism builder) and the Wall tags;
- `BuildingShellClaimedWalls` takes the clip before it reads any band;
- the Gable tagger (`BuildingShellGableTagging`) takes the covered zones, which need storey n + 1's islands;
- the drops (2.5) need the kept roof as solved, a per-island area test, and `swallowed` if you report it.

What it costs without decisions 17 to 25: the lower roof's wedges run to their far walls and no upper island cuts the
roof below, so a roof that stands through the storey above stays as it is today. That is the state U1 shipped and
verified. It adds no new defect class; U1 did raise tucked split-court builds from 4 to 97 (BSA.F129), all labelled by the
tuck pass you already have (BSA.D384: accepted as labelled artefacts).

## 3. The rest of the shell and massing delta

### 3.1 Where a wedge ends (decisions 17 to 19) — U2, `6037be4` to `92e7a25`

[bury.ts](../../apps/building-shell/src/bury.ts), [wedge-host.ts](../../apps/building-shell/src/wedge-host.ts),
[wedge-events.ts](../../apps/building-shell/src/wedge-events.ts).

1. **Every wedge ends at its `buryDepth`** (decision 17): the first depth from its wall at which its whole cross-section,
   band-wide and parallel to its wall, lies inside its host, after it has first stood out of it. Wedges are algorithm B's
   gable pieces and rises (not crickets, §4). `Piece.farDist` becomes the lesser of that depth and its own, so the ending is
   one vertical cut. A wedge whose start is hidden has not stood out, so it runs on.
2. **The host** (decision 18): its storey's own hip roof (its hip faces alone: a wedge is never buried in a wedge of its own
   storey) and every part of every storey above, each as cut and ended. A storey over a missing storey is no part of it.
   No host holds a cricket.
3. **Inside means by a clearance** (decision 19, BSA.D396): every point at least `SHELL_TOLERANCE_CM` inside. A grazing or
   coplanar run is no burial, so such a wedge runs on, hidden (BSA.F132 measured the old "within tolerance of the surface"
   rule ending almost every wedge a hair short of a coplanar run). A wedge buried at a step ends `SHELL_TOLERANCE_CM` past
   its burial depth, so its end face lies inside the host.
4. **The depth is found exactly, never by sampling** (BSA.D391, BSA.D394): the most the section stands out is the highest of
   a set of gaps, each linear in the depth between two **events** (`eventDepths`: polygon edges and level-crossings of two
   planes, as lines in the wedge's own frame, read only over the wedge's rectangle). Between events, each gap's root is
   solved in closed form (`insideRoot`); a net of readings at 1/8, 3/8, 1/2, 5/8 and 7/8 halves an interval whose readings
   are not on a line (`linearAcross`, BSA.D416 and BSA.D417: a net, not the proof; the proof is the event set). Constants:
   `MIN_SPAN_CM` 1e-6, `MIN_RUN_CM` 1e-9, `ROOT_MARGIN_CM` 1e-6, `LEVEL_SLOPE` 1e-12, `LINEAR_SLACK_CM` 1e-6,
   `EVENT_MERGE_CM` 1e-7.
5. **A wedge ended at depth 0 builds no part** (`wedgeParts` in `storey.ts`), so later part ids shift (BSA.D406). Your T1
   raw-parts gate matches the face-id table one to one on part: you must drop exactly the wedges this repository drops.

### 3.2 The cut (decisions 21 to 25) — U2

[cut.ts](../../apps/building-shell/src/cut.ts), `strandedPieces` in [union.ts](../../apps/building-shell/src/union.ts).

1. **The cut condition** (decision 22, BSA.D392, BSA.D403): an island of storey n + 1's plan cuts storey n's roof parts only
   if, along its whole outline, storey n's kept roof as solved stands no higher than `stackTopAt` there, within
   `SHELL_TOLERANCE_CM`; **and the same along the cutter's own outline**, inset `CUTTER_INSET_CM` (BSA.F132: a 52.5° roof
   0.26 cm under the stack at the outline stood 1.04 cm through it a centimetre in, on `Seed11Fuzz10`). All or nothing per
   island. Each outline edge is read in stretches between every place the roof changes plane (`stretchesAlong` in
   [profile.ts](../../apps/building-shell/src/profile.ts)), so no peak between read points is missed.
2. **An island that does not stand over storey n's kept roof cuts nothing** (decision 24): an overhang above a gap is the
   floor cap's. **An island too thin to inset is no cut island** (BSA.D404).
3. **The cutter** (decision 23): the island's prism inset `CUTTER_INSET_CM` = 1 cm, from plate n + 1 cm upward without
   limit (`CUTTER_RISE_CM` 100,000), subtracted from every roof part of storey n: hip solids, gable pieces, rises and
   crickets. The layer on the plate always stays.
4. **Cut faces are Internal.** A hip solid's cut faces carry the cutters' own faceIDs through Manifold's subtraction and are
   registered Internal after it, in the order the cutters made them, only those that land (`cutHipSolid`); a gable piece
   matches them as Internal generating planes (`cutPlanes`). So a cut face that shows is counted by `survivingInternal`.
5. **An Internal triangle is judged whole** in the re-tag pass (BSA.D404; `holdersOfTriangle` in
   [regions.ts](../../apps/building-shell/src/regions.ts)): it takes a real face's tag only where that face's raw triangles
   hold all of it, eroded by `HELD_INSET_CM` (0.005 cm); a triangle too thin to erode is held only where one raw triangle
   contains all three corners (BSA.D416, F1 to F3 of the Opus audit: the centroid read let a true survivor hide). A triangle of
   no area is read as the thin ones are, held where one raw triangle contains its three corners; only one whose corners are
   no numbers is held by nothing (BSA.D461, F22: it was held by nothing at area zero, though a sliver a hair larger was
   held). Every other triangle is still read at its centroid after the imprint.
6. **The stranded check** (decision 25): after the union, each connected piece of storey n's roof parts less every part of
   the storeys above that touches none of storey n's plate (box thicker than tolerance every way, lowest point over plate n +
   tolerance) is named in `ShellReport.stranded` as a warning. No geometry changes. Empty on every fixture (prediction 59).

### 3.3 The wall-top cap as built (decision 20 struck, BSA.D400)

Decision 20 deleted the wall-top cap on the premise that the cut and the wedge ends replace it. BSA.F132 measured that false
for a rise taller than the storey it passes through (`SetBackCappedRise` breaks through by 149.7 cm), so **BSA.D400 restored
it, everywhere**: `wallTopCap` is in `RISE_CAPS` beside `floorCap` and `maxHeight` (`rise.ts`), unchanged against
`1c50a36` but for a comment. **Your `BuildingShellRiseCaps.cpp` already has all three** (`WallTopCapCm`, `FloorCapCm`,
`MaxHeight`), so there is nothing to port here. Under decision 19's clearance a rise the cap binds is no longer ended by the
storey above: the cap, not the ending, sets its top.

The **selective cap** (BSA.D454: the cap only where neither the cut nor the ending holds a rise) is deferred by the user
(BSA.D456): it "matters little to the C++ work". U4 measured the cap's flat top visible on `s1 Fuzz9` and `s1 Fuzz57` at 250
and 300 cm, where the wedge ending alone sinks the rise cleanly; `Fuzz54` breaks through with the cap (70.4 and 20.4 cm).
Both are carried as open items.

### 3.4 The order of the build (decision 36)

`unionStaged` in `union.ts`:
1. each storey's plan on its own: plate Rings, roof Building, clipped claims, solve (`planStorey`);
2. drops from the bottom storey up (`withDrops`);
3. from the top storey down, each storey's upper islands, cuts and wedge ends (`withCutsAndEnds` in `bury.ts`), so every
   host and stack a storey reads is final;
4. every raw part, storey by storey, then the first union (`unionRawParts`: union, cleaning, imprint, tuck cut, re-tag, tuck
   labels, counts, stranded check);
5. if crickets are on: the junctions are read off that union's shell, each storey takes the crickets it owns, and the
   **second union adds the crickets' parts** to the storeys' own, built afresh on a tag table of its own (§4), so the first
   union's tag table never holds a cricket's plane (BSA.D463, S-F3: it did, in a build that refused every cricket). A build with no junction, or with crickets off, is its
   first union. A throw in the first union is the build's throw;
6. **the backstop guard** (BSA.D461, F3; `heldCrickets` in [cricket-guard.ts](../../apps/building-shell/src/cricket-guard.ts)):
   the second union's shell is read, and each cricket whose plan rectangle holds a defect of it is refused: an inverse ridge
   (§4.2, the build's own stubs exempt) between the owner's plate and the cricket's ridge height, or an upright face (normal z
   under `CRICKET_UPRIGHT`, area over 1e-4 cm²) of a part the crickets built (told by `CRICKET_LABEL` in the part's name, BSA.D463,
   T-F5), in view. The second union is then built again **from fresh parts** (every storey's parts, then the surviving
   crickets', with a new tag table, so no stale face id survives) and read again, until no cricket holds one; a build that refuses every cricket is its first union. A refused
   cricket leaves its trough in the shell, where the standard invariant names it (§4.10). The corpus measures no refusal in
   1,842 builds, so a port that omits the guard builds every golden the same.

**The shell the junctions are read from is the shell the build is made of:** `facesAndEdgesOf` assembles the faces, builds the
Edges and reduces the faces' loops to the Edges' endpoints, once, for the junctions' reading and for step 4 (BSA.D461, F9; an
earlier reading skipped the reduction in the entries that read the shell without building it). `buildShellFromUnion` is given
the first union's shell explicitly (`cricketFree`), and throws on a union that holds crickets without it (F8).

Raw part order is therefore: per storey in plan order, its wall prisms each followed by its hip solids, then its pieces and
rises; then, after every storey, each storey's crickets, numbered after that storey's own pieces.

### 3.5 The Cell removal, as far as it bears on the port

Built `ab5e4f9`, `e54aa87`; goldens `fde018d`; verified BSA.F137; golden re-export proven BSA.D414. Your MCF arc removed
the C++ Cells on its side; what this unit changed that you read:

1. **The shell document has no `cells`, no `netEdges`, no `report.partialCells`**, and no `CONVENTION_UNDERSIDE_ROOF_INTERIOR`
   or `CONVENTION_ROOF_LINES_CUT` in `newConventions` (Cell removal decisions 2, 4 to 6).
2. **A ShellVertex is exactly a ShellEdge endpoint**, its id unchanged, listing its faces only (decisions 36, 37). Lattice
   corners and crossings are no longer vertices: the golden set dropped 87,413 non-endpoint vertices and kept 2,680 unchanged
   in id and position (BSA.D414). Your `ShellNet` matching reads golden vertices by position, so it now sees endpoints only.
3. **Face provenance is read from the face's own extent** (`faceSources` in
   [provenance.ts](../../apps/building-shell/src/provenance.ts); decisions 20 to 28): the extent `[lo, hi]` along the wall,
   cut at every `sourceBoundaries` value further than `SHELL_TOLERANCE_CM` from both ends, each piece taking `sourceAt` at
   its middle. **A piece no span holds, and a Wall or Gable face off an axis-aligned vertical plane, are hard errors**, which
   matches your `Shell.CellSourceMissing` refusal (BSA.D409, MCF's preference). Measured equal to the Cells' sources on
   38,001 faces over 3,862 builds. `CellSource` is renamed `SideSource`.
4. **`GOLDEN_SCHEMA` is `building-shell/golden@2`** (decision 49). Your readers do not read the tag (`BuildingShellGoldenHold.h`
   reads `fixtures`, `fixture`, `riseReplayable`, `input`, `cppReplayable`, `riseReasons`).
5. **`ShellFixture.cellSize` and the wire's `cellSizeCm` are kept** (decision 45): your Cell-free decision layer may still
   read the lattice from them; the shell's pipeline does not.
6. **`G5.86h250` is a clean golden** (`CELL_REMOVAL_PROMOTIONS`), the `low-pitch pocket` residue class retired; no golden
   throws (decisions 52, 53). It stays not replayable for you (its manifest reason, `readInput` refuses it).
7. The removal changed no face, ShellEdge, `sources`, union-file or input-file byte (decision 51, BSA.D414).

### 3.6 Other mechanisms in the delta

- **The per-storey fold check** (BSA.D412, Cell removal decision 15 as amended): a plan point under more than one Roof layer
  of one storey, or a Roof face that faces down, is a standard-invariant violation (`foldViolations`,
  [roof-coverage.ts](../../apps/building-shell/tests/roof-coverage.ts)). Test-side; worth porting to your sweep (§6).
- **Fan order as an invariant again** (BSA.D416, F9): each vertex lists its faces counter-clockwise from outside, sheets by
  lowest face id, each fan at its least rotation (`fanOrderViolations`, [fan-order.ts](../../apps/building-shell/tests/fan-order.ts)).
  Your MCF findings say no C++ reads that order; it is an oracle property only.
- **Shared helpers** you will meet in the files above: [plan-region.ts](../../apps/building-shell/src/plan-region.ts)
  (point in island, polygon against box), [profile.ts](../../apps/building-shell/src/profile.ts) (a line cut into
  stretches of one plane, `WALK_EPS` 1e-7), [prism.ts](../../apps/building-shell/src/prism.ts) (loops extruded with
  per-side faceIDs), [convex-2d.ts](../../apps/building-shell/src/convex-2d.ts) (erosion and uncovered area for the
  whole-triangle read), `NEGLIGIBLE_AREA_CM2 = SHELL_TOLERANCE_CM²` in
  [constants.ts](../../apps/building-shell/src/constants.ts), and `endWallAt`/`holdsSpan` in
  [roof/wall-line.ts](../../apps/building-shell/src/roof/wall-line.ts). `roof/` is the pinned roof-gable copy; its two edits
  here (`model.ts`'s `HeightPlane`, `wall-line.ts`) are refactors with no rule change.

### 3.7 File map

| TypeScript (`apps/building-shell/src/`) | Your nearest file (`Private/Buildables/ModularBuilding/Shell/`), by name |
|---|---|
| `cover.ts` (plate Rings, wall-top cover, stack top, clip, drops) | `BuildingShellStoreyForms.cpp`, `BuildingShellClaimedWalls.cpp`; no counterpart for the clip or drops |
| `storey.ts` (two outlines, parts, covered zones, gable piece) | `BuildingShellStoreyPlan.cpp`, `BuildingShellHipSolid.cpp`, `BuildingShellGablePiece.cpp`, `BuildingShellGableTagging.cpp` |
| `rise.ts` (`BandClip`, `madeWall`, `planeBook`, caps) | `BuildingShellRiseWalls.cpp`, `BuildingShellRisePieces.cpp`, `BuildingShellRiseCaps.cpp` |
| `kept-roof.ts`, `bury.ts`, `wedge-host.ts`, `wedge-events.ts`, `cut.ts` | no counterpart |
| `regions.ts` (`holdersOfTriangle`) | `BuildingShellRegions.cpp` |
| `union.ts` (`unionStaged`, stranded) | `BuildingShellUnion.cpp` |
| `trough.ts`, `cricket.ts`, `surface-walk.ts`, `point-sinks.ts`, `build-options.ts` | no counterpart |
| `provenance.ts` (`faceSources`), `vertices.ts` | `BuildingShellSources.cpp`, `BuildingShellVertices.cpp` |

The right-hand column is a reading of file names, not of their contents (§9).

## 4. The crickets, from the landed code

Built in U3: `80d4909` (first build), `767c1b2` (rebuilt under the drainage principle), `70e699b` and `c7648c4` (the off
switch), `6ae0f29` (placement by construction), `380c81d`, `d578351` (review revisions), `05bd524` (close-out),
`916e28b` (verified, BSA.F149). The code at the branch head is
[cricket.ts](../../apps/building-shell/src/cricket.ts), [surface-walk.ts](../../apps/building-shell/src/surface-walk.ts),
[trough.ts](../../apps/building-shell/src/trough.ts), [point-sinks.ts](../../apps/building-shell/src/point-sinks.ts) and
[build-options.ts](../../apps/building-shell/src/build-options.ts).

### 4.1 The principle and the user's rules

- **BSA.D422 and BSA.D423, the user:** "no horizontal edge may sit at the minimum meeting of two falling surfaces". A ridge
  is level and drains; an **inverse ridge** pools water. A trough that drains off one end is still forbidden ("it's still
  the hazard crickets are used to eliminate"). A roof falling into another roof is in scope, not only a roof against a wall.
- **BSA.D429, the user:** a cricket creates no vertical face, and its ridge meets an apex, a ridge or an existing vertical
  face at each end.
- **BSA.D430, the user:** against a gable the ridge attaches to the gable's apex; against a roof it stands no higher than
  that roof's ridge (it descends into it or meets it); the cricket's tips reach the trough's tips.
- **BSA.D433:** a cricket is placed by construction: each side offers a target read off the cricket-free shell, the ridge
  stands under the lower, and the pitch, faces and ends follow in closed form, with no bound searched and no burial read.

### 4.2 The trough check (decision 26, `trough.ts`)

An inverse ridge is read off a shell's **output faces and ShellEdges** alone, whatever made it:
1. a ShellEdge is a **trough edge** (`isTroughEdge`) when it is level (`|Δz| ≤ LEVEL_TOL_CM` = `SHELL_TOLERANCE_CM`), longer
   than `LEVEL_TOL_CM`, and **both its faces fall toward it**: a face falls toward it when it does not face down (normal z ≥
   −`FALL_TOL`) and, moving from the edge into the face square to it, rises by more than `FALL_TOL` = 1e-6 per cm. Into
   `faces[0]` (left of `a`→`b` seen from outside) is `normal × along`; into `faces[1]` is the reverse. A vertical face
   standing above the edge rises 1, so it counts;
2. trough edges that share an end vertex and are parallel (sine under 1e-6) join into one straight run (union-find,
   `troughRuns`); a trough that turns a corner is two;
3. a run's ends are its pair of edge ends furthest apart;
4. a run is no inverse ridge where it lies within the given **stubs** (`withinStubs`, slack `STUB_SLACK_CM` =
   `SHELL_TOLERANCE_CM`). The cricket-free shell has none, so every run on it is a junction, however short.

`inverseRidges` returns `{a, b, length, edges, sides}`, `sides` the run's faces by id ascending with kind and storey.

### 4.3 Junctions (decisions 26 and 33, `readRidge`, `storeyJunctions`)

Each inverse ridge of the cricket-free shell is read onto the storey plans:
1. its faces must be Roofs (at least one) and at most vertical faces (Wall, Gable, Cheek); any other kind, **no cricket**;
2. its line: the axis it runs along is the larger of its plan extents; it must lie on an axis within `SHELL_TOLERANCE_CM`,
   else **no cricket** (a diagonal trough);
3. against vertical faces, every vertical must face one way across the line (normal component ≥ 0.5) and every roof the
   other, else **no cricket**. The line's coordinate is then the vertical face's own plane (exact); between two roofs, the
   ridge's mid-coordinate;
4. **facing:** against a face, the line faces from the face into the roof; between two roofs it faces +x or +y, and the
   roof at the smaller coordinate is the back side;
5. **owner:** the lowest storey of its Roof faces; a ridge whose owner has no plan is a hard error;
6. the junction is `{line, lo, hi, z, back}`, `z` the trough's mean height above the owner's plate, `back` either
   `{kind: 'roof'}` or `{kind: 'face', faces}` (the vertical faces' ids in the cricket-free shell).

### 4.4 The walk (decision 30, `surface-walk.ts`)

A **walk** reads the cricket-free shell's top along the vertical plane square to the trough through a point `s` along it,
from the trough into one side (`back` or `front`):
1. every upward face (normal z > 1e-6) cut by the plane gives chords, as distance `u` from the line into the side and world
   height `z`; chords within `COORD_EPS` (1e-3 cm) are dropped;
2. the walk goes outward breakpoint by breakpoint. Over each stretch it **stays on the chord that continues from where it
   stood** (within `JUMP_CM` = 0.05), else steps up onto the **lowest** chord above it, else ends (the shell falls away). It
   never jumps to a higher face overhead, so a storey bridging over the roof is no part of it;
3. **targets:** a step up at the line itself (u ≤ `COORD_EPS`) is a vertical face behind the trough: a `face` target, whose
   height is **the lowest the surface stands over the `CRICKET_EMBED_CM` strip behind the face** (`lowestBehind`; under a
   gable's apex on a roof hipped behind it, the apex less the roof's fall over 0.5 cm). Further on, a step up (a roof running
   into a face or under a ceiling), a run rising less than `RISE_MIN` = 1e-4 per cm, or the shell falling away ends the walk
   on a `peak` target at **the roof's own height there**, never the top of what it runs into;
4. `walkReach(walk, h)` is where the walk's runs first reach world height `h`; `surfaceHeightAt` is the surface's height at
   a depth, followed past every peak, and **ending where the walk ends**: minus infinity where the shell falls away, and where
   it steps up past the line (BSA.D461, F2: a roof overhead past an eave was read as burial; a roof that runs into a vertical
   face reads the same step, so it ends too). A step up at the line is the vertical face behind the trough, whose top it goes
   on over (for the end check).

### 4.5 The ridge (decisions 29 and 30, `ridgeStand`, `cricketRidge`)

1. **Where along the trough:** over the **apex of a Gable face behind the trough** (the highest vertex of its outer loop),
   where that apex lies strictly inside `(lo, hi)` and **neither rake it would give is upright** (a rake's plane normal z
   = 1/√(1 + tan²) under `CRICKET_UPRIGHT` = 1e-3; BSA.D445); of several, the highest that passes; over the band's middle
   otherwise. A roof back side has no apex.
2. **How high:** walk both sides at that point; the ridge stands `CRICKET_TOP_MARGIN_CM` (0.1 cm) under **the lower of the
   two targets**. A wall offers any height under its top, so against a Wall or Cheek the front roof's peak usually sets it;
   between two roofs the lower peak does; against a gable, the apex unless the front roof's peak is lower (decision 72:
   `ColumnBesideTallGable` case 3's ridge stands 146.5 cm under its 45° gable's apex because the column's ridge in front is
   lower).
3. **The rakes:** each is the plane z = trough − `CRICKET_SINK_CM` + tan × distance along the line from its tip, with
   tan = (ridge − trough + `CRICKET_SINK_CM`) / (distance from the tip to the ridge) (`rakeTans`). Equal over the middle,
   unequal under an off-centre apex (`Court13`, `U13`: 38.02° and 30.92°). Over BSA.F144's builds pitches run up to 82° (a 10
   cm trough under a ridge 34.6 cm up); 199 of 2,219 stand at 60° or more; none is vertical.
4. **The ends** (decision 33): against a back face, `CRICKET_EMBED_CM` (0.5 cm) behind the line; into a roof, where that
   side's walk first stands `SHELL_TOLERANCE_CM` over the ridge (`walkReach` at plate + ridge + tolerance). A back end in a
   roof never leaves the owner's roof island: the lesser of the walk's reach and the island's edge behind the line
   (`behindAt`, over the island's edges along the line, `behindEdgesOf`).
5. **Worked example**, draft 12 (`ColumnBesideGable35`: `ring([0,4000,500,5000], 0, 1, 18)`,
   `ring([500,4000,1000,5000], 0, 1, 35, {W: gable})`, `ring([0,4000,500,5000], 1, 1, 22.5)`): trough x = 500, y 4357.04 to
   4642.96, z 500. The apex (500, 4500, 600.104) is inside the band, so the ridge stands at y = 4500. Back target 599.754
   (the wing's hip falls 0.350 cm over the embed strip); front target the column's ridge, 603.554. Ridge 599.654; both rakes
   atan((99.654 + 1) / 142.963) = 35.15°; front end at x = 259.39.

### 4.6 The piece (decisions 27, 33, 34; `cricketOn`, `buildCrickets`)

1. **The island:** the owner's roof island holding the trough's middle, read `WALL_LINE_EPS` in front, on the line, then
   behind; none is a hard error naming the trough.
2. **The end check** (decision 33, `sectionStandsOut`): the section's height (the lower rake) is compared with the surface's on a
   set of lines across the band: both band ends (`COORD_EPS` inside), the ridge's line, the along-coordinate of every shell
   vertex inside the band, nine lines at tenths, **and every line where an edge of a shell face crosses the end** (BSA.D461,
   F1: the difference is piecewise linear and breaks there, and a valley's crossing is the one a vertex or a tenth can miss;
   `crossingLines`, one set of crossings per distinct end depth), **and, at the back end, a line `COORD_EPS` either side of every
   place the island's edge behind steps** (BSA.D463, T-F14: the end line is one line within a stretch of constant depth, and a
   stretch narrower than the lines above fell between them, its section standing out of the roof unread; `behindMarks`). At the front end, and at the back end where the back is a
   roof (at the back end as the island trims it), **an end whose surface stands less than `END_CLEARANCE_CM` over the
   section on any line refuses the cricket** (F21: decision 19's clearance, 0.01 cm less 1e-6 of round-off; it was "any
   line the section stands over the surface"). Where the back is a face, **the section standing over the top of the face
   the walk finds behind the trough on any line** refuses it (F4); a line with no face behind reads no face's top. The
   surface is read by `surfaceHeightAt` (§4.4). The closed form holds only where the section's highest point is the last to
   be buried; it fails where the front roof peaks at a hip crossing the band, and the check finds that.
3. **The piece:** a `Piece` on a **made wall** (`madeWall` in `rise.ts`, ids and plane `NO_WALL` = −1, never in the
   Building; the same machinery as a covered rise's), the junction's line moved `backEnd` into the back side, over
   `[lo, hi]`, with `farDist = backEnd + frontEnd`. Its two rake planes are **keyed into the owner's Building**
   (`planeBook`, offsets rounded to 1e-9 cm), so a rake lying on an existing roof plane takes that plane's id and its faces
   join the roof's. The plan gets its own copy of the Building's plane list (`withOwnBuilding`); a storey with no cricket is
   left as it was.
4. **Built by `gablePiece`** (`storey.ts`) like every wedge: the band rectangle extruded, trimmed under each rake, above the
   plate and to the island; **against a face, its embed strip is kept whole** beyond the island (`embedStrip`), so its back
   face lies inside the face it protects; then cut by the storey's cutters (`CRICKET_EMBED_CM` < `CUTTER_INSET_CM`, so the
   back face lies in the rim and never on a cutter side). A cricket **promotes no line and makes no Gable zone of its own**
   (decision 34): its rakes are **Roof** of the owner storey; its back face, end face and band ends are **Cheek** (wall −1)
   but where an island wall's own zone (Gable) or a covered zone (Internal) of the storey above lies on that plane.
5. **Numbering:** cricket `j` of a storey is gable piece `storeyPieces(plan).length + j`, its raw part named
   `<fixture> storey <n> gable piece <k> (cricket [<lo>,<hi>] of <wall> at <deg>)`, appended after every storey's own parts
   (§3.4). Your raw-parts reader takes a part's kind from its name, so a cricket reads as a gable piece.
6. **No host:** a cricket reads no host and no wedge's host holds one (decisions 18, 73). Every cricket of a build is made
   from its plans as cut and ended and the cricket-free shell alone.

### 4.7 Stubs (decisions 28 and 76, `cricketStubs`)

The rakes start `CRICKET_SINK_CM` (1 cm) under each tip (BSA.D420; BSA.D425: at every pitch), so each tip leaves a level
**stub** of 1 / tan(that tip's pitch), or the junction's whole length where that is shorter. The user accepted it
(BSA.D423: "in real life a 1cm bit of trim wouldn't leak the roof"). The stubs of a build's own crickets are the only level
runs the standard invariant exempts.

### 4.8 The off switch (decision 35, BSA.D431)

`BuildOptions {crickets: boolean}`, `DEFAULT_BUILD_OPTIONS = {crickets: true}`, taken by `buildShell`, `buildShellDetailed`,
`unionShellStaged` and `unionStaged`. Off, the build reads no junction, places no cricket and returns the first union;
`ShellBuild.cricketFree` is then the shell itself. The user ruled it a real build option, not a test hook: "in a full UI the
user may remove crickets". **The goldens are built with crickets on.** A crickets-off build holds its troughs, so it is
checked against every standard invariant but the inverse ridge (§6).

### 4.9 Point sinks (decision 77, `point-sinks.ts`)

The principle reads edges, so crickets can leave a **point** water collects at, where a roof's troughs close on themselves
and two crickets' stubs meet (`FrameOnPlate`'s well: four). A point sink is a level set of the built shell (one vertex, or
vertices joined by level edges) with a Roof among its faces, from none of whose vertices any face runs downhill
(`drainsFrom`: a face facing down drains; a corner drains where a direction inside the face's wedge there descends by more
than `FALL_TOL`; a vertex inside a face's edge reads that straight boundary). `ShellReport.pointSinks` lists each sink's
least vertex (x, then y, then z), sorted. **A warning only; no geometry changes and no test is red for it.** A drain or
scupper is deferred out of this arc (BSA.D425). The golden set holds none; the cricket sweep measures 70.

### 4.10 Refusals and what they leave

Every refusal below builds **no cricket and leaves the trough in the shell**, where the standard invariant names it (§6), and
changes nothing else:

| Refusal | Where | Its cases |
|---|---|---|
| a side neither Roof nor vertical; no Roof side; sides not facing one way | `readRidge` | none named in the corpus (searched the cricket-residuals note) |
| the ridge on no axis (a diagonal trough) | `lineOfRidge` | none named |
| the lower target no more than `CRICKET_TOP_MARGIN_CM` over the trough (decision 32) | `cricketRidge` | class 1, §7 |
| an end the walk finds nowhere | `cricketRidge` (`walkReach` undefined) | none named apart |
| the section stands out at an end, or over the top of the face behind the trough (decision 33's end check) | `sectionStandsOut` | classes 2, 3 and 4, §7 |
| the second union's shell holds an inverse ridge or an upright face of a cricket's part in the cricket's plan rectangle (decision 32's backstop guard, BSA.D461) | `heldCrickets` (`cricket-guard.ts`), the second union built again | none in the corpus |

Two conditions are **hard errors**, not refusals: an inverse ridge whose owner storey has no plan, and a junction no roof
island holds.

### 4.11 The constants

| Name | Value | File | What it is |
|---|---|---|---|
| `CRICKET_TOP_MARGIN_CM` | 0.1 | `cricket.ts` | the ridge's clearance under its lower target |
| `CRICKET_EMBED_CM` | 0.5 | `cricket.ts` | the back face's depth inside a face |
| `CRICKET_SINK_CM` | 1 | `cricket.ts` | how far under a tip the rakes start |
| `CRICKET_UPRIGHT` | 1e-3 | `cricket.ts` | a face is upright where its normal's z is under this |
| `END_CLEARANCE_CM` | 0.01 less 1e-6 | `cricket.ts` | the surface's least height over an end's section: `SHELL_TOLERANCE_CM` less round-off (BSA.D461, F21) |
| `LEVEL_TOL_CM` | 0.01 | `trough.ts` | level edge |
| `FALL_TOL` | 1e-6 | `trough.ts` | falls toward / descends |
| `COORD_EPS`, `JUMP_CM`, `RISE_MIN`, `UP_EPS` | 1e-3, 0.05, 1e-4, 1e-6 | `surface-walk.ts` | the walk |

Decision 35's grammar note: no bound is searched, so the port's grammar entries for crickets are the target rule and these
three `CRICKET_*` constants (decision 35 as amended by BSA.D433). Your MCF decision 57 already dresses a Roof face with no
run (a cricket) with the Theme's Roof root answer, and decisions 62 and 63 reserve the seam for these rules as data.

## 5. The wire and the goldens

### 5.1 The shell document (`BuildingShell`, [shell.ts](../../apps/building-shell/src/shell.ts))

| Field | Change | Since |
|---|---|---|
| `cells`, `netEdges` | **removed** | `ab5e4f9` (Cell removal) |
| `vertices[]` | endpoints only; `edges` and `cells` removed from each | `ab5e4f9` |
| `faces[].sources` | `SideSource` (was `CellSource`), read from the face's extent; same values | `ab5e4f9` |
| `faces[].tag.wall` | indexes `wallBuilding` for Wall, `building` for Gable and Cheek | U1, `73bd24b` |
| `faces[].tag.part` | may shift where a wedge builds no part, or a cricket part is added | U2, U3 |
| `report.partialCells` | **removed** | `ab5e4f9` |
| `report.swallowed` | **added**, `{storey, island}[]` | U1, `73bd24b` |
| `report.stranded` | **added**, `{storey}[]` | U2, `6037be4` |
| `report.pointSinks` | **added**, `[x, y, z][]`, required by the golden reader (BSA.D444) | U3, `767c1b2`; required `05bd524` |
| `report.newConventions` | loses the two Cell conventions | `ab5e4f9` |

The face kinds and ShellEdge kinds are unchanged: no new `EBuildingShellKind`, no new edge kind. A cricket is Roof and Cheek.

### 5.2 The manifest and the union file

- **Manifest** (`GoldenManifestSchema`, [golden.ts](../../apps/building-shell/src/golden.ts)): `schema`
  `building-shell/golden@2`; each entry's `report` gains `swallowed`, `stranded`, `pointSinks` and loses `partialCells`. Each
  entry carries `riseReplayable` (and `riseReasons` where false), as yours do (§1.3); entries for the six
  `NarrowUpperStorey`/`Port` fixtures read `cppReplayable: false`, reason "a gable rise, which the C++ port does not build
  yet", and `riseReplayable: true`.
- **Union file** (`unionStages`): unchanged in shape. Its `rawParts` and `faceIDs` are the **final** union's, so with
  crickets they hold the cricket parts last (§3.4) and the faceIDs the cuts registered.
- **Input files:** `input@2`, the same 98 as yours, byte for byte (§1.3).

### 5.3 What the re-exports changed, attributed

Each unit re-exported the golden set in its own commit and attributed every change to a spec prediction (BSA.D371 here):
- **U1** (`e5a732c`, `9b57d58`, `d905f8f`): the `NarrowUpperStorey` family emerges (BSA.F125); `swallowed` added and empty
  everywhere; `U8Seed6h300`'s tuck layers grow from 6,516.1 to 19,548.3 cm² with no new tuck (BSA.F126).
- **U2** (`3a1f058`, BSA.D406): 145 files; `stranded` on all 107 reports; 9 fixtures change hidden geometry only (prediction
  50); 28 change raw parts and hidden faces only (prediction 67); `TallerUpper` loses its conflict (prediction 54). A Roof
  face whose `part` index flips with identical geometry is no identity change.
- **Cell removal** (`fde018d`, BSA.D414): §3.5.
- **U3** (`9f1bc84`, BSA.D450, BSA.D451): 128 files; 83 gain only `pointSinks: []`; 22 fixtures (44 files) gain crickets,
  each on a named trough, none left; the manifest gains the five class-8 coplanar conflicts (`Seed2Fuzz109` and
  `Seed3Fuzz3` at both heights, `SplitBandAllGable75`). For all 108, the crickets-off build equals the committed golden once
  `pointSinks` is set aside.

### 5.4 The golden writer's refusals (BSA.D450)

`GapAligned1` (class 3) and `Seed4Fuzz134h250`, `Seed4Fuzz134h300` (class 4) keep a trough that decision 32 refuses, so
`goldenBuilt` refuses them: a clean golden would measure a defect no pin enrols. The writer
(`apps/building-shell/scripts/export-golden.ts` at `89d6ead`; `REFUSED_GOLDEN_CLASSES` in
[golden-fixtures.ts](../../apps/building-shell/tests/golden-fixtures.ts)) **writes every other golden, leaves each refused
fixture's committed files and manifest entry as they stand, and exits non-zero naming each**. Nothing is pinned or dropped.
Consequence for you: those three fixtures' (and `BridgeOverBlockAt45`'s) committed files are **`fde018d`'s bytes, built before crickets**, and their shell
files carry no `report.pointSinks` (their manifest entries gained `"pointSinks": []`). A port that builds crickets will
not match them; hold them by name until their troughs are cured. Each stays one red test of `golden.test.ts` under the
cricket-residuals note, and **their files are held to no byte-identity test** (BSA.D461, F7 and F17): a refused golden keeps
its committed files, so a fresh export of them is the committed bytes whatever the code does. A committed manifest that is no
JSON no longer takes the refusals with it: each is reported, with the manifest's named error beside its own (F24).

**`BridgeOverBlockAt45` is a fourth refused golden** (BSA.D462, class 10). It was a residue golden enrolled by a robustness pin
that `80d4909` had re-pinned to crickets-on values; the pin is removed, so it is a clean golden whose build measures a
pre-cricket defect (the block's roof meets the bridge's floor: genus 2 against 1, four Roof-Underside Edges), and the writer
refuses it as it refuses the three above. Its committed files and manifest entry stand as committed, and it turns green when the
roof no longer meets the floor above.

### 5.5 This arc does not vendor goldens (BSA.D409)

BSA.D409: "This repo's goldens are not vendored into the C++ repo by this arc"; a re-vendor before MCF's U4 would have broken
MCF's ShellNet loader and its `partialCells` sweep gate, so its timing was MCF's. The re-vendor is yours to do.

### 5.6 When a re-vendor is safe

**The MCF condition is met.** Read at your `main` (`471797a72`, which contains MCF's merge `5a16153f1`):
`LoadGoldenShell` (`Private/Tests/Buildables/ModularBuilding/BuildingShellNetGoldenSupport.h:104-140`) reads only
`vertices[].p`, `faces[]` (`tag`, `normal`, `offset`, `area`, `loops`) and `edges[]` (`kind`, `v`, `faces`); the manifest
reader (`BuildingShellManifestEntry.h`) reads `report.cheeks`, `unclassifiedEdges`, `survivingInternal`, `tucks` and
`droppedRings`, not `partialCells`. A search of `Private/Tests/Buildables/ModularBuilding` for
`netEdges|NetEdge|partialCells|PartialCells` finds one comment and no read; a search of `Source/PistePerfect` for
`partialCells|"cells"|cells\[\]` finds only two MapGen specs. So `golden@2` shells load.

**What blocked a re-vendor from this branch, and no longer does:** the wire. Every input here is now `schemaVersion` 2,
which your reader accepts; the manifest carries `riseReplayable`/`riseReasons`, which `BuildingShellGoldenHold.h` reads;
and the 43 inputs that were absent are back (the 37 rise inputs and the six `NarrowUpperStorey` and `Port` ones), so the
set holds the same 98 inputs as yours. This came from merging `feature/skeleton-holes`' tail (`ccf3598..37c7a3f`) into `main`
(`0ff4ed8`, BSA.D465) and `main` into this branch (BSA.D467); the goldens were re-exported after it.

**What still blocks a re-vendor from this branch as it stands:**
1. **The arc is not finished** (BSA.D457): U4's tests (the spec's `verified_by`), the Opus audit over `fde018d..` and the
   merge to `main` are still to come, and the hand-off is corrected for anything the audit changes. Vendor from `main` after
   the merge, at a named commit.
2. **Your gates read rules you have not ported.** Your sweep gates every count of the report and the T1 raw-parts table
   (part, kind, storey, wall, plane, oriented plane) against the goldens. A golden that encodes the clip, the ends, the cut
   or crickets fails a port that lacks them. Vendor in step with the port: the coplanar fix's oracle is `0206358`'s set
   (§2.7), but it is `input@1`, so it needs the same wire fix before you can replay it.
3. **Four goldens are stale** (§5.4): hold `GapAligned1`, `Seed4Fuzz134h250`, `Seed4Fuzz134h300` and `BridgeOverBlockAt45` by name.
4. Your vendored README still describes shells with "NetEdges ... and Cells"; that text is yours to update.

## 6. The invariant kit

Port the invariants, not the coordinate literals. Each is in `apps/building-shell/tests/` at `89d6ead`.

1. **The standard invariants** (prototype decision 32 as amended): `invariantViolations` in
   [shell-invariants.ts](../../apps/building-shell/tests/shell-invariants.ts). Manifold status OK; closed; genus per
   connected component as expected; no near contact; `survivingInternal` 0; `cheeks` as expected; every face's loops and
   area accounted for; every output triangle on its tag's plane and in its winning region
   ([winning-regions.ts](../../apps/building-shell/tests/winning-regions.ts)); **no storey's Roof folded**
   ([roof-coverage.ts](../../apps/building-shell/tests/roof-coverage.ts), BSA.D412); no Unclassified Edge; no ShellEdge
   joining two faces of one identity; vertices distinct grid points naming real faces, in fan order
   ([fan-order.ts](../../apps/building-shell/tests/fan-order.ts)); and decision 76's line below, **left out for a
   crickets-off build**. Run by the robustness sweeps (`robustness.test.ts`), the golden test (`golden.test.ts`) and the
   cricket sweep.
2. **Decision 76, the inverse ridge:** `inverseRidgeViolations` in `shell-invariants.ts` = `inverseRidges(shell,
   cricketStubs(plans))`, one line per ridge naming its ends, length and faces' kinds and storeys. Controls in
   [trough.test.ts](../../apps/building-shell/tests/trough.test.ts): positive, the cricket-free shell of
   `ColumnBesideTallGable` case 1 built alone, one inverse ridge at x = 323.223, 353.553 cm, Roof 0 against Roof 1;
   negative, a hipped box `[0,0,1000,600]` at 30°, none. Also `prediction 57 and decision 76` in `cricket.test.ts`, over
   `FrontBlock`, `TowerInRoof`, `TowerThroughPlateShallow`, the split wings, `CourtyardBesideTower`,
   `ColumnBesideTallGable`, `FrameOnPlate` and `TowerThroughPlate` at k = 4 to 6.
3. **Decision 78's readings** (BSA.D429, BSA.D430 read off the built shell): `cricketEnds` in
   [cricket-ends.ts](../../apps/building-shell/tests/cricket-ends.ts), deliberately independent of the placement code
   (BSA.D445 kept its own reading of a trough's line). Each is a violation line:
   - **no vertical face:** no upright face (normal z < `CRICKET_UPRIGHT`) of a cricket's part in view with area over 1e-4 cm²;
   - **each ridge end meets its target:** an upright Wall, Gable or Cheek face of no cricket at its vertex; or a Ridge or Hip
     edge of no cricket within 0.5 cm; or it descends into a roof, every face at it a Roof. Anything else is loose;
   - **no ridge above a roof's ridge:** no cricket's ridge higher than the top of any Roof face of its trough in the
     cricket-free shell, by more than 0.05 cm;
   - **a gable cricket attaches to its apex:** where the ridge stands under an apex and that apex stands over it by no more
     than `APEX_SET_BELOW_CM` (0.1 + 0.5 × tan 75° = 1.97 cm), its back end lies within 1 cm of the apex.
   Used in `decision 78` of `cricket.test.ts` and in the cricket sweep. (U4's reviser is editing this file in the working
   tree now; the text above is `89d6ead`'s.)
4. **The cricket sweep:** [cricket-sweep.test.ts](../../apps/building-shell/tests/cricket-sweep.test.ts), every layout of
   `CRICKET_SWEEP_CASES` ([robustness-fixtures.ts](../../apps/building-shell/tests/robustness-fixtures.ts): the layouts of
   the robustness generators whose cricket-free shell holds an inverse ridge, 1,735 per the cricket-residuals note), built
   crickets on, asserting every standard invariant, decision 78's readings, and **one ridge, two ends and one trough per
   placed cricket**. Its second block asserts decision 69's split twins equal their unsplit twins' canonical shell. The
   robustness sweeps run crickets off and assert that a layout's cricket-free shell holds an inverse ridge exactly when it is
   named in `CRICKET_SWEEP_CASES`, so the list cannot go stale.
5. **Unit-level conformance** worth porting as is: [cricket-ridge.test.ts](../../apps/building-shell/tests/cricket-ridge.test.ts)
   (ends, refusals, the apex rule, unreadable ridges, the island bound),
   [point-sinks.test.ts](../../apps/building-shell/tests/point-sinks.test.ts), the decision 13 to 25 blocks of
   `covered-storey.test.ts`, and [vertices.test.ts](../../apps/building-shell/tests/vertices.test.ts).
6. **The spec's predictions 48 to 68 and locality decisions 60 to 66** are U4's, under revision now (BSA.D453, BSA.D455);
   they are not landed tests. Read them in the spec as statements over the golden set: prediction 54 (§2.4), 57 (no inverse
   ridge), 58 (`swallowed` empty), 59 (`stranded` empty), 64 (every Roof face of storey n, crickets excepted, generated by a
   wall of a plate Ring of the island it stands over), 66 (the perturbation test on `TowerThroughPlate` at k = 4).

## 7. The residual register

The suite at U3's close: **11,559 passed and 119 failed of 11,678, every red classed** (BSA.F149, at `916e28b`). Each red
asserts the correct result under an open note; none pins its defect. A port that builds these rules will meet them.

**[ISSUE-building-shell-cricket-residuals.md](./ISSUE-building-shell-cricket-residuals.md)** (the cricket sweep's 56 and
the four refused goldens):

| Class | Cases | What |
|---|---|---|
| 1. margin refusal (decision 32) | `RidgeEdge8`, `RidgeEdge12`, `ApexEdge12`, `OverhangApexOnEave12` (nudges) | the lower target within 0.1 cm of the trough (0.006 cm troughs; `RidgeEdge8`'s 200 cm trough whose front roof peaks 0.004 cm over it) |
| 2. end check, a front roof peaking at a hip crossing the band | `Fuzz4`, `Fuzz124`, `Fuzz129`, `Fuzz22`, each at 250 and 300 | the end face would show; deferred (spec §3) |
| 3. a cricket across two islands | `GapAligned1 h250`, `GapAligned3 h250`; `GapAligned1`'s golden | the back roof on another island; cure is two pieces at one ridge, deferred |
| 4. end check | `Seed4Fuzz134` at 250 and 300 (sweep and golden) | a 20 cm roof-roof trough at x = 180 whose front roof falls away before the front end on the band's low line |
| 5. `cleanMesh` refuses the cricket | `s2h300/Fuzz5` | a cap that can neither flip nor merge |
| 6. an Unclassified Edge | `Court3`, `Court33`, both heights | one each |
| 7. a tuck | `GableUnderTowerCorner` (prediction 49) | two tucks, none crickets off |
| 8. a coplanar conflict | `OppositeGablesTPartFacing` (`rise.test.ts`), `Seed2Fuzz109`, `Seed3Fuzz3`, `SplitBandAllGable75` | a cricket's Cheek on another face's plane loses |
| 9. crickets-off fusion | `GapAligned1`, `GapAligned3` in `robustness.test.ts` | red by the option: only a cricket bridges the near-touching eaves |
| 10. pre-cricket, a roof meeting the floor above | `BridgeOverBlock@40` to `@51` and its pitch twins | genus and Roof-Underside edges |
| 11. pre-cricket, the Cheek class | `SplitCourt1`, `SplitCourt11`, `SplitCourt29` | algorithm B's Cheek class |

**[ISSUE-building-shell-cutter-rim-features.md](./ISSUE-building-shell-cutter-rim-features.md)** (23 reds): the cut's 1 cm
rim puts roof features between `CLEAN_TOLERANCE_CM` (0.0039) and `SHELL_TOLERANCE_CM` (0.01): `P45.258u` at both heights,
`G5h250u` to `G5h300u` and four `G6` cases (one vertical Unclassified Edge at (400, 200)), `RidgeEdge5`, `BridgeOverBlock@22.5`
and five twins (`cleanMesh` cap refusal at (200, 200, 332.84)), `BridgeOverBlock@44`, `@49`, `@63`, `@64`; plus the crickets'
`BridgeOverBlock@40` to `@44`, `@75/30s`, `Seed4Fuzz134` and `Fuzz68` cap refusals. No inset or start tried clears all;
the fix is a constant change, the lead's.

**[ISSUE-building-shell-union-tuck.md](./ISSUE-building-shell-union-tuck.md)** (eight tests): `GableUnderTowerCorner`'s
tuck; six split-band courtyards (`s6h250`, `s6h263`, `s6h300/SplitCourt8`, `s12h250`, `s12h300/SplitCourt20`,
`s13h300/SplitCourt11`); the `SplitCourt8` one-pitch twin at seed 2, 250 cm. Every new tuck lies where a storey's gable piece
faces a passing Ring's upper wall prism back to back, a bare contact that decision 2 left with no hip solid holding it
(BSA.F129). Why Manifold tucks is not established.

**Without a note:** `holed-grid-fuzz`'s `uniform-1-129` (the baseline, its own skeleton note
`ISSUE-skeleton-grid-draw-straight-bisector-pair.md`); `BridgeOverBlockAt45`'s legacy manifest pin (BSA.D451); and
`roof-parts-agreement.test.ts` cases 2d, 4j and 8a, red since `c7648c4` (BSA.F147), for which I found no class or note
(searched `docs/notes` for `roof-parts-agreement`: only journal lines listing the count).

**The legacy rule** you already follow (cpp-port-handoff-02's BSA.D373, now BSA.D472): the port leaves red-by-design
tests out rather than porting them red, and never inverts one.

## 8. What is send-ready, and what waits

### 8.1 State

| Work | Built and verified | Reviewed | Audited | Merged |
|---|---|---|---|---|
| Coplanar-gable fix, decisions 1 to 16 (U1) | `0206358`, BSA.F130 | two cycles | yes, BSA.F138; fixes verified `58e4125`, BSA.F139 | no |
| Ends and cut, decisions 17 to 25 (U2) | `92e7a25`, BSA.F134 | four revisions | yes, same | no |
| Cell removal | `e54aa87`, BSA.F137; goldens BSA.D414 | yes | yes, same | no |
| Crickets, decisions 26 to 36 and 70 to 78 (U3) | `916e28b`, BSA.F149 | two cycles | **no**: the audit over `fde018d..` runs after U4 | no |
| Predictions and locality (U4) | under revision (BSA.D455) | first review ruled | no | no |

Nothing is pushed or merged (session 9's next work). **Send-ready now:** the design and its oracle for §2 (the tree
`0206358`) and for §3; the crickets' design and code as §4 describes them, with their residual reds. **Waits:** U4, the
audit, the merge, the four refused goldens' cures, and the selective cap (deferred). The `input@2`/`riseReplayable`
merge is done (§5.6).

### 8.2 What depends on rises

The user (BSA.D456): the C++ side has not ported arbitrary gable rises, nor arbitrary rise pitches. Your notes say your
shell port **builds** rises (rises spec `completed`, node 13: the 33 unholed rise goldens replay) and your game's roof stage
does not **author** them: it ties a union wall to one form and the roof-stretch settings spec's open question 1 records that
the game's own shell builds one run per plate run with defaults, so "no game building reaches a rise through a half-wall
Stroke" (`roof-stretch-stroke-settings-decisions.md` §6). I read the user's statement as the game's authoring (§9).

| Mechanism | Needs rises? |
|---|---|
| Plate Rings, two outlines, Wall/Gable indexing (decisions 1 to 8) | no |
| The clip (14) where a covered stretch is clipped whole or kept whole (`FrontBlock`, `TallerUpper`, `GableUnderTowerCorner`, the stack) | no |
| **The clip where bands no longer tile algorithm B's span (15)** (`NarrowUpperStorey`, `NarrowUpperStoreyGabled`, all four `Port` fixtures) | **yes**: the clipped remainders are rises. A whole-wall gable the game does author becomes rises here, so this is the one place the fix puts rises into game buildings |
| Covered zones (prediction 54) | no |
| Drops (9 to 12) | reads rises where present (the kept roof includes them) |
| Wedge ends (17 to 19) | applies to rises where present |
| Wall-top cap (decision 20 struck, BSA.D400) | rises only; you have it |
| Cut (21 to 25) | cuts rises where present |
| Crickets | no rise is needed, but a cricket is built on the **made-wall piece machinery of a covered rise** (`madeWall`, `NO_WALL`, plane keying), and its rakes take **derived, unequal, arbitrary pitches** (10° to 82°) that no author chose; your dressing must take any pitch (your MCF decision 57 dresses a run-less Roof face) |
| Point sinks, `swallowed`, `stranded` | no |

So the fix is portable without rises everywhere but decision 15's split remainder. A port without rises there has two
honest choices, neither ruled here: refuse that case by name, or build the remainder as hip; either diverges from the goldens
of the six fixtures above and must be registered as a divergence.

## 9. Flags: what this document interpreted

- **The fork point.** I take `8687136` as the fork point because your golden README names it for every vendored file and
  your rises spec reads the prototype there; I did not find a later commit of this repository named in your shell notes
  (searched `Notes/` for `6e3ee95|8687136|1c50a36` and read the hits' context; the later MCF notes cite only
  `8687136`). "Behaviourally equal to `1c50a36`" is from reading `git diff 1c50a36 8687136 -- apps/building-shell/src`,
  not from running both.
- **"The C++ side has not ported arbitrary gable rises"** (BSA.D456) contradicts your rises spec, `completed`, which ports
  rises and replays 33 rise goldens. I read the user's statement as the game's authoring path, which does not reach rises
  (§8.2). This branch's manifest still says "a gable rise, which the C++ port does not build yet" in the `reasons` of its
  rise fixtures, which is `cppReplayable`'s reason and not `riseReplayable`'s; that text may be where the belief comes from. "Arbitrary rise pitches" I read as pitches the game
  does not author, which a cricket's derived rakes are.
- **BSA.D457 says the fix is decisions 1 to 16 and 54;** I put the drops (9 to 12) inside §2 because they are among 1 to 16,
  and the covered zones (BSA.D416 F4) there because prediction 54 cannot hold without them.
- **`0206358` as the stand-alone oracle** is my reading: it is U1's last code commit and BSA.F130 verifies it, and its
  goldens equal `d905f8f`'s by `git diff`. U1 still built Cells there.
- **Your file map (§3.7) is by file name**; I read `BuildingShellStoreyForms.cpp`, `BuildingShellDocument.cpp`,
  `BuildingShell.h`, `BuildingShellTags.h`, `ModularRoof.h`, the rise caps' names and the golden test support, not the other
  files' bodies. `Rules/ModularClampRoof.h`, named in my brief, does not exist (Glob for `**/Rules/ModularClampRoof.h` and
  `**/ModularClampRoof*` under `Source/`, and Grep for `ModularClampRoof` under `Source/`: no match). `ModularRoof.h`
  (`Public/.../Roof/ModularRoof.h`) is the game's roof value with clamp flats (`IsModularClampFlatFace`); it reads no
  shell rule this document changes, so I have said nothing about it beyond that.
- **The tuck note is `resolved` yet lists eight red tests** under it; I report the reds as the note lists them and have not
  changed its status. The cricket-residuals note says `GableUnderTowerCorner` tucks only with crickets on; the tuck note's
  BSA.F129 section says U1 gave it a tuck; I report class 7 as the residuals note and BSA.F149 state it.
- **The decision 29 text and the code differ in one word:** the spec (BSA.D445) says an apex "inside the band"; the code
  (`apexesAlong`) takes it strictly inside `(lo, hi)` and then applies the upright test. I describe the code.
- **Decision 34 says the back face, end face and band ends are Cheek;** the code tags a cricket's vertical faces by the same
  zones as every gable piece but its own-wall zone, so one on an island wall's plane is Gable and one under a covered zone is
  Internal (§4.6). I describe the code.
- **The cricket sweep's size:** the spec says 1,675 layouts over BSA.F142's builds, the residuals note 1,735 at the head. I
  quote the note and did not count `CRICKET_SWEEP_CASES`.
- **`roof-parts-agreement` 2d, 4j, 8a** have no note I could find (§7).
- **Your sweep's tolerance of `faces[].tag.part` shifts** is not established: your rises spec's T1 compares the face-id table
  "on part", so I say you must drop the same wedges; I did not read whether `ShellNet` compares `part`.
- **U4 is described as the spec's predictions, not landed tests,** as instructed; the working tree holds the U4 reviser's
  uncommitted edits to `cricket-ends.ts`, `cricket.test.ts`, `top-surface.ts` and the U4 files, and every test citation here
  is to `89d6ead`.
- **No test, build or git write was run** for this document. Figures are read from journals, notes, source and `git` read
  commands, each cited in place; the input-file comparison of §1.3 was a read-only scratch script over `git show`.
