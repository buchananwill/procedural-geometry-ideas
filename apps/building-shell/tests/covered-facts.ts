// What covered-storey roofs predictions 48 to 53, 67 and 68 read of a build, and how two builds are held to each other. A build's `FixtureFacts` are its faces by kind,
// storey and plane, its Edge kind totals, its report's counters and conflicts, its genus, its raw parts' volumes and its top storey's rises. The base's are committed in
// `covered-baseline.json` (`scripts/export-covered-baseline.ts`), so a test compares the head with the base without a checkout of it. Plain data and arithmetic: no build runs here.
import {z} from 'zod';
import {CRICKET_LABEL} from '../src/cricket.ts';
import {EDGE_KINDS} from '../src/edges.ts';
import type {EdgeKind} from '../src/edges.ts';
import {RISE_FACINGS, RISE_LIMITS} from '../src/fixture.ts';
import {GenusPerComponentSchema, ShellReportSchema} from '../src/golden.ts';
import {makeUnionFind} from '../src/halfedge.ts';
import type {ShellMesh} from '../src/mesh.ts';
import {RISE_CAP_NAMES} from '../src/rise.ts';
import type {RisePiece} from '../src/rise.ts';
import type {Pt} from '../src/roof/model.ts';
import type {BuildingShell, ShellBuild} from '../src/shell.ts';
import type {RawPart, StoreyPlan} from '../src/storey.ts';
import {SHELL_KINDS, planeLabel, samePlane} from '../src/tags.ts';
import type {Plane3, ShellKind} from '../src/tags.ts';
import {dist3} from '../src/vec3.ts';
import {SAMPLE_PERIOD_CM, heightsDiffer, sampleAxis, topHeight} from './top-surface.ts';

/** The commit the baseline was measured at: the covered-storey roofs branch's base. */
export const BASE_COMMIT = 'afe94a6';

/** The areas of one plane's faces agree to this, in cm2 (prediction 50). */
export const AREA_AGREES_CM2 = 1;

/** The Edge kind totals agree to this, in cm (prediction 50). */
export const EDGE_LENGTH_AGREES_CM = 0.1;

/** A raw part's volume agrees to this, in cm3: what the cut (decision 23) and the endings (decision 17) leave alone. */
export const VOLUME_AGREES_CM3 = 1;

const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
const PtSchema = z.strictObject({x: z.number(), y: z.number()});

/** One face as the predictions read it: its kind and storey, its oriented plane and its area. */
export const FaceFactSchema = z.strictObject({kind: z.enum(SHELL_KINDS), storey: z.number().int(), n: Vec3Schema, d: z.number(), area: z.number()});

export type FaceFact = z.output<typeof FaceFactSchema>;

/** The report counters prediction 49 holds. */
export const CountersSchema = z.strictObject(ShellReportSchema.pick({survivingInternal: true, unclassifiedEdges: true, cheeks: true, tucks: true}).shape);

export type Counters = z.output<typeof CountersSchema>;

/** A rise of a storey as prediction 53 reads it: its band, pitch, limit and caps, the piece it builds, and how far that piece reaches. */
export const RiseFactSchema = z.strictObject({
  lo: z.number(), hi: z.number(), deg: z.number(), maxHeight: z.number().optional(), limit: z.enum(RISE_LIMITS), facing: z.enum(RISE_FACINGS), apart: z.boolean(),
  bandLo: z.number(), bandHi: z.number(), planes: z.array(z.number().int()), wall: z.strictObject({a: PtSchema, b: PtSchema}),
  limitPlane: z.number().int().optional(), capCm: z.number().optional(), cap: z.enum(RISE_CAP_NAMES).optional(),
  farDist: z.number(),
});

export type RiseFact = z.output<typeof RiseFactSchema>;

/** A sampled top surface (prediction 68): its heights at every `xs` by `ys` plan point, row by row in y; null where nothing stands. */
export const TopGridSchema = z.strictObject({xs: z.array(z.number()), ys: z.array(z.number()), rows: z.array(z.array(z.number().nullable()))});

export type TopGrid = z.output<typeof TopGridSchema>;

export const FixtureFactsSchema = z.strictObject({
  genus: GenusPerComponentSchema,
  counters: CountersSchema,
  conflicts: ShellReportSchema.shape.conflicts,
  faces: z.array(FaceFactSchema),
  edgeLengths: z.partialRecord(z.enum(EDGE_KINDS), z.number()),
  /** The volume of each raw part but the crickets', by name. */
  rawParts: z.record(z.string(), z.number()),
  /** The top storey's rises, built. */
  topRises: z.array(RiseFactSchema),
  /** The top surface, sampled for the fixtures prediction 68 reads. */
  topGrid: TopGridSchema.optional(),
});

export type FixtureFacts = z.output<typeof FixtureFactsSchema>;

export const BaselineSchema = z.strictObject({commit: z.literal(BASE_COMMIT), fixtures: z.record(z.string(), FixtureFactsSchema)});

export type Baseline = z.output<typeof BaselineSchema>;

/** `v` to `places` decimals, and never a negative zero. */
function round(v: number, places: number): number {
  const rounded = Math.round(v * 10 ** places) / 10 ** places;
  return rounded === 0 ? 0 : rounded;
}

/** The Edge kind totals of `shell`, in cm. */
export function edgeLengths({edges}: Pick<BuildingShell, 'edges'>): FixtureFacts['edgeLengths'] {
  const totals: Partial<Record<EdgeKind, number>> = {};
  for (const e of edges) totals[e.kind] = (totals[e.kind] ?? 0) + dist3(e.a, e.b);
  return Object.fromEntries(Object.entries(totals).map(([kind, length]) => [kind, round(length, 3)]));
}

/** A raw part's volume, in cm3, by the divergence theorem over its triangles. */
function volumeOf({soup}: RawPart): number {
  const P = soup.positions;
  let six = 0;
  for (let t = 0; t < soup.tris.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(j => 3 * soup.tris[t + j]);
    six += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return six / 6;
}

/** Every raw part's volume by name, the crickets' left out: the base had none. */
export function rawPartVolumes(parts: readonly RawPart[]): FixtureFacts['rawParts'] {
  const volumes: Record<string, number> = {};
  for (const part of parts.filter(p => !p.name.includes(CRICKET_LABEL))) volumes[part.name] = round((volumes[part.name] ?? 0) + volumeOf(part), 1);
  return volumes;
}

/** A rise as `RiseFactSchema` reads it. */
export const riseFactOf = ({rise, piece, limitPlane, capCm, cap}: RisePiece): RiseFact => ({
  lo: rise.lo, hi: rise.hi, deg: rise.deg, maxHeight: rise.maxHeight, limit: rise.limit, facing: rise.facing, apart: rise.apart,
  bandLo: piece.bandLo, bandHi: piece.bandHi, planes: piece.planes, wall: {a: piece.wall.a, b: piece.wall.b}, limitPlane, capCm, cap, farDist: piece.farDist,
});

/** The rises of the highest storey of `plans`: the one no storey stands over. */
export function topRisesOf(plans: readonly StoreyPlan[]): RiseFact[] {
  const top = plans.reduce((best, plan) => (plan.storey > best.storey ? plan : best));
  return (top.rises ?? []).map(riseFactOf);
}

/** What a build says of itself through `shell`: its visible shell, `b.shell` or `b.cricketFree`; its genus, raw parts and top rises are the build's own. */
export function factsOfBuild({union}: Pick<ShellBuild, 'union'>, shell: BuildingShell, genus: readonly number[], topGrid?: TopGrid): FixtureFacts {
  const {survivingInternal, unclassifiedEdges, cheeks, tucks, conflicts} = shell.report;
  return {
    genus: [...genus],
    counters: {survivingInternal, unclassifiedEdges, cheeks, tucks},
    conflicts,
    faces: shell.faces.map(f => ({kind: f.tag.kind, storey: f.tag.storey, n: f.normal, d: round(f.offset, 6), area: round(f.area, 3)})),
    edgeLengths: edgeLengths(shell),
    rawParts: rawPartVolumes(union.parts),
    topRises: topRisesOf(union.plans),
    ...(topGrid ? {topGrid} : {}),
  };
}

/** A tuck is two coincident layers inside the solid, and Internal is never on an output: neither is on the visible shell (prediction 67's "hidden faces"). */
export const isVisibleKind = (kind: ShellKind): boolean => kind !== 'Tuck' && kind !== 'Internal';

/** The faces of one kind, storey and plane on each side, by area, ascending. */
export interface PlaneGroup { kind: ShellKind; storey: number; plane: Plane3; base: number[]; head: number[] }

/** A face with the side it was read from. */
interface SidedFace { face: FaceFact; side: 'base' | 'head' }

const planeOf = ({face}: SidedFace): Plane3 => ({n: face.n, d: face.d});

/**
 * The faces of `base` and `head` grouped by kind, storey and plane (`samePlane`: normals within `PLANE_NORMAL_TOL`, offsets within `SHELL_TOLERANCE_CM`, joined
 * transitively), each group's areas ascending. A group holds the faces of one identity on one plane: two islands' faces on a plane are one group.
 */
export function planeGroups(base: readonly FaceFact[], head: readonly FaceFact[]): PlaneGroup[] {
  const faces = [...base.map((face): SidedFace => ({face, side: 'base'})), ...head.map((face): SidedFace => ({face, side: 'head'}))];
  const uf = makeUnionFind(faces.length);
  faces.forEach((a, i) => {
    faces.slice(0, i).forEach((b, j) => {
      if (a.face.kind === b.face.kind && a.face.storey === b.face.storey && samePlane(planeOf(a), planeOf(b))) uf.join(i, j);
    });
  });
  const byRoot = new Map<number, PlaneGroup>();
  faces.forEach((x, i) => {
    const root = uf.find(i);
    const group = byRoot.get(root) ?? {kind: x.face.kind, storey: x.face.storey, plane: planeOf(x), base: [], head: []};
    group[x.side].push(x.face.area);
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

/** Every raw part the head adds, drops or whose volume differs from the base's by more than `VOLUME_AGREES_CM3`, each a line naming the part. */
export function rawPartChanges(base: FixtureFacts['rawParts'], head: FixtureFacts['rawParts']): string[] {
  return [...new Set([...Object.keys(base), ...Object.keys(head)])].sort().flatMap((name): string[] => {
    const [a, b] = [base[name], head[name]];
    if (a === undefined) return [`${name}: added`];
    if (b === undefined) return [`${name}: dropped`];
    return Math.abs(a - b) > VOLUME_AGREES_CM3 ? [`${name}: volume ${a.toFixed(1)} became ${b.toFixed(1)} cm3`] : [];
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

/** How much farther a rise may stand than its base: none, bar round-off. */
const FAR_DIST_ROUND_OFF_CM = 1e-9;

/**
 * Every way the head's top-storey rises differ from the base's (prediction 53): one more or fewer, a field but `farDist` that differs, or a `farDist` the head
 * lengthens. A rise's `farDist` is the one field decision 17 sets, so it may only shorten.
 */
export function riseChanges(base: readonly RiseFact[], head: readonly RiseFact[]): string[] {
  if (base.length !== head.length) return [`${base.length} rises became ${head.length}`];
  return base.flatMap((a, i): string[] => {
    const b = head[i];
    const fields = Object.keys(RiseFactSchema.shape).filter((k): k is Exclude<keyof RiseFact, 'farDist'> => k !== 'farDist')
      .filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    return [
      ...fields.map(k => `rise ${i}: ${k} ${JSON.stringify(a[k])} became ${JSON.stringify(b[k])}`),
      ...(b.farDist > a.farDist + FAR_DIST_ROUND_OFF_CM ? [`rise ${i}: farDist ${a.farDist} lengthened to ${b.farDist}`] : []),
    ];
  });
}

/** Every rise the head adds or drops, and every rise whose far reach differs from the base's (decision 17's ending), each a line. */
export function reachChanges(base: readonly RiseFact[], head: readonly RiseFact[]): string[] {
  if (base.length !== head.length) return [`${base.length} rises became ${head.length}`];
  return base.flatMap((a, i) => (Math.abs(a.farDist - head[i].farDist) > FAR_DIST_ROUND_OFF_CM ? [`rise ${i}: farDist ${a.farDist} became ${head[i].farDist}`] : []));
}

/** The top surface of `mesh` over every `xs` by `ys` point of `axes`, row by row in y: the highest height over it, null where the mesh has nothing over it. */
export function sampleTopGrid(mesh: ShellMesh, axes: Pick<TopGrid, 'xs' | 'ys'>): TopGrid {
  const rows = axes.ys.map(y => axes.xs.map((x): number | null => {
    const h = topHeight(mesh, {x, y});
    return h === undefined ? null : round(h, 3);
  }));
  return {...axes, rows};
}

/** The sample axes over a mesh's plan: from one period short of its bounds to one past them. */
export function gridOver(mesh: Pick<ShellMesh, 'positions'>): Pick<TopGrid, 'xs' | 'ys'> {
  const coords = (offset: 0 | 1): number[] => Array.from({length: mesh.positions.length / 3}, (_, i) => mesh.positions[3 * i + offset]);
  const axis = (vs: number[]): number[] =>
    sampleAxis(vs.reduce((m, v) => Math.min(m, v), Infinity) - SAMPLE_PERIOD_CM, vs.reduce((m, v) => Math.max(m, v), -Infinity) + SAMPLE_PERIOD_CM);
  return {xs: axis(coords(0)), ys: axis(coords(1))};
}

/** The plan points where two grids sampled over one set of axes differ (`heightsDiffer`). */
export function topChanges(base: TopGrid, head: TopGrid): Pt[] {
  return base.rows.flatMap((row, j) => row.flatMap((a, i): Pt[] => (heightsDiffer(a, head.rows[j][i]) ? [{x: base.xs[i], y: base.ys[j]}] : [])));
}
