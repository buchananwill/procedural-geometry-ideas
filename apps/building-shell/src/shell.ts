// The pipeline's one entry point: the four-step model end to end, from a fixture to its BuildingShell (spec decision
// 33). Steps 1 to 3 are `union.ts`'s; step 4 lays faces, Edges and vertices on the final mesh only.
import {BuildOptions, DEFAULT_BUILD_OPTIONS} from './build-options.ts';
import {EdgeAssembly, EdgeKind, NEW_EDGE_KINDS, ShellEdge, facesAndEdgesOf} from './edges.ts';
import type {FaceAssembly, ShellFace} from './faces.ts';
import {swallowedIslands} from './cover.ts';
import {ShellFixture, internalRings} from './fixture.ts';
import {pointSinks} from './point-sinks.ts';
import {SourceSpan, faceSources, makeSourceSpans} from './provenance.ts';
import {Wasm, getManifold} from './manifold.ts';
import {StoreyPlan, cricketsOf, planStoreys} from './storey.ts';
import type {Vec3} from './tags.ts';
import {ShellUnion, unionStaged} from './union.ts';
import {ShellVertex, vertexRecords} from './vertices.ts';

export {DEFAULT_BUILD_OPTIONS} from './build-options.ts';
export type {BuildOptions} from './build-options.ts';

/** One island of a storey's roof Building: the storey, and the island's index among that plan's islands. */
export interface PlateIslandRef { storey: number; island: number }

/** One piece of a storey's roof cut off above the storeys over it (covered-storey roofs decision 25): its storey. */
export interface StrandedPiece { storey: number }

export interface ShellReport {
  conflicts: string[];
  survivingInternal: number;
  unclassifiedEdges: number;
  cheeks: number;
  /**
   * Journal decision 272: the tucks the union left, each labelled `Tuck` on both its layers: per plane, the
   * edge-connected regions of one layer.
   */
  tucks: number;
  /** The new edge kinds (spec decision 21) this shell emits on a ShellEdge, in the spec's order. */
  newEdgeKinds: EdgeKind[];
  /** Journal decision 65: every name this shell uses where the C++ net has no precedent. */
  newConventions: string[];
  /**
   * Journal decisions 261 and 262: the warning that fully internal Rings were dropped from the solve, as the model index
   * of each, ascending (`internalRings`); empty when none was. A dropped Ring builds nothing, and no other Ring is
   * renumbered: a shell from `input@2` names the file's own model indices (`withFileModelIndices`).
   */
  droppedRings: number[];
  /**
   * Covered-storey roofs decisions 10 and 11: the warning that plate islands lie under a lower storey's kept roof, as the
   * storey and island of each, in storey then island order; empty when none does. A swallowed island builds no roof part,
   * and its wall prisms are built.
   */
  swallowed: PlateIslandRef[];
  /**
   * Covered-storey roofs decision 25 (BSA.D388): the warning that pieces of a storey's roof are cut off above the storeys
   * over it and touch none of its plate, one entry per piece, storey ascending; empty when none is. No geometry changes.
   */
  stranded: StrandedPiece[];
  /**
   * Covered-storey roofs decision 77 (BSA.D425): the warning that points of the roof nothing drains from remain, one per sink, its least
   * vertex (x, then y, then z) snapped to the 1/1024 cm grid, in that order; empty when none does. The drainage principle reads edges, so
   * crickets can leave such a point; curing it is deferred. No geometry changes.
   */
  pointSinks: Vec3[];
}

export interface BuildingShell {
  fixture: string;
  faces: ShellFace[];
  edges: ShellEdge[];
  vertices: ShellVertex[];
  report: ShellReport;
}

/** Journal decision 77: the C++ makes a cheek a Gable over no run, so a Cheek face of its own kind is new. */
export const CONVENTION_CHEEK = 'Cheek faces';

/**
 * Spec decision 33 as amended (journal decision 90): a corner between two Rings is named by its geometry, while the C++
 * net calls it `RingJunction`. Rings are rectangles, so every `InternalCorner` lies between two Rings.
 */
export const CONVENTION_CORNER_BY_GEOMETRY = 'InternalCorner between Rings, named by geometry (C++: RingJunction)';

/** `one` where `count` is 1, `many` otherwise: the grammatical number of a warning's subject. */
export const byCount = (count: number, one: string, many: string): string => (count === 1 ? one : many);

/** Names as the warnings list them: `a`, `a and b`, `a, b and c`. */
const joinNames = (names: readonly string[]): string => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * Journal decisions 261 and 262: the report's warning in words, naming each dropped Ring by the index `droppedRings`
 * gives it; null when no Ring was dropped.
 */
export function droppedRingsWarning(droppedRings: readonly number[]): string | null {
  const n = droppedRings.length;
  if (!n) return null;
  return `${byCount(n, 'Ring', 'Rings')} ${joinNames(droppedRings.map(String))} ${byCount(n, 'is', 'are')} fully internal and dropped from the solve: ${byCount(n, 'it builds', 'they build')} nothing`;
}

/**
 * Covered-storey roofs decision 11: the report's warning in words, naming each swallowed plate island by its storey and
 * index; null when none was swallowed.
 */
export function swallowedWarning(swallowed: readonly PlateIslandRef[]): string | null {
  const n = swallowed.length;
  if (!n) return null;
  const list = joinNames(swallowed.map(({storey, island}) => `island ${island} of storey ${storey}`));
  return `${list} ${byCount(n, 'lies', 'lie')} under a lower storey's roof: ${byCount(n, 'it builds', 'they build')} no roof`;
}

/**
 * Covered-storey roofs decision 25: the report's warning in words, naming the storey of each stranded piece of roof; null when
 * none is stranded.
 */
export function strandedWarning(stranded: readonly StrandedPiece[]): string | null {
  const n = stranded.length;
  if (!n) return null;
  const list = joinNames(stranded.map(({storey}) => `a piece of storey ${storey}'s roof`));
  return `${list} ${byCount(n, 'is', 'are')} cut off above an upper storey: ${byCount(n, 'it touches', 'they touch')} no plate`;
}

/** A BuildingShell with the intermediate records it was read from, for tests and the viewer. */
export interface ShellBuild {
  shell: BuildingShell;
  union: ShellUnion;
  faces: FaceAssembly;
  edges: EdgeAssembly;
  /** Per face: the spans `makeSourceSpans` reads for it, in the fixture's own Ring indices; [] for every kind but Wall and Gable. */
  spans: SourceSpan[][];
  /** Covered-storey roofs decision 36: the first union's shell, every cricket left out; `shell` itself where the build has no cricket. */
  cricketFree: BuildingShell;
}

function report(fixture: ShellFixture, u: ShellUnion, faces: ShellFace[], edges: ShellEdge[], vertices: ShellVertex[]): ShellReport {
  const emitted = new Set<EdgeKind>(edges.map(e => e.kind));
  const newConventions: string[] = [];
  if (faces.some(f => f.tag.kind === 'Cheek')) newConventions.push(CONVENTION_CHEEK);
  if (edges.some(e => e.kind === 'InternalCorner')) newConventions.push(CONVENTION_CORNER_BY_GEOMETRY);
  return {
    conflicts: u.conflicts,
    survivingInternal: u.survivingInternal,
    unclassifiedEdges: edges.filter(e => e.kind === 'Unclassified').length,
    // Journal decision 101: the Cheek ShellFaces, as spec decision 30 names them.
    cheeks: faces.filter(f => f.tag.kind === 'Cheek').length,
    tucks: u.tuck.tucks,
    newEdgeKinds: NEW_EDGE_KINDS.filter(k => emitted.has(k)),
    newConventions,
    droppedRings: internalRings(fixture),
    swallowed: swallowedIslands(u.plans),
    stranded: u.stranded,
    pointSinks: pointSinks({faces, edges, vertices}),
  };
}

/**
 * Step 4 on a union already taken: faces (decision 18), Edges (19 to 21), face provenance and vertices. `cricketFree` is the shell of the
 * build's first union (`unionStaged`), which a union that holds crickets must be given (BSA.D461, F8); undefined where the union holds none, and
 * the build's cricket-free shell is then the shell itself.
 */
export function buildShellFromUnion(fixture: ShellFixture, u: ShellUnion, cricketFree: BuildingShell | undefined): ShellBuild {
  if (!cricketFree && cricketsOf(u.plans).length) throw new Error(`${fixture.name}: the union holds crickets, so the shell of the first union, with none, must be given`);
  const {asm, reg, ea} = facesAndEdgesOf(u, fixture.storeyHeight);
  // Cell removal decisions 20 to 28: each Wall and Gable face's sources, read from the fixture's Ring rectangles.
  const spansOf = makeSourceSpans(fixture);
  const spans = asm.faces.map(spansOf);
  for (const face of asm.faces) face.sources = faceSources(face, spans[face.id]);
  const vertices = vertexRecords(u, asm, ea, reg);
  const shell: BuildingShell = {fixture: fixture.name, faces: asm.faces, edges: ea.edges, vertices, report: report(fixture, u, asm.faces, ea.edges, vertices)};
  return {shell, union: u, faces: asm, edges: ea, spans, cricketFree: cricketFree ?? shell};
}

/** `unionStaged`'s reader of a build's first union (`read`): its shell, which holds no cricket, so it takes no cricket-free shell. */
export const readFirstUnion = (fixture: ShellFixture) => (first: ShellUnion): BuildingShell => buildShellFromUnion(fixture, first, undefined).shell;

/** Every step of the four-step model on already-planned storeys of `fixture`, with its intermediate records: the unions are `unionStaged`'s, so a union that holds crickets is given its cricket-free shell. */
export function buildShellFromPlans(wasm: Wasm, fixture: ShellFixture, plans: StoreyPlan[], options: BuildOptions = DEFAULT_BUILD_OPTIONS): ShellBuild {
  const staged = unionStaged(wasm, fixture.name, plans, readFirstUnion(fixture), options);
  return buildShellFromUnion(fixture, staged.union, staged.cricketFree);
}

/** Every step of the four-step model on one fixture, with its intermediate records. */
export async function buildShellDetailed(fixture: ShellFixture, options: BuildOptions = DEFAULT_BUILD_OPTIONS): Promise<ShellBuild> {
  return buildShellFromPlans(await getManifold(), fixture, planStoreys(fixture), options);
}

/** Spec decision 33: the pipeline's one entry point. */
export async function buildShell(fixture: ShellFixture, options: BuildOptions = DEFAULT_BUILD_OPTIONS): Promise<BuildingShell> {
  return (await buildShellDetailed(fixture, options)).shell;
}
