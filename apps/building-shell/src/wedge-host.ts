// A wedge and the host it may be buried in, read at one depth from its wall (covered-storey roofs decisions 17 to 19, BSA.D388,
// BSA.D391).
//
// A wedge is a gable piece or a rise. Its section at depth `d` from its wall is the band-wide line at that depth, under the wedge's
// top (the lowest of its planes), where the wedge stands: inside its island, outside every cut of its storey. The host is read as
// the height up to which it stands unbroken over each plan point from the wedge's plate: the storey's own hip faces, then every
// part of every storey above, each wall prism from its floor to its plate and each roof's parts from its plate up, the cut ones
// gone. Every height is a plane between the cuts `stretchesAlong` makes, so how far a section stands out of the host is read
// exactly.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {RoofPatch, hipPatches, roofPatches} from './cover.ts';
import {inPoly, insideIsland, insideLoops} from './plan-region.ts';
import {HeightPlane, endsOf, pointAlong, stretchesAlong} from './profile.ts';
import {pieceRect} from './rise.ts';
import type {Piece} from './roof/algoB.ts';
import {BBox, Pt, bboxOf, compLoops, planeAt, polyArea} from './roof/model.ts';
import {alongX, atAlong} from './roof/wall-line.ts';
import type {StoreyPlan} from './storey.ts';

/** One roof patch of a host storey, with its bounding box so that a line far from it never reads it. */
export interface HostPatch { patch: RoofPatch; box: BBox }

/** One storey of a wedge's host: its plan and the roof patches it stands over its plate. */
export interface HostLevel { plan: StoreyPlan; patches: HostPatch[] }

/** A polygon with its bounding box. */
export interface BoxedPoly { poly: Pt[]; box: BBox }

/** A wedge and its host, read once per wedge. */
export interface WedgeHost {
  plan: StoreyPlan;
  piece: Piece;
  /** The wedge's own storey, its hip faces alone (a wedge is never buried in a wedge of its own storey), then every storey above. */
  levels: HostLevel[];
  /** The plan outlines the host's membership tests change at. */
  outlines: BoxedPoly[];
  /** The wedge's region in plan: nothing outside it is read. */
  region: BBox;
}

/** A height interval of one host part over a plan point. */
export interface HostSpan { lo: number; hi: number }

/** Whether two boxes meet, their edges included. */
export const boxMeets = (a: BBox, b: BBox): boolean => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** A plane of storey `plan`'s Building as a world height over the plan. */
export const worldPlane = (plan: StoreyPlan, id: number): HeightPlane => {
  const pl = plan.building.planes[id];
  return {gx: pl.gx, gy: pl.gy, c: pl.c + plan.plate};
};

/** A height that does not vary over the plan. */
const constantPlane = (c: number): HeightPlane => ({gx: 0, gy: 0, c});

/** The world height of the lowest of storey `plan`'s `planes` at `q`. */
const lowestTop = (plan: StoreyPlan, planes: readonly number[], q: Pt): number =>
  plan.plate + Math.min(...planes.map(id => planeAt(plan.building.planes[id], q)));

/** A host level's roof: the patches big enough to be a part and in `region`, each with its box. */
const levelOf = (plan: StoreyPlan, patches: RoofPatch[], region: BBox): HostLevel => ({
  plan,
  patches: patches.filter(x => polyArea(x.poly) > SHELL_TOLERANCE_CM ** 2).map((patch): HostPatch => ({patch, box: bboxOf(patch.poly)})).filter(x => boxMeets(x.box, region)),
});

/** The host of `piece`, a wedge of storey `plan`, over the storeys `above` it, lowest first and each as cut and ended. */
export function hostOf(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[]): WedgeHost {
  const region = bboxOf(pieceRect(plan.building, piece));
  const levels = [levelOf(plan, hipPatches(plan), region), ...above.map(up => levelOf(up, roofPatches(up), region))];
  const outlines = [
    ...compLoops(plan.building.comps[piece.wall.comp]),
    ...levels.flatMap(level => level.plan.building.comps.flatMap(compLoops)),
    ...above.flatMap(up => up.wallBuilding.comps.flatMap(compLoops)),
  ].map((poly): BoxedPoly => ({poly, box: bboxOf(poly)})).filter(x => boxMeets(x.box, region));
  return {plan, piece, levels, outlines, region};
}

/** Whether `q` lies inside an island whose prism cuts storey `plan`'s roof parts (`plan.cuts`). */
const inCuts = (plan: StoreyPlan, q: Pt): boolean => plan.cuts.some(island => insideLoops(island.loops, q));

/** Whether the wedge stands at `q`: inside its island, outside every cut of its storey. */
const standsAt = ({plan, piece}: WedgeHost, q: Pt): boolean => insideIsland(plan.building.comps[piece.wall.comp], q) && !inCuts(plan, q);

/** The world height of a host storey's roof parts at `q`: the highest patch holding `q`, none lower than the plate. */
function roofTop({plan, patches}: HostLevel, q: Pt): number {
  const tops = patches
    .filter(({patch}) => inPoly(q, patch.poly, true) && insideIsland(plan.building.comps[patch.comp], q, true))
    .map(({patch}) => lowestTop(plan, patch.planes, q));
  return Math.max(plan.plate, ...tops);
}

/** The parts a storey above the wedge's stands over `q`: its wall prism where its wall outline holds `q`, its roof parts unless a cut removed them there. */
function spansAt(level: HostLevel, q: Pt): HostSpan[] {
  const {plan} = level;
  const prism = plan.wallBuilding.comps.some(comp => insideIsland(comp, q, true)) ? [{lo: plan.floor, hi: plan.plate}] : [];
  const roof = inCuts(plan, q) ? [] : [{lo: plan.plate, hi: roofTop(level, q)}];
  return [...prism, ...roof];
}

/**
 * The world height up to which the host stands unbroken over `q` from the wedge's plate: the storey's own roof, then each part
 * of every storey above that starts no higher than what stands below it, within `SHELL_TOLERANCE_CM`. A part above a gap
 * is no part of the host the wedge can lie in.
 */
function hostTop(levels: readonly HostLevel[], q: Pt): number {
  const [own, ...over] = levels;
  const spans = over.flatMap(level => spansAt(level, q)).sort((a, b) => a.lo - b.lo);
  return spans.reduce((top, {lo, hi}) => (lo <= top + SHELL_TOLERANCE_CM ? Math.max(top, hi) : top), roofTop(own, q));
}

/**
 * Every height the wedge and the host are made of over `levels`, for the places two of them stand level: the wedge's planes, each
 * level's roof patches' planes, and the plates and floors the host's parts join at (`hostTop`).
 */
export function hostPlanes({plan, piece}: WedgeHost, levels: readonly HostLevel[]): HeightPlane[] {
  const joins = levels.flatMap(({plan: up}, k) => [constantPlane(up.plate), ...(k > 0 ? [constantPlane(up.floor - SHELL_TOLERANCE_CM), constantPlane(up.plate - SHELL_TOLERANCE_CM)] : [])]);
  return [
    ...piece.planes.map(id => worldPlane(plan, id)),
    ...joins,
    ...levels.flatMap(level => level.patches.flatMap(x => x.patch.planes.map(id => worldPlane(level.plan, id)))),
  ];
}

/**
 * How far the wedge's section at `depth` from its wall stands out of the host: at the two ends of each stretch where the wedge
 * stands, in order, the wedge's top less the host's. The stretches are cut at every polygon the host and wedge are made of and
 * every place two of their heights stand level, so each stretch's gap is linear and the most it stands out is at an end.
 */
export function endGaps(host: WedgeHost, depth: number): number[] {
  const {plan, piece} = host;
  const dir: Pt = alongX(piece.wall) ? {x: 1, y: 0} : {x: 0, y: 1};
  const length = piece.bandHi - piece.bandLo;
  const o = atAlong(piece.wall, piece.bandLo, depth);
  const lineBox = bboxOf([o, pointAlong(o, dir, length)]);
  const onLine = ({box}: {box: BBox}): boolean => boxMeets(box, lineBox);
  const levels = host.levels.map((level): HostLevel => ({plan: level.plan, patches: level.patches.filter(onLine)}));
  const polys = [...host.outlines.filter(onLine).map(x => x.poly), ...levels.flatMap(level => level.patches.map(x => x.patch.poly))];
  const gap = (q: Pt): number => lowestTop(plan, piece.planes, q) - hostTop(levels, q);
  return stretchesAlong(o, dir, length, polys, hostPlanes(host, levels)).flatMap(stretch => {
    if (!standsAt(host, pointAlong(o, dir, (stretch.from + stretch.to) / 2))) return [];
    return endsOf(stretch, t => gap(pointAlong(o, dir, t))) ?? [];
  });
}

/**
 * Decision 19, the gap a section stands out of its host by: the most, over the section of `piece`, a wedge of storey `plan`,
 * at `depth` from its wall, by which it stands out of the host `above` makes; minus infinity where it stands nowhere. A section
 * is inside the host where this is at most `SHELL_TOLERANCE_CM`. The measure of every grazing case, a wedge's apex level with
 * the host's ridge.
 */
export const buryExcess = (plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[], depth: number): number =>
  Math.max(-Infinity, ...endGaps(hostOf(plan, piece, above), depth));
