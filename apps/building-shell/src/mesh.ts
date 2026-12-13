// The union's output mesh as every stage after it reads it: a leaf module, so the cleaning, the imprint and step 4
// can name it without importing the union (the type review of WP3.6, N6).

import type {Vec3} from './tags.ts';
import {cross3, sub3} from './vec3.ts';

/** The union's output mesh: float32 positions, vertex indices, one input faceID per triangle. */
export interface ShellMesh { positions: Float32Array; tris: Uint32Array; faceIDs: Uint32Array }

/** The area of triangle `t` of `mesh`. */
export function triArea(mesh: ShellMesh, t: number): number {
  const P = mesh.positions;
  const v = (j: number): Vec3 => { const i = 3 * mesh.tris[3 * t + j]; return [P[i], P[i + 1], P[i + 2]]; };
  const a = v(0);
  return Math.hypot(...cross3(sub3(v(1), a), sub3(v(2), a))) / 2;
}
