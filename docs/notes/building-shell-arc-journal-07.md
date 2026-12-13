---
title: "Building Shell Arc: Session 7 Journal"
type: workflow
area: building-shell
status: active
date: 2026-12-12
record_of: ["./building-shell-covered-storey-roofs-decisions.md", "./building-shell-gable-rise-proposal.md", "./building-shell-viewer-editing-proposal.md", "./building-shell-gable-stretch-settings-decisions.md", "./building-shell-prototype-decisions.md", "./skeleton-wavefront-order-decisions.md", "./holed-skeleton-roadmap.md", "./holed-skeleton-vision.md", "./skeleton-loops-input-decisions.md", "./skeleton-join-and-divide-decisions.md", "./skeleton-edge-acceptance-decisions.md", "./ISSUE-skeleton-edge-accepted-before-its-face-closes.md", "./skeleton-loop-consumers-decisions.md", "./skeleton-simultaneous-rings-decisions.md", "./skeleton-loop-contact-decisions.md", "./dashboard-holed-fixtures-decisions.md", "./building-shell-holed-roof-decisions.md"]
---

# Building shell arc: session 7 journal

**Superseded as head by [session 8](./building-shell-arc-journal-08.md),** closed at a new session after a context
clear, to lead U2 on 2026-12-12 with decision 386 and finding F130. Continues [session
6](./building-shell-arc-journal-06.md). Decisions continue at 369 and findings at F123, cited project-wide as BSA.D369
and BSA.F123.

## Reading order for a fresh context

1. §2, §4 and §5 below, then §3 for the operational manual.
2. The spec, `building-shell-covered-storey-roofs-decisions.md`: its §1 roster and the decisions of the unit you are
   leading, with its predictions 48 to 59, 67 and 68.
3. Only the entries §4 cites, each with `journal.py show <id>`; for U2 that is BSA.D370, BSA.D376, BSA.D375, BSA.D385
   and BSA.F129. **Do not read any journal end to end**, this one included.
4. Standing constraint: message the MCF session before changing a face kind, a ShellEdge kind or face provenance
   (BSA.D379).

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
  merged.
- **Measured at `5cbd4b9`** (U1's code at `0206358`) by a Haiku verifier, 2026-12-12 (record and logs in the session
  scratchpad, `verify-u1/`): building-shell 9,801 passed, 12 failed of 9,813; typecheck clean (BSA.F130). The twelve:
  the eight tuck tests of BSA.D384, the three `viewer-facts` tests over the stale `src/viewer/catalogue-facts.ts`
  (BSA.D385), and `uniform-1-129` (red by design since before this arc).
- **The baseline**, measured at `513b6c5`: 9,886 passed, 1 failed (`uniform-1-129`) of 9,887. The 74-test drop since is
  unaccounted (BSA.F130).
- The untracked `Saved/` holds review reports and is never staged; `examples/NarrowUpperStorey-draft.input (9).json` is
  untracked and unexplained.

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

**As at 2026-12-12, branch `feature/covered-storey-roofs`, head `5cbd4b9`, nothing pushed or merged.** The spec is
`building-shell-covered-storey-roofs-decisions.md`, approved and amended in place by BSA.D372, BSA.D375, BSA.D377 and
BSA.D380; its four units are BSA.D370's, re-sliced by BSA.D376.

**U1, the plate outline and the drops, is built, reviewed twice and closed (BSA.D386); its verification at `5cbd4b9` is
recorded in §2.** Expected reds: the eight tuck tests of BSA.D384, the three `viewer-facts` tests over the stale
generated `src/viewer/catalogue-facts.ts`, and `uniform-1-129`. Regenerating that table was refused to a delegate by the
permission classifier; it waits on the user (BSA.D385).

**The work, in order:**
1. **U2, the ends and the cuts.** Spec decisions 17 to 25 and 36, the `stranded` field, tests 43 to 45, and the deletion
   of the wall-top cap (spec decision 20), which BSA.D376 moved here from U1 because the cut and the wedge ends replace
   it. U1 left two things for it: `stackTopAt` (built, in `cover.ts`) and `keptRoofHeight`, the roof-as-solved surface
   the cut condition reads (BSA.D385). Expect the robustness rises that BSA.D376 saw standing 589 to 689 cm through a
   storey above to be held by the cut and `buryDepth`, and prediction 56 (the wall-top cap's flat top gone) to land
   here.
2. **U3, crickets.** Spec decisions 26 to 35 and 71 to 75, tests 40, 41, 70 and 75, and the cricket clauses of 39
   and 42. Crickets against a gable follow it (BSA.D380); crickets against a wall keep the user's six rules. It measures
   `CRICKET_TOP_MARGIN_CM` and the grazing tolerance of spec decision 19.
3. **U4, the predictions and locality.** Predictions 48 to 59, 67 and 68 measured over the golden set and the fixture
   roster, the locality decisions 60 to 66 with the perturbation test, and the spec's §4 amendments. Note for its spec
   amendments: `RoofDrop`'s `'covered'` is unreachable through Rings (BSA.D372).
4. **An Opus audit** over `513b6c5..` at the merge or after three units, whichever comes first (`arc-lead`).

**How U1 ran, for the next lead:** two review cycles; a reviser's red list exposed the lead's slicing error (BSA.D376)
and the split-twin conflict the user ruled (BSA.F127, BSA.D377); new tucks are explained and labelled, not prevented
(BSA.D383, BSA.F129, BSA.D384). Briefs live in the session scratchpad, which a reboot may clear: the next lead writes
fresh ones from the spec and these entries.

**After this arc merges, its own work unit:** the shell drops its Cells or marks them non-normative (BSA.D381).

5. **The Opus audit also accounts for BSA.F130's 74-test drop**, test by test, against `513b6c5`: each lost test is
   either replaced, cured into another, or a coverage loss to restore.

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

## Decisions

- **369. The user, 2026-12-12: The covered-storey roofs spec is approved**
  (`building-shell-covered-storey-roofs-decisions.md`, 66 decisions), after one design conversation on BSA.F123 and
  BSA.F124 that ruled every rule in it. The rulings, each stated in full in the spec:
  - A storey's roof is solved over the Rings that end on it, less any the storey above wholly covers (spec decisions 1
    to 8); Rings ending on one storey still share a solve, and authored sections stay deferred.
  - A plate nothing exposes builds no roof: covered by the storey above silently, swallowed by a lower roof with a
    warning (9 to 12).
  - A wedge starts only on a wall top the storey above does not cover from the inside (13 to 16), and ends at the first
    depth where its whole cross-section is buried in its host (17 to 20); the wall-top cap is deleted, the floor cap
    stays.
  - An upper storey's island cuts the roofs below it with an infinite prism, all or nothing, when its walls stand above
    wherever the lower roof meets them (21 to 25).
  - Crickets keep every roof-to-wall junction draining, are not editable here, and their bounds are named policies for
    the C++ grammar (26 to 35).
  - No Ring's storey count, pitch or form may create a non-local feature (60 to 66); the three drafts become fixtures,
    draft 6 with the tower's storey count swept.
  - BSA.D233's run-through stands: the wedge ending removes only hidden geometry there (spec predictions 50 to 52).
- **370. The spec is built on `feature/covered-storey-roofs`, cut from `main` at `afe94a6`, in four units, each through
  the web team's write, review, revise and verify loop.**
  - U1, the outline and the drops: spec decisions 1 to 16 and 20, the `swallowed` report field, and tests 37, 38, 39 and
    46, with 39 and 42 asserted without their cricket clauses.
  - U2, the ends and the cuts: decisions 17 to 19, 21 to 25 and 36, the `stranded` field, and tests 43 to 45.
  - U3, crickets: decisions 26 to 35, tests 40 and 41, and the cricket clauses of 39 and 42. It measures
    `CRICKET_TOP_MARGIN_CM` and the grazing tolerance of decision 19.
  - U4, the predictions and locality: decisions 48 to 66 measured over the golden set and the fixture roster, the
    perturbation test, the golden re-export with every difference attributed, and the amendments of the spec's
    section 4.
  - Why this order: each unit reads the one before it. The cut and the wedge ends need the plate outline, and crickets
    need the roof as cut.
- **371. Each unit re-exports the golden set it changes, in its own commit, and lists every changed fixture with the
  spec prediction that explains it**, so no unit's drift test stays red for the next one to inherit, and U4's
  measurement starts from attributed changes, not a heap. A change no prediction explains stops the unit for a ruling
  (spec decision 48).
  - The viewer shows `swallowed` and `stranded` as warnings where it shows `droppedRings` today (`viewer/main.ts`,
    `viewer/edit-panel.ts`); the spec states them as report warnings and is silent on display.
  - `provenance.ts` reads `storeyForms`, so it moves to the plate Rings with the roof in U1.
- **372. U1's stops and interpretations are ruled, and the spec's predictions are corrected where they were the lead's
  error.** Decisions 13 to 15 stand as the user approved them; only the predictions that failed to follow them change.
  - Prediction 58 was wrong (BSA.F125): it assumed today's swallowed fixtures stay swallowed, without tracing decisions
    13 to 15 through them. It now reads that `swallowed` names only an upper storey whose plate lies wholly under a
    lower roof that builds no gable on a wall top the upper storey covers, and that the `NarrowUpperStorey` family
    emerges. The seven fixtures re-export.
  - BSA.F126 is accepted: prediction 49 counts defects, and no tuck is new. `U8Seed6h300` re-exports, and the tuck issue
    note lists it with both areas.
  - Two predictions are added so attribution has a home: a multi-storey fixture whose visible shell is unchanged within
    prediction 50's tolerances may change raw parts and hidden faces; a storey whose plate Rings are fewer than its
    Rings changes shape over its plate Rings' plan and nowhere else (the `Court` fixtures).
  - Interpretation 5 is corrected: a plate point is under a lower roof where any lower storey's kept roof stands there,
    so two lower roofs can swallow an island together.
  - Interpretation 8 is corrected: every Ring's authored sides are checked once, whether or not it is a plate Ring
    anywhere, so a refusal does not vanish because a Ring is covered.
  - Interpretations 1 to 4, 6, 7 and 9 to 11, and the `noneWinnerRefusals` move, are accepted. That `'covered'` is
    unreachable through Rings is noted for U4's spec amendments.
- **373. U1's review is ruled: 43 findings over two reports, every confirmed one accepted, and the three unconfirmed
  ruled.**
  - Safety F1, upheld: the swallow test must be exact, not sampled. The kept lower roofs are planar faces, so the region
    where any of them stands at or above the plate is a union of clipped polygons, and the island is swallowed where
    that union, with storey n + 1's plan, holds its whole plate (Manifold `CrossSection` booleans). This also retires
    the shape review's F1, the surface rebuilt per sample point.
  - Safety F2, upheld: a reachable input must not throw a plain `Error`. A holed hip solid's side takes the id of the
    wall-prism wall that contains it on the same line, facing the same way. A side no wall-prism wall contains lies
    inside the storey's walls, and is tagged Internal, so `survivingInternal` counts any that shows.
  - Safety F9, ruled out: the viewer's display of `swallowed` is BSA.D371's decision, not the implementer's addition.
- **374. The existing tests that pin values the spec changes are rewritten to assert the new values, each citing the
  prediction that changes it**, under the project's rule that a pin going red on a cure is rewritten to the correct
  result. They are `shell.test.ts` decisions 34 and 35 (the `NarrowUpperStorey` family), the `port.test.ts` pins of the
  four Port fixtures, `rise.test.ts`'s `RISES` and F69 entries for `BuriedRise` and `StoreyRingConflictSwapped`, and the
  `rise-oracle` runs over `SetBackCappedRise` and `BuriedRise`. The seven fixtures whose `input.json` leaves the golden
  set because they now build rises leave the port replay list, as every rise fixture has since BSA.F74.
  - **SUPERSEDED by decision BSA.D467:** Its last sentence, that rise fixtures leave the port replay list as every rise
    fixture has since BSA.F74, is superseded by the skeleton-holes tail's rule (8687136, merged into main at 0ff4ed8):
    riseReplayable admits rise goldens the C++ port replays. The seven input files return where the merged rule admits
    them.
- **375. The user, 2026-12-12: A gable runs its wall's full length where a higher storey covers part of the wall top,
  unless it would then rise through that storey** (the user, on `NarrowUpperStorey-draft.input (10)`: two offset ridges
  "is what an architect might choose to reach by pulling the N-facing gable out from inside the ring 2 tower"). The
  lead's reading, amending spec decisions 14 and 15:
  - A covered stretch of a claimed band is kept where the band's profile over it, as claimed whole, stands no higher
    than `stackTopAt` anywhere over the stretch; otherwise the whole covered stretch is clipped, and the remainder takes
    its own-pitch rake at the clip, as before. All or nothing per covered stretch, as the cutter is per island.
  - Draft 10: the tower covers ring 0's N wall top over x 1600 to 2000, where the whole gable stands at most 400 × tan
    22.5° = 166 cm against the tower's 250 cm; the stretch is kept, the gable's corner lies inside the tower, and the N
    and S gables share one ridge at x = 1000.
  - `NarrowUpperStorey` (60°) reaches 520 cm over the tower's stretch, against 250: clipped, and the upper storey
    emerges as BSA.D372 records. `TallerUpper` (30°) reaches 173 cm: kept whole, as today.
  - It is built in U2 beside `stackTopAt` and the cutter, whose condition is the same comparison; draft 10 becomes the
    fixture `GableUnderTowerCorner`, and U2 re-attributes the golden fixtures it moves back.
- **376. U1's slicing is corrected: deleting the wall-top cap (spec decision 20) moves to U2, and the gable clip of
  BSA.D375 moves into U1 with `stackTopAt`.** Both were the lead's errors in BSA.D370.
  - Deleting the cap before the cut and the wedge ends that replace it left about 45 robustness rises standing 589 to
    689 cm through the storey above, which is U2's job to prevent; so U1 keeps `wallTopCap` until U2 replaces it.
  - BSA.D375 decides what U1's clip does; built in U2, it would re-pin the same tests twice. `stackTopAt` is a plan
    query with no dependency on the cut, so it comes into U1.
  - The pin tables still red (`robustness`, `viewer-facts`, `tuck`, `clean`) are re-measured only after these two
    changes and the ruling BSA.F127 needs, so each is re-pinned once.
  - The reviser ran vitest against its brief, to find the red tests; that is accepted as discovery, not verification,
    and verification stays the lead's.
- **377. The user, 2026-12-12: The split-twin invariant of journal decision 124 is narrowed, and the per-Ring outline
  and stacked equivalence stand** (the user, 2026-12-12, on BSA.F127's three groupings, built in the editor: "I can make
  them all look the same, by placing gables on the right walls of some of the rings").
  - Splitting a Ring leaves its shell unchanged except where the storey above wholly holds one half: that split turns a
    slab with a box on it into a column beside a wing, and the two may roof differently.
  - The author restores the slab's shape by gabling the wing's wall against the column, which the wall-top rule allows
    because that wall is abutted, not covered; the automatic cricket (spec decisions 26 to 35) builds the same gable
    unaided where the wing's side walls share a pitch, its ridge stays under the column's wall plate, and the slab's own
    hip end lies under the column.
  - Spec decision 69 states the narrowing and test 70 the cricket's equality; the robustness twin test skips the exempt
    splits and asserts every other.
- **378. The red tests left after the wall-top cap's restoration are classified fixture by fixture, under the project's
  pin rule, before anything is re-pinned.**
  - A pin whose fixture now builds clean is a cure: rewritten to assert the correct result, citing the spec decision
    that cures it. So each `Tuck*` reproducer asserts that it builds closed with no tuck; asserting the absence of a
    defect is not vacuous, since it fails when the tuck returns.
  - A pin whose fixture now shows a different defect is not re-pinned: it becomes a red test of the correct result with
    an open issue note, or it is fixed if the change caused it.
  - The tuck pass's labelling keeps a positive control through `U8Seed6h300`, which still tucks; its tests assert the
    labelling, never the tuck's existence.
  - BSA.F128's draft-10 tuck keeps its red test and joins `ISSUE-building-shell-union-tuck.md`, with whether it tucked
    before this spec measured.
  - BSA.D377's narrowing is built into the robustness twin test now.
  - The revision since the review (`d6e6e9c` to `157b8ea`) goes back to both reviewers before verification.
- **379. This arc messages the MCF session before changing a face kind, a ShellEdge kind, or face provenance beyond
  "gable provenance reads the Rings ending on the storey"**, the boundary MCF ruled from this arc's answer (MCF.D3,
  Piste Perfect, 2026-12-12). MCF owns the Cell cut and everything downstream in C++; the shell's document, raw parts,
  union, cleaning, imprint, re-tag and classification stay this arc's. Crickets' Roof and Cheek faces, and the two new
  report warnings, are within the boundary MCF accepted.
- **380. The user, 2026-12-12: A cricket against a gable follows that gable, so a column beside a tall gabled wing can
  rebuild the slab's roof** (the user, 2026-12-12, on `NarrowUpperStorey-draft.input (11)`: "allowing #3 to match #1 is
  the objective, meaning my original six rules were short-sighted"; "local effects for local problems"). The user
  weighed and rejected keeping the covered Ring's roof (back almost to the start) and unioning Rings before dropping
  roofs (it treats a two-storey beside a one-storey differently, a regression).
  - A junction is also where a storey's roof meets a lower storey's Gable face standing above it, falling toward it. A
    cricket there takes the gable's rakes as its own planes, adds an end plane at the rakes' pitch (the shallower where
    they differ) rising from the far wall of the roof it stands on, and ends where it is buried. The cricket rules'
    pitch bounds against the sinking roof (`sinkPitch`, `sinkRidge`) do not apply to it: the end plane buries it.
  - On draft 11 this makes case #3's cricket over the column the slab's 45° pyramid of case #1, plane for plane.
  - A cricket reads the gable it protects as claimed, from that storey's plan, and a wedge's host leaves out the
    crickets that protect it, so neither waits on the other.
  - A cricket against a wall standing out of a roof keeps the six rules unchanged.
  - Spec decisions 71 to 75 state it; draft 11 becomes the fixture `ColumnBesideTallGable`.
  - **AMENDED by the user, 2026-12-13:** The user, 2026-12-13 (BSA.D422): its objective that case #3 match case #1 is
    withdrawn. Case #1 holds a level trough where a steep roof falls into a shallower one and is itself a defect, so a
    cricket must not copy it. Whether a cricket against a gable still follows that gable's rakes is re-decided against
    BSA.D422's drainage rule.
- **381. The user, 2026-12-12: The shell drops its Cells, or marks them non-normative, as a work unit of its own after
  this arc merges** (the user, 2026-12-12: "Yes, but that will be a follow up WU unless it's very cheap to do here"). It
  is not cheap here: every golden file, the viewer, `cells.ts` and its tests change. MCF's C++ stops reading Cells
  either way (BSA.D379).
  - **AMENDED by the user, 2026-12-13:** The user, 2026-12-13: the Cells are dropped, not marked non-normative, in their
    own unit between U2 and U3 on this branch, not after the merge (BSA.D398).
- **382. U1's classification is ruled: conflict sets are facts, BridgeOverBlock's changes are facts, and the tucks are
  regressions to diagnose before any fix.**
  - The nine conflict pins re-measured in place are upheld: a Wall-over-Gable conflict is the re-tag's correct answer
    (BSA.F69), and prediction 49's defect list does not hold conflicts.
  - BridgeOverBlock's ten changed pins and its three "regressions" (`@45/7r`, `@60/7r`, `@75/7r`) are facts, not
    defects: the block is solved without the towers that pass through it (spec decisions 1 and 2, prediction 68), so its
    hip rises into the tunnel and meets the bridge's floor, the `SoffitJunction` geometry BSA.F52 measured and BSA.D153
    named. They are re-pinned as facts, and `ISSUE-building-shell-bridge-over-block-roster-pitches.md` is withdrawn. The
    bridge is an overhang above a gap, so it cuts nothing (spec decision 24).
  - The seven tucks (six `TUCKS_GONE_WITH_THE_CUT` split courtyards and `s2h250/SplitCourt8`'s twin) and draft 10's new
    tuck break prediction 49, and go to an Opus diagnosis first. Draft 10's lead: its N gable on the abutted stretch x
    500 to 1000 lies back to back with ring 3's S wall on y = 2000, a coplanar contact the merged outline never made.
  - **AMENDED by finding BSA.F129:** Its lead for draft 10, that the merged outline never made the contact, was wrong:
    the contact existed, held by the hip solid.
- **383. The user, 2026-12-12: A new tuck is explained and labelled, and prevented only where prevention is cheaper than
  labelling** (the user, 2026-12-12: "a failed prediction doesn't mean a failed outcome. It means something extra must
  be explained and potentially mitigated"; "if it's even cheaper to just label it, then ignore it, we should do that
  because ... the Cells are what choke on tucks").
  - The tuck pass already labels both layers `Tuck` and lays no Cells on them (BSA.D277), and the Cell engine is to go
    (BSA.D381), so a labelled tuck is an artefact consumers skip, not a build failure.
  - Prediction 49 is amended: no fixture gains an unexplained tuck. Each new tuck's mechanism is recorded in
    `ISSUE-building-shell-union-tuck.md`, and its test of the correct result stays red under that note.
  - The diagnosis BSA.D382 dispatched is narrowed to explanation; a fix is taken only if it is cheaper than labelling.
- **384. The new tucks are accepted as labelled artefacts under BSA.D383, their mechanism (BSA.F129) recorded in
  `ISSUE-building-shell-union-tuck.md`.** No prevention is cheaper than the labelling that already covers all 97 builds;
  the eight named tests of the correct result stay red under the note. The rise from 4 to 97 tucked split-court builds
  is stated in the note, so the Cell-free unit and MCF read it as a known cost.
- **385. U1's second review is ruled: 43 findings, every confirmed one accepted, the one unconfirmed upheld.**
  - Safety F1, upheld: the swallow region must read each lower roof patch clipped to its own island, as `gablePiece`
    builds it, not to the union of every kept island; otherwise an island in another island's notch or courtyard can
    read as swallowed under a piece that is never built there. `keptRoofHeight`, which U2's cut condition will read, and
    the swallow region come from one patch list, so the two cannot drift; that also answers shape F2's duplicated
    surface.
  - Safety F2 is accepted in full: a test that asserts a pinned Cheek's signature is the defect pin the project rule
    forbids. The conflicts-cured test asserts only the cure it is about.
  - Shape findings raised again from cycle 1 (F12, F17, F18, F19, F2, F3) are accepted as reported: a rename or a
    comment does not answer a shape finding.
  - `src/viewer/catalogue-facts.ts` stays stale until the user allows its regeneration, which the permission classifier
    refused to a delegate; it is not the reviser's to work around.
- **386. U1's second review cycle is closed: every finding is fixed or rebutted, and the one rebuttal is upheld.** Shape
  F8 asked to delete `keptRoofHeight` as having no production caller; BSA.D385 keeps it as the surface U2's cut
  condition reads, and it now reads the same island-clipped patches as the swallow region. `0206358` goes to the
  verifier, against the baseline of `513b6c5` (9,886 passed, 1 red by design) with twelve reds expected: the eight tuck
  tests of BSA.D384, the three `viewer-facts` tests over the stale generated table (BSA.D385), and `uniform-1-129`.

## Findings

- **F123. Prototype decision 4 nests a lower storey's gable inside the top one, and stacked Rings build exactly what one
  tall Ring does.** (the lead's probes on main at afe94a6, 2026-12-12, scratch scripts not kept) A 1000 cm square gabled
  W and E at 45° builds, on each end wall, a 62,500 cm² Gable of storey 0 inside storey 1's 187,500 cm² one, as one
  two-storey Ring and as two stacked Rings alike; over three storeys storey 1's nests in storey 2's, and storey 0's
  reaches exactly to storey 2's plate. Face lists are identical across one Ring, three stacked and one-under-two.
  - Cause: algorithm B's whole-wall gable piece has no cap (rises are capped at the wall top of the storey above,
    `wallTopCap`), and the re-tag order gives equal-kind faces on one plane to the lower storey (`retagCompare`).
- **F124. The per-storey plan merge lets a Ring that continues upward shape the roof of a Ring that stops.** (the lead's
  probes on main at afe94a6, 2026-12-12, on the user's three drafts in examples/) In `NarrowUpperStorey-draft.input (6)`
  storey 2, ring 0's top storey, is solved over ring 0 plus the tower's overhang; the tower's 22.5° N wall owns a face
  from x = 263 to the tower, cuts ring 0's 60° N face to a 63 cm sliver, and leaves the roof up to 207 cm below ring 0
  built alone. In draft 7 the same face at 15.5° reaches y = 706, up to 250 cm low: the user's "non-local dormer". Ring
  1 is in no storey-2 plan; the tower's pitch is the cause. Elsewhere the build equals each Ring built alone and joined
  by the union, to 1 cm; both are closed, with no Cheek or conflict, so the defect is silent.
  - In draft 8 the merged solve gives a saddle against ring 3's S wall from x = 586.8 to 913.2 only, leaving two
    horizontal stretches of junction at 86.6 cm, each 86.6 / tan 45° long.
- **F125. The `NarrowUpperStorey` family is no longer swallowed: clipping the covered gable lets the upper storey
  emerge.** (the U1 implementer's golden export at e5a732c, 2026-12-12; not re-run by the lead) `NarrowUpperStorey`,
  `NarrowUpperStoreyGabled`, `TallerUpper`, `PortNarrowUpper300`, `PortNarrowUpperGabled300`, `PortPokeOut250` and
  `PortPokeOut300` each have a lower storey gabled whole on S under an upper storey flush on that wall. Spec decisions
  13 to 15 clip the gable off the covered stretch, so the lower roof there is a hip slope, and storey 1 shows wall and
  roof where it measured zero (`NarrowUpperStorey` 18,042 cm² of storey 1 wall each side, `PortNarrowUpper300` 25,981
  cm²). `swallowed` is empty on the whole golden set.
- **F126. `U8Seed6h300`'s tuck grows from 6,516 to 19,548 cm² per layer under the plate outline, its count unchanged.**
  (the U1 implementer's golden export at e5a732c, 2026-12-12; not re-run by the lead) The tuck is the union's open
  defect (`ISSUE-building-shell-union-tuck.md`, cause unknown, BSA.F87); the outline change moves the faces Manifold
  tucks, and no new tuck appears anywhere.
- **F127. Spec decision 1's exclusion breaks the split-twin invariant of journal decision 124, and no Ring-based outline
  can keep both it and the user's stacked equivalence.** (the U1 reviser's full vitest run at 0f34e20, 2026-12-12; the
  lead read robustness.test.ts and unsplitTwin) `SplitCourt33` and `SplitCourt8` fail "builds its unsplit twin's
  canonical shell": a split half that the storey above wholly holds leaves the roof outline, while the unsplit Ring,
  only partly held, stays in it.
  - The three groupings of one plan show why: R `[0,0,1000,d]` on storey 0 under C `[0,0,500,d]` on storey 1; the same
    with R split at x = 500; and the split's left half stacked with C into one two-storey Ring X. The stacked rule makes
    the third equal the second, the twin rule makes the second equal the first, and the per-Ring outline the user asked
    for on draft 6 gives the first R's roof but the third only R's right half beside X.
  - They agree only where R's own W hip end lies wholly under C, where an abutment cricket turns the right half's W hip
    into R's continuing ridge.
- **F128. `GableUnderTowerCorner` (the user's draft 10) builds closed, with no conflict or Cheek, but with one tuck; and
  the 34 `Tuck*` reproducers in `tuck.test.ts` no longer tuck.** (the U1 reviser at b854a04 to 157b8ea, 2026-12-12; not
  re-run by the lead) Whether draft 10 tucked before this spec is unmeasured. With the wall-top cap restored and
  BSA.D375 built, the golden set moves only `TallerUpper` and `SetBackCappedRise` back to their `513b6c5` visible
  shells; `swallowed` is empty on all 107 fixtures that build.
- **F129. Every new tuck lies where a storey's gable piece faces a passing Ring's upper wall prism back to back, a
  contact U1 leaves bare.** (an Opus diagnosis at cc63170 against 513b6c5, 2026-12-12; probes in the session scratchpad,
  tucks/; not re-run by the lead) The contact existed at `513b6c5` on the same planes with the same overlaps (draft 10's
  at 122,779.1 cm² in both), but there the storey's hip solid held 50 to 75% of it on both sides; spec decision 2 ends
  the hip solid at the wall line, so no third part holds it now.
  - On 2,421 split-court builds (seeds 1 to 13, 250, 263 and 300 cm, with their one-pitch twins): at the head 1,492 such
    contacts, all bare, 111 tucked, in 97 builds; at `513b6c5` 1,470 contacts, 27 bare, 4 tucked, in 4 builds. Every
    Tuck face in both trees lies on this contact kind; Gable/Gable, Cheek/Gable and Wall/Wall contacts never tuck.
  - Whether a bare contact tucks depends on parts away from it (dropping draft 10's storey-1 wall prism, hip solid or
    the storey-2 tower removes its tuck), as BSA.F87 found. Which of two bare contacts tucks is Manifold's choice:
    `s2h250/SplitCourt8` and its twin have the same bare contacts and tuck on different ones.
  - No prevention is clearly cheap: embedding, trimming or pushing a part each adds faces to tag and moves the contact
    to the upper plate, a known tuck site; burying it again would change decision 2's outline.
- **F130. U1 is verified at `5cbd4b9` (code `0206358`): building-shell 9,801 passed and 12 failed of 9,813; typecheck
  clean.** (the Haiku verifier's record at 5cbd4b9, 2026-12-12; totals checked by the lead in its test.log) The twelve
  are exactly the expected ones: the eight tuck tests of BSA.D384, the three `viewer-facts` tests over the stale
  generated table, and `uniform-1-129`.
  - The suite holds 74 fewer tests than the baseline's 9,887 at `513b6c5`. U1 deleted and rewrote pins (cured conflict
    pins, `Tuck*` reproducers, the wall-top cap's test and back), and no one has accounted for the drop test by test.
