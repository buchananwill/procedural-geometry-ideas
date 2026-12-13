// Covered-storey roofs decision 35 (BSA.D431): the layouts of the cricket sweep. `CRICKET_SWEEP_CASES` names each layout by its group and its name
// there; this resolves one name to the fixture its generator draws, the expectation `robustness.test.ts` holds that layout to, and, for a split-band
// courtyard whose twin test applies, its unsplit twin. A layout is resolved when a test reads it, so a stale name fails that test alone.
// The named regression layouts, the drawn groups' generators and the expectations are `robustness-fixtures.ts`'s, which `robustness.test.ts` reads too.
import {SHELL_FIXTURES, ShellFixture} from '../src/fixture.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Layout} from './cricket-free.ts';
import {
  COURTYARD_EXPECTED, CRICKET_SWEEP_CASES, CricketGroup, CricketKey, DRAWS_PER_SEED, SOLID_EXPECTED, SplitCourtyard,
  drawnFixture, gridFixtures, holdsAHalf, nudgeFixtures, onePitch, parseCricketKey, parseSweepName, pitchEndFixtures, randomSplitCourtyards,
  regressCase, rosterPitchCases, sweepFixtures, unsplitTwin,
} from './robustness-fixtures.ts';
import {parseSeededKey} from './residue-pins.ts';
import {rosterGenus} from './roster-genus.ts';
import {ShellExpectation, roofUndersideLines} from './shell-invariants.ts';

/** One layout of the cricket sweep: its fixture, what it is held to, and its unsplit twin where the twin test applies to it (decision 69). */
export interface SweepLayout extends Pick<Layout, 'fixture'> {
  key: CricketKey;
  want: ShellExpectation;
  /** Further violation lines of a build of the layout. */
  extra: (b: ShellBuild) => string[];
  twin?: ShellFixture;
}

/** What a group resolves a layout's name to. */
type Resolved = Omit<SweepLayout, 'key'>;

const none = (): string[] => [];
const solid = (fixture: ShellFixture): Resolved => ({fixture, want: SOLID_EXPECTED, extra: none});

/** The first of `items` named `name`, or a throw naming the layout. */
function pick<T extends {name: string}>(items: readonly T[], name: string, key: string): T {
  const item = items.find(x => x.name === name);
  if (!item) throw new Error(`no layout ${key}`);
  return item;
}

/** What `make` returns, made once per `key`. */
function memoOf<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let value = cache.get(key);
  if (value === undefined) {
    value = make();
    cache.set(key, value);
  }
  return value;
}

/** The generators with no seed, made once: the grid, the nudges, the pitch ends, the roster's pitch cases, and each storey height's pitch sweep. */
const fixed = new Map<string, readonly ShellFixture[]>();
const rosterCases = new Map<string, ReturnType<typeof rosterPitchCases>>();

/** The split-band draws of a seed and height, with the lines their Rings were cut along, made once. */
const splitDraws = new Map<string, readonly SplitCourtyard[]>();

/** The split-band draw named `name` (`s<seed>h<height>/<name>`), or undefined where its seed and height draw none of that name. */
function splitDrawOf(name: string): SplitCourtyard | undefined {
  const {seed, height, name: fixture} = parseSeededKey(name);
  return memoOf(splitDraws, `${seed}|${height}`, () => randomSplitCourtyards(seed, DRAWS_PER_SEED, height)).find(d => d.fixture.name === fixture);
}

/** Whether decision 69's twin test applies to a split draw: one pitch throughout, and no half held by the storey above. */
const twinApplies = (d: SplitCourtyard): boolean => onePitch(d.fixture) && !holdsAHalf(d);

/** Each group's resolution of a layout's name there. */
const RESOLVERS: Readonly<Record<CricketGroup, (name: string) => Resolved>> = {
  sweep: name => {
    const {height, fixture} = parseSweepName(name);
    return solid(pick(memoOf(fixed, `sweep|${height}`, () => sweepFixtures(height)), fixture, `sweep|${name}`));
  },
  grid: name => solid(pick(memoOf(fixed, 'grid', gridFixtures), name, `grid|${name}`)),
  random: name => solid(drawnFixture('random', name)),
  courtyard: name => ({fixture: drawnFixture('courtyard', name), want: COURTYARD_EXPECTED, extra: none}),
  ushape: name => solid(drawnFixture('ushape', name)),
  splitband: name => {
    const draw = splitDrawOf(name);
    if (!draw) throw new Error(`no layout splitband|${name}`);
    return {fixture: draw.fixture, want: COURTYARD_EXPECTED, extra: none, twin: twinApplies(draw) ? unsplitTwin(draw) : undefined};
  },
  nudge: name => solid(pick(memoOf(fixed, 'nudge', nudgeFixtures), name, `nudge|${name}`)),
  pitchend: name => solid(pick(memoOf(fixed, 'pitchend', pitchEndFixtures), name, `pitchend|${name}`)),
  rosterpitch: name => {
    const c = pick(memoOf(rosterCases, 'all', () => rosterPitchCases(SHELL_FIXTURES)), name, `rosterpitch|${name}`);
    return {fixture: c.fixture, want: {genus: rosterGenus(c.roster), cheeks: 0}, extra: roofUndersideLines};
  },
  regress: name => ({...regressCase(`regress|${name}`), extra: none}),
};

/** The layout `CRICKET_SWEEP_CASES` names by `key`, resolved by the group of the key; a throw naming the key where it resolves to none. */
export function cricketSweepLayout(key: CricketKey): SweepLayout {
  const {group, name} = parseCricketKey(key);
  return {key, ...RESOLVERS[group](name)};
}

/**
 * The split-band layouts whose twin test applies, in `CRICKET_SWEEP_CASES`' order. A key whose seed and height draw no such case is none here:
 * its own sweep test resolves it and fails by name, so a stale key is never silent.
 */
export function twinnedKeys(): CricketKey[] {
  return [...CRICKET_SWEEP_CASES].filter(key => {
    const {group, name} = parseCricketKey(key);
    const draw = group === 'splitband' ? splitDrawOf(name) : undefined;
    return draw !== undefined && twinApplies(draw);
  });
}
