// A wedge and the host it may be buried in, read at one depth from its wall (covered-storey roofs decisions 17 to 19, BSA.D388,
// BSA.D391). A wedge is a gable piece or a rise; its section at a depth is the band-wide line there, under the wedge's top.
// Only what stands over the wedge's rectangle is read: a polygon or roof patch that stands over no point of it is left out.
import {NEGLIGIBLE_AREA_CM2, SHELL_TOLERANCE_CM} from './constants.ts';
import {cricketPatches} from './cricket.ts';
import {inCuts} from './cut.ts';
import {worldPlane, RoofPatch, hipPatches, roofPatches} from './kept-roof.ts';
import type {Interval} from './numbers.ts';
import {inPoly, insideIsland, polyMeetsBox} from './plan-region.ts';
import {endsOf, pointAlong, stretchesAlong} from './profile.ts';
import {pieceRect} from './rise.ts';
import type {Piece} from './roof/algoB.ts';
import {BBox, HeightPlane, Pt, bboxOf, compLoops, planeAt, polyArea} from './roof/model.ts';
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
  /** The wedge's own storey, its hip faces alone (a wedge is never buried in a wedge of its own storey), then every storey above that stands over the wedge. */
  levels: HostLevel[];
  /** The plan outlines the host's membership tests change at. */
  outlines: BoxedPoly[];
  /** The wedge's rectangle in plan: nothing that stands over no point of it is read. */
  region: BBox;
}

/** Whether two boxes meet, their edges included. */
const boxMeets = (a: BBox, b: BBox): boolean => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** A height that does not vary over the plan. */
const constantPlane = (c: number): HeightPlane => ({gx: 0, gy: 0, c});

/** The world height of the lowest of storey `plan`'s `planes` at `q`. */
const lowestTop = (plan: StoreyPlan, planes: readonly number[], q: Pt): number =>
  Math.min(...planes.map(id => planeAt(worldPlane(plan, id), q)));

/** A host level's roof: the patches big enough to be a part and standing over `region`, each with its box. */
const levelOf = (plan: StoreyPlan, patches: RoofPatch[], region: BBox): HostLevel => ({
  plan,
  patches: patches.filter(x => polyArea(x.poly) > NEGLIGIBLE_AREA_CM2 && polyMeetsBox(x.poly, region)).map((patch): HostPatch => ({patch, box: bboxOf(patch.poly)})),
});

/** Whether a storey stands over `region`: a roof patch or a wall outline does. */
const standsOver = (level: HostLevel, region: BBox): boolean =>
  level.patches.length > 0 || level.plan.wallBuilding.comps.some(comp => compLoops(comp).some(loop => polyMeetsBox(loop, region)));

/** What of a wedge's own storey it is buried in: `'hip'`, the hip faces alone (decision 18: a wedge is never buried in another wedge of its own storey), or `'roof'`, the kept roof as solved. */
export type OwnRoof = 'hip' | 'roof';

/**
 * The host of `piece`, a wedge of storey `plan`, over the storeys `above` it, lowest first and each as cut and ended, their crickets
 * included but those that protect `piece` (decision 73). A cricket's own storey is its roof as cut, wedges and all (`ownRoof` `'roof'`).
 */
export function hostOf(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[], ownRoof: OwnRoof = 'hip'): WedgeHost {
  const region = bboxOf(pieceRect(plan.building, piece));
  const own = levelOf(plan, ownRoof === 'hip' ? hipPatches(plan) : roofPatches(plan), region);
  const over = above.map(up => levelOf(up, [...roofPatches(up), ...cricketPatches(up, piece)], region)).filter(level => standsOver(level, region));
  const outlines = [
    ...own.plan.building.comps.flatMap(compLoops),
    ...over.flatMap(level => [...level.plan.building.comps, ...level.plan.wallBuilding.comps].flatMap(compLoops)),
  ].filter(poly => polyMeetsBox(poly, region)).map((poly): BoxedPoly => ({poly, box: bboxOf(poly)}));
  return {plan, piece, levels: [own, ...over], outlines, region};
}

/** Every polygon a section is cut at: the outlines and the roof patches of `levels`. */
export const hostPolys = (outlines: readonly BoxedPoly[], levels: readonly HostLevel[]): Pt[][] =>
  [...outlines.map(x => x.poly), ...levels.flatMap(level => level.patches.map(x => x.patch.poly))];

/** Whether the wedge stands at `q`: inside its island, outside every cut of its storey. */
const standsAt = ({plan, piece}: WedgeHost, q: Pt): boolean => insideIsland(plan.building.comps[piece.wall.comp], q) && !inCuts(plan, q);

/** The world height of a host storey's roof parts at `q`: the highest patch holding `q`, none lower than the plate; undefined where none does. */
function roofTop({plan, patches}: HostLevel, q: Pt): number | undefined {
  const tops = patches
    .filter(({patch}) => inPoly(q, patch.poly, true) && insideIsland(plan.building.comps[patch.comp], q, true))
    .map(({patch}) => lowestTop(plan, patch.planes, q));
  return tops.length ? Math.max(plan.plate, ...tops) : undefined;
}

/** The parts a storey above the wedge's stands over `q`: its wall prism where its wall outline holds `q`, its roof parts unless a cut removed them there. */
function spansAt(level: HostLevel, q: Pt): Interval[] {
  const {plan} = level;
  const prism = plan.wallBuilding.comps.some(comp => insideIsland(comp, q, true)) ? [{lo: plan.floor, hi: plan.plate}] : [];
  const top = inCuts(plan, q) ? undefined : roofTop(level, q);
  return top === undefined ? prism : [...prism, {lo: plan.plate, hi: top}];
}

/**
 * The world height up to which the host stands unbroken over `q` from the wedge's plate: the storey's own roof, then each part
 * of every storey above that starts no higher than what stands below it, within `SHELL_TOLERANCE_CM`. A part above a gap
 * is no part of the host the wedge can lie in.
 */
function hostTop(levels: readonly HostLevel[], q: Pt): number {
  const [own, ...over] = levels;
  const spans = over.flatMap(level => spansAt(level, q)).sort((a, b) => a.lo - b.lo);
  return spans.reduce((top, {lo, hi}) => (lo <= top + SHELL_TOLERANCE_CM ? Math.max(top, hi) : top), roofTop(own, q) ?? own.plan.plate);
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
  const onLine = ({box}: Pick<HostPatch, 'box'>): boolean => boxMeets(box, lineBox);
  const levels = host.levels.map((level): HostLevel => ({plan: level.plan, patches: level.patches.filter(onLine)}));
  const gap = (q: Pt): number => lowestTop(plan, piece.planes, q) - hostTop(levels, q);
  return stretchesAlong(o, dir, length, hostPolys(host.outlines.filter(onLine), levels), hostPlanes(host, levels)).flatMap(stretch => {
    if (!standsAt(host, pointAlong(o, dir, (stretch.lo + stretch.hi) / 2))) return [];
    return endsOf(stretch, t => gap(pointAlong(o, dir, t))) ?? [];
  });
}

/**
 * Decision 19, the gap a section stands out of its host by: the most, over the section of `piece`, a wedge of storey `plan`,
 * at `depth` from its wall, by which it stands out of the host `above` makes; minus infinity where it stands nowhere. A section
 * is inside the host where this is at most minus `SHELL_TOLERANCE_CM` (BSA.D396): a section on the host's surface, a wedge
 * whose apex stands level with the host's ridge or whose planes are the host's own, stands out by 0 and is no burial.
 */
export const buryExcess = (plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[], depth: number): number =>
  Math.max(-Infinity, ...endGaps(hostOf(plan, piece, above), depth));
