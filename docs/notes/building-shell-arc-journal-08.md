---
title: "Building Shell Arc: Session 8 Journal"
type: workflow
area: building-shell
status: active
date: 2026-12-12
record_of: ["./building-shell-covered-storey-roofs-decisions.md", "./building-shell-gable-rise-proposal.md", "./building-shell-viewer-editing-proposal.md", "./building-shell-gable-stretch-settings-decisions.md", "./building-shell-prototype-decisions.md", "./skeleton-wavefront-order-decisions.md", "./holed-skeleton-roadmap.md", "./holed-skeleton-vision.md", "./skeleton-loops-input-decisions.md", "./skeleton-join-and-divide-decisions.md", "./skeleton-edge-acceptance-decisions.md", "./ISSUE-skeleton-edge-accepted-before-its-face-closes.md", "./skeleton-loop-consumers-decisions.md", "./skeleton-simultaneous-rings-decisions.md", "./skeleton-loop-contact-decisions.md", "./dashboard-holed-fixtures-decisions.md", "./building-shell-holed-roof-decisions.md"]
---

# Building shell arc: session 8 journal

**Superseded as head by [session 9](./building-shell-arc-journal-09.md),** closed at a fresh context for session 9:
cricket placement by construction, the off switch, then U3's rebuild on 2026-12-13 with decision 432 and finding F142.
Continues [session 7](./building-shell-arc-journal-07.md). Decisions continue at 387 and findings at F131, cited
project-wide as BSA.D387 and BSA.F131.

## Reading order for a fresh context

1. §2, §4 and §5 below, then §3 for the operational manual.
2. The user's cricket rulings, each with `journal.py show`: BSA.D422, BSA.D423, BSA.D425, BSA.D429, BSA.D430, BSA.D431
   and BSA.D432 (the user's placement algorithm, which session 9 specifies), and BSA.D428 (superseded) for what not to
   do. Then the rebuild's measurement, BSA.F142, and the design it built, BSA.D426.
3. The spec, `building-shell-covered-storey-roofs-decisions.md`: its cricket decisions 26 to 36 and 70 to 77 as amended
   in place (BSA.D424, BSA.D425), and decisions 17 to 19 (BSA.D396) for the burial the crickets reuse.
4. **Do not read any journal end to end**, this one included; fetch only what §4 cites.
5. Before any heavy CPU work, message MCF's lead session (BSA.D409; it answers "hold" or "clear"); `ListAgents` names
   it.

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

- Branch `feature/covered-storey-roofs`, cut from `main` at `afe94a6` on 2026-12-12. No upstream, nothing pushed or
  merged. Head at bootstrap `fbcbb1d`.
- **Inherited, not re-run:** BSA.F130's figure at `5cbd4b9` (building-shell 9,801 passed, 12 failed of 9,813; typecheck
  clean). `git diff --stat 5cbd4b9 fbcbb1d` touches only the session 7 journal, so the code is the tree that record
  vouches for. The twelve expected reds: the eight tuck tests of BSA.D384, the three `viewer-facts` tests over the stale
  `src/viewer/catalogue-facts.ts`, and `uniform-1-129`.
- The baseline at `513b6c5`: 9,886 passed, 1 failed of 9,887; the 74-test drop is unaccounted (BSA.F130).
- Untracked: `Saved/` (review reports, never staged) and `examples/NarrowUpperStorey-draft.input (9).json`, which
  differs from draft 10 only in its two N/S gable pitches (45° against 22.5°); the user thinks 10 superseded it at once
  (2026-12-12), and nothing reads it.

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

## Decisions

- **387. U2, the ends and the cuts, goes to one Sonnet implementer on `feature/covered-storey-roofs` from `fbcbb1d`,
  through the web team's write, review, revise and verify loop.** Its scope is BSA.D370's as BSA.D376 corrects it: spec
  decisions 17 to 25, decision 36 less its crickets, `ShellReport.stranded`, tests 43 to 45, and the deletion of the
  wall-top cap (spec decision 20).
  - Crickets, `CRICKET_TOP_MARGIN_CM` and the grazing tolerance of decision 19 are U3's; the golden re-export and the
    predictions are U4's.
  - U1 left U2 `stackTopAt`, `keptRoofHeight`, `planIslands`, `withDrops` and the clip of BSA.D375 in `cover.ts`, and
    the covered-storey fixtures in `COVERED_STOREY_FIXTURES`; U2 builds on them and duplicates none.
  - The brief is in `Saved/u2/brief-implementer.md`, untracked; the working note beside it.
- **388. U2's readings of the spec, ruled before dispatch so the implementer builds one answer.**
  - **Who cuts (decision 24):** only the islands of storey n + 1's plan cut storey n, and every such island stands on
    plate n by construction. An island over no kept roof island of storey n has nothing to subtract; a storey above n +
    1 never cuts storey n, its overhang being the floor cap's.
  - **The host (decision 18):** storey n's hip solids as cut, and every raw part of every storey above n (wall prisms,
    hip solids, gable pieces, rises) as cut and ended; never a wedge of storey n. This is decision 36 read literally:
    cuts before ends, top storey first.
  - **The tolerance (decision 19):** `SHELL_TOLERANCE_CM` as written. U2 records each grazing case it meets, an apex
    level with its host's ridge, as data for U3, which fixes the tolerance (BSA.D370).
  - **The depth (decision 17):** the depth returned is one at which the section lies inside the host, and never short of
    the true first such depth by more than `SHELL_TOLERANCE_CM`, so an ending never opens a visible gap. A wedge buried
    at depth 0 is wholly hidden and builds no part, which is not an error; each fixture where one occurs is reported.
  - **The cut condition (decision 22):** read from `keptRoofHeight`, and exact over the piecewise-planar roof: no peak
    between two read points may be missed.
  - **`CUTTER_INSET_CM` is 1 cm**, more than `SHELL_TOLERANCE_CM`, so every cut face lies strictly inside the stack.
  - **Cut faces are tagged Internal**, an existing kind that never reaches the output, so U2 changes no face kind,
    ShellEdge kind or face provenance and BSA.D379 needs no message to MCF. Any change that would is stopped and brought
    to the lead.
  - **`stranded`** holds one entry per stranded piece, storey ascending, with its warning in words beside
    `swallowedWarning`.
  - **Part order:** raw part ids and faceIDs keep today's issue order (storey ascending, as `buildStoreyParts` issues
    them); building the host top down must not reorder them. If it cannot hold, the implementer stops and reports.
  - **Pins:** the implementer runs no suite and re-pins nothing on guesswork. A pin the verifier finds moved is
    re-pinned only where the new value is the correct result under a named U2 decision; an unattributed move is reported
    as a finding. Golden drift reds are U4's and are listed by fixture; U2 re-exports nothing.
  - **AMENDED by decision BSA.D389:** Its last clause, that golden drift reds are U4's and U2 re-exports nothing,
    contradicts BSA.D371 and is struck; the lead's error, from not fetching BSA.D371 before ruling.
  - **AMENDED by decision BSA.D391:** Its depth-0 clause is replaced: a wedge is ended only after it has stood out of
    its host, and only a wedge that stands out nowhere builds no part.
- **389. U2 re-exports the golden set it changes, in its own commit, after its code is reviewed and verified, as
  BSA.D371 rules for every unit.** Each changed fixture is listed with the spec prediction that explains it (48 to 59,
  67, 68); a change no prediction explains stops the unit for a ruling (spec decision 48).
  - Adding `stranded` to `ShellReport` changes every golden's bytes by that field alone; that change is attributed to
    decision 25 for the whole set, and any other difference is attributed per fixture.
  - The viewer shows `stranded` beside `swallowed`, as BSA.D371 rules.
- **390. The user, 2026-12-12: Draft 9 is deleted** (`examples/NarrowUpperStorey-draft.input (9).json`, untracked): the
  user ruled it superseded by draft 10, which differs only in its two N/S gable pitches (45° against 22.5°), and nothing
  in the arc read it. Closes open item 4.
- **391. A wedge's `buryDepth` is the first depth at which its section lies inside the host after it has first stood out
  of it; a wedge that never stands out builds no part.** The U2 draft (`6037be4`) returns instead the depth from which
  the section stays inside to the reach, and flagged the choice; this ruling replaces both readings.
  - Spec decision 17 and the spec's preamble say a wedge "ends where it is first buried". A wedge that stands out and
    then passes into a storey above ends there, even if it would emerge again past that storey: that is the case
    decision 17 exists for, the robustness rises standing through a storey above (BSA.D376). The draft's reading would
    carry such a rise on past the storey, so it is declined.
  - A wedge whose start is hidden (a covered stretch kept under BSA.D375 that lies inside the storey above at its wall)
    has not yet stood out, so it is not "first buried" at depth 0; it runs on until, having stood out, it is buried. The
    literal "first inside depth" would delete it and the gable BSA.D375 keeps.
  - BSA.D388's depth-0 clause is amended to this: no wedge is ended at a depth where it has not yet stood out, and only
    a wedge that stands out nowhere between its wall and its reach builds no part.
  - `buryDepth`'s precision property in BSA.D388 stands: never short of the true depth by more than
    `SHELL_TOLERANCE_CM`.
- **392. U2's first review is ruled: 34 findings (26 shape, 8 safety), every confirmed one accepted as reported, both
  unconfirmed declined.**
  - **The cut condition's `SHELL_TOLERANCE_CM` stands.** BSA.D388's "exact" forbids a peak missed between read points;
    it does not forbid comparing within the project's equality tolerance, which the clip of decision 14 (`stretchFits`)
    applies to the same comparison.
  - **The stranded check's reading stands:** a piece touches the plate where its lowest point is at plate height within
    `SHELL_TOLERANCE_CM`, since a roof part of storey n reaches plate height only over storey n's own footprint; and a
    piece no thicker than `SHELL_TOLERANCE_CM` is boolean round-off, no piece, as `negligible` treats an area.
  - Accepted and worth stating here: `buryDepth`'s probe grid cannot meet BSA.D388's precision property, since a buried
    interval narrower than the probe spacing goes unseen; the revision must find the first burial after standing out
    without such a blind spot. The host reads every storey above the point, not only an unbroken stack (decision 18).
  - The shape review's chief finding is accepted: the cutter is built two ways and spread over three modules; it is
    built one way, in one place.
  - The project has no `Scripts/review.py` and `journal.py` has no `cite-check`, so both reviewers wrote their reports
    by hand in the review-format layout. A gap in the tooling the review-format skill expects, recorded, not fixed in
    this arc.
- **393. The user, 2026-12-12: The stale `src/viewer/catalogue-facts.ts` is regenerated by a delegate after U2 is
  verified, in U2's golden re-export commit** (`CATALOGUE_FACTS_WRITE=1` with `tests/viewer-facts.test.ts`), so the
  table is rewritten once over U2's results rather than twice. Answers BSA.D385's wait on the user; MCF is messaged
  before the run, as for any heavy CPU work.
- **394. U2's second review is ruled: 31 findings (23 shape, 8 safety), every confirmed one accepted as reported, and
  both unconfirmed upheld.**
  - **Safety F1, upheld: `buryDepth`'s event set is cut to what lies over the wedge.** A plane, polygon or level line
    that stands over no point of the wedge's rectangle (`pieceRect`) cannot bend any gap in its section, so leaving it
    out keeps the search exact. The cost the event set adds is then measured by the verifier against the 5 s budget.
  - **Safety F3, upheld: a test builds a gable piece that a cut really subtracts from.** `CutGable` ends its wedge
    against the upper storey's wall before the cutter starts. An island that covers part of a wedge's band, over a roof
    low enough to pass the cut condition, is cut and not buried. If no layout reaches that path, the reviser shows why,
    and the path is removed as dead.
  - Accepted and worth stating here: the cutter registers dead faceIDs (its top plane, and every cutter against every
    hip), which the golden's tag table writes out and which shift every later part's faceIDs. Only faces that can land
    on a part are registered. The raw-part order test asserts faceID and tag order through `unionPlans`, as BSA.D388's
    clause says.
  - **After revision 2, U2 goes to verification with no third review cycle.** Its `fixed` answers are accepted as
    reported, and the Opus audit of BSA.D370's item 4 checks them; this is how U1 closed (BSA.D386).
- **395. U2's verification failure (BSA.F131) goes to an Opus diagnosis before any further revision, and decision 19's
  grazing measurement moves from U3 into it.** U2 cannot be verified without the inside rule, and the spec says that
  rule is measured before it is fixed.
  - The diagnosis attributes the failures by toggling the ends, the cut, the stranded check and the wall-top cap's
    deletion one at a time. It tests the lead's grazing hypothesis on the hand-derived cases and the sampled robustness
    failure. It measures candidate inside rules: today's +`SHELL_TOLERANCE_CM`, a clearance, and burial only over a run
    of positive width.
  - It works read-only on the main tree, in a copy of its own, and runs no full suite. MCF was warned of its test runs.
  - BSA.D394's rule that U2 goes to verification without a third review cycle stands for the revision this diagnosis
    leads to. That revision is verified again, in full.
  - Brief: `Saved/u2/brief-diagnosis-r2.md`.
- **396. Decision 19's inside rule is fixed as a clearance: a section is inside its host where every point of it lies at
  least `SHELL_TOLERANCE_CM` inside the host, never within it of the surface.** This is the measurement decision 19
  waited on (BSA.F132): the rule as written ends almost every wedge a hair short and causes 4,999 failures, while the
  clearance matches the ends switched off within eight tests and still ends the wedges a storey above swallows. The
  spec's decision 19 is amended in place.
  - A coplanar or grazing run is therefore not a burial; such a wedge runs on, hidden, as before U2, and prediction 50
    holds for it unchanged.
  - **Where a wedge is buried at a step, its end moves `SHELL_TOLERANCE_CM` past the burial depth when its section stays
    inside by the clearance over that stretch**, so its end face lies inside the host and never coplanar with the wall
    that buries it (`Court17`, BSA.F132). This is the diagnosis's suggestion and is unmeasured: the reviser measures it
    on `Court17`, and if it does not clear that case, reports instead of building on it.
  - The seven `covered-storey` tests that pin the old hand depths are rewritten to the clearance rule's depths, not
    re-pinned to failures.
- **397. Revision 3 of U2 builds BSA.D396's inside rule and the step margin, and traces and fixes the cut's own defects
  (BSA.F132).** It goes to a fresh Sonnet reviser, which may run targeted test files and `-t` filters on named fixtures
  as discovery, never the full suite; verification stays the lead's.
  - The cut's defects are traced to their mechanism and fixed, not pinned: the surviving cut face at the inset in
    `Seed11Fuzz10`, the flush-wall conflicts in `Court25` and `Court0`, `P45.258u`'s Unclassified Edges, `cleanMesh` in
    `BridgeOverBlock@22.5/7r`, and the Cell throw in `G5h250u` to `G5h300u`.
  - Known-defect pins that the cut moved by a float32 hair follow the project rule: none is re-pinned to its new
    signature. Each is rewritten to assert the correct result and named red under its open issue note, unless the move
    is a cure.
  - The two tests that contradict the code are corrected to what the spec says: the raw-part order test reads a fixture
    whose hip solid is kept, and FlatProbe reaches its hard error by a route `buildStoreyParts` still takes.
  - **The wall-top cap waits on the user** (BSA.F132: no inside rule replaces it for a rise taller than the storey it
    passes through). The revision leaves it deleted, and its two tests stay red, until the user rules.
  - Golden re-export and the catalogue rebuild (BSA.D389, BSA.D393) follow verification, as before.
- **398. The user, 2026-12-13: The Cell removal comes forward: it is its own unit, run on this branch after U2 lands
  green and before U3, and not after the merge as BSA.D381 placed it.**
  - U2 lands first, with its goldens re-exported and attributed (BSA.D389), so no golden change of U2's is confused with
    the removal. The removal then has its own golden re-export, attributed wholly to it.
  - The shell drops its Cells; marking them non-normative is no longer the choice. What else goes with them
    (`face.sources`, `partialCells`, the Cell-laying throws, the Cell conventions in the report, the viewer's Cell
    views) is for the unit's own spec.
  - Before it changes the document, MCF is messaged (BSA.D379), since `face.sources` is face provenance read from the
    Cells and MCF owns everything downstream of the Cell cut.
  - U3 and U4 then never build Cells.
- **399. The Cell removal's spec is dispatched to an Opus spec writer now, beside U2's revision 3, as
  `docs/notes/building-shell-cell-removal-decisions.md` (draft).** It writes only that file, so it does not collide with
  the reviser. The spec is put to the user before any code, and MCF is asked before face provenance changes (BSA.D379,
  BSA.D398).
- **400. The wall-top cap is restored: spec decision 20, which deleted it, is struck, and prediction 56 with it.** The
  user left the call to the lead on 2026-12-13, asking for the reasoning on record so it can be re-opened.
  - **Why:** decision 20 deleted the cap on the premise that the cut and the wedge ends replace it (BSA.D376), and
    BSA.F132 measured that premise false for a rise taller than the storey it passes through. `SetBackCappedRise` breaks
    through the set-back storey's roof by 149.7 cm under every inside rule: it is buried only about 75 cm past that
    storey's wall, and decision 22's all-or-nothing cut does not apply at the island. With the cap both its test and
    `SplitCourt8`'s twin pass. A visible breakthrough is the defect this spec was written to remove; a flat top at the
    upper storey's plate is the pre-U2 state, known and labelled.
  - **Declined:** keeping the cap deleted, since it accepts a 150 cm breakthrough as a red test. Also a cap applied only
    where neither the cut nor the ending holds a rise, which would keep prediction 56 elsewhere but is unmeasured and
    more machinery. It is the refinement to try first if this is re-opened.
  - **What changes back:** `wallTopCap` returns to `RISE_CAPS` and `RISE_CAP_NAMES` as before U2; decisions 17 and 22 to
    25 stand beside it. Under the clearance rule a rise the cap binds is no longer ended by the storey above, so the
    cap, not the ending, sets its top there.
  - **Re-open if:** U4's measurement finds the cap's flat top visible on a fixture where the ending alone would sink the
    rise cleanly; or a fixture's breakthrough survives the cap (`Fuzz54` does, predating U2); or the selective cap is
    built and measured, and shows no breakthrough on the roster.
  - **AMENDED by decision BSA.D454:** Re-opened on its first condition: U4 measured the cap's flat top visible on s1
    Fuzz9 and s1 Fuzz57, where the wedge ending alone sinks the rise cleanly. The selective cap is specified next.
- **401. The user, 2026-12-13: The lead has the steer for the rest of the arc** (the user, signing off on 2026-12-13):
  the lead rules every design question and records its reasoning, so evidence can re-open it.
  - This covers approving the Cell removal's spec (BSA.D399), which BSA.D399 had put to the user, and U3, U4 and the
    Opus audit.
  - It does not cover merging into `main` or pushing, which stay the user's (`arc-lead`: the merge needs the full suite
    green and the user's agreement).
- **402. The Cell removal spec's open questions are ruled by the lead under BSA.D401, before its review.**
  - **Its decision 12 stands:** striking `ApexEdge5`'s and `OverhangApexOnEave5`'s NetEdge lines, which only the deleted
    NetEdge check produced, neither re-pins nor adds to a defect pin; the Unclassified Edge line they keep is the legacy
    pin, untouched. Red-and-noted would drop that residue golden's pin for no gain.
  - **Its decision 33 stands:** `G5.86h250` builds clean without Cells, so it joins the golden set clean, and
    `low-pitch pocket` leaves the golden set. Its 16 `u` members are tests of the correct result, red under their new
    issue note (its decision 11).
  - **Its decision 18 is amended: a click selects the face's source under the cursor (`sourceAt` at the hit point), and
    `sources[0]` only where the hit reads none.** The spec's own `sourceAt` makes this one call, so the viewer loses no
    behaviour.
  - **Its questions for MCF (vertex face order, `golden@2`, whether MCF reads `sources` or either dropped convention) go
    into the MCF message of its decision 45,** sent before the code lands. A "yes, MCF reads it" returns the spec to
    `iterating`.
  - The spec's status `proposed` is correct under `_schema.md`, which has no `draft`; BSA.D399's word "draft" meant the
    same.
- **403. Revision 3's two mechanisms beyond the spec are accepted and written into it, subject to a review scoped to
  them before verification.** (`7d9862f`, the reviser's report; targeted runs only.)
  - **The cut condition reads the cutter's outline as well as the island's** (spec decision 22 amended). Decision 23
    puts every cut face inside the stack, and the cut faces stand on the cutter's outline, 1 cm in, not on the island's.
    `Seed11Fuzz10` showed the gap: a 52.5° roof at 599.74 on the outline, under the 600 plate, stands at 601.045 1 cm
    in, so its rim face showed above the storey over it.
  - **A gable piece's face on the plane that a cut island's wall stands on, over that wall's span, is tagged Internal;
    and the re-tag pass gives an Internal output triangle that a real raw face holds the tag of that face** (spec
    decision 23 amended). This is prediction 54 built: the flush upper wall is the outer surface there, not the gable
    kept under it (BSA.D375). Re-tagging is this arc's own under BSA.D379, so MCF is not asked. The review checks above
    all that the second rule cannot hide a truly surviving Internal face, which `survivingInternal` must still count.
  - **The cutter-rim reds stay red under `ISSUE-building-shell-cutter-rim-features.md`:** `P45.258u` at 250 and 300;
    `BridgeOverBlock@22.5` and its five `/xr` twins; `G5h250u` to `G5h300u`; and the nine converted pins (`G6.015h250u`,
    `G6.015h300u`, `G6.57h250u`, `G6.9h250u`, `BridgeOverBlock@44`, `@49`, `@63`, `@64`, nudge `RidgeEdge5`). No inset
    or start from 0.5 to 4 cm clears all of them. The `G5` and `G6` members throw in Cell laying, so the Cell removal
    (BSA.D398) re-measures them first; whatever is left is ruled there.
  - **The 22 removed pins are cures** (13 pitch-end pins and 9 conflict pins, both conflict tables now empty), asserted
    as correct results under the project rule.
  - **Recorded as coverage lost, for the Opus audit:** `imprint.test.ts` no longer holds a case that needs the imprint,
    and three robustness anchors (`Seed12Fuzz17`, `Seed8Fuzz73`, `Seed5Fuzz89`) lost the counter assertions that showed
    their path exercised. `clean.test.ts` feeds cleaning from uncut builds; the review checks how "uncut" is reached.
- **404. Revision 3's scoped review is ruled: 9 findings, every confirmed one accepted, both unconfirmed upheld;
  revision 4 answers them and goes straight to verification.**
  - **F1 upheld: the re-tag rule judges a whole Internal triangle, never its centroid.** An Internal output triangle
    takes a real face's tag only where that face holds all of the triangle; otherwise it stays Internal and
    `survivingInternal` counts it. Internal triangles are never imprinted, so a triangle can straddle a real face's
    edge, and reading its centroid would relabel the unheld part and hide a true survivor. Erring toward a counted
    survivor keeps the defect visible; the region invariant is extended to the relabelled triangles (F2).
  - **F4 upheld: an island whose inset cutter outline is empty is not a cut island.** It is left out of `plan.cuts`, and
    drives neither the cut nor the rim tagging, so the record and the geometry agree.
  - **F3 accepted:** the step margin is decided within a tolerance of the step's depth, not by float equality.
  - **F6 to F8, the coverage the revision lost:** the reviser searches the roster for a production build that exercises
    the imprint's regions, cleaning's merged path and the dropped-and-stitched sheet. It anchors each one it finds; each
    it cannot find becomes an open item, and the test title then says only what the test asserts. `clean.test.ts`'s
    uncut build says in its name and doc that it drops the ends as well as the cut.
- **405. The Cell removal spec is not approved as written; it is revised by a fresh Opus spec writer once U2 lands
  green, against U2's landed head, with all 21 review findings answered.** (the spec review,
  Saved/Reviews/feature-covered-storey-roofs/cell-removal-spec-review.md)
  - **Why after U2:** U2's revision 3 already moved the spec's decisions 10, 11, 33 and 44 and its §5. Its pitch-end
    pins are cured or red under the cutter-rim note, and `G5h250u` to `G5h300u` are new Cell-throw reds that BSA.D403
    hands to this unit and no decision settles. Revising against a head that is still moving would need revising again.
  - **Decision 14 must hold by construction or say where it does not:** the face-extent rule for `sources` matches the
    Cell-derived one away from `SHELL_TOLERANCE_CM` only. Faces at most 0.01 cm across, boundaries within tolerance of a
    face's end, and boundaries near a lattice line can differ, and U2's rim slivers are such faces. The revised spec
    states the rule for each such face (a source, or a hard error under its decision 15, never a silent `[]`), and
    re-measures it on U2's head over the sweeps the first draft did not run.
  - **Decision 18 takes BSA.D402's amendment** (the source under the cursor), with the hit point, the spans and
    `ringOfHit` in its roster, and tests that are rewritten, not deleted.
  - **Decided now, for the revision:** the unit rebuilds the viewer's catalogue table, as BSA.D393 does for U2; a viewer
    test that needs a throwing golden is rewritten to what the viewer must do once no golden throws; `dump.ts` and
    `edges.test.ts`'s `MeshOrigin.at` are settled; and decision 39 rewrites source and coverage checks to read
    `face.sources`, deleting only what reads Cells alone.
  - The three unconfirmed findings (decision 9's axis-alignment throws, decision 22's two-ends case, and a Wall face
    across a gap between two spans of one source) are confirmed or dropped by the writer with evidence. The atomicity
    and process findings are answered in the revision.
- **406. U2's golden re-export is accepted as attributed: of 145 changed files, the `stranded` field (decision 25)
  touches all 107 reports, 9 fixtures change hidden geometry only (prediction 50), 28 change raw parts and hidden faces
  only (prediction 67), and `TallerUpper` loses its conflict (prediction 54); nothing is unattributed.** (the close-out
  delegate's comparison, Saved/u2/golden-attribution.md; not re-run by the lead)
  - **A Roof face whose `part` index flips with identical geometry is no identity change** (`Court14Seed7h250`,
    `Court16Seed1h250`, `Seed2Fuzz109h250`, `Seed2Fuzz109h300`, `Seed4Fuzz134h300`, and `TallerUpper`'s two Roof faces):
    face identity is (storey, wall, plane), and prediction 67 allows raw parts to change. A part whose wedge is now
    buried builds nothing, so later part ids shift; BSA.D388's order rule forbids reordering, not dropping. Whether MCF
    reads `tag.part` joins the Cell removal's questions to MCF (BSA.F133).
  - **`viewer-facts.test.ts`'s Court25 label assertion is re-pointed, not dropped,** to an entry that still carries
    facts in the rebuilt table, since Court25's conflict pin was removed as a cure (BSA.D403). It lands in the re-export
    commit.
  - The rebuilt catalogue table closes BSA.D385's stale-table wait and BSA.D393.
- **407. U2 is closed at `3a1f058`:** code verified at `92e7a25` (BSA.F134), and the golden set, the catalogue table and
  the `ValleyWings` seed re-exported and attributed in `3a1f058` (BSA.D406).
  - `3a1f058` changes only generated artefacts and one re-pointed assertion over the verified tree. Its three affected
    files were run green by the close-out delegate: `golden` 808, `viewer-facts` 255, `wire-seeds` 11. No second full
    verifier runs on it; the full sweep before the trunk covers it.
  - **U2's expected reds from here:** the 23 cutter-rim cases under their issue note, and the 8 baseline reds of
    BSA.F134.
  - The Opus audit's count of units since `513b6c5` is now two (U1, U2). The Cell removal is the third, so the audit
    runs when it closes.
- **408. The Cell removal spec's revision (BSA.D405) is dispatched to a fresh Opus writer against `3a1f058`, and MCF is
  sent its questions at the same time,** so that MCF's answers shape the spec rather than check it afterwards. The
  decisions that depend on MCF stay open questions until the lead folds the answers in. Brief:
  `Saved/cell-removal/brief-spec-revision.md`.
- **409. MCF's answers (BSA.F135) settle the Cell removal's open questions; the revision folds them in.**
  - **A Wall or Gable face that no Ring side holds is a hard error**, as the spec's decision 15 says and MCF prefers for
    parity with `Shell.CellSourceMissing`. A sliver face the face-extent rule reads no source for comes under it, never
    `sources: []`.
  - **The removal may change** the `ShellVertex.faces` order, the `golden@2` tag, `FaceTag.part`, the two Cell
    conventions and `partialCells` freely, since no production C++ reads them. BSA.D379 is satisfied by this exchange,
    so no further MCF message is owed before the removal lands.
  - `face.sources` stays exact all the same, as the shell's own provenance and the viewer's, and the removal's decision
    14 is still held to BSA.D405.
  - **This repo's goldens are not vendored into the C++ repo by this arc;** a re-vendor before MCF's U4 breaks MCF's
    ShellNet loader, so it is MCF's to sequence (open item).
- **410. The Cell removal spec is approved by the lead, under the user's explicit delegation of this approval
  (2026-12-13: "I will leave this to your judgement to approve"; BSA.D401), with one amendment: `invariantViolations`
  gains the roof-coverage property.**
  - **Why approved:** the revision answers all 21 review findings and folds in MCF's answers (BSA.F135, BSA.D409). It
    was re-measured on `3a1f058` over 3,862 builds: 38,001 Wall and Gable faces with 0 source differences and 0 pieces
    no span holds, and 80,716 endpoint vertices with 0 id or position changes. 24 builds throw only in Cell laying; 13
    build clean without Cells, and ten read one Unclassified Edge under the cutter-rim note.
  - **Why the amendment:** the Cell checks were the first signal for 52 of 53 folded roofs, and with them gone no
    robustness sweep would see a folded roof. Adding `roofViolations` to the invariants keeps that detection. Its cost
    is measured by the unit's verifier against the 5 s budget; a test that breaks the budget is reported to the lead,
    not tuned away. An unlabelled tuck needs no sweep check, since `buildShellEdges` refuses it on every build.
  - `_schema.md` reserves approving a spec to the user, save for a roadmap node; this approval rests on the user's own
    delegation, stated here.
  - The spec is 537 lines, over the schema's 500-line review warning; accepted, since its decisions are atomic as the
    review asked.
  - **AMENDED by decision BSA.D412:** Its amendment adding the roof-coverage property to the invariants as it stands is
    struck: the property assumes one Roof layer per plan point and flags a clean stacked golden (BSA.F136). The lead
    ruled it from an unbuilt closed form, the error the operational manual warns against; BSA.D412 replaces it.
- **411. The Cell removal goes to one Sonnet implementer from the approved spec (BSA.D410), through the same loop as U2:
  write, review, revise, verify, then the golden re-export and the catalogue table in their own commit.** It may run
  targeted files as discovery, never the full suite. Brief: `Saved/cell-removal/brief-implementer.md`.
- **412. The folded-roof check joins `invariantViolations` per storey: a plan point under more than one Roof layer of
  the same storey, or a Roof face that faces down, is a violation; layers of different storeys are not.** This replaces
  BSA.D410's amendment. A storey's roof after the union is one height field over its own plan, so two layers of one
  storey over a point is a fold, while a roof under another storey's roof is a stacked building (BSA.F136).
  - The storey comes from each Roof face's tag, and the footprint, if needed, from `b.union.plans`;
    `invariantViolations` keeps its signature.
  - The "bare" and "outside" parts of `roofViolations` stay out of the invariants. Since U2 a storey's Roof covers only
    its uncut, kept islands, so their footprint is storey-dependent and unmeasured.
  - **It is built only as measured:** the reviser runs it over the exported fixtures and the robustness groups by `-t`
    filter. If it fires on any build that is otherwise clean, or a test breaks the 5 s budget, it stops and reports,
    rather than tuning the check.
  - **The implementer's five interpretations are accepted:** a boundary cuts only strictly inside a face's extent; hover
    is keyed by face and the click by point; the palette conviction uses `FLOOR_MARGIN`; the vertex counts are
    re-measured; and `OneBandTwoWalls` asserts one source over its whole front Gable.
- **413. The Cell removal's first review is ruled: 30 findings (27 shape, 3 safety), every confirmed one accepted, the
  one unconfirmed upheld; revision 1 answers them and builds BSA.D412's per-storey fold check, then goes to verification
  with no second review cycle.** The Opus audit runs when this unit closes, as the third since the last (BSA.D407), and
  checks the revision's `fixed` answers.
  - **Safety F3, upheld:** the least-rotation test compares `x.faces` with a rotation of itself, so it can hardly fail.
    It asserts a literal expected list.
  - **Safety F1:** the lowest-index-wins check on `face.sources` that the rewrite dropped is restored, over the exported
    and random fixtures, not only three literal ones (spec decision 65).
  - **Shape F23, accepted against the spec's roster:** `ShellVertex` moves to `src/vertices.ts`, beside the code that
    makes it, and the spec's §1 is amended in place. The safety review found no defect in `src/` on `faceSources`, the
    vertices, the lost assertions or the viewer's click.
- **414. The Cell removal's golden re-export is accepted as proven: every difference is on the spec's decision 50 list,
  and no face, ShellEdge, `sources`, union-file or input-file byte changed.** (the close-out delegate's check,
  Saved/cell-removal/golden-check.md; not re-run by the lead)
  - The differences: `golden@2`; 87,779 Cells and 177,845 NetEdges dropped; `partialCells` and the two Cell conventions
    dropped; 87,413 non-endpoint vertices dropped, the 2,680 kept unchanged in id and position; `G5.86h250` promoted
    clean; `low-pitch pocket` retired, so no golden throws; and `ApexEdge5`'s 8 NetEdge lines.
  - **14 multi-sheet vertex records in 12 fixtures reorder their faces beyond a rotation.** They are accepted: the
    spec's decision 38 orders sheets by lowest face id, and its rotation clause (39) governs each fan within a sheet.
  - **`viewer-defects`' "> 5" lower bound becomes an exact count of 5,** with a comment naming `G5.86h250`'s promotion
    (spec decision 52). The manifest is the test's own source, so an exact count changes only when a deliberate
    promotion does. It lands in the re-export commit.
- **415. The Cell removal is closed at `fde018d`:** code verified at `e54aa87` (BSA.F137), golden set re-exported as
  `golden@2` and catalogue table rebuilt in `fde018d` (BSA.D414). The shell lays no Cells; `face.sources` reads the
  face's own extent; the per-storey fold check holds folded roofs (BSA.D412).
  - `fde018d` changes only generated artefacts and one test literal over the verified tree; its touched test files ran
    green (`golden` 810, `viewer-facts` 241, `viewer-catalogue` 44, `viewer-defects` 24, `wire-seeds` 11). No second
    full verifier; the full sweep before the trunk covers it.
  - Its spec stays `implementing` until the merge, when the merging session sets it `completed` with `verified_by`
    (notes protocol).
  - **Expected reds from here:** the 23 cutter-rim cases and the 8 baseline reds of BSA.F134.
  - **Three units have closed since `513b6c5` (U1, U2, the Cell removal), so the Opus audit runs now,** over
    `513b6c5..fde018d`, under `Saved/audit-1/brief-audit.md`.
- **416. The Opus audit is ruled: all 9 findings upheld, the unconfirmed F4 included; they are fixed before U3 through
  the normal loop (a fresh reviser, a review scoped to the fixes, full verification), and they block the merge until
  then.** (BSA.F138)
  - **F1 to F3, the thin-triangle hole:** an Internal triangle too thin to erode takes a real face's tag only where that
    face's raw triangles cover all of it, uneroded, within the area tolerance; otherwise it stays Internal and is
    counted. The region invariant reads it the same way, and a test reaches the branch with the audit's probe sliver.
    Erring toward a counted survivor keeps a defect visible (BSA.D404). If `survivingInternal` then rises on any roster
    build, the reviser stops and reports it.
  - **F4, upheld:** `coveredZones` reads every island of storey n + 1's plan whose wall stands on the gable's plane over
    the span, cut or not. This is prediction 54: the flush upper wall is the outer surface whether or not its island
    cuts. It is measured: a visible face change on any golden, beyond conflicts cured, stops the reviser.
  - **F5 and F6, the imprint (the audit's first ruling, adopted):** the region cut is kept. It is anchored by a
    synthetic mesh that straddles a winner boundary, and the absence pins and the vacuous clause are deleted. If F4's
    change shows the cut dead after all, it is measured again before any removal.
  - **F8:** the linearity net checks each quarter's own middle as well, so a kink in any quarter shows; it stays a net,
    not the proof. **F9:** decision 39's counter-clockwise fan order is checked as an invariant on every build again.
  - **F7** is corrected by the amendments to BSA.F134 and BSA.F137.
  - **Lost assertions:** the six deleted `NarrowUpperStorey` and `Port` replay inputs pass to U4, which re-measures the
    goldens; F-C's link-refused clustering is recorded as held by engineered tests only; and tuck labelling on one
    control fixture is accepted. The robustness counters need no restoring (the audit's second ruling, adopted).
  - **AMENDED by decision BSA.D417:** Its F8 clause overclaims: the linearity net catches a kink only where it reads, at
    each quarter's middle and the interval's, so a kink in an outer eighth passes. The net is a net; the proof is the
    event set, in which the audit found no missed event.
- **417. The audit fixes' scoped review is ruled: 7 findings; 3 of the 4 unconfirmed upheld and 1 declined. A second
  small revision answers them, then full verification, with no further review cycle; the audit at the merge covers it.**
  (`f797bd0`, the review in Saved/Reviews/feature-covered-storey-roofs/audit-fixes-safety-review.md)
  - **F1, the net's reach:** answered by correcting the claim, not by more probes (BSA.D416 amended). `linearAcross`'
    comment says what it reads, and the new test's name says the same.
  - **F2:** `fanOrderViolations` checks decisions 38 and 39 whole, so the invariant holds the spec's order, not only its
    handedness: sheets by lowest face id, and each fan at its least rotation. The test that accepts a non-least rotation
    is rewritten to refuse it.
  - **F3, upheld:** a control puts a misordered fan at a clustered vertex with rays under 0.02 cm. If `sameRay`'s 30°
    slack cannot refuse it, the slack is narrowed and measured over the roster; if no slack both refuses it and raises
    no false red, the reviser stops and reports.
  - **F4, upheld:** a triangle at or under the area epsilon takes a tag only from an identity whose raw triangle
    contains all three of its vertices, never from one whose raw triangle merely lies in its bounding box. Measured:
    `survivingInternal` rising on any roster build stops the reviser.
  - **F5, declined:** the `survivingInternal` figure BSA.D416 requires is in the reviser's report: 0 before, 0 after F1,
    and 0 after all, on 11,532 builds. It is recorded here.
  - **F6, upheld:** `cutIslandsOver` reads no roof lines where there is no storey above. **F7:** the stray non-UTF-8
    byte at `imprint.test.ts:118` is removed.
  - The review confirms that the gable clip bounds a kept gable to the flush upper wall's top within tolerance, so
    BSA.D416's height-unlimited covered zones hide no visible Gable face.
- **418. The Opus audit over `513b6c5..fde018d` is closed: its 9 findings fixed in `f797bd0` and `58e4125`, the fixes
  reviewed (BSA.D417) and verified (BSA.F139).** The audit the merge gate cites must cover the merged head, so the next
  Opus audit runs over `fde018d..` the head to be merged, at the merge or after three more units (U3, U4), whichever
  comes first.
  - **U3, crickets, is dispatched now** to a Sonnet implementer from `58e4125` or later, under
    `Saved/u3/brief-implementer.md`. It measures `CRICKET_TOP_MARGIN_CM` and proposes a value for the lead to rule;
    decision 19's tolerance is already fixed (BSA.D396).
- **419. U3's draft goes to an Opus diagnosis before any revision, as U2's failure did (BSA.D395);
  `CRICKET_TOP_MARGIN_CM` and the draft's three departures from the spec wait on it.** (BSA.F140)
  - The diagnosis attributes the failures by toggling wall and gable crickets and reverting each departure. It shows the
    failing geometry, and measures candidate designs against the spec's tests 39 to 42, 75 and prediction 57. It may
    recommend amending the cricket decisions.
  - **Why not revise straight away:** each fix the implementer made exposed another case, and the sink's failure
    landscape is chaotic, which is the mark of a rule fighting a coplanar contact. U2's analogue was settled by a
    measured rule (BSA.F132, BSA.D396), not by tuning.
  - Brief: `Saved/u3/brief-diagnosis.md`. It works in its own copy, read-only on the tree.
- **420. U3 adopts the diagnosis's design, and the spec's cricket decisions are amended in place to it (BSA.F141).**
  - **Decision 18:** a cricket's host is its storey's roof as cut, with its wedges ended, plus every part of every
    storey above. A gable piece or rise is still never buried in another wedge of its own storey. Ending a cricket
    against its own hip alone runs it on to its far wall where a gable piece raised the roof (134 reds).
  - **Decision 28:** a cricket's rakes start `CRICKET_SINK_CM` = 1 cm under each anchor. At a hip-foot anchor the face
    beside it is level along the band end, so exact anchors graze it at every depth (288 reds). The sink leaves a
    horizontal stub of sink/tan(pitch) at each anchor (1.7 cm at 30°), accepted against the alternative of 0.5 cm (11
    reds against 9).
  - **Decision 30:** `sinkPitch` reads the roof faces along the junction and the face beside each anchor. `sinkRidge` is
    replaced by the burial bound, `buried`: the steepest pitch at which `buryDepth` still buries the cricket with its
    ridge raised `CRICKET_TOP_MARGIN_CM`, one named entry of `CRICKET_BOUNDS`. A pitch exactly at the burial threshold
    is the zero-width burial BSA.D396 refuses.
  - **Decision 32:** a junction where no positive pitch is buried builds no cricket; a bound never reads as absent.
  - **Prediction 57's exception** names those junctions and the stub at each anchor.
  - **`CRICKET_TOP_MARGIN_CM` is 0.1 cm.** It binds no failure on the 412 builds measured (0 to 5 cm all clean), so it
    is a clearance only. `CRICKET_EMBED_CM` is 0.5 cm, under `CUTTER_INSET_CM`.
  - **The bound is built exactly where `buryDepth`'s event machinery allows, and by bisection only where it does not.**
    The robustness file's slowest test is measured against the 5 s budget; a breach stops the reviser.
  - **Reopen if** a sink depth or margin is found that clears the remaining reds, or the stub proves visible on a
    fixture the user cares about.
- **421. U3's remaining reds under the adopted design are ruled one by one (BSA.F141), and the draft, never reviewed,
  goes through the full loop after the redesign.**
  - **The six `BridgeOverBlock` cases** join the cutter-rim note, which already holds the class's other members, as
    tests of the correct result, red.
  - **`SplitCourt37`:** the reviser measures BSA.D396's step margin against the tag pass's tie tolerance and moves the
    margin clear of it. If no margin clears it without a new red elsewhere, `SplitCourt37` is red under a note and the
    step rule's limit is recorded.
  - **`Fuzz68` at both heights** is traced by the reviser to a mechanism. It is fixed if the mechanism is a cricket
    defect, and red under the note that names its class if not.
  - **`GableUnderTowerCorner`'s tuck** is BSA.F87's back-to-back contact: its red test stays and joins
    `ISSUE-building-shell-union-tuck.md`, with no guard, since the input is valid. The anchor test removed from
    `clean.test.ts` is re-anchored on another build that reaches the same cleaning path.
  - **The two `FlushOverReflex` tests** are rewritten to the correct result: a cricket now covers the RingJunction they
    asserted.
  - **Order from here:** revision 1 builds the design and these rulings; then the shape and safety reviewers review all
    of U3 (`5fd1a2a..`); then revision 2; then verification after warning MCF; then the golden re-export with every
    change attributed.
- **422. The user, 2026-12-13: A roof must never leave or create a horizontal edge that is a local minimum between two
  surfaces, since it pools water; a cricket is per se wrong if it leaves or creates one.** (the user, 2026-12-13, on
  `NarrowUpperStorey-draft.input (11)` in the dev server: "Building #1 has a huge horizontal contact point when the
  steep-pitch hipped roof descends into the shallower pitched roof of the taller storey! #1 is itself in need of a
  cricket, and #3 shouldn't copy it at all! Looking through the corpus, this error repeats itself all over the place.")
  - **The objective BSA.D380 set is withdrawn:** case #3 of `ColumnBesideTallGable` should not reproduce case #1. Case
    #1 is itself a defect, a steep roof falling into a shallower roof of a taller storey along a level edge, and needs a
    cricket. Covered-storey spec decision 75's equality test is wrong.
  - The rule is wider than the spec's junctions, which are where a roof meets a wall: it reads every pair of output
    surfaces, so a roof falling into another roof is in scope.
  - The U3 revision is held until the rule is stated as a check, measured over the corpus, and the cricket decisions are
    redesigned against it.
- **423. The user, 2026-12-13: The cricket's purpose governs its rules: no horizontal edge may sit at the minimum
  meeting of two falling surfaces. Ridges are naturally horizontal, but inverse ridges are prohibited as a pooling
  hazard, and the six pitch rules are secondary to that principle.** (the user, 2026-12-13, answering the lead's three
  questions)
  - **A trough that drains off one end is still forbidden:** "it's still the hazard crickets are used to eliminate." In
    a full UI the user could remove crickets at discretion; this prototype builds every one, to stress-test the
    algorithm.
  - **A roof-into-roof trough** (case #1 of `ColumnBesideTallGable`, where the 45° hip falls into the 22.5° roof of the
    taller storey) is cured by a cricket that pulls a horizontal ridgeline up from the centre of the trough, its
    surfaces falling to the trough's tips in each direction.
  - **The 1 cm sink's stub at each anchor is accepted** (BSA.D420): "in real life a 1cm bit of trim wouldn't leak the
    roof." A level edge no longer than the sink's stub is no trough under this rule.
- **424. The crickets are re-specified around BSA.D422 and BSA.D423 before any further build. An Opus spec writer (1)
  states the inverse-ridge rule as a check on the built shell, (2) measures it over the corpus at `58e4125` (before
  crickets) and `80d4909` (the draft), and (3) amends the cricket decisions to cure every trough it finds.**
  - The rule as a check: a horizontal output edge, longer than the sink's stub, whose two neighbouring surfaces both
    fall toward it. It covers roof against wall, roof against roof, and troughs a cricket creates.
  - The measurement sorts the troughs by kind and by fixture, and says how many the draft's crickets cure, leave or
    create.
  - The amendment replaces covered-storey spec decisions 26 to 35 and 71 to 75 where the principle needs it. Each pitch
    rule is kept only where it serves the principle. Decision 75's equality test becomes "neither layout holds a
    trough", and the check joins the standard invariants.
  - It keeps what U2 and U3's diagnosis settled where they still serve: the ends, the clearance rule, the cut, the 1 cm
    sink (BSA.D420), the burial bound, and the drainage-free cases.
  - The lead approves the amendment under BSA.D401; the U3 revision builds it.
- **425. The user, 2026-12-13: The crickets amendment's three open questions are ruled by the user as the lead
  recommended (2026-12-13).**
  - **Point minima:** a point that nothing drains from, such as a corner of `FrameOnPlate`'s closed well once its edges
    are cricketed, is detected and named in the shell report as a warning of its own. Curing it (a drain or scupper) is
    deferred out of this arc.
  - **The exempt length is each cricket's own stub:** `CRICKET_SINK_CM` / tan(pitch), about 1.7 cm at 30°, not a
    corpus-wide 11.44 cm. Every longer level trough, the 10 cm random-Ring ones included, gets a cricket, to stress-test
    the algorithm on short troughs.
  - **`sinkPitch` is kept as a secondary rule:** a cricket is no steeper than the roof faces it sinks into, which lets
    it blend into those slopes.
  - The point-minimum warning reaches no production C++, which never reads the shell document (BSA.F135), so it needs no
    MCF message under BSA.D379.
- **426. The crickets amendment to the covered-storey roofs spec (decisions 18, 26 to 36, 57, 61, 70 to 77 and §1,
  marked BSA.D424 and BSA.D425) is approved by the lead under BSA.D401, with the user's rulings BSA.D422, BSA.D423 and
  BSA.D425 folded in.**
  - **What it is:** one rule for every kind of trough. A junction is any inverse ridge of the shell built without
    crickets. Each gets a horizontal ridgeline pulled up square from the trough's centre, falling to its ends, under
    `wallTop`, `sinkPitch`, `buried` and `noInverseRidge`. The build unions twice. "No inverse ridge outside a cricket's
    own stub" is a standard invariant, and point sinks are a report warning.
  - **Why approved:** it was measured before it was written. Over 5,375 builds at `58e4125` it found 1,558
    roof-against-wall, 560 lower-into-upper roof, 42 same-storey roof and 21 gable or Cheek troughs. The draft's
    crickets cure 1,531, leave 617 and create 8, two of those being the gable-following shape BSA.D380 set and the user
    withdrew.
  - **Unmeasured, and the rebuild's to find:** the effect of about 600 new roof-into-roof crickets and the short-trough
    crickets on the reds, whether `noInverseRidge` binds once `buried` is exact, and the second union's cost.
- **427. The user, 2026-12-13: Session 8 closes when the U3 rebuild delegate completes, before any further dispatch**
  (the user, 2026-12-13). The lead records the rebuild's report, updates §4 and §5, commits, and leaves the next
  dispatch, the diagnosis or review of the rebuild, to session 9.
- **428. The user, 2026-12-13: A cricket against a gable takes the gable's own pitch and rises from the gable's apex;
  `sinkPitch` does not clamp it to the shallower roof it stands on.** (the user, 2026-12-13, on
  `examples/NarrowUpperStorey-draft.input (12).json`: "the natural cricket would extend from the apex of the 35 degree
  gable, and take its 35 degree pitch, but it is restricted to the 22.5 degree pitch of the roof the cricket is on.")
  - This amends BSA.D425's "`sinkPitch` is kept" for crickets whose back is a Gable face. `sinkPitch` still bounds a
    cricket against a wall, or between two roofs.
  - It keeps what BSA.D380 got right, the gable's pitch, without BSA.D380's error, which was copying a trough
    (BSA.D422). The drainage principle and `noInverseRidge` still govern: a cricket at the gable's pitch must leave no
    inverse ridge.
  - Draft 12 is its named case, adopted as a fixture.
  - **SUPERSEDED by decision BSA.D429:** The user, 2026-12-13: too simplistic, since taking the gable's pitch from its
    apex could give a cricket its own mini gable or another anomaly. BSA.D429 replaces it with a geometric rule.
- **429. The user, 2026-12-13: A cricket must create no vertical face, and its ridge must meet an apex, another ridge or
  an existing vertical face at each end.** (the user, 2026-12-13, replacing BSA.D428)
  - This is the geometric rule the pitch bounds were standing in for. A cricket's shape, its pitch included, follows
    from where its ridge must end, and `sinkPitch` and the other bounds serve it, never override it. On draft 12 the
    ridge meets the 35° gable's apex at one end, and an apex, ridge or existing vertical face at the other.
  - **Any vertical face a cricket would leave in view is a defect:** a band end, a mini gable, or a back face standing
    out of the wall or gable it is embedded in. A back face embedded in an existing vertical face creates nothing.
  - The drainage principle (BSA.D422, BSA.D423) and the stub (BSA.D425) stand beside it. Draft 12 is its named case,
    adopted as a fixture.
- **430. The user, 2026-12-13: The cricket's production rules, which the user ranks above the earlier pitch heuristics
  (`wallTop`, `sinkPitch` and the other bounds):** (the user, 2026-12-13, refining BSA.D429)
  - **Against a gable, the cricket's ridge attaches to the gable's apex,** probably always. The user will hunt the
    corpus for extreme cases where it should not, once the current build finishes.
  - **Against a roof, the cricket's ridge stands no higher than that roof's ridge:** it descends into the roof, or meets
    the roof's ridge exactly. A new vertical face above the proper ridge is not allowed.
  - **The cricket's outer tips reach the tips of the horizontal edge (the gully) it protects,** as BSA.D422 and BSA.D423
    already say.
  - With BSA.D429 (no vertical face; ridge ends on an apex, ridge or vertical face) and the drainage principle, these
    are the design session 9 specifies. The pitch bounds survive only where they serve them.
- **431. The user, 2026-12-13: Crickets get an off switch, a real build option defaulting to on, and spec decision 35 is
  amended to allow it.** (the user, 2026-12-13, on hearing that placing crickets takes up to 14 s a build)
  - It is a build option, with a viewer toggle, not a test hook: in a full UI the user may remove crickets (BSA.D423).
    The build returns stage 1's union (`unionStaged`, `union.ts:315`) and places no crickets.
  - The suite runs most robustness tests with crickets off and holds the 5 s budget. A dedicated cricket sweep runs with
    them on over every trough-bearing layout, keeping BSA.D423's stress test.
- **432. The user, 2026-12-13: Session 9 specifies cricket placement by construction from target points, as the user
  sketched it, not by a pitch chosen from bounds and a burial search.** (the user, 2026-12-13)
  - **The user's algorithm:**
    1. Build the shell without crickets.
    2. Find the edges that lie level, parallel to the XY plane.
    3. Keep those whose two faces meet concavely, seen from outside.
    4. Find each edge's midpoint.
    5. Construct the cricket's ridge by attaching it to suitable points on each face of the edge: the apex of a gable
       above the edge, or a ridge parallel to the edge.
  - **Steps 1 to 4 are what `767c1b2` already does** (stage 1, `trough.ts`, and the ridgeline from the trough's centre).
    Step 5 is where it differs: it picks the pitch as the least of four bounds and lets `buryDepth`'s bisection decide
    where the cricket ends. That is why its ridge ends meet nothing (BSA.F142), and why placing a cricket costs about
    0.5 s.
  - **Step 5 is also the closed form the lead recommended:** once both of the ridge's ends are known points (BSA.D429,
    BSA.D430), the pitch and the faces follow directly, with no search. This is expected to cure the rules and the cost
    together; measure both.

## Findings

- **F131. U2 at `55361db` (revision 2) is far off the baseline: building-shell 3,451 passed, 5,085 failed and 502
  skipped of 9,038, across 29 of 52 files; the typecheck is clean.** (the Haiku verifier's record at 55361db,
  2026-12-12, Saved/u2/verify-r2/; totals and a sample checked by the lead in its test.log) BSA.F130's baseline at
  `5cbd4b9` was 12 failed of 9,813.
  - Seven files fail to collect, so their tests are not counted: `golden`, `port`, `wire-canonical`, `wire-round-trip`
    and three viewer files. Each throws in `cells.ts` (`contourLobes`, `layCells`, `assembleNetEdges`) through
    `buildShellFromUnion`.
  - The largest counts are robustness (4,447 of 5,569), courtyard 135, shell 100, viewer-facts 94, rise 80 and tuck 69.
    No test timed out; `uniform-1-129` is among the failures, as in the baseline.
  - The failures are visible defects, not moved pins. The first robustness sample, the 300 cm pitch sweep at 20°, gains
    a Cheek and two Unclassified Edges at x = 199.986 and 400.014, about 0.014 cm off the true corner. Thrown errors
    include `cleanMesh` caps that can neither flip nor merge, Cell lobes of no area, and a Cell side 0.024 cm long.
  - The lead's hypothesis, untested: a wedge ended where it only grazes or coincides with its host, within
    `SHELL_TOLERANCE_CM` (decision 19), leaves an end face a hair proud of the host. Revision 1 derived such endings by
    hand on every gable whose far wall is a hip or gable at the same pitch.
- **F132. Decision 19's inside rule as written, a gap within +`SHELL_TOLERANCE_CM`, causes 4,999 of BSA.F131's 5,085
  failures: past its ridge corner a wedge's planes are its host's own hip planes, so the gap is exactly 0 over a run
  hundreds of cm wide, and the rule ends 3,161 of the roster's 3,173 wedges 0.01/tan(pitch) short of true burial,
  leaving an end face up to 0.01 cm proud.** (an Opus diagnosis at 55361db in its own copy, 2026-12-13;
  Saved/u2/diagnosis-r2.md and diagnosis-r2-evidence/; not re-run by the lead)
  - With the ends off, robustness falls from 4,447 failures to 54, and six of the seven files that fail to collect come
    back. The verifier's sample, P20.000, gains a 1.97 cm² Cheek on y = 199.986; the hand cases end at 299.990,
    299.98268 and 499.990, as revision 1 derived, and break as Cheeks or Cell throws.
  - **Under a clearance, a section inside only where its gap is at most −c, the failures match the ends switched off
    within eight tests**: set A 42 against 35, set B 29 against 28, robustness 55 against 54, for c = 0.01, 0.1 and 1
    alike. Only 14 of 3,173 wedges end, each where a storey above swallows its whole section; grazing and coplanar runs
    run on, hidden, as at baseline. The exact rule (gap ≤ 1e-6) changes TallerUpper visibly; a minimum run width cannot
    help, the coplanar run being wide. Robustness takes 414 s against 331 s with the ends off; its slowest test is 0.49
    s.
  - The extra eight under the clearance: `Court17` (s1 h300), whose wedge is buried at the wall of the storey above with
    its end face coplanar with that wall, which `cleanMesh` then fails on beside the cutter's bottom; and seven
    `covered-storey` tests that pin the old hand depths.
  - **The cut causes 72**: a cut face survives at the 1 cm inset in `Seed11Fuzz10` (300 cm) with 4 Unclassified Edges;
    "Wall over Gable" conflicts on a flush wall in `Court25` and `Court0` (inferred from coordinates, not traced); 2
    Unclassified Edges in `P45.258u`; `cleanMesh` throws in `BridgeOverBlock@22.5/7r`; a Cell throw on a hip diagonal in
    `G5h250u` to `G5h300u`. The rest are known-defect pins moved by a float32 hair.
  - **Deleting the wall-top cap causes 2,** and no inside rule replaces it. `SetBackCappedRise`'s 75° rise breaks
    through the set-back storey's roof by 149.7 cm (F68's measure). It stands above that roof from y = 100 and is buried
    only at y ≈ 175, and the cut does not apply, since decision 22's all-or-nothing condition fails at the island's
    outline. `SplitCourt8`'s twin at s2 h250 also fails. Both pass with the cap restored. `Fuzz54` (seed 3) breaks
    through with the cap too, so it predates U2; the deletion worsens it by 25.2 cm. F68's measure does not reproduce
    BSA.D376's "about 45 rises standing 589 to 689 cm".
  - The stranded check causes none. Ten failures are baseline reds: six split-court tucks matched to BSA.D384 by
    elimination, three stale `viewer-facts` tests, and `uniform-1-129`. Two tests contradict the code in every setting:
    the raw-part order test expects a hip solid that `withDrops` drops, and `storey`'s FlatProbe uses `farDist: 0`,
    which `buildStoreyParts` now skips. `golden` fails to collect because the goldens lack `report.stranded` until U2's
    re-export.
- **F133. MCF's C++ will read the shell's source spans and never its Cells: MCF's U3 builds faces from the shell's
  faces, ShellEdges and source spans, and its U4 deletes the C++ Cell step (`LayBuildingShellCells`, the NetEdges).**
  (the MCF session (Modular-building-cell-free arc MCF journal 02), 2026-12-13, by message; not checked against the C++
  by the lead)
  - So the Cell removal's `face.sources` (its decision 14) is read downstream and must stay exact; the revision BSA.D405
    asks for holds it by construction or names each face where it cannot.
  - MCF answers the removal's questions (vertex face order, `golden@2`, `face.sources` against the Cell conventions)
    from its code when they are sent, before the removal changes the document.
  - **AMENDED by finding BSA.F135:** MCF corrected itself on 2026-12-13: the C++ computes its own source spans and never
    reads the shell's `face.sources`; production never reads the shell document at all.
- **F134. U2's code is verified at `92e7a25`: building-shell 8,941 passed and 38 failed of 8,979, `golden.test.ts`
  failing to collect, no timeout, and a clean typecheck; every failure is in an expected class.** (the Haiku verifier's
  record at 80d71d1 (code 92e7a25), 2026-12-13, Saved/u2/verify-r4/; totals and every failing name checked by the lead
  in its test.log)
  - **The cutter-rim issue note, 23:** `P45.258u` at 250 and 300; `RidgeEdge5`; `G5h250u` to `G5h300u`; `G6.015h250u`,
    `G6.015h300u`, `G6.57h250u` and `G6.9h250u`; `BridgeOverBlock@22.5` with its five `/xr` twins; and
    `BridgeOverBlock@44`, `@49`, `@63` and `@64`.
  - **Baseline, 8:** `SplitCourt8` s2 h250's twin, six split-band tuck tests (s6 at three heights, s12 at two, s13
    h300), and `uniform-1-129`. That is seven of BSA.D384's eight tuck tests; the eighth now passes.
  - **The generated tables, 7:** six `viewer-facts` tests and `wire-seeds`' `ValleyWings` (one ulp of perimeter).
    `golden.test.ts` fails to collect because the goldens lack `report.stranded`. All of these wait on the re-export.
  - The suite holds 834 fewer tests than BSA.F130's 9,813. `golden.test.ts`'s are uncounted while it fails to collect,
    and the rest are the pins U2 removed as cures (BSA.D403); the Opus audit accounts for them with BSA.F130's 74.
  - **AMENDED by finding BSA.F138:** Its count of 834 fewer tests is wrong: it leaves out `golden.test.ts`'s tests,
    uncounted while that file failed to collect. The audit's accounting from 513b6c5 to fde018d is BSA.F138.
- **F135. The game never reads the shell document: production builds its own shell in C++ from an in-memory
  `building-shell/input@2` value (`ModularRoofSolver.cpp:661` → `BuildBuildingShell`), and the shell JSON is read only
  by C++ test support, from goldens vendored at prototype `8687136` into
  `Source/PistePerfectTestSuite/Fixtures/BuildingShellGolden/`.** (the MCF session (Modular-building-cell-free arc MCF
  journal 02), 2026-12-13, answers from its code with file:line; not checked against the C++ by the lead)
  - **`face.sources`: not read.** The C++ computes its own spans (`BuildingShellSources.cpp:134-167`). A Wall or Gable
    face that no Ring side holds should be a hard error, for parity: the C++ refuses there today
    (`Shell.CellSourceMissing`), and MCF's U3 places each Wall face by its spans.
  - **Not read anywhere:** `ShellVertex.faces` (order or set; golden vertices are read for `p` only), the `golden@`
    schema tag, and both Cell conventions.
  - **Test support only:** `FaceTag.part` is loaded, but face matching ignores it, matching on Kind, Storey, Wall and
    Plane; the union file's `faceIDs.part` is compared. `partialCells` gates a sweep from the vendored manifest.
    `cells[]` and `netEdges[]` are read by one loader, `LoadGoldenShell`, for the ShellNet spec. Frames and `cellSize`
    are never read.
  - **The one constraint:** a re-vendor of this repo's goldens into the C++ repo before MCF's U4 (which deletes the C++
    Cell step and those checks) would break that loader and that sweep gate. This arc never vendors into the C++ repo;
    whoever does sequences it with MCF.
- **F136. `roofViolations` as it stands assumes one Roof layer over each plan point, so it flags a stacked building:
  over every exported fixture it is empty except on `BridgeOverBlock`, the block's roof under the bridge's roof (14,420
  plan points under two Roof layers, first at (233.33, 167.24), z 346.56 and 846.56).** (the Cell removal implementer at
  ab5e4f9, 2026-12-13, a targeted measurement over EXPORTED_FIXTURES; not re-run by the lead) Added to
  `invariantViolations` as written, it would turn the clean `BridgeOverBlock` golden red. `invariantViolations(b, want)`
  carries no fixture or rects, though `b.union.plans` holds each storey's roof Building. Its cost over the robustness
  sweeps is unmeasured.
- **F137. The Cell removal's code is verified at `e54aa87`: building-shell 8,749 passed and 36 failed of 8,785, with
  `golden.test.ts` failing to collect, no timeout and a clean typecheck; every failure is in an expected class.** (the
  Haiku verifier's record at e54aa87, 2026-12-13, Saved/cell-removal/verify-r1/; totals and FAIL count checked by the
  lead in its test.log)
  - **Waiting on the re-export: 5 tests and 1 file.** `golden.test.ts` (the goldens are `golden@1` and carry
    `partialCells`), `viewer-catalogue`'s count, `viewer-defects`' no-throwing-case test, and 3 `viewer-facts` tests.
  - **The cutter-rim note, 23,** and **the baseline of BSA.F134, 8,** exactly as at U2's close. The ten `G5` and `G6`
    `u` members now read one Unclassified Edge, as the spec's decision 17 says.
  - The per-storey fold check (BSA.D412) adds no red over the full suite.
  - **AMENDED by finding BSA.F138:** Its 8,785 leaves out `golden.test.ts`'s 810 tests, uncounted while that file failed
    to collect; at `fde018d` the suite holds 9,595.
- **F138. The Opus audit over `513b6c5..fde018d` (U1, U2 and the Cell removal) finds 9 findings, one unconfirmed. The
  chief one, confirmed by probe: `holdersOfTriangle` (`regions.ts:134`) reads an Internal triangle under 0.005 cm
  inradius at its centroid, the read BSA.D404 forbids, so a true survivor can be retagged and hidden from
  `survivingInternal`.** (the Opus audit over 513b6c5..fde018d, 2026-12-13,
  Saved/Reviews/feature-covered-storey-roofs/audit-513b6c5-cell-removal.md; probes in its own copies; not re-run by the
  lead) A probe sliver `[[1,5],[19,5],[1,5.004]]` over a roof covering only `[0,10]²` was retagged Roof although x 10 to
  19 is held by no real face. The region invariant copies the same fallback (`winning-regions.ts:77-81`), and no test
  reaches that branch.
  - **The specs' claims:** `buryDepth`'s sweep has no blind spot found, though its linearity net checks only quarters
    and middle (`bury.ts:47-49`). The re-tag rule holds for ordinary triangles. `faceSources` matches by construction
    save at the three tolerance cases the spec names; the measurement behind it is not committed, so no test re-runs it.
    The cut condition holds along the island and cutter outlines.
  - **Unconfirmed:** `coveredZones` reads only `plan.cuts`, so a gable kept under a flush wall of an island that cuts
    nothing still contests that wall; four probes reported "Wall storey 1 over Gable storey 0" conflicts. No roster
    fixture is named.
  - **Vacuous or pinning tests:** `imprint.test.ts`'s closure clause cannot fail with `IMPRINTED` empty, and two
    assertions pin "the imprint cuts nothing". Decision 39's counter-clockwise fan order is checked on no build since
    `cyclicOrderViolations` was deleted.
  - **The test count:** 9,887 at `513b6c5`, 9,595 at `fde018d`, a drop of 292: −22 `cells.test.ts`; −158 `shell.test.ts`
    (152 Cell-only); −122 `viewer-pinned` and −76 `viewer-facts`, entries removed with their pins; −39 `tuck.test.ts`
    (cures merged); −4 `golden`; −12 others; +112 new files; +18 `provenance`; +3 `robustness`; +8 others.
  - **Lost assertions nothing remaining checks:** fan order; the C++ replay of the six `NarrowUpperStorey` and `Port`
    golden inputs, deleted in U1; the imprint's cut on any production build; tuck labelling on the rise-gable tuck
    class, now on one control fixture; production builds reaching F-C's link-refused clustering, now held by engineered
    tests only.
  - **On the open items:** the imprint's region cut is not dead, since towers that cut nothing still make 4 or 5 winner
    boundaries each, but nothing anchors it. The lost robustness counters need no restoring.
- **F139. The audit's fixes are verified at `58e4125`: building-shell 9,584 passed and 31 failed of 9,615, every file
  collecting (`golden.test.ts` included), no test at 5 s or more, a clean typecheck.** (the Haiku verifier's record at
  58e4125, 2026-12-13, Saved/audit-1/verify/; totals checked by the lead in its test.log) The 31 are the expected 23
  cutter-rim cases and 8 baseline reds; no golden changed.
  - This is the arc's suite figure from here: 9,584 passed, plus the named reds of the cutter-rim note and BSA.F134's
    baseline.
- **F140. U3's draft (`80d4909`) builds crickets but breaks the no-new-red boundary: about 45 new random-Ring reds (2
  Cheeks or 1 Unclassified Edge each), `cleanMesh` throws on `BridgeOverBlock@40` to `@43`, `@60/30s` and `@75/30s`, and
  a new tuck on `GableUnderTowerCorner`; its spec tests 39 to 42 and 75 pass.** (the U3 implementer at 80d4909,
  2026-12-13, targeted runs only; not re-run by the lead)
  - **Three departures from the spec, made to stop crickets grazing their roofs.** A sink (`CRICKET_SINK_CM` = 0.1)
    starts the rakes under the anchors, which leaves a 0.1/tan(pitch) horizontal stub at each anchor against prediction
    57's letter; exact anchors gave 140 violations in 520 sweep builds. A cricket's host is its storey's roof as cut,
    wedges included, against decision 18. `sinkRidge` is a sampled burial test, because the literal ridge bound never
    buried a cricket.
  - The sink's failure landscape is chaotic over 520 builds: 0.01 gave 7 throws and 140 other violations, 0.03 to 0.5
    gave 12 to 13 throws, and 0.02 failed at an anchor. Adding any raw part flips `GableUnderTowerCorner`'s coplanar
    contact into a tuck (BSA.F87's class), and an anchor test in `clean.test.ts` was removed with it.
  - `CRICKET_TOP_MARGIN_CM` binds no failure on the 412 builds measured: 0, 0.1, 1 and 5 all clean. The proposed value
    is 0.1.
  - The residual random-Ring reds were not diagnosed after the last change.
- **F141. U3's 46 new reds have four causes, the first being BSA.F132's mechanism again: `sinkRidge` sets a cricket's
  pitch exactly at the burial threshold, so under BSA.D396's clearance it is buried over a zero-width run or not at all,
  and it either runs to its far wall showing its band ends as Cheeks or ends with a flank touching a hip (24 reds).**
  (an Opus diagnosis at 80d4909 in its own copy, 2026-12-13, Saved/u3/diagnosis.md and diagnosis-evidence/; 2,259
  builds; not re-run by the lead)
  - **Grazing band ends (14):** at a hip-foot anchor the face beside it is level along the band end, so with exact
    anchors the band end's top edge lies in that face at every depth. The sink is load-bearing (288 reds without it) but
    too shallow at 0.1 cm; with an exact bound the remainder falls from 22 at 0.1 cm to 11 at 0.5 and 9 at 1.
  - **`BridgeOverBlock@40` to `@44`, `@60/30s` and `@75/30s` (7):** a cricket buried exactly where the block roof meets
    the bridge floor exposes the known roof-meets-floor and cutter-rim class.
  - **`SplitCourt37` (1, the only red the gable crickets add):** BSA.D396's step margin ends the cricket 0.01 cm past
    the wall, inside the tag pass's tie tolerance, and tagging throws.
  - **Each of the draft's departures, reverted alone, is worse:** no sink 288; host per decision 18 (own hip only) 134;
    literal `sinkRidge` 40; `sinkPitch` without the face beside each anchor (a fourth departure) 47. Wall crickets alone
    give 45 reds and gable crickets alone 2; crickets off gives 0, as at `58e4125`.
  - **Measured design:** an exact burial bound (the steepest pitch `buryDepth` still buries with the ridge raised 0.1
    cm), with a 1 cm sink, the draft's host and its `sinkPitch`, gives 9 reds against 46. Those are six
    `BridgeOverBlock` cases, `Fuzz68` at both heights, and `SplitCourt37`, with no Cheek or Unclassified Edge and all
    1,615 crickets kept. The spec's cricket tests pass 37 of 37. It cost 901 s against 307 s over the set, by bisecting
    `buryDepth`.
  - **`GableUnderTowerCorner`'s tuck is BSA.F87's back-to-back contact, not a cricket defect.** It lies 69 cm to over
    1,000 cm from either cricket, appears at any sink, and does not appear when the crickets are planned but not built.
    `U1` and `U32` gain the same kind. F140's "any added raw part flips it" did not reproduce.
  - The two `FlushOverReflex` tests fail because a cricket now covers the RingJunction they assert; the builds are
    clean.
- **F142. U3's rebuild (`767c1b2`) builds the trough-driven crickets of BSA.D426: over 5,376 builds, 2,222 troughs in
  the cricket-free shells, 2,213 crickets, 5 troughs left, 4 created (all sub-tolerance, or troughs no pitch buries) and
  78 point sinks; the goldens' and named fixtures' 38 troughs are all cured. It is not green, and it breaks BSA.D429 and
  BSA.D430 as built.** (the U3 rebuild implementer at 767c1b2, 2026-12-13, targeted runs and a harness over 5,376
  builds; Saved/u3/rebuild-runs/ and working-note-rebuild.md; not re-run by the lead)
  - **Residual reds:**
    1. Troughs a hair deep at the lower roof's own ridge, which no pitch buries (`RidgeEdge8`, `G74h250u`, `P56.330u`,
       `Overhang@40`).
    2. `cleanMesh` cap refusals near a cricket (`BridgeOverBlock@40` to `@44` and `@75/30s`, now under the cutter-rim
       note; `Seed4Fuzz134` at three heights, new; `Fuzz68`).
    3. `GableUnderTowerCorner`'s tuck, under the tuck note.
    4. Coplanar conflicts where a cricket's Cheek lies on another face's plane (`Seed2Fuzz109`, `Seed3Fuzz3`,
       `OppositeGablesTPartFacing`, `SplitBandAllGable75`).
    5. An Unclassified Edge on `Court3`.
    6. About 14 stale legacy `BridgeOverBlock` pins, left red under the no-re-pin rule.

    These sit beside the reds that predate the unit. `docs/notes/ISSUE-building-shell-cricket-residuals.md` holds them.
  - **Against the user's geometric rules, measured not built:**
    - 2,789 of 4,366 ridge ends meet no apex, ridge or vertical face (BSA.D429);
    - 22 of 22 gable crickets miss the apex (BSA.D430 a);
    - no ridge stands above the roof's (BSA.D430 b);
    - 35 tip stubs run over 10 cm, the longest 61 cm at 0.93° (BSA.D430 c).

    Draft 12 (`ColumnBesideGable35`) sits at 22.5° by `sinkPitch`, its ridge loose 141 cm into the roof and 41.9 cm
    under the gable's apex, and its test is red. `sinkPitch` set 1,564 of the pitches.
  - **Cost:** placing the crickets, by bisecting `buryDepth`, takes about 0.5 s per cricket and up to 14 s per build,
    5.8 times the rest of the build. The implementer raised Vitest's `testTimeout` to 120 s, past the 5 s budget the arc
    has held. The second union costs about 11 ms per build.
  - **Cured on the way:** `GapAligned1` and `GapAligned3`, `SplitCourt37`'s step margin, and the `FlushOverReflex`
    tests. `noInverseRidge` binds on 8 crickets.
  - **Readings for the lead:** `wallTop` is literal, so test 42's "about 10.8°" is 11.29° with the sink. The stub
    exempts (sink + tolerance)/tan(pitch). A roof-roof junction's back side is the roof at the smaller x or y. BSA.D428
    was built, measured, struck, and reverted in code and spec.
