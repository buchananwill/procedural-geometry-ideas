// Covered-storey roofs decision 35 (BSA.D431): the layouts of the cricket sweep. `CRICKET_SWEEP_CASES` names each layout by its group and its name
// there; this resolves every name to the fixture its generator draws, the expectation `robustness.test.ts` holds that layout to, and, for a split-band
// courtyard whose twin test applies, its unsplit twin.
import {SHELL_FIXTURES, ShellFixture} from '../src/fixture.ts';
import type {ShellBuild} from '../src/shell.ts';
import {
  CAP_CHAIN_SEED, COVERED_RISE_CELL_CLASH, COVERED_RISE_ON_HOLE_LINE, CRICKET_GROUPS, CRICKET_SWEEP_CASES, CricketGroup, CricketKey, DRAWS_PER_SEED, F2_COURTYARDS, PINCH_SEEDS, UPPER_U_EDGE_CONTACT,
  courtyardJutFixtures, flushOverReflexFixture, gapFixture, gridFixtures, holdsAHalf, nudgeFixtures, onePitch, pitchEndFixtures, randomCourtyardFixtures, randomFixtures,
  randomSplitCourtyards, randomUFixtures, rosterPitchCases, seededFixture, sweepFixture, sweepFixtures, unsplitTwin,
} from './robustness-fixtures.ts';
import {rosterGenus} from './roster-genus.ts';
import {ShellExpectation, roofUndersideLines} from './shell-invariants.ts';

/** Every sweep, grid and random case as measured: genus 0 and no Cheek face (`robustness.test.ts`). */
export const SOLID_EXPECTED: ShellExpectation = {genus: 0, cheeks: 0};

/** A courtyard runs from the ground to the sky: genus 1. */
export const COURTYARD_EXPECTED: ShellExpectation = {genus: 1, cheeks: 0};

/** Two near-touching islands are two components. */
const GAP_EXPECTED: ShellExpectation = {genus: [0, 0], cheeks: 0};

/** One layout of the cricket sweep: its fixture, what it is held to, and its unsplit twin where the twin test applies to it (decision 69). */
export interface SweepLayout {
  key: CricketKey;
  fixture: ShellFixture;
  want: ShellExpectation;
  /** Further violation lines of a build of the layout. */
  extra: (b: ShellBuild) => string[];
  twin?: ShellFixture;
}

/** What a group resolves a layout's name to. */
type Resolved = Omit<SweepLayout, 'key'>;

const none = (): string[] => [];
const solid = (fixture: ShellFixture): Resolved => ({fixture, want: SOLID_EXPECTED, extra: none});
const courtyard = (fixture: ShellFixture): Resolved => ({fixture, want: COURTYARD_EXPECTED, extra: none});

/** The first of `items` named `name`, or a throw naming the layout. */
function pick<T extends {name: string}>(items: readonly T[], name: string, key: string): T {
  const item = items.find(x => x.name === name);
  if (!item) throw new Error(`no layout ${key}`);
  return item;
}

/** What `make` returns for `key`, made once. */
function memoOf<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let value = cache.get(key);
  if (value === undefined) {
    value = make();
    cache.set(key, value);
  }
  return value;
}

/** The draws of a seeded generator, made once per seed and height. */
const drawn = new Map<string, readonly ShellFixture[]>();

/** The seeded generators' draw counts: the gated random seeds draw 140 fixtures, the others `DRAWS_PER_SEED`. */
const RANDOM_PER_SEED = 140;

/** A drawn layout's name `s<seed>h<height>/<name>`, split. */
function drawnName(group: string, name: string): {seed: number; height: number; fixture: string} {
  const m = /^s(\d+)h(\d+)\/(.+)$/.exec(name);
  if (!m) throw new Error(`a drawn layout ${group}|${name} names no seed, height and case`);
  return {seed: Number(m[1]), height: Number(m[2]), fixture: m[3]};
}

/** The fixture a seeded generator draws for the layout `name` of `group`. */
function drawnFixture(group: string, name: string, generator: (seed: number, count: number, height: number) => readonly ShellFixture[], count: number): ShellFixture {
  const {seed, height, fixture} = drawnName(group, name);
  return pick(memoOf(drawn, `${group}|${seed}|${height}`, () => generator(seed, count, height)), fixture, `${group}|${name}`);
}

/** Every named regression layout of `robustness.test.ts`, with what it is held to, by its key's name there (`<fixture name> h<storey height>`). */
function regressLayouts(): Map<string, Resolved> {
  const layouts = new Map<string, Resolved>();
  const add = (f: ShellFixture, want: ShellExpectation): void => { layouts.set(`${f.name} h${f.storeyHeight}`, {fixture: f, want, extra: none}); };
  for (const h of [300, 250]) {
    add(flushOverReflexFixture(h), SOLID_EXPECTED);
    for (const [s, k] of [...PINCH_SEEDS, CAP_CHAIN_SEED]) add(seededFixture(s, k, h), SOLID_EXPECTED);
  }
  for (const h of [250, 263, 300]) add(seededFixture(5, 46, h), SOLID_EXPECTED);
  for (const h of [250, 263, 300]) add(seededFixture(5, 89, h), SOLID_EXPECTED);
  for (const [s, k, h] of [[12, 17, 250], [8, 73, 300], [11, 10, 300]]) add(seededFixture(s, k, h), SOLID_EXPECTED);
  for (const upper of [false, true]) add(sweepFixture(61.866, upper, 263), SOLID_EXPECTED);
  for (const f of F2_COURTYARDS) add(f, COURTYARD_EXPECTED);
  for (const k of [1, 3, 5, 8, 12]) for (const kind of ['Aligned', 'Offset'] as const) add(gapFixture(kind, k), GAP_EXPECTED);
  for (const f of courtyardJutFixtures()) add(f, COURTYARD_EXPECTED);
  add(UPPER_U_EDGE_CONTACT, SOLID_EXPECTED);
  for (const f of [COVERED_RISE_ON_HOLE_LINE, COVERED_RISE_CELL_CLASH]) add(f, COURTYARD_EXPECTED);
  return layouts;
}

/** Each group's resolution of a layout's name there. */
const RESOLVERS: Readonly<Record<CricketGroup, (name: string) => Resolved>> = {
  sweep: name => {
    const m = /^h(\d+)\/(.+)$/.exec(name);
    if (!m) throw new Error(`a sweep layout sweep|${name} names no storey height and case`);
    return solid(pick(memoOf(drawn, `sweep|${m[1]}`, () => sweepFixtures(Number(m[1]))), m[2], `sweep|${name}`));
  },
  grid: name => solid(pick(memoOf(drawn, 'grid', gridFixtures), name, `grid|${name}`)),
  random: name => solid(drawnFixture('random', name, randomFixtures, RANDOM_PER_SEED)),
  courtyard: name => courtyard(drawnFixture('courtyard', name, randomCourtyardFixtures, DRAWS_PER_SEED)),
  ushape: name => solid(drawnFixture('ushape', name, randomUFixtures, DRAWS_PER_SEED)),
  splitband: name => {
    const {seed, height, fixture} = drawnName('splitband', name);
    const draws = memoOf(splitDraws, `${seed}|${height}`, () => randomSplitCourtyards(seed, DRAWS_PER_SEED, height));
    const draw = draws.find(x => x.fixture.name === fixture);
    if (!draw) throw new Error(`no layout splitband|${name}`);
    const d = draw.fixture;
    return {...courtyard(d), twin: onePitch(d) && !holdsAHalf(draw) ? unsplitTwin(draw) : undefined};
  },
  nudge: name => solid(pick(memoOf(drawn, 'nudge', nudgeFixtures), name, `nudge|${name}`)),
  pitchend: name => solid(pick(memoOf(drawn, 'pitchend', pitchEndFixtures), name, `pitchend|${name}`)),
  rosterpitch: name => {
    const c = pick(memoOf(rosterCases, 'all', () => rosterPitchCases(SHELL_FIXTURES)), name, `rosterpitch|${name}`);
    return {fixture: c.fixture, want: {genus: rosterGenus(c.roster), cheeks: 0}, extra: roofUndersideLines};
  },
  regress: name => {
    const found = memoOf(regress, 'all', regressLayouts).get(name);
    if (!found) throw new Error(`no layout regress|${name}`);
    return found;
  },
};

const splitDraws = new Map<string, ReturnType<typeof randomSplitCourtyards>>();
const rosterCases = new Map<string, ReturnType<typeof rosterPitchCases>>();
const regress = new Map<string, Map<string, Resolved>>();

/** Every layout `CRICKET_SWEEP_CASES` names, in its order, each resolved by the group of its key. */
export function cricketSweepLayouts(): SweepLayout[] {
  return [...CRICKET_SWEEP_CASES].map((key): SweepLayout => {
    const group = CRICKET_GROUPS.find(g => key.startsWith(`${g}|`));
    if (!group) throw new Error(`the key ${key} names no group`);
    return {key, ...RESOLVERS[group](key.slice(group.length + 1))};
  });
}
