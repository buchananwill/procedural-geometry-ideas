// Journal decision 145, N5: the tests' one fixture constructor and one memoised build helper, and two readers of a build.
import {BuildOptions, DEFAULT_BUILD_OPTIONS} from '../src/build-options.ts';
import type {ShellFace} from '../src/faces.ts';
import {STOREY_HEIGHT_CM, FixtureRing, ShellFixture} from '../src/fixture.ts';
import type {Wasm} from '../src/manifold.ts';
import {ShellBuild, buildShellDetailed} from '../src/shell.ts';
import {StoreyPlan, planStoreys} from '../src/storey.ts';
import {decidedPlans} from '../src/union.ts';

/**
 * A fixture whose name has the template type `N` its generator emits, so a pin table keyed by that type is read
 * without a cast (journal decision 155, B4).
 */
export type NamedFixture<N extends string> = ShellFixture & {name: N};

/** Every storey of `f` planned and decided as the pipeline decides it before any cricket (`decidedPlans`). */
export const decidedStoreys = (wasm: Wasm, f: ShellFixture): StoreyPlan[] => decidedPlans(wasm, planStoreys(f));

/** A test fixture on the 50 cm lattice, at the fixtures' 250 cm storeys unless given its own height. */
export const shellFixture = <N extends string>(name: N, rings: FixtureRing[], storeyHeight: number = STOREY_HEIGHT_CM): NamedFixture<N> =>
  ({name, cellSize: 50, storeyHeight, rings});

/** Builds a fixture once per name, on the first test that asks for it, so a crash fails that test alone. */
export type MemoBuild = (f: ShellFixture) => Promise<ShellBuild>;

/** A memoised build entry with `options` (crickets on by default), so one file may hold the same fixture built both ways. */
export function memoBuilds(options: BuildOptions = DEFAULT_BUILD_OPTIONS): MemoBuild {
  const builds = new Map<string, Promise<ShellBuild>>();
  return f => {
    let b = builds.get(f.name);
    if (!b) { b = buildShellDetailed(f, options); builds.set(f.name, b); }
    return b;
  };
}

/** A face's kind, plane and area (0.1 cm²): what two builds of one shape share, whatever their triangulation, ids or sources. */
export const faceSignature = (f: ShellFace): string => `${f.tag.kind}|${f.normal.map(v => v.toFixed(5)).join(',')}|${f.offset.toFixed(3)}|${f.area.toFixed(1)}`;

/** `item`, or a throw naming what the build should have held. */
export function found<T>(item: T | undefined, what: string): T {
  if (item === undefined) throw new Error(`the build has no ${what}`);
  return item;
}
