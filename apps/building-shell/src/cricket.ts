// Crickets (covered-storey roofs decisions 26 to 36 and 70 to 78, BSA.D422 to BSA.D433): where a built shell holds an inverse ridge, a level
// trough where two falling surfaces meet, one wedge stands on it with a horizontal ridgeline pulled up square from the trough, its two rakes
// falling to the trough's tips, so the water drains. A cricket is placed by construction: each side of the trough offers the ridge a target
// read off the cricket-free shell, the ridge stands under the lower, and the pitches and ends follow in closed form (decisions 29, 30 and 33).
// A cricket is a `Piece`, built by `gablePiece` beside the storey's own pieces and rises but no part of `storeyPieces`: it promotes no line and
// makes no Gable zone (decision 34). The junctions are read off the cricket-free shell, so the crickets wait on the first union (decision 36).
import {SHELL_TOLERANCE_CM} from './constants.ts';
import type {ShellFace} from './faces.ts';
import {insideIsland} from './plan-region.ts';
import {acrossLine, alongLine, axesOfLine, facingOfLine, madeWall, onLineAt, planeBook} from './rise.ts';
import {InwardNormal, LineId, degOfTan, tanDeg} from './ring-forms.ts';
import type {Piece} from './roof/algoB.ts';
import {Comp, Pt, Wall, compLoops, wallLabel} from './roof/model.ts';
import {WALL_LINE_EPS} from './roof/wall-line.ts';
import {RawPart, StoreyPlan, cricketsOfPlan} from './storey.ts';
import {COORD_EPS, SurfaceWalk, WalkSide, WalkTarget, crossingsOf, sideSign, surfaceHeightAt, walkReach, walkSurface} from './surface-walk.ts';
import type {Vec3} from './tags.ts';
import {InverseRidge, Stub, TroughShell, inverseRidges} from './trough.ts';
import {highestOf} from './vec3.ts';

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

/** What one side of a trough offers the ridge (decision 30): the top of a vertical face it meets, or the peak of a roof it climbs. Its `z` is above the owner's plate (a walk's is the world's), its `at` in plan from the trough's line into the side. */
export interface CricketTarget extends Omit<WalkTarget, 'z'> { z: number }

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
 * How far under a tip the rakes start (decision 28, BSA.D420), at every pitch (BSA.D425). At the tip's own height the rakes would graze the faces
 * beside it along the band's ends (BSA.F141, cause 2); a centimetre puts the band ends under those faces, on the cutter's own scale. The level
 * stub of `CRICKET_SINK_CM` / tan(pitch) stays at each tip.
 */
export const CRICKET_SINK_CM = 1;

/**
 * A face stands upright where its normal's z is under this (BSA.D429): a cricket builds no upright face, so a ridge whose rake would be one stands
 * elsewhere (decision 29), and decision 78 reads a built face against the same bound.
 */
export const CRICKET_UPRIGHT = 1e-3;

/** A value for each of a junction's two tips: `lo` at the tip of the smaller coordinate along the line, `hi` at the other. */
export interface PerTip { lo: number; hi: number }

/** One cricket: its junction, its ridge, the pitch of the rake from each tip, in degrees, and its piece. */
export interface CricketPiece { junction: Junction; ridge: CricketRidge; deg: PerTip; piece: Piece }

/** The name every cricket's piece carries, so a raw part of a cricket is told by its name (decision 34). */
export const CRICKET_LABEL = 'cricket';

/** Whether `part` is a raw part of a cricket. */
export const isCricketPart = (part: RawPart): boolean => part.name.includes(CRICKET_LABEL);

/** A line's coordinate fixed across it, moved `d` along its facing. */
const movedLine = (line: LineId, d: number): LineId => ({...line, at: line.at + facingOfLine(line) * d});

/** A plan point as a world point at height `z`. */
const worldPoint = (p: Pt, z: number): Vec3 => [p.x, p.y, z];

/** A plane's offset rounded to 1e-9 cm, and never a negative zero, so a rake that lies on a roof plane to round-off keys to that plane's id in `planeBook`, and its faces join the roof's. */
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

/** Where a ridge lies: the axis it runs along, its coordinate across it, and its tips along it. */
interface RidgeLine { axis: LineId['axis']; at: number; lo: number; hi: number }

/** The axis a ridge lies on and where; undefined where it lies on none (the app's walls all run along an axis, so a diagonal trough builds no cricket). */
function lineOfRidge(r: InverseRidge): RidgeLine | undefined {
  const [dx, dy] = [Math.abs(r.b[0] - r.a[0]), Math.abs(r.b[1] - r.a[1])];
  const axis: LineId['axis'] = dx >= dy ? 'y' : 'x';
  const {along, across} = axesOfLine(axis);
  if (Math.abs(r.b[across] - r.a[across]) > SHELL_TOLERANCE_CM) return undefined;
  return {axis, at: (r.a[across] + r.b[across]) / 2, lo: Math.min(r.a[along], r.b[along]), hi: Math.max(r.a[along], r.b[along])};
}

/** One ridge's reading: the storey that owns its cricket, and its junction. */
interface Reading { owner: number; junction: Junction }

/**
 * Decision 33: the ridge `r` of `shell`, read onto the storey plans `plans`. Its sides are roofs, falling toward it, and at most
 * vertical faces standing over it. Against a face the line faces away from the face, and the owner is the roof's storey; between two
 * roofs the line faces +x or +y with the roof behind it the back side, and the owner is the lower storey. Undefined, and no cricket, where a
 * side is neither a roof nor a vertical face, the ridge lies on no axis, or its vertical faces and its roofs do not face one way.
 */
function readRidge(shell: TroughShell, plans: readonly StoreyPlan[], r: InverseRidge): Reading | undefined {
  const faces = r.sides.map(s => shell.faces[s.face]);
  const roofs = faces.filter(f => sideOf(f) === 'roof'), verticals = faces.filter(f => sideOf(f) === 'face');
  if (!roofs.length || roofs.length + verticals.length < faces.length) return undefined;
  const ridge = lineOfRidge(r);
  if (!ridge) return undefined;
  const {axis, lo, hi} = ridge, {across} = axesOfLine(axis);
  const sign = verticals.length ? Math.sign(verticals[0].normal[across]) : 1;
  const stands = (f: ShellFace): number => f.normal[across] * sign;
  if (verticals.some(f => stands(f) < 0.5) || (verticals.length && roofs.some(f => stands(f) >= 0))) return undefined;
  const owner = Math.min(...roofs.map(f => f.tag.storey));
  const plan = plans.find(p => p.storey === owner);
  if (!plan) throw new Error(`${plans[0]?.label ?? 'a shell'}: the inverse ridge from (${r.a}) to (${r.b}) has a roof of storey ${owner}, which no plan holds`);
  // Against a face the line is the face's own plane, exact; the ridge's ends are the mesh's.
  const at = verticals.length ? verticals[0].offset / verticals[0].normal[across] : ridge.at;
  const line: LineId = {axis, at, n: `${sign > 0 ? '+' : '-'}${axis}` as InwardNormal};
  const back: JunctionBack = verticals.length ? {kind: 'face', faces: verticals.map(f => f.id)} : {kind: 'roof'};
  return {owner, junction: {line, lo, hi, z: (r.a[2] + r.b[2]) / 2 - plan.plate, back}};
}

/**
 * Decisions 26 and 33: the junctions storey `n` owns: the inverse ridges of the cricket-free `shell`, however short, read onto `plans`, every
 * storey's as cut and ended. A ridge `readRidge` refuses builds no cricket: the standard invariant names it.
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

/** The along-coordinates of the apexes of the Gable faces behind `j` that lie strictly inside its band, the highest first (decision 29). */
function apexesAlong(shell: TroughShell, j: Junction): number[] {
  if (j.back.kind === 'roof') return [];
  const {along} = axesOfLine(j.line.axis);
  const apexes = j.back.faces.map(id => shell.faces[id]).filter(f => f.tag.kind === 'Gable').map(f => highestOf(f.loops[0]));
  return apexes.filter(p => p[along] > j.lo && p[along] < j.hi).sort((p, q) => q[2] - p[2]).map(p => p[along]);
}

/** A ridge over `at` along the line (decisions 29 and 30): its height `z` under the lower of its two targets, and the walks the targets were read from. */
interface RidgeStand { at: number; z: number; back: CricketTarget; front: CricketTarget; backWalk: SurfaceWalk; frontWalk: SurfaceWalk }

const standAt = (shell: TroughShell, j: Junction, plate: number, at: number): RidgeStand => {
  const backWalk = walkOf(shell, j, plate, at, 'back'), frontWalk = walkOf(shell, j, plate, at, 'front');
  const back = targetOf(backWalk, plate), front = targetOf(frontWalk, plate);
  return {at, z: Math.min(back.z, front.z) - CRICKET_TOP_MARGIN_CM, back, front, backWalk, frontWalk};
};

/** Whether a rake of tangent `tan` is upright: its plane's normal stands under `CRICKET_UPRIGHT` from the horizontal. */
const isUprightRake = (tan: number): boolean => 1 / Math.hypot(1, tan) < CRICKET_UPRIGHT;

/**
 * Decision 29: the stand over the highest apex of a Gable face behind `j` that lies inside its band, where neither rake that ridge gives is upright
 * (BSA.D445); the stand over the band's middle where none does.
 */
function ridgeStand(shell: TroughShell, j: Junction, plate: number): RidgeStand {
  for (const at of apexesAlong(shell, j)) {
    const stand = standAt(shell, j, plate, at), {lo, hi} = rakeTans(j, stand.at, stand.z);
    if (!isUprightRake(lo) && !isUprightRake(hi)) return stand;
  }
  return standAt(shell, j, plate, (j.lo + j.hi) / 2);
}

/**
 * Decisions 29, 30 and 33: the ridge of junction `j`: over the apex of a Gable face behind the trough where that apex lies inside the band and gives no
 * upright rake, and over the band's middle otherwise, `CRICKET_TOP_MARGIN_CM` under the lower of the two sides' targets, and ended in closed form.
 * Undefined where the lower target stands no higher than the margin over the trough, or where an end is found nowhere (decision 32).
 */
export function cricketRidge(shell: TroughShell, j: Junction, plate: number): CricketRidge | undefined {
  const {at, z, back, front, backWalk, frontWalk} = ridgeStand(shell, j, plate);
  if (!(z > j.z)) return undefined;
  // Each end into a roof is where that side's walk first stands the clearance over the ridge (decision 19).
  const clear = plate + z + SHELL_TOLERANCE_CM;
  const backEnd = back.kind === 'face' ? CRICKET_EMBED_CM : walkReach(backWalk, clear);
  const frontEnd = walkReach(frontWalk, clear);
  return backEnd === undefined || frontEnd === undefined ? undefined : {at, z, back, front, backEnd, frontEnd};
}

/** The tangent of the rake from each tip: z = trough height - `CRICKET_SINK_CM` + tan x distance from the tip, reaching a ridge of height `z` over `at` along the line (decision 29). */
function rakeTans(j: Junction, at: number, z: number): PerTip {
  const rise = z - j.z + CRICKET_SINK_CM;
  return {lo: rise / (at - j.lo), hi: rise / (j.hi - at)};
}

/** The cricket's section's height over line `s` along the junction, world: the lower of its two rakes. */
const sectionAt = (j: Junction, plate: number, tans: PerTip, s: number): number =>
  plate + j.z - CRICKET_SINK_CM + Math.min(tans.lo * (s - j.lo), tans.hi * (j.hi - s));

/** The lines along a junction the end check reads: its two band ends, the ridge, every shell vertex inside the band, and the nine lines at tenths of it (decision 33); `sectionStandsOut` adds the lines `crossingLines` and `behindMarks` find. */
function checkLines(shell: TroughShell, j: Junction, at: number): number[] {
  const {along} = axesOfLine(j.line.axis);
  const vertices = shell.faces.flatMap(f => f.loops.flatMap(loop => loop.map(p => p[along]))).filter(s => s > j.lo + COORD_EPS && s < j.hi - COORD_EPS);
  const tenths = Array.from({length: 9}, (_, i) => j.lo + ((i + 1) * (j.hi - j.lo)) / 10);
  return [...new Set([j.lo + COORD_EPS, j.hi - COORD_EPS, at, ...vertices, ...tenths])];
}

/**
 * The lines along a junction where an edge of a shell face crosses the end line `depth` into `side` (BSA.D461, F1): the section less the surface is piecewise
 * linear along the end, and breaks at every such crossing, so the greatest height the section stands over the surface lies on a vertex, a band end or one
 * of these. A valley's crossing is the one a vertex or a tenth need not meet.
 */
function crossingLines(shell: TroughShell, j: Junction, side: WalkSide, depth: number): number[] {
  const {along, across} = axesOfLine(j.line.axis);
  const end = j.line.at + sideSign(j.line, side) * depth;
  return shell.faces.flatMap(f => crossingsOf(f, across, along, end)).filter(s => s > j.lo + COORD_EPS && s < j.hi - COORD_EPS);
}

/** The height a cricket's end keeps under the surface it stands in (decision 19), less the round-off of the plane arithmetic that placed the end there. */
const END_CLEARANCE_CM = SHELL_TOLERANCE_CM - 1e-6;

/**
 * The lines along a junction either side of every place the island's edge behind steps, where the back end's depth changes: the end line a section is read
 * against is one line within a stretch of constant depth (BSA.D463, T-F14), so each stretch is read at its own ends however short it is.
 */
function behindMarks(edges: readonly BehindEdge[], j: Junction): number[] {
  return edges.flatMap(({lo, hi}) => [lo, hi]).flatMap(s => [s - COORD_EPS, s + COORD_EPS]).filter(s => s > j.lo + COORD_EPS && s < j.hi - COORD_EPS);
}

/**
 * Decision 33's end check: whether the cricket's section stands out of its surroundings, on any line of `checkLines`, wherever a face edge crosses an end
 * (`crossingLines`) and, at the back end, either side of each step of the island's edge behind (`behindMarks`):
 * - at the front end, and at the back end where the back side is a roof: the surface there stands less than `END_CLEARANCE_CM` over the section, read by
 *   the same walk, which stops where the walk stops (`surfaceHeightAt`), and is followed past any peak. The back end on a line is where the piece stops there: at its
 *   made wall, `ridge.backEnd` behind the line, or where the island ends sooner (`behindAt`);
 * - where the back side is a face: the section stands over the top of the face the walk finds behind the trough on that line (a line with no face behind is
 *   no reading of a face's top).
 */
function sectionStandsOut(shell: TroughShell, j: Junction, plate: number, ridge: CricketRidge, edges: readonly BehindEdge[]): boolean {
  const tans = rakeTans(j, ridge.at, ridge.z);
  const section = (s: number): number => sectionAt(j, plate, tans, s);
  const lines = checkLines(shell, j, ridge.at);
  const outOfRoof = (side: WalkSide, depth: (s: number) => number, marks: readonly number[]): boolean => {
    const sampled = [...lines, ...marks];
    const crossings = [...new Set(sampled.map(depth))].flatMap(d => crossingLines(shell, j, side, d));
    return [...sampled, ...crossings].some(s => surfaceHeightAt(shell, j.line, s, plate + j.z, side, depth(s)) - section(s) < END_CLEARANCE_CM);
  };
  const overFace = (): boolean => lines.some(s => {
    const back = walkOf(shell, j, plate, s, 'back');
    return back.kind === 'face' && section(s) > back.z;
  });
  const backDepth = (s: number): number => Math.min(ridge.backEnd, behindAt(edges, s));
  return outOfRoof('front', () => ridge.frontEnd, []) || (ridge.back.kind === 'peak' ? outOfRoof('back', backDepth, behindMarks(edges, j)) : overFace());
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

/** One edge of a roof island that runs along `j`'s line, on it or behind it: the span of the line it covers, and how far behind the line it lies (0 where it is the line). */
interface BehindEdge { lo: number; hi: number; depth: number }

/** The edges of the island `comp` that run along `j`'s line and lie on it or behind it. */
function behindEdgesOf(comp: Comp, j: Junction): BehindEdge[] {
  const behind = -facingOfLine(j.line);
  return compLoops(comp).flatMap(loop => loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length];
    const [pa, qa, pc, qc] = [alongLine(j.line, p), alongLine(j.line, q), acrossLine(j.line, p), acrossLine(j.line, q)];
    if (Math.abs(pc - qc) > 1e-9) return [];
    const d = (pc - j.line.at) * behind;
    return d >= -SHELL_TOLERANCE_CM ? [{lo: Math.min(pa, qa), hi: Math.max(pa, qa), depth: Math.max(d, 0)}] : [];
  }));
}

/** How far behind the line, at `s` along it, the island ends: the nearest of its edges `edges` that span `s`. */
const behindAt = (edges: readonly BehindEdge[], s: number): number => Math.min(Infinity, ...edges.filter(e => s >= e.lo && s <= e.hi).map(e => e.depth));

/** The rakes' plane ids, keyed into the plan's Building: z = trough height - `CRICKET_SINK_CM` + tan x distance along the line from each tip. */
function rakesOf(plan: StoreyPlan, island: number, j: Junction, tans: PerTip): number[] {
  const book = planeBook(plan.building), alongX = j.line.axis === 'y';
  return [
    book.plane(island, alongX ? tans.lo : 0, alongX ? 0 : tans.lo, keyed(j.z - CRICKET_SINK_CM - tans.lo * j.lo), `cricket rake from ${j.lo} on ${j.line.axis} = ${j.line.at}`),
    book.plane(island, alongX ? -tans.hi : 0, alongX ? 0 : -tans.hi, keyed(j.z - CRICKET_SINK_CM + tans.hi * j.hi), `cricket rake from ${j.hi} on ${j.line.axis} = ${j.line.at}`),
  ];
}

/** The label every cricket's piece carries after the junction it stands on. */
const labelOf = (wall: Wall, j: Junction, deg: number): string => `${CRICKET_LABEL} [${j.lo},${j.hi}] of ${wallLabel(wall)} at ${deg}`;

/**
 * One cricket on junction `j` of `plan`, placed by construction from the cricket-free `shell`; undefined where it builds none (decision 32). Its back
 * face stands `ridge.backEnd` behind the line, and its `farDist` reaches the front end (decision 33). A back end never leaves the owner's roof
 * island, since the piece is trimmed to it, and the end check then reads the end where the piece stops. The rakes are keyed into
 * `plan.building`, which the caller owns.
 */
function cricketOn(plan: StoreyPlan, j: Junction, shell: TroughShell): CricketPiece | undefined {
  const placed = cricketRidge(shell, j, plan.plate);
  if (!placed) return undefined;
  const island = islandOf(plan, j), edges = behindEdgesOf(plan.building.comps[island], j);
  const backEnd = placed.back.kind === 'face' ? placed.backEnd : Math.min(placed.backEnd, behindAt(edges, placed.at));
  const ridge: CricketRidge = {...placed, backEnd};
  if (sectionStandsOut(shell, j, plan.plate, ridge, edges)) return undefined;
  const tans = rakeTans(j, ridge.at, ridge.z), deg: PerTip = {lo: degOfTan(tans.lo), hi: degOfTan(tans.hi)};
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

/** `plan` with a Building of its own, whose plane list `cricketPieces` may add the rakes to, so the plan given stays as it was. */
export const withOwnBuilding = (plan: StoreyPlan): StoreyPlan => ({...plan, building: {...plan.building, planes: [...plan.building.planes]}});

/** A cricket told by its storey and the place of its junction, which no rebuild of the plans changes (decision 32's backstop guard, BSA.D461). */
export const cricketKey = (storey: number, j: Junction): string => `${storey} ${j.line.axis} = ${j.line.at} [${j.lo}, ${j.hi}]`;

/**
 * Decision 36: `plans`, which hold no cricket, with the crickets of the junctions each storey owns on the cricket-free `shell`, less those of the
 * `refused` (`cricketKey`), which the backstop guard turned away (decision 32). A storey with no cricket is itself; a storey with some is a copy with
 * its own Building, which holds the crickets' planes.
 */
export function withCrickets(shell: TroughShell, plans: readonly StoreyPlan[], refused: ReadonlySet<string>): StoreyPlan[] {
  return plans.map(plan => {
    const junctions = storeyJunctions(shell, plans, plan.storey).filter(j => !refused.has(cricketKey(plan.storey, j)));
    const own = withOwnBuilding(plan);
    const crickets = cricketPieces(own, junctions, shell);
    return crickets.length ? {...own, crickets} : plan;
  });
}

/**
 * Decisions 28 and 76 (BSA.D425): both stubs of every cricket of `plans`, each from a tip along its junction for `CRICKET_SINK_CM` / tan(that tip's
 * pitch), or the junction's whole length where that is shorter: the level run the shell holds where the rake still stands under the trough's height.
 */
export function cricketStubs(plans: readonly StoreyPlan[]): Stub[] {
  return plans.flatMap(plan => cricketsOfPlan(plan).flatMap(({junction: j, deg}): Stub[] => {
    const reach = (pitch: number): number => Math.min(CRICKET_SINK_CM / tanDeg(pitch), j.hi - j.lo);
    const at = (s: number): Vec3 => worldPoint(onLineAt(j.line, s, 0), plan.plate + j.z);
    return [{a: at(j.lo), b: at(j.lo + reach(deg.lo))}, {a: at(j.hi), b: at(j.hi - reach(deg.hi))}];
  }));
}
