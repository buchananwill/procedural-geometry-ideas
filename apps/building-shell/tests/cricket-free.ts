// Covered-storey roofs decision 35 (BSA.D431): the tests' crickets-off builds. A generated layout is built with crickets off, and its cricket-free
// shell holds an inverse ridge exactly when `CRICKET_SWEEP_CASES` names its layout, so that list cannot go stale.
import type {BuildOptions} from '../src/build-options.ts';
import {errorMessage} from '../src/errors.ts';
import type {ShellFixture} from '../src/fixture.ts';
import {ShellBuild, buildShellDetailed} from '../src/shell.ts';
import {CRICKET_SWEEP_CASES, CricketKey} from './robustness-fixtures.ts';
import {throwsOutcome} from './pin-table.ts';
import {ShellExpectation, invariantViolations, inverseRidgeViolations} from './shell-invariants.ts';

/** The build option every generated layout of the robustness sweeps is built with. */
export const CRICKETS_OFF: BuildOptions = {crickets: false};

/** What a layout the opt-in fuzz builds is keyed by: its seeds lie beyond the layouts `CRICKET_SWEEP_CASES` names, so it asserts no list. */
export const BEYOND_THE_LIST = Symbol('beyond the list');

/** A layout built crickets off: its fixture, and the key `CRICKET_SWEEP_CASES` names it by, or `BEYOND_THE_LIST`. */
export interface Layout { fixture: ShellFixture; key: CricketKey | typeof BEYOND_THE_LIST }

/** Every layout made by `layout`, by its key: recorded as the layouts are made, which is before any test runs. */
export const LAYOUTS = new Map<CricketKey, Layout>();

/** A layout of `fixture` under `key`, which `LAYOUTS` records. */
export function layout(fixture: ShellFixture, key: CricketKey): Layout {
  const l: Layout = {fixture, key};
  LAYOUTS.set(key, l);
  return l;
}

/** A layout whose fixture is drawn when a test reads it, so a fixture that cannot be drawn fails that test alone, and not the collection. */
export function lazyLayout(draw: () => ShellFixture, key: CricketKey): Layout {
  const l: Layout = {get fixture() { return draw(); }, key};
  LAYOUTS.set(key, l);
  return l;
}

/** A layout of the opt-in fuzz, which asserts no list. */
export const beyondTheList = (fixture: ShellFixture): Layout => ({fixture, key: BEYOND_THE_LIST});

/**
 * One line where a cricket-free shell disagrees with `CRICKET_SWEEP_CASES` about layout `key`, naming it; none where they agree. `key` is
 * `BEYOND_THE_LIST` for a layout the list cannot name.
 */
export function cricketListViolations(b: ShellBuild, key: Layout['key']): string[] {
  if (key === BEYOND_THE_LIST) return [];
  const holdsRidge = inverseRidgeViolations(b).length > 0;
  if (holdsRidge === CRICKET_SWEEP_CASES.has(key)) return [];
  return [holdsRidge ? `${key} holds an inverse ridge, and CRICKET_SWEEP_CASES does not name it` : `CRICKET_SWEEP_CASES names ${key}, and its cricket-free shell holds no inverse ridge`];
}

/** A layout built crickets off: its build, and the lines (`cricketListViolations`) where the build and the list disagree about it. */
export interface CricketFreeBuild { b: ShellBuild; listed: string[] }

export async function buildCricketFree(l: Layout): Promise<CricketFreeBuild> {
  const b = await buildShellDetailed(l.fixture, CRICKETS_OFF);
  return {b, listed: cricketListViolations(b, l.key)};
}

/** Every violation of a cricket-free build against `want`, which leaves out decision 76's inverse ridge. */
export const cricketFreeInvariants = (b: ShellBuild, want: ShellExpectation): string[] => invariantViolations(b, want, CRICKETS_OFF);

/**
 * A layout's measured outcome built crickets off: its invariant violations, then the lines where it and the list disagree, then `extra` of
 * its build; or the error it raised, as `throwsOutcome` reads it.
 */
export async function cricketFreeOutcome(l: Layout, want: ShellExpectation, extra: (b: ShellBuild) => string[] = () => []): Promise<string[]> {
  try {
    const {b, listed} = await buildCricketFree(l);
    return [...cricketFreeInvariants(b, want), ...listed, ...extra(b)];
  } catch (e) {
    return [throwsOutcome(errorMessage(e))];
  }
}
