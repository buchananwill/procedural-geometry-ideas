---
title: "Building Shell Arc: Session 7 Journal"
type: workflow
area: building-shell
status: active
date: 2026-11-20
record_of: ["./building-shell-gable-rise-proposal.md", "./building-shell-viewer-editing-proposal.md", "./building-shell-gable-stretch-settings-decisions.md", "./building-shell-prototype-decisions.md", "./skeleton-wavefront-order-decisions.md", "./holed-skeleton-roadmap.md", "./holed-skeleton-vision.md", "./skeleton-loops-input-decisions.md", "./skeleton-join-and-divide-decisions.md", "./skeleton-edge-acceptance-decisions.md", "./ISSUE-skeleton-edge-accepted-before-its-face-closes.md", "./skeleton-loop-consumers-decisions.md", "./skeleton-simultaneous-rings-decisions.md", "./skeleton-loop-contact-decisions.md", "./dashboard-holed-fixtures-decisions.md", "./building-shell-holed-roof-decisions.md"]
---

# Building shell arc: session 7 journal

**Superseded as head by [session 8](./building-shell-arc-journal-08.md),** the merge of `main`'s skeleton-holes tail into
the covered-storey roofs branch (BSA.D467). This is the `main` line's own session 7, continuing
[session 6](./building-shell-arc-journal-06.md); the branch's session 7 is [journal 07](./building-shell-arc-journal-07.md),
and the two are sessions of one arc that ran in parallel, so this file takes the name `-7`. Decisions continue at 374 and
findings at F123, cited project-wide as BSA.D374 and BSA.F123 before the merge; the ids both lines used are settled in
[journal-ids.csv](./journal-ids.csv).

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

- Branch `feature/skeleton-holes` at `3e6f296` (session 6's handoff-sent commit), no upstream change since session 6:
  nothing pushed by session 6, local `main` at `6e3ee95` ahead of `origin/main`.
- Measured at bootstrap on 2026-11-20: the tree holds the eleven untracked scratch folders under
  `apps/building-shell/experiments/` that session 6 left, and nothing staged.
- **No suite figure is re-run at bootstrap.** The last measured figures are BSA.F122's on `07c9f41`, inherited and not
  re-run: core 6,714 passed, 8 failed, 10 skipped; building-shell 9,886 passed, 1 failed; dashboard 609.
- Session 7 opened on a request from the Piste Perfect session pisteperfect-5-7-aa, the MITR arc lead of the C++ port:
  input files for the 41 golden fixtures held back by the rise gate, for the port's node 13 (rises, claimed bands,
  per-stretch settings).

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

**As at 2026-11-21: both of the port's export requests are closed and accepted.** The rise inputs are at `8687136`
(BSA.D374 to BSA.D376, BSA.F125), and the holed fixtures as JSON at `4163ee6` (BSA.D377, BSA.D378, BSA.F126). Both are
on `feature/skeleton-holes`, unpushed. Nothing is owed to the port until it reports a mismatch.

Carried from session 6, unchanged: pushing, when the user says; the flat rule on single-loop steps as its own unit on a
branch cut from `main` (BSA.D349); and session 6's list of items left for the user.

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
1. **The handoff was sent to the Piste Perfect session pisteperfect-5-7-aa on 2026-11-19, to read at 62f9121.** It is
   not the session that acknowledged port-ready (pisteperfect-5-7-4f), so the message asks it to pass the handoff on if
   it does not lead the port. No acknowledgement yet.
2. **The reply to pisteperfect-5-7-aa was sent on 2026-11-20, naming 8687136.** It asks the port lead to confirm the
   replay reading BSA.D374 rests on; no answer yet. The scratch folders `experiments/rise-export/` and
   `experiments/rise-export-review/` are untracked, as session 6's are.
3. **The project CLAUDE.md's per-package test command is wrong** (the BSA.D377 implementer, 2026-11-21):
   `pnpm --filter @proc-geo/core test -- --testPathPatterns=...` forwards the `--` to Jest, which then matches no tests;
   drop the `--`. Not edited by the lead, since CLAUDE.md is the user's.

## Decisions

- **374. A sibling flag, `riseReplayable`, admits the rise goldens for a port that builds rises; `cppReplayable` keeps
  its seven conditions and its meaning** (the lead, 2026-11-20, on the request of the port's MITR arc lead,
  pisteperfect-5-7-aa). Widening `cppReplayable` would offer rise goldens to a port still finishing node 4b, so the base
  flag, its reasons and the 58 input files stay byte-unchanged.
  - **`riseReplayable` means "shown to replay by a port that builds rises, claimed bands and per-stretch settings"**
    (the port's node 13), a conservative subset as `cppReplayable` is (BSA.D182). It is true exactly when: conditions 1
    to 6 of BSA.D152 hold; every side's runs, after spec 16's snap, tile it from 0 to its snapped length, each run
    starting at the previous run's end, each junction and end within `WIRE_CORNER_SNAP_CM`; and every run end lies on
    the 50 cm Cell lattice within `CPP_LATTICE_SLACK_CM`, as the corners must. `BUILDS_A_RISE` is not one of its
    conditions. Otherwise it is false with every reason, in that order, as `cppReplayable`'s are given.
  - **Every `cppReplayable` fixture is `riseReplayable`:** one whole run tiles its side, and its ends are corners on the
    lattice. The writer asserts it.
  - **The lattice condition is why a run end must be a Cell boundary:** the C++ plate runs are whole Cells (BSA.D152),
    so a stretch ending mid-Cell is a file the game never writes, and this prototype cannot show its replay.
  - **The flag rests on one reading of the C++ replay, put to the port lead and not assumed:** each document run is one
    stretch, and the replay takes a side's stretches from its document runs, never from its plate runs; a plate run
    spanning several document runs takes each overlap. Under BSA.D152's containment alone, a split side whose C++ plate
    run is the whole side is refused, so the 20 split-side goldens of BSA.F123 need that reading. If node 13 replays
    otherwise, the flag is re-ruled.
  - **The manifest carries `riseReplayable` on every entry, with `riseReasons` where it is false.** An entry names its
    `input` file where either flag holds, and the writer writes that file through the normal golden pipeline. The drift
    test holds every input byte-exact.
  - **The exporter never splits a stretch standing apart (BSA.D256 M1):** `wireSide` writes each authored run as exactly
    one wire run, and a test holds that every authored run of every golden is one wire run with its own bounds and
    settings. None of the 41 stands apart (BSA.F123), so the test guards the exporter, not a golden.
  - **`MidWallRise` is not re-authored to pass:** its stretch [330, 610] ends off the lattice, so it stays not
    rise-replayable, with its reason, and is reported to the port lead. Moving its stretch would change a fixture its
    tests pin.
  - **Gable rise decisions 11 and 12 are not ruled final here.** Their defaults are provisional (BSA.D204) and are the
    user's; the lead puts them to the user, and the port is told the rise goldens encode the provisional defaults and
    move if the user changes them.
- **375. The user, 2026-11-20: The limits of gable rise decisions 11 and 12 are data-chosen policies, and the C++ builds
  the mechanism, never constants** (the user, 2026-11-20, confirming the lead's reading). The port is told so.
  - The limit is a named policy chosen by data (BSA.D194); `ridgeSlope` is the default policy, and `maxHeight` is
    per-stretch data (BSA.D195).
  - **The floor cap 1 cm below an overhanging floor, and the cap at the wall top of the storey directly above, are
    clean-geometry rules,** built as defaults that always apply: fused contact leaves an `Unclassified` Gable–Underside
    Edge (BSA.F71), and an uncapped rise breaks through a set-back storey above it (BSA.F68), which the union keeps.
  - **The other three behaviours of `ridgeSlope` stay provisional defaults** (BSA.D204): the walk that finds the
    limiting slope, with its built-roof fallback; a rise on a hip end riding along the main ridge; rises never limiting
    each other. The rise goldens encode them and move if the user changes one.
  - The user's "this is all good" also agreed the commit of BSA.D374's build once its review is ruled.
- **376. The review of BSA.D374's build is ruled: APPROVE, nothing to change, and the build is committed as it stands**
  (the lead, 2026-11-20; a fresh Opus reviewer on the uncommitted tree over `3e6f296`, 0 High or Medium, 2 Low, 4 Info).
  - **The reviewer's own figure on this tree:** building-shell 10,033 passed, 1 failed by design (`uniform-1-129`, with
    its open note); typecheck clean. `cppReplayable` is value-identical on all 108 entries against `3e6f296`; the 58 old
    inputs and every shell and union golden are byte-identical; all 98 inputs replay byte for byte; 21 schema variants
    are refused correctly; the M1 test caught 100 of 100 mutants, among them a split at a lattice point that the flag
    alone accepts.
  - **L1, ruled as written: a run end is measured from its side's first corner.** BSA.D374's lattice condition is read
    that way. Wherever condition 1 holds it equals the absolute reading, so no verdict depends on it; only a document
    already refused for an off-lattice corner may lack the run-end reason.
  - **L2, not changed:** both flags throw on a document with no `corners` or no `rings`, as `cppReplayabilityOf` always
    has; such a document is outside `BuildingShellInputV2`, and every malformed case inside the type gives reasons.
  - **Info accepted as correct:** `input` sits after the flags in every manifest entry, which the port is told; only the
    lattice condition can fail on a `writeInput` document; `SplitCourt1Seed1h250` ships its input as a Cheek residue, as
    `ApexEdge5` does; the M1 test restates gable rise decision 16's pitch rule as its spec.
- **377. The 21 holed skeleton fixtures are exported as one JSON file of plain data, held byte-exact by a drift test in
  core's suite** (the lead, 2026-11-21, on the request of the port's MITR arc lead, pisteperfect-5-7-aa, for its node
  5b; its MITR.D70).
  - **The file is `packages/test-fixtures/data/holed-fixtures.json`,** with `schema: "proc-geo/holed-fixtures@1"`, then
    `fixtures`, an object keyed by each fixture's upstream constant name in `HOLED_TEST_POLYGONS` order, then `support`.
  - **Each entry carries `name` (the fixture's own `name` string), `outline`, `weights` only where the fixture states
    them, and `holes`, each with `vertices` and `weights` only where stated.** Vertices are `{x, y}`. Every number is
    written by `JSON.stringify`, the shortest text that parses back to the same double, so V8's bits cross intact.
  - **A constant's name is read from the module's own exports, never typed:** each roster member is matched by identity
    to the one export holding it. A roster member with no export, or with two, breaks the writer loudly.
  - **The writer refuses any coordinate or weight that is not finite, or that is negative zero,** since JSON cannot
    carry them. A refusal names the fixture and is reported to the port, never silently written.
  - **`support` carries the two support exports as plain data:** `HOLED_F1_HOLE` (its vertices, already resolved inside
    F1, F1 stretched and F4) and `HOLED_H_THETA` (0.3, already consumed into H's vertices), for the conformance tests
    that cite them. Neither is a fixture.
  - **The drift test regenerates the text from the live fixtures and compares it byte for byte; `HOLED_FIXTURES_WRITE=1`
    rewrites the file,** as `CATALOGUE_FACTS_WRITE` does for the viewer's facts. The file is pinned to LF in
    `.gitattributes`, as `golden/` is. The test also reads the file back and holds every number equal to the fixture's
    by `Object.is`.
- **378. BSA.D377's build is accepted as drafted and committed** (the lead, 2026-11-21, on the implementer's report and
  the lead's own read of the test and run of it: 5 of 5 green, drift held).
  - 21 entries in roster order, keyed HOLED_F1 to HOLED_H; 4 `weights` keys (C2 and C2′ on the outline, F4 and C1 on a
    hole); `HOLED_F5_MIRRORED` states none. No fixture trips the non-finite or negative-zero refusal; every number reads
    back `Object.is`-equal.
  - **The implementer's interpretations are ruled as written:** `support.HOLED_F1_HOLE` is a bare vertex array; the two
    support names are typed, since each is one export cited by name; the writer runs at module load when
    `HOLED_FIXTURES_WRITE` is set; the drift check compares raw text, LF pinned by
    `packages/test-fixtures/data/.gitattributes`; the file is not published, since the package's `files` is `dist` only.
  - **Not reviewed by a second delegate:** the work is one test file and its output, its every property asserted by the
    test itself, and the lead read it whole.

## Findings

- **F123. Of the 108 goldens, exactly 41 are held back from C++ replay by the rise gate alone: 21 by `BUILDS_A_RISE`
  only, 20 by `NOT_ONE_WHOLE_RUN` and `BUILDS_A_RISE`.** (the lead's scratch probe experiments/rise-export/probe.ts on
  3e6f296, 2026-11-20) The other 9 not replayable are off the Cell lattice (8) or refused by `readInput` (`G5.86h250`).
  - The 21 have every side one whole run; each reaches its rise through flush or overlapping Rings, or a covered rise.
    Four are file-backed (`*FileReversed`).
  - The 20 split sides all come from authored runs (gable rise decision 16). Every split side's runs tile it from 0 to
    its length with no gap, as `wireSide` fills each gap with the side's own form.
  - **No run of the 41 stands apart,** so BSA.D256 M1 has no instance among them. No run carries a non-default facing;
    one (`FlatTopRise`) carries `maxHeightCm` 200.
  - **Every run end lies on the 50 cm Cell lattice except `MidWallRise`'s,** whose gable stretch is [330, 610] on a 1000
    cm side.
- **F124. BSA.D374 is drafted, uncommitted: 98 goldens are rise-replayable, the 58 base-replayable and 40 new, exactly
  BSA.F123's 41 less `MidWallRise`.** (the implementer of BSA.D374, a fresh Opus delegate, on the working tree over
  3e6f296, 2026-11-20; not yet reviewed) Its `riseReasons` is `a run end off the Cell lattice`.
  - Reported figures, not yet verified by the lead: building-shell 10,033 passed, 1 failed by design (`uniform-1-129`);
    typecheck clean. `golden/` changes by `manifest.json` and 40 new inputs only; the 58 old inputs and every shell and
    union golden are byte-identical; each new input replays to its committed shell and union byte for byte.
  - `GoldenEntrySchema` has 9 strict members: three replay states times three outcomes, and an entry `cppReplayable` but
    not `riseReplayable` does not parse. Every manifest entry gains `riseReplayable`, and `input` moves to sit after the
    flags.
  - Outside the brief's roster: the viewer catalogue test and its generated facts table gain the 9 clean rise goldens no
    in-memory fixture names; the viewer reads `SplitCourt1Seed1h250`, the Cheek class's representative, from its new
    input file.
  - The M1 test needed no code: each authored run of every golden is one wire run with its own bounds, form, pitch and
    settings.
- **F125. The port confirms the replay reading BSA.D374 rests on, so the flag stands as ruled.** (pisteperfect-5-7-aa,
  the port's MITR arc lead, by message on 2026-11-20 (its MITR.D69))
  - Node 13 takes a side's stretches from its document runs, never from its plate runs, and a plate run spanning several
    document runs takes each overlap. The C++ reader today collapses a side to one agreed run; node 13 replaces that
    half.
  - Node 13's evidence is the 40 inputs at `8687136`; the port records `MidWallRise` as excluded by the flag and amends
    its count to 40.
  - BSA.D375 closes the port's open item on the rise-limit defaults. The port will message before anything is re-ruled
    if node 13's spec finds a replay mismatch.
- **F126. The port accepts the holed-fixture export at 4163ee6 as exactly what its node 5b needs, and vendors the file
  verbatim from that commit.** (pisteperfect-5-7-aa, the port's MITR arc lead, by message on 2026-11-21 (its MITR.F25))
  Its spec's sidecar decision now points at the file. It will message before asking for any change if 5b's loader finds
  a mismatch.
