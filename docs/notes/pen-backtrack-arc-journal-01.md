---
title: "Pen Backtrack Erase Arc: Session 1 Journal"
type: workflow
area: dashboard
status: archived
date: 2026-12-06
record_of: [pen-retrace-stage-decisions.md]
---

# Pen Backtrack Erase Arc: Session 1 Journal

**This is the head of the thread**, the arc's first session. Decisions start at 1 and findings at F1, cited project-wide
as PBA.D1 and PBA.F1.

## Reading order for a fresh context

1. §2, §4 and §5 below, then §3 for the operational manual.
2. Earlier decisions and findings only where this journal cites them, each with `journal.py show <id>`. **Do not read
   any journal end to end**, this one included.

## 1. The arc's charter

**Prototype, in the `/pen-stroke` sandbox, the maths and the UI/UX by which a pen stroke that backtracks over its own
just-drawn stretch erases that stretch instead of drawing over it, and hand the result to the Piste Perfect C++ team for
their pen stroke port.**
- The need is the Piste Perfect playtest of 2026-12-03 (`claude_work/Notes/core-systems/playtest_feedback-3-12-26.md` in
  the resort_game repo), item "Undoing pathway placement": "The instinct is to go back over the path to delete it, but
  this adds more pathway and forces you to discard and start again."
- Piste Perfect's placement-input roadmap, node 2 ("Pen and click"), holds this item open as "how the pen detects
  back-tracking or undo intent", and proposes without ruling that "a stroke head returning along its own path retracts
  it". This arc answers that open question; the C++ side rules on adopting it.
- The deliverables are: the maths as a pure, port-shaped core module with tests; the sandbox UI that exercises and tunes
  it; and a handoff note for the C++ team that states the algorithm, its defaults in the port's units, and every
  deviation of their port this arc must account for.
- The arc's code is `PBA`; its branch is `feature/pen-backtrack-erase`, cut from `main`.

## 2. State as at bootstrap

- Branch `feature/pen-backtrack-erase`, cut from `main` at `6e3ee95`; head `996d0bb` (the PBA claim merge). Not pushed.
- Measured at `996d0bb` by a Haiku verifier, 2026-12-06: core `--testPathPatterns=stroke-spline` 7 suites, 207 tests,
  all pass (log `pba-baseline-3.log` in the session scratchpad); dashboard 30 suites, 609 tests, all pass
  (`pba-baseline-2.log`). The dashboard log carries `stepAlgorithm: 1 sub-polygon(s) failed` warnings from two
  holed-solve suites; they pass.
- The untracked `apps/building-shell/experiments/*` directories belong to the building-shell arc. Never stage them here.

## 3. Operational manual

- pnpm in Git Bash: `node ~/AppData/Roaming/npm/node_modules/pnpm/bin/pnpm.cjs <args>` (CLAUDE.md). Pass jest flags with
  no `--` separator (PBA.F3): `... --filter @proc-geo/core test --testPathPatterns=stroke-spline`.
- The C++ port lives in `D:\Coding\resort_game\claude_work\Source\PistePerfect\`, under `Geometry\Stroke\` and
  `Buildables\Editing\LandscapePenEmission.*`; its notes in `claude_work\Notes\buildables\` (PBA.F1, PBA.F2).

## 4. Next work

1. **The arc's deliverables are done.** The C++ team ports from
   `D:\Coding\resort_game\PistePerfect_5_7\Notes\buildables\pen-retrace-port-handoff.md` (PBA.D24), which that
   worktree's own session commits.
2. **If the arc reopens**, it is for the C++ side's questions on the port, or for in-game tuning that moves a default;
   either starts a session 02.

## 5. Open items

**Not yet written.**

1. **`PenStrokeCanvas.tsx` and `PenStrokePipelinePanel.tsx` are over the 150-line component cap from before this arc**
   (207 and 234 code lines; PBA.D20). Their decomposition, with the hover effect's store read moved into a hook, is a
   separate unit, not yet scheduled.
2. **The review tooling gap of PBA.F6** (no `Scripts/review.py`, no `cite-check`, no `web-ui-style` skill in this repo)
   is unfixed; every reviewer in this arc wrote its report by hand.
3. **`Saved/Reviews/` is untracked and not git-ignored.** The arc's seven review reports live there; they are transient
   and are not committed (as BSA.D357 rules for review reports).

## Decisions

- **1. The user, 2026-12-06: This arc prototypes erase-on-backtrack for the pen stroke in this repo's `/pen-stroke`
  sandbox, for the Piste Perfect C++ pen stroke port to adopt; the lead dispatches a delegate to find the C++ port and
  its deviations from this repo's design, defaults and sensitivity tuning included.**
  - The user's steer at bootstrap, 2026-12-06, quoting the playtest item recorded in the charter.
- **2. The arc's work lands on `feature/pen-backtrack-erase`, cut from `main` at `6e3ee95` and holding the PBA claim
  merge at `996d0bb`; it is not stacked on `feature/skeleton-holes`.**
  - The pen stroke sandbox is already on `main`, and `feature/skeleton-holes` carries 11 building-shell commits that
    have nothing to do with the pen. Stacking on it would tie this arc's merge to that one's.
- **3. The primary affordance is the gesture itself: retracing the stroke's own recent path with the pen still down
  erases it. No modifier key, mouse button or undo command is part of this arc.**
  - The playtest names the instinct ("go back over the path to delete it"), so the fix is to make the instinct work, not
    to teach a second control. A discrete undo is a separate feature the C++ side can add on its own terms.
- **4. The retrace maths is a pure, incremental step function in `@proc-geo/core` (`stroke-spline/`), folding one raw
  sample at a time into a retrace state, with a batch fold over a whole capture built on the same step. That step
  function is the unit the C++ team ports.**
  - The C++ pen consumes samples as they arrive, so the port needs the per-sample rule, not only a whole-stroke pass. A
    batch fold built on the same step makes incremental and replayed results equal by construction, and the test suite
    asserts it.
  - The step is free of time, React, Konva and screen units: every length in its config is in the stroke's own units, so
    the port can feed it world-space samples unchanged.
- **5. Retrace is the pipeline's first stage, ahead of smoothing, with a `pass-through` variant and a dropdown like
  every other stage. The store keeps the untouched raw capture as the fixture, and the pipeline's `raw` is the retraced
  stroke.**
  - This follows the sandbox's design points 4 and 9 and resolved question 3 (`pen-stroke-design-points.md`): a stage
    change recomputes from that stage downstream off the stored capture, so a retrace setting can be tuned by replaying
    the same drawn stroke rather than redrawing it.
  - During drawing the canvas shows the incremental step's live state; on pen up and on any setting change it shows the
    batch fold's. The two agree by PBA.D4.
- **6. The detection model is a bead on the string: a sample retraces when it lies within a capture corridor of the kept
  stroke, behind its end in arc length, moving against the stroke's local tangent; and erasing begins only after a
  sustained retreat.**
  - **Corridor.** A sample retraces only if its distance to the kept polyline is at most the capture radius `r`.
  - **Local search.** The projection is sought only over the last `W` of the kept stroke's arc length, measured back
    from its current end, so a stroke that closes a loop or crosses itself far back is never mistaken for a retrace.
  - **Direction gate.** The pen's motion must point against the polyline's tangent at the projection, within a maximum
    angle. This is what tells closing a small loop (moving with the tangent at the start) from retracing it.
  - **Engagement hysteresis.** Samples that retreat less than the engage distance `d` are held pending, drawn but not
    yet committed. Reaching `d` engages retract: the kept stroke is cut at the projection and the pending samples are
    dropped. A pending sample that leaves the corridor or turns forward flushes the pending samples into the stroke,
    which is how an acute corner the player meant survives.
  - **Engaged.** Each further retracing sample moves the cut back to its projection. A sample that leaves the corridor
    (with an exit radius above `r`, for hysteresis), or that projects onto the kept stroke's end, disengages and is
    appended, so drawing resumes from the cut.
  - The spec writer fixes the exact predicates; these six properties are the contract it answers to.
- **7. The retrace corridor is a hand-precision quantity, so its lengths are authored in screen pixels: the sandbox's
  canvas pixels are screen pixels, and the C++ host converts each length to plan centimetres at the cursor's current
  world-per-pixel scale before handing the config to the step.**
  - How closely a hand can follow its own line is a property of the hand and the screen, not of the terrain, the same
    reasoning that put the C++ capture gate in screen space (PBA.F2). A corridor fixed in centimetres would be unusable
    zoomed out and swallow switchbacks zoomed in.
  - The step itself stays unit-agnostic (PBA.D4); only the host knows the scale.
- **8. The sandbox gains a capture gate ahead of retrace, mirroring `FPenStrokeCapture::OfferTick`: a sample is admitted
  only once it is at least the gate distance (default 3 px) from the last admitted one. Retrace tuning is done on
  samples as dense as the port's.**
  - Retrace reads direction from consecutive samples, so its sensitivity depends on sample density. Tuning it on ungated
    120 Hz pointermove samples would hand the port defaults tuned for a stream it never sees (PBA.F2).
  - The ungated capture is still what the store keeps as the fixture; the gate is a setting, so replays can compare
    gated against ungated.
- **9. Retrace never erases the stroke's first sample.**
  - In the C++ landscape pen the first sample may be the anchor on an existing marker
    (`LandscapePenEmission.cpp:257,394-397`); retracing all the way back leaves the anchor and lets the player redraw
    from it, rather than leaving an empty stroke the host must special-case.
- **10. The sandbox shows the retrace as it happens: while drawing, the kept stroke, the pending stretch in its own
  tint, the erased stretch as a short-lived fading ghost, and a ring at the pen head at the capture radius; a "live fit
  while drawing" toggle re-runs the pipeline on every admitted sample, as the C++ pen does.**
  - The ring teaches the tolerance; the pending tint shows the hesitation window before erasing commits; the ghost
    confirms what went. These are the cues the handoff recommends to the C++ team, so they are prototyped here rather
    than described.
  - The live-fit toggle exists because the C++ player sees a refitted curve shrink, not a raw polyline (PBA.F1); the
    sandbox draws raw during a drag by default.
  - A readout counts erase events and erased samples for the last stroke.
- **11. The handoff to the C++ team is a note in Piste Perfect's own notes corpus, written at the arc's close, stating
  the step function, its defaults in screen pixels with the conversion of PBA.D7, the integration point after
  `OfferTick`, and the state PBA.F1 names that must be cut or reset with the buffer.**
  - Writing into the resort_game repo is a cross-project act; the lead puts the note's destination and text to the user
    before writing it there.
  - **AMENDED by the user, 2026-12-06:** The handoff note goes into the PistePerfect_5_7 worktree
    (D:\Coding\resort_game\PistePerfect_5_7\Notes\buildables\), not claude_work: the user, 2026-12-06, says that
    worktree is about to be wrapped up while claude_work is active. It is written there as an untracked file and not
    staged or committed, because that tree holds another session's staged work on main; its own session commits it. The
    text still goes to the user first.
- **12. The retrace stage is specified before it is built: an Opus spec writer drafts
  `docs/notes/pen-retrace-stage-decisions.md` against PBA.D3 to PBA.D10, and the lead approves it (or puts it to the
  user) before any implementer is dispatched.**
- **13. The user, 2026-12-06: The user endorses PBA.D3 to PBA.D11 as summarised to them, and reads the retrace spec
  before any implementer is dispatched: the spec of PBA.D12 goes to the user, not only to the lead.**
- **14. The lead approves `pen-retrace-stage-decisions.md` at `29b7a09` (65 decisions; defaults r 8, exit 12, engage 16,
  window 64 px, gate 3 px, 35 deg, chord 6), subject to the user's reading under PBA.D13.**
  - Held to `low-entropy-design`: one step function with the batch fold on it (no second implementation), the new UI in
    new files because the canvas and panel are over the component cap, and `lerpStrokePoint` moved rather than copied.
  - Core's default pipeline leaves the gate and retrace off, so no existing caller or test changes behaviour; the
    sandbox store turns them on.
- **15. The user, 2026-12-06: The sandbox UI of PBA.D10 is built in this unit; only its automated component and hook
  tests are deferred (the spec's deferral), and the UI is verified by the user playtesting `/pen-stroke`.**
  - The user, 2026-12-06: the components cannot be deferred, because the user tests the feature through them.
- **16. The user, 2026-12-06: The 13 untracked building-shell scratch folders moved out of the repo, unchanged, to
  `D:\Coding\building-shell-scratch\experiments\`, 2026-12-06.**
  - The user chose moving over deleting: BSA journals 05 and 06, and `skeleton-flat-ring-and-third-front-decisions.md`
    (its "code of record"), cite files in them, and the user's own BSA.D357 asked that `entropy-pass/` be moved, not
    lost, if the folder were ever cleaned. Every citation now resolves under that directory with the same relative path.
- **17. The user, 2026-12-06: The user approves `pen-retrace-stage-decisions.md`, and judges it by playing the first
  draft rather than by reading it: the draft goes to the user to play as soon as it is written, in parallel with the
  reviewers, and the user's play notes go to the reviser beside the review reports.**
  - The user, 2026-12-06: "I need to play with the first implementation draft, and without that I have no meaningful
    context to try to understand the details of the spec."
  - So the lead's later summaries for the user describe behaviour as it feels under the pen, not the spec's predicates.
- **18. The retrace unit adds two plain-jest dashboard test files to the spec's list: one feeds recorded captures
  through `live-stroke-session.ts` sample by sample and asserts its kept points equal `runStrokePipeline(capture).raw`
  under the same settings; one drives `usePenStrokeStore` through `endStroke`, a retrace setting change (recompute from
  the stored capture), and `setRetrace` raising an exit radius below the capture radius.**
  - What is drawn under the pen and what is shown at pen-up must be the same stroke, and both are testable without a
    React harness; the spec's deferral covers components and the hook only (PBA.D15).
- **19. The first retrace draft (`e14efde`) is built and verified in parallel with its review, not after it, because the
  user plays it now (PBA.D17) and a draft that does not build cannot be played.**
  - The verifier's record is on `e14efde`; the revision after review gets its own verifier, as every new tree does.
- **20. Review cycle 1 of the retrace draft is ruled: every cited finding stands except those declined below, and the
  revision waits for the user's play notes (PBA.D17).**
  - Reports: `Saved/Reviews/feature-pen-backtrack-erase/pen-retrace-cycle1-{style,react-quality,safety-correctness}.md`
    (21, 10 and 9 findings).
  - **Upheld against the spec's roster:** `LiveLayerRefs` moves out of `useLiveStroke.ts` into a shared types module,
    ending the view/hook import cycle (TS.R9); the spec's placement is superseded on that one point.
  - **Declined, pre-existing code outside this unit:** the React review's component-cap, hover-effect, literal-style,
    `samplePointer` and preview-ref findings on `PenStrokeCanvas.tsx` and `PenStrokePipelinePanel.tsx` (its F1, F2, F3,
    F6, F7, F8). The spec asked only that those files not grow; their decomposition is a separate unit, held in §5.
  - **Declined:** React F9 (a single colour module is the token form for Konva strings); safety F1 (`erasedSamples`
    counts kept points, joints included, which is the count a C++ host mirrors); safety F5 (`beginStroke` clearing
    `capture` keeps design point 7's single-stroke canvas); safety F6 (the newest-12 ghost pool draws the same as a
    round-robin; the spec's wording is superseded).
  - **Upheld unconfirmed:** safety F9 (`motionChord` of 0 yields a NaN direction that passes the gate; the step must
    treat a zero-length chord as undetermined); React F10 (one glyph form, the sibling panel's).
- **21. The user, 2026-12-06: The user played the first draft and has no notes: "Nailed it. No notes. Ship it." The arc
  closes by revising the draft to PBA.D20, verifying it, running the Opus audit over the arc's range, and merging into
  `main`; the C++ handoff note follows PBA.D11.**
- **22. Review cycle 1 closes at `ad02908`: every upheld finding is answered `fixed` and none rebutted. The Opus safety
  audit over the arc's whole code range (`ebe2d35..ad02908`) stands as the checking cycle, run beside the verifier on
  `ad02908`.**
  - The reviser kept core's default pipeline unchanged and added `stroke-sampler.ts` to `@proc-geo/test-fixtures` as the
    one capture sampler both packages' tests import (style F2).
  - Its one hand-derived figure is the out-and-back test's exact `erasedSamples` of 67; a red there is to be read as the
    trace, not the code, until diagnosed.
- **23. The user, 2026-12-06: The handoff note tells the C++ team to hold the retrace defaults in a settings asset, not
  CVars, because an asset is more convenient to tweak during PIE.**
- **24. The user, 2026-12-06: The handoff note is approved and written to
  `D:\Coding\resort_game\PistePerfect_5_7\Notes\buildables\pen-retrace-port-handoff.md`, untracked (PBA.D11 as amended,
  PBA.D23); that worktree's own session commits it.**
- **25. The Opus audit of `ebe2d35..ad02908` is ruled: F1, F2, F3, F5 and F6 are upheld and block the merge; F4 and F7
  are declined.**
  - Report: `Saved/Reviews/feature-pen-backtrack-erase/pen-retrace-opus-audit.md` (7 findings, 1 unconfirmed).
  - **F1 upheld:** retreat is a straight line from the kept end, so a return leg at angle θ sits `engage · sin θ` off
    the line at the engage distance; the cone is `asin(captureRadius / engageDistance)`, 30° at the defaults, not the
    spec's `atan` 26.6°. The spec's decision 19 is corrected; the lead corrected the handoff note in the same ruling.
  - **F2, F3 upheld:** test the cut's joint as the lerp at `t` of the two old kept points (the step the C++ host copies
    onto `RawSamplesWorld`), and make the exit-corridor test leave `exitRadius` while still moving backwards.
  - **F5 upheld:** core's README states that `correspondence` is index-matched to `result.raw`, not the caller's
    capture, and lists the two new stages.
  - **F6 upheld:** `@proc-geo/test-fixtures` is publishable, so its stroke sampler refuses a non-positive spacing, a
    zero radius or sweep, and an empty vertex list, by throwing a named error.
  - **F4 declined as a behaviour change:** a jitter sample landing on the kept end mid-erase disengages it. The user
    played the draft with no notes (PBA.D21); the spec's "never stutters" claim in decision 16 is narrowed to samples
    that keep retreating, and the handoff note names the trait under "Watch for".
  - **F7 declined:** `positionOf` and `CorridorRetraceConfig` cross the package boundary to the dashboard, which cycle 1
    ruled in (PBA.D20, PBA.D22).
- **26. The merge audit's fixes are in at `16732c0` (spec decisions 16 and 19, core README, the test-fixtures sampler's
  refusals, and tests for the 30° cone, the cut joint and the exit corridor; no `src/` file of core or dashboard
  changed). An Opus audit of `ad02908..16732c0` checks them and extends the audit to the head to be merged, beside a
  verifier on `16732c0`.**
- **27. The second Opus audit (`ad02908..16732c0`, `pen-retrace-opus-audit-2.md`, 3 findings) is ruled: all three
  upheld, none a behaviour change; F1, F2 and F3 of the first audit are confirmed fixed and its F1 partly.**
  - **F1 upheld as a documentation fix:** `asin(captureRadius / engageDistance)` (30°) is a ceiling, not the cone a
    sampled stroke gets; the return leg's first samples, before the motion chord reads backwards, extend the kept end
    onto the leg, so at 3 px sampling the effective cone is about 22.4°. Spec decision 19 states the ceiling and the
    sampled figure; the lead corrected the handoff note in the same ruling.
  - **F2 upheld:** the cone tests drive a sampled return leg (3 px samples) either side of the sampled cone, not only a
    hand-built state.
  - **F3 upheld:** the stroke sampler refuses a non-finite or negative `intervalMs`.
  - The fix is reviewed by an Opus audit of its own range, which keeps the merge audit covering the head to be merged.
- **28. The third Opus audit (`16732c0..31d57e5`, `pen-retrace-opus-audit-3.md`, 2 findings) confirms the second audit's
  three fixes and raises no safety or correctness defect; the merge audit now covers `31d57e5`.**
  - **F2 upheld, fixed by the lead as a doc-only wording change:** spec decision 19's opening sentence gives the sampled
    cone as 19.5° to 22.4°, not an unconditional 22.4°; the handoff note says the same.
  - **F1 declined:** moving the sampled-cone test angles from 15°/26° to within 1° of the cones would make them turn on
    the float rounding decision 19 documents; the 4° margin is deliberate, and the 26° case already separates the
    sampled cone from the 30° ceiling.
- **29. The user, 2026-12-06: The arc merges into `main` with `--no-ff` at `31d57e5`'s code (branch head with docs on
  top), under the user's "Ship it" (PBA.D21); the merge audit covering the head is the three Opus audits PBA.D25,
  PBA.D27 and PBA.D28 over `ebe2d35..31d57e5`, and the verification is PBA.F9. In the merge commit the spec goes
  `completed` with `verified_by`, and this journal `archived`.**
  - **AMENDED:** Merged: the merge commit on main is cec7647 (2026-12-06). main is not pushed.

## Findings

- **F1. The C++ pen re-runs the whole stroke pipeline from its raw sample buffer on every admitted sample and commits
  nothing incrementally, so truncating that buffer is all an erase needs for the curve to refit; but three pieces of
  state beside the buffer assume a stroke that only grows.** (a read-only Explore delegate on the resort_game checkout
  claude_work (branch feature/placement-input), 2026-12-06; the lead spot-checked LandscapePenEmission.cpp:495-539, the
  AdoptSamples, RawSamplesWorld, ApplyLatch and CaptureGateEpsilon sites)
  - Hosts: the landscape pen (`FLandscapePenEmission`, pistes and pathways), the free-draw visualiser
    (`FreeDrawPenHandler.cpp`) and the region pen (`RegionMarking.cpp`). Capture is `FPenStrokeCapture::OfferTick`; the
    pipeline is `RunStrokePipeline` (`StrokePipeline.cpp`), stage order as in TS.
  - Samples are plan-space XY centimetres (a ground raycast); terrain Z is applied only on emission.
  - **The state an erase must keep in step:** `RawSamplesWorld` (`LandscapePenEmission.h:114`), a 3D array index-matched
    to `Capture.Samples()`; the per-section marker latch `ApplyLatch` (`LandscapePenEmission.cpp:634`) with
    `LatchedSectionInteriors` and `LatchedPins`, which only raises marker counts while pins are unchanged; and
    `MarkerBudgetCap`, which latches on the first grammar refusal.
  - **Precedent:** `FPenStrokeCapture::AdoptSamples` (`PenStrokeCapture.cpp:54`) replaces the buffer while leaving the
    clock and the last emitted viewport position alone; its one caller is the region pen's loop truncation
    (`RegionMarking.cpp:346`).
  - No erase, retract or backtrack code exists (the delegate's search of `Source` for
    `backtrack|retract|rewind|erase.{0,20}stroke|undo.{0,30}(stroke|pen)|trim.{0,10}capture`). The player's only remedy
    is DragCancel (right click), which reverts the modal and deletes the whole actor (`LandscapePenModal.cpp:195-207`).
- **F2. The C++ port's defaults are mostly a pixel-to-centimetre re-derivation with no single ratio, and it adds a 3 px
  screen-space capture gate that the TS sandbox lacks.** (the same delegate, 2026-12-06; values read from the C++
  headers named, not re-checked by the lead)
  - Differ from TS: moving-average window 20 samples against 5 (deliberate tuning, `StrokeSmoothing.h:48-72`); Schneider
    tolerance 250 cm against 4 px; RDP epsilon 100 cm against 2; resample spacing 25 cm against 10; closure threshold
    150 cm against the sandbox's 30, and the C++ pipeline leaves closure pass-through by default.
  - Identical: Gaussian sigma 2, 1-Euro (1, 0.005; beta re-derived per cm), Chaikin 3, corner 60 deg span 4, Catmull-Rom
    0.5, vertex budget 16 (ceiling 64).
  - Added in C++: the capture gate (`piste.Pen.CaptureGateEpsilon`, 3 px against the viewport position), a 24 Hz preview
    throttle on the actor edit, a 1000 cm minimum stroke length, marker stationing every 400 cm, end pins that split the
    stroke into sections, and one sample per frame (about 60 Hz) where TS takes every pointermove.
  - Open C++ issues that touch this arc: `ISSUE-pen-smoothing-is-frame-rate-coupled-and-non-causal.md`,
    `ISSUE-long-pen-stroke-tanks-frame-rate.md` and `ISSUE-stroke-dedupe-epsilon-is-dimensionally-untethered.md`, in
    `claude_work/Notes/buildables/`.
- **F3. The CLAUDE.md form `pnpm --filter @proc-geo/core test -- --testPathPatterns=<p>` runs nothing on this machine:
  this pnpm passes the `--` through to jest literally, so jest matches the pattern `--testPathPatterns=<p>` and finds no
  tests. Drop the `--`.** (the lead, reading the baseline verifier's log pba-baseline-1.log, 2026-12-06)
- **F4. PBA.D6's "projection onto the kept stroke" read as the nearest point is defeated by the pen's own just-appended
  samples, and retreat read as arc length is triggered by scribbling at a pause; the spec projects only onto segments
  that pass the direction gate, and measures retreat as straight-line distance from the kept end.** (the Opus spec
  writer, 2026-12-06, in pen-retrace-stage-decisions.md decisions 9 and 12; the lead checked the reasoning, not by
  measurement)
  - Neither change contradicts a property of PBA.D6. Spec tests 54 (a hairpin 6 px inside the corridor erases) and 58
    (pause jitter does not) pin them.
- **F5. The first retrace draft builds and passes: core stroke-spline 9 suites / 269 tests (baseline 7 / 207), dashboard
  32 / 634 (baseline 30 / 609), demo `tsc --noEmit` clean, core and dashboard builds clean.** (a Haiku verifier on
  77ad380 (code identical to e14efde), 2026-12-06; totals checked by the lead in logs pba-e14efde-2.log and -4.log)
- **F6. The review tooling the team skills assume is missing in this repo: there is no `Scripts/review.py`,
  `scripts/journal.py` has no `cite-check`, and the `web-ui-style` skill does not load. Reviewers wrote reports by hand
  and checked citations by eye.** (the three cycle-1 reviewers, 2026-12-06)
- **F7. The revised retrace tree is green apart from the core suite's 8 known reds: core 6793 passed, 8 failed, 10
  skipped (111 suites); dashboard 32 suites / 634 passed; core, test-fixtures and dashboard builds, demo `tsc` and
  building-shell typecheck all clean.** (a Haiku verifier on 6176afc (code identical to ad02908), 2026-12-06, logs
  pba-6176afc-1..7.log; the red list checked by the lead against BSA journal 06 and the issue notes)
  - The 8 red: the five of `weighted-time-order.test.ts` (`ISSUE-skeleton-weighted-edge-runs-backwards-in-time.md`) and
    the three of `straight-bisector.test.ts` (`ISSUE-skeleton-straight-bisector-between-collinear-walls.md`), the red
    list BSA journal 06 records. The arc's diff touches no file under `straight-skeleton/` in core's source or tests
    (`git diff --stat 996d0bb HEAD`).
- **F8. `16732c0` is green apart from the same 8 known reds: core 6810 passed, 8 failed, 10 skipped (112 suites, the new
  `stroke-sampler.test.ts` among them); dashboard 32 / 634; all builds, demo `tsc` and building-shell typecheck clean.**
  (a Haiku verifier on 16732c0, 2026-12-06, logs pba-16732c0-1..7.log) The 8 red are the five of
  `weighted-time-order.test.ts` and three of `straight-bisector.test.ts` of PBA.F7.
- **F9. The merge tree `31d57e5` is green apart from the same 8 known reds of PBA.F7: core 6817 passed, 8 failed, 10
  skipped (112 suites; +7 on PBA.F8, as the reviser expected); dashboard 32 / 634; all builds, demo `tsc` and
  building-shell typecheck clean.** (a Haiku verifier on 31d57e5, 2026-12-06, logs pba-31d57e5-1..7.log; totals and the
  error-free typecheck logs checked by the lead) `e327b22` on top changes only `docs/notes/`.
