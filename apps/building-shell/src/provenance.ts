// Face provenance (journal decisions 130 and 156; Cell removal decisions 20 to 28): wall provenance, which the union
// otherwise drops. Every Wall and Gable face carries the Ring sides its raw wall came from, read from the fixture's Ring
// rectangles, the storey's union walls and its covered rises' bands (journal decision 244), never from anything inside
// the mesh. Browser-safe.
import {RING_SIDES, ShellFixture, StoreyRing, storeyRings} from './fixture.ts';
import type {ShellFace} from './faces.ts';
import {WallLine, loopRuns, ringLoops, ringSideLines} from './ring-forms.ts';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {sortedUnique} from './numbers.ts';
import {plateRings} from './cover.ts';
import {roofForms} from './storey.ts';
import {Vec3, tagLabel} from './tags.ts';
import type {ShellKind} from './tags.ts';
import {snapCm} from './weld.ts';

/**
 * One face's provenance: the Ring and the side its raw wall came from. `ringModelIndex` is the Ring's model index (its
 * index in the fixture's `rings`, or, for a shell from `input@1`, the file's own model index); `side` is the side
 * index, side i running from corner i to corner i + 1. Spec 23 as amended (journal decision 156, F1) keeps the two
 * apart: a prototype-native fixture's side index is its compass order (S = 0, E = 1, N = 2, W = 3), and a shell from
 * `input@1` carries the file's own slots, mapped back by the adapter (`withFileModelIndices`).
 */
export interface SideSource { ringModelIndex: number; side: number }

/** A stretch `[lo, hi]` of a face's line, along `alongWall`, over which one Ring side's raw wall is visible on it. */
export interface SourceSpan { lo: number; hi: number; source: SideSource }

/** Sources in the spec's order: ascending by model index, then by side. */
export const compareSources = (a: SideSource, b: SideSource): number => a.ringModelIndex - b.ringModelIndex || a.side - b.side;

const sameSource = (a: SideSource, b: SideSource): boolean => a.ringModelIndex === b.ringModelIndex && a.side === b.side;

/** Whether a straight line `l` is the face's line: its axis, its place, and an inward normal opposite the face's. */
function onFaceLine(l: WallLine, axis: 'x' | 'y', at: number, outward: number): boolean {
  return l.axis === axis && l.n === (outward > 0 ? `-${axis}` : `+${axis}`) && Math.abs(l.at - at) <= SHELL_TOLERANCE_CM;
}

/** The face kinds that name a Ring side as their source. */
export type SourcedKind = Extract<ShellKind, 'Wall' | 'Gable'>;

/** The Rings whose sides a face of one kind can name, and the stretches of their lines where those sides show. */
export interface Visible { rings: StoreyRing[]; stretches: WallLine[] }

/** The union walls of `rings`: the outline they trace. */
const outlineWalls = (rings: readonly StoreyRing[]): WallLine[] => ringLoops(rings).flatMap(loopRuns);

/**
 * The stretches of a storey's lines where a Ring side shows, for a Wall face and for a Gable face (covered-storey roofs
 * decision 4). A Wall face stands on the wall prisms' outline, the union walls of every Ring on the storey. A Gable face
 * stands on the roof's, the union walls of the storey's plate Rings alone, and the bands of its covered rises (journal
 * decision 244, gable rise decision 14); only a plate Ring's side claims a gable. A covered rise stands on a stretch of a
 * Ring side that a neighbouring Ring covers at plate level (journal decision 243, rule 3), so its Gable face lies where no
 * union wall does; its band is that face's visible stretch, and the Ring and side that claim it are its source, whether or
 * not the line holds a union wall.
 */
export function visibleStretches(fixture: ShellFixture, storey: number, kind: SourcedKind): Visible {
  if (kind === 'Wall') {
    const rings = storeyRings(fixture, storey);
    return {rings, stretches: outlineWalls(rings)};
  }
  const rings = plateRings(fixture, storey);
  const covered = roofForms(fixture, storey).covered.map(({line, rise}): WallLine => ({axis: line.axis, at: line.at, n: line.n, lo: rise.lo, hi: rise.hi}));
  return {rings, stretches: [...outlineWalls(rings), ...covered]};
}

/**
 * Journal decisions 130 and 156, F9, and 244: the Ring sides visible on a Wall or Gable face's line, along `alongWall`
 * (world x on a face facing ±y, world y on one facing ±x). A span is a stretch of a Ring side that lies on one of the
 * storey's visible stretches (`visibleStretches`: its union walls and its covered rises' bands); where several Rings'
 * sides coincide there, the lowest index wins (decision 128's total order), the same rule as the wall's form and as a
 * claimed band's. A Wall face lies on such a stretch; a Gable face beyond them takes the nearest (`sourceAt`). Empty for
 * every other kind. One reader per fixture, so each storey is traced once.
 */
export function makeSourceSpans(fixture: ShellFixture): (face: ShellFace) => SourceSpan[] {
  const seen = new Map<string, Visible>();
  const visibleOf = (storey: number, kind: SourcedKind): Visible => {
    const key = `${kind}${storey}`;
    let v = seen.get(key);
    if (!v) { v = visibleStretches(fixture, storey, kind); seen.set(key, v); }
    return v;
  };
  return face => {
    const kind = face.tag.kind;
    if (kind !== 'Wall' && kind !== 'Gable') return [];
    const [nx, ny] = face.normal;
    const axis = Math.abs(ny) > Math.abs(nx) ? 'y' : 'x';
    const outward = axis === 'y' ? ny : nx;
    const at = face.offset * outward;
    const {rings, stretches} = visibleOf(face.tag.storey, kind);
    const visible = stretches.filter(l => onFaceLine(l, axis, at, outward));
    const candidates: SourceSpan[] = rings.flatMap(({index, ring}) => {
      const lines = ringSideLines(ring.rect);
      return RING_SIDES.flatMap((side, k) => {
        const l = lines[side];
        if (!onFaceLine(l, axis, at, outward)) return [];
        // Only the stretches of the side that lie on a union wall (journal decision 156, F9) or a covered rise's band
        // (journal decision 244).
        return visible.flatMap(w => {
          const lo = Math.max(l.lo, w.lo), hi = Math.min(l.hi, w.hi);
          return hi > lo ? [{lo, hi, source: {ringModelIndex: index, side: k}}] : [];
        });
      });
    });
    const stops = sortedUnique(candidates.flatMap(c => [c.lo, c.hi]));
    const spans: SourceSpan[] = [];
    for (let i = 0; i + 1 < stops.length; i++) {
      const mid = (stops[i] + stops[i + 1]) / 2;
      const winner = candidates.filter(c => c.lo <= mid && mid <= c.hi).sort((a, b) => compareSources(a.source, b.source))[0];
      if (!winner) continue;
      const last = spans[spans.length - 1];
      if (last && last.hi === stops[i] && sameSource(last.source, winner.source)) last.hi = stops[i + 1];
      else spans.push({lo: stops[i], hi: stops[i + 1], source: winner.source});
    }
    return spans;
  };
}

/**
 * Whether a face takes the nearest span where none holds a point of it: a Gable's, whose piece's band can reach past its
 * wall's ends over the roof beside it (measured on random courtyards: a band from y 100 to 750 over a wall from 300
 * to 650), and over a stretch the union buries (decision 156, F9's T probe). Those parts still stand on that line.
 */
export const reachesOut = (face: ShellFace): boolean => face.tag.kind === 'Gable';

/**
 * The source at `s` along a face's line (`alongWall`): the span holding it, within `SHELL_TOLERANCE_CM`; with `reach`,
 * the nearest span where none holds it, so a gap between two spans is split at its middle. Null where none applies,
 * which the caller refuses.
 */
export function sourceAt(spans: readonly SourceSpan[], s: number, reach: boolean): SideSource | null {
  const held = spans.find(x => x.lo - SHELL_TOLERANCE_CM <= s && s <= x.hi + SHELL_TOLERANCE_CM);
  if (held || !reach || !spans.length) return held?.source ?? null;
  const gap = (x: SourceSpan): number => (s < x.lo ? x.lo - s : s - x.hi);
  return spans.reduce((best, x) => (gap(x) < gap(best) ? x : best)).source;
}

/**
 * Where a face's line changes source (journal decision 130): between two consecutive spans of different sources, at
 * their shared end where they touch, and with `reach` at the middle of the gap between them, where the nearest span
 * changes.
 */
export function sourceBoundaries(spans: readonly SourceSpan[], reach: boolean): number[] {
  const out: number[] = [];
  for (let i = 0; i + 1 < spans.length; i++) {
    const a = spans[i], b = spans[i + 1];
    if (sameSource(a.source, b.source)) continue;
    if (a.hi === b.lo) out.push(a.hi);
    else if (reach) out.push((a.hi + b.lo) / 2);
    else out.push(a.hi, b.lo);
  }
  return out;
}

/** The kinds `faceSources` reads a source for. */
const isSourcedKind = (kind: ShellKind): kind is SourcedKind => kind === 'Wall' || kind === 'Gable';

const faceWhere = (face: ShellFace): string => `face ${face.id} (${tagLabel(face.tag)})`;

/** A point's coordinate along a Wall or Gable face's line: world x on a face facing ±y, world y on one facing ±x. */
export const alongWall = (face: ShellFace, p: Vec3): number => (Math.abs(face.normal[1]) > Math.abs(face.normal[0]) ? p[0] : p[1]);

/**
 * Cell removal decisions 20 to 28: a Wall or Gable face's sources, read from its own extent along its line, never from
 * Cells. The extent `[lo, hi]` is the least and greatest `alongWall` of its loop vertices, on the 1/1024 cm grid. It is cut
 * at every `sourceBoundaries` value strictly between `lo` and `hi` and further than `SHELL_TOLERANCE_CM` from both, and
 * each piece between consecutive cuts takes `sourceAt` at its middle. A face is one piece when no boundary lies that far
 * inside it. A piece whose middle no span holds is a hard error, never an empty source list.
 * [] for every kind but Wall and Gable. A Wall or Gable face off an axis-aligned vertical plane is a hard error.
 */
export function faceSources(face: ShellFace, spans: readonly SourceSpan[]): SideSource[] {
  const kind = face.tag.kind;
  if (!isSourcedKind(kind)) return [];
  const [nx, ny, nz] = face.normal;
  if (Math.abs(nz) > 1e-6 || Math.max(Math.abs(nx), Math.abs(ny)) < 1 - 1e-6) {
    throw new Error(`${faceWhere(face)}: a ${kind} face of storey ${face.tag.storey} off an axis-aligned vertical plane has no wall line to read its sources along`);
  }
  const along = face.loops.flat().map(p => snapCm(alongWall(face, p)));
  const lo = Math.min(...along), hi = Math.max(...along);
  const reach = reachesOut(face);
  const cuts = sortedUnique(sourceBoundaries(spans, reach)).filter(c => c > lo + SHELL_TOLERANCE_CM && c < hi - SHELL_TOLERANCE_CM);
  const stops = [lo, ...cuts, hi];
  const found: SideSource[] = [];
  for (let i = 0; i + 1 < stops.length; i++) {
    const source = sourceAt(spans, (stops[i] + stops[i + 1]) / 2, reach);
    if (!source) {
      throw new Error(`${faceWhere(face)}: a ${kind} piece from ${stops[i]} to ${stops[i + 1]} lies on no Ring side of storey ${face.tag.storey}`);
    }
    if (!found.some(s => compareSources(s, source) === 0)) found.push(source);
  }
  return found.sort(compareSources);
}
