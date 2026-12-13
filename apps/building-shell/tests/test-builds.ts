// Journal decision 145, N5: the tests' one fixture constructor and one memoised build helper.
import type {ShellFace} from '../src/faces.ts';
import {STOREY_HEIGHT_CM, FixtureRing, ShellFixture, ring} from '../src/fixture.ts';
import type {Rect} from '../src/roof/model.ts';
import {ShellBuild, buildShellDetailed} from '../src/shell.ts';

/**
 * A fixture whose name has the template type `N` its generator emits, so a pin table keyed by that type is read
 * without a cast (journal decision 155, B4).
 */
export type NamedFixture<N extends string> = ShellFixture & {name: N};

/** A test fixture on the 50 cm lattice, at the fixtures' 250 cm storeys unless given its own height. */
export const shellFixture = <N extends string>(name: N, rings: FixtureRing[], storeyHeight: number = STOREY_HEIGHT_CM): NamedFixture<N> =>
  ({name, cellSize: 50, storeyHeight, rings});

/** Builds a fixture once per name, on the first test that asks for it, so a crash fails that test alone. */
export type MemoBuild = (f: ShellFixture) => Promise<ShellBuild>;

export function memoBuilds(): MemoBuild {
  const builds = new Map<string, Promise<ShellBuild>>();
  return f => {
    let b = builds.get(f.name);
    if (!b) { b = buildShellDetailed(f); builds.set(f.name, b); }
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

/**
 * The correctness reviewer's hip-touch probes (journal decision 96, F1 and F2): storey 1 stands on storey 0's 45 degree hip
 * with one corner on the hip line x = y, at (70, 70) off the lattice and at (100, 100) on it.
 */
const hipTouch = <N extends string>(name: N, upper: Rect): NamedFixture<N> =>
  shellFixture(name, [ring([0, 0, 600, 600], 0, 1, 45), ring(upper, 1, 1, 45)]);
export const HIP_TOUCH_OFF = hipTouch('HipTouchOffLattice', [30, 70, 70, 170]);
export const HIP_TOUCH_ON = hipTouch('HipTouchOnLattice', [50, 100, 100, 200]);
