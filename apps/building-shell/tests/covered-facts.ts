// What covered-storey roofs predictions 48 to 53, 67 and 68 read of a shell, and how two shells are held to each other. A shell's `FixtureFacts` are its
// faces by kind, storey and plane, its Edge kind totals, its report's counters and its genus; the base's are committed in `covered-baseline.json`,
// measured at `afe94a6` by `scripts/export-covered-baseline.ts` from that commit's golden set, so a test compares the head with the base without
// checking the base out. Everything here is plain data and arithmetic: no build runs in this module.
import {z} from 'zod';
import {EDGE_KINDS} from '../src/edges.ts';
import type {EdgeKind} from '../src/edges.ts';
import {makeUnionFind} from '../src/halfedge.ts';
import type {ShellMesh} from '../src/mesh.ts';
import type {Pt} from '../src/roof/model.ts';
import {SHELL_KINDS, planeLabel, samePlane} from '../src/tags.ts';
import type {Plane3, ShellKind} from '../src/tags.ts';
import {dist3} from '../src/vec3.ts';
import {topHeight} from './top-surface.ts';

/** The base commit the baseline was measured at. */
export const BASE_COMMIT = 'afe94a6';

/** The areas of one plane's faces agree to this, in cm2 (prediction 50). */
export const AREA_AGREES_CM2 = 1;

/** The Edge kind totals agree to this, in cm (prediction 50). */
export const EDGE_LENGTH_AGREES_CM = 0.1;

const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

/** A shell as a golden file holds it, read for the facts below and no more: a `BuildingShell` satisfies it, and a golden `<name>.json` parses to it. */
export const ShellFileSchema = z.object({
  faces: z.array(z.object({tag: z.object({kind: z.enum(SHELL_KINDS), storey: z.number()}), normal: Vec3Schema, offset: z.number(), area: z.number()})),
  edges: z.array(z.object({kind: z.enum(EDGE_KINDS), a: Vec3Schema, b: Vec3Schema})),
  report: z.object({survivingInternal: z.number(), unclassifiedEdges: z.number(), cheeks: z.number(), tucks: z.number(), conflicts: z.array(z.string())}),
});

export type ShellFile = z.output<typeof ShellFileSchema>;

/** One face as the predictions read it: its kind and storey, its oriented plane and its area. */
export const FaceFactSchema = z.strictObject({kind: z.enum(SHELL_KINDS), storey: z.number().int(), n: Vec3Schema, d: z.number(), area: z.number()});

export type FaceFact = z.output<typeof FaceFactSchema>;

/** The report counters prediction 49 holds. */
export const CountersSchema = z.strictObject({survivingInternal: z.number().int(), unclassifiedEdges: z.number().int(), cheeks: z.number().int(), tucks: z.number().int()});

export type Counters = z.output<typeof CountersSchema>;

/** A sampled grid of the top surface over a fixture's plan: heights at the cell centres from `(x0, y0)` by `step`, `nx` by `ny`, row by row in y; null where nothing stands. */
export const TopGridSchema = z.strictObject({
  x0: z.number(), y0: z.number(), step: z.number(), nx: z.number().int(), ny: z.number().int(), heights: z.array(z.number().nullable()),
});

export type TopGrid = z.output<typeof TopGridSchema>;

export const FixtureFactsSchema = z.strictObject({
  genus: z.array(z.number()),
  counters: CountersSchema,
  conflicts: z.number().int(),
  faces: z.array(FaceFactSchema),
  edgeLengths: z.partialRecord(z.enum(EDGE_KINDS), z.number()),
  /** The top storey's `planStorey` rises as JSON, compared field by field (prediction 53); absent where the top storey builds none. */
  topRises: z.array(z.unknown()),
  /** The sampled top surface, for the fixtures prediction 68 reads. */
  topGrid: TopGridSchema.optional(),
});

export type FixtureFacts = z.output<typeof FixtureFactsSchema>;

export const BaselineSchema = z.strictObject({commit: z.literal(BASE_COMMIT), fixtures: z.record(z.string(), FixtureFactsSchema)});

export type Baseline = z.output<typeof BaselineSchema>;

const round = (v: number, places: number): number => Math.round(v * 10 ** places) / 10 ** places + 0;

/** The Edge kind totals of `shell`, in cm. */
export function edgeLengths(shell: Pick<ShellFile, 'edges'>): FixtureFacts['edgeLengths'] {
  const totals: Partial<Record<EdgeKind, number>> = {};
  for (const e of shell.edges) totals[e.kind] = (totals[e.kind] ?? 0) + dist3(e.a, e.b);
  return Object.fromEntries(Object.entries(totals).map(([kind, length]) => [kind, round(length, 3)]));
}

/** What a shell and its genus say of themselves; `topRises` and `topGrid` are the caller's. */
export function factsOfShell(shell: ShellFile, genus: readonly number[], topRises: readonly unknown[], topGrid?: TopGrid): FixtureFacts {
  const {survivingInternal, unclassifiedEdges, cheeks, tucks} = shell.report;
  return {
    genus: [...genus],
    counters: {survivingInternal, unclassifiedEdges, cheeks, tucks},
    conflicts: shell.report.conflicts.length,
    faces: shell.faces.map(f => ({kind: f.tag.kind, storey: f.tag.storey, n: f.normal, d: round(f.offset, 6), area: round(f.area, 3)})),
    edgeLengths: edgeLengths(shell),
    topRises: [...topRises],
    ...(topGrid ? {topGrid} : {}),
  };
}

/** A tuck is two coincident layers inside the solid, and Internal is never on an output: neither is on the visible shell (prediction 67's "hidden faces"). */
export const isVisibleKind = (kind: ShellKind): boolean => kind !== 'Tuck' && kind !== 'Internal';

/** The faces of one kind, storey and plane on each side, by area, ascending. */
export interface PlaneGroup { kind: ShellKind; storey: number; plane: Plane3; base: number[]; head: number[] }

/**
 * The faces of `base` and `head` grouped by kind, storey and plane (`samePlane`: normals within `PLANE_NORMAL_TOL`, offsets within `SHELL_TOLERANCE_CM`, joined
 * transitively), each group's areas ascending. A group holds the faces of one identity on one plane: two islands' faces on a plane are one group.
 */
export function planeGroups(base: readonly FaceFact[], head: readonly FaceFact[]): PlaneGroup[] {
  const faces = [...base.map(f => ({f, side: 'base' as const})), ...head.map(f => ({f, side: 'head' as const}))];
  const uf = makeUnionFind(faces.length);
  const planeOf = ({f}: {f: FaceFact}): Plane3 => ({n: f.n, d: f.d});
  faces.forEach((a, i) => {
    for (let j = 0; j < i; j++) {
      const b = faces[j];
      if (a.f.kind === b.f.kind && a.f.storey === b.f.storey && samePlane(planeOf(a), planeOf(b))) uf.join(i, j);
    }
  });
  const byRoot = new Map<number, PlaneGroup>();
  faces.forEach((x, i) => {
    const root = uf.find(i);
    const group = byRoot.get(root) ?? {kind: x.f.kind, storey: x.f.storey, plane: planeOf(x), base: [], head: []};
    group[x.side].push(x.f.area);
    byRoot.set(root, group);
  });
  const groups = [...byRoot.values()];
  for (const g of groups) { g.base.sort((p, q) => p - q); g.head.sort((p, q) => p - q); }
  return groups.sort((p, q) => p.storey - q.storey || p.kind.localeCompare(q.kind) || p.plane.d - q.plane.d);
}

const label = (g: PlaneGroup): string => `${g.kind} storey ${g.storey} ${planeLabel(g.plane)}`;

/**
 * Every way the head's faces differ from the base's on the visible shell (prediction 50): a plane with faces on one side only, a plane whose face count
 * differs, and a face whose area differs by more than `AREA_AGREES_CM2`. Each is a line naming the plane.
 */
export function faceChanges(base: readonly FaceFact[], head: readonly FaceFact[]): string[] {
  return planeGroups(base.filter(f => isVisibleKind(f.kind)), head.filter(f => isVisibleKind(f.kind))).flatMap((g): string[] => {
    if (!g.base.length) return [`${label(g)}: added (${g.head.map(a => a.toFixed(1)).join(', ')} cm2)`];
    if (!g.head.length) return [`${label(g)}: removed (${g.base.map(a => a.toFixed(1)).join(', ')} cm2)`];
    if (g.base.length !== g.head.length) return [`${label(g)}: ${g.base.length} faces became ${g.head.length}`];
    return g.base.flatMap((a, i) => (Math.abs(a - g.head[i]) > AREA_AGREES_CM2 ? [`${label(g)}: area ${a.toFixed(2)} became ${g.head[i].toFixed(2)} cm2`] : []));
  });
}

/** Every Edge kind whose total length differs by more than `EDGE_LENGTH_AGREES_CM` (prediction 50), each a line naming the kind. */
export function edgeChanges(base: FixtureFacts['edgeLengths'], head: FixtureFacts['edgeLengths']): string[] {
  return EDGE_KINDS.flatMap(kind => {
    const a = base[kind] ?? 0, b = head[kind] ?? 0;
    return Math.abs(a - b) > EDGE_LENGTH_AGREES_CM ? [`${kind}: ${a.toFixed(2)} became ${b.toFixed(2)} cm`] : [];
  });
}

/** The counters that rose from the base to the head (prediction 49), each a line; the genus is held separately. */
export function counterGains(base: Counters, head: Counters): string[] {
  return CountersSchema.keyof().options.flatMap(k => (head[k] > base[k] ? [`${k}: ${base[k]} became ${head[k]}`] : []));
}

/**
 * The Roof and Gable planes the base's top storey stood on that the head's does not keep, or keeps smaller (prediction 51): a plane's faces, summed,
 * may grow where a lower storey's part that stood above it is now cut, and shrink by no more than `AREA_AGREES_CM2`.
 */
export function topStoreyLosses(base: readonly FaceFact[], head: readonly FaceFact[], top: number): string[] {
  const sum = (areas: readonly number[]): number => areas.reduce((s, a) => s + a, 0);
  return planeGroups(base, head).filter(g => g.storey === top && (g.kind === 'Roof' || g.kind === 'Gable') && g.base.length).flatMap(g => {
    if (!g.head.length) return [`${label(g)}: lost`];
    return sum(g.head) < sum(g.base) - AREA_AGREES_CM2 ? [`${label(g)}: area ${sum(g.base).toFixed(2)} fell to ${sum(g.head).toFixed(2)} cm2`] : [];
  });
}

/** The spacing of the sampled top surface (prediction 68), in cm. */
export const TOP_GRID_STEP_CM = 25;

/** Where a mesh's plan is sampled: cell centres on a `TOP_GRID_STEP_CM` lattice from one cell short of the mesh's plan bounds to one cell past them. */
export function gridOver(mesh: Pick<ShellMesh, 'positions'>): Omit<TopGrid, 'heights'> {
  const P = mesh.positions;
  const xs = Array.from({length: P.length / 3}, (_, i) => P[3 * i]), ys = Array.from({length: P.length / 3}, (_, i) => P[3 * i + 1]);
  const lo = (vs: number[]): number => (Math.floor(Math.min(...vs) / TOP_GRID_STEP_CM) - 1) * TOP_GRID_STEP_CM + TOP_GRID_STEP_CM / 2;
  const count = (vs: number[], from: number): number => Math.ceil((Math.max(...vs) - from) / TOP_GRID_STEP_CM) + 2;
  const [x0, y0] = [lo(xs), lo(ys)];
  return {x0, y0, step: TOP_GRID_STEP_CM, nx: count(xs, x0), ny: count(ys, y0)};
}

/** The top surface of `mesh` at every cell centre of `grid`, row by row in y: the highest height over it, null where the mesh has nothing over it. */
export function sampleTopGrid(mesh: ShellMesh, grid: Omit<TopGrid, 'heights'>): TopGrid {
  const heights = Array.from({length: grid.nx * grid.ny}, (_, k): number | null => {
    const h = topHeight(mesh, {x: grid.x0 + (k % grid.nx) * grid.step, y: grid.y0 + Math.floor(k / grid.nx) * grid.step});
    return h === undefined ? null : round(h, 3);
  });
  return {...grid, heights};
}

/** The plan points where two sampled grids of one lattice differ by more than `within` cm, or where only one has a surface. */
export function topChanges(base: TopGrid, head: TopGrid, within: number): Pt[] {
  return base.heights.flatMap((a, k): Pt[] => {
    const b = head.heights[k];
    const differs = a === null || b === null ? a !== b : Math.abs(a - b) > within;
    return differs ? [{x: base.x0 + (k % base.nx) * base.step, y: base.y0 + Math.floor(k / base.nx) * base.step}] : [];
  });
}
