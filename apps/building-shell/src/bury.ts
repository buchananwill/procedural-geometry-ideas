// Where a wedge ends (covered-storey roofs decisions 17 to 19, BSA.D388), and the top-down pass that cuts every storey's roof
// parts and ends its wedges (decision 36).
//
// A wedge is a gable piece or a rise. Its cross-section at depth `d` from its wall is the band-wide line `s` in `[bandLo,
// bandHi]` at that depth, under the wedge's own top (the lowest of its planes). The host is read as a height over every plan
// point, from the plate of the wedge's storey up: the storey's own hip faces, then each storey above while its wall outline
// holds the point, each with its wall prism up to its plate and its roof parts, the cut ones gone. Every height is a plane
// between the cuts `stretchesAlong` makes, so how far a section stands out of the host is read exactly at a depth.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {RoofPatch, cutIslandsOver, hipPatches, roofPatches, stackOf, storeysOver} from './cover.ts';
import {sortedUnique} from './numbers.ts';
import {HeightPlane, stretchesAlong} from './profile.ts';
import {inPoly, insideIsland, insideLoops, pieceFar} from './rise.ts';
import type {Piece} from './roof/algoB.ts';
import {BBox, Pt, bboxOf, compLoops, dot, planeAt, polyArea, sub} from './roof/model.ts';
import {alongX, atAlong} from './roof/wall-line.ts';
import type {StoreyPlan} from './storey.ts';

/** The first depth read and the resolution of the search for an ending, each half the shell's tolerance. */
const DEPTH_STEP_CM = SHELL_TOLERANCE_CM / 2;

/** The even depths read between a wedge's wall and its reach, beside the depths of every vertex of the host's plans. */
const DEPTH_GRID = 32;

/** One roof patch of a host storey, with its bounding box so that a line far from it never reads it. */
interface HostPatch { patch: RoofPatch; box: BBox }

/** One storey of a wedge's host: its plan and the roof it stands over its plate. */
interface HostLevel { plan: StoreyPlan; patches: HostPatch[] }

/** A polygon with its bounding box. */
interface BoxedPoly { poly: Pt[]; box: BBox }

/** A wedge and its host, read once per wedge. */
interface Section {
  plan: StoreyPlan;
  piece: Piece;
  /** The wedge's own storey, its hip faces alone (a wedge is never buried in a wedge of its own storey), then every storey above. */
  levels: HostLevel[];
  /** The plan outlines the host's membership tests change at. */
  outlines: BoxedPoly[];
}

/** A host level's roof: the patches big enough to be a part, each with its box. */
const levelOf = (plan: StoreyPlan, patches: RoofPatch[]): HostLevel => ({
  plan,
  patches: patches.filter(x => polyArea(x.poly) > SHELL_TOLERANCE_CM ** 2).map((patch): HostPatch => ({patch, box: bboxOf(patch.poly)})),
});

function sectionOf(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[]): Section {
  const levels = [levelOf(plan, hipPatches(plan)), ...above.map(up => levelOf(up, roofPatches(up)))];
  const outlines = [
    ...compLoops(plan.building.comps[piece.wall.comp]),
    ...levels.flatMap(level => level.plan.building.comps.flatMap(compLoops)),
    ...above.flatMap(up => up.wallBuilding.comps.flatMap(compLoops)),
  ].map((poly): BoxedPoly => ({poly, box: bboxOf(poly)}));
  return {plan, piece, levels, outlines};
}

/** Whether a box meets the axis-aligned segment from `lo` to `hi`, its edges included. */
const meets = (box: BBox, lo: Pt, hi: Pt): boolean =>
  box.x0 <= Math.max(lo.x, hi.x) && box.x1 >= Math.min(lo.x, hi.x) && box.y0 <= Math.max(lo.y, hi.y) && box.y1 >= Math.min(lo.y, hi.y);

/** A plane of storey `plan`'s Building as a world height over the plan. */
const worldPlane = (plan: StoreyPlan, id: number): HeightPlane => {
  const pl = plan.building.planes[id];
  return {gx: pl.gx, gy: pl.gy, c: pl.c + plan.plate};
};

/** Whether `q` lies inside an island whose prism cuts storey `plan`'s roof parts (`plan.cuts`). */
const inCuts = (plan: StoreyPlan, q: Pt): boolean => plan.cuts.some(island => insideLoops(island.loops, q));

/** The world height of the wedge's top at `q`: the lowest of its planes. */
const wedgeTop = (plan: StoreyPlan, piece: Piece, q: Pt): number =>
  plan.plate + Math.min(...piece.planes.map(id => planeAt(plan.building.planes[id], q)));

/** The world height of a host storey's roof parts at `q`, read from its patches: the highest patch holding `q`, none higher than the plate. */
function roofTop({plan, patches}: HostLevel, q: Pt): number {
  const tops = patches
    .filter(({patch}) => inPoly(q, patch.poly, true) && insideIsland(plan.building.comps[patch.comp], q, true))
    .map(({patch}) => plan.plate + Math.min(...patch.planes.map(id => planeAt(plan.building.planes[id], q))));
  return Math.max(plan.plate, ...tops);
}

/**
 * The world height up to which the host stands unbroken over `q` from the wedge's plate: the storey's own roof unless a cut
 * removed it there, then each storey above, for as long as its wall outline holds `q`, its plate and its roof parts unless
 * a cut removed them there. A host part not joined to the plate below it is no part of the host.
 */
function hostTop(levels: readonly HostLevel[], q: Pt): number {
  const [own, ...over] = levels;
  let top = own.plan.plate;
  if (!inCuts(own.plan, q)) top = Math.max(top, roofTop(own, q));
  for (const level of over) {
    if (!level.plan.wallBuilding.comps.some(comp => insideIsland(comp, q, true))) break;
    top = Math.max(top, level.plan.plate);
    if (!inCuts(level.plan, q)) top = Math.max(top, roofTop(level, q));
  }
  return top;
}

/**
 * How far the wedge's section at `depth` from its wall stands out of the host: the most, over the band at that depth, by
 * which the wedge's top stands above the host's top, where the wedge stands (inside its island, outside every cut). Minus
 * infinity where it stands nowhere. The band is cut where any polygon of the host and wedge is met and where any two of
 * their planes stand level, so each stretch's gap is one plane's less another's: linear, and its highest at an end.
 */
function excessAt(s: Section, depth: number): number {
  const {plan, piece} = s;
  const wall = piece.wall;
  const dir: Pt = alongX(wall) ? {x: 1, y: 0} : {x: 0, y: 1};
  const length = piece.bandHi - piece.bandLo;
  const o = atAlong(wall, piece.bandLo, depth);
  const end: Pt = {x: o.x + dir.x * length, y: o.y + dir.y * length};
  const levels = s.levels.map((level): HostLevel => ({plan: level.plan, patches: level.patches.filter(x => meets(x.box, o, end))}));
  const polys = [...s.outlines.filter(x => meets(x.box, o, end)).map(x => x.poly), ...levels.flatMap(level => level.patches.map(x => x.patch.poly))];
  const planes = [
    ...piece.planes.map(id => worldPlane(plan, id)),
    ...levels.flatMap(level => [
      {gx: 0, gy: 0, c: level.plan.plate},
      ...level.patches.flatMap(x => x.patch.planes.map(id => worldPlane(level.plan, id))),
    ]),
  ];
  const at = (t: number): Pt => ({x: o.x + dir.x * t, y: o.y + dir.y * t});
  const gap = (q: Pt): number => wedgeTop(plan, piece, q) - hostTop(levels, q);
  const island = plan.building.comps[wall.comp];
  let worst = -Infinity;
  for (const {from, to} of stretchesAlong(o, dir, length, polys, planes)) {
    const mid = at((from + to) / 2);
    if (!insideIsland(island, mid) || inCuts(plan, mid)) continue;
    const near = from + (to - from) / 4, far = from + (3 * (to - from)) / 4;
    const gapNear = gap(at(near)), gapFar = gap(at(far));
    const slope = (gapFar - gapNear) / (far - near);
    worst = Math.max(worst, gapNear - slope * (near - from), gapFar + slope * (to - far));
  }
  return worst;
}

/**
 * Decision 19, the gap a section stands out of its host by: how far the section of `piece`, a wedge of storey `plan`, at
 * `depth` from its wall stands out of the host `above` makes (`buryDepth`). A section is inside the host where this is at
 * most `SHELL_TOLERANCE_CM`. The measure of every grazing case, a wedge's apex level with the host's ridge.
 */
export const buryExcess = (plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[], depth: number): number =>
  excessAt(sectionOf(plan, piece, above), depth);

/**
 * The depths a wedge is read at, lowest first: just clear of its wall and of its reach, evenly between, and just past the
 * depth of every vertex of the host's plans and roof patches, where a plan feature can change what the host holds.
 */
function depthProbes(s: Section, reach: number): number[] {
  const wall = s.piece.wall;
  const polys = [...s.outlines.map(x => x.poly), ...s.levels.flatMap(level => level.patches.map(x => x.patch.poly))];
  const vertexDepths = polys.flatMap(poly => poly.map(p => dot(sub(p, wall.a), wall.n) + DEPTH_STEP_CM));
  const even = Array.from({length: DEPTH_GRID - 1}, (_, k) => (reach * (k + 1)) / DEPTH_GRID);
  return sortedUnique([DEPTH_STEP_CM, reach - DEPTH_STEP_CM, ...even, ...vertexDepths]).filter(d => d >= DEPTH_STEP_CM && d <= reach - DEPTH_STEP_CM);
}

/**
 * Decisions 17 to 19 (BSA.D388): the depth from its wall at which a wedge's whole cross-section lies inside its host, and
 * stays inside it to the wedge's reach; undefined where the section stands out of the host at the reach itself, 0 where it
 * is inside at every depth read, so the wedge is wholly hidden and builds no part. `above` is the storeys over `plan`, lowest
 * first and each as cut and ended (`storeysOver`); the host is the plan's own hip roof and every part of them.
 *
 * The method: the section is read at `depthProbes`, from the reach down, to the first depth where it stands out of the host
 * by more than `SHELL_TOLERANCE_CM` (`buryExcess`), then bisected between that depth and the next one read, to half the
 * tolerance. The depth returned is one the section is inside the host at, never short of the last depth it stands out at
 * by more than the bisection leaves. "Stays inside" is the first such depth wherever burial is monotone, and where a wedge
 * is buried and then stands out again it keeps that part, so an ending never opens a visible gap. A depth no more than
 * `SHELL_TOLERANCE_CM` is 0, short of the true first by no more than the tolerance.
 */
export function buryDepth(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[]): number | undefined {
  const s = sectionOf(plan, piece, above);
  const probes = depthProbes(s, pieceFar(plan.building, piece));
  const stands = (depth: number): boolean => excessAt(s, depth) > SHELL_TOLERANCE_CM;
  const last = probes.findLastIndex(stands);
  if (last < 0) return 0;
  if (last === probes.length - 1) return undefined;
  let outside = probes[last], inside = probes[last + 1];
  while (inside - outside > DEPTH_STEP_CM) {
    const mid = (outside + inside) / 2;
    if (stands(mid)) outside = mid;
    else inside = mid;
  }
  return inside > SHELL_TOLERANCE_CM ? inside : 0;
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
 * reads is final: each storey's cuts are read from its roof as solved (`cutIslandsOver`), then its wedges are ended against
 * the storeys over it, cut and ended. The plans may come in any order; they come back in the order given, each a copy;
 * none is changed.
 */
export function withCutsAndEnds(plans: readonly StoreyPlan[]): StoreyPlan[] {
  const done: StoreyPlan[] = [];
  const finished = new Map<StoreyPlan, StoreyPlan>();
  for (const plan of [...plans].sort((p, q) => q.storey - p.storey)) {
    const above = storeysOver(plan, done);
    const cut: StoreyPlan = {...plan, cuts: cutIslandsOver(plan, stackOf(plan, above))};
    const ended = withEnds(cut, above);
    done.push(ended);
    finished.set(plan, ended);
  }
  return plans.map(plan => {
    const ended = finished.get(plan);
    if (!ended) throw new Error(`${plan.label} storey ${plan.storey}: its cuts and ends were not decided`);
    return ended;
  });
}
