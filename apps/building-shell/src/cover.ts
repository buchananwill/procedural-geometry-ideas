// Covered-storey roofs decisions 1, 9 to 14 (`building-shell-covered-storey-roofs-decisions.md`): what stands over a
// storey's plate. The plate Rings a storey's roof is solved over, how a wall top stands against the storey above, which
// islands of a roof Building build no roof part (covered by the storey above, or swallowed by a lower roof), and the
// kept roof's height, the surface a lower roof is read as.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {ShellFixture, StoreyRing, rectWithinUnion, storeyRects, storeyRings} from './fixture.ts';
import {BandClip, FacePoly, builtSurface, inwardOf, keepWhole, storeyPieces} from './rise.ts';
import type {GableRise, LineId} from './ring-forms.ts';
import {Building, Pt, Rect, Wall, compLoops, planeAt, pointInPoly} from './roof/model.ts';
import {WALL_LINE_EPS} from './roof/wall-line.ts';
import type {StoreyPlan} from './storey.ts';

/** One island of a storey's plan. */
export interface PlanIsland {
  storey: number;   // the storey whose plan holds it
  island: number;   // its index among that plan's islands
  loops: Pt[][];    // its outer loop (CCW), then its holes
}

/** The islands of a plan's roof Building, in `StoreyPlan.building` order. */
export const planIslands = (plan: StoreyPlan): PlanIsland[] =>
  plan.building.comps.map((comp, island): PlanIsland => ({storey: plan.storey, island, loops: compLoops(comp)}));

/** Storey n's plate Rings: those whose top storey is n, less any whose rectangle storey n + 1's plan wholly holds. */
export function plateRings(f: ShellFixture, n: number): StoreyRing[] {
  const above = storeyRects(f, n + 1);
  return storeyRings(f, n).filter(({ring}) => ring.baseStorey + ring.storeys - 1 === n && !rectWithinUnion(ring.rect, above));
}

// ---- Where a wedge starts (decisions 13 and 14) --------------------------------------------------------------------

/** How a roof wall's top stands against storey n + 1 at plan point `p` on the wall. */
export type WallTopCover = 'exposed' | 'covered' | 'abutted';

/** Whether the union of closed rectangles holds `q`. */
const heldBy = (rects: readonly Rect[], q: Pt): boolean => rects.some(([x0, y0, x1, y1]) => x0 <= q.x && q.x <= x1 && y0 <= q.y && q.y <= y1);

/** Decision 13: the plan `rects` read `WALL_LINE_EPS` inside and outside a wall at `p` whose inward normal is `inward`. */
function coverAt(rects: readonly Rect[], p: Pt, inward: Pt): WallTopCover {
  if (heldBy(rects, {x: p.x + inward.x * WALL_LINE_EPS, y: p.y + inward.y * WALL_LINE_EPS})) return 'covered';
  return heldBy(rects, {x: p.x - inward.x * WALL_LINE_EPS, y: p.y - inward.y * WALL_LINE_EPS}) ? 'abutted' : 'exposed';
}

/**
 * Decision 13: storey n + 1's plan, read `WALL_LINE_EPS` either side of the wall `w` at `p`. `'covered'` where it holds the
 * point just inside the wall; `'abutted'` where it holds only the point just outside; `'exposed'` where it holds neither.
 */
export function wallTopCover(f: ShellFixture, n: number, w: Wall, p: Pt): WallTopCover {
  return coverAt(storeyRects(f, n + 1), p, w.n);
}

/**
 * One claimed band cut to the stretches of its line where the wall top is not covered, each stretch a band with the
 * band's settings. Stretches that touch are one band, so a band `rects` cover nowhere comes back whole.
 */
function uncoveredBands(rects: readonly Rect[], line: LineId, band: GableRise): GableRise[] {
  const inward = inwardOf(line.n);
  const alongX = line.axis === 'y';
  const onLine = (s: number): Pt => (alongX ? {x: s, y: line.at} : {x: line.at, y: s});
  const ends = rects.flatMap(([x0, y0, x1, y1]) => (alongX ? [x0, x1] : [y0, y1]));
  const cuts = [...new Set(ends.filter(s => s > band.lo && s < band.hi))].sort((a, b) => a - b);
  const stops = [band.lo, ...cuts, band.hi];
  const out: GableRise[] = [];
  stops.slice(1).forEach((hi, k) => {
    const lo = stops[k];
    if (coverAt(rects, onLine((lo + hi) / 2), inward) === 'covered') return;
    const last = out[out.length - 1];
    if (last && last.hi === lo) last.hi = hi;
    else out.push({...band, lo, hi});
  });
  return out;
}

/**
 * Decision 14: every claimed band of storey n clipped to its exposed and abutted stretches, so a covered stretch of wall
 * top starts no gable. A storey with no storey above clips nothing.
 */
export function coverClip(f: ShellFixture, n: number): BandClip {
  const rects = storeyRects(f, n + 1);
  if (!rects.length) return keepWhole;
  return (line, bands) => bands.flatMap(band => uncoveredBands(rects, line, band));
}

// ---- The kept roof ---------------------------------------------------------------------------------------------------

/**
 * The world height of storey `plan`'s kept roof as solved at plan point `p`: the hip roof raised by its algorithm B gable
 * pieces and rises, before any cut or ending (decision 10). Only the islands whose roof is kept (`plan.drops`) stand.
 * Undefined where `p` is off every kept island's roof.
 */
export function keptRoofHeight(plan: StoreyPlan, p: Pt): number | undefined {
  const b = plan.building;
  const pieces = storeyPieces(plan);
  for (const [ci, comp] of b.comps.entries()) {
    if (plan.drops[ci] !== 'kept') continue;
    const faces = plan.roof.faces.filter(f => f.wall.comp === ci).map((f): FacePoly => ({plane: f.wall.plane, poly: f.poly, built: true, replaced: false}));
    const plane = builtSurface(b, comp, faces, pieces.filter(x => x.wall.comp === ci))(p);
    if (plane !== undefined) return plan.plate + planeAt(b.planes[plane], p);
  }
  return undefined;
}

// ---- Plate islands that build no roof (decisions 9 to 12) -----------------------------------------------------------

/** Why an island of a storey's roof Building builds no roof part; 'kept' where it builds them. */
export type RoofDrop = 'kept' | 'covered' | 'swallowed';

/** The roof Building's no-drop default: every island kept. */
export const keptDrops = (b: Building): RoofDrop[] => b.comps.map((): RoofDrop => 'kept');

/** The spacing, in cm, of the points a plate cell is read at under a lower roof; a cell's own corners are always read. */
export const SWALLOW_SAMPLE_CM = 10;

/** `count + 1` coordinates from `lo` to `hi` inclusive, no further apart than `SWALLOW_SAMPLE_CM`. */
function lattice(lo: number, hi: number): number[] {
  const count = Math.max(1, Math.ceil((hi - lo) / SWALLOW_SAMPLE_CM));
  return Array.from({length: count + 1}, (_, i) => lo + ((hi - lo) * i) / count);
}

/** Whether an island's loops (outer loop, then holes) hold `c`. */
const islandHolds = (loops: readonly Pt[][], c: Pt): boolean => pointInPoly(c, loops[0]) && !loops.slice(1).some(h => pointInPoly(c, h));

/**
 * The island's plate area outside storey n + 1's plan, as the rectangles of the grid its loops and that plan's loops
 * make: each rectangle lies wholly in or wholly out of each, so its middle decides.
 */
function exposedCells(island: PlanIsland, above: Building | undefined): Rect[] {
  const corners = [...island.loops, ...(above?.comps.flatMap(compLoops) ?? [])].flat();
  const stops = (coord: (p: Pt) => number): number[] => [...new Set(corners.map(coord))].sort((a, b) => a - b);
  const xs = stops(p => p.x), ys = stops(p => p.y);
  const cells: Rect[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    for (let j = 0; j + 1 < ys.length; j++) {
      const middle = {x: (xs[i] + xs[i + 1]) / 2, y: (ys[j] + ys[j + 1]) / 2};
      if (islandHolds(island.loops, middle) && !above?.inside(middle)) cells.push([xs[i], ys[j], xs[i + 1], ys[j + 1]]);
    }
  }
  return cells;
}

/** Whether `lower`'s kept roof stands over every point of `cell` at least `SHELL_TOLERANCE_CM` above height `level`. */
function cellUnderRoof(lower: StoreyPlan, level: number, [x0, y0, x1, y1]: Rect): boolean {
  const ys = lattice(y0, y1);
  return lattice(x0, x1).every(x => ys.every(y => {
    const roof = keptRoofHeight(lower, {x, y});
    return roof !== undefined && roof >= level + SHELL_TOLERANCE_CM;
  }));
}

/**
 * Decisions 9 and 10: the island builds no roof part where storey n + 1's plan wholly holds it (`'covered'`), or where its
 * plate area outside that plan lies wholly under one lower storey's kept roof as solved (`'swallowed'`: every point of
 * that area, at the island's plate height, is under it). Otherwise `'kept'`.
 */
function islandDrop(plan: StoreyPlan, island: PlanIsland, above: StoreyPlan | undefined, lower: readonly StoreyPlan[]): RoofDrop {
  const cells = exposedCells(island, above?.wallBuilding);
  if (!cells.length) return 'covered';
  return lower.some(q => cells.every(cell => cellUnderRoof(q, plan.plate, cell))) ? 'swallowed' : 'kept';
}

/**
 * Decision 12: every plan with its `drops` decided, from the bottom storey up, so a roof that is itself dropped swallows
 * nothing. The plans come back in the order given, each a copy; none is changed.
 */
export function withDrops(plans: readonly StoreyPlan[]): StoreyPlan[] {
  const decided = new Map<StoreyPlan, StoreyPlan>();
  const lower: StoreyPlan[] = [];
  for (const plan of [...plans].sort((a, b) => a.storey - b.storey)) {
    const above = plans.find(p => p.storey === plan.storey + 1);
    const drops = planIslands(plan).map(island => islandDrop(plan, island, above, lower));
    const done = {...plan, drops};
    decided.set(plan, done);
    lower.push(done);
  }
  return plans.map(plan => {
    const done = decided.get(plan);
    if (!done) throw new Error(`${plan.label} storey ${plan.storey}: its drops were not decided`);
    return done;
  });
}
