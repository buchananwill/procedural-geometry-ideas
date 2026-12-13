// Crickets (covered-storey roofs decisions 26 to 36 and 70 to 78, BSA.D422 to BSA.D433): where a built shell holds an inverse ridge, a level
// trough where two falling surfaces meet, one wedge stands on it with a horizontal ridgeline pulled up square from the trough, its two rakes
// falling to the trough's tips, so the water drains. A cricket is placed by construction: each side of the trough offers the ridge a target
// read off the cricket-free shell, the ridge stands under the lower, and the pitches and ends follow in closed form (decisions 29, 30 and 33).
// A cricket is a `Piece`, built by `gablePiece` beside the storey's own pieces and rises but no part of `storeyPieces`: it promotes no line and
// makes no Gable zone (decision 34). The junctions are read off the cricket-free shell, so the crickets wait on the first union (decision 36).
import {SHELL_TOLERANCE_CM} from './constants.ts';
import type {ShellFace} from './faces.ts';
import {insideIsland} from './plan-region.ts';
import {inwardOf, madeWall, onLineAt, planeBook} from './rise.ts';
import {InwardNormal, LineId, tanDeg} from './ring-forms.ts';
import type {Piece} from './roof/algoB.ts';
import {Comp, Pt, Wall, compLoops, wallLabel} from './roof/model.ts';
import {WALL_LINE_EPS} from './roof/wall-line.ts';
import type {StoreyPlan} from './storey.ts';
import {SurfaceWalk, WalkSide, surfaceHeightAt, walkReach, walkSurface} from './surface-walk.ts';
import type {Vec3} from './tags.ts';
import {InverseRidge, Stub, TroughShell, inverseRidges} from './trough.ts';

/** A junction's back side: a roof falling toward the trough, or the vertical faces standing over it, by the cricket-free shell's face ids. */
export type JunctionBack = {kind: 'roof'} | {kind: 'face'; faces: number[]};

/** An inverse ridge of the cricket-free shell, read onto the plan of its owner storey (decisions 26 and 33). */
export interface Junction {
  /** The trough's line, facing from its back side into its front side, which is a roof. */
  line: LineId;
  /** The tips, along the line. */
  lo: number;
  hi: number;
  /** The trough's height above the owner's plate. */
  z: number;
  /** What stands behind the trough. */
  back: JunctionBack;
}

/** What one side of a trough offers the ridge (decision 30): the top of a vertical face it meets, or the peak of a roof it climbs. */
export interface CricketTarget {
  kind: 'face' | 'peak';
  /** Above the owner's plate. */
  z: number;
  /** In plan, from the trough's line into the side. */
  at: number;
}

/** Where a cricket's ridge stands, and where it ends (decisions 29, 30 and 33). */
export interface CricketRidge {
  /** Along the line: the apex of the Gable face behind the trough, or the band's middle. */
  at: number;
  /** Above the owner's plate: the lower target less `CRICKET_TOP_MARGIN_CM`. */
  z: number;
  back: CricketTarget;
  front: CricketTarget;
  /** In plan, from the line into the back side: `CRICKET_EMBED_CM` against a face. */
  backEnd: number;
  /** In plan, from the line into the front side. */
  frontEnd: number;
}

/** The ridge's clearance under its target (decision 30). */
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

/** One cricket: its junction, its ridge, the pitch of the rake from each tip, in degrees, and its piece. */
export interface CricketPiece { junction: Junction; ridge: CricketRidge; deg: {lo: number; hi: number}; piece: Piece }

const toDeg = (tan: number): number => (Math.atan(tan) * 180) / Math.PI;

/** A line's coordinate fixed across it, moved `d` along its facing. */
const movedLine = (line: LineId, d: number): LineId => {
  const n = inwardOf(line.n);
  return {...line, at: line.at + (line.axis === 'y' ? n.y : n.x) * d};
};

/** A plan point as a world point at height `z`. */
const worldPoint = (p: Pt, z: number): Vec3 => [p.x, p.y, z];

/**
 * A plane's offset as `planeBook` keys it: to a nanometre, and never a negative zero, so a cricket whose rake lies exactly on a roof plane
 * takes that plane's id and its faces join the roof's, whatever the round-off of the arithmetic that placed it.
 */
const keyed = (offset: number): number => Math.round(offset * 1e9) / 1e9 + 0;

// ---- Reading the junctions off the cricket-free shell (decisions 26 and 33) ---------------------------------------------------------------

/** Which of a ridge's sides a face is: a roof falling toward the trough, or a vertical face standing over it; undefined for any other kind. */
const sideOf = (face: ShellFace): 'roof' | 'face' | undefined => {
  switch (face.tag.kind) {
    case 'Roof': return 'roof';
    case 'Wall': case 'Gable': case 'Cheek': return 'face';
    default: return undefined;
  }
};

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
  const back: JunctionBack = verticals.length ? {kind: 'face', faces: verticals.map(f => f.id)} : {kind: 'roof'};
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

// ---- Placement by construction (decisions 29, 30 and 33) ----------------------------------------------------------------------------------

/** The walk of one side of `j` at `at` along the line, in world height: the shell's top from the trough at the owner's `plate`. */
const walkOf = (shell: TroughShell, j: Junction, plate: number, at: number, side: WalkSide): SurfaceWalk =>
  walkSurface(shell, j.line, at, plate + j.z, side, side === 'back' ? CRICKET_EMBED_CM : 0);

/** A walk's target, its height above the owner's `plate`. */
const targetOf = ({kind, z, at}: SurfaceWalk, plate: number): CricketTarget => ({kind, z: z - plate, at});

/** Decision 30: what one side of junction `j` offers, read along the shell's top at `at` along the line; `plate` is the owner's. */
export function sideTarget(shell: TroughShell, j: Junction, plate: number, at: number, side: WalkSide): CricketTarget {
  return targetOf(walkOf(shell, j, plate, at, side), plate);
}

/** Coordinates within this are one. */
const COORD_EPS = 1e-3;

/** The along-coordinate of the highest apex of a Gable face behind `j` that lies strictly inside its band; undefined where none does (decision 29). */
function apexAlong(shell: TroughShell, j: Junction): number | undefined {
  if (j.back.kind === 'roof') return undefined;
  const k = axesOf(j.line.axis).along;
  const apexes = j.back.faces.map(id => shell.faces[id]).filter(f => f.tag.kind === 'Gable').map(f => f.loops[0].reduce((top, p) => (p[2] > top[2] ? p : top)));
  const inside = apexes.filter(p => p[k] > j.lo + COORD_EPS && p[k] < j.hi - COORD_EPS);
  return inside.length ? inside.reduce((top, p) => (p[2] > top[2] ? p : top))[k] : undefined;
}

/**
 * Decisions 29, 30 and 33: the ridge of junction `j`: over the apex of a Gable face behind the trough where that apex lies inside the band, and
 * over the band's middle otherwise, `CRICKET_TOP_MARGIN_CM` under the lower of the two sides' targets, and ended in closed form. Undefined where
 * the lower target stands no higher than the margin over the trough, or where an end is found nowhere (decision 32).
 */
export function cricketRidge(shell: TroughShell, j: Junction, plate: number): CricketRidge | undefined {
  const at = apexAlong(shell, j) ?? (j.lo + j.hi) / 2;
  const backWalk = walkOf(shell, j, plate, at, 'back'), frontWalk = walkOf(shell, j, plate, at, 'front');
  const back = targetOf(backWalk, plate), front = targetOf(frontWalk, plate);
  const z = Math.min(back.z, front.z) - CRICKET_TOP_MARGIN_CM;
  if (!(z > j.z)) return undefined;
  // Each end into a roof is where that side's walk first stands the clearance over the ridge (decision 19).
  const clear = plate + z + SHELL_TOLERANCE_CM;
  const backEnd = j.back.kind === 'face' ? CRICKET_EMBED_CM : walkReach(backWalk, clear);
  const frontEnd = walkReach(frontWalk, clear);
  return backEnd === undefined || frontEnd === undefined ? undefined : {at, z, back, front, backEnd, frontEnd};
}

/** The tangent of the rake from each tip: z = trough height - `CRICKET_SINK_CM` + tan x distance from the tip, reaching the ridge at `ridge.at` (decision 29). */
function rakeTans(j: Junction, ridge: CricketRidge): {lo: number; hi: number} {
  const rise = ridge.z - j.z + CRICKET_SINK_CM;
  return {lo: rise / (ridge.at - j.lo), hi: rise / (j.hi - ridge.at)};
}

/** The cricket's section's height over line `s` along the junction, world: the lower of its two rakes. */
const sectionAt = (j: Junction, plate: number, tans: {lo: number; hi: number}, s: number): number =>
  plate + j.z - CRICKET_SINK_CM + Math.min(tans.lo * (s - j.lo), tans.hi * (j.hi - s));

/** The lines along a junction the end check reads: its two band ends, the ridge, every shell vertex inside the band, and the nine lines at tenths of it (decision 33). */
function checkLines(shell: TroughShell, j: Junction, at: number): number[] {
  const k = axesOf(j.line.axis).along;
  const vertices = shell.faces.flatMap(f => f.loops.flatMap(loop => loop.map(p => p[k]))).filter(s => s > j.lo + COORD_EPS && s < j.hi - COORD_EPS);
  const tenths = Array.from({length: 9}, (_, i) => j.lo + ((i + 1) * (j.hi - j.lo)) / 10);
  return [...new Set([j.lo + COORD_EPS, j.hi - COORD_EPS, at, ...vertices, ...tenths])];
}

/**
 * Decision 33's end check: whether the cricket's section stands out of the surface at an end in a roof, on any line of `checkLines`: at the front
 * end, and at the back end where the back side is a roof, the section's height there over the surface's, read by the same walk, followed past any peak.
 */
function standsOutAtAnEnd(shell: TroughShell, j: Junction, plate: number, ridge: CricketRidge): boolean {
  const tans = rakeTans(j, ridge);
  const out = (side: WalkSide, depth: number): boolean => checkLines(shell, j, ridge.at)
    .some(s => sectionAt(j, plate, tans, s) - surfaceHeightAt(shell, j.line, s, plate + j.z, side, depth) > 0);
  return out('front', ridge.frontEnd) || (j.back.kind === 'roof' && out('back', ridge.backEnd));
}

// ---- The pieces (decisions 27, 32 and 33) -----------------------------------------------------------------------------------------------

/** The roof island of `plan` that junction `j` lies on: the one holding the trough's middle, read just in front of it, on it, then just behind it. */
function islandOf(plan: StoreyPlan, j: Junction): number {
  for (const d of [WALL_LINE_EPS, 0, -WALL_LINE_EPS]) {
    const p = onLineAt(j.line, (j.lo + j.hi) / 2, d);
    const comp = plan.building.comps.findIndex(c => insideIsland(c, p, true));
    if (comp >= 0) return comp;
  }
  throw new Error(`${plan.label} storey ${plan.storey}: no roof island holds the trough on ${j.line.axis} = ${j.line.at} [${j.lo}, ${j.hi}]`);
}

/** How far behind `j`'s line, at `at` along it, the island `comp` ends: the nearest of its loops' edges that run along the line and span `at`; 0 where the line is its edge. */
function islandBehind(comp: Comp, j: Junction, at: number): number {
  const n = inwardOf(j.line.n), x = j.line.axis === 'x';
  const behind = -(x ? n.x : n.y);
  let nearest = Infinity;
  for (const loop of compLoops(comp)) {
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length];
      const [pa, qa, pc, qc] = x ? [p.y, q.y, p.x, q.x] : [p.x, q.x, p.y, q.y];
      if (Math.abs(pc - qc) > 1e-9 || at < Math.min(pa, qa) || at > Math.max(pa, qa)) return;
      const d = (pc - j.line.at) * behind;
      if (d >= -SHELL_TOLERANCE_CM) nearest = Math.min(nearest, Math.max(d, 0));
    });
  }
  return nearest;
}

/** The rakes' plane ids, keyed into the plan's Building: z = trough height - `CRICKET_SINK_CM` + tan x distance along the line from each tip. */
function rakesOf(plan: StoreyPlan, island: number, j: Junction, tans: {lo: number; hi: number}): number[] {
  const book = planeBook(plan.building), x = j.line.axis === 'y';
  return [
    book.plane(island, x ? tans.lo : 0, x ? 0 : tans.lo, keyed(j.z - CRICKET_SINK_CM - tans.lo * j.lo), `cricket rake from ${j.lo} on ${j.line.axis} = ${j.line.at}`),
    book.plane(island, x ? -tans.hi : 0, x ? 0 : -tans.hi, keyed(j.z - CRICKET_SINK_CM + tans.hi * j.hi), `cricket rake from ${j.hi} on ${j.line.axis} = ${j.line.at}`),
  ];
}

/** The label every cricket's piece carries after the junction it stands on. */
const labelOf = (wall: Wall, j: Junction, deg: number): string => `cricket [${j.lo},${j.hi}] of ${wallLabel(wall)} at ${deg}`;

/**
 * One cricket on junction `j` of `plan`, placed by construction from the cricket-free `shell`; undefined where it builds none (decision 32). Its back
 * face stands `ridge.backEnd` behind the line, and its `farDist` reaches the front end (decision 33). A back end never leaves the owner's roof
 * island, since the piece is trimmed to it, and the end check then reads the end where the piece stops. The rakes are keyed into
 * `plan.building`, which the caller owns.
 */
function cricketOn(plan: StoreyPlan, j: Junction, shell: TroughShell): CricketPiece | undefined {
  const placed = cricketRidge(shell, j, plan.plate);
  if (!placed) return undefined;
  const island = islandOf(plan, j);
  const backEnd = j.back.kind === 'face' ? placed.backEnd : Math.min(placed.backEnd, islandBehind(plan.building.comps[island], j, placed.at));
  const ridge: CricketRidge = {...placed, backEnd};
  if (standsOutAtAnEnd(shell, j, plan.plate, ridge)) return undefined;
  const tans = rakeTans(j, ridge), deg = {lo: toDeg(tans.lo), hi: toDeg(tans.hi)};
  const wall = madeWall(movedLine(j.line, -backEnd), island, j, Math.max(deg.lo, deg.hi));
  const piece: Piece = {wall, bandLo: j.lo, bandHi: j.hi, farDist: backEnd + ridge.frontEnd, planes: rakesOf(plan, island, j, tans), label: labelOf(wall, j, Math.max(deg.lo, deg.hi))};
  return {junction: j, ridge, deg, piece};
}

/**
 * Decisions 27, 29, 30, 32 and 33: one cricket per junction that has a ridge, built from the cricket-free `shell` alone; none where its lower
 * target stands no higher than the margin over the trough, or an end is found nowhere or stands out, whose trough stays. The planes they add are
 * keyed into `plan.building`, which the caller owns.
 */
export function cricketPieces(plan: StoreyPlan, junctions: readonly Junction[], shell: TroughShell): CricketPiece[] {
  return junctions.flatMap(j => cricketOn(plan, j, shell) ?? []);
}

/**
 * Decision 36: `plans`, which hold no cricket, with the crickets of the junctions each storey owns on the cricket-free `shell`. A storey with no
 * cricket is itself; a storey with some is a copy with its own Building, which holds the crickets' planes, so the plan given stays as it was.
 */
export function withCrickets(shell: TroughShell, plans: readonly StoreyPlan[]): StoreyPlan[] {
  return plans.map(plan => {
    const junctions = storeyJunctions(shell, plans, plan.storey);
    const own: StoreyPlan = {...plan, building: {...plan.building, planes: [...plan.building.planes]}};
    const crickets = cricketPieces(own, junctions, shell);
    return crickets.length ? {...own, crickets} : plan;
  });
}

/**
 * Decisions 28 and 76 (BSA.D425): both stubs of every cricket of `plans`, each from a tip along its junction for `CRICKET_SINK_CM` / tan(that tip's
 * pitch), or the junction's whole length where that is shorter. The level run the shell holds ends where the rake stands within `SHELL_TOLERANCE_CM`
 * of the trough's height, which at a shallow pitch is a good way past the rake's crossing (1 cm of rise takes 60 cm at 0.95 degrees), so a stub is
 * that much longer.
 */
export function cricketStubs(plans: readonly StoreyPlan[]): Stub[] {
  return plans.flatMap(plan => (plan.crickets ?? []).flatMap(({junction: j, deg}): Stub[] => {
    const reach = (pitch: number): number => Math.min((CRICKET_SINK_CM + SHELL_TOLERANCE_CM) / tanDeg(pitch), j.hi - j.lo);
    const at = (s: number): Vec3 => worldPoint(onLineAt(j.line, s, 0), plan.plate + j.z);
    return [{a: at(j.lo), b: at(j.lo + reach(deg.lo))}, {a: at(j.hi), b: at(j.hi - reach(deg.hi))}];
  }));
}
