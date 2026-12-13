// A storey's kept roof as solved (covered-storey roofs decision 10): its planar patches, and its height at a plan point. The one
// roof surface the drops (`cover.ts`), the cut condition (`cut.ts`) and the wedge's host (`wedge-host.ts`) all read.
import {FacePoly, builtSurface, pieceRect, storeyPieces} from './rise.ts';
import type {Piece} from './roof/algoB.ts';
import {HeightPlane, Pt, ccwLoop, planeAt} from './roof/model.ts';
import type {StoreyPlan} from './storey.ts';

/** A plane of storey `plan`'s Building as a world height over the plan. */
export const worldPlane = (plan: StoreyPlan, id: number): HeightPlane => {
  const pl = plan.building.planes[id];
  return {gx: pl.gx, gy: pl.gy, c: pl.c + plan.plate};
};

/** What the roof solve and the rises built over one island of a storey, as decision 10 reads it: its skeleton faces and its gable pieces, a rise's included. */
interface IslandRoof { faces: FacePoly[]; pieces: Piece[] }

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

/** A wedge as a patch of island `comp`: the lowest of its planes over its region as its far distance sets it. */
export const piecePatch = (plan: StoreyPlan, comp: number, piece: Piece): RoofPatch =>
  ({comp, poly: ccwLoop(pieceRect(plan.building, piece)), planes: piece.planes});

/** The gable pieces of `plan`'s kept islands as patches, a rise's included. */
const piecePatches = (plan: StoreyPlan): RoofPatch[] => keptIslands(plan).flatMap(island =>
  islandRoof(plan, island).pieces.map(p => piecePatch(plan, island, p)));

/** The patches of `plan`'s kept islands: their hip faces, then their pieces; the lists `keptRoofHeight` reads. */
export const roofPatches = (plan: StoreyPlan): RoofPatch[] => [...hipPatches(plan), ...piecePatches(plan)];

/**
 * The plane of storey `plan`'s kept roof as solved at plan point `p`, by its island and its id in `plan.building`: the hip roof
 * raised by its algorithm B gable pieces and rises, as the plan holds them (a plan `withCutsAndEnds` has ended reads its shortened
 * pieces), read by `builtSurface` over `islandRoof`. Only the islands whose roof is kept (`plan.drops`) stand. Undefined where `p`
 * is off every kept island's hip roof.
 */
export function keptRoofPlane(plan: StoreyPlan, p: Pt): {island: number; plane: number} | undefined {
  for (const island of keptIslands(plan)) {
    const {faces, pieces} = islandRoof(plan, island);
    const plane = builtSurface(plan.building, plan.building.comps[island], faces, pieces)(p);
    if (plane !== undefined) return {island, plane};
  }
  return undefined;
}

/**
 * The world height of storey `plan`'s kept roof as solved at plan point `p` (`keptRoofPlane`); undefined where `p` is off every kept
 * island's hip roof. The surface the cut condition reads, and the surface `roofAbove` reads as regions.
 */
export function keptRoofHeight(plan: StoreyPlan, p: Pt): number | undefined {
  const hit = keptRoofPlane(plan, p);
  return hit && planeAt(worldPlane(plan, hit.plane), p);
}
