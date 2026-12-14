// The rosters the covered-storey roofs predictions (48 to 59, 67, 68) and locality decisions (60 to 66) run over, and the facts of a fixture they ask.
import {plateRings} from '../src/cover.ts';
import {COVERED_STOREY_FIXTURES, ShellFixture, TOWER_STOREY_COUNTS, named, storeyRings, storeysOf, towerThroughPlate} from '../src/fixture.ts';
import type {BBox, Pt, Rect} from '../src/roof/model.ts';
import {GOLDEN_FIXTURES} from './golden-fixtures.ts';

/** A fixture's name with the fixture: the case an `it.each` over fixtures runs. */
export const cases = (fs: readonly ShellFixture[]): (readonly [string, ShellFixture])[] => fs.map(f => [f.name, f] as const);

/** The golden set's fixtures, in the golden set's order. */
export const GOLDEN: readonly ShellFixture[] = GOLDEN_FIXTURES.map(g => g.fixture);

/** The golden set and the covered-storey roster: the fixtures the held predictions (54, 55, 57 to 59) run over. */
export const ROSTER: readonly ShellFixture[] = [...GOLDEN, ...COVERED_STOREY_FIXTURES];

/** The roster and `TowerThroughPlate` at every storey count (decision 39): the fixtures the locality decisions run over. */
export const LOCALITY_ROSTER: readonly ShellFixture[] = [...ROSTER, ...TOWER_STOREY_COUNTS.map(towerThroughPlate)];

/** A covered-storey roster fixture by name. */
export const covered = (name: string): ShellFixture => named(COVERED_STOREY_FIXTURES, name, 'COVERED_STOREY_FIXTURES');

/** A golden fixture by name. */
export const golden = (name: string): ShellFixture => named(GOLDEN, name, 'the golden set');

/** The fixture's top storey: the one no storey stands over. */
export const topOf = (f: ShellFixture): number => Math.max(...storeysOf(f));

/** Whether a fixture stands on one storey only. */
export const isSingleStorey = (f: ShellFixture): boolean => storeysOf(f).length === 1;

/** The storeys of `f` whose plate Rings are fewer than the Rings standing on them: prediction 68's class. */
export const platesFewerThanStanding = (f: ShellFixture): number[] => storeysOf(f).filter(n => plateRings(f, n).length < storeyRings(f, n).length);

/** The golden fixtures prediction 68 reads: those with a storey whose plate Rings are fewer than the Rings standing on it. */
export const CLASS_68: readonly ShellFixture[] = GOLDEN.filter(f => platesFewerThanStanding(f).length > 0);

/** A rectangle as a box. */
export const boxOfRect = ([x0, y0, x1, y1]: Rect): BBox => ({x0, y0, x1, y1});

/** The plan boxes of the plate Rings of storey `n` of `f`. */
export const plateBoxes = (f: ShellFixture, n: number): BBox[] => plateRings(f, n).map(r => boxOfRect(r.ring.rect));

/** The middle of a rectangle. */
export const centreOf = ([x0, y0, x1, y1]: Rect): Pt => ({x: (x0 + x1) / 2, y: (y0 + y1) / 2});
