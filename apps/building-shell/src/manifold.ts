// The one place manifold-3d's WASM is loaded, and the helpers every module that builds with it shares. Every module that
// needs Manifold awaits `getManifold()`.
import Module, {type CrossSection, type FillRule, type Manifold, type ManifoldToplevel, type Mesh, type Vec2} from 'manifold-3d';
import {errorMessage} from './errors.ts';
import type {Pt} from './roof/model.ts';
import type {TriSoup} from './weld.ts';

export type Wasm = ManifoldToplevel;

let loading: Promise<Wasm> | undefined;

/** Loads and sets up manifold-3d once per process. */
export function getManifold(): Promise<Wasm> {
  loading ??= Module().then(w => { w.setup(); return w; });
  return loading;
}

/** Anything holding WASM memory. */
export interface Deletable { delete(): void }

/** Registers a Manifold object `body` makes for deletion when it returns or throws, and hands the object back. */
export type Keep = <S extends Deletable>(section: S) => S;

/** Runs `body`, then deletes every object it registered with `keep`, whether it returned or threw. */
export function withSections<T>(body: (keep: Keep) => T): T {
  const live: Deletable[] = [];
  try {
    return body(section => { live.push(section); return section; });
  } finally {
    live.forEach(section => section.delete());
  }
}

/** A plan point as Manifold's `Vec2`. */
export const toVec2 = (p: Pt): Vec2 => [p.x, p.y];

/** Manifold's `Vec2` as a plan point. */
export const fromVec2 = ([x, y]: Vec2): Pt => ({x, y});

/** The region the loops hold, by `fill`: outer loops and holes by parity (`EvenOdd`), or overlapping counter-clockwise polygons united (`Positive`). */
export const regionOf = (wasm: Wasm, keep: Keep, loops: readonly (readonly Pt[])[], fill: FillRule): CrossSection =>
  keep(new wasm.CrossSection(loops.map(l => l.map(toVec2)), fill));

/**
 * Spec decision 11: a welded soup enters Manifold through `ofMesh`, its faceIDs kept; a refusal is a hard error naming
 * `name`. The caller frees the Manifold.
 */
export function soupManifold(wasm: Wasm, soup: TriSoup, name: string): Manifold {
  let m: Manifold;
  try {
    const mesh = new wasm.Mesh({
      numProp: 3,
      vertProperties: new Float32Array(soup.positions),
      triVerts: new Uint32Array(soup.tris),
      faceID: new Uint32Array(soup.faceIDs),
    });
    m = wasm.Manifold.ofMesh(mesh);
  } catch (e) {
    throw new Error(`${name}: Manifold refuses the part: ${errorMessage(e)}`, {cause: e});
  }
  const status = m.status();
  if (status !== 'NoError') { m.delete(); throw new Error(`${name}: Manifold refuses the part as ${status}`); }
  return m;
}

/** A Manifold's mesh read back as a soup, its faceIDs kept; `numProp` is 3, so a vertex is its three coordinates. */
export function soupOf(mesh: Mesh): TriSoup {
  const positions: number[] = [];
  for (let v = 0; v < mesh.numVert; v++) positions.push(mesh.vertProperties[mesh.numProp * v], mesh.vertProperties[mesh.numProp * v + 1], mesh.vertProperties[mesh.numProp * v + 2]);
  return {positions, tris: Array.from(mesh.triVerts), faceIDs: Array.from(mesh.faceID)};
}
