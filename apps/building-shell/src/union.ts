// Steps 2 and 3 of the four-step model: the storeys' raw parts, stacked at their storey heights, go through one
// `Manifold.union` (spec decision 12), and every output triangle's tag is its faceID's (13), re-tagged where
// coplanar raw faces overlap (14, 15). Between the union and the re-tag pass, the output is cleaned (`clean.ts`,
// journal decision 101, F36): edges shorter than `CLEAN_TOLERANCE_CM` collapse. Nothing else removes geometry. The
// cleaned mesh is then imprinted with the winner boundaries (`imprint.ts`, spec decision 15 as amended, journal
// decision 111) before any tag is decided.
import type {Box, ErrorStatus, Manifold} from 'manifold-3d';
import {withCutsAndEnds} from './bury.ts';
import {BuildOptions, DEFAULT_BUILD_OPTIONS} from './build-options.ts';
import {CleanStats, NO_CLEAN, cleanMesh, meshOf} from './clean.ts';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {withCrickets} from './cricket.ts';
import {heldCrickets} from './cricket-guard.ts';
import {withDrops} from './cover.ts';
import type {ShellFixture} from './fixture.ts';
import {Wasm, getManifold, soupManifold, withSections} from './manifold.ts';
import {facesAndEdgesOf} from './edges.ts';
import {errorMessage} from './errors.ts';
import {ShellMesh, triArea} from './mesh.ts';
import {ImprintStats, imprintRegions} from './imprint.ts';
import {RegionModel, makeRegionModel} from './regions.ts';
import type {StrandedPiece} from './shell.ts';
import {PartContext, RawPart, StoreyPlan, buildCrickets, buildStoreyParts, cricketsOf, makePartContext, planStoreys} from './storey.ts';
import {FaceTag, Plane3, ShellTags, Vec3, identityKey, makeShellTags, planeLabel, tagLabel} from './tags.ts';
import type {TroughShell} from './trough.ts';
import {TuckModel, TuckStats, cutTucks, findTucks, labelTucks} from './tuck.ts';
import {pointAt} from './vec3.ts';

export {RETAG_SLACK_CM, prepareRawTri, rawTriHolds} from './regions.ts';
export type {RawTri, RawTriEdge} from './regions.ts';


export interface ShellUnion {
  label: string;
  /** Manifold's status of the union. */
  status: ErrorStatus;
  /** Every directed edge of the output is matched by exactly one reverse edge. */
  closed: boolean;
  /** The output manifold's genus (spec decision 32 as amended). */
  genus: number;
  /**
   * The union's output after the cleaning (journal decision 101, F36), the imprint (journal decision 111) and the cut
   * along every tuck's outline (journal decision 272): what the re-tag pass and step 4 read.
   */
  mesh: ShellMesh;
  /**
   * Manifold's union as it came out, before the cleaning, imprint and re-tag (journal decision 131): the golden set's
   * boolean stage, so the port can tell a difference in the boolean from one in its raw parts.
   */
  boolean: ShellMesh;
  /** What the cleaning merged and dropped. */
  clean: CleanStats;
  /** What the imprint cut and added. */
  imprint: ImprintStats;
  /** Journal decision 272: the tucks found and labelled, and what cutting along their outlines did. */
  tuck: TuckStats;
  tags: ShellTags;
  /** Every raw part before the union, still addressable (spec decision 29's raw mode). */
  parts: RawPart[];
  plans: StoreyPlan[];
  /** Per output triangle: its tag after the re-tag pass, a tuck's layers then labelled `Tuck` (journal decision 272). */
  triTags: FaceTag[];
  /** Spec decision 15: every coplanar conflict, with its label, plane and both tags. */
  conflicts: string[];
  /** Spec decision 17: output triangles whose faceID is Internal. */
  survivingInternal: number;
  /** Surviving Cheek identities with area above `SHELL_TOLERANCE_CM`². */
  cheeks: number;
  /** Covered-storey roofs decision 25: the pieces of a storey's roof cut off above the storeys over it, storey ascending. */
  stranded: StrandedPiece[];
}

/** What the union alone yields. */
export type UnionPartsResult = Pick<ShellUnion, 'status' | 'closed' | 'genus' | 'mesh' | 'boolean' | 'clean'>;

/** What the re-tag pass yields. */
export type RetagResult = Pick<ShellUnion, 'triTags' | 'conflicts'>;

/** An output mesh with its re-tagged triangles and each faceID's plane: all the area measures need. */
export type TaggedMesh = Pick<ShellUnion, 'mesh' | 'triTags' | 'tags'>;

/** Spec decision 11: a raw part enters Manifold through `ofMesh`; a refusal is a hard error naming the part. */
export const partManifold = (wasm: Wasm, part: RawPart): Manifold => soupManifold(wasm, part.soup, part.name);

function isClosed(tris: Uint32Array): boolean {
  const half = new Map<string, number>();
  for (let t = 0; t < tris.length / 3; t++) {
    for (let j = 0; j < 3; j++) {
      const k = `${tris[3 * t + j]},${tris[3 * t + (j + 1) % 3]}`;
      half.set(k, (half.get(k) ?? 0) + 1);
    }
  }
  for (const [k, n] of half) {
    const [a, b] = k.split(',');
    if (n !== 1 || half.get(`${b},${a}`) !== 1) return false;
  }
  return true;
}

/**
 * The one union over every raw part, then the cleaning, which reads each faceID's generating plane in `planes` to
 * find zero-volume sheets (journal decision 122, G1). Every Manifold it makes is freed, whether or not a part is
 * refused.
 */
export function unionParts(wasm: Wasm, parts: RawPart[], planes: readonly Plane3[]): UnionPartsResult {
  const ms: Manifold[] = [];
  let u: Manifold | undefined;
  try {
    for (const p of parts) ms.push(partManifold(wasm, p));
    u = wasm.Manifold.union(ms);
    const status = u.status();
    // numProp is 3, so the output has no property seams and no merge vectors.
    const raw = meshOf(u.getMesh());
    // A union Manifold refuses is reported as it stands, uncleaned.
    if (status !== 'NoError') {
      return {status, closed: raw.tris.length > 0 && isClosed(raw.tris), genus: u.genus(), mesh: raw, boolean: raw, clean: {...NO_CLEAN}};
    }
    const {mesh, stats} = cleanMesh(raw, planes);
    const genus = mesh === raw ? u.genus() : remeshedGenus(wasm, mesh, 'cleaned');
    return {status, closed: mesh.tris.length > 0 && isClosed(mesh.tris), genus, mesh, boolean: raw, clean: stats};
  } finally {
    ms.forEach(m => m.delete());
    u?.delete();
  }
}

/**
 * Journal decisions 101 (F36) and 111 (F41): the cleaned mesh, and again the imprinted one, goes back through
 * `Manifold.ofMesh`, which must accept it as a closed manifold; its genus is that mesh's. A refusal is a hard error.
 */
function remeshedGenus(wasm: Wasm, mesh: ShellMesh, what: string): number {
  let m: Manifold;
  try {
    m = wasm.Manifold.ofMesh(new wasm.Mesh({numProp: 3, vertProperties: mesh.positions, triVerts: mesh.tris, faceID: mesh.faceIDs}));
  } catch (e) {
    throw new Error(`the ${what} union is no manifold: ${errorMessage(e)}`, {cause: e});
  }
  try {
    const status = m.status();
    if (status !== 'NoError') throw new Error(`the ${what} union is no manifold: ${status}`);
    return m.genus();
  } finally {
    m.delete();
  }
}

// ---- The re-tag pass (spec decision 15) ---------------------------------------------------------------------------

/**
 * Spec decision 15 as amended (journal decision 111): each output triangle is tagged by the winner at its centroid among
 * the raw triangles on its oriented plane that hold it, its own faceID's included only when they hold it. The imprint
 * has already cut the mesh so that every non-Internal triangle lies within one winning region. A centroid no raw face holds keeps
 * its faceID's tag. An Internal triangle is never imprinted, so it is judged whole, never at its centroid (BSA.D404): it takes a
 * real face's tag only where that face holds all of it, and otherwise stays Internal, to be counted as a survivor.
 */
export function retagPass(label: string, mesh: ShellMesh, model: RegionModel): RetagResult {
  const {table, planes} = model.tags;
  const conflicts = new Set<string>();
  const triTags: FaceTag[] = [];
  const P = mesh.positions;
  for (let t = 0; t < mesh.tris.length / 3; t++) {
    const f = mesh.faceIDs[t];
    const own = table[f];
    if (!own) throw new Error(`${label}: output triangle ${t} carries faceID ${f}, which no raw part issued`);
    const corners = [0, 1, 2].map(j => pointAt(P, mesh.tris[3 * t + j]));
    const mean = (ax: number): number => (corners[0][ax] + corners[1][ax] + corners[2][ax]) / 3;
    // An Internal triangle a real face holds whole is that face: the rim a cut leaves lies under the wall that covers it, so Manifold's pick of the coplanar overlap's faceID is no leak.
    const held = own.kind === 'Internal' ? model.holdersOfTriangle(f, corners) : model.holdersAt(f, [mean(0), mean(1), mean(2)]);
    const ranked = held.length ? held : [own];
    const winner = ranked[0];
    for (const loser of ranked.slice(1)) conflicts.add(`${label}: ${planeLabel(planes[f])}: ${tagLabel(winner)} over ${tagLabel(loser)}`);
    triTags.push(winner);
  }
  return {triTags, conflicts: [...conflicts].sort()};
}

// ---- Measures -----------------------------------------------------------------------------------------------------

/** Total output area whose (re-tagged) tag satisfies `pred`. */
export function taggedArea(u: TaggedMesh, pred: (t: FaceTag) => boolean): number {
  let s = 0;
  u.triTags.forEach((tag, t) => { if (pred(tag)) s += triArea(u.mesh, t); });
  return s;
}

/** Output area per identity, for every identity whose tag satisfies `pred`. */
export function areaByIdentity(u: TaggedMesh, pred: (t: FaceTag) => boolean): Map<string, number> {
  const out = new Map<string, number>();
  u.triTags.forEach((tag, t) => {
    if (!pred(tag)) return;
    const k = identityKey(tag, u.tags.planes[u.mesh.faceIDs[t]], u.tags.clusters);
    out.set(k, (out.get(k) ?? 0) + triArea(u.mesh, t));
  });
  return out;
}

// ---- The stranded check (covered-storey roofs decision 25) -------------------------------------------------------------

/** Whether a stranded remainder's box is a real piece that stands off storey n's plate: thicker than the shell's tolerance every way, its lowest point above the plate. */
const standsOffPlate = ({min, max}: Box, plate: number): boolean =>
  Math.min(max[0] - min[0], max[1] - min[1], max[2] - min[2]) > SHELL_TOLERANCE_CM && min[2] > plate + SHELL_TOLERANCE_CM;

/**
 * Decision 25: each connected piece of storey n's roof parts less the parts of every storey above it that touches none of
 * storey n's plate, one entry per piece, storey ascending. A piece touches the plate where it reaches down to it, within
 * `SHELL_TOLERANCE_CM`; a piece no thicker than that in some direction is the round-off of a shared face, no piece. Reads
 * the raw parts and changes nothing.
 */
export function strandedPieces(wasm: Wasm, plans: readonly StoreyPlan[], parts: readonly RawPart[]): StrandedPiece[] {
  return withSections(keep => [...plans].sort((p, q) => p.storey - q.storey).flatMap(plan => {
    const roof = parts.filter(part => part.storey === plan.storey && part.kind !== 'wallPrism');
    const over = parts.filter(part => part.storey > plan.storey);
    if (!roof.length || !over.length) return [];
    const solid = (list: readonly RawPart[]): Manifold => keep(wasm.Manifold.union(list.map(part => keep(partManifold(wasm, part)))));
    const left = keep(solid(roof).subtract(solid(over)));
    if (left.isEmpty()) return [];
    return left.decompose().map(piece => keep(piece).boundingBox())
      .filter(box => standsOffPlate(box, plan.plate))
      .map((): StrandedPiece => ({storey: plan.storey}));
  }));
}

// ---- Entry points --------------------------------------------------------------------------------------------------

/** No imprint: what a union Manifold refused reports. */
const NO_IMPRINT: ImprintStats = {split: 0, neighbours: 0, added: 0, boundaries: 0};

/**
 * Spec decision 15 as amended (journal decision 111): the cleaned union imprinted with every winner boundary. An
 * imprinted mesh must come back from `Manifold.ofMesh` as a closed manifold of the cleaned mesh's genus, or it is a
 * hard error naming the fixture.
 */
function imprintUnion(wasm: Wasm, label: string, cleaned: UnionPartsResult, model: RegionModel): UnionPartsResult & Pick<ShellUnion, 'imprint'> {
  if (cleaned.status !== 'NoError') return {...cleaned, imprint: NO_IMPRINT};
  const {mesh, stats} = imprintRegions(cleaned.mesh, model);
  if (mesh === cleaned.mesh) return {...cleaned, imprint: stats};
  let genus: number;
  try {
    genus = remeshedGenus(wasm, mesh, 'imprinted');
  } catch (e) {
    throw new Error(`${label}: ${errorMessage(e)}`, {cause: e});
  }
  if (genus !== cleaned.genus) throw new Error(`${label}: the imprint changed the genus from ${cleaned.genus} to ${genus}`);
  return {...cleaned, closed: isClosed(mesh.tris), genus, mesh, imprint: stats};
}

/**
 * Journal decision 272: the imprinted union cut along every tuck's outline (`tuck.ts`). A cut mesh must come back from
 * `Manifold.ofMesh` as a closed manifold of the imprinted mesh's genus, or it is a hard error naming the fixture.
 */
function cutTuckOutlines(wasm: Wasm, label: string, imprinted: UnionPartsResult, model: TuckModel, tags: ShellTags): UnionPartsResult & {cut: Omit<TuckStats, 'tucks'>} {
  const none = {split: 0, neighbours: 0, added: 0};
  if (imprinted.status !== 'NoError') return {...imprinted, cut: none};
  const {mesh, split, neighbours, added} = cutTucks(imprinted.mesh, model, tags);
  if (mesh === imprinted.mesh) return {...imprinted, cut: {split, neighbours, added}};
  let genus: number;
  try {
    genus = remeshedGenus(wasm, mesh, 'tuck-cut');
  } catch (e) {
    throw new Error(`${label}: ${errorMessage(e)}`, {cause: e});
  }
  if (genus !== imprinted.genus) throw new Error(`${label}: cutting the tucks changed the genus from ${imprinted.genus} to ${genus}`);
  const closed = isClosed(mesh.tris);
  if (!closed) throw new Error(`${label}: cutting the tucks left the mesh open`);
  return {...imprinted, closed, genus, mesh, cut: {split, neighbours, added}};
}

/**
 * Unions raw parts already built: the one union, the imprint, the cut along every tuck's outline, the re-tag pass, the
 * tucks labelled, the defect counts, and the stranded check (`strandedPieces`).
 */
export function unionRawParts(wasm: Wasm, label: string, plans: StoreyPlan[], parts: RawPart[], tags: ShellTags): ShellUnion {
  const model = makeRegionModel(parts, tags);
  const imprinted = imprintUnion(wasm, label, unionParts(wasm, parts, tags.planes), model);
  const tucks = imprinted.status === 'NoError' ? findTucks(imprinted.mesh, tags) : {planes: []};
  const {imprint} = imprinted;
  const {status, closed, genus, mesh, boolean, clean, cut} = cutTuckOutlines(wasm, label, imprinted, tucks, tags);
  const retagged = retagPass(label, mesh, model);
  const {conflicts} = retagged;
  const labelled = labelTucks(label, mesh, retagged.triTags, tucks);
  const {triTags} = labelled;
  const tuck: TuckStats = {tucks: labelled.tucks, ...cut};
  const survivingInternal = triTags.filter(t => t.kind === 'Internal').length;
  const cheeks = [...areaByIdentity({mesh, triTags, tags}, t => t.kind === 'Cheek').values()].filter(a => a > SHELL_TOLERANCE_CM ** 2).length;
  const stranded = status === 'NoError' ? strandedPieces(wasm, plans, parts) : [];
  return {label, status, closed, genus, mesh, boolean, clean, imprint, tuck, tags, parts, plans, triTags, conflicts, survivingInternal, cheeks, stranded};
}

/** What one build's two unions yield (decision 36): the final union, and the cricket-free shell the junctions were read off, as `read` made it; absent where the build has no cricket. */
export interface StagedUnion<TShell extends TroughShell> { union: ShellUnion; cricketFree?: TShell }

/** The storey height of already-planned storeys: a storey's plate stands that far over its floor. */
const storeyHeightOf = (plans: readonly StoreyPlan[]): number => plans[0].plate - plans[0].floor;

/** The faces and Edges of a union, step 4's first two parts: what the junctions are read from. */
export function readTroughShell(u: ShellUnion): TroughShell {
  const {asm, ea} = facesAndEdgesOf(u, storeyHeightOf(u.plans));
  return {faces: asm.faces, edges: ea.edges};
}

/** A part context, and a tag table of its own, holding the raw parts of every storey of `decided`, and no cricket's. */
function storeyContext(wasm: Wasm, decided: readonly StoreyPlan[]): PartContext {
  const ctx = makePartContext(wasm, makeShellTags());
  for (const plan of decided) buildStoreyParts(ctx, plan);
  return ctx;
}

/** The storeys as the pipeline decides them before any cricket (decisions 12 and 36): which islands build no roof, then each storey's cuts and wedge ends. */
export const decidedPlans = (wasm: Wasm, plans: StoreyPlan[]): StoreyPlan[] => withCutsAndEnds(wasm, withDrops(wasm, plans));

/** Decision 36's second union: the raw parts of every storey of `decided` and every cricket of `plans`, on a part context of their own, unioned. */
function unionCrickets(wasm: Wasm, label: string, decided: readonly StoreyPlan[], plans: StoreyPlan[]): ShellUnion {
  const ctx = storeyContext(wasm, decided);
  for (const plan of plans) buildCrickets(ctx, plan);
  return unionRawParts(wasm, label, plans, ctx.parts, ctx.tags);
}

/**
 * The backstop guard (decision 32, BSA.D461): the second union of the crickets `cricketFree`'s junctions give, unioned again, with each pass's held
 * crickets (`heldCrickets`) turned away, until none is held. Every pass refuses at least one more of a finite set of junctions, so the loop ends.
 * Undefined where no cricket is left: the build is then its first union.
 */
function guardedUnion(wasm: Wasm, label: string, decided: readonly StoreyPlan[], cricketFree: TroughShell): ShellUnion | undefined {
  const refused = new Set<string>();
  for (;;) {
    const plans = withCrickets(cricketFree, decided, refused);
    if (!cricketsOf(plans).length) return undefined;
    const union = unionCrickets(wasm, label, decided, plans);
    const held = union.status === 'NoError' ? heldCrickets(readTroughShell(union), union.parts, plans) : [];
    if (!held.length) return union;
    for (const key of held) refused.add(key);
  }
}

/**
 * Unions already-planned storeys in the order of covered-storey roofs decision 36: decides which islands build no roof, from
 * the bottom storey up (decision 12), then each storey's cuts and wedge ends, from the top storey down (`decidedPlans`), builds every raw
 * part, storey by storey as the plans come, and takes the first union, `unionRawParts`, which ends with the stranded check. The
 * junctions are the inverse ridges of that union's shell, as `read` makes it; each storey takes the crickets it owns, and the second
 * union (`guardedUnion`) adds their parts to the storeys' own, built afresh, so the first union's tag table holds no cricket's plane. A build with no
 * cricket is its first union, and so is a build whose `options` turn crickets off (decision 35): it reads no junction.
 */
export function unionStaged<TShell extends TroughShell>(wasm: Wasm, label: string, plans: StoreyPlan[], read: (first: ShellUnion) => TShell,
  options: BuildOptions = DEFAULT_BUILD_OPTIONS): StagedUnion<TShell> {
  const decided = decidedPlans(wasm, plans);
  const {parts, tags} = storeyContext(wasm, decided);
  const first = unionRawParts(wasm, label, decided, parts, tags);
  if (first.status !== 'NoError' || !options.crickets) return {union: first};
  const cricketFree = read(first);
  const union = guardedUnion(wasm, label, decided, cricketFree);
  return union ? {union, cricketFree} : {union: first};
}

/** Unions already-planned storeys (`unionStaged`): the final union alone. */
export const unionPlans = (wasm: Wasm, label: string, plans: StoreyPlan[]): ShellUnion => unionStaged(wasm, label, plans, readTroughShell).union;

/** Spec decisions 2, 12 to 17: every storey of the fixture planned, stacked and unioned in two stages (`unionStaged`). */
export async function unionShellStaged<TShell extends TroughShell>(fixture: ShellFixture, read: (first: ShellUnion) => TShell,
  options: BuildOptions = DEFAULT_BUILD_OPTIONS): Promise<StagedUnion<TShell>> {
  const wasm = await getManifold();
  return unionStaged(wasm, fixture.name, planStoreys(fixture), read, options);
}

/** Spec decisions 2, 12 to 17: every storey of the fixture planned, stacked and unioned: the final union alone. */
export async function unionShell(fixture: ShellFixture): Promise<ShellUnion> {
  return (await unionShellStaged(fixture, readTroughShell)).union;
}
