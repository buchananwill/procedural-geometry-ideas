---
title: "Building Shell Arc: Session 9 Journal"
type: workflow
area: building-shell
status: active
date: 2026-12-13
record_of: ["./building-shell-covered-storey-roofs-decisions.md", "./building-shell-gable-rise-proposal.md", "./building-shell-viewer-editing-proposal.md", "./building-shell-gable-stretch-settings-decisions.md", "./building-shell-prototype-decisions.md", "./skeleton-wavefront-order-decisions.md", "./holed-skeleton-roadmap.md", "./holed-skeleton-vision.md", "./skeleton-loops-input-decisions.md", "./skeleton-join-and-divide-decisions.md", "./skeleton-edge-acceptance-decisions.md", "./ISSUE-skeleton-edge-accepted-before-its-face-closes.md", "./skeleton-loop-consumers-decisions.md", "./skeleton-simultaneous-rings-decisions.md", "./skeleton-loop-contact-decisions.md", "./dashboard-holed-fixtures-decisions.md", "./building-shell-holed-roof-decisions.md"]
---

# Building shell arc: session 9 journal

**This is the head of the thread**, continuing [session 8](./building-shell-arc-journal-08.md). Decisions continue at
433 and findings at F143, cited project-wide as BSA.D433 and BSA.F143.

## Reading order for a fresh context

1. §2, §4 and §5 below, then §3 for the operational manual.
2. Earlier decisions and findings only where this journal cites them, each with `journal.py show <id>`. **Do not read
   any journal end to end**, this one included.

## 1. The arc's charter

The user (2026-11-12): the manifold-based roof solver is now ported to C++. Two extensions are wanted, and this
session produces a **proposal for each**, with the lead onboarding through delegates:

1. **Editing in the web viewer**: the simplest UI for adding Rings and storeys, resizing Rings, adjusting the pitch
   of roof sections, and choosing hipped or gable runs.
2. **Gables at (at least somewhat) arbitrary locations along a straight wall** whose remainder is hipped. Today the
   solver does not support the mix. A narrow step-out in plan fakes it, and the user rules that workaround
   unsatisfactory.

The vision is still the spec's four-step model: every storey built alone, stacked, one union on raw geometry, Cells
only on the final faces.

**What the charter became.** The user accepted both proposals on the first day, and both were built overnight
(decisions 192, 196, 200). On the second day the user tried the editor, and the session turned into the user
finding wrong roofs by building them and the lead tracing each to a rule and changing it. The charter's second
item is now wider than "a gable on part of a wall": it is that the roof's rules apply consistently whatever
surrounds a gable, and that what has no objective answer is the author's setting (§4, "How the user is steering").

## 2. State as at bootstrap

- Branch `feature/covered-storey-roofs`, cut from `main` at `afe94a6`. No upstream, nothing pushed or merged. Head at
  bootstrap `4884b2e`; the code is `767c1b2` (U3's rebuild), and `46c5515` and `4884b2e` touch only journals. The tree
  is clean but for the untracked `Saved/`.
- **Measured at `4884b2e` (BSA.F143): 8,465 passed, 79 failed of 8,544, typecheck clean; four test files, the golden
  drift test among them, do not collect (`no pin GapAligned1`).** The 31 reds of BSA.F139 are all still red; the other
  48 are U3's.
- The last green-by-class figure is BSA.F139's at `58e4125`: 9,584 passed of 9,615.

## 3. Operational manual

Carried by reference: [session 1 §3](./building-shell-arc-journal.md#3-operational-manual), with one addition.

- **The C++ UI/UX polish arc lead is the Claude session `claude-work-ec`** (arc MBU, modular-building-ux; it
  confirmed this on 2026-11-12). It cannot read this repo, so send it essentials as text. The data-typing refactor
  is led by a different session.
- **The C++ project is at `D:\Coding\resort_game\PistePerfect_5_7`** and this session may read it (the user,
  2026-11-12). It is about 500k lines on top of the engine, so **go in with a named target, never a browse**. F63
  names the first ones: `Shell/BuildingShellTags.h` (`EBuildingShellKind`), `Roof/ModularRoof.h`
  (`IsModularClampFlatFace`), `Rules/ModularClampRoof.h`, and decision MB.D525 in that project's journal.

- **A delegate's browser snapshot goes in a folder below `D:\Coding\`, never at the root of a drive** (learned
  2026-11-13). The snapshot must be on D: for the WASM to load (the selector's delegate found Vite would not serve
  `manifold.wasm` across drives). The harness refuses to remove a folder at a drive's root, so a snapshot at
  `D:\wpv3-snapshot` could not be cleaned up by the delegate or the lead and was left for the user. Explorer then
  reported it "in use", wrongly: nothing held it, and a pnpm install's nested junctions defeat Explorer. What
  removes one is `cmd /c "rd /s /q <folder>"` from PowerShell. From the `!` prefix, which is Git Bash, write
  `cmd //c "rd /s /q <folder>"`, or Git Bash rewrites `/c` as a path.
- **In PowerShell `rd` is `Remove-Item`** and takes no `/s /q`. Windows PowerShell 5.1's `Remove-Item -Recurse` is
  unreliable on junctions.

**Added in session 4, for work in `packages/core` and across packages:**

- **One editor in the working tree at a time.** A reviewer or a measurement works from its own copy:
  `git archive <commit> | tar -x -C <a directory of its own under the system temp directory>`, with junctions to the
  repo's `node_modules` removed by `rmdir` before the copy is deleted. The session scratchpad is shared between agents,
  and one agent's copy there was deleted by another: each agent names a directory of its own.
- **Heavy suites are run one at a time.** Building-shell's Vitest has a 5 s timeout per test, and it failed spuriously
  twice when core's Jest or the sweep harness ran beside it.
- **The sweep harness** is run from `packages/core` with `SWEEP_OUT=<prefix>` and `--testPathPatterns=sweep-harness`;
  without `SWEEP_OUT` it is skipped. Its output files are compared between trees; they are the byte-identity gate for
  single-loop solves, with `full-graph-digest.test.ts`, the recursion census and building-shell's golden drift test.
- **The dashboard's Jest reads `@proc-geo/core` and `@proc-geo/test-fixtures` from `dist/`.** Build both before running
  it, and again after changing either. One of its tests fails by name when core's built declarations are stale.
- **Core's Jest does not type-check its tests** (ts-jest runs with `isolatedModules`); `tsc --noEmit` on core covers the
  source only.
- **A delegate's commit carries its own model's co-author line,** whatever line the brief gives it; the delegates'
  harness rule takes precedence.
- **A stated closed form is checked by building it.** Twice this session a rule the lead approved on reasoning alone was
  wrong when built: a clearance bound per wall (BSA.D312) and the holed hip solid's bottom at the plate (BSA.D326).
- **Fourteen tests are red by design** at the close of session 4, listed in §4. A suite figure is read against that
  list, not against zero.

## 4. Next work

**As at 2026-12-13, branch `feature/covered-storey-roofs`, head after `767c1b2`, nothing pushed or merged.** The lead
has the steer for the rest of the arc (BSA.D401); merging into `main` and pushing stay the user's.

**Closed this session:** U2 at `3a1f058` (BSA.D407). The Cell removal at `fde018d` (BSA.D415). The Opus audit over
`513b6c5..fde018d`, fixed and verified at `58e4125` (BSA.D418, BSA.F139): **9,584 passed of 9,615 at `58e4125`**, the
reds being the 23 cutter-rim cases and the 8 baseline reds of BSA.F134. That is the last verified figure; nothing after
`58e4125` has had a full suite.

**U3, crickets, is open and unverified.** The user re-founded it mid-unit (BSA.D422, BSA.D423, BSA.D425, BSA.D429,
BSA.D430). The rebuild `767c1b2` (BSA.F142) implements the trough-driven crickets of BSA.D426 and cures 2,213 of 2,222
troughs. It breaks the user's later geometric rules, which it measured but did not build, and its placement costs up to
14 s a build.

**The work, in order:**
1. **Specify cricket placement by construction, from the user's algorithm (BSA.D432) and rules (BSA.D429, BSA.D430),**
   with an Opus spec writer, before any further build.
   - Steps 1 to 4 (cricket-free shell, level edges, concave meeting, midpoint) stand as built in `767c1b2`.
   - Step 5 is new: the ridge attaches to target points. That means a gable's apex above the edge; a point on a roof's
     ridge parallel to the edge, no higher than it; or an existing vertical face.
   - With both ends known, the pitch and the faces follow directly: the closed form that replaces the
     bounds-and-bisection placement.
   - The cricket creates no vertical face, and its tips reach the gully's tips. The pitch bounds survive only where they
     serve these.
   - The user means to hunt the corpus for extreme gable cases where the apex rule should yield; ask before approving.
   - Measure against BSA.F142's counts and cost. Draft 12 (`ColumnBesideGable35`) is the named case.
2. **Add the cricket off switch (BSA.D431):** a real build option defaulting to on, with a viewer toggle, and spec
   decision 35 amended. The suite runs most robustness tests with crickets off and a dedicated cricket sweep with them
   on. Then rule the 5 s budget: the rebuild's 120 s `testTimeout` in `vitest.config.ts` goes back to the budget once
   placement is by construction and the switch is in.
3. **Rebuild U3 to the new spec.** Then rule its residual reds by class, as BSA.F132 and BSA.F141 were (BSA.F142's
   classes 1 to 6 are the starting list). Then review all of U3 from `5fd1a2a` with the shape and safety reviewers,
   revise, verify after warning MCF, and re-export the goldens with every change attributed (`pointSinks` is a new
   report field on every golden).
4. **U4, the predictions and locality:** spec predictions 48 to 59, 67 and 68; locality 60 to 66 with the perturbation
   test; the six deleted replay inputs (BSA.D416); it may re-open BSA.D400.
5. **The Opus audit over `fde018d..`** the merge head (BSA.D418).
6. **The merge**, the user's: full suite, the audit cited, both specs set `completed` with `verified_by`.

**Briefs, working notes, reviews and diagnoses** live untracked under `Saved/` (`u2/`, `u3/`, `cell-removal/`,
`audit-1/`, `Reviews/feature-covered-storey-roofs/`).

## 5. Open items

Carried by reference: [session 1 §5](./building-shell-arc-journal.md#5-open-items), plus the "Raised and not yet ruled"
list in the covered-storeys findings. Session 2's items follow, with those session 3 closed or changed marked, and then
session 3's own.

**From session 2:**

- ~~**A pipeline hard error reached by ordinary editing** (F64), and `s1h263/Court25`'s class.~~ Both Cell-laying throws
  are the union's tuck, labelled since `150e45c` (BSA.F87, BSA.D277). F64's own random layout was not rebuilt to confirm
  it.
- **Conflict reporting depends on triangulation** (F69). A fix belongs to the re-tag pass, not to rises.
- **Fused contact between a rise and an overhanging floor** needs an Edge kind for Gable–Underside (F71) before it can
  be a policy.
- **Golden inputs that build a rise are not C++-replayable** until the port builds rises (F74, session 2's decision
  249).
- **Whether the C++ shell-to-net adapter accepts a horizontal Roof face** (F63, F65). Unread on the C++ side.
- **The courtyard cut's overshoot** (session 1's decision 172): six of its fixtures were tucks and are cured (BSA.D276,
  BSA.D277). `s13/Court13`, `s2/Court15`, `s7/Court38`, `CutOvershootProbe` and the `Courtyard@` cases have no fold and
  are unchanged. A skeleton that takes a hole would remove the cut they depend on (BSA.D280).
- ~~**`s13/Court21` throws in Cell laying.**~~ Cured by the tuck pass; it builds with 1 Cheek (BSA.D277).
- **`cleanMesh` fails on a low cap at a convex corner** (F83). `RISE_MIN_CAP_CM = 5` guards it.
- **A stretch standing apart that a file splits into several runs builds several gables** (session 2's decision 256,
  M1).
- **The page imports the golden fixture set at start-up** (session 2's decision 248). Its load time is unmeasured.
- **Two measurement probes throw on a rise with no limit** (session 2's decision 238), and
  `experiments/gable-rises/claimed-band.ts` still restates the two-pitch sub-rule that BSA.D264 removed.
- **The editor's tests of `main.ts` and `edit-panel.ts` are browser runs by delegates**, not suite tests.
- **Shrinking a Ring past a rise and growing it back loses the rise** (session 2's decision 216).
- **The build blocks the main thread** (F64). No Worker.
- **Type backlog**: `saveMark` takes an inline object type; `offsetAlong` in `viewer/edit.ts` repeats `sideOffset` in
  `ring-forms.ts`.
- **The long links** (F64): about 1,000 characters per Ring, uncompressed.

**Added in session 3:**

- **A courtyard with a wing jutting out on both sides throws "no raw Ring wall cuts the courtyard"** (BSA.F90). It has
  no red test and no issue note, which BSA.D266 calls for; neither was written because the user said to dispatch no fix.
  Input in BSA.F90.
- **The cut branch of `buildPieces` in the pinned roof copy** still shapes a cut piece's ends from walls beyond the cut
  (BSA.F89). BSA.D278's rule only keeps such cuts away from it.
- **The scope of BSA.D266 is not ruled:** the older throw pins (33 throwing catalogue entries at F79, fewer since the
  tuck pass); pins of surviving Internal faces, Unclassified Edges and conflicts; and `KNOWN_DEFECT_POLYGONS` in
  `@proc-geo/test-fixtures`, whose pinned signatures the project's CLAUDE.md states as policy.
- **Five opt-in throws had no record** (BSA.F85): `s12/Court16` at three heights and `s6/Court8` at two. BSA.F87 found
  them to be tucks; whether they build since `150e45c` was not measured.
- **None of the four packages of this session has had an independent review** (`f388632..011455d`).
- **Why Manifold leaves a tuck is unknown** (BSA.F87, BSA.D277). The experiment of pushing a covered gable into the Ring
  that covers it was offered and not run.
- **A Ring of zero area or zero storeys is dropped as vacuously covered**, and the `input@1` report says nothing of
  dropped Rings (BSA.D271).
- **The random generator draws a Ring inside another in about 9 percent of its draws**, which are now single-Ring cases
  (BSA.F86); and no generator draws a wing beside a courtyard (BSA.F89).
- **Stale names left in the code:** the emptied residue classes in `golden.ts` and `pin-table.ts` (BSA.D277, BSA.D279),
  and Cheek pins worded "cheeks 1, expected 0", which predates BSA.D260.
- **`COURTYARD_JUT_WING` is a test fixture only**, so the viewer's selector does not list it (BSA.D279).
- **BSA.D268 links two issue notes that were merged** into [the union tuck note](./ISSUE-building-shell-union-tuck.md).
- **Owed to the C++ port** when a session has it: `droppedRings`, `tucks`, the `Tuck` kind, the cut rule of BSA.D278,
  and the removal of the two-pitch sub-rule.

**Added in session 4, the holed skeleton:**
- **An exterior edge is accepted before its face closes** on five solves (BSA.F95, BSA.F96), with an open issue note and
  a red test. Whether and when to fix it is the user's (BSA.D291).
- **The direct-strike split path has no neighbour guard** (BSA.F96, BSA.F98). Guarding it helps six sweep cells and
  harms `offedge:plus:k8:s47514`; that cell is undiagnosed and nothing is applied.
- **`partitionSpan` is the last id arithmetic in the event path** (stage 1 spec decision 33). Node 4's spec replaces it.
- **For node 4's spec, from the stage 1 review (BSA.F97):** the struck segment is searched over the whole graph; the
  guard is asked of the first validating segment only; `ringsOfSubPolygon` returns `null` when an edge bounds two
  segments; `asWholeEvents` wants one ring per merge; the partition dedupe is keyed on exterior id; `hasInteriorLoop` is
  not segment-aware.
- **54 along-edge sweep cells now fail on a degenerate ring with no event,** where they used to fail on a shattered
  partition (BSA.F96). Incomplete before and after.
- **The never-born splice is sound only for a whole ring of unborn bisectors,** and a throw in mid-layer leaves pending
  tokens in the link arrays (BSA.F97).
- **The project CLAUDE.md is stale in three places:** `handleInteriorEdges` is `handleInteriorNGon` (BSA.F91); the
  corpus is 53 clean and 7 defect (BSA.F92); `src/roof/` is not a byte-identical copy and its test pins behaviour
  (BSA.F94).
- **Added at the close of session 4, each smaller than §4's list for the user:** the direct-strike split path has no
  neighbour guard, and guarding it helps six sweep cells and harms one (BSA.F98); sub-floor cycles round hub nodes on
  three sweep cells (BSA.D302); 54 along-edge sweep cells fail on a degenerate ring with no event (BSA.F96); the
  dashboard's step-through drops step failures on single loops, and on a single-loop refusal draws the stale skeleton as
  live (BSA.D308, BSA.D324); the conflict list misses real overlaps of up to about 5 square metres, as before
  (BSA.F105); the early-acceptance file's roster cases cost four minutes of suite time for a guard that is now true by
  construction (BSA.D304); the piece rule's fallback and the splice of a never-born bisector are reached by no roster
  (BSA.D318, BSA.F97).
- **Owed to the C++ port, recorded and not designed** (BSA.D281): everything in this session. The solver's wavefront
  links, the holed input and loop table, the acceptance predicate, join and divide, the cross-ring events, the guard,
  the loop-aware consumers; and in building-shell the holed `Comp`, the deletion of the cut, 25 renamed goldens and
  every courtyard golden's bytes.
- **The dashboard's typecheck has 4 errors in `DolProductionComposer.tsx`** (lines 107, 170, 171, 224; dnd-kit event
  types), predating the build of BSA.D348 and outside this arc (BSA.F116). Its Jest suite is green.
- **From the review of the build of BSA.D348 (BSA.F117, BSA.D351), none designed against:** a ring mis-paired between
  two collinear, same-facing, equal-weight walls passes the flatness test; no test asserts that a decision-44 refusal
  makes no node, because no specimen of one exists since E′ was cured; decision 19 reads a level member's direction from
  its node and parents and never its basis, which `addBisectionEdge` can reverse on a near-antiparallel ridge; whether
  two gaps can truly face one wall is unproved.
- **Building-shell's viewer imports from `tests/` in six places** (BSA.F122): `GOLDEN_FIXTURES` in `viewer/main.ts`, the
  pin table, residue pins and robustness fixtures in `viewer/pinned-cases.ts`, a type in `viewer/defect-sources.ts`. The
  C++ port does not take the viewer, so it is not fixed in this arc's close-out.
1. **The untracked scratch folders under `apps/building-shell/experiments/` now live at
   `D:\Coding\building-shell-scratch\experiments`** (moved unchanged by the user's ruling, PBA.D16, 2026-12-06). Read
   every `experiments/<name>/` citation in journals 05 and 06, and the code of record in
   `skeleton-flat-ring-and-third-front-decisions.md`, there.
2. **The C++ arc MCF (modular-building-cell-free, Piste Perfect) asks whether the shell can drop Cells from its document
   and goldens, or mark them non-normative** (its message, 2026-12-12). Put to the user; this arc does not touch Cells.
   MCF was told this arc's scope: roof production only, face kinds unchanged, two new report warnings.
3. **`src/viewer/catalogue-facts.ts` is stale** since `8ce9067` re-pinned BridgeOverBlock; its three `viewer-facts`
   tests are red until the user runs, or allows a delegate to run, `CATALOGUE_FACTS_WRITE=1` with
   `tests/viewer-facts.test.ts` (BSA.D385).
4. **`examples/NarrowUpperStorey-draft.input (9).json` is untracked and unexplained**; the user has not said whether it
   belongs to the arc.
5. **Before any heavy CPU work (a test sweep, a golden re-export, a dev build), message the MCF session ("Cell Net vs
   octree proximity")**: it runs timed Unreal benches on this machine and asked on 2026-12-12 to be warned while one
   runs.
6. **The MCF session "Cell Net vs octree proximity" closed for a fresh context on 2026-12-13.** Its successor keeps the
   hold/clear protocol in its journal and messages this arc before any bench. Warnings before heavy CPU work go to
   whichever session `ListAgents` shows leading MCF; a successor may carry another name.
7. **No production build exercises the imprint's region cut** (`imprintRegions`; `imprint.added` is 0 on about 5,400
   builds at `92e7a25`: every fixture roster, the pitch sweeps and grid, random, courtyard, U and split-band seeds, the
   nudges and pitch-end cases). U2's cut removed the last cases that needed it (BSA.D403). `boundariesOf` stays anchored
   on `NarrowUpperStoreyGabled`. Whether the imprint is still needed, or should be removed, is for the Opus audit.
8. **Do not re-vendor this repo's goldens into the C++ repo before MCF's U4** (BSA.F135, BSA.D409): MCF's
   `LoadGoldenShell` reads `cells[]` and `netEdges[]`, and a sweep gates on `partialCells`, both of which the Cell
   removal drops. MCF's U4 deletes those checks with the C++ Cell step; any re-vendor is sequenced with MCF.
9. **Added at the close of session 8:** the cricket residuals note (`ISSUE-building-shell-cricket-residuals.md`) and the
   cutter-rim note hold U3's open reds (BSA.F142). Vitest's `testTimeout` stands at 120 s in `vitest.config.ts` at
   `767c1b2`, unruled. BSA.F138's lost assertions (the C++ replay inputs for U4; F-C's link-refused clustering, held by
   engineered tests only) are carried. Session 9 owes the user the extreme gable cases the user means to hunt for
   BSA.D430 (a). The tooling gap of BSA.D392 is carried: no `Scripts/review.py` and no `journal.py cite-check`, so every
   reviewer writes by hand.
10. **MCF's lead session is listed as "No-Cell Modular Building arc"** (it confirmed this on 2026-12-13). It cleared
    session 9's state suite. It may run untimed builds and sweeps alongside ours, and it will ask before U5's timed
    benches.

## Decisions

- **433. Cricket placement is specified by construction before anything further is built: an Opus spec writer amends the
  covered-storey roofs spec's cricket decisions in place, marked BSA.D433, to the user's algorithm (BSA.D432) and rules
  (BSA.D429, BSA.D430), and measures the design against BSA.F142 before it is written.**
  - Steps 1 to 4 of BSA.D432 (cricket-free shell, level edges, concave meeting, midpoint) stand as `767c1b2` builds
    them. Step 5 is what is specified: each end of the ridge is a target point (a gable's apex above the trough; a point
    on a roof's ridge parallel to the trough, no higher than it; or an existing vertical face), and the pitch and faces
    follow in closed form, with no bounds-and-bisection search.
  - The pitch bounds of decision 30 survive only where they serve BSA.D429 and BSA.D430.
  - **The same amendment takes the off switch (BSA.D431):** decision 35 is amended to allow it, and the spec says which
    tests run crickets on. That gives one spec for §4's items 2 and 3, and the switch's own build stays a separate unit,
    ahead of the rebuild, in the user's order.
  - **The measurement uses the rebuild's harness of 5,376 builds** (`Saved/u3/rebuild-runs/`), so every figure sits
    beside BSA.F142's: troughs left and created, the BSA.D429 and BSA.D430 compliance counts, and placement cost per
    build.
  - **The spec writer lists the extreme gable cases it finds, where the apex rule strains.** The lead puts them to the
    user before approving, as the user asked (§4).

## Findings

- **F143. The full suite at `767c1b2` is 8,465 passed, 79 failed of 8,544, with typecheck clean; four test files do not
  collect, because the rebuild removed `GapAligned1`'s pin and `tests/golden-fixtures.ts:77` still looks it up.** (a
  Haiku verifier at 4884b2e (code 767c1b2), 2026-12-13; Saved/session-9/state/, totals checked by the lead against
  test.log) It is the first full suite since BSA.F139's 9,584 of 9,615 at `58e4125`.
  - **The uncollected files** are `golden.test.ts`, `viewer-catalogue.test.ts`, `viewer-defects.test.ts` and
    `viewer-facts.test.ts`, all throwing `no pin GapAligned1`. BSA.F142 lists the cure of `GapAligned1` but not this
    breakage, and the golden drift test is among what did not run. The 1,071 fewer tests than at `58e4125` are mostly
    these files; the exact split is not counted.
  - **All 31 of BSA.F139's reds are still red.** The other 48 sit in BSA.F142's classes 1 to 6 where named: `P56.330u`,
    `G74h250u`, `Overhang@40`, `RidgeEdge8`; the `cleanMesh` caps of `Seed4Fuzz134` (eight tests), `Fuzz68` (two) and
    `BridgeOverBlock@40` to `@43`; `GableUnderTowerCorner`'s tuck; `OppositeGablesTPartFacing`; `Court3` at two heights;
    and about 14 stale `BridgeOverBlock` pins.
  - **Red beyond BSA.F142's list:** `ColumnBesideGable35` (draft 12; BSA.F142 names it red in its text);
    `export.test.ts`'s key list, which lacks `pointSinks`; `viewer-readout`; `roof-parts-agreement` cases 2d, 4j and 8a;
    the `SplitCourt8` 300 cm twin; and the nudges `ApexEdge12`, `RidgeEdge12` and `OverhangApexOnEave12`.
  - **Time:** the suite ran 1,945 s, of which `robustness.test.ts` took 1,941 s over 5,568 tests and
    `holed-grid-fuzz.test.ts` 911 s. No per-test durations were recorded (`vitest.json` was not written).
  - These reds belong to the tree the rebuild replaces. They are ruled by class after the rebuild (§4 item 3), with this
    as the starting list beside BSA.F142's.
