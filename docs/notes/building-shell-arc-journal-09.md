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

**As at 2026-12-14, branch `feature/covered-storey-roofs`, head after `1795d1a`, nothing pushed. The branch is ready to
merge into `main`; the merge and the push are the user's (BSA.D401).**

**The merge gate is met:**
- **The audit** over `fde018d..8da79dc` (BSA.D460) found three production defects. Each is fixed, reviewed and verified
  (BSA.D461 to BSA.D464).
- **The full suite on the merged tree** (BSA.F158): 13,808 passed and 123 failed of 13,931, typecheck clean. The 122
  reds are classed, and the user accepts them (BSA.D466). The 123rd is a timeout under load that passes alone.
- **`main`, with the skeleton-holes tail (BSA.D465), is merged in** (BSA.D478).

**In the merge commit** (notes-protocol), both `building-shell-covered-storey-roofs-decisions.md` and
`building-shell-cell-removal-decisions.md` go from `implementing` to `completed`, each with `verified_by`:
- the covered-storey spec cites `covered-storey.test.ts`, `cricket.test.ts`, `cricket-sweep.test.ts`,
  `cricket-ridge.test.ts`, `cricket-guard.test.ts`, `trough.test.ts`, `point-sinks.test.ts`, `surface-walk.test.ts`,
  `covered-predictions.test.ts` and `covered-locality.test.ts`;
- the Cell removal spec cites `provenance.test.ts`, `fold-check.test.ts` and `golden.test.ts`.

The journals whose `record_of` documents all finish are set `archived`.

**After the merge:**
- the C++ side takes the hand-off, `building-shell-cpp-handoff.md`, and re-vendors the goldens when it chooses
  (BSA.F151, §5.6);
- the deferred selective cap (BSA.D456) and the open items in §5 are carried to whatever arc takes them.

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
11. **Two slow test files predate U3 and do not build crickets** (BSA.F146): `holed-grid-fuzz.test.ts` (970 s; "grid 2:
    1,000 equal-gap islands, seed 2" alone 751 s) and `wire-round-trip.test.ts` (366 s). They are half the suite's time.
    Whether to trim them is not ruled.
12. **MCF called "hold" during the U3 rebuild (2026-12-13) for its U5 timed bench, 30 to 60 minutes.** The rebuild
    implementer was told to start no test run until the lead sends "runs released", which waits on MCF's "MCF bench
    done". Any run it had in progress is not a result.
13. **MCF's hold ended ("MCF bench done", 2026-12-13);** the U3 reviser's runs were released. The implementer of
    `6ae0f29` ran no test it committed during the hold, which is why BSA.D442 owes those runs to the reviser.
14. **Deferred by the user (BSA.D456): the selective wall-top cap.** U4 measured the cap's flat top visible where the
    wedge ending alone sinks the rise cleanly on `s1 Fuzz9` and `s1 Fuzz57` at 250 and 300 cm; `Fuzz54` breaks through
    with the cap (70.4 and 20.4 cm). BSA.D454's brief is `Saved/session-9/cap/brief-spec.md`.
15. **`journal.py verify` reports "D gaps: 468-477" for BSA, an artifact:** its gap check counts entry labels, not the
    id table's canonical numbers, which give the skeleton-holes tail's ten entries those ids (BSA.D478). A fix in
    `cmd_verify` with a test is owed to the vendored script; not done this session.
16. **A covered-storey test times out under the full suite's parallel load** (BSA.F158): "a storey above joins the host
    through the roof of the storey below it..." took 7.9 s in the full run at `1e457e1` and passes alone (its file 4.5
    s). Watch it; give it an explicit timeout only if it recurs.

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
- **434. The user, 2026-12-13: The user rules the extreme gable cases and the placement spec's interpretations as the
  spec writer recommended (BSA.F144).**
  - **An apex above the front roof's ridge yields:** the ridge stays no higher than the front roof's ridge and meets the
    gable face under the apex (`ColumnBesideTallGable` case #3, `s2h250/SplitCourt37`). BSA.D430's "no higher than the
    roof's ridge" outranks its "probably always" for the apex.
  - **An apex outside the trough leaves the ridge over the band's middle, meeting the gable's rake** (13 crickets,
    `GableUnderTowerCorner` among them). **An apex inside the trough but off-centre moves the ridge under it,** with
    unequal rakes (`Court13`, `U13`: 38.02° and 30.92°).
  - **A ridge end that descends into a roof short of its ridge is an acceptable end under BSA.D429,** as BSA.D430 says.
    On draft 12 the ridge stays level 0.45 cm under the apex and descends into the column's roof 9.4 cm short of its
    ridge, since a level ridge cannot meet both.
  - **No pitch cap:** the ridge meets its target however steep the cricket, up to 82° on a 10 cm trough. Capping at the
    roof's pitch costs 3 reds and 3 cures.
- **435. The BSA.D433 amendment to the covered-storey roofs spec is approved by the lead under BSA.D401, with the user's
  rulings BSA.D434 folded in as written.**
  - **What it is:** each ridge end is a target read by walking the cricket-free shell square to the trough; the ridge
    stands `CRICKET_TOP_MARGIN_CM` under the lower target, over an inside apex or the band's middle; pitches and ends
    follow in closed form; an end check refuses a cricket whose section would stand out. `CRICKET_BOUNDS`, `buryDepth`
    for crickets and the bisection are retired. Decision 78 states the BSA.D429 and BSA.D430 reading the tests use.
    Decision 35 takes the off switch (`BuildOptions.crickets`, the viewer toggle) and the test split: robustness sweeps
    run crickets off, without decision 76; `cricket-sweep.test.ts` runs crickets on over `CRICKET_SWEEP_CASES`;
    everything else, the goldens included, runs crickets on.
  - **Why approved:** it was measured before it was written (BSA.F144). It meets BSA.D429 and BSA.D430 by construction,
    cures the cost (0.34 ms a cricket), creates no trough, and leaves fewer reds than BSA.F142 (40 against 53). Each
    residual is a refusal the invariant names, never a silent defect.
  - **Held to `low-entropy-design`:** one target rule replaces four bounds and a search. `CRICKET_SWEEP_CASES` writes
    down a derived fact (which layouts hold a trough), which LE.R1 counts against it. It stays, because building every
    layout twice would double the sweep's cost, and the crickets-off sweep asserts the list exactly, so it cannot drift.
  - **Deferred in its §3:** a front roof that peaks at a hip crossing the band (8 builds, red by the end check) and a
    cricket spanning two islands (`GapAligned1`, `GapAligned3`).
  - **The order of the next two units:**
    - **The off switch first, as its own unit** (§4 item 2), on `767c1b2`'s placement. It also makes the four
      uncollected test files collect again (BSA.F143).
    - **The 120 s `testTimeout` comes back to 5 s in the rebuild, not the switch.** Crickets-on tests still cost up to
      14 s a build until placement is by construction.
    - **The rebuild then lands the prototype** (`Saved/session-9/measure/prototype/`) to the amended spec.
- **436. The off-switch unit is dispatched to a Sonnet implementer (brief
  `Saved/session-9/switch/brief-implementer.md`).** It covers `BuildOptions`, the viewer toggle, decision 76 left out
  when crickets are off, the robustness sweeps run crickets off against `CRICKET_SWEEP_CASES`, and the four uncollected
  test files of BSA.F143 restored, `GapAligned1`'s golden asserting the correct result. With crickets on, every build
  stays byte-identical to `767c1b2`'s. The cricket sweep, decision 78 and the 5 s timeout are the rebuild's (BSA.D435).
- **437. The off switch's draft (`70e699b`) goes to review with its interpretations ruled.**
  - **`BuildOptions` lives in a new `src/build-options.ts`, re-exported by `shell.ts`,** against §1's roster, which puts
    it in `shell.ts`. Accepted: otherwise `union.ts` would import a value back from `shell.ts`, which imports it, and
    the viewer's toggles would load the wasm modules. The roster is read as naming the public surface, which is
    unchanged.
  - **Accepted as specified:** `options` as a default parameter; `invariantViolations` taking the build's options as a
    third argument; layouts keyed `<group>|<name>`; the opt-in fuzz asserting no list, since its seeds lie beyond any
    list.
  - **The split-band twin test now compares the twins crickets-off,** so decision 69's "splitting leaves the shell
    unchanged" is no longer checked with crickets on. The rebuild's cricket sweep is to check the twins with crickets
    on, where a twin is in `CRICKET_SWEEP_CASES`.
  - **`CRICKET_SWEEP_CASES` is 1,735 layouts:** 1,671 from the harness records' cricket-free inverse ridges, plus 64
    seeded cases the tests build that no record covers. The crickets-off sweep asserts it.
  - **`golden.test.ts` now collects, but its `beforeAll` throws on `Seed4Fuzz134h300`'s `cleanMesh` cap and skips all
    810 tests.** The rebuild cures that throw (BSA.F144). That one fixture's throw can blind the golden set is put to
    the reviewers as a defect of the test's shape.
  - **`catalogue-facts.ts` and `golden/manifest.json` stay stale** (`GapAligned1`'s pins; `OppositeGablesTPartFacing`'s
    conflict): 3 viewer reds, re-recorded at U3's re-export (§4 item 3), not in this unit.
  - **The verifier reports each `BridgeOverBlock` robustness test by name,** so that any legacy pin green by matching a
    crickets-off defect is found (BSA.D266).
- **438. The off switch's first review is ruled (shape: 19 findings; safety: 8, 2 unconfirmed; reports
  `switch-shape-1.md` and `switch-safety-1.md` under `Saved/Reviews/feature-covered-storey-roofs/`), and the revision
  goes to a fresh Sonnet reviser.**
  - **Every cited finding is accepted as reported,** for the reviser to fix or rebut. Among them: the golden test's
    file-level `beforeAll`, which lets one fixture's throw skip all 810 tests, the drift test included; `GapAligned1`
    and `GapAligned3` red crickets-off with no issue note; `FlushOverReflex`'s two listed keys, which no crickets-off
    test checks; a default-options test that compares a call with itself; and the list's untyped, text-sorted names.
  - **Declined, safety's unconfirmed finding on the `BridgeOverBlock@45` to `@51` pins,** which the golden test asserts
    crickets-on and the robustness test crickets-off. The legacy pins are not re-pinned either way (BSA.D266). Whichever
    reading goes red is diagnosed, and the verifier reports each by name.
  - **Declined for this unit, safety's unconfirmed finding that no generated layout is built crickets-on.** True, and
    closed by the rebuild's cricket sweep (BSA.D435), the next unit.
  - **Declined, shape's finding that the measured list belongs beside the residue pins.** Decision 35 puts
    `CRICKET_SWEEP_CASES` in `robustness-fixtures.ts`. It names layouts to build, not a defect pinned.
  - **AMENDED by decision BSA.D461:** Its premise that the BridgeOverBlock legacy pins were never re-pinned is false:
    the merge-gating audit found them re-pinned to crickets-on values at 80d4909. They are converted to assert the
    correct result.
- **439. The off switch's review cycle 1 closes at `c7648c4`: every finding is fixed, declined by BSA.D438, or rebutted,
  and the one rebuttal is upheld.** S-F8 is upheld: `viewer/main.ts` queries the DOM and builds its scene at module top
  level, so no Vitest file can import it. The toggle's state transition is tested in `viewer-toggles.test.ts`, and the
  viewer stays a delegate's browser run (open items). T-F3 is accepted as partial: the sweep and grid are bands, while
  the pitch ends stay a list, because `G75h250u` to `G75h270u` hold no trough where `G74h250u` does. No second review
  cycle runs: all of U3 from `5fd1a2a`, this unit included, is reviewed again after the rebuild (§4 item 3). The
  revision goes to the verifier.
- **440. The off switch unit closes at `c7648c4` (BSA.F146), and the 5 s budget is ruled: the rebuild removes
  `testTimeout: 120_000` from `vitest.config.ts`, returning the suite to Vitest's default 5 s, as it stood at
  `5fd1a2a`.**
  - **A test may exceed 5 s only by its own explicit timeout,** as the aggregate tests did before U3 (`copy-integrity`,
    `golden`, `imprint`, `robustness`'s 3,600 s and others). A per-test timeout U3 added (`5fd1a2a..`) stays only where
    the test is an aggregate over many builds and its comment says so. A test over one fixture fits 5 s.
  - **The slow files that do not build crickets are not this arc's budget question:** `holed-grid-fuzz` (751 s on one
    test) and `wire-round-trip` (366 s) predate U3 and are carried as an open item.
  - §4 item 2 is done but for the timeout, which moves into item 3, as BSA.D435 said.
- **441. The U3 rebuild is dispatched to a Sonnet implementer (brief `Saved/session-9/rebuild/brief-implementer.md`).**
  It builds the BSA.D433 amendment from the spec writer's prototype, with the spec governing where the two differ. It
  adds `cricket-sweep.test.ts` (crickets on over `CRICKET_SWEEP_CASES`, the split twins included) and decision 78's
  `cricket-ends.ts`, retires placement by bounds and the 120 s timeout (BSA.D440), and updates the cricket-residuals
  note. With crickets off, every build stays byte-identical to `c7648c4`'s. The goldens are re-exported after review,
  not here. MCF was told of its targeted sweeps.
- **442. The U3 rebuild's draft (`6ae0f29`) is ruled for review, which runs during MCF's hold, since review needs no
  CPU. Its own new tests are unrun, so the reviser runs them once runs are released.**
  - **Accepted:** `cricketRidge` refusing an end found nowhere as well as the margin (decision 32 lists both); the
    island limit and the end check in `cricketPieces`, which holds the plan; the walk in its own `src/surface-walk.ts`,
    with `sideTarget` in `cricket.ts` as the roster has it; decision 78's ridge-above reading as the measure's (over the
    lowest top of the trough's Roof faces, by more than 0.05 cm); the sweep holding each layout to its robustness
    expectation, so legacy-defect layouts are red there under BSA.D266; and the split-band twin rule of decision 69.
  - **Not accepted, for the reviser:** `cricket-sweep-layouts.ts` restates `robustness.test.ts`'s regress list, because
    `LAYOUTS` fills only when that file is collected. One module defines the layouts and both files read it (LE.R8).
  - **Owed by the reviser once runs release:** run the new and rewritten tests and fix every number taken from the spec
    rather than a run; read `Seed4Fuzz134`'s refusing rule off the build; give `looseEnds`, `ridgesAbove` and
    `apexMisses` each a negative control; diagnose every legacy pin that reads cricket geometry and moves
    (`shell.test.ts`, `port.test.ts`, `narrow-upper.ts` and the others the draft names), never re-pinning it.
  - **The scratch pass over the 1,735 sweep layouts, before the hold** (`Saved/session-9/rebuild/sweep-measure.jsonl`):
    2,349 troughs, 2,325 crickets, 24 refused, 0 created, 70 point sinks; ridge ends 1,710 at a face, 2,124 within 0.5
    cm of a ridge or hip, 816 descending, 0 loose; 0 vertical faces, ridges above or apex misses; 54 red layouts. It is
    a lead, not a verified figure.
  - **The spec is set `implementing`,** overdue since U3's first commit (notes-protocol).
  - **The U3 review covers `5fd1a2a..6ae0f29`,** all of U3 (§4 item 3), with the shape and safety reviewers in parallel.
- **443. U3's first review (`u3-shape-1.md`: 39 findings, 2 unconfirmed; `u3-safety-1.md`: 21, 6 unconfirmed; under
  `Saved/Reviews/feature-covered-storey-roofs/`) is ruled, and the revision goes to a fresh Sonnet reviser.**
  - **Every cited finding is accepted as reported.** The weightiest: decision 78's three readings have no negative
    control, and `apexMisses` finds the apex from the placement's own record, so an off-apex ridge passes; `cricketEnds`
    returns empty when it finds no cricket; `surface-walk.ts` and three refusal paths have no direct test; legacy pins
    in `narrow-upper.ts`, `port.test.ts`, `shell.test.ts`, `gable-settings.test.ts` and `union.test.ts` were re-pinned
    or weakened with comments of the retired placement; a vertical back face is decided twice (`JunctionBack.kind` and
    the walk's `face` target); and dead exports and comments are left from the bounds placement.
  - **The legacy pins of safety F5 are expected values a correct cricket moves, not defects pinned:** each asserts the
    value its fixture builds under the new placement, read from a run, its comment attributing the change. A weakened
    assertion is restored.
  - **Declined, shape F37:** §1's roster keeps `storeyJunctions` in `cricket.ts`.
  - **Declined, safety F6:** a unit test that decision 32 refuses `GapAligned1`'s cricket tests the specified refusal.
    The trough stays red at build level, in the sweep, under the cricket-residuals note's class 3, which is BSA.D266's
    guard form.
  - **Safety F7 partly:** the claim that crickets cure `GapAligned1` and `GapAligned3` is struck wherever it stands.
    Their golden keeps asserting the correct result, red under the note; nothing is re-pinned.
  - **Ruled for safety F21: an apex lies strictly inside the band only if it stands more than `SHELL_TOLERANCE_CM` from
    each tip;** otherwise the ridge stands over the band's middle. Any corpus apex within 1 cm of a tip is reported to
    the lead with the rake it builds, since a near-vertical rake is close to the vertical face BSA.D429 forbids.
  - **The unconfirmed findings go to the reviser to confirm, then fix or rebut with a run's evidence:** safety F12
    (troughs of 0.01 cm or less dropped by `isTroughEdge`), F13, F14, F16 (throws in `readRidge` and `islandOf` where
    decision 32 wants a refusal), F20; shape F17 and F36.
  - **The reviser also owes BSA.D442's list,** once runs are released.
  - **AMENDED by decision BSA.D445:** Its ruling on safety F21 (an apex lies strictly inside the band only if more than
    SHELL_TOLERANCE_CM from each tip) is replaced: that tolerance still accepted an 89.98-degree rake. An apex is inside
    only if neither rake it gives is upright by CRICKET_UPRIGHT.
- **444. U3's revision 1 (`380c81d`) answers all 60 findings, and its rebuttals are upheld. Because the revision is
  large (21 source files, 4 new test files), a second review cycle runs on `6ae0f29..380c81d` before verification.**
  - **Upheld rebuttals:**
    - S-F10's island-limit case: no built cricket has a shortened back end, since a shortened end stands out and the end
      check refuses it.
    - S-F12: `isTroughEdge`'s 0.01 cm floor hides no trough. The shortest of 2,349 is 0.01015 cm, and a cricket on a
      shorter one rakes at about 89.7°, the vertical face BSA.D429 forbids. The floor is documented in `trough.ts` and
      tested either side.
    - S-F14: joining level edges by slope turns 142 round-off ends into point sinks (70 become 212).
    - S-F16's remaining two throws: internal-consistency errors that no sweep layout reaches.
    - S-F17: `.default([])` stays while the committed goldens predate `pointSinks`. **At U3's re-export the field
      becomes required.**
    - T-F4: a reader in `shell.ts` would need a value import from `union.ts` back to `shell.ts`.
  - **Accepted interpretations:** the walk decides what stands behind a trough; a ridge on no axis is a refusal; the
    stub is `CRICKET_SINK_CM` / tan(pitch), as decision 28 says; `degOfTan` moved to `ring-forms.ts` and snaps a pitch
    to its intended degree; the test reads "the back target set the ridge" as the apex within 2.0 cm over the ridge.
  - **BSA.D443's apex question is closed:** no gable apex inside a band lies within 1 cm of a tip (the nearest is 19.80
    cm). `SplitCourt1`'s two apexes lie exactly at a tip, so their ridges stand over the band's middle at 53° and 54°.
    The steepest rake of the 2,325 crickets is 81.99°.
  - **`Seed4Fuzz134`'s refusing rule is decision 33's end check at the front end:** the front roof falls away on the
    band's low line before the ridge's front end.
  - **The reviser's targeted runs, a lead:** the cricket sweep has 1,772 passed and 56 failed of 1,828, the draft's red
    set exactly, each under the cricket-residuals note's classes 1 to 11; the slowest sweep test is 0.74 s.
- **445. U3's second review (`u3-shape-2.md`: 32 findings, 1 unconfirmed; `u3-safety-2.md`: 9, 4 unconfirmed) is ruled,
  and the revision goes to a fresh Sonnet reviser.**
  - **BSA.D443's apex rule is replaced: an apex lies inside the band only if neither rake it would give is upright,** by
    one named production constant (`CRICKET_UPRIGHT`, the 1e-3 normal-z threshold `tests/cricket-ends.ts` holds as
    `UPRIGHT`). Decision 78's vertical-face reading reads the same constant. Safety F5 showed `SHELL_TOLERANCE_CM` from
    each tip accepting an apex 0.02 cm inside, which gives an 89.98° rake that decision 78 would itself call a vertical
    face. No corpus layout moves: the nearest apex to a tip is 19.80 cm (BSA.D444).
  - **Decisions 29 and 78 of the spec are amended in place to the code, marked BSA.D445:** the apex rule above, and
    decision 78's "the back target set it" read as the apex within `APEX_SET_BELOW_CM` (1.97 cm) over the ridge (safety
    F9).
  - **The crickets-off boundary admits one attributed change:** `drainsFrom`'s fix (first cycle's safety F13) may change
    `ShellReport.pointSinks` on a crickets-off build, since it corrects the reading, not the shell. The reviser measures
    `pointSinks` crickets-off before and after over the robustness layouts and lists every layout that moves (safety
    F3). Shells, faces and Edges stay byte-identical.
  - **Declined, shape F7:** `cricket-ends.ts`'s `troughLine` keeps its own reading of a trough's line. The test's
    independence from the placement's code is the point of decision 78, which the first cycle's safety F1 asked for.
  - **The unconfirmed safety F4 (the end check's depth against the reduced back end) and F8 (exact equality on plane
    arithmetic)** go to the reviser to confirm, then fix or rebut.
  - Every other finding is accepted as reported. Among them: the sweep's missing assertion of one trough per cricket,
    `drainsFrom`'s straight-boundary test at the 0.01 cm `reduceFaceLoops` tolerance, the untested "sides face no one
    way" refusal, the regress layouts still built twice, and the independence test that cannot fail.
- **446. U3's review closes at `d578351`: every second-cycle finding is fixed, declined by BSA.D445, or partly fixed
  with the remainder upheld, and U3 goes to verification without a third cycle.** The findings left were small, and the
  Opus audit over `fde018d..` (§4 item 5) reviews this range again.
  - **Upheld partial fixes:** T2-F4, `CricketTarget` as its own interface with no brand, since the codebase has no brand
    idiom; S2-F7, the independence test's crowded-plan variant without a wedge one, since no decided plan builds a wedge
    short of a new fixture.
  - **Accepted interpretation:** the apex rule tries each apex inside the band, highest first, and takes the first whose
    rakes are not upright under `CRICKET_UPRIGHT` (`1 / hypot(1, tan) < CRICKET_UPRIGHT`); otherwise the ridge stands
    over the band's middle. Decisions 29 and 78 are amended to it (BSA.D445).
  - **The crickets-off boundary is measured whole:** over 7,079 crickets-off builds, built at `c7648c4` and at
    `d578351`, no build holds a point sink and none moves. The same six `BridgeOverBlock@22.5` builds throw the same
    `cleanMesh` error at both.
  - **The reviser's targeted runs, a lead:** the cricket sweep has 1,772 passed and 56 red of 1,828, the same set as at
    `380c81d`; the slowest test is 0.74 s.
- **447. U3's residual reds are ruled by class at `d578351` (BSA.F147), and U3 closes out in one unit: the typecheck
  fixed, `pointSinks` made required, and the goldens re-exported with every change attributed.**
  - **The reds, by class, each red under a note and asserting the correct result:**
    - the cricket sweep's 56 and `GapAligned1`'s golden: the cricket-residuals note's classes 1 to 11 (the margin and
      end-check refusals, the two islands, `Fuzz5`'s `cleanMesh` throw, the Unclassified Edges, the tuck, the coplanar
      conflicts, the legacy `BridgeOverBlock` and `SplitCourt` Cheek classes);
    - the robustness file's 51: BSA.F139's cutter-rim 23 and baseline tucks, the legacy `BridgeOverBlock` pins, and
      `GapAligned1` and `GapAligned3` crickets-off;
    - the golden 196 and the stale viewer and export reds: drift from goldens exported at `fde018d`, which the re-export
      answers.
  - **The 5 s budget is met** (BSA.D440): no test over one fixture runs 5 s; the four over it are aggregates predating
    U3.
  - **The close-out unit, to a Sonnet implementer:**
    - fix the 8 typecheck errors;
    - make `pointSinks` required in `golden.ts`'s reader (BSA.D444);
    - re-export the golden set (`pnpm golden`) after warning MCF;
    - write an attribution table, by fixture, naming the cause of every byte that moves: a cricket placed on a named
      trough, `pointSinks` added, or else a finding for the lead;
    - regenerate `catalogue-facts.ts` only if the user allows it (BSA.D385).
  - **AMENDED:** Corrected by the lead: its list of classes omits roof-parts-agreement's three reds (cases 2d, 4j, 8a,
    'the union top surface is runB plus the plate'), red since 767c1b2 (BSA.F143), which no issue note or class holds.
    BSA.F149 counted them but did not class them. They are diagnosed before the merge.
- **448. The user, 2026-12-13: The user allows the U3 close-out implementer to regenerate
  `src/viewer/catalogue-facts.ts` by running `viewer-facts.test.ts` with `CATALOGUE_FACTS_WRITE=1`, once, after the
  golden re-export (answering BSA.D385's hold).** The implementer lists every fact that changes. If the permission
  classifier refuses again, it stops and reports rather than working around it.
- **449. The user, 2026-12-13: The user asks for 10 screenshots of different crickets, found by a Sonnet delegate
  sampling the corpus at random in the viewer.** It works from its own copy of `d578351` under `D:\Coding\`, so the
  close-out's edits to the working tree are untouched. The cricket code is the same at `d578351` and after the
  close-out. MCF is warned before the dev server runs.
- **450. The golden writer's three refusals are ruled: it writes every golden it can, leaves a refused fixture's
  committed files and manifest entry as they stand, and exits non-zero naming each refusal. Nothing is pinned and
  nothing is dropped.**
  - **The refusals:** `GapAligned1` (class 3, its trough refused across two islands) and `Seed4Fuzz134h250` and `h300`
    (class 4, decision 33's end check). Each keeps a trough that decision 32 refuses, so `goldenBuilt` throws: a clean
    golden measures a defect no pin enrols.
  - **Why this form:** enrolling a pin adds to the legacy defect pins, which the project CLAUDE.md forbids (BSA.D266).
    Dropping the three deletes their goldens, and with them the record that the defect exists. Left as committed, their
    golden tests stay red, asserting the correct result under the cricket-residuals note, until the troughs are cured.
  - **The close-out's attribution over the other 105 fixtures** (`Saved/session-9/closeout/golden-attribution.md`): 83
    files gain only `pointSinks: []` (no golden holds a point sink); 22 fixtures (44 files) gain crickets, each on a
    named trough and none left; the manifest gains the five coplanar conflicts of class 8 (`Seed2Fuzz109` and
    `Seed3Fuzz3` at both heights, `SplitBandAllGable75`); 138 files are unchanged. **Nothing is unattributed:** for all
    108 fixtures the crickets-off build equals the committed golden once `pointSinks` is set aside.
  - The typecheck is clean and `pointSinks` is required at `05bd524`.
- **451. The U3 close-out's re-export is accepted (`ee7cc83` writer, `9f1bc84` goldens, `05689d1` facts), with its
  interpretations; three stale expectations are updated as expected values, not pins.**
  - **The real export equals the scratch attribution** (BSA.D450): 128 files change (83 by `pointSinks` alone, 44 for 22
    fixtures' crickets, and the manifest); none is added or removed, and nothing is unattributed. The writer exits 1
    naming `GapAligned1` (class 3) and `Seed4Fuzz134h250` and `h300` (class 4).
  - **Accepted:** the three kept manifest entries gain `"pointSinks": []`, since the schema requires it and each
    measures 0 sinks; `golden.test.ts` reads the writer's own `goldenExport`; kept entries are read as records with a
    type guard.
  - **The facts table regenerated without a classifier refusal** (BSA.D448): `GapAligned1`, `pinned/GapAligned1` and
    `pinned/GapAligned3` leave `CATALOGUE_VALUES`, and `OppositeGablesTPartFacing` gains its class-8 conflict.
  - **Red as ruled, under the cricket-residuals note:** `GapAligned1`'s three golden tests and the two `Seed4Fuzz134`
    refusals; `BridgeOverBlockAt45`'s legacy manifest pin, never re-pinned.
  - **Updated as expected values a correct change moved, each with an attributing comment:** `viewer-catalogue`'s count
    (225 to 224, after the facts regeneration); `viewer-readout`'s lines (two cricket rake lines); `export.test`'s
    report keys (`pointSinks`, BSA.D444).
- **452. U3, the crickets, is closed at `916e28b` (BSA.F149); U4, the predictions and locality, is dispatched to a
  Sonnet implementer.**
  - **U3 delivered:** placement by construction (BSA.D433), the off switch (BSA.D431), the cricket sweep, decision 78's
    readings, the re-exported goldens with every change attributed (BSA.D451), and the 5 s budget (BSA.D440). Its reds
    are the 119 of BSA.F149, each classed.
  - **U4's work, against the spec as amended:**
    - **Predictions 49 to 55, 57 to 59, 67 and 68 as tests over the golden set.** Each compares the head's goldens with
      the goldens at the branch's base, `afe94a6`.
    - **Prediction 48's attribution table, base to head:** every difference is attributed to one prediction, by fixture.
    - **Locality 60 to 65 as invariants over the corpus,** and decision 66's perturbation test on `TowerThroughPlate` at
      k = 4.
  - **Owed by the earlier audit (BSA.D416), measured, not assumed:** the seven `input@1` replay files U1 deleted
    (`NarrowUpperStorey`, `NarrowUpperStoreyGabled`, `TallerUpper` and the four `Port` fixtures) return only if the
    fixture is C++-replayable; a fixture that builds a rise is not (BSA.F74).
  - **BSA.D400's re-open conditions are measured and reported:** a cap's flat top visible where the ending alone would
    sink the rise cleanly, and a breakthrough the cap does not stop (`Fuzz54`).
  - **A prediction found false outside the classes already ruled is a finding for the lead, not a fix:** U4 changes no
    production code.
- **453. U4's draft (`ddcd3ac`) is ruled: four spec texts are corrected, decision 66 takes the every-cricket reading,
  and the draft goes to review.** (1,634 new tests, 1,626 green; no production code changed.)
  - **Decision 66 exempts the plan rectangle of every cricket in the build,** not the varied Ring's alone. Decision 61
    makes a cricket a local feature of the Rings that cause its trough. The four Ring 1 variants were red only for the
    unvaried tower's own W-wall cricket (up to 19.7 cm over Ring 0, west of Ring 1's plan). Under this reading every
    variant passes, and the literal-reading tests are removed, since they encode a misreading, not a defect.
  - **Decision 65 is amended: a face of storey n's roof parts may connect to that storey's eaves, a Wall face of that
    storey, or a Roof face of a storey above it, at a valley, over its own plate island.** `FrameOnPlate`, test 45's own
    fixture, contradicted the text as written: storey 0's roof rises through the frame's well and meets storey 1's roof
    at valleys and crickets. The amendment keeps what 65 exists to catch, a piece reappearing detached beyond an upper
    storey, which touches only that storey's walls.
  - **Prediction 53 is corrected:** a rise's `farDist` may shorten where decision 17 ends it in its own storey's hip
    roof (nine top-storey rises do: `ThreeRingConflict`, `MidWallRise` and others). Band, pitch, limit plane and caps
    are equal.
  - **Prediction 58 is corrected:** `PortPokeOut250` and `PortPokeOut300` were not swallowed at the base; each built a
    storey-1 roof split by the lower gable. The prediction holds as the head's property.
  - **`G5.86h250` is attributed to the Cell removal** (its decision 52, BSA.D398): it threw in Cell laying at the base
    and builds clean now. Prediction 48 covers this spec's changes; the attribution table names it.
  - **Accepted interpretations:** stable predictions compare the head built crickets-off, with crickets-on held against
    crickets-off separately; a face's identity is kind, storey and plane; a Tuck is hidden (67); `TOUCH_LENGTH_CM` 1 cm
    for decision 62; the tower's sides varied one at a time and all four.
  - **The replay files:** `TallerUpper.input.json` is back; the other six build rises (`BUILDS_A_RISE`, BSA.F74), and
    the golden test's flag agreement holds on all 108.
  - **The reviser amends spec decisions 53, 58, 65 and 66 in place, marked BSA.D453.**
- **454. BSA.D400 is re-opened on its own first condition, met by U4's measurement: the selective cap is specified and
  measured before the Opus audit.**
  - **The measurement** (U4, 3,879 builds, each with and without `wallTopCap`): the cap's flat top is visible on 7
    builds of 5 fixtures. On `s1 Fuzz9` and `s1 Fuzz57` at 250 and 300 cm, removing the cap removes the flat top, closes
    the build with every counter 0, and nothing breaks through: the ending alone sinks the rise cleanly.
    `SetBackCappedRise` still needs the cap (150.0 cm breakthrough without it). `s3 Fuzz54` breaks through with the cap
    (70.4 and 20.4 cm) and worse without it (96.4 and 46.4). 372 other cap-on builds with an upper-storey poke are
    identical without the cap.
  - **The refinement BSA.D400 named to try first:** a cap applied only where neither the cut nor the wedge ending holds
    a rise. An Opus spec writer specifies it as an amendment to decision 20 and measures it over U4's roster; it must
    keep `SetBackCappedRise`'s cure and remove the flat tops of `Fuzz9` and `Fuzz57`.
  - It changes production code, so it lands before the Opus audit over `fde018d..`, which then covers it.
- **455. U4's first review (`u4-shape-1.md`: 43 findings, 1 unconfirmed; `u4-safety-1.md`: 15, 2 unconfirmed) is ruled,
  and the revision goes to a fresh Sonnet reviser with BSA.D453's spec amendments.**
  - **Every cited finding is accepted as reported.** Among them:
    - several prediction tests assert less than the spec states (48, 53, 54, 58, 64, 68);
    - the cricket locality check has no sliver rule;
    - `detachedRoofFaces` still encodes decision 65's old text;
    - the new helpers re-write ones the codebase has (`makeUnionFind`, the wall-line helpers, `cricketsOfPlan` and
      others);
    - the top surface is compared three ways;
    - the predictions file rebuilds every fixture crickets-off where `cricketFree` already holds the shell;
    - `cutterIntrusions` nests about seven deep.
  - **The committed baseline stays, reformed:** tests cannot read `afe94a6` from git, so its facts are committed data.
    It is written pretty-printed so a re-export is a reviewable diff, regenerated by a package script beside `golden`,
    and its schemas are picked from `GoldenManifestSchema` and `ShellReportSchema`, not copied.
  - **Prediction 48's attribution is committed and asserted:** a fixture-to-prediction map in the tests, with
    `conflicts` compared too. No test comment cites a file under `Saved/`.
  - **Unconfirmed, to the reviser to confirm, then fix or rebut:** safety F13 and F15, shape F38.
  - **The reviser also lands BSA.D453:** amend spec decisions 53, 58, 65 and 66 in place, marked BSA.D453; build
    decision 65's amended rule and decision 66's every-cricket exemption; remove the literal-reading tests.
  - **AMENDED:** The spec amendments to decisions 53, 58, 65 and 66 are the lead's, made after the selective-cap spec
    writer finishes its edits to the same file; the U4 reviser builds to BSA.D453 as written and does not edit the spec.
- **456. The user, 2026-12-13: The user defers the selective wall-top cap (BSA.D454) and sets the arc's last priorities:
  wrap up the work finished through cricket placement, and write a new hand-off document for the C++ port covering the
  shell and massing fixes and the cricket code.** (the user, 2026-12-13)
  - **Why the cap waits:** it matters little to the C++ work, which has not yet ported arbitrary gable rises, let alone
    arbitrary rise pitches.
  - **BSA.D400 stands as built, the cap everywhere.** The flat tops U4 measured on `s1 Fuzz9` and `s1 Fuzz57` at 250 and
    300 cm are carried as an open item. The spec writer was stopped before editing the spec, and its copy
    `D:\Coding\cap-proto` is removed, its junctions first.
  - **The hand-off's lead subject is the bug that started the arc:** coplanar gables clashing where there should be one
    gable. The better rules for how wall plates produce roofs resolve it, so getting them into the C++ codebase is the
    priority.
- **457. The arc's wrap-up under BSA.D456: the C++ hand-off is written now, and U4 finishes, then the Opus audit, then
  the merge.**
  - **The hand-off** is `docs/notes/building-shell-cpp-handoff.md`, a `technical-reference` modelled on
    `cpp-port-handoff.md`, written by an Opus delegate from the landed code. It leads with the coplanar-gable fix
    (covered-storey roofs decisions 1 to 16 and 54), portable on its own; then the other shell and massing fixes, the
    Cell removal as far as it bears on the port, the crickets as built, the wire and golden changes, the invariant kit,
    the residual register, and what waits on rises. It finds and states the C++ side's fork point.
  - **U4 stays in the wrap-up:** its reviser is mid-revision, and its tests are the evidence that the covered-storey
    roofs spec is `completed` (its `verified_by`). It is test-only.
  - **The Opus audit over `fde018d..`** the head runs after U4. The hand-off is corrected in place for anything the
    audit changes.
- **458. U4's revision (`fbfa816`) closes U4's review and goes to verification; the four spec amendments of BSA.D453 are
  made by the lead.**
  - **Every finding is answered:** 57 fixed, T-F43 rebutted and upheld (an exact string key cannot carry a 1 cm²
    tolerance across a change of pipeline). The unconfirmed S-F13, S-F15 and T-F38 were confirmed and fixed.
  - **`GapAligned1`'s decision 64 red is classed, not new:** four of its Roof faces span its two Rings, which stand
    0.001 cm apart and fuse in the union. That is its near-touching-islands defect, named now in the cricket-residuals
    note beside its class 3 and 9 entries. No tolerance is widened to turn it green.
  - **The reviser's runs, a lead:** `covered-predictions.test.ts` has 1,289 passed and 3 red (prediction 57:
    `GapAligned1`, `Seed4Fuzz134h250`, `Seed4Fuzz134h300`); `covered-locality.test.ts` has 547 passed and 1 red
    (`GapAligned1`, decision 64). `FrameOnPlate` and decision 66's Ring 1 variants are green under BSA.D453. No test
    takes 1 s.
  - **Accepted interpretations:** the baseline is the base pipeline's build of the head's golden fixtures, since the
    base's `golden@1` files carry retired fields the head's schemas refuse; it reproduces the old baseline on all 107. A
    cricket's plan is its piece rectangle.
  - **No second review cycle:** U4 is test-only, and the Opus audit over `fde018d..` reviews it again.
  - **Spec decisions 53, 58, 65 and 66 are amended in place, marked BSA.D453,** as BSA.D453 states them.
- **459. `roof-parts-agreement`'s three reds are closed at `8da79dc`, an expected value a correct change moved: the test
  compared a crickets-on union with algorithm B's run, which places none.** It now builds its union crickets-off
  (`{crickets: false}`); cases 2d, 4j and 8a are green, 54 of 54 pass, and a 1 cm mutation turns 53 of them red. The
  amendment to BSA.D447 is answered. Every red on the branch is now classed: the 119 of BSA.F149 less these three, plus
  U4's four (BSA.F152).
- **460. The merge-gating Opus audit is dispatched over `fde018d..8da79dc`** (U3, U4 and the `roof-parts-agreement`
  fix), with BSA.D418's mandate past the diff: the interplay across units, the specs' claims of exactness and
  equivalence (the closed-form ends, the crickets-off byte identity, the committed baseline), vacuous tests, and every
  red's class. Brief: `Saved/session-9/audit-2/brief-audit.md`; report:
  `Saved/Reviews/feature-covered-storey-roofs/audit-fde018d-crickets.md`. An upheld safety or correctness finding blocks
  the merge until fixed through the normal loop.
- **461. The merge-gating audit over `fde018d..8da79dc` is ruled (24 findings, 4 unconfirmed;
  `audit-fde018d-crickets.md`): three production defects block the merge, and one fix unit answers every finding.**
  - **Blocking, fixed in production:**
    - F1: the end check misses a valley crossing the end line. A probe stood 1.73 cm out of the front roof. The check
      also samples where valleys cross.
    - F2: past an eave the end check reads a roof overhead as burial. It stops where the walk stops.
    - **F3: a backstop guard.** After the second union, the build reads the final shell's inverse ridges (decision 76)
      and upright faces (`CRICKET_UPRIGHT`). Any cricket whose footprint holds one is refused, and the second union is
      redone without it, until none remains. This extends decision 32. The corpus measured no such case (BSA.F144,
      BSA.F149), so no golden is expected to move. The tests keep their own independent readings (BSA.D445).
  - **Also fixed:**
    - F8: `buildShellFromUnion` takes the cricket-free shell explicitly.
    - F24: the golden writer's error path guards its `JSON.parse`.
  - **F5, a BSA.D266 breach in the range:** the `BridgeOverBlock` pins were re-pinned to crickets-on values at
    `80d4909`, and the crickets-off robustness tests compare against them. They are converted to assert the correct
    result, red under the cricket-residuals note's class 10. This corrects BSA.D438's premise that they were never
    re-pinned.
  - **F7 and F17, a consequence of BSA.D450:** the three refused fixtures are excluded by name from the byte-identity
    tests, which would compare committed files with themselves. Their refusal test is the red that stands.
  - **Spec text corrected to settled behaviour:**
    - decision 26 states the 0.01 cm floor (F6; BSA.D444 upheld it);
    - decision 34 notes that decision 23's re-tag rule may give a cricket's back face the tag of the face it lies on
      (F10);
    - decision 32 names `readRidge`'s refusals (F19).
  - **Accepted as reported:** F11 to F16, F18, F20 and F23. **Unconfirmed, for the fixer to confirm, then fix or
    rebut:** F4, F9, F21 and F22.
  - **The hand-off is corrected in place for every production change** (BSA.D457).
- **462. The audit's fixes (`a7686ce`, `4f77484`) are accepted with their interpretations, and two follow-ups go back to
  the fixer.**
  - **Measured by the fixer, a lead:**
    - the backstop guard refused no cricket over 1,842 corpus builds;
    - no golden moved;
    - crickets-off builds hash identically for all 108 goldens;
    - the cricket sweep's red set is identical by name to the baseline's (56);
    - the golden, covered and robustness red sets are unchanged.
  - **Unconfirmed findings confirmed and fixed:** F4, unequal face tops behind one trough; F9, two face-loop readers,
    merged into one; F21, the end clearance; F22, a zero-area sliver read the thin way. None moves a corpus build.
  - **`BridgeOverBlock@45`, the last pin `80d4909` re-pinned, is converted:** `BridgeOverBlockAt45` becomes a fourth
    refused golden in BSA.D450's form, under class 10.
  - **The `SplitCourt8` twins' two cricket-sweep reds join the cricket-residuals note's table** under the baseline tuck
    class (BSA.F139).
  - **F14 is accepted as partial:** cases 2d, 4j and 8a are held to decision 76, the upright reading and runB outside
    their crickets. `cricketEnds`' other readings need a `ShellBuild`, which a Ring-less case cannot give.
  - **Next:** a review scoped to the fixes, `2931849..` the follow-ups, with the shape and safety reviewers; then full
    verification, which the merge cites with this audit.
  - **AMENDED:** Done at 24bfacb and 62f961f: BridgeOverBlockAt45 is a fourth refused golden (class 10), all 13 re-pins
    of 80d4909 converted; the SplitCourt8 twins are the note's class 12. golden.test.ts's green test
    'BridgeOverBlockAt45 measures genus 2 where its pin expects 1' pins the defect's signature, so it is deleted
    (BSA.D266).
- **463. The scoped review of the audit's fixes (`audit-fixes-shape-1.md`: 28 findings; `audit-fixes-safety-1.md`: 6, 2
  unconfirmed) is ruled, and a fresh Sonnet reviser takes both.**
  - **The safety review's own checks held:** the guard's retry loop terminates (each pass refuses at least one more
    junction of a finite set); crickets-off returns before the guard, the loop and `withCrickets`; `crossingLines`,
    `END_CLEARANCE_CM`, `surfaceHeightAt` and the zero-area triangle are right.
  - **Accepted as reported:**
    - the retry path that keeps some crickets has no test (S-F2), and neither do the new throw (S-F5) or a refused
      golden that gets cured (S-F6);
    - the guard's clip duplicates `plan-region.ts`'s (T-F4) and finds cricket parts by index where everything else uses
      `CRICKET_LABEL` (T-F5);
    - `buildShellFromPlans` repeats `buildShellDetailed` (T-F7);
    - the walk's step-up rule is written twice (T-F6);
    - the tests' duplicated helpers. BSA.D445 keeps the tests' readings independent of production, not of each other.
  - **S-F1 is bookkeeping:** `BridgeOverBlockAt45`'s "carries its residue class" red is expected, since BSA.D450 keeps a
    refused golden's manifest entry as committed. The cricket-residuals note names it under class 10.
  - **Unconfirmed, to confirm, then fix or rebut:**
    - S-F3: a refused-everything build returns its first union with cricket planes left in its tag table;
    - S-F4: a refused neighbour's trough could turn away a sound cricket;
    - T-F14: the end check reading a valley crossing at a different back-side depth.
- **464. The audit fixes' revision (`1a96b35`) closes their review, and the branch goes to its final verification, the
  merge gate's.**
  - **Two unconfirmed findings were real and fixed:**
    - S-F3: a build that refused every cricket returned a first union whose tag table held the crickets' planes (31
      entries against 24). Every second union now builds on a fresh part context and tag table, and the test compares
      with the crickets-off tables.
    - T-F14: at the back end the end check missed a notch in the island behind (a section 1.9 cm over the roof on a hand
      shell). It now reads either side of each step of the island's edge.
  - **S-F4's rebuttal is upheld:** the guard refused no cricket over 1,859 builds. Where it could wrongly refuse one (a
    refused neighbour's trough at a tip), it errs toward leaving a known trough, never toward building a defect.
  - **The reviser's runs, a lead:** no golden moved (108 byte-identity tests green); the cricket sweep 1,772 passed and
    56 red, every one classed; `golden.test.ts` 904 passed and 8 red, the four refused goldens.
  - No MCF follow-on session is listed, so no heavy-run warning is owed (BSA.F150).
- **465. The user, 2026-12-13: The user, 2026-12-13: merge the `feature/skeleton-holes` tail into `main`. Done locally
  at `0ff4ed8`, not pushed.**
  - **The tail** is `ccf3598..37c7a3f`, eleven commits made after that branch's merge to `main` and never merged
    themselves: `input@2`, `riseReplayable` (40 rise goldens admitted for the C++ port), the second C++ hand-off, the
    holed-fixture JSON export, and its journal entries. The C++ side vendors from `8687136` among them (BSA.F151).
  - **The one conflict,** an open-items list in `building-shell-arc-journal-06.md`, keeps both items. It was merged in a
    temporary worktree, since a verifier held this branch's working tree. The notes check is clean there.
  - **Not verified on `main` alone:** the tail was verified on its own branch (`dc6cb83`: 9,896 passed, 1 red by
    design), and `main`'s own change since `1c50a36` is outside building-shell. `main` is verified when merged into this
    branch (next).
  - **Next:** once the final verifier releases the working tree, `main` is merged into this branch. That merge resolves
    the 17 conflicts BSA.F151 foresaw: 11 generated files regenerated, 4 golden-machinery files reconciled to keep both
    `riseReplayable` and the refusals, and the two journals. The rise-replay rule governs the six `input@1` files U1
    deleted. Then a full verification.
  - **The journal ids that collide** (the tail's BSA.D369 to D378 and BSA.F125 to F126) are the lead's bookkeeping; the
    user is not to be asked about them.
- **466. The user, 2026-12-13: The user, 2026-12-13, accepts merging this branch into `main` with its classed reds:**
  about 122 of about 13,600 tests (the final verifier gives the exact figure), each asserting the correct result under a
  named class in an issue note (BSA.D266). The merge gate's "suite green" reads as "no red outside a named class".
- **467. `main` (with the skeleton-holes tail, BSA.D465) is merged into this branch by a Sonnet delegate, resolving
  BSA.F151's 17 conflicts, then fully verified. The merged rules are the tail's for the wire and rise replay, and this
  branch's for everything else.**
  - **The rule for each kind of conflict:**
    - **Generated files:** the nine golden inputs, `golden/manifest.json` and `catalogue-facts.ts` are regenerated from
      the merged code, never hand-merged.
    - **The golden machinery** (`provenance.ts`, `golden-fixtures.ts`, `golden.test.ts`, `viewer-catalogue.test.ts`)
      keeps both sides: the tail's `input@2` and `riseReplayable`/`riseReasons`, and this branch's refusals (BSA.D450,
      BSA.D462), required `pointSinks` and refused-golden bookkeeping.
    - **The six `input@1` files U1 deleted** (`NarrowUpperStorey`, `NarrowUpperStoreyGabled` and the four `Port`
      fixtures) return where the merged rule admits them. BSA.D374's contrary premise is superseded.
  - **Every golden byte that moves is attributed:** the version digit, the rise-replay fields, a restored input, or else
    a finding that stops the merge.
  - **The journals:** both lines' entries are kept. The tail's session-7 journal takes a file name the journal script
    reads, beside this branch's `journal-07`. Colliding ids are settled by `journal_migrate.py`'s id table, the later
    occurrence taking the next free number, reviewed by the lead (the user declined, BSA.D465).
    `journal.py verify --all-arcs` and the notes check pass.
  - **The hand-off's fork point and re-vendor sections are corrected:** the branch now holds `8687136`.
- **478. The merge of `main` into this branch is accepted (`0a03e1e`), with its interpretations; the tail's citations of
  its renumbered ids are rewritten.**
  - **What the merge measured, a lead:**
    - 0 of 217 shell and union files moved;
    - 55 inputs changed by the version digit alone;
    - 43 inputs added: the 6 U1 deleted, restored as rise-replayable, and 37 the tail added;
    - the 98 inputs match `main`'s and `8687136`'s byte for byte;
    - the manifest gains `riseReplayable` (true on 98), `riseReasons` and `input`, with no existing value changed;
    - every targeted red is the baseline's.
  - **The id table** (`docs/notes/journal-ids.csv`): the whole tail takes the new ids. Its BSA.D369 to D378 become
    BSA.D468 to D477, and BSA.F123 to F126 become BSA.F154 to F157; this branch keeps its own. This branch's ids are
    cited far more (22 commits and 13 files against 9 commits). **The next free ids are therefore D478 and F158; this
    journal's own numbering continues from there.**
  - **The tail's session-7 journal is `building-shell-arc-journal-7.md`,** marked superseded as head by session 8.
  - **Accepted:** the four refused goldens' kept entries rebuilt with `main`'s replay fields; the U4 replay-roster test
    expecting the six inputs as rise-replayable; `SKILL.md`'s id-table bullet corrected; the hand-off's §1 and §5.6
    corrected.
  - **About 80 citations in the tail's text (52 of them `BSA.D374`) name renumbered entries:** they are rewritten to the
    new ids in a separate commit, since a comment citing the wrong decision is wrong.
  - Next: full verification of the merged tree.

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
- **F144. Placement by construction, as the BSA.D433 amendment specifies it, costs 0.34 ms a cricket against about 508
  ms (the slowest build 0.79 s against 14.3 s). No placed cricket leaves a vertical face or creates a trough, and every
  ridge end meets a face, a ridge or hip within 0.5 cm, or descends into a roof. 24 troughs are left, every one a
  junction the new rules refuse.** (the Opus placement spec writer, 2026-12-13, a copy of 767c1b2 plus its prototype
  over the rebuild's 5,376-build harness (run e); Saved/session-9/placement-measure.md, table checked by the lead
  against the report)
  - **Against BSA.F142, over the same 5,376 builds:** 2,243 troughs in the cricket-free shells (21 more, from builds
    that threw before), 2,219 crickets, 0 troughs created (4 before), 74 point sinks (78), 0 cricket parts with a
    vertical face (2), 32 crickets with a tip stub over 10 cm (35; the longest 96.4 cm at 0.59°), and 40 red builds
    (53).
  - **The ridge stands `CRICKET_TOP_MARGIN_CM` under the lower of two targets, read by walking the cricket-free shell
    square to the trough:** a vertical back face's target is the lowest the surface stands over the 0.5 cm embed strip;
    a roof's is its own peak on the walk, never the top of a wall it runs into. The ridge stands over a Gable face's
    apex where the apex lies inside the band, and over the band's middle otherwise. The pitches follow, unequal under an
    off-centre apex. Of decision 30's bounds only `wallTop` survives, as the face target.
  - **The 24 refused troughs:** 10 nudge troughs whose roof does not rise (`RidgeEdge8` among them); 8 builds where the
    front roof peaks at a hip crossing the band, so the end face would show (`Fuzz4`, `Fuzz124`, `Fuzz129`, `Fuzz22`,
    both heights; `buryDepth` buries these nowhere either); `Seed4Fuzz134` (4); and `GapAligned1` and `GapAligned3`,
    whose back roof lies on another island.
  - **Reds:** BSA.F142's class 1 is cured but for `RidgeEdge8`; class 2 is cured but for `Seed4Fuzz134`, which no longer
    throws but keeps its trough; classes 3 to 5 are unchanged. New: `GapAligned1` and `GapAligned3` left, `Court33`
    gains an Unclassified Edge at both heights, and `s2h300/Fuzz5` throws in `cleanMesh`.
  - **Steep crickets:** 199 of 2,219 stand at 60° or more, the steepest 82° on a 10 cm trough under a ridge 34.6 cm up.
    Capping the pitch at the roof's own (run f) leaves 111 at 60° or more but makes 43 reds against 40, losing the cures
    of `Fuzz68`, `G74h250u` and `Overhang@40`.
  - **Gable crickets:** of 22, 9 have their apex inside the band. 7 attach within 0.45 cm. 2 yield to a lower front
    ridge: `ColumnBesideTallGable` case #3, 146.5 cm under the apex, and `s2h250/SplitCourt37`, 38.2 cm. 13 have no apex
    inside the band and meet the gable's rake over the band's middle. No trough spans two apexes.
  - **Draft 12** (`ColumnBesideGable35`): the ridge is at 599.654, 0.45 cm under the apex (the wing's hip falls 0.35 cm
    over the embed strip). It runs to x = 259.39, descending into the column's roof 9.4 cm short of that roof's ridge
    (603.554), and both rakes are 35.15°. A level ridge cannot meet both the apex and the column's ridge, which differ
    by 3.45 cm.
- **F145. `golden.test.ts` collects again at `c7648c4` and builds each golden in its own test: 247 pass and 137 are red.
  134 are byte drifts, because the committed goldens were last exported at `fde018d`, before U3's crickets. So the drift
  test cannot yet vouch that crickets-on builds are unchanged by the switch.** (the off switch's reviser at c7648c4,
  2026-12-13, targeted runs; and the lead's reading of git diff 767c1b2 c7648c4 -- apps/building-shell/src)
  - The other 3 reds: `Seed4Fuzz134` at 250 and 300 cm refuse in `cleanMesh`, each now one named test (BSA.F142 class
    2), and the fresh export holds 272 files against 268 committed.
  - **The boundary holds by construction instead:** the switch's only behavioural change in `src/` is
    `|| !options.crickets` on `unionStaged`'s early return, and every default is `{crickets: true}`. The lead read the
    diff.
  - **No legacy pin is green by matching a crickets-off defect:** all 29 `BridgeOverBlock` robustness tests are red
    crickets-off, the same in the draft and the revision. The six `@22.5` ones throw at a `cleanMesh` cap.
  - The drift test reads the crickets again from U3's re-export (§4 item 3).
- **F146. The off switch verifies at `c7648c4`: 9,513 passed and 262 failed of 9,775, typecheck clean, and all 55 test
  files collect. Every red is one the unit expected: none comes from a crickets-on build the switch changed.** (a Haiku
  verifier at 7799d18 (code c7648c4), 2026-12-13; Saved/session-9/switch/verify/record.txt and vitest.json, totals
  checked by the lead against vitest.log and vitest.json)
  - **Against BSA.F143's 79 reds:** 61 are still red. 18 are newly green: the cricket-caused robustness reds that now
    build crickets-off (`Seed4Fuzz134` C2 (4), `Fuzz68` and `Fuzz134` (4), `Court3` (2), the nudges `RidgeEdge8`,
    `RidgeEdge12`, `ApexEdge12` and `OverhangApexOnEave12`, the `SplitCourt8` 300 cm twin, `P56.330u`, `Overhang@40`,
    `G74h250u`).
  - **201 are newly red, all foreseen.** `GapAligned1` and `GapAligned3` are red crickets-off, under the
    cricket-residuals note's class 7. The viewer reds are 3, over the stale `catalogue-facts.ts` and manifest.
    `golden.test.ts` has 196, absent from the baseline because the file did not collect there: 134 byte drifts, 55 C++
    replay checks, the 2 `Seed4Fuzz134` refusals, the file set (272 against 268), `GapAligned1`'s residue class, the
    model-order oracle and two manifest ties. All of them read goldens last exported at `fde018d` (BSA.F145), and U3's
    re-export resets them.
  - **All 29 `BridgeOverBlock` reds are still red,** and the 101 others pass.
  - **Time:** the suite ran 992 s, against 1,945 s at BSA.F143. `robustness.test.ts` fell from 1,941 s to 368 s with
    crickets off. 32 tests ran 5 s or more, and 101 ran 2 s or more.
  - **The slowest tests are not the crickets':** `holed-grid-fuzz`'s "grid 2: 1,000 equal-gap islands, seed 2" ran 751
    s, and two grid 1 tests 121 s and 98 s (that file 970 s, 911 s at BSA.F143). `wire-round-trip.test.ts` ran 366 s.
    Crickets-on tests over the budget include cricket decisions 18 and 73 at 38 s and covered-storey decisions 9 to 12
    at 29 s, which the rebuild's placement is expected to bring under 5 s.
  - `pnpm --filter ... exec vitest run` prints `ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL Command "vitest" not found` after a
    failing run. It is noise: the JSON reporter's file is complete and agrees with the log.
- **F147. U3 at `d578351` runs 11,363 passed and 315 failed of 11,678, every test file collecting, with no timeout.
  Every red is classed, and the 5 s budget holds. But the typecheck fails: 8 errors, all in test files, which no reviser
  had type-checked.** (a Haiku verifier at 8b9201c (code d578351), 2026-12-13; Saved/session-9/rebuild/verify/record.txt
  and analysis.txt, totals checked by the lead against vitest.log and typecheck.log)
  - **The typecheck errors:** `cricket-sweep.test.ts:19` (implicit any); `robustness-fixtures.ts:1046`, `1047` and
    `1049` (`DrawnCase` against `NamedFixture`, and an undefined); `robustness.test.ts:274` and `280` (a `string` where
    the name unions `GapAligned${number}` and `CourtyardJutName` are wanted), and `305` (`readonly number[]` to
    `number[]`).
  - **Against BSA.F146's `c7648c4`:** 258 still red (golden 196, robustness 51, roof-parts-agreement 3, viewer-facts 2,
    and one each in covered-storey, export, holed-grid-fuzz, rise, viewer-catalogue and viewer-readout). 57 newly red:
    the cricket sweep's 56, all new tests and all under the cricket-residuals note's classes 1 to 11 (`s2h300/Fuzz5`'s
    `cleanMesh` throw and the two `SplitCourt8` twins among them), and `GapAligned1`'s golden "refused by nothing",
    class 3. 3 newly green: `clean.test.ts`'s float32 move bound for `Seed4Fuzz134` at 250, 263 and 300 cm.
  - **New tests:** 1,929, of which 1,873 pass; the 56 reds are all the cricket sweep's.
  - **Time:** 916 s. Only four tests run 5 s or more, each an aggregate with its own timeout that predates U3: three
    `holed-grid-fuzz` tests (689 s, 114 s, 94 s) and `viewer-draft`'s fuzz (21 s). The next slowest is 4.09 s. Per file:
    `holed-grid-fuzz` 896 s, `robustness` 359 s, `cricket-sweep` 219 s, `courtyard` 68 s, `wire-round-trip` 38 s (366 s
    at BSA.F146).
  - **The 196 golden reds still read goldens exported at `fde018d`** (BSA.F145); the re-export resets them.
- **F148. Ten crickets sampled at random from the viewer's catalogue are shot, with crickets on and off. The four the
  lead viewed meet BSA.D429 as built, and the viewer has no way to mark a cricket or show a point sink.** (a Sonnet
  screenshot delegate at a copy of d578351, 2026-12-13, seed 20261213; Saved/session-9/screenshots/index.md, shots 04,
  05, 06 and 09 viewed by the lead)
  - **The draw:** 224 enabled catalogue entries, shuffled under seed 20261213. 15 of the first 64 held a cricket, and 10
    were kept from different fixtures. Five troughs are against a storey-1 Wall, two against a Cheek, and three are roof
    against roof. Pitches run 26.98° to 63.57°.
  - **What the lead checked:** in `PortPokeOut300` (04) and `PortNarrowUpper300` (05) the cricket's ridge runs into the
    roof's existing ridge or hip junction. The vertical-looking red edge in 04 is that existing ridge seen end-on, also
    present crickets-off. In `HalfOffsetGablesSplit` (06), roof against roof, the ridge meets the gable apex.
  - **Viewer gaps, not geometry defects:** crickets are plain `Roof` faces with no colour, legend or label; the only cue
    is the hover text `cricket rake from ...` and the toggle. The report panel lists no `pointSinks`:
    `HalfOffsetGablesSplit` holds two, at (450, 186.10, 436.60) and (450, 213.40, 436.60), shown nowhere.
  - Four of the ten are pinned known-defect cases (`BridgeOverBlock@45/7r`, `SplitCourt11`, `SplitCourt29`,
    `SplitCourt1`). In `SplitCourt11` the pinned Cheek sits at the cricket's tip, but the Cheek count is 1 with crickets
    on and off, so the cricket does not make it.
  - **AMENDED:** The lead's claim that in HalfOffsetGablesSplit (06) the ridge meets the gable apex is withdrawn: the
    single view does not show where the ridge's back end lands. Only 04 and 05 were checked as stated.
- **F149. U3's close-out verifies at `916e28b`: 11,559 passed and 119 failed of 11,678, typecheck clean, every file
  collecting, no timeout. Nothing is newly red against `d578351`, and 196 tests are newly green: 191 golden drift reds
  and the five stale viewer and export expectations.** (a Haiku verifier at fa30079 (code 916e28b), 2026-12-13;
  Saved/session-9/closeout/verify/record.txt, totals checked by the lead against vitest.log)
  - **The 119 reds, all classed (BSA.D447, BSA.D450, BSA.D451):**
    - the cricket sweep's 56 (cricket-residuals classes 1 to 11);
    - robustness 51 (BSA.F139's cutter-rim and baseline tucks, the legacy `BridgeOverBlock` pins, and `GapAligned1` and
      `GapAligned3` crickets-off);
    - golden 6 (`GapAligned1`'s three and `Seed4Fuzz134`'s two refusals, and `BridgeOverBlockAt45`'s legacy pin);
    - `roof-parts-agreement` 3;
    - `covered-storey` 1 (`GableUnderTowerCorner`'s tuck, class 7);
    - `holed-grid-fuzz` 1 (`uniform-1-129`, baseline);
    - `rise` 1 (`OppositeGablesTPartFacing`, class 8).
  - **Time:** 946 s. The only tests over 5 s are the three `holed-grid-fuzz` aggregates and `viewer-draft`'s fuzz, all
    older than U3.
- **F150. MCF has merged into the C++ repo's main at 5a16153f1 and closed its arc, so it runs no more benches; future
  heavy-CPU warnings go to whichever MCF follow-on session is active.** (MCF's lead session, message to BSA, 2026-12-13)
  BSA.D409 held any golden re-vendor until MCF's U4 deleted the C++ Cell checks; the hand-off writer verifies at the C++
  main whether those reads are gone and writes the re-vendor section from that.
- **F151. The C++ side's building shell and goldens are vendored from `8687136`, which lies only on
  `feature/skeleton-holes`, in an 11-commit building-shell tail (`ccf3598..37c7a3f`) never merged to `main`. This branch
  shares `1c50a36` with it and is behind the C++ side on the wire.** (the C++ hand-off writer, 2026-12-13, reading the
  C++ repo by named targets; the lead confirmed the git facts with git branch --contains and git merge-base)
  - **The tail holds what the C++ side reads:** `input@2` (inputs written at `schemaVersion` 2, which the C++ reader
    requires, `BuildingShellReaderRefusals.cpp:130-135`); the manifest's `riseReplayable` and `riseReasons` (40 rise
    goldens admitted for the port); and 98 golden inputs against this branch's 55. The 55 shared files differ only by
    the version digit.
  - **Journal ids collide:** the tail's journal entries are numbered BSA.D369 to D378 and BSA.F125 to F126, which this
    branch's journals 06 and 07 also use for different entries. The C++ README's "BSA.D374 to D376" means the tail's.
    Merging the tail will conflict in `building-shell-arc-journal-06.md` and `-07.md`.
  - **The C++ shell code still holds the old premise:** `BuildingShellStoreyForms.cpp:12-45` solves each storey's roof
    over every Ring that holds it, so the coplanar-gable fix is unported.
  - **MCF's Cell condition for a re-vendor is met:** the C++ `main` (`471797a72`, holding MCF's merge `5a16153f1`) reads
    only vertices, faces and edges in `LoadGoldenShell` (`BuildingShellNetGoldenSupport.h:104-140`). A re-vendor still
    waits on the tail's wire format reaching this line, the merge of this branch, and the C++ sweep gates.
  - **The C++ rises spec is `completed` and replays 33 rise goldens,** which bears on the user's reading in BSA.D456
    that the C++ side has not ported arbitrary gable rises.
  - The hand-off is `docs/notes/building-shell-cpp-handoff.md` (BSA.D457).
- **F152. U4 verifies at `fbfa816`: 13,395 passed and 123 failed of 13,518, every file collecting, no timeout, the
  typecheck printing no error. U4 is closed.** (a Haiku verifier at 30e714e (code fbfa816), 2026-12-13;
  Saved/session-9/u4/verify/record.txt and compare.txt, totals checked by the lead against vitest.log)
  - **Against BSA.F149:** the same 119 still red; nothing newly green; 1,840 new tests, of which 4 are red, each classed
    (BSA.D458): prediction 57 for `GapAligned1`, `Seed4Fuzz134h250` and `Seed4Fuzz134h300`, and decision 64 for
    `GapAligned1`.
  - **Time:** 812 s; only the three `holed-grid-fuzz` aggregates and `viewer-draft`'s fuzz pass 5 s.
  - `roof-parts-agreement`'s three reds remain the one unclassed group (BSA.D447 as amended).
- **F153. The branch verifies at `1a96b35`: 13,660 passed and 122 failed of 13,782, typecheck clean, all 62 files
  collecting, no timeout. Every red is classed (BSA.D466 accepts them).** (a Haiku verifier at fbeb82d (code 1a96b35),
  2026-12-13; Saved/session-9/final/verify/record.txt, totals checked by the lead against vitest.log)
  - **Against BSA.F152's 123:** 120 still red; 3 newly green (`roof-parts-agreement` 2d, 4j, 8a, BSA.D459); 2 newly red,
    both `BridgeOverBlockAt45`'s golden tests asserting the correct result under class 10 (BSA.D462).
  - **305 new tests, all passing.** 41 removed, each by a ruling: the converted `BridgeOverBlock` pins' viewer entries
    (27), the refused goldens' byte-identity tests (BSA.D461, BSA.D462), the replaced independence test (F18), and the
    walk's reversed step-up rule (F2).
  - **Time:** 754 s; only the three `holed-grid-fuzz` aggregates and `viewer-draft`'s fuzz pass 5 s.
  - **This is the merge-gate record for the branch before `main` (with the skeleton-holes tail, BSA.D465) is merged
    in;** that merge takes its own verification.
- **F158. The merged tree (`main` with the skeleton-holes tail, merged into this branch) verifies at `1e457e1`:
  building-shell 13,808 passed and 123 failed of 13,931, typecheck clean, all 62 files collecting; core's
  `holed-fixtures-export` 5 of 5. The 122 classed reds are unchanged, and the 123rd is a timeout under load.** (Haiku
  verifiers at 1795d1a (code 1e457e1), 2026-12-14; Saved/session-9/merge-main/verify/record.txt and complete-1 to
  -3.log, totals checked by the lead against vitest.log)
  - **The timeout:** covered-storey's "a storey above joins the host through the roof of the storey below it..." took
    7.9 s in the full run, against the 5 s budget. Run alone twice, it passes, and the whole file takes 4.4 to 4.5 s. It
    passed in every earlier full run. It is the full suite's parallel load, not the merge; carried as an open item.
  - **Test counts:** 304 new and 155 removed, in golden, rise, covered-predictions, wire, playtest, provenance and
    viewer files. They come from the tail's 43 new inputs and from titles whose citations changed in BSA.D478's rewrite.
    The verifier did not pair them as renames.
  - **This is the merge gate's record for the branch head,** with the audit over `fde018d..8da79dc` (BSA.D460, its fixes
    BSA.D461 to BSA.D464).
