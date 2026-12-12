// Covered-storey roofs decisions 1, 9 to 14 (`building-shell-covered-storey-roofs-decisions.md`): what stands over a
// storey's plate. The plate Rings a storey's roof is solved over, how a wall top stands against the storey above, which
// islands of a roof Building build no roof part (covered by the storey above, or swallowed by a lower roof), and the
// kept roof's height, the surface a lower roof is read as.
import type {CrossSection, Vec2} from 'manifold-3d';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {ShellFixture, StoreyRing, rectWithinUnion, storeyRects, storeyRings, topStorey} from './fixture.ts';
import type {Wasm} from './manifold.ts';
import {BandClip, inPoly, inwardOf, onLineAt, pieceRect, storeyPieces} from './rise.ts';
import {GableRise, LineId, ringLoops} from './ring-forms.ts';
import {Building, Plane, Pt, Wall, add, buildFromLoops, ccwLoop, compLoops, mul, planeAt, sub} from './roof/model.ts';
import {WALL_LINE_EPS} from './roof/wall-line.ts';
import type {PlateIslandRef} from './shell.ts';
import type {Deletable, StoreyPlan} from './storey.ts';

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

/** The Rings whose top storey is n, split by whether storey n + 1's plan wholly holds each Ring's rectangle (`rectWithinUnion`, the test `internalRings` applies to a Ring on one storey). */
function endingOn(f: ShellFixture, n: number): {plate: StoreyRing[]; held: StoreyRing[]} {
  const above = storeyRects(f, n + 1);
  const ending = storeyRings(f, n).filter(({ring}) => topStorey(ring) === n);
  return {plate: ending.filter(({ring}) => !rectWithinUnion(ring.rect, above)), held: ending.filter(({ring}) => rectWithinUnion(ring.rect, above))};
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

/**
 * One claimed band cut to the stretches of its line where the wall top is not covered, each stretch a band with the
 * band's settings. The plan's corners cut the band, each stretch is read at its middle, and stretches that touch are one
 * band, so a band `above` covers nowhere comes back whole.
 */
function uncoveredBands(above: Building, line: LineId, band: GableRise): GableRise[] {
  const inward = inwardOf(line.n);
  const corners = above.comps.flatMap(compLoops).flat().map(p => (line.axis === 'y' ? p.x : p.y));
  const cuts = [...new Set(corners.filter(s => s > band.lo && s < band.hi))].sort((a, b) => a - b);
  const stops = [band.lo, ...cuts, band.hi];
  const open = stops.slice(1).map((hi, k) => ({lo: stops[k], hi}))
    .filter(({lo, hi}) => coverAt(above, onLineAt(line, (lo + hi) / 2, 0), inward) !== 'covered');
  return open.reduce<GableRise[]>((out, {lo, hi}) => {
    const last = out[out.length - 1];
    return last && last.hi === lo ? [...out.slice(0, -1), {...last, hi}] : [...out, {...band, lo, hi}];
  }, []);
}

/**
 * Decision 14: every claimed band of storey n clipped to its exposed and abutted stretches, so a covered stretch of wall
 * top starts no gable. A storey with no storey above clips nothing.
 */
export function coverClip(f: ShellFixture, n: number): BandClip {
  const above = planOutline(f, n + 1);
  return (line, bands) => bands.flatMap(band => uncoveredBands(above, line, band));
}

// ---- The kept roof ---------------------------------------------------------------------------------------------------

/**
 * One planar stretch of a storey's roof as solved (decision 10): over the convex plan polygon `poly` of island `comp` the
 * roof stands at the lowest of `planes`. A hip face is one plane over its skeleton face; a gable piece, a rise's included,
 * is the lowest of its planes over its band's rectangle, and the roof stands at the higher of the hip face and the pieces
 * over it.
 */
interface RoofPatch { comp: number; poly: Pt[]; planes: number[]; hip: boolean }

/** The patches of `plan`'s kept islands: its hip faces and its gable pieces and rises, before any cut or ending. */
function roofPatches(plan: StoreyPlan): RoofPatch[] {
  const hips = plan.roof.faces.map((f): RoofPatch => ({comp: f.wall.comp, poly: ccwLoop(f.poly), planes: [f.wall.plane], hip: true}));
  const pieces = storeyPieces(plan).map((p): RoofPatch => ({comp: p.wall.comp, poly: ccwLoop(pieceRect(plan.building, p)), planes: p.planes, hip: false}));
  return [...hips, ...pieces].filter(x => plan.drops[x.comp] === 'kept');
}

/**
 * The world height of storey `plan`'s kept roof as solved at plan point `p`: the hip roof raised by its algorithm B gable
 * pieces and rises, before any cut or ending (decision 10). Only the islands whose roof is kept (`plan.drops`) stand.
 * Undefined where `p` is off every kept island's hip roof. The surface U2's cut condition reads too.
 */
export function keptRoofHeight(plan: StoreyPlan, p: Pt): number | undefined {
  const held = roofPatches(plan).filter(x => inPoly(p, x.poly, true));
  const comp = held.find(x => x.hip)?.comp;
  if (comp === undefined) return undefined;
  const heights = held.filter(x => x.comp === comp).map(x => Math.min(...x.planes.map(id => planeAt(plan.building.planes[id], p))));
  return plan.plate + Math.max(...heights);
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

/** Registers a Manifold object `body` makes for deletion when it returns or throws, and hands the object back. */
type Keep = <S extends Deletable>(section: S) => S;

function withSections<T>(body: (keep: Keep) => T): T {
  const live: Deletable[] = [];
  try {
    return body(section => { live.push(section); return section; });
  } finally {
    live.forEach(section => section.delete());
  }
}

const toVec2 = (p: Pt): Vec2 => [p.x, p.y];

/** The region the loops hold, outer loops and holes by parity. */
const regionOf = (wasm: Wasm, keep: Keep, loops: readonly (readonly Pt[])[]): CrossSection => keep(new wasm.CrossSection(loops.map(l => l.map(toVec2)), 'EvenOdd'));

/** Whether a region is no larger than `SHELL_TOLERANCE_CM` squared: what boundary round-off leaves of an empty one. */
const negligible = (region: CrossSection): boolean => region.area() <= SHELL_TOLERANCE_CM ** 2;

/** A lower storey's plan and its kept roof's patches, read once for every island above it. */
interface LowerRoof { plan: StoreyPlan; patches: RoofPatch[] }

/**
 * Decision 10, exactly: the part of the plan over which a lower storey's kept roof stands at least `SHELL_TOLERANCE_CM`
 * above world height `level`. Each patch is a convex polygon, and the roof stands at least that high over it where every
 * one of its planes does: the polygon cut by each plane's half-plane. The union of the cut patches, within the kept
 * islands' footprints (a piece's rectangle may reach past its island), is the region. Undefined where it is empty, which
 * Manifold's `CrossSection` takes no polygons to make.
 */
function roofAbove(wasm: Wasm, keep: Keep, {plan, patches}: LowerRoof, level: number): CrossSection | undefined {
  const least = level + SHELL_TOLERANCE_CM - plan.plate;
  const cut = patches.map(x => x.planes.reduce((poly, id) => clipAtLeast(poly, plan.building.planes[id], least), x.poly)).filter(poly => poly.length >= 3);
  if (!cut.length) return undefined;
  const patched = keep(new wasm.CrossSection(cut.map(poly => poly.map(toVec2)), 'Positive'));
  const footprint = regionOf(wasm, keep, plan.building.comps.filter((_, i) => plan.drops[i] === 'kept').flatMap(compLoops));
  return keep(patched.intersect(footprint));
}

/**
 * Decisions 9 and 10: the island builds no roof part where storey n + 1's plan wholly holds it (`'covered'`), or where its
 * plate area outside that plan lies wholly under the lower storeys' kept roofs as solved (`'swallowed'`: every point of
 * that area stands under at least one of them, which stands at least `SHELL_TOLERANCE_CM` above the island's plate).
 * Otherwise `'kept'`. A part no larger than `SHELL_TOLERANCE_CM` squared is no part.
 */
function islandDrop(wasm: Wasm, plate: number, island: PlanIsland, above: StoreyPlan | undefined, lower: readonly LowerRoof[]): RoofDrop {
  return withSections((keep): RoofDrop => {
    const area = regionOf(wasm, keep, island.loops);
    const outside = above ? keep(area.subtract(regionOf(wasm, keep, above.wallBuilding.comps.flatMap(compLoops)))) : area;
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
