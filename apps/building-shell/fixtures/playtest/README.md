# Playtest seeds

Every `*.input.json` here is an `input@2` dump, named per solve as
`<dump basename>.<SolveIndex>.<Subject>.<Seed>.input.json`. The ingestion test,
[playtest-ingest.test.ts](../../tests/playtest-ingest.test.ts), loads, validates and runs each one through every
invariant. [wire-seeds.test.ts](../../tests/wire-seeds.test.ts) holds each seed to the code that wrote it.

## C++-replayable: the seeds `writeInput` writes

[export-playtest.ts](../../src/wire/export-playtest.ts) writes these seeds as `writeInput` of a prototype fixture,
together with one output, `prototype-seed.0.ValleyWings.0.output.json`:

- `prototype-seed.0.DefaultChalet.0.input.json`
- `prototype-seed.0.SingleStoreyT.0.input.json`
- `prototype-seed.0.ValleyWings.0.input.json`
- `prototype-seed.0.BridgeOverBlock.0.input.json`
- `prototype-seed.0.Courtyard.0.input.json`
- `prototype-seed.0.OverlapRingConflictSwapped.0.input.json`
- `prototype-seed.0.PortPokeOut300.0.input.json`

`writeInput` gives every side one run, from 0 to the side's whole length, which the C++ replay contains. These seeds
meet all seven conditions of `cppReplayabilityOf` in [golden.ts](../../src/golden.ts), so they are shown to replay
(journal decision 152, amended).

## Not C++-replayable: the hand-edited multi-run seed

`prototype-seed.0.MultiRunSide.0.input.json` is not replayable, on purpose. It is `multiRunDocument` in
[wire-round-trip-cases.ts](../../tests/wire-round-trip-cases.ts), edited by hand to split its S and N sides into
several runs. It has end slack, a junction inside the slack, a gap, and a sliver. `writeInput` writes one run per side,
so this is the only file that tests spec 16's run snap order (journal decisions 167, finding 1, and 179, finding 1).

The C++ does not snap runs. Under containment replay, a lone box's plate run is its whole side, and no split run
contains it. So the seed fails the seventh condition, `isOneWholeRun`, and it stays out of the golden set. Its reason
is `a side not one run from 0 to its length`.

The seed is not `riseReplayable` either. Its S side's gap leaves the side untiled, and its N side's sliver ends
1.5e-6 cm past 0, off the Cell lattice. Its reasons are `a side whose runs do not tile it from 0 to its length` and
`a run end off the Cell lattice`.

## What the flags mean

The golden manifest ([golden/manifest.json](../../golden/manifest.json)) carries two flags on every entry. Each entry
also carries every reason a flag is false, one string each: `reasons` for `cppReplayable` and `riseReasons` for
`riseReplayable`.

The `cppReplayable` flag means "shown to replay": a conservative subset of the files the C++ accepts, not that set
exactly (journal decision 182). A file that is not flagged may still replay in the C++. This prototype just cannot
show that it does.

The `riseReplayable` flag means "shown to replay by a port that builds rises, claimed bands and per-stretch settings"
(BSA.D473). It is the same kind of conservative subset. `riseReplayabilityOf` in [golden.ts](../../src/golden.ts)
holds it true exactly when all of these hold:

- the first six conditions of `cppReplayabilityOf` hold;
- every side's runs, after spec 16's snap, tile the side from 0 to its snapped length, each junction and end within
  `WIRE_CORNER_SNAP_CM`;
- every run end lies on the 50 cm Cell lattice within `CPP_LATTICE_SLACK_CM`, as the corners must.

Building a rise is not one of its conditions. Every `cppReplayable` file is `riseReplayable`, and the golden writer
asserts it. The flag rests on one reading of the C++ replay: each document run is one stretch, and the replay takes a
side's stretches from its document runs, never from its plate runs.

A manifest entry names its `input` file, `<fixture>.input.json`, where either flag holds. Of the 108 goldens, 58 are
`cppReplayable` and 98 are `riseReplayable`. The 40 that only `riseReplayable` admits build gable rises. `MidWallRise`
is not among them, because its gable stretch [330, 610] ends off the lattice.

## Line endings

[.gitattributes](./.gitattributes) turns off line-ending conversion for these files, as it does for
[golden/](../../golden/.gitattributes). A seed's bytes then do not depend on the checkout.
