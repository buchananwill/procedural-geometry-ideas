// A piecewise-planar surface read along one straight line: where the line meets a polygon's boundary and where two planes
// stand level along it, so that between those cuts every height read along the line is one plane's. The walk of gable rise
// decision 11 (`rise.ts`) reads a roof this way, and so do the cut condition (`cover.ts`) and the wedge's ending (`bury.ts`).
import {sortedUnique} from './numbers.ts';
import {Plane, Pt, add, mul, planeAt} from './roof/model.ts';

/** Coordinates within this are one point, for the walk's exact intersections. */
export const WALK_EPS = 1e-7;

/** The parameters `t` at which the line `o + t n` meets a polygon's boundary: every crossing and every vertex on it. */
export function lineCuts(o: Pt, n: Pt, poly: readonly Pt[]): number[] {
  // The walk runs square to an axis-aligned wall, so `n` is a unit axis: `x` (or `y`) is fixed along the line.
  const fixedX = Math.abs(n.y) > 0.5;
  const fixed = fixedX ? o.x : o.y;
  const param = (q: Pt): number => (fixedX ? (q.y - o.y) * n.y : (q.x - o.x) * n.x);
  const out: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const fa = (fixedX ? a.x : a.y) - fixed, fb = (fixedX ? b.x : b.y) - fixed;
    if (Math.abs(fa) <= WALK_EPS) out.push(param(a));
    if (fa * fb < 0 && Math.abs(fb) > WALK_EPS) {
      const k = fa / (fa - fb);
      out.push(param({x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k}));
    }
  }
  return out;
}

/** A plane as a height over the plan: `gx x + gy y + c`. */
export type HeightPlane = Pick<Plane, 'gx' | 'gy' | 'c'>;

/** `planes` with every plane that is exactly another's left out. */
export const distinctPlanes = (planes: readonly HeightPlane[]): HeightPlane[] =>
  [...new Map(planes.map((pl): [string, HeightPlane] => [`${pl.gx},${pl.gy},${pl.c}`, pl])).values()];

/** The parameters `t > 0` at which two of `planes` stand at one height along the line `o + t n`. */
export function planeCrossings(planes: readonly HeightPlane[], o: Pt, n: Pt): number[] {
  const lines = distinctPlanes(planes).map((pl): [number, number] => [planeAt(pl, o), pl.gx * n.x + pl.gy * n.y]);
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const ds = lines[i][1] - lines[j][1];
      if (Math.abs(ds) <= 1e-12) continue;
      const t = (lines[j][0] - lines[i][0]) / ds;
      if (t > 0) out.push(t);
    }
  }
  return out;
}

/** The stretch `[from, to]` of a line, as distances along it. */
export interface LineStretch { from: number; to: number }

/**
 * The stretches of the segment from `o` along the unit axis `n` for `length`, cut at every point where it meets the
 * boundary of one of `polys` and where two of `planes` stand level along it. Stretches no longer than `WALK_EPS` are
 * left out.
 */
export function stretchesAlong(o: Pt, n: Pt, length: number, polys: readonly (readonly Pt[])[], planes: readonly HeightPlane[]): LineStretch[] {
  const cuts = sortedUnique([0, length, ...polys.flatMap(poly => lineCuts(o, n, poly)), ...planeCrossings(planes, o, n)].filter(t => t >= 0 && t <= length));
  return cuts.slice(1).map((to, k): LineStretch => ({from: cuts[k], to})).filter(s => s.to - s.from > WALK_EPS);
}

/**
 * The two ends of a stretch, as a quantity that is linear along it stands there: `read` at the stretch's quarter points,
 * carried along its line to both ends. The ends themselves are not read, since a stretch ends on a boundary where what is
 * read can change. Undefined where `read` is undefined at a quarter point.
 */
export function endsOf({from, to}: LineStretch, read: (t: number) => number | undefined): [number, number] | undefined {
  const near = from + (to - from) / 4, far = from + (3 * (to - from)) / 4;
  const atNear = read(near), atFar = read(far);
  if (atNear === undefined || atFar === undefined) return undefined;
  const slope = (atFar - atNear) / (far - near);
  return [atNear - slope * (near - from), atFar + slope * (to - far)];
}

/** The point at `t` along the line from `o` in the direction `n`. */
export const pointAlong = (o: Pt, n: Pt, t: number): Pt => add(o, mul(n, t));
