// Where a wedge ends (covered-storey roofs decisions 17 to 19, BSA.D388, BSA.D391), and the top-down pass that cuts every storey's
// roof parts and ends its wedges (decision 36).
//
// A wedge's section at each depth from its wall is read exactly (`wedge-host.ts`): the most it stands out of the host is the
// highest of a set of gaps, each linear in the depth between two events (`wedge-events.ts`), a depth at which the arrangement the
// section is read against changes. So the depths at which the wedge stands out are found as a union of intervals, never by sampling.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {StackAbove, decideByStorey, stackOf, storeysOver} from './cover.ts';
import {cricketPieces} from './cricket.ts';
import {cutIslandsOver, islandsOver} from './cut.ts';
import type {Wasm} from './manifold.ts';
import {Interval, runsOf} from './numbers.ts';
import {pieceFar} from './rise.ts';
import type {Piece} from './roof/algoB.ts';
import type {StoreyPlan} from './storey.ts';
import {eventDepths} from './wedge-events.ts';
import {OwnRoof, WedgeHost, endGaps, hostOf} from './wedge-host.ts';

/** A range of depths no wider than this is read once, at its middle: below any distance the shell resolves. */
const MIN_SPAN_CM = 1e-6;

/** The thinnest run of depths that counts as a run. */
const MIN_RUN_CM = 1e-9;

/** How far past the root of a gap a depth is taken as inside, so the gap there is inside by the clearance whatever the rounding. */
const ROOT_MARGIN_CM = 1e-6;

/** The most a gap may be for the section to lie inside the host: a clearance, `SHELL_TOLERANCE_CM` under the host's surface (decision 19, BSA.D396). */
const INSIDE_GAP_CM = -SHELL_TOLERANCE_CM;

/** A gap that changes by less than this per cm of depth is level. */
const LEVEL_SLOPE = 1e-12;

/** The most a gap may differ from the straight line through two readings of it at another depth of the interval. */
const LINEAR_SLACK_CM = 1e-6;

/** The depths at which a gap, the line through `v1` at depth `d1` and `v2` at `d2`, is inside (`INSIDE_GAP_CM`): a half-line, every depth or none. */
function insideRoot(v1: number, v2: number, d1: number, d2: number): Interval {
  const slope = (v2 - v1) / (d2 - d1);
  if (Math.abs(slope) <= LEVEL_SLOPE) return v1 > INSIDE_GAP_CM ? {lo: Infinity, hi: -Infinity} : {lo: -Infinity, hi: Infinity};
  const root = d1 + (INSIDE_GAP_CM - v1) / slope;
  return slope > 0 ? {lo: -Infinity, hi: root} : {lo: root, hi: Infinity};
}

/** The depths two runs share. */
const common = (p: Interval, q: Interval): Interval => ({lo: Math.max(p.lo, q.lo), hi: Math.min(p.hi, q.hi)});

/**
 * Where, as fractions of an interval, the net reads the gaps besides the two quarter points the line is made of (BSA.D416): the middle
 * of each quarter and the middle. A net: it shows a kink only where it reads, so a kink in an outer eighth passes it (BSA.D417); the
 * proof that the gaps are linear is the event set.
 */
const NET_FRACTIONS = [1 / 8, 3 / 8, 1 / 2, 5 / 8, 7 / 8];

/** Whether the gaps read at the net's depths over (`a`, `a + width`), and only there, lie on the straight lines through `g1` at a quarter and `g2` at three quarters of the way across. */
function linearAcross(host: WedgeHost, a: number, width: number, g1: readonly number[], g2: readonly number[]): boolean {
  return NET_FRACTIONS.every(q => {
    const gaps = endGaps(host, a + q * width);
    return g1.length === g2.length && g1.length === gaps.length
      && gaps.every((v, k) => Math.abs(v - (g1[k] + (g2[k] - g1[k]) * (2 * q - 0.5))) <= LINEAR_SLACK_CM);
  });
}

/** Where every gap of two readings, `g1` at `d1` and `g2` at `d2`, is inside (`INSIDE_GAP_CM`) as straight lines of the depth, within (`a`, `b`). */
function insideBetween(g1: readonly number[], g2: readonly number[], d1: number, d2: number, a: number, b: number): Interval[] {
  const {lo, hi} = g1.map((v1, k) => insideRoot(v1, g2[k], d1, d2)).reduce(common, {lo: a, hi: b});
  const start = lo > a ? lo + ROOT_MARGIN_CM : lo;
  return hi - start > MIN_RUN_CM ? [{lo: start, hi}] : [];
}

/** `runs` with each run that ends where the next begins made one. */
const joined = (runs: readonly Interval[]): Interval[] =>
  runsOf(runs, (p, q) => q.lo - p.hi <= MIN_RUN_CM).map(run => ({lo: run[0].lo, hi: run[run.length - 1].hi}));

/**
 * The depths within (`a`, `b`), an interval between two events, at which the section lies inside the host, as runs. The gaps are
 * linear there; where a reading says they are not (an event missed) the interval is halved. Exact to `MIN_SPAN_CM`.
 */
export function insideWithin(host: WedgeHost, a: number, b: number): Interval[] {
  const width = b - a, mid = (a + b) / 2;
  if (width <= MIN_SPAN_CM) return endGaps(host, mid).every(g => g <= INSIDE_GAP_CM) ? [{lo: a, hi: b}] : [];
  const d1 = a + width / 4, d2 = a + (3 * width) / 4;
  const g1 = endGaps(host, d1), g2 = endGaps(host, d2);
  if (linearAcross(host, a, width, g1, g2)) return insideBetween(g1, g2, d1, d2, a, b);
  return joined([...insideWithin(host, a, mid), ...insideWithin(host, mid, b)]);
}

/** The runs of depths within `events` at which the section lies inside the host, lowest first. */
const insideRuns = (host: WedgeHost, events: readonly number[]): Interval[] =>
  joined(events.slice(1).flatMap((hi, k) => insideWithin(host, events[k], hi)));

/** Whether the section stands out of the host at some depth from the first of `events` to the last, given the `runs` it lies inside it in. */
const standsOutBetween = (events: readonly number[], runs: readonly Interval[]): boolean =>
  runs.length !== 1 || runs[0].lo - events[0] > MIN_RUN_CM || events[events.length - 1] - runs[0].hi > MIN_RUN_CM;

/**
 * Decisions 17 to 19 (BSA.D388, BSA.D391, BSA.D396): the depth from its wall at which a wedge's whole cross-section first lies
 * inside its host, by the clearance, after it has first stood out of it. A wedge whose start is hidden has not yet stood out,
 * so it runs on. Undefined where the section stands out of the host from where it first does to the wedge's reach, or never
 * lies inside it by the clearance after standing out (a grazing or coplanar run is no burial); 0 where it stands out nowhere,
 * or is inside again within `SHELL_TOLERANCE_CM` of the wall, so the wedge builds no part. `above` is the storeys over `plan`,
 * lowest first and each as cut and ended; the host is the plan's own hip roof and every part of them.
 *
 * The depth returned is the first at which the section is inside, found exactly: every gap is linear between two events, so a
 * run of inside depths is found however narrow, down to `ROOT_MARGIN_CM`, four orders under the shell's tolerance. A narrower
 * run, and an interval between events no wider than `MIN_SPAN_CM`, are read once. Where the run begins at a step, within
 * `SHELL_TOLERANCE_CM` of an event depth (a post-step gap just above the clearance has its root a hair past the step, BSA.D404),
 * the end is `SHELL_TOLERANCE_CM` past where the run begins, if the section stays inside by the clearance that far, so the end
 * face lies inside the host and never coplanar with the step's wall.
 */
export function buryDepth(plan: StoreyPlan, piece: Piece, above: readonly StoreyPlan[], ownRoof: OwnRoof = 'hip'): number | undefined {
  const reach = pieceFar(plan.building, piece);
  if (!(reach > MIN_SPAN_CM)) return undefined;
  const host = hostOf(plan, piece, above, ownRoof);
  const events = eventDepths(host, reach);
  const runs = insideRuns(host, events);
  const burial = runs.find((run, k) => k > 0 || run.lo - events[0] > MIN_RUN_CM);
  if (!burial) return standsOutBetween(events, runs) ? undefined : 0;
  if (burial.lo <= SHELL_TOLERANCE_CM) return 0;
  const atStep = events.some(event => Math.abs(event - burial.lo) <= SHELL_TOLERANCE_CM) && burial.hi - burial.lo >= SHELL_TOLERANCE_CM;
  return atStep ? burial.lo + SHELL_TOLERANCE_CM : burial.lo;
}

/** The wedge `piece` of `plan` ended at its `buryDepth` below `above`: `farDist` the lesser of that depth and its own. A wedge of an island that builds no roof stands as it was. */
function ended(plan: StoreyPlan, above: readonly StoreyPlan[], piece: Piece, ownRoof: OwnRoof = 'hip'): Piece {
  if (plan.drops[piece.wall.comp] !== 'kept') return piece;
  const depth = buryDepth(plan, piece, above, ownRoof);
  return depth === undefined || depth >= piece.farDist ? piece : {...piece, farDist: depth};
}

/** `plan` with each wedge of its kept islands ended at its `buryDepth` below `above`. */
function withEnds(plan: StoreyPlan, above: readonly StoreyPlan[]): StoreyPlan {
  const end = (piece: Piece): Piece => ended(plan, above, piece);
  return {
    ...plan,
    roof: {...plan.roof, pieces: plan.roof.pieces.map(end)},
    ...(plan.rises ? {rises: plan.rises.map(rise => ({...rise, piece: end(rise.piece)}))} : {}),
  };
}

/**
 * `plan` with the crickets of its roof as cut (decisions 26 to 35 and 71 to 75), each ended at its `buryDepth` against `above` like any
 * wedge. The planes they add are keyed into a Building of their own, so the plan given stays as it was; a plan with no cricket is returned
 * itself. `lower` is the plans of the storeys below it, whose gables a cricket may protect.
 */
function withCrickets(plan: StoreyPlan, stack: StackAbove, above: readonly StoreyPlan[], lower: readonly StoreyPlan[]): StoreyPlan {
  const own: StoreyPlan = {...plan, building: {...plan.building, planes: [...plan.building.planes]}};
  const crickets = cricketPieces(own, stack, lower);
  return crickets.length ? {...own, crickets: crickets.map(c => ({...c, piece: ended(own, above, c.piece, 'roof')}))} : plan;
}

/**
 * Decision 36: every plan with its cuts, its wedges' ends and its crickets, from the top storey down, so every host and stack a storey
 * reads is final: each storey's upper islands are noted, and its cuts are read from its roof as solved (`cutIslandsOver`, over the unbroken stack of storeys
 * above it), then its wedges are ended against every storey over it, cut and ended, and its crickets are placed on its roof as cut and
 * ended in turn. A cricket against a gable reads the gable of a lower storey as claimed, before that storey's own cuts and ends (decision 73).
 */
export const withCutsAndEnds = (wasm: Wasm, plans: readonly StoreyPlan[]): StoreyPlan[] => decideByStorey(plans, 'down', (plan, decided) => {
  const stack = stackOf(plan, storeysOver(plan, decided));
  const cut: StoreyPlan = {...plan, cuts: cutIslandsOver(wasm, plan, stack), upper: islandsOver(plan, stack)};
  const above = [...decided].reverse();
  return withCrickets(withEnds(cut, above), stack, above, plans.filter(p => p.storey < plan.storey));
});
