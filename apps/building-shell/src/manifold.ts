// The one place manifold-3d's WASM is loaded, and the helpers every module that builds with it shares. Every module that
// needs Manifold awaits `getManifold()`.
import Module, {type ManifoldToplevel, type Vec2} from 'manifold-3d';
import type {Pt} from './roof/model.ts';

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
