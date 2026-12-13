// The WP3 correctness reviewer's robustness inputs (journal decision 101, F36 and F37), restated from its scratchpad
// reproducers `fuzz4.mjs` and `fuzz3.mjs` so the tests own them. Both generators are deterministic.
import {heldRings} from '../src/cover.ts';
import {FixtureRing, RING_SIDES, RingSide, RingSides, STOREY_HEIGHT_CM, ShellFixture, holedFixture, named, ring, topStorey} from '../src/fixture.ts';
import type {Rect} from '../src/roof/model.ts';
import {SeededKey, parseSeededKey, seededKey} from './residue-pins.ts';
import {rosterGenus} from './roster-genus.ts';
import type {ShellExpectation} from './shell-invariants.ts';
import {NamedFixture, shellFixture} from './test-builds.ts';
import {readInput, writeInput} from '../src/wire/input-adapter.ts';
import {WIRE_MAX_PITCH_DEG, WIRE_MIN_PITCH_DEG} from '../src/wire/input-types.ts';

/**
 * The storey height the reviewer's reproducers ran at, in cm. They are kept at it so their measured cases (F36's
 * near-coincident vertices, F37's 26.574 degree apex) still reproduce; the tests also run every case at the
 * fixtures' 250 (journal decision 102).
 */
export const REVIEWER_STOREY_HEIGHT_CM = 300;

/** `fuzz4.mjs`'s pitches: 20 degrees up to 70 in 0.173 degree steps, accumulated as the reproducer does. */
export function sweepPitches(): number[] {
  const out: number[] = [];
  for (let deg = 20; deg < 70; deg += 0.173) out.push(deg);
  return out;
}

/**
 * `fuzz4.mjs`'s case: a `[0, 0, 600, 400]` box with y = 0 (its S side) gabled at `deg`, and with `upper` a 200 x 200
 * storey 1 on its y = 0 wall, hipped at 45 degrees.
 */
export function sweepFixture(deg: number, upper: boolean, storeyHeight: number = REVIEWER_STOREY_HEIGHT_CM): ShellFixture {
  const rings: FixtureRing[] = [ring([0, 0, 600, 400], 0, 1, deg, {S: {form: 'gable'}})];
  if (upper) rings.push(ring([200, 0, 400, 200], 1, 1, 45));
  return shellFixture(`P${deg.toFixed(3)}${upper ? 'u' : ''}`, rings, storeyHeight);
}

/** Every sweep case: each pitch alone and with the upper storey, 580 in all. */
export const sweepFixtures = (storeyHeight: number = REVIEWER_STOREY_HEIGHT_CM): ShellFixture[] =>
  sweepPitches().flatMap(deg => [sweepFixture(deg, false, storeyHeight), sweepFixture(deg, true, storeyHeight)]);

/**
 * `fuzz3.mjs`'s random Ring fixtures, draw for draw: one- and two-storey plans of up to two storey-0 Rings and one
 * storey-1 Ring, gabled on the first Ring's x or y side or hipped, at assorted pitches. Seed 1, 80 fixtures, is the
 * reviewer's run. The reproducer gabled the whole line x = x0 or y = y0; as a Ring form that is the first Ring's W or S
 * side, which wins the whole union wall on its line as Ring 0 (spec decision 3). Every draw is the reproducer's, in its
 * order, so each seed draws the reviewer's layouts.
 */
export function randomFixtures(seed: number, count: number, storeyHeight: number = REVIEWER_STOREY_HEIGHT_CM): ShellFixture[] {
  const rnd = stream(seed);
  const pick = <T>(a: readonly T[]): T => pickFrom(a, rnd);
  const out: ShellFixture[] = [];
  for (let k = 0; k < count; k++) {
    const x0 = 10 * Math.floor(rnd() * 20), y0 = 10 * Math.floor(rnd() * 20);
    const w = 200 + 10 * Math.floor(rnd() * 40), d = 200 + 10 * Math.floor(rnd() * 40);
    const lower: Rect[] = [[x0, y0, x0 + w, y0 + d]];
    if (rnd() < 0.6) {
      const x1 = x0 + 10 * Math.floor(rnd() * (w / 10)), y1 = y0 + 10 * Math.floor(rnd() * (d / 10));
      lower.push([x1, y1, x1 + 100 + 10 * Math.floor(rnd() * 30), y1 + 100 + 10 * Math.floor(rnd() * 30)]);
    }
    const two = rnd() < 0.6;
    let upper: Rect | undefined;
    if (two) {
      const ux = x0 + 10 * Math.floor(rnd() * (w / 10 - 5)), uy = y0 + 10 * Math.floor(rnd() * (d / 10 - 5));
      upper = [ux, uy, ux + 50 + 10 * Math.floor(rnd() * 20), uy + 50 + 10 * Math.floor(rnd() * 20)];
    }
    const sides: RingSides = rnd() < 0.5 ? {W: {form: 'gable'}} : rnd() < 0.5 ? {S: {form: 'gable'}} : {};
    const lowerDeg = pick([22.5, 30, 37, 45, 52.5, 60]);
    const rings: FixtureRing[] = lower.map((r, i) => ring(r, 0, 1, lowerDeg, i === 0 ? sides : {}));
    if (upper) rings.push(ring(upper, 1, 1, pick([30, 45, 55])));
    out.push(shellFixture(`Fuzz${k}`, rings, storeyHeight));
  }
  return out;
}

/** Who may cover a corner of a courtyard's ring of four Rings: the band, the wing, or both. */
const CORNER_OWNERS = ['band', 'wing', 'both'] as const;

/** A corner of a courtyard's ring of four Rings: which of the two Rings meeting there covers it. */
export type CornerOwner = typeof CORNER_OWNERS[number];

/** The pitches the courtyard generator draws, in degrees. */
const COURTYARD_PITCHES: readonly number[] = [30, 37, 45, 52.5];

/**
 * A split Ring's buried shared wall: the world line `axis = at` (`x` for a band split across, `y` for a wing).
 */
export interface SplitWallLine { axis: 'x' | 'y'; at: number }

/** A classic courtyard's name, `Court<k>`. */
export type CourtName = `Court${number}`;
/** A split-band courtyard's name, `SplitCourt<k>`. */
export type SplitCourtName = `SplitCourt${number}`;
/** A U shape's name, `U<k>`. */
export type UName = `U${number}`;

const courtName = (k: number): CourtName => `Court${k}`;
const splitCourtName = (k: number): SplitCourtName => `SplitCourt${k}`;
const uName = (k: number): UName => `U${k}`;

/**
 * One generated courtyard, named `N`, its two wings (the Rings standing on its W and E sides) by identity, and, in
 * split mode, the line its split Ring was cut along.
 */
export interface CourtyardDraw<N extends string = string> { fixture: NamedFixture<N>; wings: [FixtureRing, FixtureRing]; split?: SplitWallLine }

/** Which of the courtyard's four Rings the split mode cuts in two: the S or N band, or the W or E wing. */
const SPLIT_RINGS = ['S', 'N', 'W', 'E'] as const;

/** A deterministic stream of draws in [0, 1), from `fuzz3.mjs`'s linear congruential generator: the tests' one LCG. */
export function stream(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

/** A seeded generator: `count` draws of `seed` at storey height `h`, named by the name type `N`. */
export type SeededGenerator<N extends string> = (seed: number, count: number, h: number) => NamedFixture<N>[];

/** One member of `a`, drawn from the stream `r`: the tests' one pick (journal decision 145, B12). */
export const pickFrom = <T>(a: readonly T[], r: () => number): T => a[Math.floor(r() * a.length)];

/**
 * Journal decisions 115, 132 and 135: random courtyards within the Grammar's caps of 3 storeys and 4 Rings, right
 * angles only, drawn from the full family of four Rings about a hole: an S and an N band, a W and an E wing, and at
 * each corner the band, the wing or both covering it. Wings at full height with the bands between them are included,
 * so layouts in which no whole raw Ring wall crosses the ring from the outer loop to the hole are drawn too (decision
 * 132).
 * - Every Ring stands from storey 0 for 1 to 3 storeys, so the hole runs from the ground to the sky and the genus is 1.
 * - Each side is gabled with probability 0.2, and the Rings come in a random order: the index is the C++ parent model
 *   index, and the lowest wins each union wall.
 * - Pitch (decision 135, F1): half the fixtures keep one pitch for every Ring; in the other half each Ring draws its
 *   own default, and each hipped side is authored a pitch of its own with probability 0.2.
 * Three streams draw independently: the layout (seed `seed`), the corners (seed `seed + 7919`), and the pitches (seed
 * `seed + 15485863`). A fixture whose corners and pitches both fall to the classic draw is the classic layout. A
 * generator of its own, so `randomFixtures`' seeds keep their draws.
 *
 * Split mode (journal decisions 150 and 151) cuts one of the four Rings in two across its depth, at a 50 cm lattice
 * line strictly inside the hole's span, so the buried shared wall crosses the ring from the outer loop to the hole and
 * is collinear with no wall. A fourth stream (seed `seed + 104729`) picks the Ring, the line, the second half's place in
 * the index order and, with mixed pitch, its default. The draw is placed so that the buried shared wall is the shortest
 * segment crossing the ring from the outer loop to the hole: the split Ring's two corners are its own, so no wing or
 * band side runs along a hole wall's line through it, and every other Ring's depth is made deeper than the split
 * Ring's. Every other draw is made as in the classic mode, in the same order.
 *
 * `name` names the k-th draw: `Court<k>` in classic mode, `SplitCourt<k>` in split mode, where every draw is split.
 */
function drawCourtyards<N extends string>(seed: number, count: number, storeyHeight: number, name: (k: number) => N, splitMode = false): CourtyardDraw<N>[] {
  const rnd = stream(seed), frnd = stream(seed + 7919), prnd = stream(seed + 15485863), srnd = stream(seed + 104729);
  const pick = <T>(a: readonly T[], r: () => number = rnd): T => pickFrom(a, r);
  const span = (lo: number, steps: number): number => lo + 50 * Math.floor(rnd() * steps);
  const out: CourtyardDraw<N>[] = [];
  for (let k = 0; k < count; k++) {
    const x0 = 50 * Math.floor(rnd() * 4), y0 = 50 * Math.floor(rnd() * 4);
    let bandS = span(100, 4), bandN = span(100, 4), wingW = span(100, 4), wingE = span(100, 4);
    const holeW = span(100, 6), holeD = span(100, 6);
    // Corners SW, SE, NE, NW. The classic layout gives every corner to the band; otherwise each is drawn.
    const corners: CornerOwner[] = frnd() < 0.5 ? ['band', 'band', 'band', 'band'] : [0, 1, 2, 3].map(() => pick(CORNER_OWNERS, frnd));
    const which = splitMode ? pick(SPLIT_RINGS, srnd) : undefined;
    if (which) {
      const depth = {S: bandS, N: bandN, W: wingW, E: wingE}[which];
      const deeper = (d: number, own: boolean): number => (own || d > depth ? d : depth + 50);
      [bandS, bandN, wingW, wingE] = [deeper(bandS, which === 'S'), deeper(bandN, which === 'N'), deeper(wingW, which === 'W'), deeper(wingE, which === 'E')];
      // The split Ring's own two corners (SW, SE, NE, NW are 0 to 3).
      const own: Record<typeof which, [number, number, CornerOwner]> = {S: [0, 1, 'band'], N: [2, 3, 'band'], W: [3, 0, 'wing'], E: [1, 2, 'wing']};
      const [c0, c1, owner] = own[which];
      corners[c0] = owner;
      corners[c1] = owner;
    }
    const x1 = x0 + wingW + holeW + wingE, y1 = y0 + bandS + holeD + bandN;
    const band = (c: CornerOwner): boolean => c !== 'wing';
    const wing = (c: CornerOwner): boolean => c !== 'band';
    const [sw, se, ne, nw] = corners;
    const rects: Rect[] = [
      [band(sw) ? x0 : x0 + wingW, y0, band(se) ? x1 : x1 - wingE, y0 + bandS],
      [band(nw) ? x0 : x0 + wingW, y1 - bandN, band(ne) ? x1 : x1 - wingE, y1],
      [x0, wing(sw) ? y0 : y0 + bandS, x0 + wingW, wing(nw) ? y1 : y1 - bandN],
      [x1 - wingE, wing(se) ? y0 : y0 + bandS, x1, wing(ne) ? y1 : y1 - bandN],
    ];
    const deg = pick(COURTYARD_PITCHES);
    const mixed = prnd() >= 0.5;
    const rings = rects.map(r => {
      const sides: RingSides = {};
      for (const side of RING_SIDES) if (rnd() < 0.2) sides[side] = {form: 'gable'};
      const own = mixed ? pick(COURTYARD_PITCHES, prnd) : deg;
      if (mixed) for (const side of RING_SIDES) if (!sides[side] && prnd() < 0.2) sides[side] = {form: 'hip', deg: pick(COURTYARD_PITCHES, prnd)};
      return ring(r, 0, 1 + Math.floor(rnd() * 3), own, sides);
    });
    const wings: [FixtureRing, FixtureRing] = [rings[2], rings[3]];
    const toSplit = which ? rings[SPLIT_RINGS.indexOf(which)] : undefined;
    for (let i = rings.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [rings[i], rings[j]] = [rings[j], rings[i]];
    }
    if (!which || !toSplit) {
      out.push({fixture: shellFixture(name(k), rings, storeyHeight), wings});
      continue;
    }
    // The split: a band across at an x, a wing across at a y, strictly inside the hole's span.
    const across = which === 'S' || which === 'N';
    const [lo, hi] = across ? [x0 + wingW, x1 - wingE] : [y0 + bandS, y1 - bandN];
    const at = lo + 50 * (1 + Math.floor(srnd() * ((hi - lo) / 50 - 1)));
    const [rx0, ry0, rx1, ry1] = toSplit.rect;
    const [inner0, inner1]: [RingSide, RingSide] = across ? ['E', 'W'] : ['N', 'S'];
    const half = (rect: Rect, buried: RingSide, deg: number): FixtureRing => {
      const sides: RingSides = {...toSplit.sides};
      delete sides[buried];
      return ring(rect, toSplit.baseStorey, toSplit.storeys, deg, sides);
    };
    const first = half(across ? [rx0, ry0, at, ry1] : [rx0, ry0, rx1, at], inner0, toSplit.defaultDeg);
    const second = half(across ? [at, ry0, rx1, ry1] : [rx0, at, rx1, ry1], inner1, mixed ? pick(COURTYARD_PITCHES, srnd) : toSplit.defaultDeg);
    const split = rings.map(r => (r === toSplit ? first : r));
    split.splice(Math.floor(srnd() * (split.length + 1)), 0, second);
    out.push({fixture: shellFixture(name(k), split, storeyHeight), wings, split: {axis: across ? 'x' : 'y', at}});
  }
  return out;
}

/** Journal decisions 115, 132 and 135: random courtyards from the full Ring family (`drawCourtyards`). */
export const randomCourtyardFixtures = (seed: number, count: number, storeyHeight: number): NamedFixture<CourtName>[] =>
  drawCourtyards(seed, count, storeyHeight, courtName).map(d => d.fixture);

/** A split-band courtyard and the line its split Ring was cut along: its buried shared wall's line. */
export type SplitCourtyard = Pick<CourtyardDraw<SplitCourtName>, 'fixture'> & Required<Pick<CourtyardDraw<SplitCourtName>, 'split'>>;

/**
 * Journal decisions 150 and 151: random courtyards in split mode (`drawCourtyards`), one Ring cut in two so that its
 * buried shared wall, collinear with no wall, is the shortest segment crossing the ring from the outer loop to the hole.
 */
export function randomSplitCourtyards(seed: number, count: number, storeyHeight: number): SplitCourtyard[] {
  return drawCourtyards(seed, count, storeyHeight, splitCourtName, true).flatMap(d => (d.split ? [{fixture: d.fixture, split: d.split}] : []));
}

/** Whether every Ring of `f` stands at one pitch: one default, and no side or run of a pitch of its own. */
export const onePitch = (f: ShellFixture): boolean =>
  f.rings.every(r => r.defaultDeg === f.rings[0].defaultDeg && RING_SIDES.every(s => r.sides?.[s]?.deg === undefined && !(r.sides?.[s]?.runs ?? []).some(x => x.deg !== undefined)));

/** The indices in a split courtyard's `rings` of its two halves: the Rings either side of the split line over one span. */
function splitHalves({fixture, split}: SplitCourtyard): [lo: number, hi: number] {
  const ax = split.axis === 'x' ? 0 : 1;
  const lo = fixture.rings.findIndex(r => r.rect[ax + 2] === split.at);
  const hi = fixture.rings.findIndex(r => r.rect[ax] === split.at && r.rect[1 - ax] === fixture.rings[lo]?.rect[1 - ax] && r.rect[3 - ax] === fixture.rings[lo]?.rect[3 - ax]);
  if (lo < 0 || hi < 0) throw new Error(`${fixture.name}: no two halves meet on ${split.axis} = ${split.at}`);
  return [lo, hi];
}

/**
 * Whether the storey above a split courtyard's top storey wholly holds one of its halves (covered-storey roofs decision
 * 69, BSA.D377): that split turns a slab with a box on it into a column beside a wing, which may roof differently from
 * the slab, so its twin test is exempt.
 */
export function holdsAHalf(d: SplitCourtyard): boolean {
  const {fixture} = d;
  return splitHalves(d).some(i => heldRings(fixture, topStorey(fixture.rings[i])).some(held => held.index === i));
}

/**
 * A split courtyard's unsplit twin (holed roof decision 52): its two halves, the Rings either side of the split line
 * over one span, merged back into one Ring in the first half's place, each keeping the sides it did not bury.
 */
export function unsplitTwin(d: SplitCourtyard): ShellFixture {
  const {fixture, split} = d;
  const [lo, hi] = splitHalves(d);
  const a = fixture.rings[lo], b = fixture.rings[hi];
  const rect: Rect = [Math.min(a.rect[0], b.rect[0]), Math.min(a.rect[1], b.rect[1]), Math.max(a.rect[2], b.rect[2]), Math.max(a.rect[3], b.rect[3])];
  const far: RingSide = split.axis === 'x' ? 'E' : 'N';
  const sides: RingSides = {...a.sides, ...(b.sides?.[far] ? {[far]: b.sides[far]} : {})};
  const merged = ring(rect, a.baseStorey, a.storeys, a.defaultDeg, sides);
  return {...fixture, name: `${fixture.name}~unsplit`, rings: fixture.rings.flatMap((r, i) => (i === lo ? [merged] : i === hi ? [] : [r]))};
}

/** The fixtures of `randomSplitCourtyards`. */
export const randomSplitCourtyardFixtures = (seed: number, count: number, storeyHeight: number): NamedFixture<SplitCourtName>[] =>
  randomSplitCourtyards(seed, count, storeyHeight).map(d => d.fixture);

/** The S band of a 1000 × 1000 courtyard authored as two Rings, and its pitches (`splitBandFixture`). */
export interface SplitBandPitches {
  /** Ring 0's default: the S band's west half, which wins both walls its buried shared wall meets. */
  a: number;
  /** Ring 0's S side (the outer wall at y = 0) and N side (the hole's S wall), when authored. */
  s?: number;
  n?: number;
  /** Every other Ring's default. */
  w: number;
}

/**
 * Journal decision 150's split-band courtyard, the correctness reviewer's (`cfd.mts`): an S band of depth `bandS`
 * authored as two Rings split at x = `split`, wings either side of a hole from x = `holeLo` to `holeHi` up to y = 800,
 * and an N band. The split's buried shared wall, `bandS` long, is the shortest segment crossing the ring from the outer
 * loop to the hole, and collinear with no wall.
 */
export function splitBandFixture(name: string, holeLo: number, holeHi: number, bandS: number, split: number, p: SplitBandPitches): ShellFixture {
  const own: RingSides = {...(p.s !== undefined ? {S: {form: 'hip', deg: p.s}} : {}), ...(p.n !== undefined ? {N: {form: 'hip', deg: p.n}} : {})};
  return {
    name, cellSize: 50, storeyHeight: 250, rings: [
      ring([0, 0, split, bandS], 0, 1, p.a, own), ring([split, 0, 1000, bandS], 0, 1, p.w),
      ring([0, bandS, holeLo, 800], 0, 1, p.w), ring([holeHi, bandS, 1000, 800], 0, 1, p.w),
      ring([0, 800, 1000, 1000], 0, 1, p.w),
    ],
  };
}

/** One split-band layout: the hole's x span, the S band's depth, and the split's x. */
export type SplitBandLayout = readonly [holeLo: number, holeHi: number, bandS: number, split: number];

/** The split-band family's 27 layouts: the reviewer's, its duplicates dropped. */
export const SPLIT_BAND_LAYOUTS: readonly SplitBandLayout[] = [[300, 700], [400, 600], [450, 550], [470, 530], [490, 510]]
  .flatMap(([lo, hi]) => [100, 150, 200].flatMap(bandS => [...new Set([lo + 10, 500])].map((split): SplitBandLayout => [lo, hi, bandS, split])));

/** One split-band layout's name stem. */
export const splitBandName = ([lo, hi, bandS, split]: SplitBandLayout): string => `H${lo}-${hi}B${bandS}S${split}`;

/**
 * F50's second family: each courtyard of `randomCourtyardFixtures` with one wing removed, the E wing for an even index
 * and the W wing for an odd one. The three Rings left have no hole, so the genus is 0, and the class of gables over
 * several storeys is measured apart from the courtyard's own.
 */
export function randomUFixtures(seed: number, count: number, storeyHeight: number): NamedFixture<UName>[] {
  return drawCourtyards(seed, count, storeyHeight, courtName).map(({fixture, wings}, k) => {
    const drop = wings[k % 2 === 1 ? 0 : 1];
    return {...fixture, name: uName(k), rings: fixture.rings.filter(r => r !== drop)};
  });
}

/** The pitch in degrees whose rise over `run` is `rise`. */
export const pitchFor = (rise: number, run: number): number => (Math.atan(rise / run) * 180) / Math.PI;

/** Journal decision 122's δ-nudges, in 1/1024 cm steps: a hair under, at and over each coincidence. */
export const NUDGE_STEPS: readonly number[] = [-3, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 8, 12];

/** A δ-nudge case's name: its coincidence, then its step `k` in 1/1024 cm (`nudgeFixtures`). */
export type NudgeName = `${'Apex' | 'Ridge' | 'ApexEdge' | 'ApexEdgeBelow' | 'RidgeEdge' | 'OverhangApexOnEave'}${number}`;

/**
 * Journal decision 122's δ-nudge sweeps, restated from the combined reviewer's probe C at 250 cm storeys: a 45 degree
 * apex or ridge raised `k / 1024` cm above (or below) the floor of the storey above, under its middle (Apex, Ridge),
 * under its eave (ApexEdge, ApexEdgeBelow, RidgeEdge), and OverhangApexOnEave itself with its apex nudged.
 */
export function nudgeFixtures(): NamedFixture<NudgeName>[] {
  const h = STOREY_HEIGHT_CM_FOR_NUDGES;
  const fx = (name: NudgeName, lower: Rect, upper: Rect, d0: number): NamedFixture<NudgeName> => ({
    name, cellSize: 50, storeyHeight: h, rings: [ring(lower, 0, 1, d0), ring(upper, 1, 1, 45)],
  });
  return NUDGE_STEPS.flatMap(k => {
    const delta = k / 1024;
    return [
      fx(`Apex${k}`, [0, 0, 500, 500], [100, 100, 400, 400], pitchFor(h + delta, 250)),
      fx(`Ridge${k}`, [0, 0, 700, 500], [100, 100, 600, 400], pitchFor(h + delta, 250)),
      fx(`ApexEdge${k}`, [0, 0, 500, 500], [250, 0, 600, 500], pitchFor(h + delta, 250)),
      fx(`ApexEdgeBelow${k}`, [0, 0, 500, 500], [250, 0, 600, 500], pitchFor(h - delta, 250)),
      fx(`RidgeEdge${k}`, [0, 0, 700, 500], [100, 0, 600, 250], pitchFor(h + delta, 250)),
      fx(`OverhangApexOnEave${k}`, [0, 0, 500, 500], [250, 0, 750, 500], pitchFor(h + delta, 250)),
    ];
  });
}

/** The reviewer's probe C ran at 250 cm, where a 45 degree apex 250 cm in rises exactly to the plate above. */
const STOREY_HEIGHT_CM_FOR_NUDGES = 250;

/** Journal decision 108's storey heights: 250 to 300 in 10 cm steps, both ends included. */
export const GRID_STOREY_HEIGHTS_CM: readonly number[] = [250, 260, 270, 280, 290, 300];

/** Journal decision 108's pitches: 20 to 70 degrees in whole degrees. */
export const GRID_PITCHES_DEG: readonly number[] = Array.from({length: 51}, (_, i) => 20 + i);

/**
 * Journal decision 108: the sweep's box as a grid of pitch by storey height, alone and with its upper storey, so a
 * threshold that moves with storey height (ridge against the plate above, apex against eave) is crossed, not sampled
 * at one height. 612 cases.
 */
export const gridFixtures = (): NamedFixture<GridName>[] => GRID_STOREY_HEIGHTS_CM.flatMap(h => GRID_PITCHES_DEG.flatMap(deg =>
  [false, true].map(upper => ({...sweepFixture(deg, upper, h), name: gridName(deg, h, upper)}))));

/** A grid or pitch-end case's name: `G<deg>h<height>`, and `u` with the upper storey. */
export type GridName = `G${number}h${number}${'' | 'u'}`;

/** A grid case's name (journal decision 145, N6). */
export const gridName = (deg: number, storeyHeight: number, upper: boolean): GridName =>
  `G${deg}h${storeyHeight}${upper ? 'u' : ''}`;

/** A pitch-end case: a pitch in degrees, at a storey height in cm. */
export type PitchAtHeight = [deg: number, storeyHeight: number];

/**
 * Journal decision 143, addendum 6: the sweep's box at the wire format's pitch ends. Every whole degree from 5 to 20
 * and from 70 to 75 at every grid storey height, alone and with its upper storey, and the pitches the 0.173 and finer
 * scans found failing below 7 degrees, at the heights they were found at.
 */
export function pitchEndFixtures(): NamedFixture<GridName>[] {
  const whole = [...Array.from({length: 16}, (_, i) => 5 + i), ...Array.from({length: 6}, (_, i) => 70 + i)];
  const cases: PitchAtHeight[] = whole.flatMap(deg => GRID_STOREY_HEIGHTS_CM.map((h): PitchAtHeight => [deg, h]));
  for (const deg of [5.86, 5.865, 5.87, 6.015, 6.02]) for (const h of [250, 300]) cases.push([deg, h]);
  for (const deg of [6.15, 6.27, 6.38, 6.48, 6.57, 6.66, 6.9]) cases.push([deg, 250]);
  return cases.flatMap(([deg, h]) => [false, true].map(upper => ({...sweepFixture(deg, upper, h), name: gridName(deg, h, upper)})));
}

/** One random fixture of a seed's run, named for its seed so two seeds' `Fuzz<k>` never collide. */
export function seededFixture(seed: number, index: number, storeyHeight: number = REVIEWER_STOREY_HEIGHT_CM): ShellFixture {
  const f = randomFixtures(seed, index + 1, storeyHeight)[index];
  return {...f, name: `Seed${seed}Fuzz${index}`};
}

/**
 * Journal decision 110, C1, made by hand: an L-shaped storey 0, `[0,0,300,300]` and `[0,300,600,600]`, with its reflex
 * corner at (300, 300), and a storey 1 `[100,100,450,300]` whose y = 300 wall is flush with the second wing's and runs
 * over the corner. The air under the overhang and the air over the lower roof meet along the overhang's foot, from
 * the corner to (450, 300), at plate height: the union writes the corner as two coincident vertices and that segment
 * as two coincident edges. Every Ring is on the 50 cm lattice, and both storeys are 45 degree hips.
 */
export function flushOverReflexFixture(storeyHeight: number = REVIEWER_STOREY_HEIGHT_CM): ShellFixture {
  return {
    name: 'FlushOverReflex', cellSize: 50, storeyHeight,
    rings: [ring([0, 0, 300, 300], 0, 1, 45), ring([0, 300, 600, 600], 0, 1, 45), ring([100, 100, 450, 300], 1, 1, 45)],
  };
}

/** A random fixture by its seed and its index in that seed's run (`seededFixture`). */
export type SeedIndex = readonly [seed: number, index: number];

/** Journal decision 110: the named regression fixtures, each the seed and index the WP3 correctness reviewer found. */
export const PINCH_SEEDS: readonly SeedIndex[] = [[2, 109], [3, 3]];
export const CAP_CHAIN_SEED: SeedIndex = [4, 134];

/**
 * Journal decisions 146 and 148, F3: the pitches the widened sweep pairs, content's 22.5, 30 and 45, the fixtures' 60,
 * and the wire's two bounds.
 */
export const SWEEP_PAIR_PITCHES: readonly number[] = [WIRE_MIN_PITCH_DEG, 22.5, 30, 45, 60, WIRE_MAX_PITCH_DEG];

/** How a pitch pair is laid on a fixture: by Ring (even index the first pitch, odd the second), or by side axis. */
export type PitchMix = 'ring' | 'side';

/** A pitch pair's laying: how it is laid, and the pitch it gives each side. */
export type PitchLaying = [mix: PitchMix, pitchOf: PitchOf];

/**
 * A widened-sweep case's name, exactly as `rosterPitchCases` emits it (journal decision 160, N4): `<fixture>@<deg>`, or
 * `<fixture>@<p>/<q>` with `r` (laid by Ring) or `s` (by side axis).
 */
export type RosterPitchName = `${string}@${number}` | `${string}@${number}/${number}${'r' | 's'}`;

/** One widened-sweep case: a roster fixture with every Pitched side set, as the wire carries it. */
export interface RosterPitchCase { name: RosterPitchName; roster: string; fixture: ShellFixture }

/** What a widened-sweep case is held to: its roster fixture's measured genus, and no Cheek face. */
export const rosterPitchWant = (c: Pick<RosterPitchCase, 'roster'>): ShellExpectation => ({genus: rosterGenus(c.roster), cheeks: 0});

/** A pitch per side: Ring `ring`'s side `slot` (0 to 3, S, E, N, W as `writeInput` writes them). */
export type PitchOf = (ring: number, slot: number) => number;

/**
 * A roster fixture through the wire with every roof side, Pitched and GableEnd, at a pitch: `pitchOf(ring, slot)` gives
 * each side its pitch. A gable's pitch is geometry and the wire carries it (decision 153), so the sweep sets it too.
 */
function throughWireAt(f: ShellFixture, name: string, pitchOf: PitchOf): ShellFixture {
  const wire = writeInput(f);
  wire.rings.forEach((r, i) => r.sides.forEach((s, j) => { for (const run of s.runs) if (run.form === 'Pitched' || run.form === 'GableEnd') run.pitchDegrees = pitchOf(i, j); }));
  const read = readInput(JSON.parse(JSON.stringify(wire)), name);
  if (!read.ok) throw new Error(`${name} refused: ${read.errors.join('; ')}`);
  return read.fixture;
}

/**
 * Journal decisions 146 and 148, F3: every roster fixture (`SHELL_FIXTURES`) over the wire's whole pitch range, every
 * Pitched side at each whole degree from 7 to 75 and at 22.5, and at every ordered pair of `SWEEP_PAIR_PITCHES` laid by
 * Ring and by side axis. Named `<fixture>@<deg>`, `<fixture>@<p>/<q>r` (by Ring) and `<fixture>@<p>/<q>s` (by side).
 */
export function rosterPitchCases(fixtures: readonly ShellFixture[]): RosterPitchCase[] {
  const uniform = [...Array.from({length: WIRE_MAX_PITCH_DEG - WIRE_MIN_PITCH_DEG + 1}, (_, i) => WIRE_MIN_PITCH_DEG + i), 22.5].sort((a, b) => a - b);
  return fixtures.flatMap(f => {
    const out: RosterPitchCase[] = uniform.map(d => {
      const name: RosterPitchName = `${f.name}@${d}`;
      return {name, roster: f.name, fixture: throughWireAt(f, name, () => d)};
    });
    for (const p of SWEEP_PAIR_PITCHES) for (const q of SWEEP_PAIR_PITCHES) {
      if (p === q) continue;
      const mixes: PitchLaying[] = [['ring', ring => (ring % 2 ? q : p)], ['side', (_, slot) => (slot % 2 ? q : p)]];
      for (const [mix, pitchOf] of mixes) {
        const name: RosterPitchName = `${f.name}@${p}/${q}${mix === 'ring' ? 'r' : 's'}`;
        out.push({name, roster: f.name, fixture: throughWireAt(f, name, pitchOf)});
      }
    }
    return out;
  });
}

// ---- The named enrolled layouts (each its test's, and the golden set's) ------------------------------------------

/**
 * Journal decision 132: wings at full depth with the bands between them, so no whole raw wall crosses the ring from the
 * outer loop to the hole, but a segment of each band's inner side does.
 */
export const FULL_WINGS_PROBE: ShellFixture = shellFixture('FullWingsProbe',
  ([[0, 0, 1000, 300], [0, 700, 1000, 1000], [0, 0, 300, 1000], [700, 0, 1000, 1000]] as Rect[]).map(r => ring(r, 0, 1, 30)));

/**
 * WP3.6's finding, named by holed roof decision 47: a courtyard whose hole stands off its centre, the layout of the
 * retired residue class `algorithm-B cut-piece overshoot`. Roofed by its outline and its hole, it builds clean
 * (holed roof decision 48).
 */
export const OFF_CENTRE_COURTYARD: ShellFixture = shellFixture('OffCentreCourtyard',
  ([[0, 250, 250, 600], [0, 600, 650, 850], [400, 250, 650, 600], [0, 150, 650, 250]] as Rect[]).map(r => ring(r, 0, 1, 30)));

/**
 * Journal decision 245: `s1/Court29` reduced, Rings dropped and then side forms. Ring 3's S side is a covered rise
 * (journal decision 243, rule 3) over x [650, 900] on y = 150, the line of the hole's S wall (named so by holed roof
 * decision 47). It builds clean with no tuck (holed roof decision 48).
 */
export const COVERED_RISE_ON_HOLE_LINE: ShellFixture = shellFixture('CoveredRiseOnHoleLine', [
  ring([100, 0, 900, 150], 0, 2, 30, {E: {form: 'gable'}}), ring([100, 150, 300, 450], 0, 1, 52.5, {E: {form: 'gable'}}),
  ring([100, 450, 900, 650], 0, 2, 52.5), ring([650, 150, 900, 450], 0, 2, 45, {S: {form: 'gable'}, W: {form: 'gable'}}),
]);

/**
 * Journal decision 245: `s13/Court21` reduced as `COVERED_RISE_ON_HOLE_LINE` is. The gabled S sides of Rings 2 and 3, each
 * wholly on Ring 0's N side, are covered rises (journal decision 243, rule 3), the layout of the Cell-laying class "two
 * Cells run the same way along one NetEdge" (journal F64, F74). It builds clean with no tuck (holed roof decision 48).
 */
export const COVERED_RISE_CELL_CLASH: ShellFixture = shellFixture('CoveredRiseCellClash', [
  ring([100, 0, 600, 250], 0, 2, 30, {S: {form: 'gable'}}), ring([100, 400, 600, 600], 0, 3, 30),
  ring([100, 250, 300, 400], 0, 3, 30, {S: {form: 'gable'}}), ring([450, 250, 600, 400], 0, 2, 30, {S: {form: 'gable'}}),
]);

/**
 * Journal decision 272 (WP-C3), on BSA.F87: inputs whose union leaves a tuck. Each has a lower storey's gable on a wall
 * line, back to back with a taller Ring's wall on the storey above, the taller Ring ending inside the gable's span.
 * `span` is the x extent the oracle mirrors them in (BSA.F87 measured each mirror built with no tuck).
 */
export interface TuckCase { fixture: ShellFixture; span: number }

const tuckGable = {S: {form: 'gable' as const}};

/** BSA.F87's smallest input: two Rings, a whole-line gable end. */
const tuckA = (h: number): TuckCase => ({span: 350, fixture: shellFixture(`TuckGableEnd${h}`, [
  ring([0, 0, 200, 50], 0, 3, 30, tuckGable), ring([0, 50, 350, 150], 0, 1, 30, tuckGable),
], h)});

/** `s13h250/SplitCourt38` reduced (BSA.F87): a two-pitch rise's gable; `tower` and `low` vary it into the silent cases. */
const tuckB = (name: string, low: [number, number, number, number], lowDeg: number, tower: [number, number, number, number], towerDeg: number, span: number): TuckCase => ({span, fixture: shellFixture(name, [
  ring(low, 0, 2, lowDeg, tuckGable), ring([0, 100, 50, 150], 0, 2, 45, tuckGable), ring(tower, 0, 3, towerDeg),
])});

/** `s6h263/U8` reduced (BSA.F87): a whole-line gable end at 45 degrees. */
const tuckC = (h: number): TuckCase => ({span: 300, fixture: shellFixture(`TuckSteepGableEnd${h}`, [
  ring([0, 0, 200, 50], 0, 3, 30, tuckGable), ring([0, 50, 300, 100], 0, 1, 45, tuckGable),
], h)});

/**
 * The tuck inputs that threw one of the two Cell-laying errors when the tuck was not labelled Tuck (BSA.F87, journal
 * decision 272), and their storey heights.
 */
export const THROWING_TUCK_CASES: readonly TuckCase[] = [
  tuckA(250), tuckA(263), tuckA(300),
  tuckB('TuckRiseGable', [50, 100, 300, 250], 30, [100, 0, 250, 100], 30, 300),
  tuckC(250), tuckC(263), tuckC(300),
];

/**
 * BSA.F87's smallest input on a holed island (ISSUE-building-shell-all-gable-courtyard-tuck.md): `TuckGableEnd`'s two
 * Rings, the band the S band of a courtyard whose wings and N band stand one storey, the hole x 100 to 250, y 150 to 350.
 * Storey 0 is one island with one hole, so the genus is 1. Measured: its tuck is `TuckGableEnd`'s, the same outline at
 * every height, and its x-mirror builds with no tuck.
 */
const tuckCourtyard = (h: number): TuckCase => ({span: 350, fixture: shellFixture(`TuckGableEndCourtyard${h}`, [
  ring([0, 0, 200, 50], 0, 3, 30, tuckGable), ring([0, 50, 350, 150], 0, 1, 30, tuckGable),
  ring([0, 150, 100, 350], 0, 1, 30), ring([250, 150, 350, 350], 0, 1, 30), ring([0, 350, 350, 450], 0, 1, 30),
], h)});

/** The tuck inputs on a holed island, and their storey heights. */
export const HOLED_TUCK_CASES: readonly TuckCase[] = [tuckCourtyard(250), tuckCourtyard(263), tuckCourtyard(300)];

/** The draws per seed the robustness tests measure the seeded generators' pins over, and the golden set takes its seeded cases from. */
export const DRAWS_PER_SEED = 40;

/**
 * `U8Seed6h300`, the golden fixture whose union still leaves a tuck after the covered-storey roofs spec (BSA.F126,
 * BSA.D378): the labelling control, since none of the `Tuck*` reproducers tucks now. Asserting that it tucks would be a
 * test that is green because it asserts a defect, so its tests assert only what the labelling does with whatever tuck it
 * leaves.
 */
export const U8_SEED_6_H300: ShellFixture = named(randomUFixtures(6, DRAWS_PER_SEED, 300), 'U8', `randomUFixtures(6, ${DRAWS_PER_SEED}, 300)`);

/**
 * BSA.F87's silent variants of `TuckRiseGable`: each builds with Unclassified Edges when the tuck
 * is not labelled Tuck (journal decision 272).
 */
export const SILENT_TUCK_CASES: readonly TuckCase[] = [
  tuckB('TuckRiseGableNarrowTower', [50, 100, 300, 250], 30, [150, 0, 200, 100], 30, 300),
  tuckB('TuckRiseGableSteepTower', [50, 100, 300, 250], 30, [100, 0, 250, 100], 45, 300),
  tuckB('TuckRiseGable37', [50, 100, 300, 250], 37, [100, 0, 250, 100], 30, 300),
  tuckB('TuckRiseGableShortLow', [50, 100, 250, 250], 30, [100, 0, 250, 100], 30, 250),
];

/** Journal decision 135, F2: WP3.6's two cleanMesh refusals under floor-standing holed hip solids, stated literally. */
export const F2_COURTYARDS: readonly ShellFixture[] = [
  shellFixture('s1h300/Court5', [
    ring([300, 200, 500, 550], 0, 1, 37), ring([50, 550, 500, 650], 0, 1, 37),
    ring([50, 50, 500, 200], 0, 3, 37, {E: {form: 'gable'}, N: {form: 'gable'}, W: {form: 'gable'}}), ring([50, 200, 200, 550], 0, 2, 37),
  ], 300),
  shellFixture('s1h250/Court16', [
    ring([100, 450, 650, 550], 0, 3, 30, {N: {form: 'gable'}, W: {form: 'gable'}}), ring([500, 200, 650, 450], 0, 1, 30, {S: {form: 'gable'}, W: {form: 'gable'}}),
    ring([100, 100, 650, 200], 0, 2, 30, {W: {form: 'gable'}}), ring([100, 200, 300, 450], 0, 2, 30, {E: {form: 'gable'}}),
  ], 250),
];

/**
 * Journal decision 140, F5: storey 1's U stands on storey 0 by its wings, and its band touches storey 0 only along
 * storey 0's north eave, y = 400 at z = 250.
 */
export const UPPER_U_EDGE_CONTACT: ShellFixture = shellFixture('UpperUJoinedByEdgeContact',
  [ring([0, 0, 1000, 400], 0, 1, 45), ring([0, 0, 200, 400], 1, 1, 45), ring([800, 0, 1000, 400], 1, 1, 45), ring([0, 400, 1000, 600], 1, 1, 45)]);

/** A contested-jut courtyard's name (`courtyardJutFixtures`): the design, and its swap. */
export type CourtyardJutName = 'CourtyardJut' | 'CourtyardJutSwapped';

/**
 * Journal decision 175 and F55: a courtyard whose W wing juts out to x = -200, hipped at 45 degrees, with a second Ring,
 * `[-200,300,0,700]`, hipped at 45 but at 30 on its S side, lying inside the jutting wing and contesting the jut's S
 * wall, y = 300 over x -200 to 0. That wall is in line with the hole's S wall, y = 300 over x 300 to 700, at 30.
 * - `CourtyardJut`: the jutting wing comes first in the index order.
 * - `CourtyardJutSwapped`: the 30 degree Ring comes first, so it would win the jut's S wall.
 * Each drops the inner Ring as fully internal (journal decisions 260 and 261), its 30 degree side with it, so the two
 * are one building, the jut's index apart, and each keeps every invariant (`internal-rings.test.ts`).
 */
export function courtyardJutFixtures(): NamedFixture<CourtyardJutName>[] {
  const bandS = ring([0, 0, 1000, 300], 0, 1, 30);
  const jut45 = ring([-200, 300, 300, 700], 0, 1, 45);
  const jut30S = ring([-200, 300, 0, 700], 0, 1, 45, {S: {form: 'hip', deg: 30}});
  const rest = [ring([0, 700, 1000, 1000], 0, 1, 30), ring([700, 300, 1000, 700], 0, 1, 30)];
  return [
    shellFixture('CourtyardJut', [bandS, jut45, jut30S, ...rest]),
    shellFixture('CourtyardJutSwapped', [bandS, jut30S, jut45, ...rest]),
  ];
}

/**
 * Journal findings 88 and 89: the courtyard of `COURTYARD_RECTS` with its W wing jutting `jut` cm out past the bands,
 * so the wing's S wall runs on in line with the hole's S wall, y = 300: S band, W wing, N band, E wing.
 */
export const jutWingRects = (jut: number): Rect[] => [[0, 0, 1000, 300], [-jut, 300, 300, 700], [0, 700, 1000, 1000], [700, 300, 1000, 700]];

/** `jutWingRects(jut)` with every side hipped at `deg`, each Ring standing its own number of `storeys` from storey 0. */
export const jutWingFixture = <N extends string>(name: N, jut: number, deg = 30, storeys: readonly number[] = [1, 1, 1, 1]): NamedFixture<N> =>
  shellFixture(name, jutWingRects(jut).map((r, i) => ring(r, 0, storeys[i], deg)));

/**
 * Journal finding 88: the user's input, the wing jutting 250 cm, every side hipped at 30 degrees, one storey of 250 cm.
 * The wing's S wall runs on in line with the hole's S wall at the corner (0, 300), where a roof built through a
 * courtyard cut stands a Gable and a Cheek on x = 0 (journal finding 89); roofed by its outline and its hole, it stands
 * neither (holed roof decision 39).
 */
export const COURTYARD_JUT_WING: ShellFixture = holedFixture('CourtyardJutWing');

/** `COURTYARD_JUT_WING` is `jutWingFixture`'s layout at a 250 cm jut, the holed fixture moved out of the tests (holed roof decision 39). */
export const COURTYARD_JUT_WING_AS_DRAWN = jutWingFixture('CourtyardJutWing', 250);

/** Journal decision 150, F6: a near-touching island k/1024 cm beyond x = 500, its corners aligned or offset. */
export type GapKind = 'Aligned' | 'Offset';

/** A near-touching pair's name: its kind and its gap in 1/1024 cm, the key its pin table reads (journal decision 160, B1). */
export type GapName = `Gap${GapKind}${number}`;

export const gapFixture = (kind: GapKind, k: number): NamedFixture<GapName> => {
  const [y0, y1] = kind === 'Aligned' ? [0, 400] : [100, 300];
  return shellFixture(`Gap${kind}${k}`, [ring([0, 0, 500, 400], 0, 1, 45), ring([500 + k / 1024, y0, 1000, y1], 0, 1, 45)]);
};

/**
 * The correctness reviewer's hip-touch probes (journal decision 96, F1 and F2): storey 1 stands on storey 0's 45 degree hip
 * with one corner on the hip line x = y, at (70, 70) off the lattice and at (100, 100) on it.
 */
const hipTouch = <N extends string>(name: N, upper: Rect): NamedFixture<N> =>
  shellFixture(name, [ring([0, 0, 600, 600], 0, 1, 45), ring(upper, 1, 1, 45)]);
export const HIP_TOUCH_OFF = hipTouch('HipTouchOffLattice', [30, 70, 70, 170]);
export const HIP_TOUCH_ON = hipTouch('HipTouchOnLattice', [50, 100, 100, 200]);

// ---- The cricket sweep's layouts (covered-storey roofs decision 35, BSA.D431) -----------------------------------------------

/** The sweeps whose layouts `CRICKET_SWEEP_CASES` names: each is a generator or a list of `robustness.test.ts`. */
export const CRICKET_GROUPS = ['sweep', 'grid', 'random', 'courtyard', 'splitband', 'ushape', 'nudge', 'pitchend', 'rosterpitch', 'regress'] as const;
export type CricketGroup = typeof CRICKET_GROUPS[number];

/** The groups whose layouts a seeded generator draws, so a layout's name there is `seededKey`'s. */
export type DrawnGroup = Extract<CricketGroup, 'random' | 'courtyard' | 'splitband' | 'ushape'>;

/** The drawn groups with a pin table, whose pinned cases the tests build by their key (`seededCase`). */
export type SeededGroup = Exclude<DrawnGroup, 'random'>;

/** A layout's key in `CRICKET_SWEEP_CASES`: its group, then its name there. */
export type CricketKey = `${CricketGroup}|${string}`;

export const cricketCaseKey = (group: CricketGroup, name: string): CricketKey => `${group}|${name}`;

/** The key of a layout the seeded generator of `group` drew at `seed`, named as its pin is: `s<seed>h<height>/<name>`. */
export const drawnCricketKey = (group: DrawnGroup, seed: number, f: ShellFixture): CricketKey => cricketCaseKey(group, seededKey(seed, f.storeyHeight, f.name));

/** The key of any other layout, from its fixture alone: a sweep layout by the storey height it ran at, a regression case by its name and height, the rest by name. */
export function cricketKey(group: Exclude<CricketGroup, DrawnGroup>, f: ShellFixture): CricketKey {
  switch (group) {
    case 'sweep': return cricketCaseKey(group, `h${f.storeyHeight}/${f.name}`);
    case 'regress': return cricketCaseKey(group, `${f.name} h${f.storeyHeight}`);
    case 'grid':
    case 'nudge':
    case 'pitchend':
    case 'rosterpitch': return cricketCaseKey(group, f.name);
  }
}

/** The parts of a layout's key in `CRICKET_SWEEP_CASES`. */
export interface CricketKeyParts { group: CricketGroup; name: string }

/** A key's group and its name there: the inverse of `cricketCaseKey`, a throw naming the key where no group owns it. */
export function parseCricketKey(key: string): CricketKeyParts {
  const group = CRICKET_GROUPS.find(g => key.startsWith(`${g}|`));
  if (!group) throw new Error(`the key ${key} names no group`);
  return {group, name: key.slice(group.length + 1)};
}

/** The parts of a sweep layout's name. */
export interface SweepNameParts { height: number; name: string }

/** A sweep layout's name read back: the inverse of `cricketKey('sweep', ...)`, `h<storey height>/<fixture name>`. */
export function parseSweepName(name: string): SweepNameParts {
  const m = /^h(\d+)\/(.+)$/.exec(name);
  if (!m) throw new Error(`a sweep layout ${name} names no storey height and case`);
  return {height: Number(m[1]), name: m[2]};
}

/** A random fixture's name, `Fuzz<k>`. */
export type FuzzName = `Fuzz${number}`;

/** Each group's names in `CRICKET_SWEEP_NAMES`, as its generator or list emits them. */
export interface CricketNames {
  random: SeededKey<FuzzName>;
  courtyard: SeededKey<CourtName>;
  splitband: SeededKey<SplitCourtName>;
  ushape: SeededKey<UName>;
  nudge: NudgeName;
  pitchend: GridName;
  rosterpitch: RosterPitchName;
  regress: `${string} h${number}`;
}

/**
 * Decision 35: per group, the layouts whose cricket-free shell holds an inverse ridge, that is, a trough. Each was measured on the shell of its
 * first union, which no placement of crickets changes. The pitch sweep and the grid are stated by `TROUGH_BAND_KEYS` instead. `robustness.test.ts` asserts
 * every entry and every absence, and regenerates the table (`SHELL_CRICKET_TABLE`).
 */
const CRICKET_SWEEP_NAMES: {readonly [G in keyof CricketNames]: readonly CricketNames[G][]} = {
  random: [
    's1h250/Fuzz0', 's1h250/Fuzz1', 's1h250/Fuzz4', 's1h250/Fuzz5', 's1h250/Fuzz7', 's1h250/Fuzz9', 's1h250/Fuzz10', 's1h250/Fuzz11', 's1h250/Fuzz16',
    's1h250/Fuzz17', 's1h250/Fuzz18', 's1h250/Fuzz21', 's1h250/Fuzz22', 's1h250/Fuzz26', 's1h250/Fuzz27', 's1h250/Fuzz30', 's1h250/Fuzz32',
    's1h250/Fuzz33', 's1h250/Fuzz34', 's1h250/Fuzz35', 's1h250/Fuzz36', 's1h250/Fuzz40', 's1h250/Fuzz43', 's1h250/Fuzz44', 's1h250/Fuzz45',
    's1h250/Fuzz47', 's1h250/Fuzz48', 's1h250/Fuzz50', 's1h250/Fuzz51', 's1h250/Fuzz52', 's1h250/Fuzz54', 's1h250/Fuzz57', 's1h250/Fuzz61',
    's1h250/Fuzz62', 's1h250/Fuzz67', 's1h250/Fuzz68', 's1h250/Fuzz69', 's1h250/Fuzz73', 's1h250/Fuzz75', 's1h250/Fuzz78', 's1h250/Fuzz79',
    's1h250/Fuzz80', 's1h250/Fuzz81', 's1h250/Fuzz82', 's1h250/Fuzz84', 's1h250/Fuzz85', 's1h250/Fuzz86', 's1h250/Fuzz88', 's1h250/Fuzz92',
    's1h250/Fuzz93', 's1h250/Fuzz94', 's1h250/Fuzz95', 's1h250/Fuzz100', 's1h250/Fuzz101', 's1h250/Fuzz102', 's1h250/Fuzz104', 's1h250/Fuzz107',
    's1h250/Fuzz109', 's1h250/Fuzz111', 's1h250/Fuzz112', 's1h250/Fuzz113', 's1h250/Fuzz115', 's1h250/Fuzz117', 's1h250/Fuzz118', 's1h250/Fuzz123',
    's1h250/Fuzz124', 's1h250/Fuzz128', 's1h250/Fuzz131', 's1h250/Fuzz132', 's1h250/Fuzz135', 's1h300/Fuzz0', 's1h300/Fuzz1', 's1h300/Fuzz4',
    's1h300/Fuzz5', 's1h300/Fuzz7', 's1h300/Fuzz9', 's1h300/Fuzz10', 's1h300/Fuzz11', 's1h300/Fuzz16', 's1h300/Fuzz17', 's1h300/Fuzz18',
    's1h300/Fuzz21', 's1h300/Fuzz22', 's1h300/Fuzz26', 's1h300/Fuzz27', 's1h300/Fuzz30', 's1h300/Fuzz32', 's1h300/Fuzz33', 's1h300/Fuzz34',
    's1h300/Fuzz35', 's1h300/Fuzz36', 's1h300/Fuzz40', 's1h300/Fuzz43', 's1h300/Fuzz44', 's1h300/Fuzz45', 's1h300/Fuzz47', 's1h300/Fuzz48',
    's1h300/Fuzz50', 's1h300/Fuzz51', 's1h300/Fuzz52', 's1h300/Fuzz54', 's1h300/Fuzz57', 's1h300/Fuzz61', 's1h300/Fuzz62', 's1h300/Fuzz67',
    's1h300/Fuzz68', 's1h300/Fuzz69', 's1h300/Fuzz73', 's1h300/Fuzz75', 's1h300/Fuzz78', 's1h300/Fuzz79', 's1h300/Fuzz80', 's1h300/Fuzz81',
    's1h300/Fuzz82', 's1h300/Fuzz84', 's1h300/Fuzz86', 's1h300/Fuzz88', 's1h300/Fuzz92', 's1h300/Fuzz93', 's1h300/Fuzz94', 's1h300/Fuzz95',
    's1h300/Fuzz100', 's1h300/Fuzz101', 's1h300/Fuzz102', 's1h300/Fuzz104', 's1h300/Fuzz107', 's1h300/Fuzz109', 's1h300/Fuzz111', 's1h300/Fuzz112',
    's1h300/Fuzz113', 's1h300/Fuzz115', 's1h300/Fuzz117', 's1h300/Fuzz118', 's1h300/Fuzz123', 's1h300/Fuzz124', 's1h300/Fuzz128', 's1h300/Fuzz132',
    's1h300/Fuzz135', 's2h250/Fuzz5', 's2h250/Fuzz7', 's2h250/Fuzz8', 's2h250/Fuzz11', 's2h250/Fuzz15', 's2h250/Fuzz16', 's2h250/Fuzz17',
    's2h250/Fuzz20', 's2h250/Fuzz22', 's2h250/Fuzz23', 's2h250/Fuzz24', 's2h250/Fuzz27', 's2h250/Fuzz29', 's2h250/Fuzz31', 's2h250/Fuzz33',
    's2h250/Fuzz35', 's2h250/Fuzz38', 's2h250/Fuzz39', 's2h250/Fuzz41', 's2h250/Fuzz44', 's2h250/Fuzz49', 's2h250/Fuzz50', 's2h250/Fuzz52',
    's2h250/Fuzz66', 's2h250/Fuzz67', 's2h250/Fuzz68', 's2h250/Fuzz70', 's2h250/Fuzz71', 's2h250/Fuzz75', 's2h250/Fuzz76', 's2h250/Fuzz79',
    's2h250/Fuzz80', 's2h250/Fuzz81', 's2h250/Fuzz83', 's2h250/Fuzz85', 's2h250/Fuzz87', 's2h250/Fuzz90', 's2h250/Fuzz91', 's2h250/Fuzz95',
    's2h250/Fuzz96', 's2h250/Fuzz97', 's2h250/Fuzz98', 's2h250/Fuzz101', 's2h250/Fuzz103', 's2h250/Fuzz105', 's2h250/Fuzz107', 's2h250/Fuzz109',
    's2h250/Fuzz110', 's2h250/Fuzz111', 's2h250/Fuzz115', 's2h250/Fuzz117', 's2h250/Fuzz118', 's2h250/Fuzz119', 's2h250/Fuzz120', 's2h250/Fuzz121',
    's2h250/Fuzz124', 's2h250/Fuzz126', 's2h250/Fuzz127', 's2h250/Fuzz129', 's2h250/Fuzz130', 's2h250/Fuzz133', 's2h250/Fuzz134', 's2h250/Fuzz136',
    's2h250/Fuzz137', 's2h250/Fuzz138', 's2h250/Fuzz139', 's2h300/Fuzz5', 's2h300/Fuzz7', 's2h300/Fuzz8', 's2h300/Fuzz11', 's2h300/Fuzz15',
    's2h300/Fuzz16', 's2h300/Fuzz17', 's2h300/Fuzz20', 's2h300/Fuzz22', 's2h300/Fuzz23', 's2h300/Fuzz24', 's2h300/Fuzz27', 's2h300/Fuzz29',
    's2h300/Fuzz31', 's2h300/Fuzz33', 's2h300/Fuzz35', 's2h300/Fuzz38', 's2h300/Fuzz39', 's2h300/Fuzz41', 's2h300/Fuzz44', 's2h300/Fuzz49',
    's2h300/Fuzz50', 's2h300/Fuzz52', 's2h300/Fuzz66', 's2h300/Fuzz67', 's2h300/Fuzz68', 's2h300/Fuzz70', 's2h300/Fuzz71', 's2h300/Fuzz75',
    's2h300/Fuzz76', 's2h300/Fuzz79', 's2h300/Fuzz80', 's2h300/Fuzz81', 's2h300/Fuzz83', 's2h300/Fuzz85', 's2h300/Fuzz87', 's2h300/Fuzz90',
    's2h300/Fuzz91', 's2h300/Fuzz95', 's2h300/Fuzz96', 's2h300/Fuzz97', 's2h300/Fuzz98', 's2h300/Fuzz101', 's2h300/Fuzz103', 's2h300/Fuzz105',
    's2h300/Fuzz107', 's2h300/Fuzz109', 's2h300/Fuzz110', 's2h300/Fuzz111', 's2h300/Fuzz115', 's2h300/Fuzz117', 's2h300/Fuzz118', 's2h300/Fuzz119',
    's2h300/Fuzz120', 's2h300/Fuzz121', 's2h300/Fuzz124', 's2h300/Fuzz126', 's2h300/Fuzz127', 's2h300/Fuzz129', 's2h300/Fuzz130', 's2h300/Fuzz133',
    's2h300/Fuzz134', 's2h300/Fuzz136', 's2h300/Fuzz137', 's2h300/Fuzz138', 's2h300/Fuzz139', 's3h250/Fuzz0', 's3h250/Fuzz1', 's3h250/Fuzz2',
    's3h250/Fuzz3', 's3h250/Fuzz5', 's3h250/Fuzz7', 's3h250/Fuzz8', 's3h250/Fuzz10', 's3h250/Fuzz11', 's3h250/Fuzz12', 's3h250/Fuzz14',
    's3h250/Fuzz15', 's3h250/Fuzz16', 's3h250/Fuzz23', 's3h250/Fuzz24', 's3h250/Fuzz26', 's3h250/Fuzz27', 's3h250/Fuzz29', 's3h250/Fuzz30',
    's3h250/Fuzz31', 's3h250/Fuzz34', 's3h250/Fuzz36', 's3h250/Fuzz39', 's3h250/Fuzz42', 's3h250/Fuzz43', 's3h250/Fuzz44', 's3h250/Fuzz48',
    's3h250/Fuzz49', 's3h250/Fuzz51', 's3h250/Fuzz52', 's3h250/Fuzz54', 's3h250/Fuzz56', 's3h250/Fuzz57', 's3h250/Fuzz59', 's3h250/Fuzz61',
    's3h250/Fuzz65', 's3h250/Fuzz67', 's3h250/Fuzz68', 's3h250/Fuzz69', 's3h250/Fuzz71', 's3h250/Fuzz73', 's3h250/Fuzz78', 's3h250/Fuzz79',
    's3h250/Fuzz82', 's3h250/Fuzz85', 's3h250/Fuzz86', 's3h250/Fuzz90', 's3h250/Fuzz91', 's3h250/Fuzz92', 's3h250/Fuzz94', 's3h250/Fuzz98',
    's3h250/Fuzz99', 's3h250/Fuzz102', 's3h250/Fuzz105', 's3h250/Fuzz106', 's3h250/Fuzz107', 's3h250/Fuzz111', 's3h250/Fuzz113', 's3h250/Fuzz115',
    's3h250/Fuzz116', 's3h250/Fuzz117', 's3h250/Fuzz118', 's3h250/Fuzz121', 's3h250/Fuzz122', 's3h250/Fuzz127', 's3h250/Fuzz128', 's3h250/Fuzz132',
    's3h250/Fuzz133', 's3h250/Fuzz134', 's3h250/Fuzz135', 's3h300/Fuzz0', 's3h300/Fuzz1', 's3h300/Fuzz2', 's3h300/Fuzz3', 's3h300/Fuzz5',
    's3h300/Fuzz7', 's3h300/Fuzz8', 's3h300/Fuzz10', 's3h300/Fuzz11', 's3h300/Fuzz12', 's3h300/Fuzz14', 's3h300/Fuzz15', 's3h300/Fuzz16',
    's3h300/Fuzz23', 's3h300/Fuzz24', 's3h300/Fuzz26', 's3h300/Fuzz27', 's3h300/Fuzz29', 's3h300/Fuzz30', 's3h300/Fuzz31', 's3h300/Fuzz34',
    's3h300/Fuzz36', 's3h300/Fuzz39', 's3h300/Fuzz42', 's3h300/Fuzz43', 's3h300/Fuzz44', 's3h300/Fuzz48', 's3h300/Fuzz49', 's3h300/Fuzz51',
    's3h300/Fuzz52', 's3h300/Fuzz54', 's3h300/Fuzz56', 's3h300/Fuzz57', 's3h300/Fuzz59', 's3h300/Fuzz61', 's3h300/Fuzz65', 's3h300/Fuzz67',
    's3h300/Fuzz68', 's3h300/Fuzz69', 's3h300/Fuzz71', 's3h300/Fuzz73', 's3h300/Fuzz78', 's3h300/Fuzz79', 's3h300/Fuzz82', 's3h300/Fuzz85',
    's3h300/Fuzz86', 's3h300/Fuzz90', 's3h300/Fuzz91', 's3h300/Fuzz92', 's3h300/Fuzz94', 's3h300/Fuzz98', 's3h300/Fuzz99', 's3h300/Fuzz102',
    's3h300/Fuzz105', 's3h300/Fuzz106', 's3h300/Fuzz107', 's3h300/Fuzz111', 's3h300/Fuzz113', 's3h300/Fuzz115', 's3h300/Fuzz116', 's3h300/Fuzz117',
    's3h300/Fuzz118', 's3h300/Fuzz121', 's3h300/Fuzz122', 's3h300/Fuzz127', 's3h300/Fuzz128', 's3h300/Fuzz132', 's3h300/Fuzz133', 's3h300/Fuzz134',
    's3h300/Fuzz135', 's4h250/Fuzz0', 's4h250/Fuzz3', 's4h250/Fuzz4', 's4h250/Fuzz5', 's4h250/Fuzz6', 's4h250/Fuzz9', 's4h250/Fuzz13',
    's4h250/Fuzz17', 's4h250/Fuzz19', 's4h250/Fuzz20', 's4h250/Fuzz22', 's4h250/Fuzz23', 's4h250/Fuzz27', 's4h250/Fuzz31', 's4h250/Fuzz45',
    's4h250/Fuzz47', 's4h250/Fuzz48', 's4h250/Fuzz49', 's4h250/Fuzz57', 's4h250/Fuzz58', 's4h250/Fuzz61', 's4h250/Fuzz62', 's4h250/Fuzz64',
    's4h250/Fuzz69', 's4h250/Fuzz73', 's4h250/Fuzz83', 's4h250/Fuzz84', 's4h250/Fuzz86', 's4h250/Fuzz88', 's4h250/Fuzz91', 's4h250/Fuzz92',
    's4h250/Fuzz100', 's4h250/Fuzz103', 's4h250/Fuzz105', 's4h250/Fuzz110', 's4h250/Fuzz112', 's4h250/Fuzz113', 's4h250/Fuzz114', 's4h250/Fuzz118',
    's4h250/Fuzz123', 's4h250/Fuzz125', 's4h250/Fuzz126', 's4h250/Fuzz127', 's4h250/Fuzz130', 's4h250/Fuzz132', 's4h250/Fuzz134', 's4h250/Fuzz137',
    's4h300/Fuzz0', 's4h300/Fuzz3', 's4h300/Fuzz4', 's4h300/Fuzz5', 's4h300/Fuzz6', 's4h300/Fuzz9', 's4h300/Fuzz13', 's4h300/Fuzz17', 's4h300/Fuzz19',
    's4h300/Fuzz20', 's4h300/Fuzz22', 's4h300/Fuzz23', 's4h300/Fuzz27', 's4h300/Fuzz31', 's4h300/Fuzz45', 's4h300/Fuzz47', 's4h300/Fuzz48',
    's4h300/Fuzz49', 's4h300/Fuzz57', 's4h300/Fuzz58', 's4h300/Fuzz61', 's4h300/Fuzz62', 's4h300/Fuzz64', 's4h300/Fuzz69', 's4h300/Fuzz73',
    's4h300/Fuzz83', 's4h300/Fuzz84', 's4h300/Fuzz86', 's4h300/Fuzz88', 's4h300/Fuzz89', 's4h300/Fuzz91', 's4h300/Fuzz92', 's4h300/Fuzz100',
    's4h300/Fuzz103', 's4h300/Fuzz105', 's4h300/Fuzz110', 's4h300/Fuzz112', 's4h300/Fuzz113', 's4h300/Fuzz114', 's4h300/Fuzz118', 's4h300/Fuzz123',
    's4h300/Fuzz125', 's4h300/Fuzz126', 's4h300/Fuzz127', 's4h300/Fuzz130', 's4h300/Fuzz132', 's4h300/Fuzz134', 's4h300/Fuzz137',
  ],
  courtyard: [
    's1h250/Court1', 's1h250/Court2', 's1h250/Court3', 's1h250/Court4', 's1h250/Court5', 's1h250/Court6', 's1h250/Court7', 's1h250/Court8',
    's1h250/Court9', 's1h250/Court10', 's1h250/Court11', 's1h250/Court12', 's1h250/Court13', 's1h250/Court14', 's1h250/Court15', 's1h250/Court16',
    's1h250/Court17', 's1h250/Court18', 's1h250/Court20', 's1h250/Court21', 's1h250/Court22', 's1h250/Court23', 's1h250/Court25', 's1h250/Court26',
    's1h250/Court27', 's1h250/Court28', 's1h250/Court29', 's1h250/Court31', 's1h250/Court32', 's1h250/Court33', 's1h250/Court34', 's1h250/Court36',
    's1h250/Court37', 's1h250/Court39', 's1h263/Court14', 's1h263/Court25', 's1h300/Court1', 's1h300/Court2', 's1h300/Court3', 's1h300/Court4',
    's1h300/Court5', 's1h300/Court6', 's1h300/Court7', 's1h300/Court8', 's1h300/Court9', 's1h300/Court10', 's1h300/Court11', 's1h300/Court12',
    's1h300/Court13', 's1h300/Court14', 's1h300/Court15', 's1h300/Court16', 's1h300/Court17', 's1h300/Court18', 's1h300/Court20', 's1h300/Court21',
    's1h300/Court22', 's1h300/Court23', 's1h300/Court25', 's1h300/Court26', 's1h300/Court27', 's1h300/Court28', 's1h300/Court29', 's1h300/Court31',
    's1h300/Court32', 's1h300/Court33', 's1h300/Court34', 's1h300/Court36', 's1h300/Court37', 's1h300/Court39', 's2h250/Court0', 's2h250/Court1',
    's2h250/Court2', 's2h250/Court3', 's2h250/Court4', 's2h250/Court5', 's2h250/Court6', 's2h250/Court7', 's2h250/Court8', 's2h250/Court9',
    's2h250/Court10', 's2h250/Court11', 's2h250/Court13', 's2h250/Court14', 's2h250/Court15', 's2h250/Court16', 's2h250/Court17', 's2h250/Court18',
    's2h250/Court20', 's2h250/Court21', 's2h250/Court22', 's2h250/Court23', 's2h250/Court24', 's2h250/Court25', 's2h250/Court26', 's2h250/Court28',
    's2h250/Court29', 's2h250/Court30', 's2h250/Court31', 's2h250/Court32', 's2h250/Court33', 's2h250/Court34', 's2h250/Court35', 's2h250/Court36',
    's2h250/Court38', 's2h250/Court39', 's2h263/Court15', 's2h300/Court0', 's2h300/Court1', 's2h300/Court2', 's2h300/Court3', 's2h300/Court4',
    's2h300/Court5', 's2h300/Court6', 's2h300/Court7', 's2h300/Court8', 's2h300/Court9', 's2h300/Court10', 's2h300/Court11', 's2h300/Court13',
    's2h300/Court14', 's2h300/Court15', 's2h300/Court16', 's2h300/Court17', 's2h300/Court18', 's2h300/Court20', 's2h300/Court21', 's2h300/Court22',
    's2h300/Court23', 's2h300/Court24', 's2h300/Court25', 's2h300/Court26', 's2h300/Court28', 's2h300/Court29', 's2h300/Court30', 's2h300/Court31',
    's2h300/Court32', 's2h300/Court33', 's2h300/Court34', 's2h300/Court35', 's2h300/Court36', 's2h300/Court38', 's2h300/Court39', 's4h250/Court7',
    's4h263/Court7', 's4h300/Court7', 's5h250/Court34', 's5h263/Court34', 's5h300/Court34', 's6h250/Court23', 's6h263/Court23', 's6h300/Court23',
    's7h250/Court14', 's7h250/Court22', 's7h250/Court38', 's7h263/Court14', 's7h263/Court22', 's7h263/Court38', 's7h300/Court14', 's7h300/Court22',
    's7h300/Court38', 's8h250/Court4', 's8h263/Court4', 's8h300/Court4', 's9h250/Court0', 's9h250/Court27', 's9h263/Court0', 's9h263/Court27',
    's9h300/Court0', 's9h300/Court27', 's10h250/Court15', 's10h250/Court18', 's10h250/Court35', 's10h263/Court15', 's10h263/Court18',
    's10h263/Court35', 's10h300/Court15', 's10h300/Court18', 's10h300/Court35', 's11h250/Court35', 's11h263/Court35', 's11h300/Court35',
    's12h250/Court1', 's12h250/Court2', 's12h263/Court1', 's12h263/Court2', 's12h300/Court1', 's12h300/Court2', 's13h250/Court9', 's13h250/Court13',
    's13h250/Court21', 's13h263/Court9', 's13h263/Court13', 's13h263/Court21', 's13h300/Court9', 's13h300/Court13', 's13h300/Court21',
  ],
  splitband: [
    's1h250/SplitCourt0', 's1h250/SplitCourt1', 's1h250/SplitCourt2', 's1h250/SplitCourt3', 's1h250/SplitCourt4', 's1h250/SplitCourt5',
    's1h250/SplitCourt6', 's1h250/SplitCourt7', 's1h250/SplitCourt8', 's1h250/SplitCourt9', 's1h250/SplitCourt10', 's1h250/SplitCourt11',
    's1h250/SplitCourt12', 's1h250/SplitCourt13', 's1h250/SplitCourt14', 's1h250/SplitCourt15', 's1h250/SplitCourt16', 's1h250/SplitCourt17',
    's1h250/SplitCourt18', 's1h250/SplitCourt19', 's1h250/SplitCourt20', 's1h250/SplitCourt21', 's1h250/SplitCourt22', 's1h250/SplitCourt23',
    's1h250/SplitCourt25', 's1h250/SplitCourt26', 's1h250/SplitCourt27', 's1h250/SplitCourt28', 's1h250/SplitCourt29', 's1h250/SplitCourt30',
    's1h250/SplitCourt31', 's1h250/SplitCourt32', 's1h250/SplitCourt33', 's1h250/SplitCourt34', 's1h250/SplitCourt35', 's1h250/SplitCourt36',
    's1h250/SplitCourt37', 's1h250/SplitCourt38', 's1h300/SplitCourt0', 's1h300/SplitCourt1', 's1h300/SplitCourt2', 's1h300/SplitCourt3',
    's1h300/SplitCourt4', 's1h300/SplitCourt5', 's1h300/SplitCourt6', 's1h300/SplitCourt7', 's1h300/SplitCourt8', 's1h300/SplitCourt9',
    's1h300/SplitCourt10', 's1h300/SplitCourt11', 's1h300/SplitCourt12', 's1h300/SplitCourt13', 's1h300/SplitCourt14', 's1h300/SplitCourt15',
    's1h300/SplitCourt16', 's1h300/SplitCourt17', 's1h300/SplitCourt18', 's1h300/SplitCourt20', 's1h300/SplitCourt21', 's1h300/SplitCourt22',
    's1h300/SplitCourt23', 's1h300/SplitCourt25', 's1h300/SplitCourt26', 's1h300/SplitCourt27', 's1h300/SplitCourt28', 's1h300/SplitCourt29',
    's1h300/SplitCourt30', 's1h300/SplitCourt31', 's1h300/SplitCourt32', 's1h300/SplitCourt33', 's1h300/SplitCourt34', 's1h300/SplitCourt35',
    's1h300/SplitCourt36', 's1h300/SplitCourt37', 's1h300/SplitCourt38', 's2h250/SplitCourt0', 's2h250/SplitCourt1', 's2h250/SplitCourt2',
    's2h250/SplitCourt3', 's2h250/SplitCourt4', 's2h250/SplitCourt5', 's2h250/SplitCourt6', 's2h250/SplitCourt7', 's2h250/SplitCourt8',
    's2h250/SplitCourt9', 's2h250/SplitCourt10', 's2h250/SplitCourt11', 's2h250/SplitCourt12', 's2h250/SplitCourt13', 's2h250/SplitCourt14',
    's2h250/SplitCourt15', 's2h250/SplitCourt16', 's2h250/SplitCourt17', 's2h250/SplitCourt18', 's2h250/SplitCourt20', 's2h250/SplitCourt21',
    's2h250/SplitCourt22', 's2h250/SplitCourt23', 's2h250/SplitCourt24', 's2h250/SplitCourt25', 's2h250/SplitCourt26', 's2h250/SplitCourt28',
    's2h250/SplitCourt29', 's2h250/SplitCourt30', 's2h250/SplitCourt31', 's2h250/SplitCourt32', 's2h250/SplitCourt33', 's2h250/SplitCourt34',
    's2h250/SplitCourt35', 's2h250/SplitCourt36', 's2h250/SplitCourt37', 's2h250/SplitCourt39', 's2h263/SplitCourt10', 's2h300/SplitCourt0',
    's2h300/SplitCourt1', 's2h300/SplitCourt2', 's2h300/SplitCourt3', 's2h300/SplitCourt4', 's2h300/SplitCourt5', 's2h300/SplitCourt6',
    's2h300/SplitCourt7', 's2h300/SplitCourt8', 's2h300/SplitCourt9', 's2h300/SplitCourt10', 's2h300/SplitCourt11', 's2h300/SplitCourt12',
    's2h300/SplitCourt13', 's2h300/SplitCourt14', 's2h300/SplitCourt15', 's2h300/SplitCourt16', 's2h300/SplitCourt17', 's2h300/SplitCourt18',
    's2h300/SplitCourt20', 's2h300/SplitCourt21', 's2h300/SplitCourt22', 's2h300/SplitCourt23', 's2h300/SplitCourt24', 's2h300/SplitCourt25',
    's2h300/SplitCourt26', 's2h300/SplitCourt28', 's2h300/SplitCourt29', 's2h300/SplitCourt30', 's2h300/SplitCourt31', 's2h300/SplitCourt32',
    's2h300/SplitCourt33', 's2h300/SplitCourt34', 's2h300/SplitCourt35', 's2h300/SplitCourt36', 's2h300/SplitCourt37', 's2h300/SplitCourt39',
    's5h250/SplitCourt29', 's7h250/SplitCourt9', 's13h250/SplitCourt30', 's13h300/SplitCourt11',
  ],
  ushape: [
    's1h250/U1', 's1h250/U3', 's1h250/U4', 's1h250/U5', 's1h250/U6', 's1h250/U7', 's1h250/U9', 's1h250/U10', 's1h250/U12', 's1h250/U13', 's1h250/U15',
    's1h250/U18', 's1h250/U20', 's1h250/U21', 's1h250/U22', 's1h250/U23', 's1h250/U26', 's1h250/U27', 's1h250/U28', 's1h250/U31', 's1h250/U32',
    's1h250/U33', 's1h250/U37', 's1h300/U1', 's1h300/U3', 's1h300/U4', 's1h300/U5', 's1h300/U6', 's1h300/U7', 's1h300/U9', 's1h300/U10', 's1h300/U12',
    's1h300/U13', 's1h300/U15', 's1h300/U18', 's1h300/U20', 's1h300/U21', 's1h300/U22', 's1h300/U23', 's1h300/U26', 's1h300/U27', 's1h300/U28',
    's1h300/U31', 's1h300/U32', 's1h300/U33', 's1h300/U37', 's2h250/U0', 's2h250/U1', 's2h250/U2', 's2h250/U3', 's2h250/U4', 's2h250/U7', 's2h250/U8',
    's2h250/U9', 's2h250/U10', 's2h250/U11', 's2h250/U13', 's2h250/U14', 's2h250/U15', 's2h250/U17', 's2h250/U18', 's2h250/U20', 's2h250/U21',
    's2h250/U23', 's2h250/U24', 's2h250/U25', 's2h250/U26', 's2h250/U28', 's2h250/U29', 's2h250/U30', 's2h250/U31', 's2h250/U32', 's2h250/U33',
    's2h250/U36', 's2h250/U39', 's2h300/U0', 's2h300/U1', 's2h300/U2', 's2h300/U3', 's2h300/U4', 's2h300/U7', 's2h300/U8', 's2h300/U9', 's2h300/U10',
    's2h300/U11', 's2h300/U13', 's2h300/U14', 's2h300/U15', 's2h300/U17', 's2h300/U18', 's2h300/U20', 's2h300/U21', 's2h300/U23', 's2h300/U24',
    's2h300/U25', 's2h300/U26', 's2h300/U28', 's2h300/U29', 's2h300/U30', 's2h300/U31', 's2h300/U32', 's2h300/U33', 's2h300/U36', 's2h300/U39',
  ],
  nudge: [
    'ApexEdge12', 'OverhangApexOnEave12', 'RidgeEdge8', 'RidgeEdge12',
  ],
  pitchend: [
    'G70h250u', 'G70h260u', 'G70h270u', 'G70h280u', 'G70h290u', 'G70h300u', 'G71h250u', 'G71h260u', 'G71h270u', 'G71h280u', 'G71h290u', 'G71h300u',
    'G72h250u', 'G72h260u', 'G72h270u', 'G72h280u', 'G72h290u', 'G72h300u', 'G73h250u', 'G73h260u', 'G73h270u', 'G73h280u', 'G73h290u', 'G73h300u',
    'G74h250u', 'G74h260u', 'G74h270u', 'G74h280u', 'G74h290u', 'G74h300u', 'G75h280u', 'G75h290u', 'G75h300u',
  ],
  rosterpitch: [
    'BridgeOverBlock@7', 'BridgeOverBlock@7/22.5r', 'BridgeOverBlock@7/30r', 'BridgeOverBlock@7/45r', 'BridgeOverBlock@7/60r',
    'BridgeOverBlock@7/75r', 'BridgeOverBlock@8', 'BridgeOverBlock@9', 'BridgeOverBlock@10', 'BridgeOverBlock@11', 'BridgeOverBlock@12',
    'BridgeOverBlock@13', 'BridgeOverBlock@14', 'BridgeOverBlock@15', 'BridgeOverBlock@16', 'BridgeOverBlock@17', 'BridgeOverBlock@18',
    'BridgeOverBlock@19', 'BridgeOverBlock@20', 'BridgeOverBlock@21', 'BridgeOverBlock@22', 'BridgeOverBlock@22.5/7s', 'BridgeOverBlock@22.5/30s',
    'BridgeOverBlock@23', 'BridgeOverBlock@24', 'BridgeOverBlock@25', 'BridgeOverBlock@26', 'BridgeOverBlock@27', 'BridgeOverBlock@28',
    'BridgeOverBlock@29', 'BridgeOverBlock@30', 'BridgeOverBlock@30/7r', 'BridgeOverBlock@30/7s', 'BridgeOverBlock@30/22.5r',
    'BridgeOverBlock@30/22.5s', 'BridgeOverBlock@30/45r', 'BridgeOverBlock@30/60r', 'BridgeOverBlock@30/75r', 'BridgeOverBlock@31',
    'BridgeOverBlock@32', 'BridgeOverBlock@33', 'BridgeOverBlock@34', 'BridgeOverBlock@35', 'BridgeOverBlock@36', 'BridgeOverBlock@37',
    'BridgeOverBlock@38', 'BridgeOverBlock@39', 'BridgeOverBlock@40', 'BridgeOverBlock@41', 'BridgeOverBlock@42', 'BridgeOverBlock@43',
    'BridgeOverBlock@44', 'BridgeOverBlock@45', 'BridgeOverBlock@45/7r', 'BridgeOverBlock@45/7s', 'BridgeOverBlock@45/22.5r',
    'BridgeOverBlock@45/22.5s', 'BridgeOverBlock@45/30r', 'BridgeOverBlock@45/30s', 'BridgeOverBlock@45/60r', 'BridgeOverBlock@45/75r',
    'BridgeOverBlock@46', 'BridgeOverBlock@47', 'BridgeOverBlock@48', 'BridgeOverBlock@49', 'BridgeOverBlock@50', 'BridgeOverBlock@51',
    'BridgeOverBlock@60/7s', 'BridgeOverBlock@60/22.5s', 'BridgeOverBlock@60/30s', 'BridgeOverBlock@60/45s', 'BridgeOverBlock@75/7r',
    'BridgeOverBlock@75/7s', 'BridgeOverBlock@75/22.5r', 'BridgeOverBlock@75/22.5s', 'BridgeOverBlock@75/30r', 'BridgeOverBlock@75/30s',
    'BridgeOverBlock@75/45s', 'NarrowUpperStorey@7/45s', 'NarrowUpperStorey@7/60s', 'NarrowUpperStorey@7/75s', 'NarrowUpperStorey@22.5/45s',
    'NarrowUpperStorey@22.5/60s', 'NarrowUpperStorey@22.5/75s', 'NarrowUpperStorey@30/45s', 'NarrowUpperStorey@30/60s', 'NarrowUpperStorey@30/75s',
    'NarrowUpperStorey@40', 'NarrowUpperStorey@41', 'NarrowUpperStorey@42', 'NarrowUpperStorey@43', 'NarrowUpperStorey@44', 'NarrowUpperStorey@45',
    'NarrowUpperStorey@45/7r', 'NarrowUpperStorey@45/22.5r', 'NarrowUpperStorey@45/30r', 'NarrowUpperStorey@45/60r', 'NarrowUpperStorey@45/60s',
    'NarrowUpperStorey@45/75r', 'NarrowUpperStorey@45/75s', 'NarrowUpperStorey@46', 'NarrowUpperStorey@47', 'NarrowUpperStorey@48',
    'NarrowUpperStorey@49', 'NarrowUpperStorey@50', 'NarrowUpperStorey@51', 'NarrowUpperStorey@52', 'NarrowUpperStorey@53', 'NarrowUpperStorey@54',
    'NarrowUpperStorey@55', 'NarrowUpperStorey@56', 'NarrowUpperStorey@57', 'NarrowUpperStorey@58', 'NarrowUpperStorey@59', 'NarrowUpperStorey@60',
    'NarrowUpperStorey@60/7r', 'NarrowUpperStorey@60/22.5r', 'NarrowUpperStorey@60/30r', 'NarrowUpperStorey@60/45r', 'NarrowUpperStorey@60/45s',
    'NarrowUpperStorey@60/75r', 'NarrowUpperStorey@60/75s', 'NarrowUpperStorey@61', 'NarrowUpperStorey@62', 'NarrowUpperStorey@63',
    'NarrowUpperStorey@64', 'NarrowUpperStorey@65', 'NarrowUpperStorey@66', 'NarrowUpperStorey@67', 'NarrowUpperStorey@68', 'NarrowUpperStorey@69',
    'NarrowUpperStorey@70', 'NarrowUpperStorey@71', 'NarrowUpperStorey@72', 'NarrowUpperStorey@73', 'NarrowUpperStorey@74', 'NarrowUpperStorey@75',
    'NarrowUpperStorey@75/60r', 'NarrowUpperStoreyGabled@7/45s', 'NarrowUpperStoreyGabled@7/60s', 'NarrowUpperStoreyGabled@7/75s',
    'NarrowUpperStoreyGabled@22.5/45s', 'NarrowUpperStoreyGabled@22.5/60s', 'NarrowUpperStoreyGabled@22.5/75s', 'NarrowUpperStoreyGabled@30/45s',
    'NarrowUpperStoreyGabled@30/60s', 'NarrowUpperStoreyGabled@30/75s', 'NarrowUpperStoreyGabled@40', 'NarrowUpperStoreyGabled@41',
    'NarrowUpperStoreyGabled@42', 'NarrowUpperStoreyGabled@43', 'NarrowUpperStoreyGabled@44', 'NarrowUpperStoreyGabled@45',
    'NarrowUpperStoreyGabled@45/7r', 'NarrowUpperStoreyGabled@45/22.5r', 'NarrowUpperStoreyGabled@45/30r', 'NarrowUpperStoreyGabled@45/60r',
    'NarrowUpperStoreyGabled@45/60s', 'NarrowUpperStoreyGabled@45/75r', 'NarrowUpperStoreyGabled@45/75s', 'NarrowUpperStoreyGabled@46',
    'NarrowUpperStoreyGabled@47', 'NarrowUpperStoreyGabled@48', 'NarrowUpperStoreyGabled@49', 'NarrowUpperStoreyGabled@50',
    'NarrowUpperStoreyGabled@51', 'NarrowUpperStoreyGabled@52', 'NarrowUpperStoreyGabled@53', 'NarrowUpperStoreyGabled@54',
    'NarrowUpperStoreyGabled@55', 'NarrowUpperStoreyGabled@56', 'NarrowUpperStoreyGabled@57', 'NarrowUpperStoreyGabled@58',
    'NarrowUpperStoreyGabled@59', 'NarrowUpperStoreyGabled@60', 'NarrowUpperStoreyGabled@60/7r', 'NarrowUpperStoreyGabled@60/22.5r',
    'NarrowUpperStoreyGabled@60/30r', 'NarrowUpperStoreyGabled@60/45r', 'NarrowUpperStoreyGabled@60/45s', 'NarrowUpperStoreyGabled@60/75r',
    'NarrowUpperStoreyGabled@60/75s', 'NarrowUpperStoreyGabled@61', 'NarrowUpperStoreyGabled@62', 'NarrowUpperStoreyGabled@63',
    'NarrowUpperStoreyGabled@64', 'NarrowUpperStoreyGabled@65', 'NarrowUpperStoreyGabled@66', 'NarrowUpperStoreyGabled@67',
    'NarrowUpperStoreyGabled@68', 'NarrowUpperStoreyGabled@69', 'NarrowUpperStoreyGabled@70', 'NarrowUpperStoreyGabled@71',
    'NarrowUpperStoreyGabled@72', 'NarrowUpperStoreyGabled@73', 'NarrowUpperStoreyGabled@74', 'NarrowUpperStoreyGabled@75',
    'NarrowUpperStoreyGabled@75/60r', 'Overhang@40', 'Overhang@41', 'Overhang@42', 'Overhang@43', 'Overhang@44', 'Overhang@45', 'Overhang@45/7r',
    'Overhang@45/22.5r', 'Overhang@45/30r', 'Overhang@45/60r', 'Overhang@45/75r', 'Overhang@46', 'Overhang@47', 'Overhang@48', 'Overhang@49',
    'Overhang@50', 'Overhang@51', 'Overhang@52', 'Overhang@53', 'Overhang@54', 'Overhang@55', 'Overhang@56', 'Overhang@57', 'Overhang@58',
    'Overhang@59', 'Overhang@60', 'Overhang@60/7r', 'Overhang@60/22.5r', 'Overhang@60/30r', 'Overhang@60/45r', 'Overhang@60/45s', 'Overhang@60/75r',
    'Overhang@61', 'Overhang@62', 'Overhang@63', 'Overhang@64', 'Overhang@65', 'Overhang@66', 'Overhang@67', 'Overhang@68', 'Overhang@69',
    'Overhang@70', 'Overhang@71', 'Overhang@72', 'Overhang@73', 'Overhang@74', 'Overhang@75', 'Overhang@75/7r', 'Overhang@75/22.5r',
    'Overhang@75/30r', 'Overhang@75/45r', 'Overhang@75/45s', 'Overhang@75/60r', 'Overhang@75/60s', 'OverhangApexOnEave@46', 'OverhangApexOnEave@47',
    'OverhangApexOnEave@48', 'OverhangApexOnEave@49', 'OverhangApexOnEave@50', 'OverhangApexOnEave@51', 'OverhangApexOnEave@52',
    'OverhangApexOnEave@53', 'OverhangApexOnEave@54', 'OverhangApexOnEave@55', 'OverhangApexOnEave@56', 'OverhangApexOnEave@57',
    'OverhangApexOnEave@58', 'OverhangApexOnEave@59', 'OverhangApexOnEave@60', 'OverhangApexOnEave@60/7r', 'OverhangApexOnEave@60/22.5r',
    'OverhangApexOnEave@60/30r', 'OverhangApexOnEave@60/45r', 'OverhangApexOnEave@60/75r', 'OverhangApexOnEave@61', 'OverhangApexOnEave@62',
    'OverhangApexOnEave@63', 'OverhangApexOnEave@64', 'OverhangApexOnEave@65', 'OverhangApexOnEave@66', 'OverhangApexOnEave@67',
    'OverhangApexOnEave@68', 'OverhangApexOnEave@69', 'OverhangApexOnEave@70', 'OverhangApexOnEave@71', 'OverhangApexOnEave@72',
    'OverhangApexOnEave@73', 'OverhangApexOnEave@74', 'OverhangApexOnEave@75', 'OverhangApexOnEave@75/7r', 'OverhangApexOnEave@75/22.5r',
    'OverhangApexOnEave@75/30r', 'OverhangApexOnEave@75/45r', 'OverhangApexOnEave@75/60r', 'OverhangApexOnEave@75/60s', 'TallerUpper@7/45s',
    'TallerUpper@7/60s', 'TallerUpper@7/75s', 'TallerUpper@22.5/45s', 'TallerUpper@22.5/60s', 'TallerUpper@22.5/75s', 'TallerUpper@30/45s',
    'TallerUpper@30/60s', 'TallerUpper@30/75s', 'TallerUpper@40', 'TallerUpper@41', 'TallerUpper@42', 'TallerUpper@43', 'TallerUpper@44',
    'TallerUpper@45', 'TallerUpper@45/7r', 'TallerUpper@45/22.5r', 'TallerUpper@45/30r', 'TallerUpper@45/60r', 'TallerUpper@45/60s',
    'TallerUpper@45/75r', 'TallerUpper@45/75s', 'TallerUpper@46', 'TallerUpper@47', 'TallerUpper@48', 'TallerUpper@49', 'TallerUpper@50',
    'TallerUpper@51', 'TallerUpper@52', 'TallerUpper@53', 'TallerUpper@54', 'TallerUpper@55', 'TallerUpper@56', 'TallerUpper@57', 'TallerUpper@58',
    'TallerUpper@59', 'TallerUpper@60', 'TallerUpper@60/7r', 'TallerUpper@60/22.5r', 'TallerUpper@60/30r', 'TallerUpper@60/45r', 'TallerUpper@60/45s',
    'TallerUpper@60/75r', 'TallerUpper@60/75s', 'TallerUpper@61', 'TallerUpper@62', 'TallerUpper@63', 'TallerUpper@64', 'TallerUpper@65',
    'TallerUpper@66', 'TallerUpper@67', 'TallerUpper@68', 'TallerUpper@69', 'TallerUpper@70', 'TallerUpper@71', 'TallerUpper@72', 'TallerUpper@73',
    'TallerUpper@74', 'TallerUpper@75', 'TallerUpper@75/60r', 'ValleyWings@7/22.5r', 'ValleyWings@7/22.5s', 'ValleyWings@7/30r', 'ValleyWings@7/30s',
    'ValleyWings@7/45r', 'ValleyWings@7/45s', 'ValleyWings@7/60r', 'ValleyWings@7/60s', 'ValleyWings@7/75r', 'ValleyWings@7/75s',
    'ValleyWings@22.5/7s', 'ValleyWings@22.5/45s', 'ValleyWings@22.5/60r', 'ValleyWings@22.5/60s', 'ValleyWings@22.5/75r', 'ValleyWings@22.5/75s',
    'ValleyWings@30/7s', 'ValleyWings@30/45s', 'ValleyWings@30/60s', 'ValleyWings@30/75r', 'ValleyWings@30/75s', 'ValleyWings@45/7s',
    'ValleyWings@45/22.5s', 'ValleyWings@45/60s', 'ValleyWings@45/75r', 'ValleyWings@45/75s', 'ValleyWings@60/7s', 'ValleyWings@60/22.5s',
    'ValleyWings@60/30s', 'ValleyWings@60/45s', 'ValleyWings@60/75r', 'ValleyWings@60/75s', 'ValleyWings@69', 'ValleyWings@70', 'ValleyWings@71',
    'ValleyWings@72', 'ValleyWings@73', 'ValleyWings@74', 'ValleyWings@75', 'ValleyWings@75/7r', 'ValleyWings@75/7s', 'ValleyWings@75/22.5r',
    'ValleyWings@75/22.5s', 'ValleyWings@75/30r', 'ValleyWings@75/30s', 'ValleyWings@75/45r', 'ValleyWings@75/45s', 'ValleyWings@75/60r',
    'ValleyWings@75/60s', 'ValleyWingsPierced@7/22.5s', 'ValleyWingsPierced@7/30s', 'ValleyWingsPierced@7/45s', 'ValleyWingsPierced@7/60s',
    'ValleyWingsPierced@7/75s', 'ValleyWingsPierced@22.5/7s', 'ValleyWingsPierced@22.5/45s', 'ValleyWingsPierced@22.5/60s',
    'ValleyWingsPierced@22.5/75s', 'ValleyWingsPierced@30/7s', 'ValleyWingsPierced@30/60s', 'ValleyWingsPierced@30/75s', 'ValleyWingsPierced@45/7s',
    'ValleyWingsPierced@45/22.5s', 'ValleyWingsPierced@45/60s', 'ValleyWingsPierced@45/75s', 'ValleyWingsPierced@60/7s',
    'ValleyWingsPierced@60/22.5s', 'ValleyWingsPierced@60/30s', 'ValleyWingsPierced@60/45s', 'ValleyWingsPierced@60/75s', 'ValleyWingsPierced@75/7s',
    'ValleyWingsPierced@75/22.5s', 'ValleyWingsPierced@75/30s', 'ValleyWingsPierced@75/45s', 'ValleyWingsPierced@75/60s',
  ],
  regress: [
    'CoveredRiseCellClash h250', 'CoveredRiseOnHoleLine h250', 'FlushOverReflex h250', 'FlushOverReflex h300', 'GapAligned1 h250', 'GapAligned3 h250',
    'P61.866u h263', 's1h250/Court16 h250', 's1h300/Court5 h300', 'Seed2Fuzz109 h250', 'Seed2Fuzz109 h300', 'Seed3Fuzz3 h250', 'Seed3Fuzz3 h300',
    'Seed4Fuzz134 h250', 'Seed4Fuzz134 h300', 'Seed5Fuzz46 h250', 'Seed5Fuzz46 h263', 'Seed5Fuzz89 h250', 'Seed5Fuzz89 h263', 'Seed5Fuzz89 h300',
    'Seed8Fuzz73 h300', 'Seed12Fuzz17 h250', 'UpperUJoinedByEdgeContact h250',
  ],
};

/**
 * Decision 35: where the pitch sweep and the grid hold a trough. Both are bands, each measured on every layout the generators build:
 * - the sweep's box with its upper storey holds one from `SWEEP_TROUGH_FROM_DEG` upward at its storey height, and with no upper storey none. Each threshold
 *   lies between the last pitch the sweep builds without a trough and the first it builds with one: 51.313 and 51.486 at 250 cm, 56.157 and 56.330 at 300 cm;
 * - the grid's holds one from `gridTroughFromDeg` upward, a degree later for every 10 cm of storey height; with no upper storey it holds none.
 */
const SWEEP_TROUGH_FROM_DEG: readonly (readonly [storeyHeight: number, deg: number])[] = [[STOREY_HEIGHT_CM, 51.4], [REVIEWER_STOREY_HEIGHT_CM, 56.2]];
const gridTroughFromDeg = (storeyHeight: number): number => 52 + (storeyHeight - STOREY_HEIGHT_CM) / 10;

/** The layouts of the sweep and the grid that `SWEEP_TROUGH_FROM_DEG` and `gridTroughFromDeg` say hold a trough. */
const TROUGH_BAND_KEYS: readonly CricketKey[] = [
  ...SWEEP_TROUGH_FROM_DEG.flatMap(([h, from]) => sweepPitches().filter(deg => deg >= from).map(deg => cricketKey('sweep', sweepFixture(deg, true, h)))),
  ...GRID_STOREY_HEIGHTS_CM.flatMap(h => GRID_PITCHES_DEG.filter(deg => deg >= gridTroughFromDeg(h)).map(deg => cricketCaseKey('grid', gridName(deg, h, true)))),
];

/** Whether `CRICKET_SWEEP_NAMES` lists the group: every group but the two `TROUGH_BAND_KEYS` states. */
const isListed = (g: CricketGroup): g is keyof CricketNames => g !== 'sweep' && g !== 'grid';

/** The groups `CRICKET_SWEEP_NAMES` lists, in `CRICKET_GROUPS`' order. */
export const LISTED_CRICKET_GROUPS: readonly (keyof CricketNames)[] = CRICKET_GROUPS.filter(isListed);

/** Decision 35: the layouts of the sweeps whose cricket-free shell holds an inverse ridge, by `cricketKey`. */
export const CRICKET_SWEEP_CASES: ReadonlySet<CricketKey> = new Set([
  ...TROUGH_BAND_KEYS,
  ...LISTED_CRICKET_GROUPS.flatMap(g => {
    const names: readonly string[] = CRICKET_SWEEP_NAMES[g];
    return names.map(name => cricketCaseKey(g, name));
  }),
]);

// ---- The layouts both sweeps build: one definition (covered-storey roofs decision 35) ------------------------------------------------------

/** What every sweep, grid and random case is held to as measured: genus 0 and no Cheek face (a box with a storey on its wall, or rectangles overlapping at a corner, never close a tunnel). */
export const SOLID_EXPECTED: ShellExpectation = {genus: 0, cheeks: 0};

/** A courtyard runs from the ground to the sky: genus 1. */
export const COURTYARD_EXPECTED: ShellExpectation = {genus: 1, cheeks: 0};

/** Two near-touching islands are two components. */
export const GAP_EXPECTED: ShellExpectation = {genus: [0, 0], cheeks: 0};

/** The reviewer's storey height, so its measured cases reproduce, and the fixtures' (journal decision 102). */
export const HEIGHTS: readonly number[] = [REVIEWER_STOREY_HEIGHT_CM, STOREY_HEIGHT_CM];

/** Journal decision 110, C4: the random seeds gated on every run, 140 fixtures each (the reviewer's run). */
export const RANDOM_DRAWS_PER_SEED = 140;

/** What the robustness sweeps and the cricket sweep both know of a seeded generator: its draws, how many a seed draws, and what its builds are held to. */
export interface DrawnKind { generator: SeededGenerator<string>; perSeed: number; want: ShellExpectation }

/** Each drawn group's generator, draw count and expectation. */
export const DRAWN_KINDS: Readonly<Record<DrawnGroup, DrawnKind>> = {
  random: {generator: randomFixtures, perSeed: RANDOM_DRAWS_PER_SEED, want: SOLID_EXPECTED},
  courtyard: {generator: randomCourtyardFixtures, perSeed: DRAWS_PER_SEED, want: COURTYARD_EXPECTED},
  ushape: {generator: randomUFixtures, perSeed: DRAWS_PER_SEED, want: SOLID_EXPECTED},
  splitband: {generator: randomSplitCourtyardFixtures, perSeed: DRAWS_PER_SEED, want: COURTYARD_EXPECTED},
};

/** One draw of a drawn group: its fixture, and for a split band the line its Ring was cut along. */
export type DrawnCase = Pick<CourtyardDraw, 'fixture' | 'split'>;

/** Whether `f` is named as `randomSplitCourtyards` names its draws. */
const isSplitCourtFixture = (f: NamedFixture<string>): f is NamedFixture<SplitCourtName> => /^SplitCourt\d+$/.test(f.name);

/** The draws of one drawn group at a seed and a storey height, made once: the one cache every reader of a drawn layout shares. */
const draws = new Map<string, readonly DrawnCase[]>();

/** The draws of `group` at `seed` and `height`, at the group's own draw count. */
function drawnCases(group: DrawnGroup, seed: number, height: number): readonly DrawnCase[] {
  const id = `${group}|${seed}|${height}`;
  let drawn = draws.get(id);
  if (!drawn) {
    const {generator, perSeed} = DRAWN_KINDS[group];
    drawn = group === 'splitband' ? randomSplitCourtyards(seed, perSeed, height) : generator(seed, perSeed, height).map(fixture => ({fixture}));
    draws.set(id, drawn);
  }
  return drawn;
}

/** The fixture of a drawn layout, by the `s<seed>h<height>/<name>` key of its group: its group's generator, run once per seed and height. */
export function drawnFixture(group: DrawnGroup, key: string): ShellFixture {
  const {seed, height, name} = parseSeededKey(key);
  const found = drawnCases(group, seed, height).find(x => x.fixture.name === name);
  if (!found) throw new Error(`no layout ${group}|${key}`);
  return found.fixture;
}

/** The split-band draw named `s<seed>h<height>/<name>`, with the line its Ring was cut along; undefined where its seed and height draw none of that name. */
export function splitDrawOf(key: string): SplitCourtyard | undefined {
  const {seed, height, name} = parseSeededKey(key);
  const found = drawnCases('splitband', seed, height).find(x => x.fixture.name === name);
  if (!found?.split || !isSplitCourtFixture(found.fixture)) return undefined;
  return {fixture: found.fixture, split: found.split};
}

/** A seeded regression case: the heights at which `seededFixture(seed, index, height)` is built (journal decisions 122 and 206). */
export interface SeededRegression { seed: number; index: number; heights: readonly number[] }

/** The seeded regression cases beyond `PINCH_SEEDS` and `CAP_CHAIN_SEED`. */
export const SEEDED_REGRESSIONS: readonly SeededRegression[] = [
  {seed: 5, index: 46, heights: [250, 263, 300]}, {seed: 5, index: 89, heights: [250, 263, 300]},
  {seed: 12, index: 17, heights: [250]}, {seed: 8, index: 73, heights: [300]}, {seed: 11, index: 10, heights: [300]},
];

/** G4's pitch and storey height: P61.866 at 263 cm, a steep Roof rake, with and without its upper storey. */
export const G4_PITCH_DEG = 61.866;
export const G4_HEIGHT_CM = 263;

/** The near-touching islands' gaps, in 1/1024 cm. */
export const GAP_KS: readonly number[] = [1, 3, 5, 8, 12];

/** A named regression layout and what it is held to. */
export interface RegressCase { fixture: ShellFixture; want: ShellExpectation }

/** The groups of named regression layouts of `robustness.test.ts`, each held by the tests of one journal decision. */
export type RegressGroup = 'flushOverReflex' | 'pinch' | 'capChain' | 'seeded' | 'g4' | 'f2' | 'gap' | 'jut' | 'upperU' | 'coveredRise';

const caseOf = (want: ShellExpectation) => (fixture: ShellFixture): RegressCase => ({fixture, want});

/** Every named regression layout of `robustness.test.ts` that `CRICKET_SWEEP_CASES` may name, by group, with what it is held to: the one list both read. */
function makeRegressGroups(): Record<RegressGroup, RegressCase[]> {
  const solid = caseOf(SOLID_EXPECTED), courtyard = caseOf(COURTYARD_EXPECTED);
  return {
    flushOverReflex: HEIGHTS.map(h => solid(flushOverReflexFixture(h))),
    pinch: HEIGHTS.flatMap(h => PINCH_SEEDS.map(([s, k]) => solid(seededFixture(s, k, h)))),
    capChain: HEIGHTS.map(h => solid(seededFixture(CAP_CHAIN_SEED[0], CAP_CHAIN_SEED[1], h))),
    seeded: SEEDED_REGRESSIONS.flatMap(({seed, index, heights}) => heights.map(h => solid(seededFixture(seed, index, h)))),
    g4: [false, true].map(upper => solid(sweepFixture(G4_PITCH_DEG, upper, G4_HEIGHT_CM))),
    f2: F2_COURTYARDS.map(courtyard),
    gap: GAP_KS.flatMap(k => (['Aligned', 'Offset'] as const).map(kind => caseOf(GAP_EXPECTED)(gapFixture(kind, k)))),
    jut: courtyardJutFixtures().map(courtyard),
    upperU: [solid(UPPER_U_EDGE_CONTACT)],
    coveredRise: [COVERED_RISE_ON_HOLE_LINE, COVERED_RISE_CELL_CLASH].map(courtyard),
  };
}

/** The regression layouts, made once. */
let regressGroupsMade: Record<RegressGroup, RegressCase[]> | undefined;

/** The named regression layouts by group (`makeRegressGroups`), made once. */
export function regressGroups(): Readonly<Record<RegressGroup, readonly RegressCase[]>> {
  regressGroupsMade ??= makeRegressGroups();
  return regressGroupsMade;
}

/** The regression layouts by their `regress` key, made once. */
let regressByKey: ReadonlyMap<CricketKey, RegressCase> | undefined;

/** The regression layout under `key`, a throw naming it where the list holds none. */
export function regressCase(key: CricketKey): RegressCase {
  regressByKey ??= new Map(Object.values(regressGroups()).flat().map(c => [cricketKey('regress', c.fixture), c]));
  const found = regressByKey.get(key);
  if (!found) throw new Error(`no layout ${key}`);
  return found;
}
