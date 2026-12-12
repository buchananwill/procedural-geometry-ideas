import type {CrossSection, FillRule} from 'manifold-3d';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {ShellFixture, StoreyRing, rectWithinUnion, storeyRects, storeyRings, storeysOf, topStorey} from './fixture.ts';
import {Keep, Wasm, toVec2, withSections} from './manifold.ts';
import {runsOf, sortedUnique} from './numbers.ts';
import {LineStretch, stretchesAlong} from './profile.ts';
import {BandClip, FacePoly, alongLine, builtSurface, inwardOf, insideIsland, onLineAt, pieceRect, storeyPieces} from './rise.ts';
import {GableRise, LineId, ringLoops, tanDeg} from './ring-forms.ts';
import type {Piece} from './roof/algoB.ts';
import {Building, Plane, Pt, Wall, add, buildFromLoops, ccwLoop, compLoops, mul, planeAt, sub} from './roof/model.ts';
import {WALL_LINE_EPS, endWallAt} from './roof/wall-line.ts';
import type {PlateIslandRef} from './shell.ts';
import type {StoreyPlan} from './storey.ts';

/** One island of a storey's plan. */
export interface PlanIsland extends PlateIslandRef {
  loops: Pt[][];    // its outer loop (CCW), then its holes
}

/** The islands of a plan's roof Building, in `StoreyPlan.building` order. */
export const planIslands = (plan: StoreyPlan): PlanIsland[] =>
  plan.building.comps.map((comp, island): PlanIsland => ({storey: plan.storey, island, loops: compLoops(comp)}));

/**
 * Storey n's plan (decisions 3 and 7): the union outline of every Ring standing on it, a Building with no island where
 * none does. It is the plan a wall top is read against and the plan of `StoreyPlan.wallBuilding`.
 */
export const planOutline = (f: ShellFixture, n: number): Building => buildFromLoops(ringLoops(storeyRings(f, n)), []);

/** Storey n's Rings that end on it, split by whether storey n + 1's plan wholly holds each one's rectangle. */
export interface EndingRings { plate: StoreyRing[]; held: StoreyRing[] }

/** The Rings whose top storey is n, split by whether storey n + 1's plan wholly holds each Ring's rectangle (`rectWithinUnion`, the test `internalRings` applies to a Ring on one storey). */
function endingOn(f: ShellFixture, n: number): EndingRings {
  const above = storeyRects(f, n + 1);
  const split: EndingRings = {plate: [], held: []};
  for (const ring of storeyRings(f, n).filter(({ring: r}) => topStorey(r) === n)) split[rectWithinUnion(ring.ring.rect, above) ? 'held' : 'plate'].push(ring);
  return split;
}

/** Storey n's plate Rings: those whose top storey is n, less any whose rectangle storey n + 1's plan wholly holds. */
export const plateRings = (f: ShellFixture, n: number): StoreyRing[] => endingOn(f, n).plate;

/**
 * The Rings whose top storey is n that storey n + 1's plan wholly holds: no plate Ring of any storey, so no roof reads their
 * authored sides, which are checked all the same (`checkedRings`) so a refusal does not vanish because a Ring is covered.
 */
export const heldRings = (f: ShellFixture, n: number): StoreyRing[] => endingOn(f, n).held;

// ---- Where a wedge starts (decisions 13 and 14) --------------------------------------------------------------------

/** How a roof wall's top stands against storey n + 1 at plan point `p` on the wall. */
export type WallTopCover = 'exposed' | 'covered' | 'abutted';

/** Decision 13: the plan `above` read `WALL_LINE_EPS` inside and outside a wall at `p` whose inward normal is `inward`. */
function coverAt(above: Building, p: Pt, inward: Pt): WallTopCover {
  if (above.inside(add(p, mul(inward, WALL_LINE_EPS)))) return 'covered';
  return above.inside(sub(p, mul(inward, WALL_LINE_EPS))) ? 'abutted' : 'exposed';
}

/**
 * Decision 13: storey n + 1's plan, read `WALL_LINE_EPS` either side of the wall `w` at `p`. `'covered'` where it holds the
 * point just inside the wall; `'abutted'` where it holds only the point just outside; `'exposed'` where it holds neither.
 */
export function wallTopCover(f: ShellFixture, n: number, w: Wall, p: Pt): WallTopCover {
  return coverAt(planOutline(f, n + 1), p, w.n);
}

/** The plans of storeys n + 1 and every storey above it, lowest first, each read once. */
const plansAbove = (f: ShellFixture, n: number): Building[] =>
  Array.from({length: Math.max(n + 1, ...storeysOf(f)) - n}, (_, k) => planOutline(f, n + 1 + k));

/** The plate of the storey `k` above storey n: storey n's own at 0. */
export type PlateOver = (k: number) => number;

/** What stands over storey n: the plan of each storey above it, lowest first, and the plate of each level of that stack. */
export interface StackAbove { plans: readonly Building[]; plateOf: PlateOver }

/** The stack over storey `n` of a fixture, every storey `f.storeyHeight` tall. */
const stackOfFixture = (f: ShellFixture, n: number): StackAbove => ({plans: plansAbove(f, n), plateOf: k => (n + 1 + k) * f.storeyHeight});

/**
 * Decision 21 over a stack: the world height at which the stack of storeys above storey n stops standing at plan point `p`:
 * the plate of the highest storey m above n such that the plans of storeys n + 1 to m each hold `p` (outline included,
 * holes' interiors not); storey n's own plate where storey n + 1's plan does not hold it.
 */
function stackTopOver({plans, plateOf}: StackAbove, p: Pt): number {
  const stood = plans.findIndex(plan => !plan.comps.some(comp => insideIsland(comp, p, true)));
  return plateOf(stood < 0 ? plans.length : stood);
}

/** Decision 21: the world height at which the stack of storeys above storey `n` stops standing at plan point `p`, read from the storey plans (`stackTopOver`). */
export const stackTopAt = (f: ShellFixture, n: number, p: Pt): number => stackTopOver(stackOfFixture(f, n), p);

/**
 * The storeys over `plan` among `plans`, lowest first: storey n + 1, n + 2 and on, as far as every one is there. A storey
 * absent from `plans` ends the stack, as a storey with no Ring does.
 */
export function storeysOver(plan: StoreyPlan, plans: readonly StoreyPlan[]): StoreyPlan[] {
  const above: StoreyPlan[] = [];
  let next = plans.find(p => p.storey === plan.storey + 1);
  while (next) {
    above.push(next);
    const storey: number = next.storey + 1;
    next = plans.find(p => p.storey === storey);
  }
  return above;
}

/** The stack over `plan`, read from the storey plans above it (`storeysOver`): each storey's wall outline and plate. */
export const stackOf = (plan: StoreyPlan, above: readonly StoreyPlan[]): StackAbove =>
  ({plans: above.map(up => up.wallBuilding), plateOf: k => (k === 0 ? plan.plate : above[k - 1].plate)});

/** A claimed band's gable, claimed whole: its ends and the tan of the rake that rises from each (decision 14). */
interface BandProfile { lo: number; hi: number; tanLo: number; tanHi: number }

/**
 * The profile of `band` on `line` over the plan `b`: each rake rises at the pitch of the end wall at a convex corner of
 * `b`, and at the band's own pitch elsewhere (as at a reflex corner).
 */
function profileOf(b: Building, line: LineId, band: GableRise): BandProfile {
  const tanAt = (s: number, intoLine: 1 | -1): number => endWallAt(b.walls, line.axis === 'y', s, onLineAt(line, s, WALL_LINE_EPS), intoLine)?.tan ?? tanDeg(band.deg);
  return {lo: band.lo, hi: band.hi, tanLo: tanAt(band.lo, 1), tanHi: tanAt(band.hi, -1)};
}

/** How high the gable stands over the plate at its highest over `[a, c]`: at an end of the stretch or at the apex where the rakes meet. */
function highestOver({lo, hi, tanLo, tanHi}: BandProfile, a: number, c: number): number {
  const height = (s: number): number => Math.min(tanLo * (s - lo), tanHi * (hi - s));
  const apex = (tanHi * hi + tanLo * lo) / (tanLo + tanHi);
  return Math.max(height(a), height(c), apex > a && apex < c ? height(apex) : 0);
}

/** A stretch of a claimed band between two corners of the plans above, and whether storey n + 1's plan stands over its wall top. */
interface Stretch { lo: number; hi: number; covered: boolean }

/** What clipping the claimed bands of one line reads: the stack over storey n, the Building the storey's walls make, and the corners of every plan above along the line. */
interface LineClip { stack: StackAbove; line: LineId; b: Building; corners: number[] }

/**
 * Decision 14, the stretch `s` of a band whose gable is `profile`, claimed whole: whether it stands no higher above the
 * plate of storey n than `stackTopAt` allows at every point of the stretch.
 */
function stretchFits(c: LineClip, profile: BandProfile, s: Stretch): boolean {
  const stack = stackTopOver(c.stack, onLineAt(c.line, (s.lo + s.hi) / 2, 0));
  return c.stack.plateOf(0) + highestOver(profile, s.lo, s.hi) <= stack + SHELL_TOLERANCE_CM;
}

/**
 * One claimed band cut to the stretches of its line that start a gable, each stretch a band with the band's settings
 * (decision 14). The corners of every plan above cut the band; a stretch where storey n + 1's plan is not over the wall top
 * is kept; a maximal run of covered stretches is kept where each of its pieces fits under the stack (`stretchFits`) and
 * clipped whole otherwise, all or nothing per covered stretch. Stretches that touch are one band, so a band nothing covers
 * comes back whole.
 */
function clippedBand(c: LineClip, band: GableRise): GableRise[] {
  const inward = inwardOf(c.line.n);
  const profile = profileOf(c.b, c.line, band);
  const stops = sortedUnique([band.lo, band.hi, ...c.corners.filter(s => s > band.lo && s < band.hi)]);
  const stretches = stops.slice(1).map((hi, k): Stretch => {
    const lo = stops[k];
    return {lo, hi, covered: coverAt(c.stack.plans[0], onLineAt(c.line, (lo + hi) / 2, 0), inward) === 'covered'};
  });
  const kept = runsOf(stretches, (p, q) => p.covered === q.covered)
    .filter(run => !run[0].covered || run.every(s => stretchFits(c, profile, s))).flat();
  return runsOf(kept, (p, q) => p.hi === q.lo).map(run => ({...band, lo: run[0].lo, hi: run[run.length - 1].hi}));
}

/**
 * Decision 14: every claimed band of storey n clipped, so a covered stretch of wall top starts no gable that would rise
 * through the storey covering it. A storey with no storey above clips nothing.
 */
export function coverClip(f: ShellFixture, n: number): BandClip {
  const stack = stackOfFixture(f, n);
  const cornerPoints = stack.plans.flatMap(plan => plan.comps.flatMap(compLoops).flat());
  return (line, bands, b) => {
    const clip: LineClip = {stack, line, b, corners: cornerPoints.map(p => alongLine(line, p))};
    return bands.flatMap(band => clippedBand(clip, band));
  };
}

// ---- The kept roof ---------------------------------------------------------------------------------------------------

/** What the roof solve and the rises built over one island of a storey, as decision 10 reads it: its skeleton faces and its gable pieces, a rise's included. */
export interface IslandRoof { faces: FacePoly[]; pieces: Piece[] }

/** Island `island` of `plan`'s roof, before any cut or ending: every face built and none replaced. */
const islandRoof = (plan: StoreyPlan, island: number): IslandRoof => ({
  faces: plan.roof.faces.filter(f => f.wall.comp === island).map((f): FacePoly => ({plane: f.wall.plane, poly: f.poly, built: true, replaced: false})),
  pieces: storeyPieces(plan).filter(p => p.wall.comp === island),
});

/**
 * One planar stretch of a storey's roof as solved (decision 10): over the convex plan polygon `poly` of island `comp` the
 * roof stands at the lowest of `planes`. A hip face is one plane over its skeleton face; a gable piece, a rise's included,
 * is the lowest of its planes over its band's rectangle, and the roof stands at the higher of the hip face and the pieces
 * over it.
 */
export interface RoofPatch { comp: number; poly: Pt[]; planes: number[] }

/** The indices of `plan`'s islands whose roof is kept. */
const keptIslands = (plan: StoreyPlan): number[] => plan.building.comps.flatMap((_, island) => (plan.drops[island] === 'kept' ? [island] : []));

/** The hip faces of `plan`'s kept islands as patches, from `islandRoof`: the roof solve's skeleton alone. */
export const hipPatches = (plan: StoreyPlan): RoofPatch[] => keptIslands(plan).flatMap(island =>
  islandRoof(plan, island).faces.map((f): RoofPatch => ({comp: island, poly: ccwLoop(f.poly), planes: [f.plane]})));

/** The gable pieces of `plan`'s kept islands as patches, a rise's included, each over its region as its far distance sets it. */
const piecePatches = (plan: StoreyPlan): RoofPatch[] => keptIslands(plan).flatMap(island =>
  islandRoof(plan, island).pieces.map((p): RoofPatch => ({comp: island, poly: ccwLoop(pieceRect(plan.building, p)), planes: p.planes})));

/** The patches of `plan`'s kept islands: their hip faces, then their pieces; the lists `keptRoofHeight` reads. */
export const roofPatches = (plan: StoreyPlan): RoofPatch[] => [...hipPatches(plan), ...piecePatches(plan)];

/**
 * The world height of storey `plan`'s kept roof as solved at plan point `p`: the hip roof raised by its algorithm B gable
 * pieces and rises, before any cut or ending (decision 10: a plan `withCutsAndEnds` has ended reads its shortened pieces), read by
 * `builtSurface` over `islandRoof`. Only the islands whose
 * roof is kept (`plan.drops`) stand. Undefined where `p` is off every kept island's hip roof. The surface U2's cut
 * condition reads too, and the surface `roofAbove` reads as regions.
 */
export function keptRoofHeight(plan: StoreyPlan, p: Pt): number | undefined {
  for (const [island, comp] of plan.building.comps.entries()) {
    if (plan.drops[island] !== 'kept') continue;
    const {faces, pieces} = islandRoof(plan, island);
    const id = builtSurface(plan.building, comp, faces, pieces)(p);
    if (id !== undefined) return plan.plate + planeAt(plan.building.planes[id], p);
  }
  return undefined;
}

/** `poly`, convex, cut to the points where `plane` stands at least `least` above the plate. */
function clipAtLeast(poly: Pt[], plane: Plane, least: number): Pt[] {
  const gap = (p: Pt): number => planeAt(plane, p) - least;
  return poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const gp = gap(p), gq = gap(q);
    const crossing = (gp >= 0) !== (gq >= 0) ? [add(p, mul(sub(q, p), gp / (gp - gq)))] : [];
    return gp >= 0 ? [p, ...crossing] : crossing;
  });
}

// ---- Plate islands that build no roof (decisions 9 to 12) -----------------------------------------------------------

/** Why an island of a storey's roof Building builds no roof part; 'kept' where it builds them. */
export type RoofDrop = 'kept' | 'covered' | 'swallowed';

/** The roof Building's no-drop default: every island kept. */
export const keptDrops = (b: Building): RoofDrop[] => b.comps.map((): RoofDrop => 'kept');

/** The region the loops hold, by `fill`: outer loops and holes by parity (`EvenOdd`), or overlapping counter-clockwise polygons united (`Positive`). */
const regionOf = (wasm: Wasm, keep: Keep, loops: readonly (readonly Pt[])[], fill: FillRule): CrossSection => keep(new wasm.CrossSection(loops.map(l => l.map(toVec2)), fill));

/** Whether a region is no larger than `SHELL_TOLERANCE_CM` squared: what boundary round-off leaves of an empty one. */
const negligible = (region: CrossSection): boolean => region.area() <= SHELL_TOLERANCE_CM ** 2;

/** A lower storey's plan and its kept roof's patches, read once for every island above it. */
export interface LowerRoof { plan: StoreyPlan; patches: RoofPatch[] }

/**
 * Decision 10, exactly: the part of the plan over which a lower storey's kept roof stands at least `SHELL_TOLERANCE_CM`
 * above world height `level`. Each patch is a convex polygon, and the roof stands at least that high over it where every
 * one of its planes does: the polygon cut by each plane's half-plane. Per island, the union of its cut patches, within that
 * island's own footprint (a piece's rectangle may reach past its island, into another's notch or courtyard, where the
 * piece is never built: `gablePiece` trims it to its island), is the island's region; the regions are united. Undefined
 * where there is none, which Manifold's `CrossSection` takes no polygons to make.
 */
function roofAbove(wasm: Wasm, keep: Keep, {plan, patches}: LowerRoof, level: number): CrossSection | undefined {
  const least = level + SHELL_TOLERANCE_CM - plan.plate;
  const regions = plan.building.comps.flatMap((comp, island) => {
    const cut = patches.filter(x => x.comp === island)
      .map(x => x.planes.reduce((poly, id) => clipAtLeast(poly, plan.building.planes[id], least), x.poly)).filter(poly => poly.length >= 3);
    return cut.length ? [keep(regionOf(wasm, keep, cut, 'Positive').intersect(regionOf(wasm, keep, compLoops(comp), 'EvenOdd')))] : [];
  });
  return regions.length ? regions.reduce((all, one) => keep(all.add(one))) : undefined;
}

/**
 * Decisions 9 and 10: the island builds no roof part where storey n + 1's plan wholly holds it (`'covered'`), or where its
 * plate area outside that plan lies wholly under the lower storeys' kept roofs as solved (`'swallowed'`: every point of
 * that area stands under at least one of them, which stands at least `SHELL_TOLERANCE_CM` above the island's plate).
 * Otherwise `'kept'`. A part no larger than `SHELL_TOLERANCE_CM` squared is no part.
 */
function islandDrop(wasm: Wasm, plate: number, island: PlanIsland, above: StoreyPlan | undefined, lower: readonly LowerRoof[]): RoofDrop {
  return withSections((keep): RoofDrop => {
    const area = regionOf(wasm, keep, island.loops, 'EvenOdd');
    const outside = above ? keep(area.subtract(regionOf(wasm, keep, above.wallBuilding.comps.flatMap(compLoops), 'EvenOdd'))) : area;
    if (negligible(outside)) return 'covered';
    const exposed = lower.reduce((rest, roof) => {
      const roofed = roofAbove(wasm, keep, roof, plate);
      return roofed ? keep(rest.subtract(roofed)) : rest;
    }, outside);
    return negligible(exposed) ? 'swallowed' : 'kept';
  });
}

/**
 * Decision 12: every plan with its `drops` decided, from the bottom storey up, so a roof that is itself dropped swallows
 * nothing. The plans may come in any order; they come back in the order given, each a copy; none is changed.
 */
export function withDrops(wasm: Wasm, plans: readonly StoreyPlan[]): StoreyPlan[] {
  const decided = new Map<StoreyPlan, StoreyPlan>();
  const lower: LowerRoof[] = [];
  for (const plan of [...plans].sort((a, b) => a.storey - b.storey)) {
    const above = plans.find(p => p.storey === plan.storey + 1);
    const drops = planIslands(plan).map(island => islandDrop(wasm, plan.plate, island, above, lower));
    const done = {...plan, drops};
    decided.set(plan, done);
    lower.push({plan: done, patches: roofPatches(done)});
  }
  return plans.map(plan => {
    const done = decided.get(plan);
    if (!done) throw new Error(`${plan.label} storey ${plan.storey}: its drops were not decided`);
    return done;
  });
}

/** Decision 11: the islands `plans` swallow, in storey then island order. */
export const swallowedIslands = (plans: readonly StoreyPlan[]): PlateIslandRef[] =>
  [...plans].sort((p, q) => p.storey - q.storey)
    .flatMap(plan => plan.drops.flatMap((drop, island) => (drop === 'swallowed' ? [{storey: plan.storey, island}] : [])));

// ---- The cutter (decisions 21 to 24) ---------------------------------------------------------------------------------

/**
 * Decision 23: a cutter prism's inset inside its island, and its start above the plate. More than `SHELL_TOLERANCE_CM`,
 * so every cut face lies strictly inside the stack (BSA.D388).
 */
export const CUTTER_INSET_CM = 1;

/** The kept roof's height over a stretch of an island's outline, and the world height the stack stands at there. */
interface StretchReading { roof: number; stack: number }

/** One stretch's reading: nothing where the kept roof does not stand over it. */
type OutlineReader = (loops: readonly (readonly Pt[])[]) => StretchReading[];

/**
 * Decision 22, one stretch of a line from `a` along the unit axis `dir`, cut where the roof changes plane (`stretchesAlong`):
 * the roof is one plane over it, so its height read at the stretch's quarter points (`keptRoofHeight`) is carried along that
 * plane to both ends, and the highest of the two ends is the roof's highest over the stretch. The stack is read at its middle.
 */
function readStretch(plan: StoreyPlan, above: StackAbove, a: Pt, dir: Pt, {from, to}: LineStretch): StretchReading[] {
  const at = (t: number): Pt => add(a, mul(dir, t));
  const near = from + (to - from) / 4, far = from + (3 * (to - from)) / 4;
  const low = keptRoofHeight(plan, at(near)), high = keptRoofHeight(plan, at(far));
  if (low === undefined || high === undefined) return [];
  const slope = (high - low) / (far - near);
  return [{roof: Math.max(low - slope * (near - from), high + slope * (to - far)), stack: stackTopOver(above, at((from + to) / 2))}];
}

/**
 * Decision 22: storey `plan`'s kept roof read along every edge of the loops it is given. The cuts of each edge are every
 * polygon boundary the roof is made of (`roofPatches`, the islands' loops) and every plan above, and every place two roof
 * planes stand level, so no peak between two read points is missed.
 */
function outlineReader(plan: StoreyPlan, above: StackAbove): OutlineReader {
  const patches = roofPatches(plan);
  const polys = [...patches.map(x => x.poly), ...plan.building.comps.flatMap(compLoops), ...above.plans.flatMap(b => b.comps.flatMap(compLoops))];
  const planes = patches.flatMap(x => x.planes.map(id => plan.building.planes[id]));
  return loops => loops.flatMap(loop => loop.flatMap((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(length > 0)) return [];
    const dir = mul(sub(b, a), 1 / length);
    return stretchesAlong(a, dir, length, polys, planes).flatMap(s => readStretch(plan, above, a, dir, s));
  }));
}

/**
 * Decisions 22 to 24 over a stack: the islands of the plan over `plan` (`above.plans[0]`, storey n + 1's outline of every
 * Ring standing on it) that cut storey n's roof parts. An island cuts only if its outline stands over storey n's kept
 * roof, so one over none has nothing to subtract (and an overhang above a gap cuts nothing, decision 24), and the roof
 * there stands no higher than the stack, within `SHELL_TOLERANCE_CM`, at every point of that outline: all or nothing per
 * island. `PlanIsland.island` indexes the wall outline's islands, and `storey` is n + 1.
 */
export function cutIslandsOver(plan: StoreyPlan, above: StackAbove): PlanIsland[] {
  const over = above.plans[0];
  if (!over) return [];
  const read = outlineReader(plan, above);
  return over.comps.flatMap((comp, island): PlanIsland[] => {
    const loops = compLoops(comp);
    const readings = read(loops);
    const fits = readings.every(r => r.roof <= r.stack + SHELL_TOLERANCE_CM);
    return readings.length > 0 && fits ? [{storey: plan.storey + 1, island, loops}] : [];
  });
}

/** The islands of storey n + 1's plan whose cut applies to storey n's roof parts (decisions 22 to 24), the stack read from the fixture. */
export const cutIslands = (f: ShellFixture, plan: StoreyPlan): PlanIsland[] => cutIslandsOver(plan, stackOfFixture(f, plan.storey));
