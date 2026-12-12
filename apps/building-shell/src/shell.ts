// The pipeline's one entry point: the four-step model end to end, from a fixture to its BuildingShell (spec decision
// 33). Steps 1 to 3 are `union.ts`'s; step 4 lays faces, Edges, Cells, NetEdges and vertices on the final mesh only.
import {CellNet, FrameTable, ShellCell, layCells, onLattice, vertexRecords} from './cells.ts';
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {EdgeAssembly, EdgeKind, NEW_EDGE_KINDS, NetEdge, ShellEdge, ShellVertex, buildShellEdges, makeVertexRegistry} from './edges.ts';
import {FaceAssembly, ShellFace, assembleFaces, reduceFaceLoops} from './faces.ts';
import {swallowedIslands} from './cover.ts';
import {ShellFixture, internalRings} from './fixture.ts';
import {compareSources, makeSourceSpans} from './provenance.ts';
import {Wasm, getManifold} from './manifold.ts';
import type {AlongAxis} from './storey.ts';
import {ShellUnion, unionShell} from './union.ts';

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
   * Journal decision 272: the tucks the union left, each labelled `Tuck` on both its layers and given no Cells: per
   * plane, the edge-connected regions of one layer.
   */
  tucks: number;
  partialCells: number;
  /** The new edge kinds (spec decision 21) this shell emits, on a ShellEdge or a NetEdge, in the spec's order. */
  newEdgeKinds: EdgeKind[];
  /** Journal decision 65: every name this shell uses where the C++ net has no precedent. */
  newConventions: string[];
  /**
   * Journal decisions 261 and 262: the warning that fully internal Rings were dropped from the solve, as the model index
   * of each, ascending (`internalRings`); empty when none was. A dropped Ring builds nothing, and no other Ring is
   * renumbered: a shell from `input@1` names the file's own model indices (`withFileModelIndices`).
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
}

export interface BuildingShell {
  fixture: string;
  faces: ShellFace[];
  edges: ShellEdge[];
  netEdges: NetEdge[];
  vertices: ShellVertex[];
  cells: ShellCell[];
  report: ShellReport;
}

/** Journal decision 65: the C++ net has no underside Cells, so their interior sides' `RoofInterior` is new. */
export const CONVENTION_UNDERSIDE_ROOF_INTERIOR = 'RoofInterior on Underside faces';
/** Journal decision 77: the C++ makes a cheek a Gable over no run, so a Cheek face of its own kind is new. */
export const CONVENTION_CHEEK = 'Cheek faces';

/**
 * Spec decision 33 as amended (journal decision 90): a corner between two Rings is named by its geometry, while the C++
 * net calls it `RingJunction`. Rings are rectangles, so every `InternalCorner` lies between two Rings.
 */
export const CONVENTION_CORNER_BY_GEOMETRY = 'InternalCorner between Rings, named by geometry (C++: RingJunction)';

/**
 * Journal decision 96, F5: roof lines are cut exactly, where the C++ net staircases them on whole plan Cells. Listed
 * whenever a Roof Cell is cut by a Hip, Valley or Ridge ShellEdge.
 */
export const CONVENTION_ROOF_LINES_CUT = 'Roof lines cut exactly (C++: staircase)';

/** The ShellEdge kinds whose exact cut the C++ staircases. */
export const ROOF_LINE_KINDS: readonly EdgeKind[] = ['Hip', 'Valley', 'Ridge'];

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
  frames: FrameTable;
}

/**
 * Whether a Roof Cell has a side on a Hip, Valley or Ridge ShellEdge running off the plan lattice: a line the C++
 * would staircase. A Cell side along a lattice line (a ridge on a Cell line) is no cut.
 */
function cutsRoofCell(faces: ShellFace[], net: CellNet, vertices: ShellVertex[], edges: ShellEdge[], cellSize: number): boolean {
  return net.netEdges.some(n => {
    if (n.shellEdge < 0 || !ROOF_LINE_KINDS.includes(edges[n.shellEdge].kind)) return false;
    if (!n.cells.some(c => faces[net.cells[c].face].tag.kind === 'Roof')) return false;
    const a = vertices[n.v[0]].p, b = vertices[n.v[1]].p;
    const along = (ax: AlongAxis): boolean => Math.abs(a[ax] - b[ax]) <= SHELL_TOLERANCE_CM && onLattice(a[ax], cellSize);
    return !along(0) && !along(1);
  });
}

function report(fixture: ShellFixture, u: ShellUnion, faces: ShellFace[], edges: ShellEdge[], net: CellNet, vertices: ShellVertex[]): ShellReport {
  const cellSize = fixture.cellSize;
  const emitted = new Set<EdgeKind>([...edges.map(e => e.kind), ...net.netEdges.map(n => n.kind)]);
  const newConventions: string[] = [];
  const undersideInterior = net.netEdges.some(n => n.shellEdge < 0 && n.cells.some(c => faces[net.cells[c].face].tag.kind === 'Underside'));
  if (undersideInterior) newConventions.push(CONVENTION_UNDERSIDE_ROOF_INTERIOR);
  if (faces.some(f => f.tag.kind === 'Cheek')) newConventions.push(CONVENTION_CHEEK);
  if (edges.some(e => e.kind === 'InternalCorner')) newConventions.push(CONVENTION_CORNER_BY_GEOMETRY);
  if (cutsRoofCell(faces, net, vertices, edges, cellSize)) newConventions.push(CONVENTION_ROOF_LINES_CUT);
  return {
    conflicts: u.conflicts,
    survivingInternal: u.survivingInternal,
    unclassifiedEdges: edges.filter(e => e.kind === 'Unclassified').length,
    // Journal decision 101: the Cheek ShellFaces, as spec decision 30 names them.
    cheeks: faces.filter(f => f.tag.kind === 'Cheek').length,
    tucks: u.tuck.tucks,
    partialCells: net.cells.filter(c => !c.whole).length,
    newEdgeKinds: NEW_EDGE_KINDS.filter(k => emitted.has(k)),
    newConventions,
    droppedRings: internalRings(fixture),
    swallowed: swallowedIslands(u.plans),
    stranded: u.stranded,
  };
}

/** Step 4 on a union already taken: faces (decision 18), Edges (19 to 21), Cells (22 to 25), NetEdges and vertices. */
export function buildShellFromUnion(wasm: Wasm, fixture: ShellFixture, u: ShellUnion): ShellBuild {
  const asm = assembleFaces(u);
  const reg = makeVertexRegistry();
  const ea = buildShellEdges(u, asm, reg, fixture.storeyHeight);
  reduceFaceLoops(asm, u.mesh.positions, v => ea.endpoints.has(v));
  // Spec decision 23 as amended (journal decision 130): each Wall and Gable face's Ring-side spans, read from the
  // fixture's rectangles; the Cells are cut at their ends, and each face lists its Cells' distinct sources.
  const spansOf = makeSourceSpans(fixture);
  const spans = asm.faces.map(spansOf);
  const net = layCells(wasm, u, asm, ea, reg, fixture.cellSize, spans);
  for (const face of asm.faces) {
    const mine = net.cells.flatMap(c => (c.face === face.id && c.source ? [c.source] : []));
    face.sources = mine.filter((s, i) => mine.findIndex(t => compareSources(s, t) === 0) === i).sort(compareSources);
  }
  const vertices = vertexRecords(u, asm, ea, reg, net.cells);
  const shell: BuildingShell = {
    fixture: fixture.name,
    faces: asm.faces,
    edges: ea.edges,
    netEdges: net.netEdges,
    vertices,
    cells: net.cells,
    report: report(fixture, u, asm.faces, ea.edges, net, vertices),
  };
  return {shell, union: u, faces: asm, edges: ea, frames: net.frames};
}

/** Every step of the four-step model on one fixture, with its intermediate records. */
export async function buildShellDetailed(fixture: ShellFixture): Promise<ShellBuild> {
  const wasm = await getManifold();
  return buildShellFromUnion(wasm, fixture, await unionShell(fixture));
}

/** Spec decision 33: the pipeline's one entry point. */
export async function buildShell(fixture: ShellFixture): Promise<BuildingShell> {
  return (await buildShellDetailed(fixture)).shell;
}
