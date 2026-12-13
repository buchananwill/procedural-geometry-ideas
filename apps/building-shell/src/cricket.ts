// Crickets (covered-storey roofs decisions 26 to 35 and 71 to 75, BSA.D380): where a storey's roof meets a wall standing out of it
// and falls toward that wall, one wedge stands on the junction so the water drains. A cricket is a `Piece`, built by `gablePiece`
// beside the storey's own pieces and rises but no part of `storeyPieces`: it promotes no line and makes no Gable zone (decision 34).
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {StackAbove, stackTopOver} from './cover.ts';
import {RoofLines, inCuts, islandsOver, roofLines} from './cut.ts';
import {RoofPatch, keptRoofHeight, keptRoofPlane, piecePatch, worldPlane} from './kept-roof.ts';
import {Interval, runsOf} from './numbers.ts';
import {stretchesAlong} from './profile.ts';
import {PlaneBook, inwardOf, madeWall, onLineAt, planeBook, storeyPieces, wallLineId} from './rise.ts';
import {InwardNormal, LineId, loopRuns, tanDeg} from './ring-forms.ts';
import type {Piece} from './roof/algoB.ts';
import {HeightPlane, Pt, Wall, dot, planeAt, sub, wallLabel} from './roof/model.ts';
import {WALL_LINE_EPS, alongX, bboxReach, farWall} from './roof/wall-line.ts';
import type {StoreyPlan} from './storey.ts';

/** A straight stretch where a storey's roof meets a wall standing out of it and falls toward that wall. */
export interface Junction {
  /** The protected wall's line, facing out of the wall into the roof. */
  line: LineId;
  /** The anchors, along the line. */
  lo: number;
  hi: number;
  /** The roof's height above the plate at each anchor. */
  loZ: number;
  hiZ: number;
  /** The protected wall's lowest top over [lo, hi], above the plate. */
  wallTop: number;
}

/** One upper bound on a cricket's pitch, in degrees; undefined where it does not bind. */
export type CricketBound = (plan: StoreyPlan, j: Junction) => number | undefined;
export const CRICKET_BOUND_NAMES = ['wallTop', 'sinkPitch', 'sinkRidge'] as const;
export type CricketBoundName = typeof CRICKET_BOUND_NAMES[number];

/** The ridge's clearance below the wall top (decision 30): measured. */
export const CRICKET_TOP_MARGIN_CM = 0.1;

/**
 * The back face's depth inside the protected wall (decision 33). Under `CUTTER_INSET_CM`, so a cricket's back face lies in the rim
 * a cut leaves, and never on the plane of the cutter's own side.
 */
export const CRICKET_EMBED_CM = 0.5;

/**
 * How far under the roof a cricket's rakes start at the anchors: ten times the shell's tolerance. At exactly the roof's height they graze it
 * along the band's ends, where the roof beside the junction is level along the wall: float32 slivers (`Unclassified` Edges on a roof face
 * and a rake a few tolerances apart, `NarrowUpperStorey` at 40 degrees; 140 of 520 sweep cases at one tolerance) and a section decision 19's
 * clearance never buries. Measured over the widened pitch sweep of the four roster fixtures with crickets, 3 tolerances is the least that
 * leaves no Unclassified Edge, Cheek or conflict, and 10 the least that adds no throw to the BridgeOverBlock family beyond its floor-ring
 * cases (BSA.D403's cutter-rim list and `BridgeOverBlock@40` to `@43`). A stub of this over the pitch's tangent is left of the junction.
 */
export const CRICKET_SINK_CM = 10 * SHELL_TOLERANCE_CM;

/** A roof plane falls toward a wall where its gradient into the roof exceeds this. */
const FALL_EPS = 1e-9;

/** Stretches of a line that meet within this are one. */
const ALONG_EPS = 1e-9;

/**
 * One cricket: its junction, its pitch and the bound that set it, and its piece. A cricket against a gable (decision 72) takes the
 * gable's own rakes, so no bound sets its pitch and `bound` is absent.
 */
export interface CricketPiece { junction: Junction; deg: number; bound?: CricketBoundName; piece: Piece }

const toDeg = (tan: number): number => (Math.atan(tan) * 180) / Math.PI;

/** The inward normal of a line's wall, flipped: a loop's own `n` points into the island, a junction's out of it. */
const OUT_OF_ISLAND: Readonly<Record<InwardNormal, InwardNormal>> = {'+x': '-x', '-x': '+x', '+y': '-y', '-y': '+y'};

/**
 * A plane's offset as `planeBook` keys it: to a nanometre, and never a negative zero, so a cricket whose rake lies exactly on a roof plane
 * (a cricket at the roof's own pitch, as `sinkPitch` makes it) takes that plane's id and its faces join the roof's, whatever the round-off
 * of the arithmetic that placed it.
 */
const keyed = (offset: number): number => Math.round(offset * 1e9) / 1e9 + 0;

/** Along a line: the unit vector of increasing coordinate. */
const alongDir = (line: LineId): Pt => (line.axis === 'y' ? {x: 1, y: 0} : {x: 0, y: 1});

/** A line's coordinate fixed across it, moved `d` along its facing. */
const movedLine = (line: LineId, d: number): LineId => {
  const n = inwardOf(line.n);
  return {...line, at: line.at + (line.axis === 'y' ? n.y : n.x) * d};
};

// ---- Reading the roof along a line ---------------------------------------------------------------------------------

/** One stretch of a line over which the roof is one plane: its ends along the line, that plane, and the roof's height above the plate at each end, read on the line itself. */
interface RoofStretch extends Interval { plane: number; loZ: number; hiZ: number }

/**
 * The roof stretches along `line` over `span`: cut where the line meets the roof's boundaries, so on its own line, and each stretch's
 * plane read at its middle `WALL_LINE_EPS` out of the line, where the kept roof stands and no cut has removed it.
 */
function roofStretches(plan: StoreyPlan, line: LineId, span: Interval, lines: RoofLines): RoofStretch[] {
  const o = onLineAt(line, span.lo, 0), dir = alongDir(line);
  return stretchesAlong(o, dir, span.hi - span.lo, lines.polys, lines.planes).flatMap((stretch): RoofStretch[] => {
    const outside = onLineAt(line, span.lo + (stretch.lo + stretch.hi) / 2, WALL_LINE_EPS);
    const hit = keptRoofPlane(plan, outside);
    if (!hit || inCuts(plan, outside)) return [];
    const plane = worldPlane(plan, hit.plane);
    const at = (t: number): number => planeAt(plane, onLineAt(line, span.lo + t, 0)) - plan.plate;
    return [{lo: span.lo + stretch.lo, hi: span.lo + stretch.hi, plane: hit.plane, loZ: at(stretch.lo), hiZ: at(stretch.hi)}];
  });
}

/** Whether the roof's plane on `stretch` falls toward a wall on its line: its downhill points into the wall, against the line's facing. */
function fallsToward(plan: StoreyPlan, line: LineId, stretch: RoofStretch): boolean {
  const out = inwardOf(line.n), pl = plan.building.planes[stretch.plane];
  return pl.gx * out.x + pl.gy * out.y > FALL_EPS;
}

/** The maximal runs of adjacent stretches. */
const adjoining = <TStretch extends RoofStretch>(stretches: readonly TStretch[]): TStretch[][] => runsOf(stretches, (p, q) => q.lo - p.hi <= ALONG_EPS);

/** A roof stretch with the height of the wall's top over it, above the plate. */
interface CoveredStretch extends RoofStretch { top: number }

/** The junction a run of adjacent stretches makes on `line`. */
const junctionOf = (line: LineId, run: readonly RoofStretch[], wallTop: number): Junction =>
  ({line, lo: run[0].lo, hi: run[run.length - 1].hi, loZ: run[0].loZ, hiZ: run[run.length - 1].hiZ, wallTop});

// ---- Junctions against a wall (decision 26) ---------------------------------------------------------------------------

/** The heights above storey n's plate at which the storeys over it end, as constant planes: where the roof meets the stack's top, a stretch ends. */
const stackLevels = (plan: StoreyPlan, stack: StackAbove): HeightPlane[] =>
  stack.plans.map((_, k): HeightPlane => ({gx: 0, gy: 0, c: stack.plateOf(k + 1) - plan.plate}));

/**
 * Decision 26: the junctions on `line`, a maximal straight stretch of an outline wall of an island of storey n + 1's plan, facing out
 * of the island. Along one, storey n's roof meets the wall below `stackTopAt` and falls toward it. The junction runs over every
 * adjacent stretch that does, so its anchors are the wall's end, the end of the roof, or where the roof stops falling toward the wall
 * (decision 28).
 */
function wallJunctions(plan: StoreyPlan, stack: StackAbove, lines: RoofLines, line: LineId, span: Interval): Junction[] {
  const stretches = roofStretches(plan, line, span, lines).flatMap((stretch): CoveredStretch[] => {
    const top = stackTopOver(stack, onLineAt(line, (stretch.lo + stretch.hi) / 2, 0)) - plan.plate;
    return fallsToward(plan, line, stretch) && (stretch.loZ + stretch.hiZ) / 2 < top - SHELL_TOLERANCE_CM ? [{...stretch, top}] : [];
  });
  return adjoining(stretches).map(run => junctionOf(line, run, Math.min(...run.map(s => s.top))));
}

/** Decision 26: every junction of storey n's roof with a wall of an island of storey n + 1's plan, island by island and loop by loop. */
export function storeyJunctions(plan: StoreyPlan, stack: StackAbove): Junction[] {
  const base = roofLines(plan, stack);
  const lines: RoofLines = {polys: base.polys, planes: [...base.planes, ...stackLevels(plan, stack)]};
  return islandsOver(plan, stack).flatMap(island => island.loops.flatMap(loop => loopRuns(loop)).flatMap(run =>
    wallJunctions(plan, stack, lines, {axis: run.axis, at: run.at, n: OUT_OF_ISLAND[run.n]}, run)));
}

// ---- Pitch bounds (decision 30) ---------------------------------------------------------------------------------------

/**
 * The steepest tangent of a cricket on `j` whose whole back face, ridge included, stands no higher than `top` above the plate, its rakes
 * starting at the anchors (the planes themselves start `CRICKET_SINK_CM` under them, so the ridge stands that much lower). The back face is the lowest of the two rakes over the band, and its highest is the least of the rakes' crossing and each rake at the far
 * anchor, each rising with the tangent: so it stands within `top` up to the greatest tangent of any of the three.
 */
function tanForTop(j: Junction, top: number): number {
  const length = j.hi - j.lo;
  return Math.max((2 * top - j.loZ - j.hiZ) / length, (top - j.loZ) / length, (top - j.hiZ) / length);
}

/** The pitch, in degrees, of the steepest cricket on `j` that stands no higher than `top` above the plate. */
const degForTop = (j: Junction, top: number): number => toDeg(tanForTop(j, top));

/** Decision 30, `wallTop`: the whole back face, ridge included, stays `CRICKET_TOP_MARGIN_CM` below `stackTopAt`. */
const wallTopBound: CricketBound = (_plan, j) => degForTop(j, j.wallTop - CRICKET_TOP_MARGIN_CM);

/**
 * The planes of the roof faces a junction's cricket sinks into (decision 30): the faces along the junction, which fall toward its wall, and
 * the face standing beside each anchor, which the cricket's flank sinks into: a flank steeper than it would stand out of it to the far wall.
 */
function sunkPlanes(plan: StoreyPlan, j: Junction): number[] {
  const lines = roofLines(plan, {plans: [], plateOf: () => plan.plate});
  const along = roofStretches(plan, j.line, j, lines).filter(s => fallsToward(plan, j.line, s)).map(s => s.plane);
  const beside = [j.lo - 2 * WALL_LINE_EPS, j.hi + 2 * WALL_LINE_EPS].flatMap(s => keptRoofPlane(plan, onLineAt(j.line, s, WALL_LINE_EPS))?.plane ?? []);
  return [...new Set([...along, ...beside])];
}

/** Decision 30, `sinkPitch`: no steeper than the lowest pitch among the roof faces it sinks into. */
const sinkPitchBound: CricketBound = (plan, j) =>
  Math.min(...sunkPlanes(plan, j).map(id => toDeg(Math.hypot(plan.building.planes[id].gx, plan.building.planes[id].gy))));

/** How the roof's section across a junction's band is sampled for its peak: depths from the wall to its reach, and points across the band. */
const PEAK_DEPTHS = 64;
const PEAK_ACROSS = 33;

/** How far a wall's roof island reaches out of `wall`'s line over `[lo, hi]`: to the wall facing back, else the island's box. */
function reachFrom(plan: StoreyPlan, wall: Wall, span: Interval): number {
  const far = farWall(plan.building.comps[wall.comp], wall, span.lo, span.hi);
  return Math.min(far ? dot(sub(far.a, wall.a), wall.n) : Infinity, bboxReach(plan.building, wall));
}

/** The roof island the roof of junction `j` stands in. */
function islandOfJunction(plan: StoreyPlan, j: Junction): number {
  const hit = keptRoofPlane(plan, onLineAt(j.line, (j.lo + j.hi) / 2, WALL_LINE_EPS));
  if (!hit) throw new Error(`${plan.label} storey ${plan.storey}: no roof stands at the junction on ${j.line.axis} = ${j.line.at} [${j.lo}, ${j.hi}]`);
  return hit.island;
}

/** The steepest tangent `burialTan` tries, and the bisection's steps. */
const STEEPEST_TAN = 20;
const BISECTION_STEPS = 40;

/**
 * The steepest tangent at which a cricket on `j` is buried, found by bisection on the roof sampled across its band at depths out from its
 * wall (`PEAK_DEPTHS` by `PEAK_ACROSS`): the least that is buried at some depth, where its section stands under the roof there, by decision 19's clearance,
 * at every point across. Buried is monotone in the pitch. Undefined where the roof stands across the band at no depth, or buries not even a flat cricket.
 */
function burialTan(plan: StoreyPlan, j: Junction): number | undefined {
  const reach = reachFrom(plan, madeWall(j.line, islandOfJunction(plan, j), j, 0), j);
  const across = Array.from({length: PEAK_ACROSS}, (_, i) => j.lo + ((j.hi - j.lo) * i) / (PEAK_ACROSS - 1));
  const roofs = Array.from({length: PEAK_DEPTHS}, (_, k) => across.map(s => keptRoofHeight(plan, onLineAt(j.line, s, (reach * (k + 1)) / PEAK_DEPTHS))))
    .filter(heights => heights.every(h => h !== undefined)).map(heights => heights.map(h => (h ?? Infinity) - plan.plate));
  const top = (t: number, s: number): number => Math.min(j.loZ - CRICKET_SINK_CM + t * (s - j.lo), j.hiZ - CRICKET_SINK_CM + t * (j.hi - s));
  const buried = (t: number): boolean => roofs.some(heights => heights.every((h, i) => h - top(t, across[i]) >= SHELL_TOLERANCE_CM));
  if (!buried(0)) return undefined;
  let [low, high] = [0, STEEPEST_TAN];
  if (buried(high)) return high;
  for (let step = 0; step < BISECTION_STEPS; step++) {
    const mid = (low + high) / 2;
    if (buried(mid)) low = mid; else high = mid;
  }
  return low;
}

/** Decision 30, `sinkRidge`: the ridge no higher than the roof surface it sinks into stands across its band, so that the cricket is buried in it. */
const sinkRidgeBound: CricketBound = (plan, j) => {
  const tan = burialTan(plan, j);
  return tan === undefined ? undefined : toDeg(tan);
};

/** Decision 30 and 35: each bound of a cricket's pitch by name, one grammar entry each in the port. */
export const CRICKET_BOUNDS: Readonly<Record<CricketBoundName, CricketBound>> = {wallTop: wallTopBound, sinkPitch: sinkPitchBound, sinkRidge: sinkRidgeBound};

/** The bound that sets a junction's pitch, the least of `CRICKET_BOUNDS`, the first by `CRICKET_BOUND_NAMES` among equals; none where no bound binds. */
function pitchOf(plan: StoreyPlan, j: Junction): {deg: number; bound: CricketBoundName} | undefined {
  let best: {deg: number; bound: CricketBoundName} | undefined;
  for (const bound of CRICKET_BOUND_NAMES) {
    const deg = CRICKET_BOUNDS[bound](plan, j);
    if (deg !== undefined && (!best || deg < best.deg)) best = {deg, bound};
  }
  return best;
}

// ---- The piece (decision 33) --------------------------------------------------------------------------------------------

/** The label every cricket's piece carries after the junction it protects. */
const labelOf = (wall: Wall, j: Junction, deg: number): string => `cricket [${j.lo},${j.hi}] of ${wallLabel(wall)} at ${deg}`;

/** The wall a cricket on `j` stands on: made on the junction's line moved `embed` into the protected wall, in the roof island `j`'s roof is in. */
const cricketWall = (plan: StoreyPlan, j: Junction, deg: number, embed: number): Wall =>
  madeWall(movedLine(j.line, -embed), islandOfJunction(plan, j), j, deg);

/** How deep a cricket's back face lies inside the wall it protects: from its piece's wall to its junction's line, over its band. */
export const embedOf = (cricket: CricketPiece): number => {
  const {piece: {wall}, junction: j} = cricket;
  return dot(sub(onLineAt(j.line, j.lo, 0), wall.a), wall.n);
};

/** Decision 33: the cricket on `j` at `deg`, its rakes the planes z = anchor height + tan(pitch) x distance along the line from that anchor, keyed into `book`'s Building. */
function wallCricket(plan: StoreyPlan, book: PlaneBook, j: Junction, deg: number): Piece {
  const wall = cricketWall(plan, j, deg, CRICKET_EMBED_CM);
  const t = tanDeg(deg), x = alongX(wall);
  const rakeLo = book.plane(wall.comp, x ? t : 0, x ? 0 : t, keyed(j.loZ - CRICKET_SINK_CM - t * j.lo), `cricket rake from ${j.lo} on ${wallLabel(wall)}`);
  const rakeHi = book.plane(wall.comp, x ? -t : 0, x ? 0 : -t, keyed(j.hiZ - CRICKET_SINK_CM + t * j.hi), `cricket rake from ${j.hi} on ${wallLabel(wall)}`);
  const far = farWall(plan.building.comps[wall.comp], wall, j.lo, j.hi);
  return {wall, bandLo: j.lo, bandHi: j.hi, farDist: far ? dot(sub(far.a, wall.a), wall.n) : Infinity, planes: [rakeLo, rakeHi], label: labelOf(wall, j, deg)};
}

/** Decisions 27 and 32: one cricket on each junction, none where its bounds allow no positive pitch. */
function wallCrickets(plan: StoreyPlan, book: PlaneBook, stack: StackAbove): CricketPiece[] {
  return storeyJunctions(plan, stack).flatMap((junction): CricketPiece[] => {
    const pitch = pitchOf(plan, junction);
    return pitch && pitch.deg > 0 ? [{junction, ...pitch, piece: wallCricket(plan, book, junction, pitch.deg)}] : [];
  });
}

/**
 * Decisions 26 to 35 and 71 to 75: every cricket of storey `plan`, not yet ended (`buryDepth`'s is the caller's). The planes they add
 * are keyed into `plan.building`, which the caller owns. `stack` is the storeys over `plan`, and `lower` the plans of the storeys
 * below it, as claimed (decision 73).
 */
export function cricketPieces(plan: StoreyPlan, stack: StackAbove, lower: readonly StoreyPlan[]): CricketPiece[] {
  const book = planeBook(plan.building);
  return [...wallCrickets(plan, book, stack), ...gableCrickets(plan, book, stack, lower)];
}

// ---- Crickets against a gable (decisions 71 to 75) ----------------------------------------------------------------------

/** A lower storey's gable face standing above `plan`'s roof where that roof falls toward it: the junction, and the gable's piece and storey. */
interface GableFace { junction: Junction; lower: StoreyPlan; piece: Piece }

/** The line a gable piece's face stands on, facing out of its building (into the roof beside it). */
const faceLine = (piece: Piece): LineId => {
  const line = wallLineId(piece.wall);
  return {...line, n: OUT_OF_ISLAND[line.n]};
};

/** A plane of a lower storey as a height over the plan above storey n's plate. */
const planeFor = (plan: StoreyPlan, lower: StoreyPlan, id: number): HeightPlane => {
  const world = worldPlane(lower, id);
  return {...world, c: world.c - plan.plate};
};

/** The lowest of a gable piece's planes at `p`, above `plan`'s plate: where its face tops out. */
const faceTop = (plan: StoreyPlan, lower: StoreyPlan, piece: Piece, p: Pt): number => Math.min(...piece.planes.map(id => planeAt(planeFor(plan, lower, id), p)));

/**
 * Decision 71: where storey `plan`'s roof meets a gable face of `lower`, which stands above the roof, the roof falling toward the
 * face. The anchors are where the gable face emerges from the roof (decision 72), read from the gable as claimed (decision 73).
 */
function gableFaces(plan: StoreyPlan, lines: RoofLines, lower: StoreyPlan, piece: Piece): GableFace[] {
  const line = faceLine(piece), span: Interval = {lo: piece.bandLo, hi: piece.bandHi};
  const own: RoofLines = {polys: lines.polys, planes: [...lines.planes, ...piece.planes.map(id => planeFor(plan, lower, id))]};
  const stretches = roofStretches(plan, line, span, own).filter(s => {
    const mid = onLineAt(line, (s.lo + s.hi) / 2, 0);
    return fallsToward(plan, line, s) && faceTop(plan, lower, piece, mid) > (s.loZ + s.hiZ) / 2 + SHELL_TOLERANCE_CM;
  });
  const top = (s: number): number => faceTop(plan, lower, piece, onLineAt(line, s, 0));
  return adjoining(stretches).map(run => ({
    junction: junctionOf(line, run, Math.min(top(run[0].lo), top(run[run.length - 1].hi))), lower, piece,
  }));
}

/** Every gable face of the lower storeys that `plan`'s roof meets, the gable pieces of each kept island as claimed. */
function gableJunctions(plan: StoreyPlan, stack: StackAbove, lower: readonly StoreyPlan[]): GableFace[] {
  const lines = roofLines(plan, stack);
  return lower.flatMap(low => storeyPieces(low).filter(p => low.drops[p.wall.comp] === 'kept').flatMap(p => gableFaces(plan, lines, low, p)));
}

/**
 * The gable's two rakes: its planes that rise along the line and that fall along it, the first of each (a piece lists its rakes
 * first), and the tangent of the shallower. Undefined where the piece has not both.
 */
function rakesOf(face: GableFace): {up: number; down: number; tan: number} | undefined {
  const along = (id: number): number => { const pl = face.lower.building.planes[id]; return face.junction.line.axis === 'y' ? pl.gx : pl.gy; };
  const up = face.piece.planes.find(id => along(id) > FALL_EPS), down = face.piece.planes.find(id => along(id) < -FALL_EPS);
  if (up === undefined || down === undefined) return undefined;
  const slope = (id: number): number => Math.hypot(face.lower.building.planes[id].gx, face.lower.building.planes[id].gy);
  return {up, down, tan: Math.min(slope(up), slope(down))};
}

/**
 * Decision 72: the cricket against a gable, its back face on the gable's own face, no embed. Its rakes are the gable's own planes, and its end plane rises from the wall facing back
 * across its band at the pitch of the shallower rake, from the height of the gable's storey plate, so the cricket is the gable's roof
 * running on over the roof it stands on.
 */
function gableCricket(plan: StoreyPlan, book: PlaneBook, face: GableFace): CricketPiece | undefined {
  const rakes = rakesOf(face);
  if (!rakes) return undefined;
  const j = face.junction, out = inwardOf(j.line.n);
  const deg = toDeg(rakes.tan);
  const wall = cricketWall(plan, j, deg, 0);
  const far = farWall(plan.building.comps[wall.comp], wall, j.lo, j.hi);
  const reach = reachFrom(plan, wall, j);
  const base = face.lower.plate - plan.plate;
  const origin = onLineAt(j.line, 0, 0);
  const end = book.plane(wall.comp, -rakes.tan * out.x, -rakes.tan * out.y, keyed(base + rakes.tan * (reach + out.x * origin.x + out.y * origin.y)), `cricket end from ${wallLabel(wall)}`);
  const lift = (id: number): number => {
    const pl = planeFor(plan, face.lower, id);
    return book.plane(wall.comp, pl.gx, pl.gy, keyed(pl.c), `cricket rake ${wallLabel(wall)}`);
  };
  const piece: Piece = {wall, bandLo: j.lo, bandHi: j.hi, farDist: far ? dot(sub(far.a, wall.a), wall.n) : Infinity, planes: [lift(rakes.up), lift(rakes.down), end], label: labelOf(wall, j, deg)};
  return {junction: j, deg, piece};
}

function gableCrickets(plan: StoreyPlan, book: PlaneBook, stack: StackAbove, lower: readonly StoreyPlan[]): CricketPiece[] {
  return gableJunctions(plan, stack, lower).flatMap(face => gableCricket(plan, book, face) ?? []);
}

/** Decision 73: whether `cricket` protects the gable `piece`, a wedge of a lower storey: it stands on that gable's face, facing it. */
export function protectsGable(cricket: CricketPiece, piece: Piece): boolean {
  if (cricket.bound !== undefined) return false;
  const face = faceLine(piece), line = cricket.junction.line;
  return face.axis === line.axis && face.at === line.at && face.n === line.n
    && Math.min(piece.bandHi, cricket.junction.hi) - Math.max(piece.bandLo, cricket.junction.lo) > ALONG_EPS;
}

/** Every cricket of `plan` as a patch of the roof a wedge below it is buried in, but those that protect `except` (decision 73). */
export const cricketPatches = (plan: StoreyPlan, except: Piece): RoofPatch[] =>
  (plan.crickets ?? []).filter(c => !protectsGable(c, except)).map(c => piecePatch(plan, c.piece.wall.comp, c.piece));
