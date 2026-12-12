// Whether a plan point lies in a polygon, in the loops of an island, or on their boundary: the plan tests every module that reads
// a roof, a wall outline or a cut shares.
import {WALK_EPS} from './profile.ts';
import {Comp, Pt, compLoops, pointInPoly} from './roof/model.ts';

/** Whether `p` lies within `WALK_EPS` of a polygon's boundary. */
export function onBoundary(p: Pt, poly: readonly Pt[]): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], c = poly[(i + 1) % poly.length];
    const dx = c.x - a.x, dy = c.y - a.y, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    if (Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) <= WALK_EPS) return true;
  }
  return false;
}

/** Whether `p` lies in a polygon, its boundary included (`closed`) or not. */
export const inPoly = (p: Pt, poly: readonly Pt[], closed: boolean): boolean => (onBoundary(p, poly) ? closed : pointInPoly(p, [...poly]));

/**
 * Whether `p` lies in the region the loops hold: inside the outer loop (the first) and outside every hole (the rest).
 * Strictly, off every loop; `closed`, the outer loop included and the holes' loops not.
 */
export const insideLoops = (loops: readonly (readonly Pt[])[], p: Pt, closed = false): boolean =>
  inPoly(p, loops[0], closed) && !loops.slice(1).some(h => inPoly(p, h, !closed));

/** Whether `p` lies in an island's true footprint (`insideLoops` of its loops). */
export const insideIsland = (comp: Comp, p: Pt, closed = false): boolean => insideLoops(compLoops(comp), p, closed);
