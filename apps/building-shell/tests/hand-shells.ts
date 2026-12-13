// Shells made by hand, for tests that read one rule of the walk or the placement off a few faces (`surface-walk.test.ts`, `cricket-ridge.test.ts`).
import type {ShellEdge} from '../src/edges.ts';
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

/** A rising or falling strip over `axis` from `a0` to `a1`, across the other axis 0 to `width`, standing at height `z0` at `a0` and `z1` at `a1`. */
function stripOver(id: number, axis: 'x' | 'y', a0: number, z0: number, a1: number, z1: number, width: number): ShellFace {
  const at = (a: number, c: number, z: number): Vec3 => (axis === 'y' ? [c, a, z] : [a, c, z]);
  const corners = [at(a0, 0, z0), at(a0, width, z0), at(a1, width, z1), at(a1, 0, z1)];
  return upFace(id, ...(axis === 'y' ? corners : corners.reverse()));
}

/** A rising or falling strip over y from `y0` to `y1`, across x 0 to 100, standing at height `z0` at `y0` and `z1` at `y1`. */
export const strip = (id: number, y0: number, z0: number, y1: number, z1: number): ShellFace => stripOver(id, 'y', y0, z0, y1, z1, 100);

/** A vertical Gable face on the plane y = 0, a triangle from x `x0` to `x1` at height `z0`, its apex at (`xa`, `za`). */
export const gableFace = (id: number, x0: number, x1: number, z0: number, xa: number, za: number): ShellFace => handFace(id, 'Gable', [x0, 0, z0], [x1, 0, z0], [xa, 0, za]);

/** A shell of `faces` and no edges: all the walk and the placement read. */
export const shellOf = (...faces: ShellFace[]): TroughShell => ({faces, edges: []});

/** A rising or falling strip over x from `x0` to `x1`, across y 0 to 1000, standing at height `z0` at `x0` and `z1` at `x1`. */
export const stripX = (id: number, x0: number, z0: number, x1: number, z1: number): ShellFace => stripOver(id, 'x', x0, z0, x1, z1, 1000);

/** A face of `kind` with unit `normal` and no loop: all the trough check and the placement's refusals read of a face. */
export const bareFace = (id: number, kind: ShellKind, normal: Vec3): ShellFace => ({
  id, tag: {kind, storey: 0, wall: -1, plane: id, part: 0}, normal, offset: 0, loops: [], area: 1, sources: [],
});

/** Two Roof faces falling toward a trough along +y, each rising `rise` per cm from it: face 0 on its left (the -x side seen from above), face 1 on its right. */
export function fallingFaces(rise: number): ShellFace[] {
  const len = Math.hypot(rise, 1);
  return [bareFace(0, 'Roof', [rise / len, 0, 1 / len]), bareFace(1, 'Roof', [-rise / len, 0, 1 / len])];
}

/** One Valley edge from `a` to `b`, between faces 0 (on its left) and 1, its vertices `v`. */
export const levelEdge = (id: number, a: Vec3, b: Vec3, v: [number, number]): ShellEdge => ({id, kind: 'Valley', a, b, v, faces: [0, 1]});
