// Crickets (covered-storey roofs decisions 26 to 36 and 70 to 77, BSA.D422 to BSA.D425): where a built shell holds an inverse ridge, a level
// trough where two falling surfaces meet, one wedge stands on it with a horizontal ridgeline pulled up square from its centre, its two rakes
// falling to the trough's tips, so the water drains. A cricket is a `Piece`, built by `gablePiece` beside the storey's own pieces and rises
// but no part of `storeyPieces`: it promotes no line and makes no Gable zone (decision 34). The junctions are read off the cricket-free shell,
// so the crickets wait on the first union (decision 36).
import {buryDepth} from './bury.ts';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {clipAtLeast, stackOf, stackTopOver, storeysOver} from './cover.ts';
import {inCuts} from './cut.ts';
import type {ShellFace} from './faces.ts';
import {RoofPatch, keptRoofPlane, roofPatches, worldPlane} from './kept-roof.ts';
import {sortedUnique} from './numbers.ts';
import {insideIsland, polyMeetsBox} from './plan-region.ts';
import {stretchesAlong} from './profile.ts';
import {alongLine, inwardOf, madeWall, onLineAt, pieceRect, planeBook} from './rise.ts';
import {InwardNormal, LineId, tanDeg} from './ring-forms.ts';
import type {Piece} from './roof/algoB.ts';
import {Building, HeightPlane, Pt, Wall, bboxOf, ccwLoop, dot, planeAt, sub, wallLabel} from './roof/model.ts';
import {WALL_LINE_EPS, alongX, farWall} from './roof/wall-line.ts';
import type {Vec3} from './tags.ts';
import type {StoreyPlan} from './storey.ts';
import {InverseRidge, Stub, TroughShell, inverseRidges} from './trough.ts';

/** A junction's back side: a roof falling toward the trough, or a vertical face standing over it, its top along the line the lowest of `top`. */
export type JunctionBack = {kind: 'roof'} | {kind: 'face'; top: HeightPlane[]};

/** An inverse ridge of the cricket-free shell, read onto the plan of its owner storey (decisions 26 and 33). */
export interface Junction {
  /** The trough's line, facing from its back side into its front side, which is a roof. */
  line: LineId;
  /** The tips, along the line. */
  lo: number;
  hi: number;
  /** The trough's height above the owner's plate. */
  z: number;
  /** What stands behind the trough; a face's top is above the owner's plate. */
  back: JunctionBack;
}

/** One upper bound on a cricket's pitch, in degrees; `NO_BOUND_DEG` where it does not apply. `above` is the storeys over `plan`, lowest first, each as cut and ended. */
export type CricketBound = (plan: StoreyPlan, j: Junction, above: readonly StoreyPlan[]) => number;
export const CRICKET_BOUND_NAMES = ['wallTop', 'sinkPitch', 'buried', 'noInverseRidge'] as const;
export type CricketBoundName = typeof CRICKET_BOUND_NAMES[number];

/** The pitch of a bound that does not apply. */
const NO_BOUND_DEG = 90;

/** The ridge's clearance under a face's top, and the burial bound's raise of the ridge (decision 30): measured. */
export const CRICKET_TOP_MARGIN_CM = 0.1;

/**
 * The back face's depth inside a face it stands against (decision 33). Under `CUTTER_INSET_CM`, so a cricket's back face lies in the rim a cut
 * leaves, and never on the plane of the cutter's own side.
 */
export const CRICKET_EMBED_CM = 0.5;

/**
 * How far under a tip the rakes start (decision 28, BSA.D420), at every pitch (BSA.D425). At the tip's own height the rakes graze the faces
 * beside it along the band's ends and decision 19's clearance never buries the cricket (BSA.F141, cause 2); a centimetre puts the band ends on
 * the cutter's own scale. The level stub of `CRICKET_SINK_CM` / tan(pitch) stays at each tip.
 */
export const CRICKET_SINK_CM = 1;

/** How many times the pitch range of a burial or valley bound is halved: the bound's error is the range over two to this power. */
const BISECTION_STEPS = 16;

/** Where, as fractions of a valley's run across the band, it is read for the face being the roof that stands there: strictly inside it, so no corner where two faces tie is read. */
const VALLEY_SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];

/** A host face falls along a line, or across it, where its gradient on that axis exceeds this. */
const GRADIENT_EPS = 1e-9;

/** One cricket: its junction, its pitch and the bound that set it, and its piece. */
export interface CricketPiece { junction: Junction; deg: number; bound: CricketBoundName; piece: Piece }

const toDeg = (tan: number): number => (Math.atan(tan) * 180) / Math.PI;

/** The facing of a line the other way. */
const OPPOSITE: Readonly<Record<InwardNormal, InwardNormal>> = {'+x': '-x', '-x': '+x', '+y': '-y', '-y': '+y'};

/**
 * A plane's offset as `planeBook` keys it: to a nanometre, and never a negative zero, so a cricket whose rake lies exactly on a roof plane
 * takes that plane's id and its faces join the roof's, whatever the round-off of the arithmetic that placed it.
 */
const keyed = (offset: number): number => Math.round(offset * 1e9) / 1e9 + 0;

/** Along a line: the unit vector of increasing coordinate. */
const alongDir = (line: LineId): Pt => (line.axis === 'y' ? {x: 1, y: 0} : {x: 0, y: 1});

/** A line's coordinate fixed across it, moved `d` along its facing. */
const movedLine = (line: LineId, d: number): LineId => {
  const n = inwardOf(line.n);
  return {...line, at: line.at + (line.axis === 'y' ? n.y : n.x) * d};
};

/** A plan point as a world point at height `z`. */
const worldPoint = (p: Pt, z: number): Vec3 => [p.x, p.y, z];

// ---- Reading the junctions off the cricket-free shell (decisions 26 and 33) ---------------------------------------------------------------

/** Which of a ridge's sides a face is: a roof falling toward the trough, or a vertical face standing over it; undefined for any other kind. */
const sideOf = (face: ShellFace): 'roof' | 'face' | undefined => {
  switch (face.tag.kind) {
    case 'Roof': return 'roof';
    case 'Wall': case 'Gable': case 'Cheek': return 'face';
    default: return undefined;
  }
};

/** Coordinates within this are one. */
const COORD_EPS = 1e-9;

/** The height at which a vertical face's outline stands over coordinate `s` along its line, `k` the world axis it runs along: the highest of the outer loop's edges that cross it. */
function outlineTop(loop: readonly Vec3[], k: number, s: number): number | undefined {
  let top: number | undefined;
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length];
    if (s < Math.min(p[k], q[k]) - COORD_EPS || s > Math.max(p[k], q[k]) + COORD_EPS) return;
    const z = Math.abs(q[k] - p[k]) <= COORD_EPS ? Math.max(p[2], q[2]) : p[2] + ((q[2] - p[2]) * (s - p[k])) / (q[k] - p[k]);
    top = top === undefined ? z : Math.max(top, z);
  });
  return top;
}

/** The planes, over a line of `axis`, of the straight pieces a vertical face's top is made of over `[lo, hi]`, above `plate`. */
function outlinePlanes(face: ShellFace, axis: LineId['axis'], lo: number, hi: number, plate: number): HeightPlane[] {
  const k = axis === 'y' ? 0 : 1, [loop] = face.loops;
  const stops = sortedUnique([lo, hi, ...loop.map(p => p[k]).filter(s => s > lo && s < hi)]);
  return stops.slice(1).flatMap((to, i): HeightPlane[] => {
    const from = stops[i], width = to - from;
    if (!(width > COORD_EPS)) return [];
    const [s1, s2] = [from + width / 4, from + (3 * width) / 4], z1 = outlineTop(loop, k, s1), z2 = outlineTop(loop, k, s2);
    if (z1 === undefined || z2 === undefined) return [];
    const slope = (z2 - z1) / (s2 - s1), c = z1 - slope * s1 - plate;
    return [axis === 'y' ? {gx: slope, gy: 0, c} : {gx: 0, gy: slope, c}];
  });
}

/**
 * The lowest of the stack's tops over `plan` along the line from `lo` to `hi`, above its plate (decision 30, `wallTop`): the stack is read between the corners
 * of every plan above, just behind the line, inside the wall, since the line is read off the shell's float32 mesh and may lie a hair off the wall's.
 */
function stackTop(plan: StoreyPlan, above: readonly StoreyPlan[], line: LineId, lo: number, hi: number): number {
  const stack = stackOf(plan, above);
  const corners = stack.plans.flatMap(b => b.comps.flatMap(comp => [comp.outer, ...comp.holes].flat())).map(p => alongLine(line, p));
  const stops = sortedUnique([lo, hi, ...corners.filter(s => s > lo && s < hi)]);
  return Math.min(...stops.slice(1).map((to, i) => stackTopOver(stack, onLineAt(line, (stops[i] + to) / 2, -WALL_LINE_EPS)))) - plan.plate;
}

/** A ridge's two perpendicular axes as the world axis indices: `along` the ridge, `across` it. */
const axesOf = (axis: LineId['axis']): {along: number; across: number} => (axis === 'y' ? {along: 0, across: 1} : {along: 1, across: 0});

/** The axis a ridge lies on and the coordinate it lies at, or a refusal naming it where it lies on none (the app's walls all run along an axis). */
function lineOfRidge(label: string, r: InverseRidge): {axis: LineId['axis']; at: number; lo: number; hi: number} {
  const [dx, dy] = [Math.abs(r.b[0] - r.a[0]), Math.abs(r.b[1] - r.a[1])];
  const axis: LineId['axis'] = dx >= dy ? 'y' : 'x';
  const {along, across} = axesOf(axis);
  if (Math.abs(r.b[across] - r.a[across]) > SHELL_TOLERANCE_CM) throw new Error(`${label}: the inverse ridge from (${r.a}) to (${r.b}) lies on no axis`);
  return {axis, at: (r.a[across] + r.b[across]) / 2, lo: Math.min(r.a[along], r.b[along]), hi: Math.max(r.a[along], r.b[along])};
}

/** One ridge's reading: the storey that owns its cricket, and its junction. */
interface Reading { owner: number; junction: Junction }

/**
 * Decision 33: the ridge `r` of `shell`, read onto the storey plans `plans`. Its sides are roofs, falling toward it, and at most
 * vertical faces standing over it. Against a face the line faces away from the face, and the owner is the roof's storey; between two
 * roofs the line faces +x or +y with the roof behind it the back side, and the owner is the lower storey.
 */
function readRidge(shell: TroughShell, plans: readonly StoreyPlan[], r: InverseRidge): Reading | undefined {
  const label = plans[0]?.label ?? 'a shell';
  const faces = r.sides.map(s => shell.faces[s.face]);
  const roofs = faces.filter(f => sideOf(f) === 'roof'), verticals = faces.filter(f => sideOf(f) === 'face');
  if (!roofs.length || roofs.length + verticals.length < faces.length) return undefined;
  const ridge = lineOfRidge(label, r), {axis, lo, hi} = ridge, {across} = axesOf(axis);
  const sign = verticals.length ? Math.sign(verticals[0].normal[across]) : 1;
  const stands = (f: ShellFace): number => f.normal[across] * sign;
  if (verticals.some(f => stands(f) < 0.5) || (verticals.length && roofs.some(f => stands(f) >= 0))) throw new Error(`${label}: the inverse ridge from (${r.a}) to (${r.b}) has sides that face no one way`);
  const owner = Math.min(...roofs.map(f => f.tag.storey));
  const plan = plans.find(p => p.storey === owner);
  if (!plan) throw new Error(`${label}: the inverse ridge from (${r.a}) to (${r.b}) has a roof of storey ${owner}, which no plan holds`);
  // Against a face the line is the face's own plane, exact; the ridge's ends are the mesh's.
  const at = verticals.length ? verticals[0].offset / verticals[0].normal[across] : ridge.at;
  const line: LineId = {axis, at, n: `${sign > 0 ? '+' : '-'}${axis}` as InwardNormal};
  const top = verticals.flatMap(f => (f.tag.kind === 'Wall' ? [{gx: 0, gy: 0, c: stackTop(plan, storeysOver(plan, plans), line, lo, hi)}] : outlinePlanes(f, axis, lo, hi, plan.plate)));
  const back: JunctionBack = verticals.length ? {kind: 'face', top} : {kind: 'roof'};
  return {owner, junction: {line, lo, hi, z: (r.a[2] + r.b[2]) / 2 - plan.plate, back}};
}

/**
 * Decisions 26 and 33: the junctions storey `n` owns: the inverse ridges of the cricket-free `shell`, however short, read onto `plans`, every
 * storey's as cut and ended. A ridge with a side that is neither a roof nor a vertical face builds no cricket: the standard invariant names it.
 */
export function storeyJunctions(shell: TroughShell, plans: readonly StoreyPlan[], n: number): Junction[] {
  return inverseRidges(shell, []).flatMap(r => {
    const reading = readRidge(shell, plans, r);
    return reading && reading.owner === n ? [reading.junction] : [];
  });
}

// ---- Pitch bounds (decision 30) -----------------------------------------------------------------------------------------------------------

/**
 * Decision 30, `wallTop`: no point of the cricket's back face stands higher than the face's top less `CRICKET_TOP_MARGIN_CM`. The cricket's top
 * over its band is the lower of two rakes starting `CRICKET_SINK_CM` under the tips, and stands under a plane of the top by the least margin at
 * a tip or at its ridge: a tip's under it where the tip's own height does, and the ridge where the pitch lets the rake that rises past the
 * plane's own slope. Each plane allows the tangent of the greater of its slope along the line and the ridge's, so the bound is the least of those.
 */
const wallTopBound: CricketBound = (_plan, j) => {
  if (j.back.kind === 'roof') return NO_BOUND_DEG;
  const length = j.hi - j.lo, start = j.z - CRICKET_SINK_CM;
  const tans = j.back.top.map(pl => {
    const height = (s: number): number => planeAt(pl, onLineAt(j.line, s, 0));
    if (start > Math.min(height(j.lo), height(j.hi)) - CRICKET_TOP_MARGIN_CM) return 0;
    const slope = (height(j.hi) - height(j.lo)) / length;
    return Math.max(Math.abs(slope), (2 * (height((j.lo + j.hi) / 2) - CRICKET_TOP_MARGIN_CM - start)) / length);
  });
  return toDeg(Math.min(...tans));
};

/** The roof plane standing at plan point `p` over `plans`: the highest of their kept roofs there, none where a cut has removed it. */
function roofPlaneAt(plans: readonly StoreyPlan[], p: Pt): HeightPlane | undefined {
  let best: HeightPlane | undefined;
  for (const plan of plans) {
    const hit = inCuts(plan, p) ? undefined : keptRoofPlane(plan, p);
    const plane = hit && worldPlane(plan, hit.plane);
    if (plane && (!best || planeAt(plane, p) > planeAt(best, p))) best = plane;
  }
  return best;
}

/** The sides of a junction's trough that are roofs, as the offset of each from its line `WALL_LINE_EPS` toward the front (+) or the back (-). */
const roofSides = (j: Junction): number[] => (j.back.kind === 'roof' ? [WALL_LINE_EPS, -WALL_LINE_EPS] : [WALL_LINE_EPS]);

/** The planes of the roof faces a junction's cricket sinks into (decision 30): the faces falling toward the trough along it, on each roof side, and the face beside each tip. */
function sunkPlanes(plans: readonly StoreyPlan[], j: Junction): HeightPlane[] {
  const patches = plans.flatMap(plan => roofPatches(plan).map((x): [RoofPatch, StoreyPlan] => [x, plan]));
  const polys = patches.map(([x]) => x.poly), planes = patches.flatMap(([x, plan]) => x.planes.map(id => worldPlane(plan, id)));
  const out = inwardOf(j.line.n);
  const along = roofSides(j).flatMap(d => {
    const dir = alongDir(j.line), origin = onLineAt(j.line, j.lo, d);
    return stretchesAlong(origin, dir, j.hi - j.lo, polys, planes).flatMap(stretch => {
      const plane = roofPlaneAt(plans, onLineAt(j.line, j.lo + (stretch.lo + stretch.hi) / 2, d));
      return plane && Math.sign(d) * (plane.gx * out.x + plane.gy * out.y) > GRADIENT_EPS ? [plane] : [];
    });
  });
  const beside = roofSides(j).flatMap(d => [j.lo - 2 * WALL_LINE_EPS, j.hi + 2 * WALL_LINE_EPS].flatMap(s => roofPlaneAt(plans, onLineAt(j.line, s, d)) ?? []));
  return [...along, ...beside];
}

/** Decision 30, `sinkPitch`: no steeper than the shallowest roof face the cricket sinks into. */
const sinkPitchBound: CricketBound = (plan, j, above) =>
  Math.min(NO_BOUND_DEG, ...sunkPlanes([plan, ...above], j).map(pl => toDeg(Math.hypot(pl.gx, pl.gy))));

/** Everything a cricket on one junction of `plan` is probed with: planes keyed into `target`, `reset` the count of its planes to cut back to before each probe. */
interface Site { plan: StoreyPlan; target: StoreyPlan; reset: number | undefined; above: readonly StoreyPlan[]; junction: Junction; island: number }

/** The roof island of `plan` that junction `j` lies on: the one holding the trough's middle, read just in front of it, on it, then just behind it. */
function islandOf(plan: StoreyPlan, j: Junction): number {
  for (const d of [WALL_LINE_EPS, 0, -WALL_LINE_EPS]) {
    const p = onLineAt(j.line, (j.lo + j.hi) / 2, d);
    const comp = plan.building.comps.findIndex(c => insideIsland(c, p, true));
    if (comp >= 0) return comp;
  }
  throw new Error(`${plan.label} storey ${plan.storey}: no roof island holds the trough on ${j.line.axis} = ${j.line.at} [${j.lo}, ${j.hi}]`);
}

/** A site to probe junction `j` on a copy of `plan`'s Building, so the plan given stays as it was. */
function probeSite(plan: StoreyPlan, j: Junction, above: readonly StoreyPlan[]): Site {
  const target: StoreyPlan = {...plan, building: {...plan.building, planes: [...plan.building.planes]}};
  return {plan, target, reset: plan.building.planes.length, above, junction: j, island: islandOf(plan, j)};
}

/** The rakes' plane ids, keyed into `b`: z = trough height - `sink` + tan(pitch) x distance along the line from each tip. */
function rakesOf(b: Building, comp: number, j: Junction, deg: number, sink: number): number[] {
  const book = planeBook(b), t = tanDeg(deg), x = j.line.axis === 'y';
  return [
    book.plane(comp, x ? t : 0, x ? 0 : t, keyed(j.z - sink - t * j.lo), `cricket rake from ${j.lo} on ${j.line.axis} = ${j.line.at}`),
    book.plane(comp, x ? -t : 0, x ? 0 : -t, keyed(j.z - sink + t * j.hi), `cricket rake from ${j.hi} on ${j.line.axis} = ${j.line.at}`),
  ];
}

/** The label every cricket's piece carries after the junction it stands on. */
const labelOf = (wall: Wall, j: Junction, deg: number): string => `cricket [${j.lo},${j.hi}] of ${wallLabel(wall)} at ${deg}`;

/** The cricket's piece on the junction's line moved `back` toward its back side, facing front (or, `mirrored`, facing back from the line itself), its rakes `planes`. */
function pieceOn(site: Site, planes: number[], deg: number, back: number, mirrored: boolean): Piece {
  const j = site.junction, b = site.target.building;
  const line = mirrored ? {...j.line, n: OPPOSITE[j.line.n]} : movedLine(j.line, -back);
  const wall = madeWall(line, site.island, j, deg);
  const far = farWall(b.comps[wall.comp], wall, j.lo, j.hi);
  return {wall, bandLo: j.lo, bandHi: j.hi, farDist: far ? dot(sub(far.a, wall.a), wall.n) : Infinity, planes, label: labelOf(wall, j, deg)};
}

/**
 * The cricket on the site's junction at `deg`, its rakes `sink` under the tips, ended where it is buried (decisions 17, 29 and 33); undefined
 * where it is buried nowhere. Its back face stands `CRICKET_EMBED_CM` inside a face it stands against, and inside a back roof at the depth
 * the same cricket, facing back from the line, is first buried in it. Its `farDist` is its `buryDepth` from that wall.
 */
function endedAt(site: Site, deg: number, sink: number): Piece | undefined {
  const {target, junction: j} = site;
  if (site.reset !== undefined) target.building.planes.length = site.reset;
  const planes = rakesOf(target.building, site.island, j, deg, sink);
  const buryBack = (): number | undefined => buryDepth(target, pieceOn(site, planes, deg, 0, true), site.above, 'roof');
  const back = j.back.kind === 'face' ? CRICKET_EMBED_CM : buryBack();
  if (back === undefined) return undefined;
  const piece = pieceOn(site, planes, deg, back, false);
  const depth = buryDepth(target, piece, site.above, 'roof');
  return depth === undefined ? undefined : {...piece, farDist: Math.min(piece.farDist, depth)};
}

/** The steepest pitch up to `ceiling` at which `holds` is true, `holds` being true at no pitch above its steepest and at pitch 0; `NO_BOUND_DEG` where it holds at the ceiling. */
function steepestHolding(ceiling: number, holds: (deg: number) => boolean): number {
  if (holds(ceiling)) return NO_BOUND_DEG;
  let [low, high] = [0, ceiling];
  for (let step = 0; step < BISECTION_STEPS; step++) {
    const mid = (low + high) / 2;
    if (holds(mid)) low = mid; else high = mid;
  }
  return low;
}

/** The least of the bounds that need no probing, the ceiling the probing bounds search under. */
const cheapCeiling = (plan: StoreyPlan, j: Junction, above: readonly StoreyPlan[]): number => Math.min(wallTopBound(plan, j, above), sinkPitchBound(plan, j, above));

/**
 * Decision 30, `buried` (BSA.D420, BSA.D425): the steepest pitch at which `buryDepth` still buries the cricket with its ridge raised
 * `CRICKET_TOP_MARGIN_CM`, in every roof it stands on. Buried is monotone in the pitch, and holds at 0, a cricket under its trough. It
 * does not apply where the cricket is buried at the least of `wallTop` and `sinkPitch`.
 */
const buriedBound: CricketBound = (plan, j, above) => {
  const ceiling = cheapCeiling(plan, j, above);
  if (!(ceiling > 0)) return NO_BOUND_DEG;
  const site = probeSite(plan, j, above);
  return steepestHolding(ceiling, deg => endedAt(site, deg, CRICKET_SINK_CM - CRICKET_TOP_MARGIN_CM) !== undefined);
};

/** A host roof face of one plane: its plan region, and the plane as a world height. */
interface HostFace { poly: Pt[]; plane: HeightPlane }

/** The half-plane, as a height, in which a convex polygon's edge from `a` to `b` keeps the points to its left. */
const leftOf = (a: Pt, b: Pt): HeightPlane => ({gx: a.y - b.y, gy: b.x - a.x, c: (b.y - a.y) * a.x - (b.x - a.x) * a.y});

/** `poly`, convex, cut to the part inside the convex `clip`. */
const within = (poly: Pt[], clip: readonly Pt[]): Pt[] => {
  const ring = ccwLoop([...clip]);
  return ring.reduce((rest, a, i) => (rest.length ? clipAtLeast(rest, leftOf(a, ring[(i + 1) % ring.length]), 0) : rest), poly);
};

/** The faces of a host patch: one per plane, over the part of the patch where that plane is the lowest. */
function faceOf(plan: StoreyPlan, patch: RoofPatch): HostFace[] {
  const planes = patch.planes.map(id => worldPlane(plan, id));
  return planes.map((plane, k): HostFace => ({
    poly: planes.reduce((poly, other, m) => (m === k || !poly.length ? poly : clipAtLeast(poly, {gx: other.gx - plane.gx, gy: other.gy - plane.gy, c: other.c - plane.c}, 0)), patch.poly),
    plane,
  })).filter(f => f.poly.length >= 3);
}

/** Whether a host face runs level across a junction's line and falls along it: its gradient along the line, and none across. */
function fallsAlong(face: HostFace, j: Junction): number {
  const [along, across] = j.line.axis === 'y' ? [face.plane.gx, face.plane.gy] : [face.plane.gy, face.plane.gx];
  return Math.abs(across) <= GRADIENT_EPS && Math.abs(along) > GRADIENT_EPS ? Math.sign(along) : 0;
}

/**
 * Decision 30, `noInverseRidge`: whether the cricket `piece` meets a face of its host in an inverse ridge. A rake falls along the line
 * toward its tip; a host face that runs level across the line and falls along it toward the cricket's centre meets the rake, where the rake
 * rises above it, in a level valley across the footprint (BSA.D424). The valley lies where the two planes cross, on the rake's half of the
 * band, wherever the face is the roof that stands there: a face under another part of the host shows no valley.
 */
function meetsValley(site: Site, piece: Piece, faces: readonly HostFace[]): boolean {
  const j = site.junction, mid = (j.lo + j.hi) / 2, x = j.line.axis === 'y';
  const footprint = pieceRect(site.target.building, piece), hosts = [site.plan, ...site.above];
  /** A plane's gradient along the line: the one a cricket's rakes and the faces that meet them in a level valley have. */
  const gradient = (pl: HeightPlane): number => (x ? pl.gx : pl.gy);
  /** Where along the line, in coordinate `s`, the plan region lies within `slack` of it. */
  const near = (s: number, slack: number): HeightPlane[] => (x
    ? [{gx: 1, gy: 0, c: slack - s}, {gx: -1, gy: 0, c: slack + s}]
    : [{gx: 0, gy: 1, c: slack - s}, {gx: 0, gy: -1, c: slack + s}]);
  /** The half of the band on the lo tip's side (`sign` 1) or the hi tip's (-1). */
  const half = (sign: number): HeightPlane => (x ? {gx: -sign, gy: 0, c: sign * mid} : {gx: 0, gy: -sign, c: sign * mid});
  return faces.some(face => {
    const sign = fallsAlong(face, j), rake = worldPlane(site.target, piece.planes[sign < 0 ? 0 : 1]);
    const crossing = (face.plane.c - rake.c) / (gradient(rake) - gradient(face.plane));
    const strip = [half(sign < 0 ? 1 : -1), ...near(crossing, SHELL_TOLERANCE_CM)].reduce((poly, pl) => (poly.length ? clipAtLeast(poly, pl, 0) : poly), within(face.poly, footprint));
    const standsOn = (p: Pt): boolean => { const top = roofPlaneAt(hosts, p); return top !== undefined && planeAt(top, p) <= planeAt(face.plane, p) + SHELL_TOLERANCE_CM; };
    if (strip.length < 3) return false;
    // The crossing is a line across the band: it is a valley where the face is the roof standing at some point strictly inside its run over the strip, never at a corner where two faces tie.
    const across = strip.map(p => (x ? p.y : p.x)), [from, to] = [Math.min(...across), Math.max(...across)];
    return VALLEY_SAMPLES.some(u => {
      const d = from + (to - from) * u;
      return standsOn(x ? {x: crossing, y: d} : {x: d, y: crossing});
    });
  });
}

/**
 * Decision 30, `noInverseRidge` (BSA.D424): the steepest pitch at which neither rake meets a face of the host in an inverse ridge, over the
 * footprint `buried` ends it at. It does not apply where no host face runs level across the line and falls along it over the cricket's reach.
 */
const noInverseRidgeBound: CricketBound = (plan, j, above) => {
  const ceiling = cheapCeiling(plan, j, above);
  if (!(ceiling > 0)) return NO_BOUND_DEG;
  const site = probeSite(plan, j, above);
  const reach = endedAt(site, ceiling, CRICKET_SINK_CM) ?? pieceOn(site, rakesOf(site.target.building, site.island, j, ceiling, CRICKET_SINK_CM), ceiling, CRICKET_EMBED_CM, false);
  const box = bboxOf(pieceRect(site.target.building, reach));
  const hosts = [plan, ...above].flatMap(host => roofPatches(host).filter(x => polyMeetsBox(x.poly, box)).flatMap(x => faceOf(host, x)));
  const faces = hosts.filter(face => fallsAlong(face, j) !== 0);
  if (!faces.length) return NO_BOUND_DEG;
  const valley = (deg: number): boolean => {
    const piece = endedAt(site, deg, CRICKET_SINK_CM) ?? pieceOn(site, rakesOf(site.target.building, site.island, j, deg, CRICKET_SINK_CM), deg, CRICKET_EMBED_CM, false);
    return meetsValley(site, piece, faces);
  };
  return steepestHolding(ceiling, deg => !valley(deg));
};

/** Decisions 30 and 35: each bound of a cricket's pitch by name, one grammar entry each in the port. */
export const CRICKET_BOUNDS: Readonly<Record<CricketBoundName, CricketBound>> = {
  wallTop: wallTopBound, sinkPitch: sinkPitchBound, buried: buriedBound, noInverseRidge: noInverseRidgeBound,
};

/** The bound that sets a junction's pitch, the least of `CRICKET_BOUNDS`, the first by `CRICKET_BOUND_NAMES` among equals. */
function pitchOf(plan: StoreyPlan, j: Junction, above: readonly StoreyPlan[]): {deg: number; bound: CricketBoundName} {
  return CRICKET_BOUND_NAMES.map(bound => ({bound, deg: CRICKET_BOUNDS[bound](plan, j, above)}))
    .reduce((best, next) => (next.deg < best.deg ? next : best));
}

// ---- The pieces (decisions 27, 32 and 33) -----------------------------------------------------------------------------------------------

/** How deep a cricket's back face lies behind its junction's line: from its piece's wall to the line, over its band (decision 33). */
export const embedOf = (cricket: CricketPiece): number => {
  const {piece: {wall}, junction: j} = cricket;
  return dot(sub(onLineAt(j.line, j.lo, 0), wall.a), wall.n);
};

/**
 * Decisions 27, 29, 32 and 33: one cricket per junction, ended at its `buryDepth`; none where the bounds allow no positive pitch, whose
 * trough stays. The planes they add are keyed into `plan.building`, which the caller owns. `above` is the storeys over `plan`, lowest first,
 * each as cut and ended.
 */
export function cricketPieces(plan: StoreyPlan, junctions: readonly Junction[], above: readonly StoreyPlan[]): CricketPiece[] {
  return junctions.flatMap((junction): CricketPiece[] => {
    const {deg, bound} = pitchOf(plan, junction, above);
    if (!(deg > 0)) return [];
    const piece = endedAt({plan, target: plan, reset: undefined, above, junction, island: islandOf(plan, junction)}, deg, CRICKET_SINK_CM);
    if (!piece) throw new Error(`${plan.label} storey ${plan.storey}: the cricket on ${junction.line.axis} = ${junction.line.at} [${junction.lo}, ${junction.hi}] at ${deg} is buried nowhere`);
    return [{junction, deg, bound, piece}];
  });
}

/**
 * Decision 36: `plans`, which hold no cricket, with the crickets of the junctions each storey owns on the cricket-free `shell`. A storey with no
 * cricket is itself; a storey with some is a copy with its own Building, which holds the crickets' planes, so the plan given stays as it was.
 */
export function withCrickets(shell: TroughShell, plans: readonly StoreyPlan[]): StoreyPlan[] {
  return plans.map(plan => {
    const junctions = storeyJunctions(shell, plans, plan.storey);
    const own: StoreyPlan = {...plan, building: {...plan.building, planes: [...plan.building.planes]}};
    const crickets = cricketPieces(own, junctions, plans.filter(p => p.storey > plan.storey).sort((p, q) => p.storey - q.storey));
    return crickets.length ? {...own, crickets} : plan;
  });
}

/**
 * Decisions 28 and 76 (BSA.D425): both stubs of every cricket of `plans`, each from a tip along its junction for `CRICKET_SINK_CM` / tan(pitch), or the junction's
 * whole length where that is shorter. The level run the shell holds ends where the rake stands within `SHELL_TOLERANCE_CM` of the trough's height, which at a
 * shallow pitch is a good way past the rake's crossing (1 cm of rise takes 60 cm at 0.95 degrees), so a stub is that much longer.
 */
export function cricketStubs(plans: readonly StoreyPlan[]): Stub[] {
  return plans.flatMap(plan => (plan.crickets ?? []).flatMap(({junction: j, deg}): Stub[] => {
    const reach = Math.min((CRICKET_SINK_CM + SHELL_TOLERANCE_CM) / tanDeg(deg), j.hi - j.lo);
    const at = (s: number): Vec3 => worldPoint(onLineAt(j.line, s, 0), plan.plate + j.z);
    return [{a: at(j.lo), b: at(j.lo + reach)}, {a: at(j.hi), b: at(j.hi - reach)}];
  }));
}
