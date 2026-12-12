// The depths at which a wedge's section changes how it is read against its host (covered-storey roofs decisions 17 to 19): the
// polygons the section is cut at and the places two heights stand level, as lines over the wedge's own frame, and where they meet.
// Only lines that pass through the wedge's rectangle are read, so a polygon or plane that stands over none of it adds no event.
import {sortedUnique} from './numbers.ts';
import {segmentMeetsBox} from './plan-region.ts';
import {distinctPlanes} from './profile.ts';
import {HeightPlane, Pt, dot, planeAt, sub} from './roof/model.ts';
import {along, atAlong} from './roof/wall-line.ts';
import {WedgeHost, hostPlanes, hostPolys} from './wedge-host.ts';

/** Depths this close are one event. */
const EVENT_MERGE_CM = 1e-7;

/** A frame line whose normal is shorter than this is no line, and two whose normals differ by less never meet. */
const FRAME_EPS = 1e-9;

/** A depth from the wedge's wall and a position along its wall's line: the wedge's own frame. */
interface FramePt { s: number; d: number }

/** A line `a s + b d = c`, its normal a unit vector, in the wedge's frame; with its ends where it is a polygon's edge. */
interface FrameLine { a: number; b: number; c: number; ends?: [FramePt, FramePt] }

const unit = (a: number, b: number, c: number, ends?: [FramePt, FramePt]): FrameLine | undefined => {
  const norm = Math.hypot(a, b);
  return norm < FRAME_EPS ? undefined : {a: a / norm, b: b / norm, c: c / norm, ends};
};

/** The edge `p` to `q` of a polygon, as a line; undefined where it is a point. */
const edgeLine = (p: FramePt, q: FramePt): FrameLine | undefined => unit(q.d - p.d, p.s - q.s, (q.d - p.d) * p.s + (p.s - q.s) * p.d, [p, q]);

/** Whether `x` lies between `u` and `v`, within the events' merge distance. */
const between = (x: number, u: number, v: number): boolean => x >= Math.min(u, v) - EVENT_MERGE_CM && x <= Math.max(u, v) + EVENT_MERGE_CM;

/** Where two lines meet, within both where they are edges; undefined where they are parallel or miss. */
function meet(p: FrameLine, q: FrameLine): FramePt | undefined {
  const det = p.a * q.b - q.a * p.b;
  if (Math.abs(det) < FRAME_EPS) return undefined;
  const at: FramePt = {s: (p.c * q.b - q.c * p.b) / det, d: (p.a * q.c - q.a * p.c) / det};
  const within = ({ends}: FrameLine): boolean => !ends || (between(at.s, ends[0].s, ends[1].s) && between(at.d, ends[0].d, ends[1].d));
  return within(p) && within(q) ? at : undefined;
}

/** The wedge's frame: a plan point as its position along its wall's line and its depth in from it. */
const frameOf = ({piece}: WedgeHost) => (p: Pt): FramePt => ({s: along(piece.wall, p), d: dot(sub(p, piece.wall.a), piece.wall.n)});

/** A height over the frame: `alpha s + beta d + gamma`. */
type FramedHeight = readonly [alpha: number, beta: number, gamma: number];

/** A height over the plan as a height over the frame. */
function heightInFrame({piece}: WedgeHost, plane: HeightPlane): FramedHeight {
  const {wall} = piece;
  const gamma = planeAt(plane, atAlong(wall, 0, 0));
  return [planeAt(plane, atAlong(wall, 1, 0)) - gamma, planeAt(plane, atAlong(wall, 0, 1)) - gamma, gamma];
}

/** The line along which two heights over the frame, `p` and `q`, stand level. */
const levelLine = ([pa, pb, pc]: FramedHeight, [qa, qb, qc]: FramedHeight): FrameLine | undefined => unit(pa - qa, pb - qb, qc - pc);

/**
 * Every line the section's reading changes along, where it passes through the wedge's rectangle: the edges of the polygons the
 * section is read against, the places two heights stand level, and the band's ends.
 */
function eventLines(host: WedgeHost, reach: number): FrameLine[] {
  const {piece, levels, outlines, region} = host;
  const toFrame = frameOf(host);
  const edges = hostPolys(outlines, levels).flatMap(poly => poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length];
    return segmentMeetsBox(p, q, region) ? [edgeLine(toFrame(p), toFrame(q))] : [];
  }));
  const heights = distinctPlanes(hostPlanes(host, levels)).map(plane => heightInFrame(host, plane));
  const levelLines = heights.flatMap((p, i) => heights.slice(i + 1).map(q => levelLine(p, q)));
  const bandEnds = [unit(1, 0, piece.bandLo), unit(1, 0, piece.bandHi)];
  const corners: FramePt[] = [piece.bandLo, piece.bandHi].flatMap(s => [0, reach].map(d => ({s, d})));
  const crossesRegion = (l: FrameLine): boolean => {
    const side = corners.map(({s, d}) => l.a * s + l.b * d - l.c);
    return !(side.every(v => v > FRAME_EPS) || side.every(v => v < -FRAME_EPS));
  };
  return [...edges, ...levelLines.filter(l => l !== undefined && crossesRegion(l)), ...bandEnds].filter((l): l is FrameLine => l !== undefined);
}

/**
 * The depths at which the arrangement the section is read against changes: where a polygon of the host or wedge has a vertex,
 * and where any two of the lines the reading is cut along meet (`eventLines`), within the wedge's region; and the wedge's wall
 * and reach. Between two such depths the cuts keep their order, so each gap is one linear function of the depth. Lowest first.
 */
export function eventDepths(host: WedgeHost, reach: number): number[] {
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
