// The cut (covered-storey roofs decisions 21 to 24, BSA.D388): which islands of the storey above cut a storey's roof parts, and the
// cutter that removes them. Every part is cut by this one cutter: a hip solid takes its faces as faceIDs, a gable piece matches
// them by plane.
import type {Manifold} from 'manifold-3d';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {PlanIsland, StackAbove, keptRoofHeight, roofPatches, stackOfFixture, stackTopOver} from './cover.ts';
import type {ShellFixture} from './fixture.ts';
import {Keep, Wasm, fromVec2, regionOf, soupManifold, soupOf, withSections} from './manifold.ts';
import {LineStretch, endsOf, pointAlong, stretchesAlong} from './profile.ts';
import {PrismSide, extrudeLoops, horizontal} from './prism.ts';
import {Plane, Pt, compLoops, mul, sub} from './roof/model.ts';
import type {StoreyPlan} from './storey.ts';
import {Plane3, ShellTags, Vec3, addFace} from './tags.ts';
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
export interface RoofLines { polys: Pt[][]; planes: Plane[] }

/** The boundaries the roof of `plan` is made of (`roofPatches`, the islands' loops) and every plan above, and its planes. */
function roofLines(plan: StoreyPlan, above: StackAbove): RoofLines {
  const patches = roofPatches(plan);
  return {
    polys: [...patches.map(x => x.poly), ...plan.building.comps.flatMap(compLoops), ...above.plans.flatMap(b => b.comps.flatMap(compLoops))],
    planes: patches.flatMap(x => x.planes.map(id => plan.building.planes[id])),
  };
}

/** Decision 22, one stretch of the line from `a` along the unit axis `dir`: the roof's highest over it and the stack at its middle; none where the kept roof does not stand over it. */
function readStretch(plan: StoreyPlan, above: StackAbove, a: Pt, dir: Pt, stretch: LineStretch): StretchReading[] {
  const roof = endsOf(stretch, t => keptRoofHeight(plan, pointAlong(a, dir, t)));
  if (!roof) return [];
  return [{roof: Math.max(...roof), stack: stackTopOver(above, pointAlong(a, dir, (stretch.from + stretch.to) / 2))}];
}

/** Decision 22: every stretch of the edge `a` to `b` of an outline, read. */
function readEdge(plan: StoreyPlan, above: StackAbove, lines: RoofLines, a: Pt, b: Pt): StretchReading[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(length > 0)) return [];
  const dir = mul(sub(b, a), 1 / length);
  return stretchesAlong(a, dir, length, lines.polys, lines.planes).flatMap(stretch => readStretch(plan, above, a, dir, stretch));
}

/** Decision 22: every stretch of every edge of the loops of an outline, read. */
const readLoops = (plan: StoreyPlan, above: StackAbove, lines: RoofLines, loops: readonly (readonly Pt[])[]): StretchReading[] =>
  loops.flatMap(loop => loop.flatMap((a, i) => readEdge(plan, above, lines, a, loop[(i + 1) % loop.length])));

/**
 * Decisions 22 to 24 over a stack: the islands of the plan over `plan` (`above.plans[0]`, storey n + 1's outline of every
 * Ring standing on it) that cut storey n's roof parts. An island cuts only if its outline stands over storey n's kept
 * roof (an overhang above a gap cuts nothing, decision 24), and the roof stands no higher there than the stack, within
 * `SHELL_TOLERANCE_CM` (BSA.D392), along the whole outline: all or nothing per island. Every stretch of the outline is
 * read between the places the roof changes plane, so no peak between two read points is missed (BSA.D388).
 * `PlanIsland.island` indexes the wall outline's islands, and `storey` is n + 1.
 */
export function cutIslandsOver(plan: StoreyPlan, above: StackAbove): PlanIsland[] {
  const over = above.plans[0];
  if (!over) return [];
  const lines = roofLines(plan, above);
  return over.comps.flatMap((comp, island): PlanIsland[] => {
    const loops = compLoops(comp);
    const readings = readLoops(plan, above, lines, loops);
    return readings.length > 0 && readings.every(r => r.roof <= r.stack + SHELL_TOLERANCE_CM) ? [{storey: plan.storey + 1, island, loops}] : [];
  });
}

/** The islands of storey n + 1's plan whose cut applies to storey n's roof parts (decisions 22 to 24), the stack read from the fixture. */
export const cutIslands = (f: ShellFixture, plan: StoreyPlan): PlanIsland[] => cutIslandsOver(plan, stackOfFixture(f, plan.storey));

// ---- The cutter (decision 23) ----------------------------------------------------------------------------------------

/** How high a cutter reaches above its start: without limit, as far as any storey stands. */
const CUTTER_RISE_CM = 100_000;

/** A cut island's cutter outline: its loops inset `CUTTER_INSET_CM`, outer loops counter-clockwise and holes clockwise, as Manifold gives them. Empty where the island is too thin to inset. */
function cutterLoops(wasm: Wasm, island: PlanIsland): Pt[][] {
  return withSections(keep => keep(regionOf(wasm, keep, island.loops, 'EvenOdd').offset(-CUTTER_INSET_CM, 'Miter')).toPolygons().map(loop => loop.map(fromVec2)));
}

/** A storey's cut, made once for all its roof parts: the outline of every cutter `plan.cuts` makes. */
export interface PlanCut { wasm: Wasm; plan: StoreyPlan; cutters: Pt[][][] }

export const planCut = (wasm: Wasm, plan: StoreyPlan): PlanCut =>
  ({wasm, plan, cutters: plan.cuts.map(island => cutterLoops(wasm, island)).filter(loops => loops.length > 0)});

/**
 * The vertical plane through the edge `a` to `b` of a cutter's outline, facing out of the part the cutter is cut from: into
 * the cutter, which is on the left of every loop, outer or hole.
 */
function cutterSide(a: Pt, b: Pt): Plane3 {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n: Vec3 = [-(b.y - a.y) / len, (b.x - a.x) / len, 0];
  return {n, d: n[0] * a.x + n[1] * a.y};
}

/** One side of a cutter: on the edge `edge` of loop `loop`, the plane it leaves in the part it is cut from. */
export interface CutterSide { loop: number; edge: number; plane: Plane3 }

/** A cutter's sides, one on each edge of each loop. */
const cutterSides = (loops: readonly (readonly Pt[])[]): CutterSide[] =>
  loops.flatMap((loop, k) => loop.map((a, e) => ({loop: k, edge: e, plane: cutterSide(a, loop[(e + 1) % loop.length])})));

/** The plane a cutter's bottom leaves in the part it is cut from: facing up, at its start. */
const cutBottom = (plan: StoreyPlan): Plane3 => horizontal(plan.plate + CUTTER_INSET_CM, true);

/** The faces a cut leaves in a part, each on the plane it faces out of the part along: a cutter's sides, and its bottom. */
export const cutPlanes = (plan: StoreyPlan, loops: readonly (readonly Pt[])[]): Plane3[] => [...cutterSides(loops).map(s => s.plane), cutBottom(plan)];

/** The faceID a cutter's face on `plane` carries. */
export type CutterFace = (plane: Plane3) => number;

/** FaceIDs for a cutter's faces where nothing reads them, each face its own: a gable piece matches the faces a cut leaves by plane (`cutPlanes`). */
export const unreadCutterFaces = (): CutterFace => {
  let next = 0;
  return () => next++;
};

/** A cutter as a Manifold, its faces carrying the faceIDs `face` gives: its bottom, its top (which no part shows, the plane facing down), then its sides. The caller frees it. */
function cutterManifold({wasm, plan}: PlanCut, loops: Pt[][], face: CutterFace, name: string): Manifold {
  const bottom = plan.plate + CUTTER_INSET_CM;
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
 * A hip solid, welded, with every cutter subtracted (decision 23). The cut faces carry the cutters' own Internal faceIDs, which
 * Manifold keeps through the subtraction. Undefined where nothing cuts.
 */
export function cutHipSolid(cut: PlanCut, tags: ShellTags, id: number, name: string, soup: TriSoup): TriSoup | undefined {
  if (!cut.cutters.length) return undefined;
  const {plan} = cut;
  const face: CutterFace = plane => addFace(tags, {kind: 'Internal', storey: plan.storey, wall: -1, plane: -1, part: id}, plane);
  return withSections(keep => soupOf(subtractCutters(cut, keep, face, name, keep(soupManifold(cut.wasm, soup, name))).getMesh()));
}
