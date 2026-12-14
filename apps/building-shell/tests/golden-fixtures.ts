// Journal decisions 129, 131 and 152: the golden set, `golden/`, the oracle port-ready is named by. One module builds
// every file's text, so the writer (`scripts/export-golden.ts`) and the drift test (golden.test.ts) read the same bytes.
// - one `<fixture>.json` per named fixture that builds: its BuildingShell;
// - one `<fixture>.union.json` beside it: its union stages (raw parts, boolean output, final tagged mesh);
// - one `<fixture>.input.json` for each fixture `cppReplayable` or `riseReplayable` (BSA.D473), `writeInput` of it
//   (decision 152), or the document it was read from (decision 161, finding 3), whether it builds or throws (decision
//   161, finding 1);
// - `manifest.json`: every named fixture with both replay flags and every reason each is false, one string each
//   (decision 160, N6), the genus per component its pin expects and, where it builds, the genus its union measures
//   (decision 161, finding 5), whether it is clean (decision 156, F4), a residue's class (decision 161, Info), its
//   files and pinned report and invariant violations, or, for a fixture whose build throws, its error in place of its
//   shell, union, report and violations.
//
// The golden set holds only files the prototype's reader accepts (journal decision 179): every input it ships is
// `cppReplayable` or `riseReplayable`, and so is read by `readInput` (decision 158, 2), and a fixture read from a document is read from one
// `readInput` accepts (`fileGolden`). So spec 16's refusals have no golden: their oracle is the unit tests
// (tests/wire-input.test.ts).
import {z} from 'zod';
import {errorMessage} from '../src/errors.ts';
import {EXPORTED_FIXTURES, HOLED_FIXTURES, RING_SIDES, RISE_FIXTURES, RingSides, ShellFixture, fixtureByName, ring} from '../src/fixture.ts';
import {
  GOLDEN_SCHEMA, GenusPerComponent, GoldenEntry, GoldenEntrySchema, GoldenManifest, GoldenManifestSchema, MANIFEST_FILE, ReplayFields, ResidueClass,
  cppReplayabilityOf, goldenText, riseReplayabilityOf, unionStages,
} from '../src/golden.ts';
import {ShellBuild, buildShellDetailed} from '../src/shell.ts';
import {withFileModelIndices} from '../src/wire/dump.ts';
import {AdaptedInput, readInput, writeInput} from '../src/wire/input-adapter.ts';
import type {BuildingShellInputV2} from '../src/wire/input-types.ts';
import {
  CAP_CHAIN_SEED, DRAWS_PER_SEED, OFF_CENTRE_COURTYARD, F2_COURTYARDS, FULL_WINGS_PROBE, PINCH_SEEDS, RosterPitchName, UPPER_U_EDGE_CONTACT,
  courtyardJutFixtures, flushOverReflexFixture, gapFixture, nudgeFixtures, pitchEndFixtures, randomCourtyardFixtures, randomSplitCourtyardFixtures,
  SeededGenerator, rosterPitchCases, seededFixture, splitBandFixture, U8_SEED_6_H300,
} from './robustness-fixtures.ts';
import {rosterGenus} from './roster-genus.ts';
import {PinOutcome, PinRecord, ResiduePin, pinClass, throwsOutcome} from './pin-table.ts';
import {
  GAP_DEFECTS, NUDGE_DEFECTS, SPLIT_COURTYARD_DEFECTS, SeededKey,
  seededKey,
} from './residue-pins.ts';
import {componentGenera, invariantViolations} from './shell-invariants.ts';
import {NamedFixture, shellFixture} from './test-builds.ts';
import {ASYMMETRIC_L, rotatedSparse, scrambled} from './wire-round-trip-cases.ts';

/**
 * A golden fixture read from an `input@2` document rather than written from a fixture (journal decision 161, finding
 * 3): the document as committed, and what `readInput` made of it, whose model indices and side slots its shell's
 * provenance is mapped back through (`withFileModelIndices`).
 */
export interface GoldenFile { document: BuildingShellInputV2; read: AdaptedInput }

/**
 * What every golden fixture carries: the fixture it builds, the genus per component its pin expects, the manifest's
 * `expectedGenus` (journal decision 163, N2), and, for one read from a document, that document.
 */
export interface GoldenBase { fixture: ShellFixture; expectedGenus: GenusPerComponent; file?: GoldenFile }

/** A golden fixture that keeps every invariant: it has no pin (journal decision 160, B2). */
export interface CleanGolden extends GoldenBase { clean: true }

/**
 * A residue (journal decisions 158, 3, 160, B2, and 161, Info): its class by its stable name, and its robustness pin,
 * verbatim, its violations or `throwsOutcome` of its error, as the robustness sweeps measure it.
 */
export interface ResidueGolden extends GoldenBase { clean: false; residueClass: ResidueClass; pin: PinOutcome }

/** One golden fixture: clean, or a residue with its class and pin (journal decision 160, B2). */
export type GoldenFixture = CleanGolden | ResidueGolden;

const cleanGolden = (fixture: ShellFixture, expectedGenus: GenusPerComponent): CleanGolden => ({clean: true, fixture, expectedGenus});

/** A residue from its pin: the pin's outcome, and its class, its cause's or its own (`pinClass`, decision 163, N3). */
const residueOfPin = (fixture: ShellFixture, expectedGenus: GenusPerComponent, pin: ResiduePin): ResidueGolden =>
  ({clean: false, fixture, expectedGenus, residueClass: pinClass(pin), pin: pin.outcome});

/** A residue from its pin table: the pin must be there, since a residue golden with no pin ties to nothing. */
function residueGolden<K extends string>(fixture: ShellFixture, expectedGenus: GenusPerComponent, table: PinRecord<K, ResiduePin>, key: K): ResidueGolden {
  const pin = table[key];
  if (!pin) throw new Error(`no pin ${key}`);
  return residueOfPin(fixture, expectedGenus, pin);
}

/**
 * A golden fixture read from a document (journal decision 161, finding 3), named `name`. The document must be one the
 * prototype's own reader accepts.
 */
function fileGolden(name: string, document: BuildingShellInputV2, expectedGenus: GenusPerComponent): CleanGolden {
  const read = readInput(JSON.parse(JSON.stringify(document)), name);
  if (!read.ok) throw new Error(`${name}: readInput refuses its document: ${read.errors.join('; ')}`);
  return {clean: true, fixture: read.fixture, expectedGenus, file: {document, read}};
}

/** A golden fixture's `input@2`: the document it was read from, or `writeInput` of its fixture. */
export const goldenInput = (g: GoldenFixture): BuildingShellInputV2 => g.file?.document ?? writeInput(g.fixture);

/** A fixture renamed for the golden set, where its tests build it at several storey heights under one name. */
const named = (f: ShellFixture, name: string): ShellFixture => ({...f, name});

/** A seeded case's golden name, `<name>Seed<seed>h<height>`: a file name, where its pin key holds `/`. */
const seededName = (name: string, seed: number | string, h: number | string): string => `${name}Seed${seed}h${h}`;

/**
 * One pinned case of a seeded generator, stated once (journal decision 160, N1): its fixture, renamed by `seededName`,
 * and its pin, keyed by `seededKey`.
 */
function seededResidue<N extends string>(gen: SeededGenerator<N>, table: PinRecord<SeededKey<N>, ResiduePin>, seed: number, name: N, h: number, expectedGenus: GenusPerComponent): ResidueGolden {
  const key = seededKey(seed, h, name);
  const f = gen(seed, DRAWS_PER_SEED, h).find(x => x.name === name);
  if (!f) throw new Error(`no case ${key}`);
  return residueGolden(named(f, seededName(name, seed, h)), expectedGenus, table, key);
}

/** One case of the widened pitch sweep as a clean golden, which asserts the correct result with no pin: it is refused while it measures a defect (BSA.D462). */
function rosterPitchClean(name: RosterPitchName, as: string): CleanGolden {
  const roster = name.slice(0, name.indexOf('@'));
  const c = rosterPitchCases([fixtureByName(roster)]).find(x => x.name === name);
  if (!c) throw new Error(`no roster pitch case ${name}`);
  return cleanGolden(named(c.fixture, as), rosterGenus(roster));
}

/** One case of a named generator by its name. */
function namedCase<N extends string>(cases: readonly NamedFixture<N>[], name: N): ShellFixture {
  const f = cases.find(x => x.name === name);
  if (!f) throw new Error(`no case ${name}`);
  return f;
}

/** A fixture with every side of every Ring gabled, each at its Ring's default pitch. */
const allGabled = (f: ShellFixture): ShellFixture =>
  ({...f, rings: f.rings.map(r => ({...r, sides: Object.fromEntries(RING_SIDES.map(s => [s, {form: 'gable'}])) as RingSides}))});

/**
 * Journal decision 164, finding 1: the reviewer's split-band courtyard hipped at 30° with the whole x = 0 wall gabled at
 * 60°, steeper than every hip on the island. Its x = 0 wall is three Ring sides, Rings 0, 2 and 4's W sides. The
 * reviewer's `SB400-600B100S500g60r0` gabled Ring 0's alone, which spec 3's whole-wall rule spread along the wall; under
 * gable rise decision 3 that is a 60° rise over Ring 0's 100 cm (WP-G2, journal decision 206). So all three are gabled,
 * the wall is a whole-wall gable again, and the name says so: `g60r024`.
 */
function gableSteeperThanHips(): ShellFixture {
  const f = splitBandFixture('SB400-600B100S500g60r024', 400, 600, 100, 500, {a: 30, w: 30});
  for (const k of [0, 2, 4]) f.rings[k] = {...f.rings[k], sides: {...f.rings[k].sides, W: {form: 'gable', deg: 60}}};
  return f;
}

/**
 * Journal decisions 164, finding 2, and 165: the Ring-conflict fixtures whose conflicts the user's lowest-index rule
 * (spec decisions 3 and 128) decides, all eight of `RING_CONFLICT_FIXTURES`' pairs: the six the correctness review
 * measured, then DistantRingConflict and HoleRingConflict (WP3.9).
 */
export const MODEL_ORDER_CONFLICTS = [
  'FlushRingConflict', 'OverlapRingConflict', 'PitchRingConflict', 'ThreeRingConflict', 'StoreyRingConflict', 'BandPitchConflict',
  'DistantRingConflict', 'HoleRingConflict',
] as const;

/** One of `MODEL_ORDER_CONFLICTS`. */
export type ModelOrderConflict = typeof MODEL_ORDER_CONFLICTS[number];

/** A model-order oracle's golden name (journal decision 166, N2). */
export type FileReversedName = `${ModelOrderConflict}FileReversed`;

/** The one builder of a model-order oracle's name: `<fixture>FileReversed` (journal decision 166, N2). */
export const fileReversedName = (name: ModelOrderConflict): FileReversedName => `${name}FileReversed`;

/**
 * Journal decisions 165 and 166, N2: the conflicts whose shell reading the Rings in file order cannot move, measured,
 * not assumed. None from WP3.9 (BandPitchConflict was the one, its only shared wall agreeing, until its redesign,
 * decision 167, finding 4) until WP-G2. Gable rise decision 3 (journal decision 206) gives each Ring the stretch it
 * holds with the lowest index, so where two Rings' sides meet end to end without overlapping, as FlushRingConflict's and
 * DistantRingConflict's do, the order of the Rings decides nothing and file order cannot move the shell: measured.
 */
export const UNMOVED_BY_FILE_ORDER: readonly ModelOrderConflict[] = ['FlushRingConflict', 'DistantRingConflict'];

/**
 * Journal decision 164, finding 2: the model-order oracle. Each of `MODEL_ORDER_CONFLICTS` read from a document whose
 * file order reverses its model order (`scrambled`), named `fileReversedName` of it. `readInput` orders the Rings by
 * model index, so each reads back as its fixture, and its shell names the file's own model indices and side slots
 * (`withFileModelIndices`). A reader that keys the conflict rule on file position builds the reversed fixture instead.
 */
export const MODEL_ORDER_ORACLES: readonly CleanGolden[] = MODEL_ORDER_CONFLICTS.map(name =>
  fileGolden(fileReversedName(name), scrambled(named(fixtureByName(name), fileReversedName(name))), rosterGenus(name)));

/**
 * Journal decisions 156, F3, 161, findings 2 and 3, and 164, findings 1 and 2: the oracles of the rules WP3.8 changed,
 * each a clean golden that a rejected variant of its rule moves.
 * - `SplitBandMixedPitch` (was `SplitBandFreeCut`, renamed by holed roof decision 47): decision 151's counter-case `H300-700B200S500s30n45a30w60`, a split-band courtyard whose cut,
 *   the split's buried wall, is collinear with no wall, so it reads the free branch. The cutting Ring's walls at the
 *   cut's ends stand at 30° and 45° and the wings and far band at 60°, so the cut takes the island's steepest, 60°.
 * - `SplitBand45` (was `SplitBandFreeCut45`; decision 161, finding 2): the split-band layout `H400-600B100S500` hipped at 45° throughout,
 *   an island whose steepest pitch is not 60°, so decision 151's rejected constant 60 moves its shell.
 * - `SplitBandAllGable75` (decision 161, finding 2, the reviewer's reproducer): `H300-700B200S500` gabled on every side
 *   at 75°, so the island's steepest wall is a gable. Decision 151's struck hip-only rule finds no hip and falls to 45°,
 *   where the skeleton refuses the storey.
 * - `GablePitchL`: an L of two Rings hipped at 30°, gabled on its W side at 60° and its N side at 20°. A gable's pitch
 *   is geometry (decision 153), and here, unlike a single gable, it moves the shell: read at the Rings' 30° default, the
 *   gables change it.
 * - `AsymmetricLScrambled` (decision 161, finding 3, decision 156's F1 rule): the asymmetric L read from a document
 *   whose Rings each start at a non-canonical corner, under model indices 7 and 20 that are not their array positions
 *   (`rotatedSparse`). Its Rings are listed in model order, so it is the oracle for the file's model indices and side
 *   slots, not for Ring order: the `*FileReversed` goldens are that. Its shell is built through `readInput`, and its
 *   provenance names the file's own model indices and side slots: the W gable is model index 7's side 2.
 * - `SB400-600B100S500g60r024` (decision 164, finding 1, the reviewer's reproducer, re-authored by WP-G2): the split-band
 *   layout `H400-600B100S500` hipped at 30° throughout, with its whole x = 0 wall gabled at 60°, so the island has hips
 *   and a gable steeper than every hip. Its free cut takes the gable's 60°; a hip-first rule takes the hips' 30° and
 *   moves it.
 * - The `*FileReversed` goldens (`MODEL_ORDER_ORACLES`).
 *
 * Spec 16's run snap order has no golden: since journal decision 179, finding 1, a document with a multi-run side is
 * never flagged C++-replayable, and the multi-run documents `riseReplayable` admits (BSA.D473) are `writeInput`'s,
 * whose runs meet exactly, with no slack, gap or sliver to snap. Its oracle is the hand-edited playtest seed
 * `fixtures/playtest/prototype-seed.0.MultiRunSide.0.input.json`, the dump `seedStem(MULTI_RUN_SEED)` of subject
 * `MULTI_RUN_SEED`, held to `multiRunDocument` by tests/wire-seeds.test.ts and ingested by tests/playtest-ingest.test.ts.
 */
export const RULE_ORACLES: readonly CleanGolden[] = [
  cleanGolden(splitBandFixture('SplitBandMixedPitch', 300, 700, 200, 500, {a: 30, s: 30, n: 45, w: 60}), [1]),
  cleanGolden(splitBandFixture('SplitBand45', 400, 600, 100, 500, {a: 45, w: 45}), [1]),
  cleanGolden(allGabled(splitBandFixture('SplitBandAllGable75', 300, 700, 200, 500, {a: 75, w: 75})), [1]),
  cleanGolden(shellFixture('GablePitchL', [
    ring([0, 0, 1000, 400], 0, 1, 30, {W: {form: 'gable', deg: 60}}),
    ring([600, 0, 1000, 800], 0, 1, 30, {N: {form: 'gable', deg: 20}}),
  ]), [0]),
  fileGolden('AsymmetricLScrambled', rotatedSparse(named(ASYMMETRIC_L, 'AsymmetricLScrambled')), [0]),
  cleanGolden(gableSteeperThanHips(), [1]),
  ...MODEL_ORDER_ORACLES,
];

/**
 * Journal decisions 260 to 262 (WP-C2): the oracle of the drop of fully internal Rings, in the place the golden set held
 * it as a residue. `CourtyardJutSwapped`'s Ring `[-200,300,0,700]`, hipped at 45 with its S side at 30, lies wholly
 * inside Ring `[-200,300,300,700]` and before it in the order. The solve drops the inner Ring, its 30 degree side with
 * it, so the jut's S wall is at 45 and the shortest cut does not qualify; a solve that keeps it builds decision 175's F55
 * residue instead. Its report names the dropped Ring, 1. `BandPitchConflict`, its swap and its `FileReversed` golden
 * each drop the later of two identical bands too, which moves nothing, as the lowest index already won every wall.
 */
export const RING_DROP_ORACLES: readonly CleanGolden[] = [cleanGolden(namedCase(courtyardJutFixtures(), 'CourtyardJutSwapped'), [1])];

/**
 * Journal decision 156, F4: one representative of every residue class the port inherits, each with the genus its pin
 * expects, so its manifest entry carries its class (decision 161, Info), its pinned violations or its error and
 * `clean: false`. Re-chosen by WP-G2 (journal decision 206), where gable rise decision 3 cured a representative:
 * - the Cheek class: s7h250 Court14, algorithm B's own Cheek. Decision 132's two regressions, s1h250 Court14 and s6h250
 *   Court23, were its representatives until decision 3 cured both, leaving that cause with no member;
 * - the Court25 throw (partial face-to-face contact of two storeys on one plane): s1h263 Court25, the one member left
 *   (decision 3 cured s1h250 and s1h300, and s5h250 SplitCourt29);
 * - U8 (edge contact between opposite coplanar faces): s6h300 U8, until journal decision 272 (WP-C3) labelled its tuck,
 *   emptying the class; the case is kept as a clean tuck oracle (`TUCK_ORACLES`);
 * - a δ-nudge (decision 122's G5): ApexEdge5;
 * - a pitch-end throw (decision 143): G5.86h250, until the Cell removal (BSA.D398) cured it: it is now `CELL_REMOVAL_PROMOTIONS`;
 * - Courtyard at content's 22.5° and 45°, laid by side axis (decision 148, F3): its cut-piece overshoot;
 * - BridgeOverBlock at 45° (F52): its block's roof meeting the bridge's floor, genus 2 against 1, with its
 *   Roof-Underside edges' ends, as its pin carries them;
 * - decision 156, F7's SplitCourt9 class (decision 158, 1): s7h250 SplitCourt9's Unclassified Gable-Wall edges;
 * - and decision 175's F55: CourtyardJutSwapped, a courtyard cut that qualifies while collinear with a jutting wall.
 *   Emptied by journal decisions 260 to 262 (WP-C2): the case's 30 degree Ring lies wholly inside the jutting one, the
 *   solve drops it, and the case builds clean as the drop's oracle (`RING_DROP_ORACLES`, golden.ts's `RETIRED_BY_RING_DROP`).
 *
 * The holed roof (holed roof decision 48) cured two representatives, each promoted to a clean golden under its name
 * (`HOLED_ROOF_PROMOTIONS`): s7h250 Court14, the Cheek class's, whose Cheek stood beside the courtyard cut, and the
 * Courtyard at 22.5° and 45°, whose cut-piece overshoot emptied its class (golden.ts's `RETIRED_BY_HOLED_ROOF`). The Cheek class's
 * representative is now s1h250 SplitCourt1, a gable rise's end standing above the wing at (250, 700).
 *
 * Emptied by gable rise decision 3, so with no representative: the `cleanMesh` stuck cap (s2h250 SplitCourt10 was its
 * representative) and decision 156, F7's Cell-fan throw (s11h250 Court35). Emptied by journal decisions 243 to 245
 * (WP-L2), whose covered rises cure both representatives: the Court25 throw (s1h263 Court25) and decision 156, F7's
 * SplitCourt9 class (s7h250 SplitCourt9, and s10 Court18 at 263 and 300, its other members). The bullets above for
 * those two are kept as the record of what they were.
 */
export const RESIDUE_CLASSES: readonly ResidueGolden[] = [
  seededResidue(randomSplitCourtyardFixtures, SPLIT_COURTYARD_DEFECTS, 1, 'SplitCourt1', 250, [1]),
  residueGolden(namedCase(nudgeFixtures(), 'ApexEdge5'), [0], NUDGE_DEFECTS, 'ApexEdge5'),
];

/**
 * Holed roof decision 48: the residue goldens the holed roof cured, promoted to clean goldens under their names. Each was
 * a defect on or beside a courtyard cut: s7h250 Court14's Cheek and the Courtyard's mixed-pitch cut-piece overshoot.
 */
export const HOLED_ROOF_PROMOTIONS: readonly CleanGolden[] = [
  (() => {
    const f = randomCourtyardFixtures(7, DRAWS_PER_SEED, 250).find(x => x.name === 'Court14');
    if (!f) throw new Error('no case s7h250/Court14');
    return cleanGolden(named(f, seededName('Court14', 7, 250)), [1]);
  })(),
  rosterPitchClean('Courtyard@22.5/45s', 'CourtyardAt22.5-45s'),
];

/**
 * Cell removal decision 52: the residue golden the Cell removal cured, promoted to a clean golden under its name. G5.86h250,
 * the low-pitch pocket class's one golden, threw only in Cell laying, and builds clean without Cells.
 */
export const CELL_REMOVAL_PROMOTIONS: readonly CleanGolden[] = [cleanGolden(namedCase(pitchEndFixtures(), 'G5.86h250'), [0])];

/**
 * Journal decision 272 (WP-C3): the tuck oracle. s6h300 U8, once the U8 class's representative, builds clean with its
 * union's tuck labelled Tuck on both layers, so the port can check its own tuck pass against it.
 */
export const TUCK_ORACLES: readonly CleanGolden[] = [cleanGolden(named(U8_SEED_6_H300, seededName('U8', 6, 300)), [0])];

/**
 * Journal decisions 237 and 243: the rise fixtures that build a Cheek, left out of the golden set. A Cheek there is a fact,
 * pinned exactly by `tests/rise.test.ts`'s `CHEEKS`; but the writer enrols a violation only as a residue, and a residue
 * golden of a rise shipped no input when this was ruled (decision 17; BSA.D473 now ships one where it is
 * `riseReplayable`), which the viewer's defect cases cannot load.
 * `OppositeGablesTPartFacing`'s S rise runs at full height to the N wall's line (rule 1), and over x [400, 450] that line
 * is the stem's S side, under no gable: the rise's end standing above the stem's roof there is a Cheek.
 */
export const RISE_FIXTURES_WITH_CHEEKS: readonly string[] = ['OppositeGablesTPartFacing'];

/**
 * Gable rise decisions 1 to 12: every rise fixture (`RISE_FIXTURES`) but those with a Cheek, each clean, the courtyards'
 * genus 1. Every one that builds a rise is marked not yet `cppReplayable` (decision 17); each that is `riseReplayable`
 * (BSA.D473) ships its input for a port that builds rises.
 */
export const RISE_GOLDENS: readonly CleanGolden[] = RISE_FIXTURES.filter(f => !RISE_FIXTURES_WITH_CHEEKS.includes(f.name))
  .map(f => cleanGolden(f, f.name.startsWith('Courtyard') ? [1] : [0]));

/**
 * Holed roof decision 39: the holed fixtures, each clean, its genus per component its hole count (highest first). The
 * cured layouts among them join with theirs (skeleton flat-ring and third-front spec, decision 52).
 */
const HOLED_GENUS: Readonly<Record<string, GenusPerComponent>> = {
  TwoCourtyards: [2], CourtyardInCourtyard: [1, 1], TwoHolesProbe: [2], TwoCourtyardsDraft: [2],
};
export const HOLED_GOLDENS: readonly CleanGolden[] = HOLED_FIXTURES.map(f => cleanGolden(f, HOLED_GENUS[f.name] ?? [1]));

/** The near-touching pair `GAP_DEFECTS` still pins: its islands 1/1024 cm apart, offset. */
const GAP_OFFSET_1 = gapFixture('Offset', 1);

/**
 * Journal decision 129: every named fixture, the roster, the Ring-conflict pairs, the four Port fixtures and the
 * courtyard first, then every enrolled robustness fixture that builds, each at the storey heights its tests read, then
 * the rule oracles (decisions 156, F3, 161, findings 2 and 3, and 164, findings 1 and 2) and residue classes (decision
 * 156, F4).
 */
export const GOLDEN_FIXTURES: readonly GoldenFixture[] = [
  ...EXPORTED_FIXTURES.map(fixture => cleanGolden(fixture, rosterGenus(fixture.name))),
  ...[300, 250].map(h => cleanGolden(named(flushOverReflexFixture(h), `FlushOverReflex${h}`), [0])),
  ...PINCH_SEEDS.flatMap(([s, k]) => [300, 250].map(h => cleanGolden(named(seededFixture(s, k, h), `Seed${s}Fuzz${k}h${h}`), [0]))),
  ...[300, 250].map(h => cleanGolden(named(seededFixture(CAP_CHAIN_SEED[0], CAP_CHAIN_SEED[1], h), `Seed${CAP_CHAIN_SEED[0]}Fuzz${CAP_CHAIN_SEED[1]}h${h}`), [0])),
  cleanGolden(UPPER_U_EDGE_CONTACT, [0]),
  cleanGolden(FULL_WINGS_PROBE, [1]),
  // Holed roof decision 48: promoted, its cut-piece overshoot cured with the cut.
  cleanGolden(OFF_CENTRE_COURTYARD, [1]),
  ...F2_COURTYARDS.map(f => cleanGolden(named(f, f.name.replace(/^s(\d)h(\d+)\/(.*)$/, (_, s: string, h: string, n: string) => seededName(n, s, h))), [1])),
  cleanGolden(gapFixture('Aligned', 1), [0, 0]),
  residueGolden(GAP_OFFSET_1, [0, 0], GAP_DEFECTS, GAP_OFFSET_1.name),
  ...RULE_ORACLES,
  ...HOLED_ROOF_PROMOTIONS,
  ...CELL_REMOVAL_PROMOTIONS,
  ...RESIDUE_CLASSES,
  rosterPitchClean('BridgeOverBlock@45', 'BridgeOverBlockAt45'),
  ...RING_DROP_ORACLES,
  ...TUCK_ORACLES,
  ...RISE_GOLDENS,
  ...HOLED_GOLDENS,
];

/**
 * A golden fixture's class where it measures a defect. A clean golden that measures one is enrolled by no pin, so the
 * writer refuses to write it: an unattributed defect never reaches the oracle.
 */
function residueClassOf(g: GoldenFixture, outcome: PinOutcome): ResidueClass {
  if (g.clean) throw new Error(`${g.fixture.name} measures ${outcome[0]}, but no pin enrols it: re-measure, then enrol or fix it`);
  return g.residueClass;
}

/** What one golden fixture writes: its files by name, with their text, and its manifest entry. */
export interface GoldenBuilt { files: Map<string, string>; entry: GoldenEntry }

/**
 * BSA.D473: a golden document's replay fields, its two flags with their reasons and, where either holds, its input,
 * `<fixture>.input.json`. The writer asserts that every `cppReplayable` document is `riseReplayable`, and refuses to
 * write the golden set where one is not.
 */
export function replayFields(fixture: string, document: BuildingShellInputV2): ReplayFields {
  const cpp = cppReplayabilityOf(document), rise = riseReplayabilityOf(document), input = `${fixture}.input.json`;
  if (cpp.cppReplayable) {
    if (!rise.riseReplayable) throw new Error(`${fixture} is cppReplayable but not riseReplayable (${rise.riseReasons.join('; ')}): BSA.D473 holds every cppReplayable fixture riseReplayable`);
    return {cppReplayable: true, riseReplayable: true, input};
  }
  return rise.riseReplayable
    ? {cppReplayable: false, reasons: cpp.reasons, riseReplayable: true, input}
    : {cppReplayable: false, reasons: cpp.reasons, riseReplayable: false, riseReasons: rise.riseReasons};
}

/**
 * One golden fixture built, and written as the set writes it. Each manifest entry is built as one member of `GoldenEntry`'s union
 * (journal decision 155, B10), in the manifest's key order: the fixture, its replay fields (`replayFields`: both flags, their reasons,
 * and its input where either holds), its expected and measured genus, whether it is clean and its class, then its files, report and
 * violations, or its error. Throws where the fixture cannot be written: a clean golden whose build measures a defect no pin enrols
 * (`residueClassOf`).
 */
export async function goldenBuilt(g: GoldenFixture): Promise<GoldenBuilt> {
  const files = new Map<string, string>();
  const f = g.fixture, fixture = f.name, expectedGenus = [...g.expectedGenus];
  const document = goldenInput(g), replay = replayFields(fixture, document);
  // Decision 161, finding 1, and BSA.D473: a fixture either flag replays ships its input whether it builds or throws.
  if ('input' in replay) files.set(replay.input, goldenText(document));
  let b: ShellBuild;
  try {
    b = await buildShellDetailed(f);
  } catch (e) {
    const error = errorMessage(e), residueClass = residueClassOf(g, [throwsOutcome(error)]);
    return {files, entry: {fixture, ...replay, expectedGenus, clean: false, residueClass, error}};
  }
  const shell = `${fixture}.json`, union = `${fixture}.union.json`, measuredGenus = componentGenera(b.union.mesh);
  // Decision 161, finding 3: a shell read from a document names the document's own Rings and sides, and so does its
  // report's warning of dropped Rings (journal decisions 261 and 262), in the shell file and the manifest alike.
  const out = g.file ? withFileModelIndices(b.shell, g.file.read) : b.shell;
  const report = out.report, violations = invariantViolations(b, {genus: expectedGenus, cheeks: 0});
  files.set(shell, goldenText(out));
  files.set(union, goldenText(unionStages(fixture, b.union)));
  const entry: GoldenEntry = violations.length
    ? {fixture, ...replay, expectedGenus, measuredGenus, clean: false, residueClass: residueClassOf(g, violations), shell, union, report, violations}
    : {fixture, ...replay, expectedGenus, measuredGenus, clean: true, shell, union, report, violations: []};
  return {files, entry};
}

/** Every golden file by name, with its text, from the fixtures built: their files in order, and the manifest of their entries last. */
export function goldenFilesOf(built: readonly GoldenBuilt[]): Map<string, string> {
  const files = new Map(built.flatMap(b => [...b.files]));
  const manifest: GoldenManifest = {schema: GOLDEN_SCHEMA, fixtures: built.map(b => b.entry)};
  // The type cannot refuse an entry holding both files and an error, since some member of the union holds each key;
  // the schema does (decision 155, B10 and N5), so the writer never writes one. Its output is discarded: the text keeps
  // the entries' own key order.
  GoldenManifestSchema.parse(manifest);
  files.set(MANIFEST_FILE, `${JSON.stringify(manifest, null, 1)}\n`);
  return files;
}

/** A golden the writer refuses: its fixture, and the error that refuses it. */
export interface GoldenRefusal { fixture: string; error: string }

/** What the writer writes and the drift test compares byte for byte: every golden file by name with its text, and the goldens refused. */
export interface GoldenExport { files: Map<string, string>; refusals: GoldenRefusal[] }

/**
 * The cricket-residuals note's class (`ISSUE-building-shell-cricket-residuals.md`) of each golden the writer refuses, which stays red under
 * that note and is never enrolled by a pin (BSA.D266, BSA.D450).
 */
export const REFUSED_GOLDEN_CLASSES: Readonly<Record<string, string>> = {
  GapAligned1: 'class 3, a cricket across two islands',
  Seed4Fuzz134h250: "class 4, decision 33's end check at the front end",
  Seed4Fuzz134h300: "class 4, decision 33's end check at the front end",
  BridgeOverBlockAt45: 'class 10, a pre-cricket defect, a roof meeting the floor above',
};

/** The files a fixture writes, by name: its shell, its union stages and its input. */
export const filesOfFixture = (fixture: string): string[] => [`${fixture}.json`, `${fixture}.union.json`, `${fixture}.input.json`];

/** A committed manifest as an earlier export wrote it, which may predate `report.pointSinks`: its entries as records, which keep their keys in the order written. */
const CommittedManifestSchema = z.object({fixtures: z.array(z.record(z.string(), z.unknown()))});

/** A committed entry's report as a record. */
const CommittedReportSchema = z.record(z.string(), z.unknown());

/** The entries of a committed manifest's text, as records: malformed JSON is raised as a named error (TSAFE.R4), not as the parser's. */
function committedEntries(manifestText: string): Record<string, unknown>[] {
  let manifest: unknown;
  try {
    manifest = JSON.parse(manifestText);
  } catch (e) {
    throw new Error(`the committed manifest ${MANIFEST_FILE} is no JSON: ${errorMessage(e)}`, {cause: e});
  }
  return CommittedManifestSchema.parse(manifest).fixtures;
}

/** The committed manifest, read once: its entries, or the error that makes it unreadable, which each refused golden then names. */
type CommittedManifest = {entries: Record<string, unknown>[]} | {error: unknown};

/** `manifestText` read as a committed manifest; a set with no manifest holds no entry. */
function readCommittedManifest(manifestText: string | undefined): CommittedManifest {
  if (manifestText === undefined) return {entries: []};
  try {
    return {entries: committedEntries(manifestText)};
  } catch (error) {
    return {error};
  }
}

/** Whether `x` is a manifest entry, the value itself kept: a parse would write its keys in the schema's order, and a kept entry stands as committed. */
const isGoldenEntry = (x: unknown): x is GoldenEntry => GoldenEntrySchema.safeParse(x).success;

/**
 * A refused golden as the committed set holds it (BSA.D450): its committed files, and its committed manifest entry with one addition, `report.pointSinks: []`
 * where an earlier export wrote none, since the manifest's schema requires the field (BSA.D444) and every golden measures no sink. Undefined where the
 * committed set holds no entry of the fixture, which has nothing to keep; throws where the committed manifest is unreadable or holds a malformed entry.
 */
function keptGolden(fixture: string, committed: (name: string) => string | undefined, manifest: CommittedManifest): GoldenBuilt | undefined {
  if ('error' in manifest) throw manifest.error;
  const entry = manifest.entries.find(e => e.fixture === fixture);
  if (!entry) return undefined;
  const report = CommittedReportSchema.safeParse(entry.report);
  const kept = report.success && !('pointSinks' in report.data) ? {...entry, report: {...report.data, pointSinks: []}} : entry;
  const files = new Map<string, string>();
  for (const name of filesOfFixture(fixture)) {
    const text = committed(name);
    if (text !== undefined) files.set(name, text);
  }
  if (!isGoldenEntry(kept)) throw new Error(`${fixture}: its committed manifest entry is no manifest entry`);
  return {files, entry: kept};
}

/**
 * One golden the writer refuses (BSA.D461, F24): its refusal, and the committed golden it keeps (`keptGolden`), none where the committed set holds none.
 * A committed golden that cannot be kept is a refusal still, which names both errors.
 */
function refused(fixture: string, error: unknown, committed: (name: string) => string | undefined, manifest: CommittedManifest): {refusal: GoldenRefusal; kept: GoldenBuilt[]} {
  const refusal: GoldenRefusal = {fixture, error: errorMessage(error)};
  try {
    const kept = keptGolden(fixture, committed, manifest);
    return {refusal, kept: kept ? [kept] : []};
  } catch (keptError) {
    return {refusal: {...refusal, error: `${refusal.error}; its committed golden could not be kept: ${errorMessage(keptError)}`}, kept: []};
  }
}

/**
 * Every golden file by name, with its text, and each golden refused: a refused golden keeps its committed files and manifest entry (`keptGolden`) so
 * the set loses nothing it already holds, and every other golden is written as built. `committed` reads one committed file's text, or undefined.
 */
export async function goldenExport(committed: (name: string) => string | undefined, fixtures: readonly GoldenFixture[] = GOLDEN_FIXTURES): Promise<GoldenExport> {
  const manifest = readCommittedManifest(committed(MANIFEST_FILE));
  const built: GoldenBuilt[] = [], refusals: GoldenRefusal[] = [];
  for (const g of fixtures) {
    try {
      built.push(await goldenBuilt(g));
    } catch (e) {
      const {refusal, kept} = refused(g.fixture.name, e, committed, manifest);
      refusals.push(refusal);
      built.push(...kept);
    }
  }
  return {files: goldenFilesOf(built), refusals};
}
