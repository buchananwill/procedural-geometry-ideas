// Fixtures (spec decisions 1 to 4) and the roster (spec decisions 34 to 40). Every length is in centimetres.
import type {SkeletonDiagnosticKind} from '@proc-geo/core';
import {Rect} from './roof/model.ts';
import {sortedUnique} from './numbers.ts';

/**
 * Spec decision 3 as amended (journal decision 116): the forms a Ring side may be authored with. Mono is not one of
 * them.
 */
export const RING_FORMS = ['hip', 'gable'] as const;

/** One of `RING_FORMS`: the one tuple the type, the editor's selects and its saved-draft schema derive from (journal decision 214, B1). */
export type RingForm = typeof RING_FORMS[number];

/** A Ring rectangle's four sides, in side order: S on y = y0, E on x = x1, N on y = y1, W on x = x0. */
export const RING_SIDES = ['S', 'E', 'N', 'W'] as const;

/** One side of a Ring rectangle (`RING_SIDES`). */
export type RingSide = typeof RING_SIDES[number];

/**
 * Gable rise decision 11 (journal decision 204): the named policies that limit a rise besides its rakes. `ridgeSlope`
 * is the only one built. The field is in memory only: `input@1` carries no limit (decision 11). The one tuple the
 * union, `rise.ts`'s policy table and the editor's saved-draft schema derive from (journal decision 209, B1).
 */
export const RISE_LIMITS = ['ridgeSlope'] as const;

/** One of `RISE_LIMITS`. */
export type RiseLimit = typeof RISE_LIMITS[number];

/**
 * Per-stretch gable settings decisions 4 and 5 (journal decision 251): the named facing strategies, which decide whether
 * the wall opposite a rise is replaced by a gable on its path. `centreLine`, the first, is the default.
 * The one tuple the union, `rise.ts`'s strategy table, the wire's facing table and the editor's saved-draft schema
 * derive from.
 */
export const RISE_FACINGS = ['centreLine', 'whole', 'split'] as const;

/** One of `RISE_FACINGS`. */
export type RiseFacing = typeof RISE_FACINGS[number];

/**
 * Gable rise decisions 1 and 2: one run of a Ring side, `[from, to]` in cm from the side's start (side S from its west
 * end, E from its south end, N from its east end, W from its north end, so every side runs counter-clockwise, as the
 * wire's corners do). `deg` is a gable run's rake pitch, a hip run's wall pitch; without it the run takes its side's
 * pitch, then the Ring's default. Per-stretch gable settings decision 1: a gable run carries four settings, each read
 * only on a gable run and each defaulting to the roof built without it (decision 2): `maxHeight` (gable rise decision 12, cm above
 * the plate, above 0, none by default), `limit` (decision 11, `ridgeSlope`), `facing` (`centreLine`) and `apart`
 * (stands apart from a gable stretch beside it, false). `input@1` carries every one but `limit` (decision 13).
 */
export interface SideRun { from: number; to: number; form: RingForm; deg?: number; maxHeight?: number; limit?: RiseLimit; facing?: RiseFacing; apart?: boolean }

/**
 * One Ring side's form, and its pitch in degrees when it is not the Ring's default. Gable rise decision 1: `runs`, in
 * order and not overlapping, override the side's form on their stretches; a side without them takes its own form along
 * its whole length.
 */
export interface SideForm { form: RingForm; deg?: number; runs?: SideRun[] }

/** The sides a Ring authors; a side not listed is a hip at the Ring's default pitch. */
export type RingSides = Partial<Record<RingSide, SideForm>>;

/**
 * One Ring. Its index in the fixture's `rings` stands in for the C++ parent `FBuildableComponentModel` index: on a
 * union wall, the lowest index wins (spec decision 3).
 */
export interface FixtureRing {
  rect: Rect;
  baseStorey: number;
  storeys: number;
  /** The pitch of every side not given one of its own, in degrees. */
  defaultDeg: number;
  sides?: RingSides;
}

export interface ShellFixture {
  name: string;
  cellSize: number;
  /** Storey N's floor at N * storeyHeight, its plate at (N + 1) * storeyHeight. */
  storeyHeight: number;
  rings: FixtureRing[];
}

/** A Ring over `storeys` storeys from `baseStorey`, hipped at `defaultDeg` except where `sides` says otherwise. */
export const ring = (rect: Rect, baseStorey: number, storeys: number, defaultDeg: number, sides: RingSides = {}): FixtureRing =>
  ({rect, baseStorey, storeys, defaultDeg, sides});

const gable: SideForm = {form: 'gable'};

/** Piste Perfect's default storey height, in cm (journal decision 102): every fixture's. */
export const STOREY_HEIGHT_CM = 250;

const fixture = (name: string, rings: FixtureRing[]): ShellFixture =>
  ({name, cellSize: 50, storeyHeight: STOREY_HEIGHT_CM, rings});

/** Roof-gable case 2a's rects, stated literally: `cases.ts` keeps them module-private, and a case carries only its `build`. */
export const CASE_2A_RECTS: Rect[] = [[0, 0, 1000, 500], [1000, 150, 1400, 350]];

/** NarrowUpperStorey's Rings: storey 0 gabled on y = 0 at `lowerDeg`, storey 1 hipped at 45 or gabled on y = 0. */
const narrowRings = (lowerDeg: number, upperSides: RingSides = {}): FixtureRing[] =>
  [ring([0, 0, 600, 600], 0, 1, lowerDeg, {S: gable}), ring([200, 0, 400, 200], 1, 1, 45, upperSides)];
const towers = (): FixtureRing[] => [ring([0, 0, 200, 600], 0, 3, 30), ring([800, 0, 1000, 600], 0, 3, 30)];
/** ValleyWings' L, gabled on x = 0 (the first wing's W side) and y = 1000 (the second wing's N side). */
const valleyWingsL = (deg: number): FixtureRing[] =>
  [ring([0, 0, 1000, 400], 0, 1, deg, {W: gable}), ring([600, 0, 1000, 1000], 0, 1, deg, {N: gable})];

/**
 * Journal decision 115: the four Rings of a courtyard, 1000 square about a 400 square hole. The wings stand between
 * the bands, so each wing's S and N sides cross the ring from the hole to the outer loop.
 */
export const COURTYARD_RECTS: Rect[] = [[0, 0, 1000, 300], [0, 700, 1000, 1000], [0, 300, 300, 700], [700, 300, 1000, 700]];

export const SHELL_FIXTURES: ShellFixture[] = [
  // 34
  fixture('NarrowUpperStorey', narrowRings(60)),
  // 35
  fixture('NarrowUpperStoreyGabled', narrowRings(60, {S: gable})),
  // 36
  fixture('TallerUpper', narrowRings(30)),
  // 37, clean twin and degenerate twin
  fixture('Overhang', [ring([0, 0, 600, 600], 0, 1, 30), ring([300, 0, 900, 600], 1, 1, 45)]),
  /** Journal decision 102: at 250 cm storeys the footprints shrink so the 45 degree apex (250, 250, 500) meets the eave. */
  fixture('OverhangApexOnEave', [ring([0, 0, 500, 500], 0, 1, 45), ring([250, 0, 750, 500], 1, 1, 45)]),
  // 38
  fixture('Bridge', [...towers(), ring([200, 0, 800, 600], 2, 1, 30)]),
  fixture('BridgeOverBlock', [...towers(), ring([0, 0, 1000, 600], 0, 1, 30), ring([200, 0, 800, 600], 2, 1, 30)]),
  // 39, clean twin and degenerate twin
  fixture('ValleyWings', [...valleyWingsL(45), ring([650, 50, 950, 300], 1, 1, 45)]),
  fixture('ValleyWingsPierced', [...valleyWingsL(60), ring([650, 50, 950, 350], 1, 1, 45)]),
  // 40: case 2a's x = 1000 gable is the first Ring's E side, on both of its union walls either side of the stem.
  fixture('SingleStoreyT', [ring(CASE_2A_RECTS[0], 0, 1, 45, {E: gable}), ring(CASE_2A_RECTS[1], 0, 1, 45)]),
  // 40, Piste Perfect's default building (journal decision 103)
  fixture('DefaultChalet', [ring([0, 0, 1000, 1000], 0, 1, 22.5, {W: gable, E: gable})]),
  // Journal decision 115: a courtyard, roofed as its outline and its hole (holed roof decision 39).
  fixture('Courtyard', COURTYARD_RECTS.map(r => ring(r, 0, 1, 30))),
];

/**
 * Journal decision 116 and its addenda: three pairs whose Rings disagree on one union wall. In each pair the second
 * fixture swaps the two Rings' indices, and the whole wall flips to the other Ring's form or pitch.
 * - Flush: `[0,0,500,400]` and `[500,0,1000,400]`, one hipping its S side, the other gabling it; y = 0 is one wall.
 * - Overlap: the L of `[0,0,1000,400]` and `[600,0,1000,1000]`, whose E sides overlap over y 0 to 400 and disagree.
 * - Pitch: the flush pair, both hipping their S sides, at 30 and 45 degrees.
 * - Journal decision 135, F6: a three-Ring tie, non-adjacent indices, Rings across storeys, a conflict on a hole loop,
 *   and a band-pitch conflict, each described where it is built.
 */
export const RING_CONFLICT_FIXTURES: ShellFixture[] = (() => {
  const flushHip = ring([0, 0, 500, 400], 0, 1, 45);
  const flushGable = ring([500, 0, 1000, 400], 0, 1, 45, {S: gable});
  const longWing = ring([0, 0, 1000, 400], 0, 1, 45, {E: gable});
  const tallWing = ring([600, 0, 1000, 1000], 0, 1, 45);
  const pitch30 = ring([0, 0, 500, 400], 0, 1, 45, {S: {form: 'hip', deg: 30}});
  const pitch45 = ring([500, 0, 1000, 400], 0, 1, 45, {S: {form: 'hip', deg: 45}});
  // Journal decision 135, F6: five more pairs.
  // - Three Rings on one wall line, y = 0, each with its own form or pitch; the swap rotates the indices.
  const tieHip = ring([0, 0, 300, 400], 0, 1, 45), tieGable = ring([300, 0, 600, 400], 0, 1, 45, {S: gable});
  const tieHip30 = ring([600, 0, 900, 400], 0, 1, 45, {S: {form: 'hip', deg: 30}});
  // - The two disagreeing Rings at indices 0 and 3, two others between them.
  const wingW = ring([0, 400, 300, 700], 0, 1, 45), wingE = ring([700, 400, 1000, 700], 0, 1, 45);
  // - A two-storey Ring gabling y = 0 against a one-storey Ring hipping it, on storey 0 only.
  const lowHip = ring([0, 0, 1000, 400], 0, 1, 45), tallGable = ring([0, 0, 500, 400], 0, 2, 45, {S: gable});
  // - A courtyard whose hole's S wall, y = 300, is two Rings' N sides at different pitches.
  const holeBandW = ring([0, 0, 500, 300], 0, 1, 30), holeBandE = ring([500, 0, 1000, 300], 0, 1, 30, {N: {form: 'hip', deg: 45}});
  const court = [ring([0, 700, 1000, 1000], 0, 1, 30), ring([0, 300, 300, 700], 0, 1, 30), ring([700, 300, 1000, 700], 0, 1, 30)];
  // - `BandPitchConflict` (journal decisions 135 and 167, finding 4; named by holed roof decision 47): the hole's S
  //   wall, y = 300 over x 300 to 700, is contested by two Rings of one rectangle, `bandS` hipping it at 30 and `bandS60`
  //   at 60, every other side of both at 30, beside a W wing jutting out to x = -200 at 45 degrees. The lowest index
  //   wins, so the swap moves the hole wall from 30 to 60.
  const jutW = ring([-200, 300, 300, 700], 0, 1, 45), bandS = ring([0, 0, 1000, 300], 0, 1, 30);
  const bandS60 = ring([0, 0, 1000, 300], 0, 1, 30, {N: {form: 'hip', deg: 60}});
  const jutRest = [ring([0, 700, 1000, 1000], 0, 1, 30), ring([700, 300, 1000, 700], 0, 1, 30)];
  return [
    fixture('FlushRingConflict', [flushHip, flushGable]),
    fixture('FlushRingConflictSwapped', [flushGable, flushHip]),
    fixture('OverlapRingConflict', [longWing, tallWing]),
    fixture('OverlapRingConflictSwapped', [tallWing, longWing]),
    fixture('PitchRingConflict', [pitch30, pitch45]),
    fixture('PitchRingConflictSwapped', [pitch45, pitch30]),
    fixture('ThreeRingConflict', [tieHip, tieGable, tieHip30]),
    fixture('ThreeRingConflictSwapped', [tieGable, tieHip30, tieHip]),
    fixture('DistantRingConflict', [flushHip, wingW, wingE, flushGable]),
    fixture('DistantRingConflictSwapped', [flushGable, wingW, wingE, flushHip]),
    fixture('StoreyRingConflict', [lowHip, tallGable]),
    fixture('StoreyRingConflictSwapped', [tallGable, lowHip]),
    fixture('HoleRingConflict', [holeBandW, holeBandE, ...court]),
    fixture('HoleRingConflictSwapped', [holeBandE, holeBandW, ...court]),
    fixture('BandPitchConflict', [bandS, bandS60, jutW, ...jutRest]),
    fixture('BandPitchConflictSwapped', [bandS60, bandS, jutW, ...jutRest]),
  ];
})();

/**
 * The layouts behind the C++ port's two in-game regressions, sent by its arc lead: NarrowUpperStorey's Rings at the
 * port's storey heights, as reference data for the port. Each sets its own `storeyHeight`.
 * - Missing tiles: `PortNarrowUpper300` and `PortNarrowUpperGabled300`, storey 1 wholly under storey 0's roof.
 * - Lost ridge: `PortPokeOut300` and `PortPokeOut250`, storey 1's x walls poking out of the 60 degree lower roof
 *   (at 250 the Ring widens to `[100,0,500,200]`, since the 300 cm Ring would be enclosed, and keeps it on the lattice).
 */
export const PORT_FIXTURES: ShellFixture[] = (() => {
  const port = (name: string, storeyHeight: number, upper: Rect, upperSides: RingSides = {}): ShellFixture => ({
    name, cellSize: 50, storeyHeight,
    rings: [ring([0, 0, 600, 600], 0, 1, 60, {S: gable}), ring(upper, 1, 1, 45, upperSides)],
  });
  return [
    port('PortNarrowUpper300', 300, [200, 0, 400, 200]),
    port('PortNarrowUpperGabled300', 300, [200, 0, 400, 200], {S: gable}),
    port('PortPokeOut300', 300, [150, 0, 450, 200]),
    port('PortPokeOut250', 250, [100, 0, 500, 200]),
  ];
})();

/**
 * Gable rise decisions 1 to 12 (journal decision 204): one fixture per class the rise sweeps found distinct (gable rise
 * findings, WP-G1 and WP-G1.1). Not in `EXPORTED_FIXTURES`, so the export does not write them and `fixtureByName` does
 * not find them; the golden set and the viewer list them.
 * - `MidWallRise`: a mid-wall rise at 45 on a 30 degree hip (F60's second build): unequal pitches.
 * - `CornerRise`: a rise at 60 ending at the convex corner of a 45 degree hip, where decision 10 takes the end wall's plane.
 * - `RiseBeforeTStem`: a 75 degree rise in front of a T's stem; its limit is the bar's far slope, not the stem's end.
 * - `FlushT` and `FlushTSwapped`: F57's flush T. With the crossbar first its hip wins the stretch and no rise is built
 *   (decision 7); with the stem first its gable is a rise over its own width (decision 3).
 * - `AdjacentRises`: two rises of unequal pitch meeting at a point on the plate (decision 6).
 * - `CourtyardRiseFacingWing` (named by holed roof decision 47): a rise on the S band's S wall over x [100, 300], its
 *   band facing the W wing.
 * - `CourtyardRiseOnOuterWall` (named by holed roof decision 47): rises on the outer W wall over y [900, 1000] and the
 *   W wing's W side; the walk reads the face of the hole's W wall.
 * - `TruncatedRise`: a 75 degree rise the far slope truncates at its own wall.
 * - `FlatTopRise`: a rise with its own `maxHeight` below the main ridge: a flat `Roof` top.
 * - `OverhangCappedRise`: a rise under an overhang two storeys up, which projects past the rise's wall: the floor cap
 *   stands `FLOOR_CAP_GAP_CM` below its floor.
 * - `SetBackCappedRise`: a 75 degree rise under a set-back storey directly above, capped at that storey's wall top.
 * - `BuriedRise`: a rise under a flush upper wall, whose wall top it stands on. Its band is covered and its 75 degree
 *   apex would rise through that storey, so covered-storey roofs decision 14 clips it away; it was capped at the wall top
 *   and so buried whole.
 * - `GableBesideHip` and `GableBesideHipSouthWing`: the user's two drafts of journal F75. Ring 1's S side is gabled
 *   on the line y = 0, whose stretch [0, 600] is Ring 0's hipped S side. Without the wing the wall is mixed and the
 *   gable is a rise over [600, 1200]. The wing buries [0, 600], so the wall is all gable, and algorithm B's piece would
 *   span [0, 1200]; the claimed band is [600, 1200], so by journal decision 220 it is the same symmetric rise.
 * - `RiseFacingGabledWall`: a 75 degree rise on a 60 degree hip, facing a wall gabled along its whole length at 30.
 *   That wall's skeleton face is no part of the built roof, so by journal decision 231 it does not limit the rise, and
 *   nothing else does: the rise's ridge runs back at its apex until it dies into the main slope.
 * - `RiseFacingRiseWall`: a 75 degree rise facing a wall that carries a 60 degree rise of its own. That wall's hip slope
 *   is still in the finished building (journal decision 231), so it truncates the 75 degree rise as `TruncatedRise`'s.
 * - `RiseRunsToFarGable`: F70's case, a 75 degree rise on a 45 degree hip facing a wall gabled along its whole length at
 *   45. With no slope limit (journal decision 231) its ridge runs at its full height to that wall and stands above its
 *   gable there, showing as a second gable on it (journal decision 233, the user: exactly correct for these inputs).
 * - `RiseBeforeTStemBarRisen`: `RiseBeforeTStem` with a rise on each of the bar's two N walls. Those walls keep their
 *   hip slope (journal decision 231), so the bar's N slope still limits the S rise; were it passed over, the walk would
 *   go on into the stem and take its end wall's slope. Neither N rise stands over the S rise's walk line (x = 500), so
 *   journal decision 243's rule 1 leaves that limit in place.
 * - `OppositeGablesT65`, `OppositeGablesT75`, `OppositeGablesTCovered`: the user's drafts of journal F80, a crossbar
 *   `[0,0,1000,400]` (S and N at 60, E and W at 22.5) and a stem `[400,400,600,1000]` at 45, with gable stretches on the
 *   crossbar's S and N sides facing each other. Over x [400, 650] at 65 and at 75, each rise's walk line lies under the
 *   other's gable, so neither slope limits (journal decision 243, rule 1) and each runs to the opposite wall (rule 2):
 *   the ridge is continuous from one gable to the other. Over x [400, 600] at 75 the N stretch lies wholly on the stem's
 *   S side, on no union wall, and is built all the same (rule 3); it stands on the bar's N wall [0, 400], the nearer
 *   of the two on its line.
 * - `OppositeGablesTUnequal`: the 75 degree S stretch facing a 60 degree N one over the same x [400, 650]. Neither
 *   limits the other, so the taller S rise runs to the N wall and shows above the N gable there.
 * - `OppositeGablesTPartFacing`: an S stretch over x [400, 650] facing an N one over x [450, 900], both 75. The S walk
 *   line (x = 525) lies under the N gable, so the S rise runs to the N wall; the N walk line (x = 675) does not lie under
 *   the S gable, so the S wall's slope limits the N rise.
 * - `GableOnSharedWall`: Ring 0's E side carries a 60 degree gable run over y [100, 400], and Ring 1 abuts that whole
 *   side, so the run lies on no union wall and its line holds none (journal decisions 243, rule 3, and 244). It is built
 *   all the same: a gable standing on the shared wall between the two Rings, above both 30 degree roofs, its face naming
 *   Ring 0's E side. It looks odd, and is what the inputs ask for.
 */
export const RISE_FIXTURES: readonly ShellFixture[] = (() => {
  const gableRun = (from: number, to: number, deg: number, extra: Partial<SideRun> = {}): SideForm => ({form: 'hip', runs: [{from, to, form: 'gable', deg, ...extra}]});
  const R: Rect = [0, 0, 1000, 500];
  const court = (sides: Record<number, RingSides>): FixtureRing[] => COURTYARD_RECTS.map((r, i) => ring(r, 0, 1, 30, sides[i] ?? {}));
  // Journal F75: the user's drafts, made in the editor (the third Ring is a two-storey tower on storeys 1 and 2).
  const besideHip = [ring([0, 0, 600, 600], 0, 1, 22.5, {S: {form: 'hip'}, W: gable}), ring([600, 0, 1200, 800], 0, 1, 22.5, {S: gable}), ring([200, 0, 400, 200], 1, 2, 45)];
  // Journal F80: the crossbar's S and N sides at 60 with one gable run each, given in world x; the N side runs from x = 1000.
  const sideAt60 = (from: number, to: number, deg: number): SideForm => ({form: 'hip', deg: 60, runs: [{from, to, form: 'gable', deg}]});
  const oppositeT = (s: readonly [number, number, number], n: readonly [number, number, number]): FixtureRing[] => [
    ring([0, 0, 1000, 400], 0, 1, 60, {S: sideAt60(s[0], s[1], s[2]), N: sideAt60(1000 - n[1], 1000 - n[0], n[2]), E: {form: 'hip', deg: 22.5}, W: {form: 'hip', deg: 22.5}}),
    ring([400, 400, 600, 1000], 0, 1, 45),
  ];
  return [
    fixture('MidWallRise', [ring(R, 0, 1, 30, {S: gableRun(330, 610, 45)})]),
    fixture('CornerRise', [ring(R, 0, 1, 45, {S: gableRun(800, 1000, 60)})]),
    fixture('RiseBeforeTStem', [ring([0, 0, 1000, 400], 0, 1, 45, {S: gableRun(400, 600, 75)}), ring([400, 400, 600, 1000], 0, 1, 45)]),
    fixture('FlushT', [ring(R, 0, 1, 45), ring([400, 0, 600, 900], 0, 1, 45, {S: gable})]),
    fixture('FlushTSwapped', [ring([400, 0, 600, 900], 0, 1, 45, {S: gable}), ring(R, 0, 1, 45)]),
    fixture('AdjacentRises', [ring([0, 0, 1200, 500], 0, 1, 45, {S: {form: 'hip', runs: [{from: 300, to: 500, form: 'gable', deg: 45}, {from: 500, to: 700, form: 'gable', deg: 60}]}})]),
    fixture('CourtyardRiseFacingWing', court({0: {S: gableRun(100, 300, 45)}})),
    fixture('CourtyardRiseOnOuterWall', court({0: {W: gableRun(0, 100, 45)}, 2: {W: gableRun(300, 400, 45)}})),
    fixture('TruncatedRise', [ring(R, 0, 1, 45, {S: gableRun(300, 700, 75)})]),
    fixture('FlatTopRise', [ring(R, 0, 1, 45, {S: gableRun(300, 700, 60, {maxHeight: 200})})]),
    fixture('OverhangCappedRise', [ring(R, 0, 1, 30, {S: gableRun(400, 600, 75)}), ring([800, 0, 1000, 500], 0, 2, 30), ring([300, -100, 1000, 500], 2, 1, 30)]),
    fixture('SetBackCappedRise', [ring(R, 0, 1, 45, {S: gableRun(350, 650, 75)}), ring([300, 100, 700, 400], 1, 1, 45)]),
    fixture('BuriedRise', [ring(R, 0, 1, 45, {S: gableRun(400, 600, 75)}), ring([300, 0, 700, 300], 1, 1, 45)]),
    fixture('GableBesideHip', besideHip),
    fixture('GableBesideHipSouthWing', [...besideHip, ring([0, -400, 600, 0], 0, 1, 22.5)]),
    fixture('RiseFacingGabledWall', [ring(R, 0, 1, 60, {N: {form: 'gable', deg: 30}, S: gableRun(300, 700, 75)})]),
    fixture('RiseFacingRiseWall', [ring(R, 0, 1, 45, {N: gableRun(400, 600, 60), S: gableRun(300, 700, 75)})]),
    fixture('RiseRunsToFarGable', [ring(R, 0, 1, 45, {N: gable, S: gableRun(300, 700, 75)})]),
    fixture('RiseBeforeTStemBarRisen', [
      ring([0, 0, 1000, 400], 0, 1, 45, {S: gableRun(400, 600, 75), N: {form: 'hip', runs: [{from: 100, to: 300, form: 'gable', deg: 45}, {from: 700, to: 900, form: 'gable', deg: 45}]}}),
      ring([400, 400, 600, 1000], 0, 1, 45),
    ]),
    fixture('OppositeGablesT65', oppositeT([400, 650, 65], [400, 650, 65])),
    fixture('OppositeGablesT75', oppositeT([400, 650, 75], [400, 650, 75])),
    fixture('OppositeGablesTCovered', oppositeT([400, 600, 75], [400, 600, 75])),
    fixture('OppositeGablesTUnequal', oppositeT([400, 650, 75], [400, 650, 60])),
    fixture('OppositeGablesTPartFacing', oppositeT([400, 650, 75], [450, 900, 75])),
    fixture('GableOnSharedWall', [ring([0, 0, 500, 500], 0, 1, 30, {E: gableRun(100, 400, 60)}), ring([500, 0, 1000, 500], 0, 1, 30)]),
  ];
})();

/**
 * Per-stretch gable settings decision 22 (WP-S1): one fixture per setting, each asserting its roof by closed forms in
 * tests/gable-settings.test.ts. A list of its own beside `RISE_FIXTURES`, which the viewer shows as its own group.
 * - `HalfOffsetGablesCentreLine`, `HalfOffsetGablesWhole`, `HalfOffsetGablesSplit`: a 1000 by 400 box hipped at 45, with
 *   a 75 degree gable stretch on S over x [300, 500] facing one on N over x [400, 600], offset by half their width, both
 *   under the one facing strategy the name gives.
 * - `ApartGablesRow`: three equal 60 degree gable stretches along the S side of a 1200 by 500 box hipped at 45, over x
 *   [300, 500], [500, 700] and [700, 900], each standing apart: three gables meeting at points on the plate.
 * - `ApartNeighbours`: two equal 60 degree neighbours on the S side of a 1000 by 500 box hipped at 45, over x [300, 500]
 *   and [500, 700], the first standing apart: two gables.
 * - `ApartWholeSide`: the S side of a 1000 by 500 box hipped at 45, gabled at 45 along its whole length as two stretches
 *   standing apart, [0, 500] and [500, 1000]. Algorithm B gives the wall up (decision 11), and each stretch is a rise.
 * - `ApartAcrossRings`: two flush 500 by 400 boxes hipped at 45, each gabling its S side at 45. The second spells its side
 *   as one stretch the side's whole length, standing apart, so the two are two gables; without `apart` they are one.
 * - `EditorSpeltMaxHeight`: `MidWallRise` in the editor's own spelling (every stretch of the side a run), its gable
 *   stretch capped at 100 cm, below its 140 cm apex.
 */
export const GABLE_SETTING_FIXTURES: readonly ShellFixture[] = (() => {
  const gableRun = (from: number, to: number, deg: number, extra: Partial<SideRun> = {}): SideRun => ({from, to, form: 'gable', deg, ...extra});
  const halfOffset = (facing: RiseFacing): FixtureRing[] => [ring([0, 0, 1000, 400], 0, 1, 45, {
    S: {form: 'hip', runs: [gableRun(300, 500, 75, {facing})]},
    // The N side runs from x = 1000, so world x [400, 600] is [400, 600] along it too.
    N: {form: 'hip', runs: [gableRun(400, 600, 75, {facing})]},
  })];
  const apart = {apart: true} as const;
  return [
    fixture('HalfOffsetGablesCentreLine', halfOffset('centreLine')),
    fixture('HalfOffsetGablesWhole', halfOffset('whole')),
    fixture('HalfOffsetGablesSplit', halfOffset('split')),
    fixture('ApartGablesRow', [ring([0, 0, 1200, 500], 0, 1, 45, {S: {form: 'hip', runs: [gableRun(300, 500, 60, apart), gableRun(500, 700, 60, apart), gableRun(700, 900, 60, apart)]}})]),
    fixture('ApartNeighbours', [ring([0, 0, 1000, 500], 0, 1, 45, {S: {form: 'hip', runs: [gableRun(300, 500, 60, apart), gableRun(500, 700, 60)]}})]),
    fixture('ApartWholeSide', [ring([0, 0, 1000, 500], 0, 1, 45, {S: {form: 'gable', deg: 45, runs: [gableRun(0, 500, 45, apart), gableRun(500, 1000, 45, apart)]}})]),
    fixture('ApartAcrossRings', [
      ring([0, 0, 500, 400], 0, 1, 45, {S: {form: 'gable', deg: 45}}),
      ring([500, 0, 1000, 400], 0, 1, 45, {S: {form: 'gable', deg: 45, runs: [gableRun(0, 500, 45, apart)]}}),
    ]),
    fixture('EditorSpeltMaxHeight', [ring([0, 0, 1000, 500], 0, 1, 30, {S: {form: 'hip', deg: 30, runs: [
      {from: 0, to: 330, form: 'hip', deg: 30}, gableRun(330, 610, 45, {maxHeight: 100}), {from: 610, to: 1000, form: 'hip', deg: 30},
    ]}})]),
  ];
})();

/**
 * `TowerThroughPlate` (covered-storey roofs test 39, adopted from `examples/NarrowUpperStorey-draft.input (6).json`),
 * the tower standing on `k` storeys: a 2000 square Ring 0 over storeys 0 to 2, S and N at 60 degrees and E and W at 22.5; a
 * 2000 square Ring 1 on storey 0 at 45, overlapping Ring 0's NE corner; and the 600 square tower on storeys 0 to `k - 1` at
 * 22.5, which pokes out of Ring 0's E side. The draft is `k = 4`.
 */
export const towerThroughPlate = (k: number): ShellFixture => fixture(`TowerThroughPlateK${k}`, [
  ring([0, 0, 2000, 2000], 0, 3, 60, {E: {form: 'hip', deg: 22.5}, W: {form: 'hip', deg: 22.5}}),
  ring([1500, 1500, 3500, 3500], 0, 1, 45),
  ring([1600, 1600, 2200, 2200], 0, k, 22.5),
]);

/** The tower's storey counts `TowerThroughPlate` is tested over (covered-storey roofs test 39). */
export const TOWER_STOREY_COUNTS: readonly number[] = [1, 2, 3, 4, 5, 6];

/**
 * Covered-storey roofs tests 37, 38, 42 to 46 (`building-shell-covered-storey-roofs-decisions.md`), each a layout the spec
 * rules on. Not in `EXPORTED_FIXTURES` or the golden set, and not listed by the viewer.
 * - `StackedGableOneRing`, `StackedGableThreeRings`, `StackedGableOneUnderTwo` (test 37): a 1000 cm square gabled W and E at
 *   45, as one Ring over three storeys, as three stacked Rings, and as a one-storey Ring under a two-storey Ring. The three
 *   build the same face lists, and each end wall carries one Gable identity, the top storey's.
 * - `SplitWingOneRing`, `SplitWingStacked` (test 38): a two-storey 1000 cm Ring with a one-storey wing beside it, and the
 *   same building with the two-storey Ring split into two stacked Rings. They build the same shell.
 * - `FrontBlock` (test 42): storey 0 `[0, 0, 1000, 1000]` hipped at 30 with its S side claimed gable, storey 1
 *   `[0, 0, 1000, 400]` hipped at 30, whose S wall stands on storey 0's S wall top and covers it.
 * - `SwallowedTower` (test 46): storey 0 `[0, 0, 1000, 1000]` at 45, with a one-storey tower `[350, 350, 650, 650]` at 45 on
 *   it, wholly under storey 0's roof.
 * - `CourtyardBesideTower`: the four `COURTYARD_RECTS` Rings on storey 0 at 30, and a two-storey tower `[1000, 300, 1300, 700]`
 *   abutting the frame's E side. The tower passes through storey 0, so the frame's outer E wall is no wall of the storey's
 *   wall outline over the tower's stretch (decision 4).
 * - `OneStoreyBesideTwo`: a one-storey 1000 cm Ring and a two-storey one beside it. Storey 0's wall outline holds two
 *   islands and its roof outline one (decisions 2 and 3).
 * - `GableUnderTowerCorner` (test of decision 15, adopted from `examples/NarrowUpperStorey-draft.input (10).json`): a 2000 cm
 *   two-storey Ring 0 at 22.5 gabled S and N, with a 2000 cm one-storey Ring 1 overlapping its NE corner, a 600 cm tower on
 *   storeys 0 to 2 at 18.5 over that corner, and a 500 by 1000 cm Ring 3 on storeys 0 to 2 at 45 abutting its N wall. The
 *   tower covers Ring 0's N wall top over x 1600 to 2000, where the whole gable stands 400 tan 22.5 = 166 cm against the
 *   tower's 250, so the N gable keeps its length and shares one ridge with the S gable at x = 1000.
 * - `CutStrip` (test 43): storey 0 `[0, 0, 1000, 1000]` at 45, storey 1 `[50, 0, 1000, 1000]` at 22.5. Storey 1's island cuts
 *   storey 0's roof, so no part of it stands above storey 1's roof.
 * - `LongBlockTower` (test 44): storey 0 `[0, 0, 2000, 1000]` at 45, with a one-storey tower `[700, 200, 1300, 800]` at 45 on
 *   it. The lower ridge meets the tower's W and E walls at 500 cm, above their 250 cm tops, so the tower cuts nothing, and
 *   the ridge sinks into the tower's slopes at x = 950 and x = 1050.
 * - `FrameOnPlate` (test 45): storey 0 `[0, 0, 1000, 1000]` at 45, under the four frame Rings (`COURTYARD_RECTS`) at 30 on
 *   storey 1. Storey 0 keeps its roof, and the well shows its four 45 degree faces.
 * - `TowerThroughPlateShallow` (test 40, adopted from `examples/NarrowUpperStorey-draft.input (7).json`): `TowerThroughPlate` at
 *   k = 4 with Ring 1 over storeys 0 and 1 and the tower at 15.5.
 * - `TowerInRoof` (test 41, adopted from `examples/NarrowUpperStorey-draft.input (8).json`): `TowerThroughPlate`'s Ring 0, a
 *   2000 cm Ring 1 on storeys 0 and 1 at 22.5, a 600 cm Ring 2 on storeys 0 and 1 at 18.5, and a 500 by 1050 cm Ring 3 on storeys 0
 *   to 3 at 45 standing in Ring 0's N roof, its S wall on y = 1950.
 * - `ColumnBesideTallGable` (test 75, adopted from `examples/NarrowUpperStorey-draft.input (11).json`): three layouts of one plan
 *   at y offsets of 0, 2000 and 4000. Case 1: a 45 slab with a 22.5 box on its left half. Case 2: a two-storey column beside an 18
 *   wing gabled against it. Case 3: the slab split, its covered half stacked with the box into a column, beside a 45 wing gabled
 *   against it. Case 3's top surface, moved by -4000 in y, equals case 1's.
 * - `ColumnBesideGable35` (BSA.D429, adopted from `examples/NarrowUpperStorey-draft.input (12).json`): case 3's layout at y offset 4000 with
 *   its wing's gable at 35, over the column's 22.5 roof: the cricket's ridge must meet the gable's apex, and it must leave no vertical face in view.
 */
export const COVERED_STOREY_FIXTURES: readonly ShellFixture[] = (() => {
  const square: Rect = [0, 0, 1000, 1000];
  const ends: RingSides = {W: gable, E: gable};
  const wing = ring([1000, 0, 1500, 1000], 0, 1, 30);
  return [
    fixture('StackedGableOneRing', [ring(square, 0, 3, 45, ends)]),
    fixture('StackedGableThreeRings', [ring(square, 0, 1, 45, ends), ring(square, 1, 1, 45, ends), ring(square, 2, 1, 45, ends)]),
    fixture('StackedGableOneUnderTwo', [ring(square, 0, 1, 45, ends), ring(square, 1, 2, 45, ends)]),
    fixture('SplitWingOneRing', [ring(square, 0, 2, 30), wing]),
    fixture('SplitWingStacked', [ring(square, 0, 1, 30), ring(square, 1, 1, 30), wing]),
    fixture('FrontBlock', [ring(square, 0, 1, 30, {S: gable}), ring([0, 0, 1000, 400], 1, 1, 30)]),
    fixture('SwallowedTower', [ring(square, 0, 1, 45), ring([350, 350, 650, 650], 1, 1, 45)]),
    fixture('CourtyardBesideTower', [...COURTYARD_RECTS.map(r => ring(r, 0, 1, 30)), ring([1000, 300, 1300, 700], 0, 2, 30)]),
    fixture('OneStoreyBesideTwo', [ring(square, 0, 1, 30), ring([2000, 0, 3000, 1000], 0, 2, 30)]),
    fixture('GableUnderTowerCorner', [
      ring([0, 0, 2000, 2000], 0, 2, 22.5, {S: gable, N: gable}), ring([1500, 1500, 3500, 3500], 0, 1, 22.5),
      ring([1600, 1600, 2200, 2200], 0, 3, 18.5), ring([500, 2000, 1000, 3000], 0, 3, 45),
    ]),
    fixture('CutStrip', [ring(square, 0, 1, 45), ring([50, 0, 1000, 1000], 1, 1, 22.5)]),
    fixture('LongBlockTower', [ring([0, 0, 2000, 1000], 0, 1, 45), ring([700, 200, 1300, 800], 1, 1, 45)]),
    fixture('FrameOnPlate', [ring(square, 0, 1, 45), ...COURTYARD_RECTS.map(r => ring(r, 1, 1, 30))]),
    fixture('TowerThroughPlateShallow', [
      ring([0, 0, 2000, 2000], 0, 3, 60, {E: {form: 'hip', deg: 22.5}, W: {form: 'hip', deg: 22.5}}),
      ring([1500, 1500, 3500, 3500], 0, 2, 45), ring([1600, 1600, 2200, 2200], 0, 4, 15.5),
    ]),
    fixture('TowerInRoof', [
      ring([0, 0, 2000, 2000], 0, 3, 60, {E: {form: 'hip', deg: 22.5}, W: {form: 'hip', deg: 22.5}}),
      ring([1500, 1500, 3500, 3500], 0, 2, 22.5), ring([1600, 1600, 2200, 2200], 0, 2, 18.5), ring([500, 1950, 1000, 3000], 0, 4, 45),
    ]),
    fixture('ColumnBesideTallGable', [
      ring(square, 0, 1, 45), ring([0, 0, 500, 1000], 1, 1, 22.5),
      ring([0, 2000, 500, 3000], 0, 2, 18.5), ring([500, 2000, 1000, 3000], 0, 1, 18, {W: gable}),
      ring([0, 4000, 500, 5000], 0, 1, 18), ring([500, 4000, 1000, 5000], 0, 1, 45, {W: gable}), ring([0, 4000, 500, 5000], 1, 1, 22.5),
    ]),
    fixture('ColumnBesideGable35', [
      ring([0, 4000, 500, 5000], 0, 1, 18), ring([500, 4000, 1000, 5000], 0, 1, 35, {W: gable}), ring([0, 4000, 500, 5000], 1, 1, 22.5),
    ]),
  ];
})();

// ---- The holed layouts, by role --------------------------------------------------------------------------------------
// Every named layout on an island with a hole, by the role it plays for the port, in one table (R10, BSA.D356).
// - Oracle input: built and held to the oracles (spec decision 32's invariants, the golden set, and for the
//   `HOLED_FIXTURES` the L-infinity height oracle). A port builds each and compares.
// - Known refusal: a hard error by name, naming the island and its cause (holed roof decisions 17 and 41 to 43). A port
//   refuses each the same way until the skeleton is cured.
//
// | Role          | List                                    | Layouts                                                         |
// |---------------|-----------------------------------------|-----------------------------------------------------------------|
// | Oracle input  | `HOLED_FIXTURES`                        | every entry, below                                              |
// | Oracle input  | `SHELL_FIXTURES`                        | `Courtyard`                                                     |
// | Oracle input  | `RING_CONFLICT_FIXTURES`                | `HoleRingConflict`, `BandPitchConflict`, and the swap of each   |
// | Oracle input  | `RISE_FIXTURES`                         | `CourtyardRiseFacingWing`, `CourtyardRiseOnOuterWall`           |
// | Oracle input  | tests/robustness-fixtures.ts            | `courtyardJutFixtures` (`CourtyardJut`, `CourtyardJutSwapped`), each held clean by the empty pin table `COURTYARD_JUT_DEFECTS` (tests/residue-pins.ts); `FULL_WINGS_PROBE` |
// | Known refusal | `HOLED_REFUSALS`                        | `GridDraw523`, `GridDraw1977`                                   |

/**
 * Holed roof decision 39: the holed fixtures, each one storey, every Ring hipped at 30°, each roofed by the skeleton of
 * its outline and holes, and each measured sound. The golden set and the viewer list them. The roster's `Courtyard`
 * (1000 square round a 400 square hole) is the first holed fixture and stays in `SHELL_FIXTURES`, so it is not listed
 * twice.
 * - `CourtyardWingsBothSides`: BSA.F90's Rings, the user's second draft, a wing jutting out on both sides. The fifth Ring
 *   lies inside the third and is dropped (BSA.D261). Its top is at `250 + 200 tan 30°`, on y = 500 over x [-50, 100]
 *   and [900, 1100].
 * - `CourtyardJutWing`: BSA.F88's Rings, the user's input, the W wing jutting 250 cm (moved here from the tests).
 * - `TwoCourtyards`: genus 2, three wings 300, 400 and 300 wide; the middle wing's top at `250 + 200 tan 30°` at
 *   (900, 500). The draft's equal-wing layout is `TwoCourtyardsDraft`, below.
 * - `CourtyardInCourtyard`: a 2000 square ring 300 deep round an 800 square island `[600, 1400]²` ring 250 deep: genus
 *   `[1, 1]`, ridges at `250 + 150 tan 30°` and `250 + 125 tan 30°`.
 *
 * Then the layouts that need the skeleton's flat-ring and third-front rules (skeleton flat-ring and third-front spec,
 * decision 52), and the user's layout:
 * - `CourtL`, `JutMidWall`, `BandRunsOnPastWing` and its y-mirror: three wall fronts meet at one point at one moment, a
 *   vertex event on a third front, resolved as one whole event.
 * - `JutAlignedS`, `JutAlignedN`, `JutBelowWing` and its y-mirror: a jut's wall in line with a courtyard wall, facing
 *   the same way, which leaves a flat ring, closed as a finished piece of skeleton.
 * - `TwoHolesProbe` (genus 2): a 700 by 300 block round two 200 by 100 holes a wall apart; third fronts.
 * - `TwoCourtyardsDraft` (genus 2): the draft's `TwoCourtyards`, two 400 square courtyards either side of a wing 200
 *   wide; flat rings.
 * - `CourtL-draft`: the user's upload, `fixtures/user/CourtL-draft.input.json`, a courtyard with a wing carrying the S
 *   band's line on to x = 1700; five wall fronts meet at (850, 150) at t = 150 (BSA.F111).
 */
export const HOLED_FIXTURES: readonly ShellFixture[] = (() => {
  const at30 = (name: string, rects: Rect[]): ShellFixture => fixture(name, rects.map(r => ring(r, 0, 1, 30)));
  const mirrorY = ([x0, y0, x1, y1]: Rect): Rect => [x0, 1000 - y1, x1, 1000 - y0];
  const band: Rect[] = [[-250, 0, 1000, 300], [0, 300, 300, 700], [0, 700, 1000, 1000], [700, 300, 1000, 700]];
  const below: Rect[] = [[0, 0, 1000, 300], [-250, 100, 0, 300], [0, 300, 300, 700], [0, 700, 1000, 1000], [700, 300, 1000, 700]];
  return [
    at30('CourtyardWingsBothSides', [[0, 0, 1000, 300], [-250, 300, 300, 700], [700, 300, 1300, 700], [0, 700, 1000, 1000], [700, 300, 1000, 700]]),
    at30('CourtyardJutWing', [[0, 0, 1000, 300], [-250, 300, 300, 700], [0, 700, 1000, 1000], [700, 300, 1000, 700]]),
    at30('TwoCourtyards', [[0, 0, 1800, 300], [0, 700, 1800, 1000], [0, 300, 300, 700], [700, 300, 1100, 700], [1500, 300, 1800, 700]]),
    at30('CourtyardInCourtyard', [
      [0, 0, 2000, 300], [0, 1700, 2000, 2000], [0, 300, 300, 1700], [1700, 300, 2000, 1700],
      [600, 600, 1400, 850], [600, 1150, 1400, 1400], [600, 850, 850, 1150], [1150, 850, 1400, 1150],
    ]),
    at30('CourtL', [[0, 0, 1000, 300], [0, 700, 1000, 1000], [0, 300, 300, 700], [700, 300, 1000, 700], [1000, 0, 1400, 300]]),
    at30('JutMidWall', [[0, 0, 1000, 300], [0, 300, 300, 700], [-250, 350, 0, 650], [0, 700, 1000, 1000], [700, 300, 1000, 700]]),
    at30('BandRunsOnPastWing', band),
    at30('BandRunsOnPastWingMirrorY', band.map(mirrorY)),
    at30('JutAlignedS', [[0, 0, 1000, 300], [0, 300, 300, 700], [-250, 300, 0, 500], [0, 700, 1000, 1000], [700, 300, 1000, 700]]),
    at30('JutAlignedN', [[0, 0, 1000, 300], [0, 300, 300, 700], [-250, 500, 0, 700], [0, 700, 1000, 1000], [700, 300, 1000, 700]]),
    at30('JutBelowWing', below),
    at30('JutBelowWingMirrorY', below.map(mirrorY)),
    at30('TwoHolesProbe', [[0, 0, 700, 100], [0, 200, 700, 300], [0, 100, 100, 200], [300, 100, 400, 200], [600, 100, 700, 200]]),
    at30('TwoCourtyardsDraft', [[0, 0, 1600, 300], [0, 700, 1600, 1000], [0, 300, 300, 700], [700, 300, 900, 700], [1300, 300, 1600, 700]]),
    at30('CourtL-draft', [[0, 0, 1000, 300], [0, 700, 1000, 1000], [0, 300, 300, 700], [700, 300, 1000, 700], [1000, 0, 1700, 300]]),
  ];
})();

/** The skeleton's diagnostic kinds a `HOLED_REFUSALS` entry is refused by, each named in `HOLED_CAUSES`. */
export type HoledRefusalKind = Extract<SkeletonDiagnosticKind, 'simultaneous-across-rings' | 'multi-ring-step-refused'>;

/** The issue note that records what each refusal kind holds back (holed roof decision 42). */
export const HOLED_REFUSAL_ISSUES: Readonly<Record<HoledRefusalKind, string>> = {
  'simultaneous-across-rings': 'ISSUE-skeleton-three-run-vertex-event-refused.md',
  'multi-ring-step-refused': 'ISSUE-skeleton-straight-vertex-in-zero-area-ring.md',
};

/** One layout the holed solve refuses by name: its fixture (its Rings), the skeleton's kind, and the issue note. */
export interface HoledRefusal { fixture: ShellFixture; kind: HoledRefusalKind; issue: string }

/**
 * Holed roof decisions 41 to 43 and 58: the layouts the holed solve refuses by name. Each is one storey, every Ring
 * hipped at 30°. Each entry's test asserts the hard error naming the island and its kind, a guard in production code
 * (BSA.D266, BSA.D311); a cure turns it red, and the entry is promoted to a fixture. None is asserted as roofed.
 *
 * It holds two grid draws of the two-courtyard fuzz (`holed-grid-fuzz.test.ts`, seed 1) that neither the flat-ring nor
 * the third-front rule reaches (skeleton flat-ring and third-front spec, decisions 52 and 53): in each, the two root
 * corners of the outline's wing and the near hole's one corner meet at one node at one moment, a vertex event across
 * rings of three runs, whose pairing the links cannot read (simultaneous-rings decision 21).
 * - `GridDraw523` (`uniform-1-523`): a 1350 by 700 block with a wing on its E side, round the holes `[900, 300, 1150,
 *   450]` and `[150, 200, 550, 600]`.
 * - `GridDraw1977` (`uniform-1-1977`): a 1750 by 1000 block with a wing on its E side, round the holes `[1050, 500,
 *   1550, 700]` and `[100, 450, 250, 700]`.
 */
export const HOLED_REFUSALS: readonly HoledRefusal[] = (() => {
  const at30 = (name: string, rects: Rect[]): ShellFixture => fixture(name, rects.map(r => ring(r, 0, 1, 30)));
  const entry = (kind: HoledRefusalKind, name: string, rects: Rect[]): HoledRefusal => ({fixture: at30(name, rects), kind, issue: HOLED_REFUSAL_ISSUES[kind]});
  const three = 'simultaneous-across-rings';
  return [
    entry(three, 'GridDraw523', [
      [0, 0, 1350, 200], [0, 200, 150, 300], [550, 200, 1350, 300], [0, 300, 150, 450], [550, 300, 900, 450],
      [1150, 300, 1350, 450], [0, 450, 150, 600], [550, 450, 1700, 600], [0, 600, 1700, 650], [0, 650, 1350, 700],
    ]),
    entry(three, 'GridDraw1977', [
      [0, 0, 1750, 450], [0, 450, 100, 500], [250, 450, 1750, 500], [0, 500, 100, 700], [250, 500, 1050, 700],
      [1550, 500, 1750, 700], [0, 700, 2000, 900], [0, 900, 1750, 1000],
    ]),
  ];
})();

/** A holed fixture by name. */
export function holedFixture(name: string): ShellFixture {
  const f = HOLED_FIXTURES.find(x => x.name === name);
  if (!f) throw new Error(`no holed fixture named ${name}`);
  return f;
}

/** The one fixture of `fs` named `name`, or a throw naming `from`, the roster or generator that should have drawn it. */
export function named(fs: readonly ShellFixture[], name: string, from: string): ShellFixture {
  const f = fs.find(x => x.name === name);
  if (!f) throw new Error(`${from} draws no fixture named ${name}`);
  return f;
}

/** Every named fixture the export writes and `fixtureByName` finds: the roster, the conflict pairs and the port's. */
export const EXPORTED_FIXTURES: readonly ShellFixture[] = [...SHELL_FIXTURES, ...RING_CONFLICT_FIXTURES, ...PORT_FIXTURES];

export function fixtureByName(name: string): ShellFixture {
  const f = EXPORTED_FIXTURES.find(x => x.name === name);
  if (!f) throw new Error(`no fixture named ${name}`);
  return f;
}

/** Whether Ring `r` stands on storey `n`: `baseStorey <= n < baseStorey + storeys` (spec decision 2). */
const standsOn = (r: FixtureRing, n: number): boolean => r.baseStorey <= n && n < r.baseStorey + r.storeys;

/** The highest storey Ring `r` stands on: its top storey. */
export const topStorey = (r: FixtureRing): number => r.baseStorey + r.storeys - 1;

/**
 * Whether the closed rectangle `r` lies within the union of the closed rectangles `cover`, exactly. Every corner of
 * every rectangle splits the plane into a grid; `r` is covered when every grid line crossing it, every crossing of
 * two, and the middle of every grid cell and grid edge within it, lies in some rectangle of `cover`. Between two
 * consecutive grid lines no rectangle begins or ends, so those points stand for every point of `r`, a rectangle of
 * zero width or depth included.
 */
export function rectWithinUnion(r: Rect, cover: readonly Rect[]): boolean {
  const stops = (lo: number, hi: number, ends: number[]): number[] => {
    const at = sortedUnique([lo, hi, ...ends.filter(v => v > lo && v < hi)]);
    return at.flatMap((v, i) => (i + 1 < at.length ? [v, (v + at[i + 1]) / 2] : [v]));
  };
  const xs = stops(r[0], r[2], cover.flatMap(c => [c[0], c[2]]));
  const ys = stops(r[1], r[3], cover.flatMap(c => [c[1], c[3]]));
  return xs.every(x => ys.every(y => cover.some(c => c[0] <= x && x <= c[2] && c[1] <= y && y <= c[3])));
}

/**
 * Journal decisions 261 and 262: the Rings dropped from the solve as fully internal, by their index in
 * `f.rings`, ascending. A Ring is fully internal when, on every storey of its extent, its footprint lies within the
 * union of the other Rings kept on that storey (`rectWithinUnion`). The Rings are tested one at a time, the last
 * first, each against the Rings still kept, so of two Rings that each lie within the other's union with the rest only
 * the later goes, and of two identical Rings the later goes. A dropped Ring builds nothing, its side settings
 * included; it keeps its index, so every other Ring keeps its own.
 */
export function internalRings(f: ShellFixture): number[] {
  const kept = f.rings.map(() => true);
  for (let i = f.rings.length - 1; i >= 0; i--) {
    const r = f.rings[i];
    let covered = true;
    for (let n = r.baseStorey; covered && n < r.baseStorey + r.storeys; n++) {
      covered = rectWithinUnion(r.rect, f.rings.flatMap((o, j) => (j !== i && kept[j] && standsOn(o, n) ? [o.rect] : [])));
    }
    if (covered) kept[i] = false;
  }
  return kept.flatMap((k, i) => (k ? [] : [i]));
}

/** The Rings the solve keeps, by index: every Ring but the fully internal ones (`internalRings`). */
function keptRings(f: ShellFixture): StoreyRing[] {
  const dropped = new Set(internalRings(f));
  return f.rings.flatMap((ring, index) => (dropped.has(index) ? [] : [{index, ring}]));
}

/** The storey indices a fixture's kept Rings stand on (`internalRings`), lowest first. */
export function storeysOf(f: ShellFixture): number[] {
  const out = new Set<number>();
  for (const {ring: r} of keptRings(f)) for (let s = r.baseStorey; s < r.baseStorey + r.storeys; s++) out.add(s);
  return sortedUnique(out);
}

/** One Ring of a storey, with its index in the fixture's `rings`. */
export interface StoreyRing { index: number; ring: FixtureRing }

/**
 * Spec decision 2: every Ring with `baseStorey <= n < baseStorey + storeys`, with its index, in index order, less the
 * fully internal Rings, which the solve drops (`internalRings`). The index is the author's: a dropped Ring renumbers
 * none of the others.
 */
export function storeyRings(f: ShellFixture, n: number): StoreyRing[] {
  return keptRings(f).filter(({ring}) => standsOn(ring, n));
}

/** Spec decision 2: every Ring rectangle with `baseStorey <= n < baseStorey + storeys`. */
export function storeyRects(f: ShellFixture, n: number): Rect[] {
  return storeyRings(f, n).map(r => r.ring.rect);
}
