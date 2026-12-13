// Shells made by hand, for tests that read one rule of the walk or the placement off a few faces (`surface-walk.test.ts`, `cricket-ridge.test.ts`).
import type {ShellFace} from '../src/faces.ts';
import type {ShellKind, Vec3} from '../src/tags.ts';
import type {TroughShell} from '../src/trough.ts';
import {cross3, dot3, sub3, unit3} from '../src/vec3.ts';

/** A face of `kind` from the corners of its loop, counter-clockwise seen from outside, its plane read from them. */
export function handFace(id: number, kind: ShellKind, ...corners: Vec3[]): ShellFace {
  const normal = unit3(cross3(sub3(corners[1], corners[0]), sub3(corners[2], corners[0])));
  return {id, tag: {kind, storey: 0, wall: -1, plane: id, part: 0}, normal, offset: dot3(normal, corners[0]), loops: [corners], area: 1, sources: []};
}

/** An upward Roof face of the shell from the corners of its loop. */
export const upFace = (id: number, ...corners: Vec3[]): ShellFace => handFace(id, 'Roof', ...corners);

/** A rising or falling strip over y from `y0` to `y1`, across x 0 to 100, standing at height `z0` at `y0` and `z1` at `y1`. */
export const strip = (id: number, y0: number, z0: number, y1: number, z1: number): ShellFace => upFace(id, [0, y0, z0], [100, y0, z0], [100, y1, z1], [0, y1, z1]);

/** A vertical Gable face on the plane y = 0, a triangle from x `x0` to `x1` at height `z0`, its apex at (`xa`, `za`). */
export const gableFace = (id: number, x0: number, x1: number, z0: number, xa: number, za: number): ShellFace => handFace(id, 'Gable', [x0, 0, z0], [x1, 0, z0], [xa, 0, za]);

/** A shell of `faces` and no edges: all the walk and the placement read. */
export const shellOf = (...faces: ShellFace[]): TroughShell => ({faces, edges: []});

/** A rising or falling strip over x from `x0` to `x1`, across y 0 to 1000, standing at height `z0` at `x0` and `z1` at `x1`. */
export const stripX = (id: number, x0: number, z0: number, x1: number, z1: number): ShellFace => upFace(id, [x0, 0, z0], [x1, 0, z1], [x1, 1000, z1], [x0, 1000, z0]);
