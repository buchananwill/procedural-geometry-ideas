// The cut (covered-storey roofs decisions 21 to 24, BSA.D388): which islands of the storey above cut a storey's roof parts, and the
// cutter that removes them. Every part is cut by this one cutter: a hip solid takes its faces as faceIDs, a gable piece matches
// them by plane.
import type {Manifold} from 'manifold-3d';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {PlanIsland, StackAbove, stackTopOver} from './cover.ts';
import {keptRoofHeight, roofPatches} from './kept-roof.ts';
import {Keep, Wasm, fromVec2, regionOf, soupManifold, soupOf, withSections} from './manifold.ts';
import {Interval, sortedUnique} from './numbers.ts';
import {insideLoops} from './plan-region.ts';
import {endsOf, pointAlong, stretchesAlong} from './profile.ts';
import {PrismSide, extrudeLoops, horizontal} from './prism.ts';
import {HeightPlane, Pt, compLoops, dist, norm, sub} from './roof/model.ts';
import type {StoreyPlan} from './storey.ts';
import {FaceTag, Plane3, ShellTags, Vec3, addFace} from './tags.ts';
import type {TriSoup} from './weld.ts';

// ---- Which islands cut (decisions 22 to 24) ----------------------------------------------------------------------------

/**
 * Decision 23: a cutter prism's inset inside its island, and its start above the plate. More than `SHELL_TOLERANCE_CM`,
 * so every cut face lies strictly inside the stack (BSA.D388).
 */
export const CUTTER_INSET_CM = 1;

/** The kept roof's highest height over a stretch of an island's outline, and the world height the stack stands at there. */
export interface StretchReading { roof: number; stack: number }

/** Every polygon boundary and plane a storey's roof is made of, which cut a line read along it into stretches of one plane. */
export interface RoofLines { polys: Pt[][]; planes: HeightPlane[] }

/** The boundaries the roof of `plan` is made of (`roofPatches`, the islands' loops) and every plan above, and its planes. */
export function roofLines(plan: StoreyPlan, above: StackAbove): RoofLines {
  const patches = roofPatches(plan);
  return {
    polys: [...patches.map(x => x.poly), ...plan.building.comps.flatMap(compLoops), ...above.plans.flatMap(b => b.comps.flatMap(compLoops))],
    planes: patches.flatMap(x => x.planes.map(id => plan.building.planes[id])),
  };
}

/** Decision 22, one stretch of the line from `a` along the unit axis `dir`: the roof's highest over it and the stack at its middle; none where the kept roof does not stand over it. */
function readStretch(plan: StoreyPlan, above: StackAbove, a: Pt, dir: Pt, stretch: Interval): StretchReading[] {
  const roof = endsOf(stretch, t => keptRoofHeight(plan, pointAlong(a, dir, t)));
  if (!roof) return [];
  return [{roof: Math.max(...roof), stack: stackTopOver(above, pointAlong(a, dir, (stretch.lo + stretch.hi) / 2))}];
}

/** Decision 22: every stretch of the edge `a` to `b` of an outline, read. */
function readEdge(plan: StoreyPlan, above: StackAbove, lines: RoofLines, a: Pt, b: Pt): StretchReading[] {
  const length = dist(a, b);
  if (!(length > 0)) return [];
  const dir = norm(sub(b, a));
  return stretchesAlong(a, dir, length, lines.polys, lines.planes).flatMap(stretch => readStretch(plan, above, a, dir, stretch));
}

/** Decision 22: every stretch of every edge of the loops of an outline, read. */
const readLoops = (plan: StoreyPlan, above: StackAbove, lines: RoofLines, loops: readonly (readonly Pt[])[]): StretchReading[] =>
  loops.flatMap(loop => loop.flatMap((a, i) => readEdge(plan, above, lines, a, loop[(i + 1) % loop.length])));

/** Whether every stretch's roof stands no higher than the stack there, within `SHELL_TOLERANCE_CM` (BSA.D392). */
const underStack = (readings: readonly StretchReading[]): boolean => readings.every(r => r.roof <= r.stack + SHELL_TOLERANCE_CM);

/** Whether `q` lies inside an island whose prism cuts storey `plan`'s roof parts (`plan.cuts`). */
export const inCuts = (plan: StoreyPlan, q: Pt): boolean => plan.cuts.some(island => insideLoops(island.loops, q));

/** Every island of the plan over `plan` (`above.plans[0]`, storey n + 1's outline of every Ring standing on it), cut or not: `PlanIsland.island` indexes the wall outline's islands, and `storey` is n + 1. */
export const islandsOver = (plan: StoreyPlan, above: StackAbove): PlanIsland[] =>
  (above.plans[0]?.comps ?? []).map((comp, island): PlanIsland => ({storey: plan.storey + 1, island, loops: compLoops(comp)}));

/**
 * Decisions 22 to 24 over a stack: the islands of the plan over `plan` (`islandsOver`) that cut storey n's roof parts. An island cuts only if its outline stands over storey n's kept
 * roof (an overhang above a gap cuts nothing, decision 24), and the roof stands no higher there than the stack, within
 * `SHELL_TOLERANCE_CM` (BSA.D392), along the whole outline: all or nothing per island. So that every cut face lies inside
 * the stack (decision 23), the roof must stand no higher than the stack along the cutter's own outline too, `CUTTER_INSET_CM`
 * inside the island's: a steep roof can stand under the stack at the outline and through it a centimetre in, and the rim
 * the cutter leaves would show its cut face above the storey over it (BSA.F132, `Seed11Fuzz10`). Every stretch of
 * each outline is read between the places the roof changes plane, so no peak between two read points is missed
 * (BSA.D388). An island too thin to inset has no cutter outline, so it is no cut island: it stays out of the result, and so
 * out of the cut (BSA.D404).
 */
export function cutIslandsOver(wasm: Wasm, plan: StoreyPlan, above: StackAbove): PlanIsland[] {
  const islands = islandsOver(plan, above);
  if (islands.length === 0) return [];
  const lines = roofLines(plan, above);
  return islands.flatMap((planIsland): PlanIsland[] => {
    const outline = readLoops(plan, above, lines, planIsland.loops);
    if (outline.length === 0 || !underStack(outline)) return [];
    const cutter = cutterLoops(wasm, planIsland);
    return cutter.length > 0 && underStack(readLoops(plan, above, lines, cutter)) ? [planIsland] : [];
  });
}

// ---- The cutter (decision 23) ----------------------------------------------------------------------------------------

/** How high a cutter reaches above its start: without limit, as far as any storey stands. */
const CUTTER_RISE_CM = 100_000;

/** A cut island's cutter outline: its loops inset `CUTTER_INSET_CM`, outer loops counter-clockwise and holes clockwise, as Manifold gives them. Empty where the island is too thin to inset, and then it is no cut island (`cutIslandsOver`). */
function cutterLoops(wasm: Wasm, island: PlanIsland): Pt[][] {
  return withSections(keep => keep(regionOf(wasm, keep, island.loops, 'EvenOdd').offset(-CUTTER_INSET_CM, 'Miter')).toPolygons().map(loop => loop.map(fromVec2)));
}

/** A storey's cut, made once for all its roof parts: the outline of every cutter `plan.cuts` makes. */
export interface PlanCut { wasm: Wasm; plan: StoreyPlan; cutters: Pt[][][] }

export const planCut = (wasm: Wasm, plan: StoreyPlan): PlanCut =>
  ({wasm, plan, cutters: plan.cuts.map(island => cutterLoops(wasm, island))});

/**
 * The vertical plane through the edge `a` to `b` of a cutter's outline, facing out of the part the cutter is cut from: into
 * the cutter, which is on the left of every loop, outer or hole.
 */
function cutterSide(a: Pt, b: Pt): Plane3 {
  const dir = norm(sub(b, a));
  const n: Vec3 = [-dir.y, dir.x, 0];
  return {n, d: n[0] * a.x + n[1] * a.y};
}

/** One side of a cutter: on the edge `edge` of loop `loop`, the plane it leaves in the part it is cut from. */
export interface CutterSide extends Omit<PrismSide, 'face'> { plane: Plane3 }

/** A cutter's sides, one on each edge of each loop. */
const cutterSides = (loops: readonly (readonly Pt[])[]): CutterSide[] =>
  loops.flatMap((loop, k) => loop.map((a, e) => ({loop: k, edge: e, plane: cutterSide(a, loop[(e + 1) % loop.length])})));

/** The height a cutter starts at: `CUTTER_INSET_CM` above the plate, so every cut leaves the layer on the plate whole. */
const cutStart = (plan: StoreyPlan): number => plan.plate + CUTTER_INSET_CM;

/** The plane a cutter's bottom leaves in the part it is cut from: facing up, at its start. */
const cutBottom = (plan: StoreyPlan): Plane3 => horizontal(cutStart(plan), true);

/** The faces a cut leaves in a part, each on the plane it faces out of the part along: a cutter's sides, and its bottom. */
export const cutPlanes = (plan: StoreyPlan, loops: readonly (readonly Pt[])[]): Plane3[] => [...cutterSides(loops).map(s => s.plane), cutBottom(plan)];

/** The faceID a cutter's face on `plane` carries. */
export type CutterFace = (plane: Plane3) => number;

/**
 * The faceIDs a part's cutters carry while Manifold subtracts them: each face of each cutter its own, numbered from `base` up,
 * with the plane each stands for. Nothing is registered: only the faces that land on the part are (`cutHipSolid`), and a gable
 * piece reads none, since it matches the faces a cut leaves by plane (`cutPlanes`).
 */
export interface PendingFaces { face: CutterFace; planes: Plane3[] }

export const pendingFaces = (base: number): PendingFaces => {
  const planes: Plane3[] = [];
  return {face: plane => base + planes.push(plane) - 1, planes};
};

/** A cutter as a Manifold, its faces carrying the faceIDs `face` gives: its bottom, its top (which no part shows, the plane facing down), then its sides. The caller frees it. */
function cutterManifold({wasm, plan}: PlanCut, loops: Pt[][], face: CutterFace, name: string): Manifold {
  const bottom = cutStart(plan);
  const soup: TriSoup = extrudeLoops(wasm, loops, bottom, bottom + CUTTER_RISE_CM, {
    bottom: face(cutBottom(plan)),
    top: face(horizontal(bottom + CUTTER_RISE_CM, false)),
    sides: cutterSides(loops).map(({plane, ...side}): PrismSide => ({...side, face: face(plane)})),
  });
  return soupManifold(wasm, soup, `${name} cutter`);
}

/** `solid` with every cutter of `cut` subtracted (decision 23); `keep` frees every Manifold made. */
export const subtractCutters = (cut: PlanCut, keep: Keep, face: CutterFace, name: string, solid: Manifold): Manifold =>
  cut.cutters.reduce((rest, loops) => keep(rest.subtract(keep(cutterManifold(cut, loops, face, name)))), solid);

/**
 * A hip solid, welded, with every cutter subtracted (decision 23). The cut faces carry the cutters' own faceIDs, which Manifold
 * keeps through the subtraction; the faces that land on the part are then registered Internal, in the order the cutters made
 * them, and no other, so a cutter's top and a cutter that misses the part leave no faceID behind. Undefined where nothing cuts.
 */
export function cutHipSolid(cut: PlanCut, tags: ShellTags, id: number, name: string, soup: TriSoup): TriSoup | undefined {
  if (!cut.cutters.length) return undefined;
  const base = tags.table.length;
  const pending = pendingFaces(base);
  const cutSoup = withSections(keep => soupOf(subtractCutters(cut, keep, pending.face, name, keep(soupManifold(cut.wasm, soup, name))).getMesh()));
  const internal = (): FaceTag => ({kind: 'Internal', storey: cut.plan.storey, wall: -1, plane: -1, part: id});
  const landed = new Map(sortedUnique(cutSoup.faceIDs.filter(f => f >= base)).map((f): [number, number] => [f, addFace(tags, internal(), pending.planes[f - base])]));
  return {...cutSoup, faceIDs: cutSoup.faceIDs.map(f => landed.get(f) ?? f)};
}
