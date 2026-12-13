// Step 1 of the four-step model: every storey built as if it were the only storey, as separate raw tagged parts
// (spec decisions 2 to 11). Parts are never pre-unioned: the one union is `union.ts`'s.
import type {Mesh} from 'manifold-3d';
import {NEGLIGIBLE_AREA_CM2, SHELL_TOLERANCE_CM} from './constants.ts';
import type {CricketPiece} from './cricket.ts';
import {PlanIsland, RoofDrop, coverClip, heldRings, keptDrops, planOutline, plateRings} from './cover.ts';
import {PlanCut, cutHipSolid, cutPlanes, pendingFaces, planCut, subtractCutters} from './cut.ts';
import {ShellFixture, StoreyRing, storeyRings, storeysOf} from './fixture.ts';
import {Wasm, regionOf, soupOf, toVec2, withSections} from './manifold.ts';
import {insideIsland} from './plan-region.ts';
import {PrismSide, extrudeLoops, horizontal, triangulateLoops} from './prism.ts';
import {UnionWall, checkedRings, ringLoops, unionWallForms, wallSel} from './ring-forms.ts';
import {BandClip, CoveredRise, RisePiece, claimedWalls, keepWhole, pieceRect, pieceFar, risePieces, storeyPieces} from './rise.ts';
import {Piece, RoofParts, solveRoofParts} from './roof/algoB.ts';
import {Building, Comp, Plane, Pt, Wall, buildFromLoops, ccwLoop, compLoops, norm, planeAt, sub} from './roof/model.ts';
import {alongX, atAlong, holdsSpan, spanOf} from './roof/wall-line.ts';
import {relabelled} from './errors.ts';
import {LocalTag, PartlessTag, Plane3, ShellTags, Vec3, addFace, samePlane} from './tags.ts';
import {TriSoup, WeldStats, triCross, weldAndSnap} from './weld.ts';
import {add3, dot3, scale3, sub3} from './vec3.ts';

/** One storey's two outlines (as roof-gable `Building`s) and its solved roof. */
export interface StoreyPlan {
  /** The fixture (or case) name, for every error this storey raises. */
  label: string;
  storey: number;
  floor: number;
  plate: number;
  /** The roof's Building: the union outline of the storey's plate Rings; no island where it has none. */
  building: Building;
  /** The wall prisms' Building: the union outline of every Ring on the storey. */
  wallBuilding: Building;
  roof: RoofParts;
  /**
   * Gable rise decision 8: the storey's rises, each one more gable piece beside `roof.pieces`, never part of the roof
   * solve. Set by `planStorey`; absent on a plan built from a Building alone.
   */
  rises?: RisePiece[];
  /**
   * Covered-storey roofs decisions 26 to 36 and 70 to 78: the crickets standing on this storey's roof, each placed by construction from the
   * cricket-free shell. Set by `withCrickets` after the first union, and no part of `storeyPieces`; absent where the storey has none.
   */
  crickets?: CricketPiece[];
  /**
   * Covered-storey roofs decisions 9 to 12: per island of `building`, whether its roof parts are built. Every island is
   * kept until `withDrops` decides them across the plans.
   */
  drops: RoofDrop[];
  /**
   * Covered-storey roofs decisions 22 to 24: the islands of storey n + 1's plan whose prism is cut out of this storey's roof
   * parts. None until `withCutsAndEnds` decides them.
   */
  cuts: PlanIsland[];
  /**
   * Every island of storey n + 1's plan, cut or not (`islandsOver`): the walls that can stand flush on this storey's gable planes
   * (`coveredZones`, BSA.D416). None until `withCutsAndEnds` decides them.
   */
  upper: PlanIsland[];
}

/** The crickets standing on `plan`'s roof: none where it has none. */
export const cricketsOfPlan = (plan: StoreyPlan): CricketPiece[] => plan.crickets ?? [];

/** The crickets of every plan of `plans`, in plan order. */
export const cricketsOf = (plans: readonly StoreyPlan[]): CricketPiece[] => plans.flatMap(cricketsOfPlan);

export type PartKind = 'wallPrism' | 'hip' | 'gable';

/** One raw part, welded, snapped and tagged, kept addressable after the union for the viewer's raw mode. */
export interface RawPart {
  /** Index in the building's part list; `FaceTag.part`. */
  id: number;
  name: string;
  storey: number;
  kind: PartKind;
  soup: TriSoup;
  weld: WeldStats;
}

/** Shared by every storey of one building: the tag table and the part list `faceID`s and part ids index. */
export interface PartContext {
  wasm: Wasm;
  tags: ShellTags;
  parts: RawPart[];
}

export const makePartContext = (wasm: Wasm, tags: ShellTags): PartContext => ({wasm, tags, parts: []});

/**
 * Solves one storey's roof. A skeleton refusal is a hard error naming the label and storey (journal decision 51), an
 * `IslandRefusal` still, with its fields. `wallBuilding` is the Building of the wall prisms, the roof's own where the
 * storey has no Ring passing through it.
 */
export function planBuilding(label: string, storey: number, floor: number, plate: number, building: Building, wallBuilding: Building = building): StoreyPlan {
  let roof: RoofParts;
  try {
    roof = solveRoofParts(building, {far: 'plane'});
  } catch (e) {
    throw relabelled(`${label} storey ${storey}`, e);
  }
  return {label, storey, floor, plate, building, wallBuilding, roof, drops: keptDrops(building), cuts: [], upper: []};
}

/**
 * A storey's Building and the union walls it was derived from, whose `rises` gable rise decision 8 builds, and its
 * covered rises: claimed gable bands on no union wall (journal decision 243, rule 3).
 */
export interface StoreyForms { building: Building; walls: UnionWall[]; covered: CoveredRise[] }

/**
 * Spec decisions 2 and 3 as amended (journal decisions 115, 116, 132 and 135; holed roof decisions 7 and 30): one
 * storey's Building from its Rings, with the union walls it read. Every union wall takes its Rings' form and pitch as a
 * roof-gable `Sel`, and the plan's loops, traced once (`storeyLoops`), go through roof-gable's own `buildFromLoops` with
 * those `Sel`s, holes and all: an island holds any number of holes, each wall of each loop at its own union wall's form
 * and pitch. The walls are
 * derived per extent (`unionWallForms`), then gable rise decision 5 as amended by journal decisions 220 and 243 decides
 * which all-gable walls algorithm B keeps and which bands are covered rises (`claimedWalls`), which reads algorithm B's
 * span off the Building those walls give and reads each claimed band as `clip` has cut it. Where a wall changes form the
 * Building is built again. No Rings give the empty Building.
 */
export function storeyForms(rings: StoreyRing[], clip: BandClip = keepWhole): StoreyForms {
  const loops = ringLoops(rings);
  const derived = unionWallForms(rings, loops);
  const first = buildingOf(loops, derived);
  const {walls, changed, covered} = claimedWalls(rings, derived, first, clip);
  return {building: changed ? buildingOf(loops, walls) : first, walls, covered};
}

/**
 * A storey's Building from its traced union loops (`storeyLoops`) and its union walls as given: roof-gable's
 * `buildFromLoops`, which takes holes and reads each loop's walls by its `Sel`s (holed roof decision 7); a traced wall
 * lies on one union wall, so on one `Sel`. `storeyForms` calls it with the per-extent walls and again, where journal
 * decision 220 changes a wall, with the walls it gives, on the loops it traced once.
 */
export function buildingOf(loops: Pt[][], walls: UnionWall[]): Building {
  return buildFromLoops(loops, walls.map(wallSel));
}

/**
 * Covered-storey roofs decisions 2 and 14: storey `n`'s roof forms, over its plate Rings alone and its claimed bands
 * clipped where the storey above covers the wall top.
 */
export const roofForms = (f: ShellFixture, n: number): StoreyForms => storeyForms(plateRings(f, n), coverClip(f, n));

/**
 * Solves an already-built storey Building, with every check a fixture's storey must pass. Each is a hard error naming
 * the label and storey:
 * - a skeleton refusal, naming the island and its cause (journal decision 51, holed roof decision 17);
 * - any `solveRoofParts` note, since `buildPieces` writes one only when it drops a piece (journal decisions 64, 73).
 */
export function planChecked(label: string, storey: number, floor: number, plate: number, building: Building, wallBuilding: Building = building): StoreyPlan {
  const plan = planBuilding(label, storey, floor, plate, building, wallBuilding);
  if (plan.roof.notes.length) throw new Error(`${label} storey ${storey}: gable piece dropped: ${plan.roof.notes.join('; ')}`);
  return plan;
}

/**
 * Covered-storey roofs decisions 2 and 3: storey `n`'s plan. Its roof is solved over its plate Rings alone, its walls'
 * forms derived from theirs (`roofForms`, then `planChecked`); its wall prisms stand over every Ring on the storey. A Ring
 * side authored with a form other than hip or gable is a hard error naming the fixture and storey, a side of a Ring the
 * storey above wholly holds included (`heldRings`).
 */
export function planStorey(f: ShellFixture, n: number): StoreyPlan {
  const rings = storeyRings(f, n);
  if (!rings.length) throw new Error(`${f.name} storey ${n}: no Ring holds this storey`);
  let forms: StoreyForms;
  let wallBuilding: Building;
  try {
    checkedRings(heldRings(f, n));
    forms = roofForms(f, n);
    wallBuilding = planOutline(f, n);
  } catch (e) {
    // A plan refusal keeps its class through the label (journal decision 146).
    throw relabelled(`${f.name} storey ${n}`, e);
  }
  const plan = planChecked(f.name, n, n * f.storeyHeight, (n + 1) * f.storeyHeight, forms.building, wallBuilding);
  // Gable rise decision 8: a storey with no rise carries none, so its plan is the roof solve's alone.
  if (!forms.walls.some(w => w.rises?.length) && !forms.covered.length) return plan;
  try {
    plan.rises = risePieces(f, plan, forms.walls, forms.covered);
  } catch (e) {
    // A plan refusal keeps its class through the label (journal decisions 146 and 206).
    throw relabelled(`${f.name} storey ${n}`, e);
  }
  return plan;
}

/** Every storey of `f` planned (`planStorey`), bottom storey first. */
export const planStoreys = (f: ShellFixture): StoreyPlan[] => storeysOf(f).map(n => planStorey(f, n));

// ---- Planes -------------------------------------------------------------------------------------------------------

/** The vertical plane on a wall line, facing out of the footprint. */
function wallPlane(w: Wall): Plane3 {
  const n: Vec3 = [-w.n.x, -w.n.y, 0];
  return {n, d: n[0] * w.a.x + n[1] * w.a.y};
}

/** A roof plane `z = plate + planeAt(pl, p)`, facing up. */
function roofPlane(pl: Plane, plate: number): Plane3 {
  const L = Math.hypot(pl.gx, pl.gy, 1);
  return {n: [-pl.gx / L, -pl.gy / L, 1 / L], d: (plate + pl.c) / L};
}

// ---- Construction --------------------------------------------------------------------------------------------------

/** The name a raw part `name` of `plan` goes by in every error and in the part list. */
const partName = (plan: StoreyPlan, name: string): string => `${plan.label} storey ${plan.storey} ${name}`;

/**
 * A raw part's last step: `raw` welded and snapped, then `trim` of that welded soup (a cut, which needs a closed mesh), welded
 * and snapped again where it returns a soup; it returns undefined where it changed nothing. The part's `weld` counts the first weld.
 */
function finishPart(ctx: PartContext, plan: StoreyPlan, kind: PartKind, name: string, raw: TriSoup, trim: (welded: TriSoup) => TriSoup | undefined = () => undefined): RawPart {
  const first = weldAndSnap(raw, SHELL_TOLERANCE_CM);
  const trimmed = trim(first.soup);
  const soup = trimmed ? weldAndSnap(trimmed, SHELL_TOLERANCE_CM).soup : first.soup;
  const part: RawPart = {id: ctx.parts.length, name: partName(plan, name), storey: plan.storey, kind, soup, weld: first.stats};
  ctx.parts.push(part);
  return part;
}

/** What a side of an extruded outline is tagged: `Wall` with a wall id, or `Internal` with none. */
export type SideTag = Pick<LocalTag, 'kind' | 'wall'>;

/**
 * The island's outline extruded from floor to plate, for part `id`: its floor cap and its sides, and with `plateCap` its
 * Internal cap at the plate (holed roof decision 24). Each loop of `compLoops` is written at the floor and then each at
 * the plate, the caps are triangulated from the loops together, the holes holes in them, and wall `j` of loop `k` is the
 * side from that loop's vertex `j` to `j + 1`, tagged as `sideOf` says. An island with no hole writes its one loop.
 */
function extrudeOutline(ctx: PartContext, plan: StoreyPlan, comp: Comp, id: number, plateCap: boolean, sideOf: (w: Wall) => SideTag): TriSoup {
  const tag = (t: LocalTag, pl: Plane3): number => addFace(ctx.tags, {...t, storey: plan.storey, part: id}, pl);
  const bottom = tag({kind: plan.storey === 0 ? 'Ground' : 'Underside', wall: -1, plane: -1}, horizontal(plan.floor, false));
  const top = plateCap ? tag({kind: 'Internal', wall: -1, plane: -1}, horizontal(plan.plate, true)) : undefined;
  const sides = comp.walls.map((w): PrismSide => ({loop: w.loop, edge: w.edge, face: tag({...sideOf(w), plane: -1}, wallPlane(w))}));
  return extrudeLoops(ctx.wasm, compLoops(comp), plan.floor, plan.plate, {bottom, top, sides});
}

/** An island with no hole's hip solid bottom, for part `id`: the island at plate height, Internal, facing down. */
function plateBottom(ctx: PartContext, plan: StoreyPlan, comp: Comp, id: number): TriSoup {
  const positions: number[] = [], tris: number[] = [], faceIDs: number[] = [];
  const bottom = addFace(ctx.tags, {kind: 'Internal', storey: plan.storey, wall: -1, plane: -1, part: id}, horizontal(plan.plate, false));
  const loops = compLoops(comp);
  for (const l of loops) for (const p of l) positions.push(p.x, p.y, plan.plate);
  // Reversed winding: the bottom faces down.
  for (const [a, b, c] of triangulateLoops(ctx.wasm, loops)) { tris.push(a, c, b); faceIDs.push(bottom); }
  return {positions, tris, faceIDs};
}

/** Spec decision 6: the island's outline extruded from floor to plate, capped Internal at the plate. */
function wallPrism(ctx: PartContext, plan: StoreyPlan, ci: number, comp: Comp): RawPart {
  return finishPart(ctx, plan, 'wallPrism', `wall prism island ${ci}`, extrudeOutline(ctx, plan, comp, ctx.parts.length, true, w => ({kind: 'Wall', wall: w.id})));
}

/**
 * Covered-storey roofs decision 4: the wall of `plan.wallBuilding` that holds the roof island's wall `w` on its line,
 * facing its way, over `w`'s whole span; undefined where none does.
 */
const containingWall = (plan: StoreyPlan, w: Wall): Wall | undefined => plan.wallBuilding.walls.find(o => holdsSpan(o, spanOf(o), w, SHELL_TOLERANCE_CM));

/**
 * A holed hip solid's side `w` (covered-storey roofs decision 4): the wall prism's own `Wall` tag, so the two merge as one
 * identity, where a wall of the wall outline contains it; `Internal` where none does, since the side then lies inside the
 * storey's walls (a Ring passing through the storey fills the roof island's hole there), and `survivingInternal` counts it
 * if it shows.
 */
const hipSide = (plan: StoreyPlan) => (w: Wall): SideTag => {
  const wall = containingWall(plan, w);
  return wall ? {kind: 'Wall', wall: wall.id} : {kind: 'Internal', wall: -1};
};

/**
 * Spec decision 7: the island's roof, closed by the default hip's skeleton faces.
 * - An island with no hole has its bottom at the plate.
 * - A holed island's hip solid stands from the floor, its sides and floor the wall prism's own (same tags, so the union
 *   merges them as one identity; journal decision 132; a side no wall of the wall outline holds is Internal, `hipSide`). It does not take holed roof decision 25's bottom at the plate:
 *   with that bottom Manifold's union leaves tucks on 36 all-gable split-band courtyards that build none from the floor
 *   (ISSUE-building-shell-all-gable-courtyard-tuck.md has the measurement). Why the bottom at the plate leads Manifold
 *   to leave a tuck is not established (BSA.F87 found the same of every tuck).
 */
function hipSolid(ctx: PartContext, plan: StoreyPlan, cut: PlanCut, ci: number, comp: Comp): RawPart {
  const id = ctx.parts.length;
  const b = plan.building;
  const {positions, tris, faceIDs} = comp.holes.length ? extrudeOutline(ctx, plan, comp, id, false, hipSide(plan)) : plateBottom(ctx, plan, comp, id);
  for (const face of plan.roof.faces) {
    if (face.wall.comp !== ci) continue;
    const pl = b.planes[face.wall.plane];
    const poly = ccwLoop(face.poly);
    const f = addFace(ctx.tags, {kind: 'Roof', storey: plan.storey, wall: -1, plane: pl.id, part: id}, roofPlane(pl, plan.plate));
    const start = positions.length / 3;
    for (const p of poly) positions.push(p.x, p.y, plan.plate + planeAt(pl, p));
    for (const [a, bb, c] of triangulateLoops(ctx.wasm, [poly])) { tris.push(start + a, start + bb, start + c); faceIDs.push(f); }
  }
  const name = `hip solid island ${ci}`;
  return finishPart(ctx, plan, 'hip', name, {positions, tris, faceIDs}, welded => cutHipSolid(cut, ctx.tags, id, partName(plan, name), welded));
}

/** A stretch of a wall-line plane, `[lo, hi]` along the line, over which a face is Gable with `wall`, or Internal where `internal` (a face a cut island's wall covers). */
export interface GableZone { wall: number; lo: number; hi: number; internal?: boolean }

/** Which world coordinate runs along a vertical plane: 0 (x) or 1 (y). */
export type AlongAxis = 0 | 1;

/** A vertical plane's Gable zones, in priority order, and the coordinate they are measured along. */
export interface WallLineZones { axis: AlongAxis; zones: GableZone[] }

/**
 * One plane a gable piece's faces can lie on. `tag` is what a face on it takes outside every Gable zone: Roof on a
 * piece plane, Cheek on every other plane. `along` is set on a plane that holds an island wall line.
 */
export interface Generating { plane: Plane3; tag: PartlessTag; along?: WallLineZones }

/** One triangle of a divided face, with the tag it takes. */
export interface TaggedTri { tri: Vec3[]; tag: PartlessTag }

/**
 * Journal decisions 45 and 80: the generating plane a triangle lies on. A plane matches when all three corners lie
 * within `SHELL_TOLERANCE_CM` of it and the triangle's normal points the plane's way. No normal bound applies: on
 * float32 noise a bound falsely rejects low triangles. None, or two, is a hard error naming the part.
 */
export function matchGenerating(partName: string, soup: TriSoup, t: number, gens: Generating[]): number {
  const cr = triCross(soup, t);
  const twiceArea = Math.hypot(...cr);
  const corners = [0, 1, 2].map(j => soup.tris[3 * t + j]);
  const at = (): string => [0, 1, 2].map(ax => (corners.reduce((s, v) => s + soup.positions[3 * v + ax], 0) / 3).toFixed(3)).join(', ');
  const hits = gens.flatMap((g, gi) => {
    const facing = dot3(cr, g.plane.n);
    // A triangle no larger than `NEGLIGIBLE_AREA_CM2` has no reliable normal, and is matched by offset alone.
    if (twiceArea / 2 > NEGLIGIBLE_AREA_CM2 && facing <= 0) return [];
    const dist = Math.max(...corners.map(v => Math.abs(
      g.plane.n[0] * soup.positions[3 * v] + g.plane.n[1] * soup.positions[3 * v + 1] + g.plane.n[2] * soup.positions[3 * v + 2] - g.plane.d)));
    return dist <= SHELL_TOLERANCE_CM ? [gi] : [];
  });
  if (!hits.length) throw new Error(`${partName}: triangle ${t} at (${at()}) matches no generating plane`);
  if (hits.length > 1) throw new Error(`${partName}: triangle ${t} at (${at()}) ties between generating planes ${hits.join(' and ')}`);
  return hits[0];
}

/** The tag a face on `g` takes at `s` along its line: Gable with the first zone holding `s`'s wall, else `g.tag`. */
function zoneTag(g: Generating, s: number, storey: number): PartlessTag {
  const z = g.along?.zones.find(zone => s >= zone.lo && s <= zone.hi);
  if (z?.internal) return {kind: 'Internal', storey, wall: -1, plane: -1};
  return z ? {kind: 'Gable', storey, wall: z.wall, plane: -1} : g.tag;
}

/**
 * Splits a convex polygon at `coord[axis] = c`. A corner within `SHELL_TOLERANCE_CM` of the line counts as on it, so
 * nothing thinner than tolerance is cut off. Returns the polygon whole when the line does not cross it.
 */
function splitPolygon(poly: Vec3[], axis: AlongAxis, c: number): Vec3[][] {
  const side = (p: Vec3): number => (p[axis] < c - SHELL_TOLERANCE_CM ? -1 : p[axis] > c + SHELL_TOLERANCE_CM ? 1 : 0);
  const sides = poly.map(side);
  if (!sides.includes(-1) || !sides.includes(1)) return [poly];
  const below: Vec3[] = [], above: Vec3[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const sp = sides[i], sq = sides[(i + 1) % poly.length];
    if (sp <= 0) below.push(p);
    if (sp >= 0) above.push(p);
    if (sp * sq < 0) {
      const t = (c - p[axis]) / (q[axis] - p[axis]);
      const x = add3(p, scale3(sub3(q, p), t));
      below.push(x);
      above.push(x);
    }
  });
  return [below, above];
}

/**
 * Journal decision 80: a triangle on a wall-line plane is divided at every zone end it straddles, so each piece lies
 * within one stretch and is tagged by where it stands, never a straddling triangle by its centroid. Returns the
 * pieces as triangles (fans of the convex pieces), with the tag each takes.
 */
export function divideAtZoneEnds(corners: Vec3[], g: Generating, storey: number): TaggedTri[] {
  let pieces: Vec3[][] = [corners];
  if (g.along) {
    const {axis, zones} = g.along;
    for (const c of [...new Set(zones.flatMap(z => [z.lo, z.hi]))]) pieces = pieces.flatMap(p => splitPolygon(p, axis, c));
  }
  return pieces.flatMap(poly => {
    const tris: Vec3[][] = [];
    for (let i = 1; i + 1 < poly.length; i++) tris.push([poly[0], poly[i], poly[i + 1]]);
    return tris.map(tri => ({tri, tag: g.along ? zoneTag(g, (tri[0][g.along.axis] + tri[1][g.along.axis] + tri[2][g.along.axis]) / 3, storey) : g.tag}));
  });
}

const vertexOf = (P: number[], i: number): Vec3 => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];

/** A vertical plane's coordinate along its line, from its normal: y on a plane facing ±x, x on one facing ±y. */
export const axisAlong = (n: Vec3): AlongAxis => (Math.abs(n[0]) > 0.5 ? 1 : 0);

/**
 * The stretches of the vertical plane `plane`, measured along axis `along`, over which a wall of storey n + 1's plan (`plan.upper`, an
 * island that cuts or not) stands on it, facing the way the plane does (covered-storey roofs decision 23, BSA.D416), one Internal zone
 * per such wall, over that wall's span along the plane's line: a hole's wall faces into the hole, and matches the plane that faces that
 * way. A face of a piece there, the rim a cut leaves or a gable kept under a flush wall, has the storey above's wall over it: the face
 * is Internal, so it never contests the wall's identity (prediction 54).
 */
export function coveredZones(plan: StoreyPlan, plane: Plane3, along: AlongAxis): GableZone[] {
  return plan.upper.flatMap(island => island.loops.flatMap(loop => loop.flatMap((a, i) => {
    const b = loop[(i + 1) % loop.length];
    const dir = norm(sub(b, a));
    const n: Vec3 = [dir.y, -dir.x, 0];
    if (!samePlane(plane, {n, d: n[0] * a.x + n[1] * a.y})) return [];
    const [p, q] = along === 0 ? [a.x, b.x] : [a.y, b.y];
    return [{wall: -1, lo: Math.min(p, q), hi: Math.max(p, q), internal: true}];
  })));
}

/**
 * Spec decision 8 as amended (journal decisions 75 and 80): a gable piece's generating planes, each oriented out of
 * the part and listed once.
 * - A Roof plane for each piece plane.
 * - Every vertical plane its faces can stand on: each island wall line, both band ends and the far side. A face on
 *   one is Cheek with the piece's wall, except within a zone, where it is Gable, or Internal in a covered zone. The zones, first match winning, are:
 *   - first, the covered zones (`coveredZones`): over the span of each wall of an island of the storey above standing on the plane and facing the way
 *     it does, the face is Internal, and this zone wins over every one below;
 *   - then the own-wall zone of every piece of the island whose promoted line the plane is, over that piece's whole band,
 *     this piece first and then the storey's pieces in order (journal decision 82: one face, one identity, whichever
 *     piece made it);
 *   - then each island wall on the plane over that wall's own span, in `comp.walls` order, a hole's walls among them.
 * - The plate, Cheek.
 * - The planes `cutFaces` gives, the faces the storey's cuts leave in the piece (covered-storey roofs decision 23): Internal.
 * Only the covered zones are Internal; the holed roof places no courtyard cut, so no piece stands on one (holed roof decision 27).
 */
export function gableGenerating(plan: StoreyPlan, piece: Piece, far: number, cutFaces: readonly Plane3[] = [], promotes = true): Generating[] {
  const b = plan.building;
  const w = piece.wall;
  const comp = b.comps[w.comp];
  const cheek: PartlessTag = {kind: 'Cheek', storey: plan.storey, wall: w.id, plane: -1};
  // Every promoted line of the island, this piece's own first (journal decision 82): a face on any of them takes
  // that line's piece's own-wall zone, whichever piece made the face. A cricket is no storey piece, so it promotes no line and
  // makes no Gable zone of its own (covered-storey roofs decision 34): only the island walls' and the covered zones mark its faces.
  const promoted = promotes ? [piece, ...storeyPieces(plan).filter(p => p !== piece && p.wall.comp === w.comp)] : [];
  const gens: Generating[] = [];
  const addOnce = (g: Generating): void => { if (!gens.some(e => samePlane(e.plane, g.plane))) gens.push(g); };
  for (const id of piece.planes) addOnce({plane: roofPlane(b.planes[id], plan.plate), tag: {kind: 'Roof', storey: plan.storey, wall: -1, plane: id}});

  const axis: Vec3 = alongX(w) ? [1, 0, 0] : [0, 1, 0];
  const inward: Vec3 = [w.n.x, w.n.y, 0];
  const lineD = inward[0] * w.a.x + inward[1] * w.a.y;
  const vertical: Plane3[] = [
    wallPlane(w), ...comp.walls.map(wallPlane),
    {n: scale3(axis, -1), d: -piece.bandLo},
    {n: axis, d: piece.bandHi},
    {n: inward, d: lineD + far},
  ];
  for (const plane of vertical) {
    const along = axisAlong(plane.n);
    const span = (o: Wall): GableZone => {
      const a = along === 0 ? o.a.x : o.a.y, c = along === 0 ? o.b.x : o.b.y;
      return {wall: o.id, lo: Math.min(a, c), hi: Math.max(a, c)};
    };
    const zones: GableZone[] = coveredZones(plan, plane, along);
    for (const p of promoted) {
      if (samePlane(plane, wallPlane(p.wall))) zones.push({wall: p.wall.id, lo: p.bandLo, hi: p.bandHi});
    }
    for (const o of comp.walls) if (samePlane(plane, wallPlane(o))) zones.push(span(o));
    addOnce({plane, tag: cheek, along: zones.length ? {axis: along, zones} : undefined});
  }
  addOnce({plane: horizontal(plan.plate, false), tag: cheek});
  const internal: PartlessTag = {kind: 'Internal', storey: plan.storey, wall: -1, plane: -1};
  for (const plane of cutFaces) addOnce({plane, tag: internal});
  return gens;
}

/**
 * One wedge to build: a piece, which `promotes` its line (a storey's own piece does; a cricket's makes no Gable zone, covered-storey roofs decision 34),
 * and the plan strip it keeps whole (`embed`), which a cricket against a face has (decision 33).
 */
interface Wedge { piece: Piece; promotes: boolean; embed?: Pt[] }

/** A storey's own piece as a wedge. */
const storeyWedge = (piece: Piece): Wedge => ({piece, promotes: true});

/** A cricket's embed strip in plan: from its back face to the protected wall's line, over its band (decision 33). */
const embedStrip = (cricket: CricketPiece): Pt[] => {
  const {piece, piece: {wall}} = cricket;
  return ccwLoop([atAlong(wall, piece.bandLo, 0), atAlong(wall, piece.bandHi, 0), atAlong(wall, piece.bandHi, cricket.ridge.backEnd), atAlong(wall, piece.bandLo, cricket.ridge.backEnd)]);
};

/** A cricket as a wedge: against a face it keeps its embed strip whole. */
const cricketWedge = (cricket: CricketPiece): Wedge => ({piece: cricket.piece, promotes: false, embed: cricket.ridge.back.kind === 'face' ? embedStrip(cricket) : undefined});

/**
 * Spec decision 8: the piece's band rectangle, extruded from the plate upward and trimmed below every piece plane,
 * above the plate and to the island's footprint, with Manifold operations; then tagged on its final mesh by matching
 * each triangle to the part's generating planes (journal decision 45). A piece with nothing left is a hard error
 * naming the fixture, storey and line (journal decision 73). The storey's cuts are then subtracted (covered-storey roofs
 * decision 23): their faces are Internal generating planes. A cutter starts above the plate, so the layer on the plate always
 * stays.
 */
function gablePiece(ctx: PartContext, plan: StoreyPlan, cut: PlanCut, k: number, {piece, promotes, embed}: Wedge): RawPart {
  const {wasm} = ctx;
  const b = plan.building;
  const w = piece.wall;
  const comp = b.comps[w.comp];
  const name = `gable piece ${k} (${piece.label})`;
  const empty = (why: string): Error => new Error(`${plan.label} storey ${plan.storey}: ${name} is empty: ${why}`);
  const far = pieceFar(b, piece);
  const rect = ccwLoop(pieceRect(b, piece));
  // The piece's top is the lowest of its planes; no plane reaches above its own highest corner.
  const H = Math.min(...piece.planes.map(id => Math.max(...rect.map(p => planeAt(b.planes[id], p)))));
  if (!(H > SHELL_TOLERANCE_CM)) throw empty(`its planes rise ${H} cm at most over its band`);

  const solid = withSections<Mesh | 'trimmed'>(keep => {
    let m = keep(keep(keep(new wasm.CrossSection([rect.map(toVec2)])).extrude(H + 10)).translate([0, 0, plan.plate]));
    for (const id of piece.planes) {
      const pl = b.planes[id];
      const L = Math.hypot(pl.gx, pl.gy, 1);
      m = keep(m.trimByPlane([pl.gx / L, pl.gy / L, -1 / L], -(plan.plate + pl.c) / L));
    }
    m = keep(m.trimByPlane([0, 0, 1], plan.plate));
    // Holed roof decision 26: trimmed to the island with its holes, so no piece reaches into a courtyard. A cricket against a face keeps its embed
    // strip whole, so its back face lies inside the face it protects even where that face stands on the island's edge (decision 33).
    const island = regionOf(wasm, keep, compLoops(comp), 'EvenOdd');
    const strip = embed ? regionOf(wasm, keep, [embed], 'Positive') : undefined;
    const footing = strip ? keep(island.add(strip)) : island;
    const foot = keep(keep(footing.extrude(H + 30)).translate([0, 0, plan.plate - 10]));
    m = keep(m.intersect(foot));
    if (m.isEmpty()) return 'trimmed';
    return subtractCutters(cut, keep, pendingFaces(0).face, partName(plan, name), m).getMesh();
  });
  if (solid === 'trimmed') throw empty('nothing is left after the trims');
  const mesh = solid;

  const fromManifold: TriSoup = {...soupOf(mesh), faceIDs: []};
  const {positions} = fromManifold;

  const gens = gableGenerating(plan, piece, far, cut.cutters.flatMap(loops => cutPlanes(plan, loops)), promotes);

  // Tagged on Manifold's final mesh, then welded and snapped with its faceIDs before `ofMesh` (spec decision 11). A
  // triangle on a wall-line plane is divided at its Gable zone ends first (journal decision 80).
  const id = ctx.parts.length;
  const fullName = partName(plan, name);
  // Generating index and tag -> faceID. Keyed by kind, wall and plane id, not by identity, so each Gable zone keeps
  // its own wall's provenance (journal decision 96 keys identity by plane, which would merge two walls' zones).
  const ids = new Map<string, number>();
  const raw: TriSoup = {positions: [...positions], tris: [], faceIDs: []};
  for (let t = 0; t < fromManifold.tris.length / 3; t++) {
    const gi = matchGenerating(fullName, fromManifold, t, gens);
    const corners = [0, 1, 2].map(j => fromManifold.tris[3 * t + j]);
    const pieces = divideAtZoneEnds(corners.map(v => vertexOf(positions, v)), gens[gi], plan.storey);
    for (const {tri, tag} of pieces) {
      const key = `${gi}|${tag.kind}|w${tag.wall}|p${tag.plane}`;
      let f = ids.get(key);
      if (f === undefined) {
        f = addFace(ctx.tags, {...tag, part: id}, gens[gi].plane);
        ids.set(key, f);
      }
      if (pieces.length === 1) {
        raw.tris.push(...corners);
      } else {
        const start = raw.positions.length / 3;
        for (const p of tri) raw.positions.push(p[0], p[1], p[2]);
        raw.tris.push(start, start + 1, start + 2);
      }
      raw.faceIDs.push(f);
    }
  }
  return finishPart(ctx, plan, 'gable', name, raw);
}

/** The index of the island of `plan.wallBuilding` that holds the roof island `roof`: the plate Rings are Rings of the storey, so one does. */
function wallIslandOf(plan: StoreyPlan, roof: Comp): number {
  const home = plan.wallBuilding.comps.findIndex(prism => insideIsland(prism, roof.outer[0], true));
  if (home < 0) throw new Error(`${plan.label} storey ${plan.storey}: a roof island lies on no island of the wall outline`);
  return home;
}

/**
 * Covered-storey roofs decisions 3, 5 and 9 to 11: one wall prism per island of the wall outline; one hip solid per island
 * of the roof outline and one solid per gable piece, a rise's included, where the island's roof is kept (`plan.drops`).
 * Each wall prism is followed by the hip solids of the roof islands that stand on its island, which fixes the order raw
 * parts are issued in, so part ids and faceIDs. Decisions 17 and 23: the roof parts are cut by `plan.cuts`, and a wedge
 * ended at depth 0 (`farDist` 0, wholly hidden) builds no part. The crickets are the second union's (`buildCrickets`, decision 36).
 */
export function buildStoreyParts(ctx: PartContext, plan: StoreyPlan): RawPart[] {
  const out: RawPart[] = [];
  const cut = planCut(ctx.wasm, plan);
  const homes = plan.building.comps.map(roof => wallIslandOf(plan, roof));
  plan.wallBuilding.comps.forEach((prism, wi) => {
    out.push(wallPrism(ctx, plan, wi, prism));
    plan.building.comps.forEach((roof, ci) => { if (homes[ci] === wi && plan.drops[ci] === 'kept') out.push(hipSolid(ctx, plan, cut, ci, roof)); });
  });
  out.push(...wedgeParts(ctx, plan, cut, storeyPieces(plan).map(storeyWedge), 0));
  return out;
}

/** Raw parts for `wedges`, numbered from `first`, of the island kept: none for a wedge ended at depth 0. */
function wedgeParts(ctx: PartContext, plan: StoreyPlan, cut: PlanCut, wedges: readonly Wedge[], first: number): RawPart[] {
  return wedges.flatMap((wedge, k) => (plan.drops[wedge.piece.wall.comp] !== 'kept' || wedge.piece.farDist <= 0 ? [] : [gablePiece(ctx, plan, cut, first + k, wedge)]));
}

/**
 * Covered-storey roofs decisions 33 and 36: the raw parts of `plan`'s crickets, one gable piece each, cut as every roof part is, numbered
 * after the storey's own pieces. The second union adds these alone.
 */
export function buildCrickets(ctx: PartContext, plan: StoreyPlan): RawPart[] {
  return wedgeParts(ctx, plan, planCut(ctx.wasm, plan), cricketsOfPlan(plan).map(cricketWedge), storeyPieces(plan).length);
}
