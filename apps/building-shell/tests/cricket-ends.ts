// Covered-storey roofs decision 78 (BSA.D433): BSA.D429 and BSA.D430 as readings of a built shell, which the cricket tests and the cricket sweep assert. Each
// reading is a list of violation lines, so a test asserts it is empty. The readings are of the built shell (`b.shell`) and the cricket-free shell it was read from
// (`b.cricketFree`), never of the placement's own record (`plan.crickets`): a cricket the placement got wrong shows here whatever the placement believes. A
// cricket's raw parts are told by `CRICKET_LABEL`, the name the placement gives every cricket's piece. `cricketFinds` says how many crickets, ridges and ridge ends
// the readings found, so a test can assert that a reading which comes back empty has read something.
import {CRICKET_EMBED_CM, CRICKET_SINK_CM, CRICKET_TOP_MARGIN_CM, CRICKET_UPRIGHT} from '../src/cricket.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {edgesAtVertex, ShellEdge} from '../src/edges.ts';
import type {ShellFace} from '../src/faces.ts';
import {tanDeg} from '../src/ring-forms.ts';
import {LineAxes, axesOfLine} from '../src/rise.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {InverseRidge, inverseRidges, isLevelEdge} from '../src/trough.ts';
import {dist3, highestOf, segmentDistance} from '../src/vec3.ts';
import {WIRE_MAX_PITCH_DEG} from '../src/wire/input-types.ts';
import {placeText} from './shell-invariants.ts';
import {cricketParts} from './shell-queries.ts';

/** What a build's crickets leave against decision 78: one violation line each. */
export interface CricketEnds {
  /** Upright faces of a cricket's own parts in view, each with its kind and place. */
  verticalFaces: string[];
  /** Ridge ends that meet no vertical face, ridge or hip, and descend into no roof, each with its place. */
  looseEnds: string[];
  /** Ridges that stand higher than the top of a Roof face of their trough in the cricket-free shell. */
  ridgesAbove: string[];
  /** Gable crickets whose ridge stands under the apex, set by the back target, and whose back end lies further than `APEX_REACH_CM` from it. */
  apexMisses: string[];
}

/** How a cricket's ridge end meets its target (decision 78), the first that holds: a vertical face, a ridge or hip, near one, or a descent into a roof. */
export type EndClass = 'face' | 'ridge' | 'nearRidge' | 'slope' | 'none';

/** A face's smaller bound: below this a face is round-off, no face. */
const MIN_AREA_CM2 = 1e-4;

/** A ridge end within this of a ridge or hip of no cricket meets it: the ridge stands the margin under that ridge, and ends that margin's run short of it. */
const NEAR_RIDGE_CM = 0.5;

/** A ridge may stand over a roof's top by no more than this. */
const ABOVE_TOL_CM = 0.05;

/** A gable cricket's back end lies within this of its gable's apex. */
const APEX_REACH_CM = 1;

/**
 * A ridge stands under an apex as the back target sets it where the apex is no further over it than the margin plus the fall of the steepest roof the app
 * builds over the embed strip behind the apex. A ridge further under yields to a lower front target (decision 30), and attaches to no apex.
 */
const APEX_SET_BELOW_CM = CRICKET_TOP_MARGIN_CM + CRICKET_EMBED_CM * tanDeg(WIRE_MAX_PITCH_DEG);

/** A built ridge's end meets a trough's line, and its along-coordinate an apex, within this. */
const LINE_TOL_CM = SHELL_TOLERANCE_CM;

/** One ridge end of a cricket on the built shell, with the class by which it meets its target. */
export interface RidgeEnd { class: EndClass; p: Vec3 }

/** One cricket's ridge on the built shell: its raw part's id, its height, its ends, and the inverse ridge of the cricket-free shell it stands on, found by place. */
export interface BuiltRidge { part: number; z: number; ends: Vec3[]; trough: InverseRidge | undefined }

/** What a build's crickets are read from, found once: the raw parts the crickets built, their ridges, and the ends of those. */
interface CricketRead { b: ShellBuild; parts: Set<number>; ridges: BuiltRidge[]; ends: RidgeEnd[] }

/** How many of each thing the readings found in a build. */
export interface CricketFinds {
  /** Raw parts named for a cricket. */
  parts: number;
  /** Of those, the ones with a ridge in view. */
  ridges: number;
  /** The ends of those ridges. */
  ridgeEnds: number;
  /** The ridges whose trough was found in the cricket-free shell. */
  troughs: number;
}

/** Each cricket part's ridge edges: the level edges between two of its Roof faces. */
function ridgeEdges(b: ShellBuild, parts: ReadonlySet<number>): Map<number, ShellEdge[]> {
  const {faces, edges} = b.shell;
  const ridges = new Map<number, ShellEdge[]>();
  for (const e of edges) {
    const [p, q] = e.faces.map(i => faces[i]);
    if (isLevelEdge(e) && p.tag.kind === 'Roof' && q.tag.kind === 'Roof' && parts.has(p.tag.part) && p.tag.part === q.tag.part) ridges.set(p.tag.part, [...(ridges.get(p.tag.part) ?? []), e]);
  }
  return ridges;
}

/** The vertices at which a ridge's edges end: those only one of them reaches. */
function endVertices(ridge: readonly ShellEdge[]): number[] {
  const count = new Map<number, number>();
  for (const e of ridge) for (const v of e.v) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].filter(([, n]) => n === 1).map(([v]) => v);
}

/** The class by which the ridge end at vertex `v` meets its target. */
function endClassOf(b: ShellBuild, parts: ReadonlySet<number>, own: ReadonlySet<number>, v: number): EndClass {
  const {faces, edges, vertices} = b.shell, vertex = vertices[v];
  const others = edges.filter(e => !own.has(e.id) && (e.kind === 'Ridge' || e.kind === 'Hip') && !e.faces.some(i => parts.has(faces[i].tag.part)));
  if (vertex.faces.some(i => !parts.has(faces[i].tag.part) && Math.abs(faces[i].normal[2]) < CRICKET_UPRIGHT && ['Wall', 'Gable', 'Cheek'].includes(faces[i].tag.kind))) return 'face';
  if (edgesAtVertex(others, v).length) return 'ridge';
  if (others.some(e => segmentDistance(vertex.p, [e.a, e.b]) <= NEAR_RIDGE_CM)) return 'nearRidge';
  return vertex.faces.every(i => faces[i].tag.kind === 'Roof') ? 'slope' : 'none';
}

/** Reads a build's crickets once: their parts, their ridges with the trough each stands on, and the class of every ridge end. */
function readCrickets(b: ShellBuild): CricketRead {
  const parts = new Set(cricketParts(b).map(p => p.id));
  const edgesOf = ridgeEdges(b, parts);
  const own = new Set([...edgesOf.values()].flat().map(e => e.id));
  const vertexOf = (v: number): Vec3 => b.shell.vertices[v].p;
  const troughs = inverseRidges(b.cricketFree, []);
  const ridges = [...edgesOf].map(([part, edges]): BuiltRidge => {
    const ridge = {part, z: edges[0].a[2], ends: endVertices(edges).map(vertexOf)};
    return {...ridge, trough: troughUnder(troughs, ridge)};
  });
  const ends = [...edgesOf.values()].flatMap(edges => endVertices(edges).map((v): RidgeEnd => ({class: endClassOf(b, parts, own, v), p: vertexOf(v)})));
  return {b, parts, ridges, ends};
}

/** How many crickets, ridges and ridge ends a build's readings find. */
export function cricketFinds(b: ShellBuild): CricketFinds {
  const read = readCrickets(b);
  return {parts: read.parts.size, ridges: read.ridges.length, ridgeEnds: read.ends.length, troughs: read.ridges.filter(r => r.trough).length};
}

/** How many ridge ends of a build's crickets meet their target by each class. */
export function endClasses(b: ShellBuild): Record<EndClass, number> {
  const count: Record<EndClass, number> = {face: 0, ridge: 0, nearRidge: 0, slope: 0, none: 0};
  for (const end of readCrickets(b).ends) count[end.class]++;
  return count;
}

/** A trough's axes, its coordinate across it, and its tips along it. */
export interface TroughLine extends LineAxes { at: number; lo: number; hi: number }

/** The line of an inverse ridge: it runs along the axis it extends further on. */
export function troughLine(trough: InverseRidge): TroughLine {
  const {along, across} = axesOfLine(Math.abs(trough.b[0] - trough.a[0]) >= Math.abs(trough.b[1] - trough.a[1]) ? 'y' : 'x');
  return {along, across, at: (trough.a[across] + trough.b[across]) / 2, lo: Math.min(trough.a[along], trough.b[along]), hi: Math.max(trough.a[along], trough.b[along])};
}

/** Where a ridge stands on a trough's axes: its coordinate `along` the trough, and the span it covers `across` it. */
export interface RidgeSpan { along: number; across: [lo: number, hi: number] }

/** `ridge`'s place on `line`'s axes. */
export function ridgeSpan(ridge: Pick<BuiltRidge, 'ends'>, line: TroughLine): RidgeSpan {
  const acrossAt = ridge.ends.map(p => p[line.across]);
  return {along: ridge.ends.reduce((sum, p) => sum + p[line.along], 0) / ridge.ends.length, across: [Math.min(...acrossAt), Math.max(...acrossAt)]};
}

/**
 * The inverse ridge of the cricket-free shell a built ridge stands on: of those the ridge's line crosses (its coordinate along the trough within the trough's
 * tips, the trough's line between the ridge's ends) and that lie no higher than the ridge, the highest. Found by place alone, from the built ridge.
 */
export function troughUnder(troughs: readonly InverseRidge[], ridge: Pick<BuiltRidge, 'z' | 'ends'>): InverseRidge | undefined {
  const crossed = troughs.filter(r => {
    const line = troughLine(r), span = ridgeSpan(ridge, line);
    return span.along >= line.lo - LINE_TOL_CM && span.along <= line.hi + LINE_TOL_CM
      && line.at >= span.across[0] - LINE_TOL_CM && line.at <= span.across[1] + LINE_TOL_CM && (r.a[2] + r.b[2]) / 2 <= ridge.z + LINE_TOL_CM;
  });
  return crossed.sort((p, q) => q.a[2] - p.a[2])[0];
}

/** The highest vertex of each Gable face among a trough's sides in the cricket-free shell. */
const gableApexes = (b: ShellBuild, trough: InverseRidge): Vec3[] =>
  trough.sides.map(s => b.cricketFree.faces[s.face]).filter(f => f.tag.kind === 'Gable').map(f => highestOf(f.loops[0]));

/** How far a ridge stands over the lowest top of the Roof faces of its trough (negative: under it), at the ridge's first end. */
export interface RidgeClearance { at: Vec3; clearance: number }

const clearancesOf = ({b, ridges}: CricketRead): RidgeClearance[] => ridges.flatMap(ridge => {
  const tops = (ridge.trough?.sides ?? []).map(s => b.cricketFree.faces[s.face]).filter(f => f.tag.kind === 'Roof').map(f => highestOf(f.loops[0])[2]);
  return tops.length ? [{at: ridge.ends[0], clearance: ridge.z - Math.min(...tops)}] : [];
});

/** Decision 78: each cricket's ridge on the built shell against the Roof faces of its trough in the cricket-free shell. */
export const ridgeClearances = (b: ShellBuild): RidgeClearance[] => clearancesOf(readCrickets(b));

/** How far a gable cricket's back end lies from its gable's apex, at the apex. */
export interface ApexReach { at: Vec3; reach: number }

/** Whether a rake rising `rise` over `run` along the trough is upright: its plane's normal stands under `CRICKET_UPRIGHT`. */
const isUprightRake = (rise: number, run: number): boolean => 1 / Math.hypot(1, rise / run) < CRICKET_UPRIGHT;

const reachesOf = ({b, ridges}: CricketRead): ApexReach[] => ridges.flatMap(ridge => {
  const {trough} = ridge;
  if (!trough) return [];
  const line = troughLine(trough), span = ridgeSpan(ridge, line);
  const rise = ridge.z - (trough.a[2] + trough.b[2]) / 2 + CRICKET_SINK_CM;
  const underRidge = (p: Vec3): boolean => Math.abs(p[line.along] - span.along) < LINE_TOL_CM && p[2] >= ridge.z && p[2] - ridge.z <= APEX_SET_BELOW_CM;
  const inside = (p: Vec3): boolean => p[line.along] > line.lo && p[line.along] < line.hi
    && !isUprightRake(rise, p[line.along] - line.lo) && !isUprightRake(rise, line.hi - p[line.along]);
  const under = gableApexes(b, trough).filter(p => inside(p) && underRidge(p));
  if (!under.length) return [];
  const apex = highestOf(under);
  const back = ridge.ends.reduce((near, p) => (Math.abs(p[line.across] - line.at) < Math.abs(near[line.across] - line.at) ? p : near));
  return [{at: apex, reach: dist3(back, apex)}];
});

/**
 * Decision 78: for each ridge that stands under the apex of a Gable face behind its trough (the apex inside the trough's band with neither rake it would give
 * upright, the ridge over its along-coordinate, and no further under it than `APEX_SET_BELOW_CM`, so the back target set it), the distance from the ridge's end
 * nearest the trough's line to the apex.
 */
export const apexReaches = (b: ShellBuild): ApexReach[] => reachesOf(readCrickets(b));

/** Decision 78's first reading: the upright faces among `faces` that belong to the raw parts `parts`, each as a violation line. */
export const uprightFaceLines = (faces: readonly ShellFace[], parts: ReadonlySet<number>): string[] =>
  faces.filter(f => parts.has(f.tag.part) && Math.abs(f.normal[2]) < CRICKET_UPRIGHT && f.area > MIN_AREA_CM2).map(f => `${f.tag.kind} face ${f.id} of ${f.area.toFixed(1)} cm2 on ${placeText(f.loops[0][0])}`);

/** The violation lines of every reading of decision 78 on a build. */
export function cricketEnds(b: ShellBuild): CricketEnds {
  const read = readCrickets(b);
  return {
    verticalFaces: uprightFaceLines(b.shell.faces, read.parts),
    looseEnds: read.ends.filter(end => end.class === 'none').map(end => `ridge end at ${placeText(end.p)}`),
    ridgesAbove: clearancesOf(read).filter(r => r.clearance > ABOVE_TOL_CM).map(r => `ridge at ${placeText(r.at)} stands ${r.clearance.toFixed(2)} cm over a roof face's top of its trough`),
    apexMisses: reachesOf(read).filter(r => r.reach > APEX_REACH_CM).map(r => `ridge back end lies ${r.reach.toFixed(2)} cm from the gable's apex ${placeText(r.at)}`),
  };
}
