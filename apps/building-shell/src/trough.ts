// The inverse ridges of a built shell (covered-storey roofs decisions 26 and 76, BSA.D422 to BSA.D425): no horizontal edge may sit at
// the minimum meeting of two falling surfaces. A ridge is level with both its faces falling away from it; an inverse ridge is level
// with both falling toward it, and pools water. It reads only the output faces and edges, so it finds an inverse ridge whatever made
// it: a roof against a wall, a roof against a roof, or a cricket. The junctions (`cricket.ts`) and the standard invariant both read it.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import type {ShellEdge} from './edges.ts';
import type {ShellFace} from './faces.ts';
import {makeUnionFind} from './halfedge.ts';
import type {BuildingShell} from './shell.ts';
import type {ShellKind, Vec3} from './tags.ts';
import {cross3, dist3, dot3, lineDistance, sub3, unit3} from './vec3.ts';

/** An edge is level where its ends' heights differ by no more than this. */
export const LEVEL_TOL_CM = SHELL_TOLERANCE_CM;

/** Whether `e` is level: its ends' heights differ by no more than `LEVEL_TOL_CM`. */
export const isLevelEdge = (e: Pick<ShellEdge, 'a' | 'b'>): boolean => Math.abs(e.b[2] - e.a[2]) <= LEVEL_TOL_CM;

/**
 * A face falls toward an edge where, moving from the edge into the face square to it, the face rises by more than this per cm: a
 * vertical face standing above the edge rises 1, a flat face 0. Well under the gentlest roof the app builds (5 degrees rises
 * 0.087), and well over a face's round-off.
 */
export const FALL_TOL = 1e-6;

/** One face of an inverse ridge: its id in the shell, its kind and storey. */
export interface TroughSide { face: number; kind: ShellKind; storey: number }

/**
 * One inverse ridge: a maximal straight level run of ShellEdges, each with both its faces falling toward it, from `a` to `b`. A
 * trough that turns a corner is two, one per straight run, so the stubs two crickets leave at a shared corner are two stubs.
 */
export interface InverseRidge { a: Vec3; b: Vec3; length: number; edges: number[]; sides: TroughSide[] }

/** A cricket's stub (BSA.D425): the level stretch it leaves at one tip, from the tip along its junction for `CRICKET_SINK_CM` / tan(pitch). */
export interface Stub { a: Vec3; b: Vec3 }

/** The shell's own two lists: all the check reads. */
export type TroughShell = Pick<BuildingShell, 'faces' | 'edges'>;

/** Two level edges are one straight run where the sine of the angle between them is under this. */
const PARALLEL_SIN = 1e-6;

/** How far a stub's ends may lie off a run's line, and its reach fall short of the run's, for the run to lie within it. */
export const STUB_SLACK_CM = SHELL_TOLERANCE_CM;

/**
 * Whether `face` rises moving from a level edge along `along` into the face, square to the edge, by more than `FALL_TOL` per cm.
 * `left` says which side of the edge the face lies on: `ShellEdge.faces[0]` lies on the left of `a` to `b` seen from outside, so
 * into it is `normal x along`, and into `faces[1]` is the reverse of its own `normal x along`. A face that faces down is no surface
 * water runs on, so it falls toward nothing.
 */
function fallsToward(face: ShellFace, along: Vec3, left: boolean): boolean {
  if (face.normal[2] < -FALL_TOL) return false;
  const into = cross3(face.normal, along);
  return (left ? into[2] : -into[2]) > FALL_TOL;
}

/**
 * Whether a ShellEdge is level and both its faces fall toward it. An edge no longer than `LEVEL_TOL_CM` is a point of the mesh, no trough: a cricket on a run that short would
 * rake at atan((rise + sink) / (half its length)), a hair from vertical, the face BSA.D429 forbids. The shortest trough of the cricket sweep is 0.0101 cm (the nudge cases).
 */
function isTroughEdge(faces: readonly ShellFace[], e: ShellEdge): boolean {
  if (!isLevelEdge(e) || dist3(e.a, e.b) <= LEVEL_TOL_CM) return false;
  const along = unit3(sub3(e.b, e.a));
  return fallsToward(faces[e.faces[0]], along, true) && fallsToward(faces[e.faces[1]], along, false);
}

/** The two ends of a straight run of edges: the pair of edge ends furthest apart. */
function runEnds(edges: readonly ShellEdge[]): [Vec3, Vec3] {
  const ends = edges.flatMap(e => [e.a, e.b]);
  let best: [Vec3, Vec3] = [ends[0], ends[1]];
  for (const p of ends) for (const q of ends) if (dist3(p, q) > dist3(...best)) best = [p, q];
  return best;
}

/** Whether two level edges run the same way. */
const parallel = (e: ShellEdge, f: ShellEdge): boolean => Math.hypot(...cross3(unit3(sub3(e.b, e.a)), unit3(sub3(f.b, f.a)))) < PARALLEL_SIN;

/** Every straight run of level trough edges that share an end vertex and run the same way, so a trough the union splits at a T-point is measured whole. */
function troughRuns(shell: TroughShell): ShellEdge[][] {
  const troughs = shell.edges.filter(e => isTroughEdge(shell.faces, e));
  const uf = makeUnionFind(troughs.length);
  const byVertex = new Map<number, number[]>();
  troughs.forEach((e, i) => e.v.forEach(v => {
    const at = byVertex.get(v) ?? [];
    for (const j of at) if (parallel(e, troughs[j])) uf.join(i, j);
    byVertex.set(v, [...at, i]);
  }));
  const runs = new Map<number, ShellEdge[]>();
  troughs.forEach((e, i) => runs.set(uf.find(i), [...(runs.get(uf.find(i)) ?? []), e]));
  return [...runs.values()];
}

/**
 * Whether the run from `a` to `b` lies within `stubs`: every point of it within one of those that lie along its line, a stub
 * and the stub of a cricket on a short junction (decision 28) together.
 */
function withinStubs(a: Vec3, b: Vec3, stubs: readonly Stub[]): boolean {
  const length = dist3(a, b), along = unit3(sub3(b, a));
  const spans = stubs
    .filter(s => lineDistance(s.a, a, b) <= STUB_SLACK_CM && lineDistance(s.b, a, b) <= STUB_SLACK_CM)
    .map((s): [number, number] => [dot3(sub3(s.a, a), along), dot3(sub3(s.b, a), along)].sort((p, q) => p - q) as [number, number])
    .sort((p, q) => p[0] - q[0]);
  let reach = 0;
  for (const [from, to] of spans) {
    if (from > reach + STUB_SLACK_CM) break;
    reach = Math.max(reach, to);
  }
  return reach >= length - STUB_SLACK_CM;
}

/**
 * Every inverse ridge of `shell` that lies within none of `stubs` (BSA.D425): its level trough edges joined into straight runs
 * where two share an end vertex and run the same way. The cricket-free shell has no stub (decision 36), so every run on it is
 * one, however short.
 */
export function inverseRidges(shell: TroughShell, stubs: readonly Stub[]): InverseRidge[] {
  return troughRuns(shell).flatMap((run): InverseRidge[] => {
    const [a, b] = runEnds(run);
    if (withinStubs(a, b, stubs)) return [];
    const ids = [...new Set(run.flatMap(e => e.faces))].sort((x, y) => x - y);
    const sides = ids.map((face): TroughSide => ({face, kind: shell.faces[face].tag.kind, storey: shell.faces[face].tag.storey}));
    return [{a, b, length: dist3(a, b), edges: run.map(e => e.id), sides}];
  });
}
