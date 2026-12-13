---
title: "Building Shell: what the placed crickets leave open (BSA.D424 to BSA.D433)"
type: issue
area: building-shell
status: open
date: 2026-12-13
part_of: ["./building-shell-covered-storey-roofs-decisions.md"]
---

# Building Shell: what the placed crickets leave open

The U3 rebuild places each cricket by construction (BSA.D433, decisions 29, 30 and 33): the ridge stands the margin under the lower of its two
targets, and the pitches and ends follow in closed form. Over the cricket sweep (`tests/cricket-sweep.test.ts`, the 1,735 layouts of
`CRICKET_SWEEP_CASES` built with crickets on) the cricket-free shells hold 2,349 inverse ridges, 2,325 take a cricket, and 24 are refused and keep
their trough: 10 by decision 32's margin (class 1) and 14 by decision 33's end check (classes 2 to 4, each read off the build at U3's first revision). No cricket creates a trough, a vertical face, a loose ridge end, a ridge over its roof's top or a gable cricket that misses its apex.
This note holds the red tests that remain, each asserting the correct result and none a pin of its defect (BSA.D266).

## The red tests

| Class | Test | What it reads |
|---|---|---|
| 1. A refusal the decision names (decision 32), a roof that does not rise | cricket sweep `nudge`: `RidgeEdge8`, `RidgeEdge12`, `ApexEdge12`, `OverhangApexOnEave12` | the junction's lower target stands no more than `CRICKET_TOP_MARGIN_CM` over its trough (the 0.006 cm troughs, and `RidgeEdge8`'s 200 cm trough whose roof in front peaks 0.004 cm over it), so its ridge would stand at or under the trough: no cricket, the trough stays |
| 2. A refusal the decision names (decision 33's end check), a front roof that peaks at a hip crossing the band | cricket sweep `random`: `s1h250/Fuzz4`, `s1h300/Fuzz4`, `s1h250/Fuzz124`, `s1h300/Fuzz124`, `s2h250/Fuzz129`, `s2h300/Fuzz129`, `s4h250/Fuzz22`, `s4h300/Fuzz22` | the closed form holds only where the section's highest point is the last to be buried, so the section stands out at an end and the end face would show; `buryDepth` buried such a section nowhere either. Deferred in §3 of the spec |
| 3. A refusal the decision names, a cricket across two islands (`cricket.test.ts` tests the refusal, green on it; these two stay red at build level, the guard form of BSA.D266) | cricket sweep `regress`: `GapAligned1 h250`, `GapAligned3 h250` | the back roof lies on another island of the owner's roof, so the piece trimmed to its own island leaves the section out at the back end; deferred in §3 of the spec, whose cure is two pieces |
| 4. A refusal, `Seed4Fuzz134` | cricket sweep `random`: `s4h250/Fuzz134`, `s4h300/Fuzz134`; `regress`: `Seed4Fuzz134 h250`, `Seed4Fuzz134 h300` | a 20 cm trough between two Roof faces of storey 0 near (180, 320) keeps its trough. It no longer throws (BSA.F142's class 2). Read off the build, decision 33's end check refuses it: its junction (x = 180, y 299.998 to 319.9998, roof against roof) takes a ridge 8.56 cm over the trough, set by the front roof's peak 4.99 cm away, and on the line at the band's low end the front roof falls away before the ridge's front end (4.95 cm), so the section stands out there |
| 5. `cleanMesh` refuses the cricket | cricket sweep `random`: `s2h300/Fuzz5` | the build throws `cleanMesh: cap 29 (22-10, apex 15 at (209.94, 309.94, 534.5)) can neither flip nor merge`, joined to [the cutter-rim note](./ISSUE-building-shell-cutter-rim-features.md) |
| 6. An Unclassified Edge | cricket sweep `courtyard`: `s1h250/Court3`, `s1h300/Court3` (BSA.F142's class 5: on x = 150, from the cricket's ridge down to the plate) and `s2h250/Court33`, `s2h300/Court33` (new at BSA.F144: from the ridge at (600, 400) down to (648.32, 400)) | one Unclassified Edge each, `invariantViolations` |
| 7. A tuck | `GableUnderTowerCorner builds with no tuck (prediction 49)` in `covered-storey.test.ts` | two tucks, none without the crickets: BSA.F87's back-to-back gable contact, in [the tuck note](./ISSUE-building-shell-union-tuck.md), where its other red tests are listed. Carried from BSA.F144's class 3, unchanged by the rebuild |
| 8. A coplanar conflict | `OppositeGablesTPartFacing keeps spec decision 32's invariants, with its pinned Cheeks and conflicts only (decision 20)` in `rise.test.ts`, and any test that asserts an empty `conflicts`; `Seed2Fuzz109` and `Seed3Fuzz3` (both heights) and `SplitBandAllGable75` | a cricket's Cheek lies on the plane of another face and the other wins: its embed strip, kept whole beyond its island (decision 33), has its bottom on an overhanging storey's Underside, or a band end or back face lies on a Gable's plane. Carried from BSA.F144's class 4, unchanged by the rebuild |
| 9. A pre-cricket defect, read with crickets off | `GapAligned1` and `GapAligned3` in `near-touching islands (journal decision 150, F6)` in [robustness.test.ts](../../apps/building-shell/tests/robustness.test.ts) | the robustness sweeps build every generated layout with crickets off (decision 35, BSA.D431), where two near-touching islands' eaves meet in a level trough only a cricket bridges, so the cricket-free shell fuses them: `genus per component 0, expected 0,0`. Red by the option, not by a bug, and not re-pinned. With crickets on they are class 3 above |
| 10. A pre-cricket defect, a roof meeting the floor above | cricket sweep `rosterpitch`: `BridgeOverBlock@40` to `@51`, `@45/7r`, `@45/22.5r`, `@45/30r`, `@45/30s`, `@45/60r`, `@45/75r`, `@60/30s`, `@60/45s`, `@75/7r`, `@75/22.5r`, `@75/30r`, `@75/30s`, `@75/45s` | `genus per component` 2 (or 0) against 1, and four (or two) Roof-Underside SoffitJunction edges: the block's roof meets the floor of the bridge above it. Present with crickets off too (BSA.F146: all 29 `BridgeOverBlock` robustness reds); the legacy signature pins of the family are stale and not re-pinned |
| 11. A pre-cricket defect, the Cheek class | cricket sweep `splitband`: `s1h250/SplitCourt1`, `s1h300/SplitCourt1`, `s2h250/SplitCourt11`, `s2h300/SplitCourt11`, `s2h250/SplitCourt29`, `s2h300/SplitCourt29` | `cheeks 1, expected 0`: algorithm B's Cheek class (`SPLIT_COURTYARD_DEFECTS`), the same cheek with crickets off |
| 12. A baseline tuck, the split-band twins | cricket sweep `splitband` twins (decision 69): `s2h250/SplitCourt8` and `s2h300/SplitCourt8`, "builds its unsplit twin's canonical shell" | the unsplit twin builds Tuck faces the split fixture does not (two of 10,547 cm² at 250 cm; two of 5,773.5 and two of 10,713.7 cm² at 300 cm): Manifold tucks on different bare contacts of the same shape, so the two canonical shells differ. A baseline red of [the union tuck note](./ISSUE-building-shell-union-tuck.md), which lists the 250 cm twin among its red tests, one of BSA.F139's baseline reds; the 300 cm twin is the same case at the other height |

The golden set holds four of these (BSA.D450, BSA.D462). `BridgeOverBlockAt45` (class 10) is a clean golden whose build measures the pre-cricket defect, and is refused the same way, enrolled by no pin. `GapAligned1` (class 3) and `Seed4Fuzz134h250` and `Seed4Fuzz134h300` (class 4) are clean goldens whose crickets-on build keeps a trough, so
`goldenBuilt` refuses them and each stays one red test of `golden.test.ts` ("is written, and refused by nothing"), enrolled by no pin. `pnpm golden` writes every other golden, leaves these four's
committed files and manifest entries as they stand, and exits non-zero naming each (`REFUSED_GOLDEN_CLASSES`). They turn green when their troughs take a cricket.

Two of the four carry two more reds in `golden.test.ts`, because BSA.D450 keeps a refused golden's committed manifest entry as it was committed, and `GapAligned1` (class 3) and
`BridgeOverBlockAt45` (class 10) were committed as residues, `clean: false`, with their pinned violations, where the golden set now holds them as clean goldens that assert the correct result:
"carries its residue class exactly when it is a residue" and "its manifest outcome is its pin". Both are expected, and turn green when the entry is re-exported, which the writer does once the golden is no longer refused.

The same three are red in `covered-predictions.test.ts` under prediction 57, for the same troughs. `GapAligned1` is also red in
`covered-locality.test.ts` under decision 64 (BSA.D458): four of its Roof faces span its two Rings, which stand 0.001 cm apart and
fuse in the union. That is the fixture's near-touching-islands defect (class 9's root), not a tolerance the test should widen.

## What the placement measures

Over the 1,735 layouts of the cricket sweep (`Saved/session-9/rebuild/sweep-measure.jsonl`; BSA.F144's figures are over its own 5,376 builds):

- **Troughs:** 2,349 in the cricket-free shells, 2,325 crickets placed, 24 troughs left, 0 created. The 24 are classes 1 to 4 above.
- **BSA.D429, a vertical face a cricket leaves in view:** none. **A ridge end that meets no vertical face, ridge or roof:** none. Of the ridge ends, 1,710 meet an
  upright face, 2,124 lie within 0.5 cm of a ridge or hip (the ridge stands the margin under it), 816 descend into a roof, and none is loose.
- **BSA.D430 (a), a gable's apex:** every gable cricket whose ridge stands under an apex and whose back target set it lies within 1 cm of it; **(b), a ridge higher
  than the roof's:** none.
- **Point sinks:** 70 (`ShellReport.pointSinks`), a warning and no test.
