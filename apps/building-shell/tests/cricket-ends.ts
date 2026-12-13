// Covered-storey roofs decision 78 (BSA.D433): BSA.D429 and BSA.D430 as readings of a built shell, which the cricket tests and the cricket sweep assert. Each
// reading is a list of violation lines, so a test asserts it is empty. The readings are of the built shell's faces and edges, never of the placement's own
// record, so a cricket the placement got wrong shows here whatever the placement believes.
import type {CricketPiece} from '../src/cricket.ts';
import {edgesAtVertex, ShellEdge} from '../src/edges.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {inverseRidges} from '../src/trough.ts';
import {dist3, segmentDistance} from '../src/vec3.ts';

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

/** Every class, in the order `endClasses` lists them. */
export const END_CLASSES: readonly EndClass[] = ['face', 'ridge', 'nearRidge', 'slope', 'none'];

/** A face stands upright where its normal has no vertical part. */
const UPRIGHT = 1e-3;

/** A face's smaller bound: below this a face is round-off, no face. */
const MIN_AREA_CM2 = 1e-4;

/** A ridge end within this of a ridge or hip of no cricket meets it: the ridge stands the margin under that ridge, and ends that margin's run short of it. */
const NEAR_RIDGE_CM = 0.5;

/** A ridge may stand over a roof's top by no more than this. */
const ABOVE_TOL_CM = 0.05;

/** A gable cricket's back end lies within this of its gable's apex. */
const APEX_REACH_CM = 1;

/** A ridge edge is level to this. */
const LEVEL_TOL_CM = 0.01;

const at = (p: Vec3): string => `(${p.map(v => Math.round(v * 100) / 100).join(', ')})`;

/** One cricket of a build, with the raw part its piece built, if it built one. */
interface BuiltCricket { plate: number; cricket: CricketPiece; part: number | undefined }

/** Decision 34's raw parts of a build's crickets: their ids. */
const cricketParts = (b: ShellBuild): Set<number> => new Set(b.union.parts.filter(p => p.name.includes('cricket')).map(p => p.id));

/** The crickets of a build with the id of the raw part each built. */
const builtCrickets = (b: ShellBuild): BuiltCricket[] => b.union.plans.flatMap(plan => (plan.crickets ?? []).map((cricket): BuiltCricket => ({
  plate: plan.plate, cricket, part: b.union.parts.find(p => p.storey === plan.storey && p.name.includes(cricket.piece.label))?.id,
})));

/** Each cricket part's ridge edges: the level edges between two of its Roof faces. */
function ridgeEdges(b: ShellBuild, parts: ReadonlySet<number>): Map<number, ShellEdge[]> {
  const {faces, edges} = b.shell;
  const ridges = new Map<number, ShellEdge[]>();
  for (const e of edges) {
    const [p, q] = e.faces.map(i => faces[i]);
    const level = Math.abs(e.a[2] - e.b[2]) < LEVEL_TOL_CM;
    if (level && p.tag.kind === 'Roof' && q.tag.kind === 'Roof' && parts.has(p.tag.part) && p.tag.part === q.tag.part) ridges.set(p.tag.part, [...(ridges.get(p.tag.part) ?? []), e]);
  }
  return ridges;
}

/** The vertices at which a ridge's edges end: those only one of them reaches. */
function endVertices(ridge: readonly ShellEdge[]): number[] {
  const count = new Map<number, number>();
  for (const e of ridge) for (const v of e.v) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].filter(([, n]) => n === 1).map(([v]) => v);
}

/** Every ridge end of a build's crickets, with the class by which it meets its target. */
function ridgeEnds(b: ShellBuild): {class: EndClass; p: Vec3}[] {
  const parts = cricketParts(b), {faces, edges, vertices} = b.shell;
  const upright = (i: number): boolean => Math.abs(faces[i].normal[2]) < UPRIGHT;
  const ridges = ridgeEdges(b, parts);
  const own = new Set([...ridges.values()].flat().map(e => e.id));
  const others = edges.filter(e => !own.has(e.id) && (e.kind === 'Ridge' || e.kind === 'Hip') && !e.faces.some(i => parts.has(faces[i].tag.part)));
  const classOf = (v: number): EndClass => {
    const vertex = vertices[v];
    if (vertex.faces.some(i => !parts.has(faces[i].tag.part) && upright(i) && ['Wall', 'Gable', 'Cheek'].includes(faces[i].tag.kind))) return 'face';
    if (edgesAtVertex(others, v).length) return 'ridge';
    if (others.some(e => segmentDistance(vertex.p, [e.a, e.b]) <= NEAR_RIDGE_CM)) return 'nearRidge';
    return vertex.faces.every(i => faces[i].tag.kind === 'Roof') ? 'slope' : 'none';
  };
  return [...ridges.values()].flatMap(ridge => endVertices(ridge).map(v => ({class: classOf(v), p: vertices[v].p})));
}

/** How many ridge ends of a build's crickets meet their target by each class. */
export function endClasses(b: ShellBuild): Record<EndClass, number> {
  const count: Record<EndClass, number> = {face: 0, ridge: 0, nearRidge: 0, slope: 0, none: 0};
  for (const end of ridgeEnds(b)) count[end.class]++;
  return count;
}

/** The height a cricket's ridge stands at on the built shell, and its two ends; undefined where its part has no ridge in view. */
function builtRidge(b: ShellBuild, built: BuiltCricket): {z: number; ends: Vec3[]} | undefined {
  if (built.part === undefined) return undefined;
  const ridge = ridgeEdges(b, new Set([built.part])).get(built.part);
  return ridge && ridge.length ? {z: ridge[0].a[2], ends: endVertices(ridge).map(v => b.shell.vertices[v].p)} : undefined;
}

/** The Roof faces of the cricket-free shell that stand on a cricket's trough: those of the inverse ridge its junction reads. */
function troughRoofTops(b: ShellBuild, {cricket, plate}: BuiltCricket): number[] {
  const j = cricket.junction, x = j.line.axis === 'y';
  const free = inverseRidges(b.cricketFree, []).find(r => {
    const [line, lo, hi] = x ? [(r.a[1] + r.b[1]) / 2, Math.min(r.a[0], r.b[0]), Math.max(r.a[0], r.b[0])] : [(r.a[0] + r.b[0]) / 2, Math.min(r.a[1], r.b[1]), Math.max(r.a[1], r.b[1])];
    return Math.abs(line - j.line.at) < 0.5 && Math.abs(lo - j.lo) < 0.5 && Math.abs(hi - j.hi) < 0.5 && Math.abs(r.a[2] - plate - j.z) < 0.5;
  });
  return (free?.sides ?? []).map(s => b.cricketFree.faces[s.face]).filter(f => f.tag.kind === 'Roof').map(f => Math.max(...f.loops[0].map(p => p[2])));
}

/** The highest vertex of each Gable face behind a cricket's trough in the cricket-free shell. */
function gableApexes(b: ShellBuild, {cricket}: BuiltCricket): Vec3[] {
  const back = cricket.junction.back;
  if (back.kind === 'roof') return [];
  return back.faces.map(id => b.cricketFree.faces[id]).filter(f => f.tag.kind === 'Gable').map(f => f.loops[0].reduce((top, p) => (p[2] > top[2] ? p : top)));
}

/** How far a ridge stands over the lowest top of the Roof faces of its trough (negative: under it), at the ridge's first end. */
export interface RidgeClearance { at: Vec3; clearance: number }

/** Decision 78: each cricket's ridge on the built shell against the Roof faces of its trough in the cricket-free shell. */
export function ridgeClearances(b: ShellBuild): RidgeClearance[] {
  return builtCrickets(b).flatMap(built => {
    const ridge = builtRidge(b, built), tops = troughRoofTops(b, built);
    return ridge && tops.length ? [{at: ridge.ends[0], clearance: ridge.z - Math.min(...tops)}] : [];
  });
}

/** How far a gable cricket's back end lies from its gable's apex, at the apex. */
export interface ApexReach { at: Vec3; reach: number }

/** Decision 78: for each cricket whose ridge stands under a Gable's apex and whose back target set it, the distance from its back end to the apex. */
export function apexReaches(b: ShellBuild): ApexReach[] {
  return builtCrickets(b).flatMap(built => {
    const {cricket: {junction: j, ridge}} = built;
    const k = j.line.axis === 'y' ? 0 : 1, across = j.line.axis === 'y' ? 1 : 0;
    const apex = gableApexes(b, built).find(p => Math.abs(p[k] - ridge.at) < 1e-3);
    const shape = builtRidge(b, built);
    if (!apex || !shape || ridge.back.z > ridge.front.z) return [];
    const back = shape.ends.reduce((near, p) => (Math.abs(p[across] - j.line.at) < Math.abs(near[across] - j.line.at) ? p : near));
    return [{at: apex, reach: dist3(back, apex)}];
  });
}

export function cricketEnds(b: ShellBuild): CricketEnds {
  const parts = cricketParts(b), {faces} = b.shell;
  const upright = (i: number): boolean => Math.abs(faces[i].normal[2]) < UPRIGHT;
  return {
    verticalFaces: faces.filter(f => parts.has(f.tag.part) && upright(f.id) && f.area > MIN_AREA_CM2).map(f => `${f.tag.kind} face ${f.id} of ${f.area.toFixed(1)} cm2 on ${at(f.loops[0][0])}`),
    looseEnds: ridgeEnds(b).filter(end => end.class === 'none').map(end => `ridge end at ${at(end.p)}`),
    ridgesAbove: ridgeClearances(b).filter(r => r.clearance > ABOVE_TOL_CM).map(r => `ridge at ${at(r.at)} stands ${r.clearance.toFixed(2)} cm over a roof face's top of its trough`),
    apexMisses: apexReaches(b).filter(r => r.reach > APEX_REACH_CM).map(r => `ridge back end lies ${r.reach.toFixed(2)} cm from the gable's apex ${at(r.at)}`),
  };
}
