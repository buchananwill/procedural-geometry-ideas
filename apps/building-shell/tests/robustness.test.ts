// Journal decisions 101, 108 and 110: step 4 must build on any valid union. Every case here is built and checked
// against spec decision 32's invariants (`invariantViolations`):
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
//
// Covered-storey roofs decision 35 (BSA.D431): every test here that builds a generated layout builds it with crickets off (`tests/cricket-free.ts`),
// so each holds every invariant but decision 76's, and asserts that its cricket-free shell holds an inverse ridge exactly when its layout is
// named in `CRICKET_SWEEP_CASES`. The one test that builds with crickets on is FlushOverReflex's cricket. The opt-in fuzz builds cricket-free
// too, but asserts no list: its seeds lie beyond the gated ones, which the list names (`beyondTheList`). Each layout is made by `layout` or
// `seededLayout` as the tests are collected, so the last describe can assert that every layout the list names is one a test builds.
import {writeFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {errorMessage} from '../src/errors.ts';
import {SHELL_FIXTURES, STOREY_HEIGHT_CM, ShellFixture} from '../src/fixture.ts';
import {ShellBuild, buildShellDetailed} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {
  CRICKETS_OFF, Layout, LAYOUTS, beyondTheList, buildCricketFree, cricketFreeInvariants, cricketFreeOutcome, layout, lazyLayout,
} from './cricket-free.ts';
import {
  CAP_CHAIN_SEED, COVERED_RISE_CELL_CLASH, CRICKET_SWEEP_CASES, LISTED_CRICKET_GROUPS, DRAWS_PER_SEED, COVERED_RISE_ON_HOLE_LINE, PINCH_SEEDS, REVIEWER_STOREY_HEIGHT_CM, cricketCaseKey, cricketKey, drawnCricketKey,
  flushOverReflexFixture, gridFixtures, nudgeFixtures, randomCourtyardFixtures,
  F2_COURTYARDS, UPPER_U_EDGE_CONTACT, courtyardJutFixtures, gapFixture, pitchEndFixtures, randomFixtures, randomSplitCourtyardFixtures, randomSplitCourtyards, randomUFixtures, rosterPitchCases, seededFixture, sweepFixture,
  sweepFixtures, holdsAHalf, onePitch, unsplitTwin, type CourtName, type CricketKey, type SeededGenerator, type SeededGroup, type SplitCourtName, type SplitCourtyard,
} from './robustness-fixtures.ts';
import {canonicalOfShell, diffCanonical, isEmptyDiff} from '../src/wire/canonical.ts';
import {
  COURTYARD_DEFECTS, COURTYARD_JUT_DEFECTS, GABLE_RISE_CONFLICTS, GABLE_RISE_SPLIT_CONFLICTS, GAP_DEFECTS, NUDGE_DEFECTS, PITCH_END_DEFECTS, ROSTER_PITCH_DEFECTS,
  SPLIT_COURTYARD_DEFECTS, SeededKey, U_DEFECTS, seededKey,
} from './residue-pins.ts';
import {RISE_ORACLE_TOL_CM, riseOracle} from './rise-oracle.ts';
import {planStorey} from '../src/storey.ts';
import {CausedPin, PinOutcome, causeOf, pinnedOutcome} from './pin-table.ts';
import {rosterGenus} from './roster-genus.ts';
import {FixtureRing, ring} from '../src/fixture.ts';
import {ShellExpectation, invariantViolations, inverseRidgeViolations, roofUndersideLines} from './shell-invariants.ts';
import {near} from './shell-queries.ts';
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

/** The layout of a regression case: keyed by its name and storey height (`cricketKey`). */
const regressLayout = (f: ShellFixture): Layout => layout(f, cricketKey('regress', f));

/** A cricket-free build that keeps every invariant but decision 76's and agrees with `CRICKET_SWEEP_CASES`: the build. */
const holds = async (l: Layout, want: ShellExpectation = EXPECTED): Promise<ShellBuild> => {
  const {b, listed} = await buildCricketFree(l);
  expect([...cricketFreeInvariants(b, want), ...listed]).toEqual([]);
  return b;
};

describe.each(HEIGHTS)('the pitch sweep (journal decision 101, F36 and F37) at %i cm storeys: 20 to 70 degrees in 0.173 degree steps', h => {
  const cases = sweepFixtures(h);

  it('has all 580 of the reviewer\'s cases', () => {
    expect(cases).toHaveLength(580);
  });

  it.each(cases.map(f => [f.name, layout(f, cricketKey('sweep', f))] as const))('%s builds and keeps every invariant', async (_, l) => {
    await holds(l);
  });
});

describe('the pitch by storey-height grid (journal decision 108): 250 to 300 cm by 20 to 70 degrees', () => {
  const cases = gridFixtures();

  it('has 612 cases', () => {
    expect(cases).toHaveLength(612);
  });

  it.each(cases.map(f => [f.name, layout(f, cricketKey('grid', f))] as const))('%s builds and keeps every invariant', async (_, l) => {
    await holds(l);
  });
});

describe.each(SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('the random Ring fixtures (journal decision 110, C4): seed %i at %i cm storeys', (seed, h) => {
  it.each(randomFixtures(seed, PER_SEED, h).map(f => [f.name, layout(f, drawnCricketKey('random', seed, f))] as const))('%s builds and keeps every invariant', async (_, l) => {
    await holds(l);
  });
});

// ---- Random courtyards (journal decision 115) -----------------------------------------------------------------------

/** The courtyard seeds gated on every run, 40 fixtures each, at both storey heights. */
const COURTYARD_SEEDS = [1, 2];

/** A courtyard runs from the ground to the sky: genus 1. */
const COURTYARD_EXPECTED: ShellExpectation = {genus: 1, cheeks: 0};

/** A courtyard's cricket-free outcome. */
const courtyardOutcome = (l: Layout): Promise<string[]> => cricketFreeOutcome(l, COURTYARD_EXPECTED);

describe.each(COURTYARD_SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('random courtyards (journal decisions 115, 132 and 135): seed %i at %i cm storeys', (seed, h) => {
  it.each(randomCourtyardFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, layout(f, drawnCricketKey('courtyard', seed, f))] as const))('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await courtyardOutcome(l)).toEqual(pinnedOutcome(COURTYARD_DEFECTS, seededKey(seed, h, name)));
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
  const layouts = draws.map(d => layout(d.fixture, drawnCricketKey('splitband', seed, d.fixture)));
  const uniform = draws.flatMap((d, i) => (onePitch(d.fixture) && !holdsAHalf(d) ? [[d, layouts[i]] as const] : []));
  it.each(uniform.map(([d, l]) => [d.fixture.name, d, l] as const))('%s, at one pitch, with no half held by the storey above, builds its unsplit twin\'s canonical shell', async (_, d, l) => {
    const twin = unsplitTwin(d);
    const [a, b] = await Promise.all([buildCricketFree(l), buildShellDetailed(twin, CRICKETS_OFF)]);
    expect(a.listed).toEqual([]);
    const diff = diffCanonical(canonicalOfShell(a.b.shell), canonicalOfShell(b.shell));
    expect(isEmptyDiff(diff) ? [] : diff).toEqual([]);
  });

  it.each(draws.map((d, i) => [d.fixture.name, layouts[i]] as const))('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await courtyardOutcome(l)).toEqual(pinnedOutcome(SPLIT_COURTYARD_DEFECTS, seededKey(seed, h, name)));
  });
});

describe.each(COURTYARD_SEEDS.flatMap(s => HEIGHTS.map(h => [s, h] as const)))('random U shapes (F50): seed %i at %i cm storeys', (seed, h) => {
  it.each(randomUFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, layout(f, drawnCricketKey('ushape', seed, f))] as const))('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await cricketFreeOutcome(l, EXPECTED)).toEqual(pinnedOutcome(U_DEFECTS, seededKey(seed, h, name)));
  });
});

// ---- Journal decision 122's δ-nudge sweeps ------------------------------------------------------------------------

describe("journal decision 122's δ-nudges at 250 cm storeys: an apex or ridge a hair under, at or over the floor above", () => {
  it.each(nudgeFixtures().map(f => [f.name, layout(f, cricketKey('nudge', f))] as const))('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await cricketFreeOutcome(l, EXPECTED)).toEqual(pinnedOutcome(NUDGE_DEFECTS, name));
  });
});

// ---- The named regression fixtures (journal decision 110) ---------------------------------------------------------


describe.each(HEIGHTS)('C1: an upper wall flush over a lower reflex corner (journal decision 110) at %i cm storeys', h => {
  it('FlushOverReflex: a cricket stands on the overhang foot, a roof against the wall above it, and the foot is one SoffitJunction (its pinch vertex is `vertices.test.ts`\'s)', async () => {
    // Built with crickets on, the default: the test reads the cricket the layout takes, so it is not a cricket-free sweep (decision 35).
    const b = await buildShellDetailed(flushOverReflexFixture(h));
    expect(invariantViolations(b, EXPECTED)).toEqual([]);
    const P: Vec3 = [300, 300, h], Q: Vec3 = [450, 300, h];
    // Before the crickets (covered-storey roofs decision 26) the foot was two coincident ShellEdges, a RingJunction and a SoffitJunction: the roof met the wall above in a level trough.
    const [c, ...rest] = b.union.plans.flatMap(p => p.crickets ?? []);
    expect(rest).toEqual([]);
    expect([c.junction.line.axis, c.junction.line.at, c.junction.lo, c.junction.hi, c.junction.z]).toEqual(['y', 300, 300, 450, 0]);
    const foot = b.shell.edges.filter(e => (near(e.a, P) && near(e.b, Q)) || (near(e.a, Q) && near(e.b, P)));
    expect(foot.map(e => e.kind)).toEqual(['SoffitJunction']);
  });

  // Decision 35: built crickets off, FlushOverReflex holds the trough its cricket covers, and its list entry is checked nowhere else.
  const cricketFree = regressLayout(flushOverReflexFixture(h));
  it('built crickets off, FlushOverReflex holds the trough CRICKET_SWEEP_CASES names', async () => {
    expect((await buildCricketFree(cricketFree)).listed).toEqual([]);
  });

  it.each(PINCH_SEEDS.map(([s, k]) => [`Seed${s}Fuzz${k}`, regressLayout(seededFixture(s, k, h))] as const))('%s builds and keeps every invariant', async (_, l) => {
    await holds(l);
  });
});

describe.each(HEIGHTS)('C2: two caps sharing a long edge (journal decision 110) at %i cm storeys', h => {
  const capChain = regressLayout(seededFixture(CAP_CHAIN_SEED[0], CAP_CHAIN_SEED[1], h));

  it(`Seed${CAP_CHAIN_SEED[0]}Fuzz${CAP_CHAIN_SEED[1]} builds and keeps every invariant, its cap chain merged`, async () => {
    const b = await holds(capChain);
    expect(b.union.clean.merged).toBeGreaterThan(0);
  });
});

describe.each(HEIGHTS)('C2 and F-D at %i cm storeys: the cap chain moves no vertex further than the bound', h => {
  const capChain = regressLayout(seededFixture(CAP_CHAIN_SEED[0], CAP_CHAIN_SEED[1], h));

  it(`Seed${CAP_CHAIN_SEED[0]}Fuzz${CAP_CHAIN_SEED[1]} moves no vertex further than SHELL_TOLERANCE_CM`, async () => {
    const b = await holds(capChain);
    expect(b.union.clean.maxMoveCm).toBeLessThanOrEqual(SHELL_TOLERANCE_CM);
  });
});

// ---- Journal decision 143: the wire format's pitch ends -------------------------------------------------------------

describe("the wire format's pitch ends (journal decision 143): the sweep's box from 5 to 20 and from 70 to 75 degrees", () => {
  it.each(pitchEndFixtures().map(f => [f.name, layout(f, cricketKey('pitchend', f))] as const))('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await cricketFreeOutcome(l, EXPECTED)).toEqual(pinnedOutcome(PITCH_END_DEFECTS, name));
  });
});

// ---- Journal decision 122's reproducers, and decisions 135's and 140's ---------------------------------------------

describe("journal decision 122's fresh-seed reproducers, each cured", () => {
  // The cleaning's cures G1 and F-C (journal decision 122) were anchored here by a counter (`sheetTris`, `merged` above 0). Covered-storey
  // roofs decision 23's cut moved the unions of `Seed12Fuzz17`, `Seed8Fuzz73` and `Seed5Fuzz89`: a sweep of every roster at BSA.D404 finds
  // `sheetTris` 0 in all three at each height, and `merged` 0 in `Seed5Fuzz89`. Each is held clean by every invariant, and its test says
  // only that. `Seed5Fuzz46` (`sheetTris` 4 at each height) anchors G1's dropped and stitched sheet, and `Seed4Fuzz134` (`merged` 1, below)
  // the clustering.
  it.each([250, 263, 300].map(h => [h, regressLayout(seededFixture(5, 46, h))] as const))('G1: Seed5Fuzz46 at %i cm, its unfused pillow dropped as a zero-volume sheet', async (_, l) => {
    expect((await holds(l)).union.clean.sheetTris).toBeGreaterThan(0);
  });

  it.each([[12, 17, 250], [8, 73, 300]].map(([s, k, h]) => [s, k, h, regressLayout(seededFixture(s, k, h))] as const))('Seed%iFuzz%i at %i cm builds and keeps every invariant', async (_s, _k, _h, l) => {
    await holds(l);
  });

  it.each([250, 263, 300].map(h => [h, regressLayout(seededFixture(5, 89, h))] as const))('Seed5Fuzz89 at %i cm builds and keeps every invariant', async (_, l) => {
    await holds(l);
  });

  const seed11Fuzz10 = regressLayout(seededFixture(11, 10, 300));
  it('G3: Seed11Fuzz10 at 300 cm, a Roof with a hole, builds and keeps every invariant', async () => {
    await holds(seed11Fuzz10);
  });

  it.each([false, true].map(upper => [upper, regressLayout(sweepFixture(61.866, upper, 263))] as const))('G4: P61.866 at 263 cm (upper storey %s), a steep Roof rake, builds and keeps every invariant', async (_, l) => {
    await holds(l);
  });
});

describe("journal decision 135, F2: floor-standing holed hip solids' two cleanMesh refusals, cured", () => {
  it.each(F2_COURTYARDS.map(f => [f.name, regressLayout(f)] as const))('%s keeps every invariant', async (_, l) => {
    expect(await courtyardOutcome(l)).toEqual([]);
  });
});

describe('near-touching islands (journal decision 150, F6)', () => {
  // Journal decision 163, N1: each pin is read by the fixture's own name.
  const cases = [1, 3, 5, 8, 12].flatMap(k => (['Aligned', 'Offset'] as const).map(kind => gapFixture(kind, k))).map(f => [f.name, regressLayout(f)] as const);
  it.each(cases)('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await cricketFreeOutcome(l, {genus: [0, 0], cheeks: 0})).toEqual(pinnedOutcome(GAP_DEFECTS, name));
  });
});

describe('a courtyard cut collinear with a jutting wall (journal decision 175, F55)', () => {
  it.each(courtyardJutFixtures().map(f => [f.name, regressLayout(f)] as const))('%s keeps every invariant, or exactly its measured defect', async (name, l) => {
    expect(await courtyardOutcome(l)).toEqual(pinnedOutcome(COURTYARD_JUT_DEFECTS, name));
  });
});

describe('journal decision 140, F5: storeys joined by edge contact', () => {
  // WP5's review: storey 1's U stands on storey 0 by its wings, and its band touches storey 0 only along storey 0's
  // north eave, y = 400 at z = 250. The band's Underside runs straight past the U's inner corners there, so a corner
  // lies inside a ShellEdge whose faces the corner's own triangle fans never reach.
  const upperU = regressLayout(UPPER_U_EDGE_CONTACT);
  it('UpperUJoinedByEdgeContact keeps every invariant', async () => {
    await holds(upperU);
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
    it.each(randomFixtures(seed, Number(process.env.SHELL_FUZZ_COUNT ?? PER_SEED), h).map(f => [f.name, beyondTheList(f)] as const))('%s', async (_, l) => {
      await holds(l);
    });
  });
}

if (COURT_FUZZ_SEEDS.length) {
  describe.each(COURT_FUZZ_SEEDS.flatMap(s => FUZZ_HEIGHTS.map(h => [s, h] as const)))('the opt-in courtyard and U fuzz: seed %i at %i cm storeys', (seed, h) => {
    // Journal decision 150, F4: the opt-in run asserts against the same pins as the gated run.
    it.each(randomCourtyardFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, beyondTheList(f)] as const))('courtyard %s', async (name, l) => {
      expect(await courtyardOutcome(l)).toEqual(pinnedOutcome(COURTYARD_DEFECTS, seededKey(seed, h, name)));
    });
    it.each(randomUFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, beyondTheList(f)] as const))('U %s', async (name, l) => {
      expect(await cricketFreeOutcome(l, EXPECTED)).toEqual(pinnedOutcome(U_DEFECTS, seededKey(seed, h, name)));
    });
    it.each(randomSplitCourtyardFixtures(seed, DRAWS_PER_SEED, h).map(f => [f.name, beyondTheList(f)] as const))('split-band courtyard %s', async (name, l) => {
      expect(await courtyardOutcome(l)).toEqual(pinnedOutcome(SPLIT_COURTYARD_DEFECTS, seededKey(seed, h, name)));
    });
  });
}

// ---- F37 ------------------------------------------------------------------------------------------------------------

describe('F37: a rake apex a hair over the ridge height', () => {
  const rakeApex = sweepFixture(26.574, false);
  const rakeApexLayout = layout(rakeApex, cricketKey('sweep', rakeApex));

  it('builds the [0, 0, 600, 400] box gabled on y = 0 at 26.574 degrees, its rake apex 0.059 cm over z = 450', async () => {
    const b = await holds(rakeApexLayout);
    const {vertices} = b.shell;
    const apex = vertices.filter(v => Math.abs(v.p[0] - 300) <= SHELL_TOLERANCE_CM && Math.abs(v.p[1]) <= SHELL_TOLERANCE_CM)
      .sort((p, q) => q.p[2] - p.p[2])[0];
    expect(apex.p[2] - 450).toBeCloseTo(0.0586, 3);
    expect(apex.faces.length).toBeGreaterThan(0);
  });
});

// ---- Journal decisions 146 and 148: the widened pitch sweep ---------------------------------------------------------

describe('the widened pitch sweep (journal decisions 146 and 148, F3): every roster fixture over [7, 75] degrees, uniform and in mixed pairs', () => {
  const cases = rosterPitchCases(SHELL_FIXTURES);

  it('has 130 cases per roster fixture', () => {
    expect(cases).toHaveLength(130 * SHELL_FIXTURES.length);
  });

  it.each(cases.map(c => [c.name, c, layout(c.fixture, cricketKey('rosterpitch', c.fixture))] as const))('%s keeps every invariant, or exactly its measured defect', async (name, c, l) => {
    expect(await cricketFreeOutcome(l, {genus: rosterGenus(c.roster), cheeks: 0}, roofUndersideLines)).toEqual(pinnedOutcome(ROSTER_PITCH_DEFECTS, name));
  });
});

// ---- Journal decision 156, F6 and F7: every pinned case on the default run, and the two new signatures -------------

/** What the tests know of each seeded generator whose cases are pinned: its generator, its pins, and what its builds are expected to keep. */
export interface SeededKind {
  label: string;
  generator: SeededGenerator<string>;
  pins: typeof COURTYARD_DEFECTS | typeof U_DEFECTS | typeof SPLIT_COURTYARD_DEFECTS;
  want: ShellExpectation;
}

/**
 * Journal decision 156, F6: the default run asserts every pinned case of the seeded generators, building the pinned
 * cases themselves rather than their whole generators, so a pin the gated seeds do not reach is still held. The
 * opt-in path (`SHELL_COURT_SEEDS`) stays for discovering new failures.
 */
const SEEDED: Readonly<Record<SeededGroup, SeededKind>> = {
  courtyard: {label: 'courtyard', generator: randomCourtyardFixtures, pins: COURTYARD_DEFECTS, want: COURTYARD_EXPECTED},
  ushape: {label: 'U shape', generator: randomUFixtures, pins: U_DEFECTS, want: EXPECTED},
  splitband: {label: 'split-band courtyard', generator: randomSplitCourtyardFixtures, pins: SPLIT_COURTYARD_DEFECTS, want: COURTYARD_EXPECTED},
};

/** The seeded groups, in the order the pinned cases are listed. */
const SEEDED_GROUPS: readonly SeededGroup[] = ['courtyard', 'ushape', 'splitband'];

/** The draws of one seeded generator at one seed and height, made once: `s<seed>h<height>` under the group. */
const DRAWS = new Map<string, readonly ShellFixture[]>();

/** A seeded generator's case by its pin key, `s<seed>h<height>/<name>`. */
function seededCase(group: SeededGroup, key: string): ShellFixture {
  const m = /^s(\d+)h(\d+)\/(.+)$/.exec(key);
  if (!m) throw new Error(`a pin key ${key} names no seed, height and case`);
  const [, seed, height, name] = m;
  const drawn = `${group}|s${seed}h${height}`;
  let draws = DRAWS.get(drawn);
  if (!draws) {
    draws = SEEDED[group].generator(Number(seed), DRAWS_PER_SEED, Number(height));
    DRAWS.set(drawn, draws);
  }
  const f = draws.find(x => x.name === name);
  if (!f) throw new Error(`no case ${key}`);
  return f;
}

/** The layout of a seeded generator's case by its pin key, which is also its name in `CRICKET_SWEEP_CASES`. */
const seededLayout = (group: SeededGroup, key: string): Layout => lazyLayout(() => seededCase(group, key), cricketCaseKey(group, key));

describe('every pinned case of the seeded generators, built on the default run (journal decision 156, F6)', () => {
  const cases = SEEDED_GROUPS.flatMap(group => {
    const {label, pins, want} = SEEDED[group];
    return Object.entries(pins).map(([key, pin]) => {
      const outcome: PinOutcome = pin?.outcome ?? [];
      return [`${label} ${key}`, seededLayout(group, key), want, outcome] as const;
    });
  });
  it.each(cases)('%s: exactly its pin', async (_, l, want, pin) => {
    expect(await cricketFreeOutcome(l, want)).toEqual(pin);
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
  it.each(CURED_BY_HOLED_ROOF.map(k => [k, seededLayout('courtyard', k)] as const))('%s: clean, and no longer pinned', async (key, l) => {
    expect(COURTYARD_DEFECTS[key]).toBeUndefined();
    expect(await courtyardOutcome(l)).toEqual([]);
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
    ...CURED_BY_COVERED_STOREY_ROOFS.map(k => [k, GABLE_RISE_CONFLICTS[k], COURTYARD_DEFECTS[k]?.outcome, seededLayout('courtyard', k)] as const),
    ...SPLITS_CURED_BY_COVERED_STOREY_ROOFS.map(k => [k, GABLE_RISE_SPLIT_CONFLICTS[k], SPLIT_COURTYARD_DEFECTS[k]?.outcome, seededLayout('splitband', k)] as const),
  ];
  it.each(cases)('%s: no longer pinned for a conflict: no conflict, its rises on the height oracle, clean where it has no defect pin', async (_, pinnedConflicts, pinnedDefect, l) => {
    expect(pinnedConflicts).toBeUndefined();
    const {b, listed} = await buildCricketFree(l);
    expect(listed).toEqual([]);
    if (pinnedDefect === undefined) expect(cricketFreeInvariants(b, COURTYARD_EXPECTED)).toEqual([]);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
    expect(b.shell.report.conflicts).toEqual([]);
  });
});

describe("gable rise decision 3's cured cases (WP-G2, journal decision 206)", () => {
  it.each(PROMOTED_BY_GABLE_RISES.map(k => [k, seededLayout('courtyard', k)] as const))('%s: promoted: clean, no conflict, its rise on the height oracle', async (key, l) => {
    expect(COURTYARD_DEFECTS[key]).toBeUndefined();
    const b = await holds(l, COURTYARD_EXPECTED);
    expect(b.shell.report.conflicts).toEqual([]);
    expect(b.union.plans.some(p => p.rises?.length)).toBe(true);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
  });

  // Journal decision 220: a case it worsened (s10 Court18 at 263 and 300) also holds a defect pin; its invariants are
  // then exactly that pin's outcome, and its conflicts are still asserted here.
  const conflicted = [
    ...Object.entries(GABLE_RISE_CONFLICTS).map(([k, c]) => [k, c ?? [], COURTYARD_DEFECTS[k as keyof typeof COURTYARD_DEFECTS]?.outcome ?? [], seededLayout('courtyard', k)] as const),
    ...Object.entries(GABLE_RISE_SPLIT_CONFLICTS).map(([k, c]) => [k, c ?? [], SPLIT_COURTYARD_DEFECTS[k as keyof typeof SPLIT_COURTYARD_DEFECTS]?.outcome ?? [], seededLayout('splitband', k)] as const),
  ];
  it.each(conflicted)('%s: re-pinned: clean or its defect pin, its rise on the height oracle, exactly its conflicts', async (_, conflicts, defect, l) => {
    const {b, listed} = await buildCricketFree(l);
    expect(listed).toEqual([]);
    expect(cricketFreeInvariants(b, COURTYARD_EXPECTED)).toEqual(defect);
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
  it.each([250, 300].map(h => [h, seededLayout('courtyard', seededKey(11, h, 'Court35'))] as const))('s11h%i/Court35: its Cell-fan throw is cured by gable rise decision 3', async (h, l) => {
    expect(await courtyardOutcome(l)).toEqual([]);
    expect(COURTYARD_DEFECTS[seededKey(11, h, 'Court35')]).toBeUndefined();
  });

  // Cured by journal decisions 243 to 245 (WP-L2): a covered rise is built where its Gable met the Wall, and the
  // Unclassified Edges are gone; its conflicts, which that rule re-pinned, are cured by covered-storey roofs decision 14.
  const splitCourt9 = seededLayout('splitband', seededKey(7, 250, 'SplitCourt9'));
  it('s7h250/SplitCourt9: its Gable-Wall Unclassified Edges are cured by journal decision 243', async () => {
    expect(await courtyardOutcome(splitCourt9)).toEqual([]);
    expect(SPLIT_COURTYARD_DEFECTS[seededKey(7, 250, 'SplitCourt9')]).toBeUndefined();
  });
});

// ---- Journal decisions 243 to 245 (WP-L2): covered rises' cures and the defects they reach ---------------------------

/** Promoted by journal decisions 243 to 245: clean by every invariant, with no conflict, and the height oracle held. */
const PROMOTED_BY_COVERED_RISES: readonly SeededKey<'Court4'>[] = ['s8h250/Court4', 's8h263/Court4', 's8h300/Court4'];

/**
 * Journal decision 245: the two smallest inputs of the pinned cases decision 243's rule 3 reaches, each a class with its
 * own open item, enrolled so whoever fixes the courtyard cut has a small case. Each pin is its exact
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
  it.each(PROMOTED_BY_COVERED_RISES.map(k => [k, seededLayout('courtyard', k)] as const))('%s: promoted: clean, no conflict, its rises on the height oracle', async (key, l) => {
    expect(COURTYARD_DEFECTS[key]).toBeUndefined();
    const b = await holds(l, COURTYARD_EXPECTED);
    expect(b.shell.report.conflicts).toEqual([]);
    expect(b.union.plans.some(p => p.rises?.length)).toBe(true);
    expect(riseOracle(b.union).worst).toBeLessThanOrEqual(RISE_ORACLE_TOL_CM);
  });

  it.each(COVERED_RISE_REPRODUCERS.map(([f, pin]) => [f.name, f, regressLayout(f), pin] as const))('%s: exactly its pin, of the class its seeded case carries', async (_, f, l, pin) => {
    expect(await courtyardOutcome(l)).toEqual(pin.outcome);
    expect(causeOf(`s0h${f.storeyHeight}/${f.name}`, pin.outcome)).toBe(pin.cause);
  });

  // Holed roof decision 48: the tuck journal decision 272 labelled stood on the courtyard cut, which is gone.
  it.each([COVERED_RISE_ON_HOLE_LINE, COVERED_RISE_CELL_CLASH].map(f => [f.name, regressLayout(f)] as const))('%s: clean, with no tuck, on the holed roof', async (_, l) => {
    const b = await holds(l, COURTYARD_EXPECTED);
    expect(b.shell.report.tucks).toBe(0);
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

describe('ISSUE-building-shell-union-tuck.md: the split-band courtyards a tuck once made throw build', () => {
  it.each(CURED_SPLIT_COURTS.map(k => [k, seededLayout('splitband', k)] as const))('split-band courtyard %s builds', async (key, l) => {
    const {b, listed} = await buildCricketFree(l);
    expect(listed).toEqual([]);
    expect(b.shell.report.tucks > 0).toBe(!TUCKS_GONE_WITH_THE_CUT.has(key));
  });
});

/** A pinned case the tuck pass cured: its pin key, and the group of its generator. */
export type CuredCase = readonly [key: string, group: SeededGroup];

/**
 * Journal decision 272 (WP-C3): the opt-in range's pinned cases the tuck pass cured, unpinned, so each asserts what it
 * builds on the default run: clean by every invariant, its tuck labelled.
 */
const CURED_BY_TUCKS: readonly CuredCase[] = [
  ...['s10h250/Court35', 's10h263/Court35', 's10h300/Court35'].map((k): CuredCase => [k, 'courtyard']),
  ...['s6h263/U8', 's6h300/U8'].map((k): CuredCase => [k, 'ushape']),
];

describe('ISSUE-building-shell-union-tuck.md: the pinned cases the tuck pass cured are clean', () => {
  it.each(CURED_BY_TUCKS.map(([key, group]) => [`${SEEDED[group].label} ${key}`, key, seededLayout(group, key), SEEDED[group].want] as const))('%s', async (_, key, l, want) => {
    const b = await holds(l, want);
    expect(b.shell.report.tucks > 0).toBe(!TUCKS_GONE_WITH_THE_CUT.has(key));
  });
});

// ---- Decision 35: the list of layouts that hold a trough ---------------------------------------------------------------

describe('CRICKET_SWEEP_CASES (covered-storey roofs decision 35, BSA.D431)', () => {
  it('names 1,735 layouts', () => {
    expect(CRICKET_SWEEP_CASES.size).toBe(1735);
  });

  it('names only layouts a test of this file builds, so each of its entries is asserted', () => {
    expect([...CRICKET_SWEEP_CASES].filter(key => !LAYOUTS.has(key))).toEqual([]);
  });
});

/** `SHELL_CRICKET_TABLE`, a test-only setting: the path the cricket-free table is written to. */
const CRICKET_TABLE_PATH = process.env.SHELL_CRICKET_TABLE;

/** `names` as the table writes them: single-quoted, in rows of at most 150 columns under a four-space indent. */
function tableRows(names: readonly string[]): string {
  const rows: string[] = [];
  let row = '   ';
  for (const name of names) {
    const item = ` '${name}',`;
    if (row.length + item.length > 150) {
      rows.push(row);
      row = '   ';
    }
    row += item;
  }
  rows.push(row);
  return rows.join('\n');
}

/** A name in `a` before one in `b` as a reader counts: `Fuzz9` before `Fuzz10`. */
const naturalOrder = (a: string, b: string): number => a.localeCompare(b, 'en', {numeric: true});

if (CRICKET_TABLE_PATH) {
  // Builds every layout above crickets off and writes `CRICKET_SWEEP_NAMES`'s listed groups to the path, for `robustness-fixtures.ts`: each
  // group's layouts whose cricket-free shell holds an inverse ridge, then the layouts whose build threw, which no list can assert. Run it alone,
  // with `-t "writes the table"`. An aggregate over every layout above, so it keeps its own timeout past Vitest's 5 s (BSA.D440).
  it('writes the table of layouts whose cricket-free shell holds an inverse ridge', async () => {
    const holding = new Set<CricketKey>();
    const threw: string[] = [];
    for (const [key, l] of LAYOUTS) {
      try {
        const b = await buildShellDetailed(l.fixture, CRICKETS_OFF);
        if (inverseRidgeViolations(b).length > 0) holding.add(key);
      } catch (e) {
        threw.push(`// ${key}: ${errorMessage(e)}`);
      }
    }
    const groups = LISTED_CRICKET_GROUPS.map(group => {
      const names = [...holding].filter(key => key.startsWith(`${group}|`)).map(key => key.slice(group.length + 1)).sort(naturalOrder);
      return `  ${group}: [\n${tableRows(names)}\n  ],`;
    });
    writeFileSync(CRICKET_TABLE_PATH, [...groups, ...threw].join('\n'), 'utf8');
    expect(groups).toHaveLength(LISTED_CRICKET_GROUPS.length);
  }, 3_600_000);
}
