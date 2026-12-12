// A prism of plan loops as a closed triangle soup: the one extrusion every wall prism, holed hip solid and cutter is made by.
import {Wasm, toVec2} from './manifold.ts';
import type {Pt} from './roof/model.ts';
import type {Plane3} from './tags.ts';
import type {TriIndices, TriSoup} from './weld.ts';

/** The horizontal plane at height `z`, facing up or down. */
export const horizontal = (z: number, up: boolean): Plane3 => (up ? {n: [0, 0, 1], d: z} : {n: [0, 0, -1], d: -z});

/**
 * Triangulates `loops` (an outer loop and its holes, or one simple CCW polygon), returning index triples into their
 * concatenation, CCW seen from +z.
 */
export function triangulateLoops(wasm: Wasm, loops: Pt[][]): TriIndices[] {
  return wasm.triangulate(loops.map(l => l.map(toVec2)));
}

/** The side of a prism from vertex `edge` to vertex `edge + 1` of loop `loop`, with the faceID it carries. */
export interface PrismSide { loop: number; edge: number; face: number }

/** The faceIDs a prism carries: its bottom, its top (none where it is open), and each side it builds. */
export interface PrismFaces { bottom: number; top: number | undefined; sides: PrismSide[] }

/**
 * The loops extruded from height `lo` to `hi`: each loop is written at `lo` and then each at `hi`, the caps are
 * triangulated from the loops together, the holes holes in them, and a side is built for each of `faces.sides`.
 */
export function extrudeLoops(wasm: Wasm, loops: Pt[][], lo: number, hi: number, faces: PrismFaces): TriSoup {
  const starts: number[] = [];
  const m = loops.reduce((s, l) => { starts.push(s); return s + l.length; }, 0);
  const positions: number[] = [];
  for (const l of loops) for (const p of l) positions.push(p.x, p.y, lo);
  for (const l of loops) for (const p of l) positions.push(p.x, p.y, hi);
  const tris: number[] = [], faceIDs: number[] = [];
  for (const [a, b, c] of triangulateLoops(wasm, loops)) {
    tris.push(a, c, b); faceIDs.push(faces.bottom);
    if (faces.top !== undefined) { tris.push(m + a, m + b, m + c); faceIDs.push(faces.top); }
  }
  for (const {loop, edge, face} of faces.sides) {
    const i = starts[loop] + edge, j = starts[loop] + (edge + 1) % loops[loop].length;
    tris.push(i, j, m + j, i, m + j, m + i);
    faceIDs.push(face, face);
  }
  return {positions, tris, faceIDs};
}
