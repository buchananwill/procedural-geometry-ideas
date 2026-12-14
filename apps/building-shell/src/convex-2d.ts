// Convex polygons in a plane's own 2D frame: the clipping the region reads are made of. A raw face holds an output triangle
// where the triangle less the face has no area left (`regions.ts`'s `holdersOfTriangle`, and the region invariant of `tests/`).
import type {Vec2} from 'manifold-3d';

/** A convex polygon in a plane's own 2D frame, counter-clockwise. */
export type Convex = Vec2[];

/**
 * Float epsilon for an area sum, in cm² per cm² summed: double arithmetic over float32 positions of a few thousand cm
 * rounds each term at about 1e-13 of its size, so a sum of a few hundred terms keeps 1e-9 of headroom.
 */
export const AREA_EPS_PER_CM2 = 1e-9;

/** The orientation of `a` and `b` about `o`: positive when `o`, `a`, `b` turn counter-clockwise. */
export const orient2 = (o: Vec2, a: Vec2, b: Vec2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

export function area2(poly: Convex): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - a[1] * b[0]; }
  return s / 2;
}

/** `poly` wound counter-clockwise. */
export const ccw = (poly: Convex): Convex => (area2(poly) < 0 ? [...poly].reverse() : poly);

/** The part of a convex polygon on the left of the directed line `a` to `b` (Sutherland-Hodgman). */
export function clipLeft(poly: Convex, a: Vec2, b: Vec2): Convex {
  const out: Convex = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const sp = orient2(a, b, p), sq = orient2(a, b, q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out.length >= 3 ? out : [];
}

/** The area of a convex polygon's overlap with a counter-clockwise triangle. */
export function overlap(poly: Convex, tri: Convex): number {
  let r = poly;
  for (let i = 0; i < 3 && r.length; i++) r = clipLeft(r, tri[i], tri[(i + 1) % 3]);
  return r.length ? area2(r) : 0;
}

/** A convex polygon less a counter-clockwise triangle, as convex pieces. */
export function minus(poly: Convex, tri: Convex): Convex[] {
  const out: Convex[] = [];
  let r = poly;
  for (let i = 0; i < 3 && r.length; i++) {
    const a = tri[i], b = tri[(i + 1) % 3];
    const outside = clipLeft(r, b, a);
    if (outside.length && area2(outside) > 0) out.push(outside);
    r = clipLeft(r, a, b);
  }
  return out;
}

/** The area of `pieces` that no triangle of `tris` covers. */
export function uncoveredArea(pieces: Convex[], tris: readonly Convex[]): number {
  let left = pieces;
  for (const r of tris) left = left.flatMap(p => minus(p, r));
  return left.reduce((s, p) => s + area2(p), 0);
}

/** The triangle with every side moved `d` inward, or null when it is too thin for that (its inradius is at most `d`). */
export function erode(tri: Convex, d: number): Convex | null {
  const A = area2(tri);
  const perimeter = [0, 1, 2].reduce((s, i) => s + Math.hypot(tri[(i + 1) % 3][0] - tri[i][0], tri[(i + 1) % 3][1] - tri[i][1]), 0);
  if (!(A > 0) || (2 * A) / perimeter <= d) return null;
  const lines = [0, 1, 2].map(i => {
    const a = tri[i], b = tri[(i + 1) % 3];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    return {p: [a[0] + d * nx, a[1] + d * ny] as Vec2, v: [b[0] - a[0], b[1] - a[1]] as Vec2};
  });
  const meet = (l: typeof lines[number], m: typeof lines[number]): Vec2 => {
    const den = l.v[0] * m.v[1] - l.v[1] * m.v[0];
    const t = ((m.p[0] - l.p[0]) * m.v[1] - (m.p[1] - l.p[1]) * m.v[0]) / den;
    return [l.p[0] + t * l.v[0], l.p[1] + t * l.v[1]];
  };
  return [meet(lines[2], lines[0]), meet(lines[0], lines[1]), meet(lines[1], lines[2])];
}
