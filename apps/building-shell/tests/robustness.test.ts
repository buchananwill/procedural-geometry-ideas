// Journal decisions 101, 108 and 110: step 4 must build on any valid union. Every case here is built and checked
// against spec decision 32's invariants and the net's own (`invariantViolations`):
// - the WP3 correctness reviewer's pitch sweep (F36, F37), at 300 and 250 cm storeys;
// - decision 108's grid of pitch by storey height;
// - random Ring fixtures, seeds 1 to 4 at both storey heights (C4);
// - random courtyards from the full Ring family, and the same layouts with one wing removed (U shapes), seeds 1 and 2
//   at both storey heights (journal decisions 115, 132 and 135, F50), each measured defect enrolled with exactly its
//   signature;
// - journal decision 122's δ-nudge sweeps, each measured defect enrolled the same way;
// - the named regression fixtures C1 and C2, decision 122's and decision 135's reproducers, and decision 140's;
// - opt-in: with `SHELL_FUZZ_SEEDS` set (for example `5-12`), a larger seeded fuzz of `SHELL_FUZZ_COUNT` Ring fixtures
//   per seed at the storey heights `SHELL_FUZZ_HEIGHTS` (default `300,250`); with `SHELL_COURT_SEEDS` set, the
//   courtyard and U generators the same way, 40 per seed.
// No case is skipped and no sweep is thinned.
import {describe, expect, it} from 'vitest';
import {cornerBisector} from '../src/cells.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {errorMessage} from '../src/errors.ts';
import {SHELL_FIXTURES, STOREY_HEIGHT_CM, ShellFixture} from '../src/fixture.ts';
import {ShellBuild, buildShellDetailed} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {dot3} from '../src/vec3.ts';
import {
  CAP_CHAIN_SEED, COVERED_RISE_CELL_CLASH, DRAWS_PER_SEED, COVERED_RISE_ON_HOLE_LINE, PINCH_SEEDS, REVIEWER_STOREY_HEIGHT_CM, flushOverReflexFixture, gridFixtures, nudgeFixtures, randomCourtyardFixtures,
  F2_COURTYARDS, UPPER_U_EDGE_CONTACT, courtyardJutFixtures, gapFixture, pitchEndFixtures, randomFixtures, randomSplitCourtyardFixtures, randomSplitCourtyards, randomUFixtures, rosterPitchCases, seededFixture, sweepFixture,
  sweepFixtures, holdsAHalf, onePitch, unsplitTwin, type CourtName, type SplitCourtName, type SplitCourtyard,
} from './robustness-fixtures.ts';
import {canonicalOfShell, diffCanonical, isEmptyDiff} from '../src/wire/canonical.ts';
import {
  COURTYARD_DEFECTS, COURTYARD_JUT_DEFECTS, GABLE_RISE_CONFLICTS, GABLE_RISE_SPLIT_CONFLICTS, GAP_DEFECTS, NUDGE_DEFECTS, PITCH_END_DEFECTS, ROSTER_PITCH_DEFECTS,
  SPLIT_COURTYARD_DEFECTS, SeededKey, U_DEFECTS, seededKey,
} from './residue-pins.ts';
import {RISE_ORACLE_TOL_CM, riseOracle} from './rise-oracle.ts';
import {planStorey} from '../src/storey.ts';
import {CausedPin, causeOf, pinnedOutcome, throwsOutcome} from './pin-table.ts';
import {rosterGenus} from './roster-genus.ts';
import {FixtureRing, ring} from '../src/fixture.ts';
import {ShellExpectation, dist, invariantViolations, roofUndersideLines} from './shell-invariants.ts';
import {shellFixture} from './test-builds.ts';

/**
 * Every sweep, grid and random case as measured: genus 0 and no Cheek face (a box with a storey on its wall, or
 * rectangles overlapping at a corner, never close a tunnel). Fuzz46, whose 559 cm Hip passes through one mesh vertex
 * 2.47e-4 cm off its chord, is held by the loop checks like every other case, with no pin of its own.
 */
const EXPECTED: ShellExpectation = {genus: 0, cheeks: 0};

/** The reviewer's storey height, so its measured cases reproduce, and the fixtures' (journal decision 102). */
const HEIGHTS = [REVIEWER_STOREY_HEIGHT_CM, STOREY_HEIGHT_CM];

/** Journal decision 110, C4: the random seeds gated on every run, 140 fixtures each (the reviewer's run). */
const SEEDS = [1, 2, 3, 4];
const PER_SEED = 140;

const holds = async (f: ShellFixture): Promise<ShellBuild> => {
  const b = await buildShellDetailed(f);
  expect(invariantViolations(b, EXPECTED)).toEqual([]);
  return b;
};

describe.each(HEIGHTS)('the pitch sweep (journal decision 101, F36 and F37) at %i cm storeys: 20 to 70 degrees in 0.173 degree steps', h => {
  const cases = sweepFixtures(h);

  it('has all 580 of the reviewer\'s cases', () => {
    expect(cases).toHaveLength(580);
  });

  it.each(cases.map(f => [f.name, f] as const))('%s builds and keeps every invariant', async (_, f) => {
    await holds(f);
  });
});

describe('the pitch by storey-height grid (journal decision 108): 250 to 300 cm by 20 to 70 degrees', () => {
  const cases = gridFixtures();

  it('has 612 cases', () => {
    expect(cases).toHaveLength(612);
  });

  it.each(cases.map(f => [f.name, f] as const))('%s builds and keeps every invariant', async (_, f) => {
    await holds(f);
  });
});

describe.each(SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('the random Ring fixtures (journal decision 110, C4): seed %i at %i cm storeys', (seed, h) => {
  it.each(randomFixtures(seed, PER_SEED, h).map(f => [f.name, f] as const))('%s builds and keeps every invariant', async (_, f) => {
    await holds(f);
  });
});

// ---- Random courtyards (journal decision 115) -----------------------------------------------------------------------

/** The courtyard seeds gated on every run, 40 fixtures each, at both storey heights. */
const COURTYARD_SEEDS = [1, 2];

/** A courtyard runs from the ground to the sky: genus 1. */
const COURTYARD_EXPECTED: ShellExpectation = {genus: 1, cheeks: 0};

/** A build's measured outcome: its invariant violations, or the error it raised. */
async function outcome(f: ShellFixture, want: ShellExpectation): Promise<string[]> {
  try {
    return invariantViolations(await buildShellDetailed(f), want);
  } catch (e) {
    return [throwsOutcome(errorMessage(e))];
  }
}

/**
 * A build's measured outcome with its Roof-Underside edges named (journal decision 156, F8): BridgeOverBlock's pins,
 * where its block's roof meets the bridge's floor, carry those edges' ends.
 */
async function locatedOutcome(f: ShellFixture, want: ShellExpectation): Promise<string[]> {
  try {
    const b = await buildShellDetailed(f);
    return [...invariantViolations(b, want), ...roofUndersideLines(b)];
  } catch (e) {
    return [throwsOutcome(errorMessage(e))];
  }
}

/** A courtyard's measured outcome. */
const courtyardOutcome = (f: ShellFixture): Promise<string[]> => outcome(f, COURTYARD_EXPECTED);

describe.each(COURTYARD_SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('random courtyards (journal decisions 115, 132 and 135): seed %i at %i cm storeys', (seed, h) => {
  it.each(randomCourtyardFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, f] as const))('%s keeps every invariant, or exactly its measured defect', async (name, f) => {
    expect(await courtyardOutcome(f)).toEqual(pinnedOutcome(COURTYARD_DEFECTS, seededKey(seed, h, name)));
  });
});

describe("the pin tables' causes (journal decisions 150, F4, and 156, F7)", () => {
  it.each([['courtyards', COURTYARD_DEFECTS], ['U shapes', U_DEFECTS], ['split bands', SPLIT_COURTYARD_DEFECTS]] as const)('every %s residue carries the class its signature reads', (_, pins) => {
    for (const [key, pin] of Object.entries(pins)) expect(pin && causeOf(key, pin.outcome), key).toBe(pin?.cause);
  });
});

describe('which splits the twin test exempts (covered-storey roofs decision 69, BSA.D377): those whose half the storey above wholly holds', () => {
  const slab = (rings: FixtureRing[]): SplitCourtyard => ({fixture: shellFixture('SplitCourt0', rings), split: {axis: 'x', at: 500}});
  const halves = [ring([0, 0, 500, 400], 0, 1, 45), ring([500, 0, 1000, 400], 0, 1, 45)];

  it('exempts a slab split under a box that holds its left half: a column beside a wing', () => {
    expect(holdsAHalf(slab([...halves, ring([0, 0, 500, 400], 1, 1, 45)]))).toBe(true);
  });

  it('exempts a split under a box that holds the right half', () => {
    expect(holdsAHalf(slab([...halves, ring([500, 0, 1000, 400], 1, 1, 45)]))).toBe(true);
  });

  it('exempts nothing where no storey stands above the split', () => {
    expect(holdsAHalf(slab(halves))).toBe(false);
  });

  it('exempts nothing where the storey above holds only part of a half', () => {
    expect(holdsAHalf(slab([...halves, ring([0, 0, 300, 400], 1, 1, 45)]))).toBe(false);
  });
});

describe.each(COURTYARD_SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('random split-band courtyards (journal decisions 150 and 151): seed %i at %i cm storeys', (seed, h) => {
  const draws = randomSplitCourtyards(seed, DRAWS_PER_SEED, h);

  // Holed roof decision 52: with no cut, a split Ring's buried shared wall is no part of the roof, so a split-band
  // layout at one pitch builds the shell its unsplit twin builds, by the canonical form (journal decision 124).
  // Covered-storey roofs decision 69 (BSA.D377) narrows it: a split whose half the storey above wholly holds turns a slab
  // with a box on it into a column beside a wing, so it is exempt, and every other split is asserted.
  const uniform = draws.filter(d => onePitch(d.fixture) && !holdsAHalf(d));
  it.each(uniform.map(d => [d.fixture.name, d] as const))('%s, at one pitch, with no half held by the storey above, builds its unsplit twin\'s canonical shell', async (_, d) => {
    const twin = unsplitTwin(d);
    const [a, b] = await Promise.all([buildShellDetailed(d.fixture), buildShellDetailed(twin)]);
    const diff = diffCanonical(canonicalOfShell(a.shell), canonicalOfShell(b.shell));
    expect(isEmptyDiff(diff) ? [] : diff).toEqual([]);
  });

  it.each(draws.map(d => [d.fixture.name, d.fixture] as const))('%s keeps every invariant, or exactly its measured defect', async (name, f) => {
    expect(await courtyardOutcome(f)).toEqual(pinnedOutcome(SPLIT_COURTYARD_DEFECTS, seededKey(seed, h, name)));
  });
});

describe.each(COURTYARD_SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('random U shapes (F50): seed %i at %i cm storeys', (seed, h) => {
  it.each(randomUFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, f] as const))('%s keeps every invariant, or exactly its measured defect', async (name, f) => {
    expect(await outcome(f, EXPECTED)).toEqual(pinnedOutcome(U_DEFECTS, seededKey(seed, h, name)));
  });
});

// ---- Journal decision 122's δ-nudge sweeps ------------------------------------------------------------------------

describe("journal decision 122's δ-nudges at 250 cm storeys: an apex or ridge a hair under, at or over the floor above", () => {
  it.each(nudgeFixtures().map(f => [f.name, f] as const))('%s keeps every invariant, or exactly its measured defect', async (name, f) => {
    expect(await outcome(f, EXPECTED)).toEqual(pinnedOutcome(NUDGE_DEFECTS, name));
  });
});

// ---- The named regression fixtures (journal decision 110) ---------------------------------------------------------

const near = (p: Vec3, q: Vec3): boolean => dist(p, q) <= SHELL_TOLERANCE_CM;

/**
 * C1's pinch at `p`: one ShellVertex whose faces are its sheets' faces, sheet by sheet, the sheets in order of lowest
 * face id. `below` says which faces form the sheet under the overhang (the lower walls and the upper Underside).
 */
function expectPinch(b: ShellBuild, p: Vec3, below: (f: number) => boolean): void {
  const v = b.shell.vertices.filter(x => near(x.p, p));
  expect(v, `one vertex at (${p})`).toHaveLength(1);
  const {faces, cells} = v[0];
  const sheets = [faces.filter(below), faces.filter(f => !below(f))];
  expect(sheets.map(s => s.length > 0)).toEqual([true, true]);
  const [first, second] = [...sheets].sort((a, c) => Math.min(...a) - Math.min(...c));
  expect(faces).toEqual([...first, ...second]);
  // Cells follow the same sheets, in the same order.
  const cellFaces = cells.map(c => b.shell.cells[c].face);
  const firstCells = cellFaces.findIndex(f => !first.includes(f));
  expect(cellFaces.slice(0, firstCells).every(f => first.includes(f))).toBe(true);
  expect(cellFaces.slice(firstCells).every(f => second.includes(f))).toBe(true);
}

describe.each(HEIGHTS)('C1: an upper wall flush over a lower reflex corner (journal decision 110) at %i cm storeys', h => {
  it('FlushOverReflex: one ShellVertex carries both sheets at the corner, and the overhang foot is two coincident ShellEdges', async () => {
    const b = await holds(flushOverReflexFixture(h));
    const tag = (f: number) => b.shell.faces[f].tag;
    const P: Vec3 = [300, 300, h], Q: Vec3 = [450, 300, h];
    expectPinch(b, P, f => (tag(f).kind === 'Wall' && tag(f).storey === 0) || tag(f).kind === 'Underside');
    const foot = b.shell.edges.filter(e => (near(e.a, P) && near(e.b, Q)) || (near(e.a, Q) && near(e.b, P)));
    expect(foot.map(e => e.kind).sort()).toEqual(['RingJunction', 'SoffitJunction']);
    expect(new Set(foot.map(e => [...e.v].sort().join(','))).size).toBe(1);
  });

  it.each(PINCH_SEEDS.map(([s, k]) => [`Seed${s}Fuzz${k}`, s, k] as const))('%s builds and keeps every invariant', async (_, s, k) => {
    await holds(seededFixture(s, k, h));
  });
});

describe.each(HEIGHTS)('C2: two caps sharing a long edge (journal decision 110) at %i cm storeys', h => {
  it(`Seed${CAP_CHAIN_SEED[0]}Fuzz${CAP_CHAIN_SEED[1]} builds and keeps every invariant, its cap chain merged`, async () => {
    const b = await holds(seededFixture(CAP_CHAIN_SEED[0], CAP_CHAIN_SEED[1], h));
    expect(b.union.clean.merged).toBeGreaterThan(0);
  });
});

describe.each(HEIGHTS)('C2 and F-D at %i cm storeys: the cap chain moves no vertex further than the bound', h => {
  it(`Seed${CAP_CHAIN_SEED[0]}Fuzz${CAP_CHAIN_SEED[1]} moves no vertex further than SHELL_TOLERANCE_CM`, async () => {
    const b = await holds(seededFixture(CAP_CHAIN_SEED[0], CAP_CHAIN_SEED[1], h));
    expect(b.union.clean.maxMoveCm).toBeLessThanOrEqual(SHELL_TOLERANCE_CM);
  });
});

// ---- Journal decision 143: the wire format's pitch ends -------------------------------------------------------------

describe("the wire format's pitch ends (journal decision 143): the sweep's box from 5 to 20 and from 70 to 75 degrees", () => {
  it.each(pitchEndFixtures().map(f => [f.name, f] as const))('%s keeps every invariant, or exactly its measured defect', async (name, f) => {
    expect(await outcome(f, EXPECTED)).toEqual(pinnedOutcome(PITCH_END_DEFECTS, name));
  });
});

// ---- Journal decision 122's reproducers, and decisions 135's and 140's ---------------------------------------------

describe("journal decision 122's fresh-seed reproducers, each cured", () => {
  // The cleaning's cures G1 and F-C (journal decision 122) were anchored here by a counter (`sheetTris`, `merged` above 0). Covered-storey
  // roofs decision 23's cut moved the unions of `Seed12Fuzz17`, `Seed8Fuzz73` and `Seed5Fuzz89`: a sweep of every roster at BSA.D404 finds
  // `sheetTris` 0 in all three at each height, and `merged` 0 in `Seed5Fuzz89`. Each is held clean by every invariant, and its test says
  // only that. `Seed5Fuzz46` (`sheetTris` 4 at each height) anchors G1's dropped and stitched sheet, and `Seed4Fuzz134` (`merged` 1, below)
  // the clustering.
  it.each([[250], [263], [300]] as const)('G1: Seed5Fuzz46 at %i cm, its unfused pillow dropped as a zero-volume sheet', async h => {
    expect((await holds(seededFixture(5, 46, h))).union.clean.sheetTris).toBeGreaterThan(0);
  });

  it.each([[12, 17, 250], [8, 73, 300]] as const)('Seed%iFuzz%i at %i cm builds and keeps every invariant', async (s, k, h) => {
    await holds(seededFixture(s, k, h));
  });

  it.each([[250], [263], [300]] as const)('Seed5Fuzz89 at %i cm builds and keeps every invariant', async h => {
    await holds(seededFixture(5, 89, h));
  });

  it('G3: Seed11Fuzz10 at 300 cm, a lattice square holding a hole of its Roof, split into pieces of one lattice index', async () => {
    const b = await holds(seededFixture(11, 10, 300));
    const keys = b.shell.cells.map(c => `${c.face}|${c.lattice}`);
    expect(keys.length).toBeGreaterThan(new Set(keys).size);
  });

  it.each([[false], [true]] as const)('G4: P61.866 at 263 cm (upper storey %s), a rake vertex 0.0089 cm from a lattice crossing in plan, 0.019 in 3D', async upper => {
    await holds(sweepFixture(61.866, upper, 263));
  });
});

describe("journal decision 135, F2: floor-standing holed hip solids' two cleanMesh refusals, cured", () => {
  it.each(F2_COURTYARDS.map(f => [f.name, f] as const))('%s keeps every invariant', async (_, f) => {
    expect(await courtyardOutcome(f)).toEqual([]);
  });
});

describe('near-touching islands (journal decision 150, F6)', () => {
  // Journal decision 163, N1: each pin is read by the fixture's own name.
  const cases = [1, 3, 5, 8, 12].flatMap(k => (['Aligned', 'Offset'] as const).map(kind => gapFixture(kind, k))).map(f => [f.name, f] as const);
  it.each(cases)('%s keeps every invariant, or exactly its measured defect', async (_, f) => {
    expect(await outcome(f, {genus: [0, 0], cheeks: 0})).toEqual(pinnedOutcome(GAP_DEFECTS, f.name));
  });
});

describe('a courtyard cut collinear with a jutting wall (journal decision 175, F55)', () => {
  it.each(courtyardJutFixtures().map(f => [f.name, f] as const))('%s keeps every invariant, or exactly its measured defect', async (_, f) => {
    expect(await courtyardOutcome(f)).toEqual(pinnedOutcome(COURTYARD_JUT_DEFECTS, f.name));
  });
});

describe('journal decision 140, F5: storeys joined by edge contact', () => {
  // WP5's review: storey 1's U stands on storey 0 by its wings, and its band touches storey 0 only along storey 0's
  // north eave, y = 400 at z = 250. The band's Underside runs straight past the U's inner corners there, so a Cell
  // corner at a corner lies inside a ShellEdge whose faces the corner's own triangle fans never reach.
  it('UpperUJoinedByEdgeContact keeps every invariant', async () => {
    await holds(UPPER_U_EDGE_CONTACT);
  });
});

// ---- The opt-in fuzz (journal decision 110, C4) ---------------------------------------------------------------------

/** A test-only seed setting: `a-b` or a comma list of seeds. */
function seedList(spec: string): number[] {
  if (!spec) return [];
  const range = /^(\d+)-(\d+)$/.exec(spec);
  if (range) return Array.from({length: Number(range[2]) - Number(range[1]) + 1}, (_, i) => Number(range[1]) + i);
  return spec.split(',').map(Number);
}

/** `SHELL_FUZZ_HEIGHTS`, a test-only setting: the opt-in fuzz's storey heights, a comma list, by default both heights. */
const FUZZ_HEIGHTS: number[] = process.env.SHELL_FUZZ_HEIGHTS ? process.env.SHELL_FUZZ_HEIGHTS.split(',').map(Number) : HEIGHTS;
const FUZZ_SEEDS = seedList(process.env.SHELL_FUZZ_SEEDS ?? '');
const COURT_FUZZ_SEEDS = seedList(process.env.SHELL_COURT_SEEDS ?? '');

if (FUZZ_SEEDS.length) {
  describe.each(FUZZ_SEEDS.flatMap(s => FUZZ_HEIGHTS.map(h => [s, h] as const)))('the opt-in fuzz: seed %i at %i cm storeys', (seed, h) => {
    it.each(randomFixtures(seed, Number(process.env.SHELL_FUZZ_COUNT ?? PER_SEED), h).map(f => [f.name, f] as const))('%s', async (_, f) => {
      await holds(f);
    });
  });
}

if (COURT_FUZZ_SEEDS.length) {
  describe.each(COURT_FUZZ_SEEDS.flatMap(s => FUZZ_HEIGHTS.map(h => [s, h] as const)))('the opt-in courtyard and U fuzz: seed %i at %i cm storeys', (seed, h) => {
    // Journal decision 150, F4: the opt-in run asserts against the same pins as the gated run.
    it.each(randomCourtyardFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, f] as const))('courtyard %s', async (name, f) => {
      expect(await courtyardOutcome(f)).toEqual(pinnedOutcome(COURTYARD_DEFECTS, seededKey(seed, h, name)));
    });
    it.each(randomUFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, f] as const))('U %s', async (name, f) => {
      expect(await outcome(f, EXPECTED)).toEqual(pinnedOutcome(U_DEFECTS, seededKey(seed, h, name)));
    });
    it.each(randomSplitCourtyardFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, f] as const))('split-band courtyard %s', async (name, f) => {
      expect(await courtyardOutcome(f)).toEqual(pinnedOutcome(SPLIT_COURTYARD_DEFECTS, seededKey(seed, h, name)));
    });
  });
}

// ---- F37 ------------------------------------------------------------------------------------------------------------

describe('F37: a Cell corner is placed in the fan by its bisector', () => {
  it('builds the [0, 0, 600, 400] box gabled on y = 0 at 26.574 degrees, its rake apex 0.059 cm over z = 450', async () => {
    const b = await holds(sweepFixture(26.574, false));
    const {vertices, netEdges} = b.shell;
    const apex = vertices.filter(v => Math.abs(v.p[0] - 300) <= SHELL_TOLERANCE_CM && Math.abs(v.p[1]) <= SHELL_TOLERANCE_CM)
      .sort((p, q) => q.p[2] - p.p[2])[0];
    expect(apex.p[2] - 450).toBeCloseTo(0.0586, 3);
    // Its two Verge NetEdges are 0.131 cm long, under the 17 cm the 1e-4 rad nudge needed.
    const verges = apex.edges.map(e => netEdges[e]).filter(n => n.kind === 'Verge');
    expect(verges).toHaveLength(2);
    for (const n of verges) {
      const o = vertices[n.v[0] === apex.id ? n.v[1] : n.v[0]].p;
      expect(dist(o, apex.p)).toBeCloseTo(0.131, 3);
    }
    expect(apex.cells.length).toBeGreaterThan(0);
  });

  it('points strictly inside a corner at any angle, a straight or reflex one included', () => {
    const n: Vec3 = [0, 0, 1];
    const pos: Vec3[] = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [-10, 0, 0], [0, -10, 0], [10, 0.001, 0]];
    const corner = (prev: number, next: number): Vec3 =>
      cornerBisector({id: 0, face: 0, lattice: [0, 0], polygon: [], corners: [prev, 0, next], sides: [], whole: false, source: null}, 0, pos, n);
    // Leaving along +x, arriving from +y: a right angle, bisected at 45 degrees.
    const right = corner(2, 1);
    expect(right[0]).toBeCloseTo(Math.SQRT1_2, 9);
    expect(right[1]).toBeCloseTo(Math.SQRT1_2, 9);
    // Leaving along +x, arriving from -x: straight, bisected along +y.
    expect(dot3(corner(3, 1), [0, 1, 0])).toBeCloseTo(1, 9);
    // Leaving along +x, arriving from -y: reflex (270 degrees), bisected along (-1, 1).
    const reflex = corner(4, 1);
    expect(reflex[0]).toBeCloseTo(-Math.SQRT1_2, 9);
    expect(reflex[1]).toBeCloseTo(Math.SQRT1_2, 9);
    // A corner of 1e-4 rad: the bisector still lies strictly between its sides.
    const thin = corner(5, 1);
    expect(thin[1]).toBeGreaterThan(0);
    expect(thin[1] / thin[0]).toBeLessThan(0.001 / 10);
  });
});

// ---- Journal decisions 146 and 148: the widened pitch sweep ---------------------------------------------------------

describe('the widened pitch sweep (journal decisions 146 and 148, F3): every roster fixture over [7, 75] degrees, uniform and in mixed pairs', () => {
  const cases = rosterPitchCases(SHELL_FIXTURES);

  it('has 130 cases per roster fixture', () => {
    expect(cases).toHaveLength(130 * SHELL_FIXTURES.length);
  });

  it.each(cases.map(c => [c.name, c] as const))('%s keeps every invariant, or exactly its measured defect', async (name, c) => {
    expect(await locatedOutcome(c.fixture, {genus: rosterGenus(c.roster), cheeks: 0})).toEqual(pinnedOutcome(ROSTER_PITCH_DEFECTS, name));
  });
});

// ---- Journal decision 156, F6 and F7: every pinned case on the default run, and the two new signatures -------------

/**
 * Journal decision 156, F6: the default run asserts every pinned case of the seeded generators, building the pinned
 * cases themselves rather than their whole generators, so a pin the gated seeds do not reach is still held. The
 * opt-in path (`SHELL_COURT_SEEDS`) stays for discovering new failures.
 */
/** A seeded generator's case by its pin key, `s<seed>h<height>/<name>`. */
const seededCase = (gen: (seed: number, count: number, h: number) => ShellFixture[], key: string): ShellFixture => {
  const m = /^s(\d+)h(\d+)\/(.+)$/.exec(key);
  if (!m) throw new Error(`a pin key ${key} names no seed, height and case`);
  const f = gen(Number(m[1]), DRAWS_PER_SEED, Number(m[2])).find(x => x.name === m[3]);
  if (!f) throw new Error(`no case ${key}`);
  return f;
};

describe('every pinned case of the seeded generators, built on the default run (journal decision 156, F6)', () => {
  const tables = [
    ['courtyard', COURTYARD_DEFECTS, randomCourtyardFixtures, COURTYARD_EXPECTED],
    ['U shape', U_DEFECTS, randomUFixtures, EXPECTED],
    ['split-band courtyard', SPLIT_COURTYARD_DEFECTS, randomSplitCourtyardFixtures, COURTYARD_EXPECTED],
  ] as const;
  const cases = tables.flatMap(([kind, pins, gen, want]) => Object.entries(pins).map(([key, pin]) => [`${kind} ${key}`, key, pin?.outcome ?? [], gen, want] as const));
  it.each(cases)('%s: exactly its pin', async (_, key, pin, gen, want) => {
    expect(await outcome(seededCase(gen, key), want)).toEqual(pin);
  });
});

/**
 * WP-G2 (gable rise decision 3, journal decision 206): the pinned cases decision 3 cured. Each was a whole-wall gable
 * over a wall its Rings disagree on, and is now a hip with a rise.
 * - Promoted: clean by every invariant, with no conflict, and the rise's height oracle (decision 19) held. Not pinned
 *   any more, so they are built here by name, since the gated seeds do not reach them.
 * - Re-pinned by their conflicts (`GABLE_RISE_CONFLICTS`, `GABLE_RISE_SPLIT_CONFLICTS`): clean by every invariant and
 *   the oracle, with exactly their F69 conflicts.
 */
const PROMOTED_BY_GABLE_RISES: readonly SeededKey<'Court7' | 'Court23'>[] = [
  's4h250/Court7', 's4h263/Court7', 's4h300/Court7', 's6h250/Court23', 's6h263/Court23', 's6h300/Court23',
];

/**
 * Holed roof decision 48: the cases the holed roof cured, unpinned (each kept in `COURTYARD_DEFECTS` as a comment), so
 * each is built here by name and asserts what it builds: clean by every invariant at genus 1. Each was a cut-piece
 * overshoot or a Cheek on or beside the courtyard cut.
 */
const CURED_BY_HOLED_ROOF: readonly SeededKey<CourtName>[] = [
  's2h250/Court15', 's2h263/Court15', 's2h300/Court15', 's7h250/Court14', 's7h250/Court38', 's7h263/Court14', 's7h263/Court38',
  's7h300/Court14', 's7h300/Court38', 's12h250/Court1', 's12h263/Court1', 's12h300/Court1', 's13h250/Court9', 's13h250/Court13',
  's13h250/Court21', 's13h263/Court9', 's13h263/Court13', 's13h263/Court21', 's13h300/Court9', 's13h300/Court13', 's13h300/Court21',
];

describe('the cases the holed roof cured (holed roof decision 48)', () => {
  it.each(CURED_BY_HOLED_ROOF.map(k => [k] as const))('%s: clean, and no longer pinned', async key => {
    expect(COURTYARD_DEFECTS[key]).toBeUndefined();
    expect(await courtyardOutcome(seededCase(randomCourtyardFixtures, key))).toEqual([]);
  });
});

/**
 * Covered-storey roofs decision 14 (BSA.D375, BSA.D378): the cases whose F69 conflicts it cured. A covered gable no longer
 * stands on the wall top the storey above covers, so each reports no conflict; its pin is gone from
 * `GABLE_RISE_CONFLICTS` or `GABLE_RISE_SPLIT_CONFLICTS`, and each is built here by name, since the gated seeds do not
 * reach them: no conflict, its rises on the height oracle, and clean by every invariant where it has no defect pin.
 */
const CURED_BY_COVERED_STOREY_ROOFS: readonly SeededKey<CourtName>[] = [
  's1h250/Court14', 's1h263/Court25', 's1h263/Court14', 's1h300/Court14', 's1h300/Court25', 's2h250/Court14', 's2h250/Court3',
  's2h300/Court14', 's5h263/Court34', 's5h300/Court34', 's9h250/Court0', 's9h250/Court27', 's9h263/Court27', 's9h300/Court0',
  's9h300/Court27', 's10h250/Court15', 's10h263/Court15', 's10h300/Court15', 's10h250/Court18', 's10h263/Court18',
  's10h300/Court18', 's11h250/Court35', 's11h263/Court35', 's11h300/Court35', 's12h250/Court2', 's12h263/Court2', 's12h300/Court2',
  // Cured by covered-storey roofs decision 23 (BSA.F132): the rim a cut leaves of a gable under the storey above's flush wall is Internal, so it contests no wall's identity.
  's1h250/Court25', 's2h250/Court29', 's2h300/Court29', 's5h250/Court34', 's7h250/Court22', 's7h263/Court22', 's7h300/Court22', 's9h263/Court0',
];

const SPLITS_CURED_BY_COVERED_STOREY_ROOFS: readonly SeededKey<SplitCourtName>[] = [
  's1h250/SplitCourt13', 's1h250/SplitCourt14', 's1h300/SplitCourt13', 's1h250/SplitCourt1', 's1h300/SplitCourt1', 's2h250/SplitCourt11',
  's2h300/SplitCourt11', 's2h250/SplitCourt29', 's2h300/SplitCourt29', 's2h250/SplitCourt10', 's2h263/SplitCourt10', 's2h300/SplitCourt10',
  's7h250/SplitCourt9', 's5h250/SplitCourt29', 's13h250/SplitCourt30', 's1h300/SplitCourt20',
];

describe('the conflicts covered-storey roofs decision 14 cured (BSA.D375, BSA.D378)', () => {
  const cases = [
    ...CURED_BY_COVERED_STOREY_ROOFS.map(k => [k, randomCourtyardFixtures, GABLE_RISE_CONFLICTS[k], COURTYARD_DEFECTS[k]?.outcome] as const),
    ...SPLITS_CURED_BY_COVERED_STOREY_ROOFS.map(k => [k, randomSplitCourtyardFixtures, GABLE_RISE_SPLIT_CONFLICTS[k], SPLIT_COURTYARD_DEFECTS[k]?.outcome] as const),
  ];
  it.each(cases)('%s: no longer pinned for a conflict: no conflict, its rises on the height oracle, clean where it has no defect pin', async (key, gen, pinnedConflicts, pinnedDefect) => {
    expect(pinnedConflicts).toBeUndefined();
    const b = await buildShellDetailed(seededCase(gen, key));
    if (pinnedDefect === undefined) expect(invariantViolations(b, COURTYARD_EXPECTED)).toEqual([]);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
    expect(b.shell.report.conflicts).toEqual([]);
  });
});

describe("gable rise decision 3's cured cases (WP-G2, journal decision 206)", () => {
  it.each(PROMOTED_BY_GABLE_RISES.map(k => [k] as const))('%s: promoted: clean, no conflict, its rise on the height oracle', async key => {
    expect(COURTYARD_DEFECTS[key]).toBeUndefined();
    const b = await buildShellDetailed(seededCase(randomCourtyardFixtures, key));
    expect(invariantViolations(b, COURTYARD_EXPECTED)).toEqual([]);
    expect(b.shell.report.conflicts).toEqual([]);
    expect(b.union.plans.some(p => p.rises?.length)).toBe(true);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
  });

  // Journal decision 220: a case it worsened (s10 Court18 at 263 and 300) also holds a defect pin; its invariants are
  // then exactly that pin's outcome, and its conflicts are still asserted here.
  const conflicted = [
    ...Object.entries(GABLE_RISE_CONFLICTS).map(([k, c]) => [k, randomCourtyardFixtures, c ?? [], COURTYARD_DEFECTS[k as keyof typeof COURTYARD_DEFECTS]?.outcome ?? []] as const),
    ...Object.entries(GABLE_RISE_SPLIT_CONFLICTS).map(([k, c]) => [k, randomSplitCourtyardFixtures, c ?? [], SPLIT_COURTYARD_DEFECTS[k as keyof typeof SPLIT_COURTYARD_DEFECTS]?.outcome ?? []] as const),
  ];
  it.each(conflicted)('%s: re-pinned: clean or its defect pin, its rise on the height oracle, exactly its conflicts', async (key, gen, conflicts, invariants) => {
    const b = await buildShellDetailed(seededCase(gen, key));
    expect(invariantViolations(b, COURTYARD_EXPECTED)).toEqual(invariants);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
    expect(b.shell.report.conflicts).toEqual(conflicts);
  });
});

/**
 * Journal decision 156, F7: the two signatures the seeds 7 to 14 measurement found that no earlier pin holds, enrolled
 * as named cases on the default run. Their pins are in the tables above too, where the opt-in run reads them.
 * - s11 Court35 at 250 and 300: a Cell corner that lies in no triangle of its face's fan. **Cured by gable rise decision
 *   3 (WP-G2)**: the wall under it is a hip with a rise, so the class is left with no member. Its cure is held here.
 * - s7h250 SplitCourt9: a Gable-Wall edge, a gable's rake meeting a wall at the storey above's plate, Unclassified.
 */
describe("decision 156, F7's two new signatures", () => {
  it.each([[250], [300]] as const)('s11h%i/Court35: its Cell-fan throw is cured by gable rise decision 3', async h => {
    const f = randomCourtyardFixtures(11, DRAWS_PER_SEED, h).find(x => x.name === 'Court35');
    if (!f) throw new Error('no Court35');
    expect(await courtyardOutcome(f)).toEqual([]);
    expect(COURTYARD_DEFECTS[seededKey(11, h, 'Court35')]).toBeUndefined();
  });

  // Cured by journal decisions 243 to 245 (WP-L2): a covered rise is built where its Gable met the Wall, and the
  // Unclassified Edges are gone; its conflicts, which that rule re-pinned, are cured by covered-storey roofs decision 14.
  it('s7h250/SplitCourt9: its Gable-Wall Unclassified Edges are cured by journal decision 243', async () => {
    const f = randomSplitCourtyardFixtures(7, DRAWS_PER_SEED, 250).find(x => x.name === 'SplitCourt9');
    if (!f) throw new Error('no SplitCourt9');
    expect(await courtyardOutcome(f)).toEqual([]);
    expect(SPLIT_COURTYARD_DEFECTS[seededKey(7, 250, 'SplitCourt9')]).toBeUndefined();
  });
});

// ---- Journal decisions 243 to 245 (WP-L2): covered rises' cures and the defects they reach ---------------------------

/** Promoted by journal decisions 243 to 245: clean by every invariant, with no conflict, and the height oracle held. */
const PROMOTED_BY_COVERED_RISES: readonly SeededKey<'Court4'>[] = ['s8h250/Court4', 's8h263/Court4', 's8h300/Court4'];

/**
 * Journal decision 245: the two smallest inputs of the pinned cases decision 243's rule 3 reaches, each a class with its
 * own open item, enrolled so whoever fixes the courtyard cut or Cell laying has a small case. Each pin is its exact
 * outcome, as the seeded cases' are.
 */
const COVERED_RISE_REPRODUCERS: readonly [ShellFixture, CausedPin][] = [
  // `COVERED_RISE_ON_HOLE_LINE`: cured by journal decision 272 (WP-C3): its surviving Internal cut face was a tuck's lower
  // layer, now labelled Tuck; clean, asserted below. Was: survivingInternal 1 and 3 Unclassified Edges, the cut-piece
  // overshoot's text.
  // Re-pinned by journal decision 272 (WP-C3): its tucked Cheek is labelled Tuck and it builds; what remains is its
  // exposed Cheek, the Cheek class's fact (journal decision 260). Was: "throws: vertex 265 at (300, 250, 550): two Cells
  // run the same way along one NetEdge".
  // `COVERED_RISE_CELL_CLASH`: cured by the holed roof (holed roof decision 48): its Cheek and its tuck stood on the
  // courtyard cut, and with no cut it builds clean with no tuck, the mirror image of its x-mirror (tests/tuck.test.ts).
  // Was: "cheeks 1, expected 0, at (450, 250, 500)".
];

describe('journal decisions 243 to 245: covered rises (WP-L2)', () => {
  it.each(PROMOTED_BY_COVERED_RISES.map(k => [k] as const))('%s: promoted: clean, no conflict, its rises on the height oracle', async key => {
    expect(COURTYARD_DEFECTS[key]).toBeUndefined();
    const b = await buildShellDetailed(seededCase(randomCourtyardFixtures, key));
    expect(invariantViolations(b, COURTYARD_EXPECTED)).toEqual([]);
    expect(b.shell.report.conflicts).toEqual([]);
    expect(b.union.plans.some(p => p.rises?.length)).toBe(true);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
  });

  it.each(COVERED_RISE_REPRODUCERS.map(([f, pin]) => [f.name, f, pin] as const))('%s: exactly its pin, of the class its seeded case carries', async (_, f, pin) => {
    expect(await courtyardOutcome(f)).toEqual(pin.outcome);
    expect(causeOf(`s0h${f.storeyHeight}/${f.name}`, pin.outcome)).toBe(pin.cause);
  });

  // Holed roof decision 48: the tuck journal decision 272 labelled stood on the courtyard cut, which is gone.
  it.each([COVERED_RISE_ON_HOLE_LINE, COVERED_RISE_CELL_CLASH].map(f => [f.name, f] as const))('%s: clean, with no tuck, on the holed roof', async (_, f) => {
    expect(await courtyardOutcome(f)).toEqual([]);
    expect((await buildShellDetailed(f)).shell.report.tucks).toBe(0);
  });
});

// ---- Journal decisions 264, 266, 267 and 272, F84 and F87 (WP-C1, WP-C3): the tuck's Cell-laying throws, cured ---------

/**
 * Journal decision 266, the user's ruling: a test must not be green because it asserts a defect. Each case below is a
 * split-band courtyard that threw in Cell laying from WP-C1 (journal decision 264) until journal decision 272 (WP-C3)
 * labelled the union's tucks (BSA.F87), and each test asserts that it builds. They were red until that cure.
 * - 7 threw "reads ShellEdge n, its NetEdge -1"; `s13h250/SplitCourt38` and `s13h300/SplitCourt38` threw "two Cells
 *   run the same way along one NetEdge". Both texts were one tuck's, the lattice falling differently on it (BSA.F87).
 * The seeds are the opt-in range's, so each case is built by name on the default run.
 */
const CURED_SPLIT_COURTS: readonly SeededKey<SplitCourtName>[] = [
  's6h250/SplitCourt8', 's6h263/SplitCourt8', 's6h300/SplitCourt8', 's12h250/SplitCourt20', 's12h300/SplitCourt20', 's13h263/SplitCourt38', 's13h300/SplitCourt11',
  's13h250/SplitCourt38', 's13h300/SplitCourt38',
];

/**
 * Holed roof decision 48: the cases whose tuck stood on the courtyard cut. With no cut they have none, and build clean;
 * the others keep theirs, labelled.
 */
const TUCKS_GONE_WITH_THE_CUT: ReadonlySet<string> = new Set([
  's6h250/SplitCourt8', 's6h263/SplitCourt8', 's6h300/SplitCourt8', 's12h250/SplitCourt20', 's12h300/SplitCourt20', 's13h300/SplitCourt11',
  's10h250/Court35', 's10h263/Court35', 's10h300/Court35',
]);

describe('ISSUE-building-shell-union-tuck.md: the split-band courtyards a tuck made throw in Cell laying build', () => {
  it.each(CURED_SPLIT_COURTS.map(k => [k] as const))('split-band courtyard %s builds', async key => {
    const b = await buildShellDetailed(seededCase(randomSplitCourtyardFixtures, key));
    expect(b.shell.cells.length).toBeGreaterThan(0);
    expect(b.shell.report.tucks > 0).toBe(!TUCKS_GONE_WITH_THE_CUT.has(key));
  });
});

/**
 * Journal decision 272 (WP-C3): the opt-in range's pinned cases the tuck pass cured, unpinned, so each asserts what it
 * builds on the default run: clean by every invariant, its tuck labelled.
 */
type CuredCase = readonly [kind: string, key: string, gen: (seed: number, count: number, h: number) => ShellFixture[], want: ShellExpectation];
const CURED_BY_TUCKS: readonly CuredCase[] = [
  ...['s10h250/Court35', 's10h263/Court35', 's10h300/Court35'].map((k): CuredCase => ['courtyard', k, randomCourtyardFixtures, COURTYARD_EXPECTED]),
  ...['s6h263/U8', 's6h300/U8'].map((k): CuredCase => ['U shape', k, randomUFixtures, EXPECTED]),
];

describe('ISSUE-building-shell-union-tuck.md: the pinned cases the tuck pass cured are clean', () => {
  it.each(CURED_BY_TUCKS.map(([kind, key, gen, want]) => [`${kind} ${key}`, key, gen, want] as const))('%s', async (_, key, gen, want) => {
    const b = await buildShellDetailed(seededCase(gen, key));
    expect(invariantViolations(b, want)).toEqual([]);
    expect(b.shell.report.tucks > 0).toBe(!TUCKS_GONE_WITH_THE_CUT.has(key));
  });
});
