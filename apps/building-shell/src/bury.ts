// Where a wedge ends (covered-storey roofs decisions 17 to 19, BSA.D388, BSA.D391), and the top-down pass that cuts every storey's
// roof parts and ends its wedges (decision 36).
//
// A wedge's section at each depth from its wall is read exactly (`wedge-host.ts`): the most it stands out of the host is the
// highest of a set of gaps, each linear in the depth between two events, a depth at which the arrangement the section is read
// against changes. So the depths at which the wedge stands out are found as a union of intervals, never by sampling.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {decideByStorey, stackOf, storeysOver} from './cover.ts';
import {cutIslandsOver} from './cut.ts';
import {sortedUnique} from './numbers.ts';
import {HeightPlane, distinctPlanes} from './profile.ts';
import {pieceFar} from './rise.ts';
import type {Piece} from './roof/algoB.ts';
import {Pt, dot, planeAt, sub} from './roof/model.ts';
import {along, atAlong} from './roof/wall-line.ts';
import type {StoreyPlan} from './storey.ts';
import {WedgeHost, endGaps, hostOf, hostPlanes} from './wedge-host.ts';

/** A range of depths no wider than this is read once, at its middle: below any distance the shell resolves. */
const MIN_SPAN_CM = 1e-6;

/** The thinnest run of depths that counts as a run. */
const MIN_RUN_CM = 1e-9;

/** Depths this close are one event. */
const EVENT_MERGE_CM = 1e-7;

/** How far past the root of a gap a depth is taken as inside, so the gap there is within tolerance whatever the rounding. */
const ROOT_MARGIN_CM = 1e-6;

/** A gap that changes by less than this per cm of depth is level. */
const LEVEL_SLOPE = 1e-12;

/** The most a gap may differ from the straight line through two readings of it at a third depth between them. */
const LINEAR_SLACK_CM = 1e-6;

/** A depth from the wedge's wall and a position along its wall's line: the wedge's own frame. */
export interface FramePt { s: number; d: number }

/** A line `a s + b d = c`, its normal a unit vector, in the wedge's frame; with its ends where it is a polygon's edge. */
export interface FrameLine { a: number; b: number; c: number; ends?: [FramePt, FramePt] }

/** A depth range's inside part: the depths at which the wedge's section lies inside the host. */
export interface InsideRun { lo: number; hi: number }

const unit = (a: number, b: number, c: number, ends?: [FramePt, FramePt]): FrameLine | undefined => {
  const norm = Math.hypot(a, b);
  return norm < 1e-9 ? undefined : {a: a / norm, b: b / norm, c: c / norm, ends};
};

/** The edge `p` to `q` of a polygon, as a line; undefined where it is a point. */
const edgeLine = (p: FramePt, q: FramePt): FrameLine | undefined => unit(q.d - p.d, p.s - q.s, (q.d - p.d) * p.s + (p.s - q.s) * p.d, [p, q]);

/** Whether `x` lies between `u` and `v`, within the events' merge distance. */
const between = (x: number, u: number, v: number): boolean => x >= Math.min(u, v) - EVENT_MERGE_CM && x <= Math.max(u, v) + EVENT_MERGE_CM;

/** Where two lines meet, within both where they are edges; undefined where they are parallel or miss. */
function meet(p: FrameLine, q: FrameLine): FramePt | undefined {
  const det = p.a * q.b - q.a * p.b;
  if (Math.abs(det) < 1e-9) return undefined;
  const at: FramePt = {s: (p.c * q.b - q.c * p.b) / det, d: (p.a * q.c - q.a * p.c) / det};
  const within = ({ends}: FrameLine): boolean => !ends || (between(at.s, ends[0].s, ends[1].s) && between(at.d, ends[0].d, ends[1].d));
  return within(p) && within(q) ? at : undefined;
}

/** The wedge's frame: a plan point as its position along its wall's line and its depth in from it. */
const frameOf = (host: WedgeHost) => (p: Pt): FramePt => ({s: along(host.piece.wall, p), d: dot(sub(p, host.piece.wall.a), host.piece.wall.n)});

/** A height over the frame: `alpha s + beta d + gamma`. */
export type FramedHeight = readonly [alpha: number, beta: number, gamma: number];

/** A height over the plan as a height over the frame. */
function heightInFrame(host: WedgeHost, plane: HeightPlane): FramedHeight {
  const {wall} = host.piece;
  const gamma = planeAt(plane, atAlong(wall, 0, 0));
  return [planeAt(plane, atAlong(wall, 1, 0)) - gamma, planeAt(plane, atAlong(wall, 0, 1)) - gamma, gamma];
}

/** The line along which two heights over the frame, `p` and `q`, stand level. */
const levelLine = ([pa, pb, pc]: FramedHeight, [qa, qb, qc]: FramedHeight): FrameLine | undefined => unit(pa - qa, pb - qb, qc - pc);

/** Every line the section's reading changes along: the edges of the polygons it is read against, the places two heights stand level, and the band's ends. */
function eventLines(host: WedgeHost, reach: number): FrameLine[] {
  const {piece, levels, outlines} = host;
  const toFrame = frameOf(host);
  const edges = [...outlines.map(x => x.poly), ...levels.flatMap(level => level.patches.map(x => x.patch.poly))]
    .flatMap(poly => poly.map((p, i) => edgeLine(toFrame(p), toFrame(poly[(i + 1) % poly.length]))));
  const heights = distinctPlanes(hostPlanes(host, levels)).map(plane => heightInFrame(host, plane));
  const levelLines = heights.flatMap((p, i) => heights.slice(i + 1).map(q => levelLine(p, q)));
  const bandEnds = [unit(1, 0, piece.bandLo), unit(1, 0, piece.bandHi)];
  const corners: FramePt[] = [piece.bandLo, piece.bandHi].flatMap(s => [0, reach].map(d => ({s, d})));
  const crossesRegion = (l: FrameLine): boolean => {
    const side = corners.map(({s, d}) => l.a * s + l.b * d - l.c);
    return !(side.every(v => v > 1e-9) || side.every(v => v < -1e-9));
  };
  return [...edges, ...levelLines.filter(l => l !== undefined && crossesRegion(l)), ...bandEnds].filter((l): l is FrameLine => l !== undefined);
}

/**
 * The depths at which the arrangement the section is read against changes: where a polygon of the host or wedge has a vertex,
 * and where any two of the lines the reading is cut along meet (`eventLines`), within the wedge's region; and the wedge's wall
 * and reach. Between two such depths the cuts keep their order, so each gap is one linear function of the depth. Lowest first.
 */
function eventDepths(host: WedgeHost, reach: number): number[] {
  const lines = eventLines(host, reach);
  const {bandLo, bandHi} = host.piece;
  const meets = lines.flatMap((p, i) => lines.slice(i + 1).flatMap(q => meet(p, q) ?? []));
  const vertices = lines.flatMap(l => l.ends ?? []);
  const inRegion = ({s, d}: FramePt): boolean => between(s, bandLo, bandHi) && d > 0 && d < reach;
  const events: number[] = [];
  for (const d of sortedUnique([0, ...[...meets, ...vertices].filter(inRegion).map(p => p.d), reach])) {
    if (!events.length || d - events[events.length - 1] > EVENT_MERGE_CM) events.push(d);
  }
  return events;
}

/** The straight line a set of readings lies on between two depths, whether the reading at a third depth between them is on it too. */
const linearBetween = (g1: readonly number[], g2: readonly number[], gm: readonly number[]): boolean =>
  g1.length === g2.length && g1.length === gm.length && gm.every((v, k) => Math.abs(v - (g1[k] + g2[k]) / 2) <= LINEAR_SLACK_CM);

/** Where every gap of two readings, `g1` at `d1` and `g2` at `d2`, is within `SHELL_TOLERANCE_CM` as straight lines of the depth, within (`a`, `b`). */
function insideBetween(g1: readonly number[], g2: readonly number[], d1: number, d2: number, a: number, b: number): InsideRun[] {
  let lo = a, hi = b;
  g1.forEach((v1, k) => {
    const slope = (g2[k] - v1) / (d2 - d1);
    if (Math.abs(slope) <= LEVEL_SLOPE) {
      if (v1 > SHELL_TOLERANCE_CM) hi = -Infinity;
      return;
    }
    const root = d1 + (SHELL_TOLERANCE_CM - v1) / slope;
    if (slope > 0) hi = Math.min(hi, root);
    else lo = Math.max(lo, root);
  });
  const start = lo > a ? lo + ROOT_MARGIN_CM : lo;
  return hi - start > MIN_RUN_CM ? [{lo: start, hi}] : [];
}

/** `runs`, with a run that ends where the next begins made one. */
const joined = (runs: readonly InsideRun[]): InsideRun[] =>
  runs.reduce<InsideRun[]>((all, run) => (all.length && run.lo - all[all.length - 1].hi <= MIN_RUN_CM ? [...all.slice(0, -1), {lo: all[all.length - 1].lo, hi: run.hi}] : [...all, run]), []);

/**
 * The depths within (`a`, `b`), an interval between two events, at which the section lies inside the host. Each gap is linear
 * there, so the section is read at a quarter, the middle and three quarters of the way across: the readings at the two quarters
 * give every gap as a line, and the reading in the middle proves them lines. Where it does not, the interval is halved and each
 * half read again; below `MIN_SPAN_CM` it is read once.
 */
function insideWithin(host: WedgeHost, a: number, b: number): InsideRun[] {
  const width = b - a, mid = (a + b) / 2;
  if (width <= MIN_SPAN_CM) {
    const gaps = endGaps(host, mid);
    return gaps.every(g => g <= SHELL_TOLERANCE_CM) ? [{lo: a, hi: b}] : [];
  }
  const d1 = a + width / 4, d2 = a + (3 * width) / 4;
  const g1 = endGaps(host, d1), g2 = endGaps(host, d2);
  if (linearBetween(g1, g2, endGaps(host, mid))) return insideBetween(g1, g2, d1, d2, a, b);
  return joined([...insideWithin(host, a, mid), ...insideWithin(host, mid, b)]);
}

/** A depth from which the section lies inside the host (`inside`) or stands out of it. */
export interface DepthRange { from: number; inside: boolean }

/** The ranges of (`a`, `b`) the section is inside the host in, `runs`, and stands out of it in, in order. */
function rangesOf(a: number, b: number, runs: readonly InsideRun[]): DepthRange[] {
  const ranges: DepthRange[] = [];
  let at = a;
  for (const run of runs) {
    if (run.lo - at > MIN_RUN_CM) ranges.push({from: at, inside: false});
    ranges.push({from: run.lo, inside: true});
    at = run.hi;
  }
  if (b - at > MIN_RUN_CM) ranges.push({from: at, inside: false});
  return ranges;
}

/**
 * Decisions 17 to 19 (BSA.D388, BSA.D391): the depth from its wall at which a wedge's whole cross-section first lies inside its
 * host after it has first stood out of it. A wedge whose start is hidden has not yet stood out, so it runs on. Undefined where
 * the section stands out of the host from where it first does to the wedge's reach; 0 where it stands out nowhere, or is
 * inside again within `SHELL_TOLERANCE_CM` of the wall, so the wedge builds no part. `above` is the storeys over `plan`,
 * lowest first and each as cut and ended; the host is the plan's own hip roof and every part of them.
 *
 * The depth returned is the first at which the section is inside, found exactly: the section is read between each two events
 * (`eventDepths`), where each gap is linear in the depth, so no interval of depths inside the host is passed over however
 * narrow, and an ending never lies short of the true depth.
 */
export function buryDepth(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[]): number | undefined {
  const reach = pieceFar(plan.building, piece);
  if (!(reach > MIN_SPAN_CM)) return undefined;
  const host = hostOf(plan, piece, above);
  const events = eventDepths(host, reach);
  let stoodOut = false;
  for (let k = 0; k + 1 < events.length; k++) {
    for (const {from, inside} of rangesOf(events[k], events[k + 1], insideWithin(host, events[k], events[k + 1]))) {
      if (!inside) stoodOut = true;
      else if (stoodOut) return from > SHELL_TOLERANCE_CM ? from : 0;
    }
  }
  return stoodOut ? undefined : 0;
}

/** `plan` with each wedge of its kept islands ended at its `buryDepth` below `above`: `farDist` the lesser of that depth and its own. */
function withEnds(plan: StoreyPlan, above: readonly StoreyPlan[]): StoreyPlan {
  const end = (piece: Piece): Piece => {
    if (plan.drops[piece.wall.comp] !== 'kept') return piece;
    const depth = buryDepth(plan, piece, above);
    return depth === undefined || depth >= piece.farDist ? piece : {...piece, farDist: depth};
  };
  return {
    ...plan,
    roof: {...plan.roof, pieces: plan.roof.pieces.map(end)},
    ...(plan.rises ? {rises: plan.rises.map(rise => ({...rise, piece: end(rise.piece)}))} : {}),
  };
}

/**
 * Decision 36: every plan with its cuts and its wedges' ends, from the top storey down, so every host and stack a storey
 * reads is final: each storey's cuts are read from its roof as solved (`cutIslandsOver`, over the unbroken stack of storeys
 * above it), then its wedges are ended against every storey over it, cut and ended.
 */
export const withCutsAndEnds = (plans: readonly StoreyPlan[]): StoreyPlan[] => decideByStorey(plans, 'down', (plan, decided) => {
  const cut: StoreyPlan = {...plan, cuts: cutIslandsOver(plan, stackOf(plan, storeysOver(plan, decided)))};
  return withEnds(cut, [...decided].reverse());
});
