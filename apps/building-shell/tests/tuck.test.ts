// Journal decision 272 (WP-C3), on the cause BSA.F87 found: a tuck Manifold's union leaves is labelled, not removed.
// Both layers are labelled Tuck, no Cell lies on them, each rim is one ShellEdge between the two real faces that meet
// there in the true building, and a fold left unlabelled is a hard error.
//
// The covered-storey roofs spec cured every `Tuck*` reproducer (BSA.D378): a covered stretch of wall top keeps its gable
// whole where the gable stands under the storey above (decision 14, as BSA.D375 amends it), so no gable ends at the
// tower's corner and no fold forms. Each reproducer is held as it now builds, closed with no tuck, and as the x-mirror of
// its x-mirror, which builds with no tuck (BSA.F87). The labelling is held on `U8Seed6h300`, which still tucks (BSA.F126):
// its tests assert what the labelling does with the tuck it leaves, never that it leaves one.
import type {SimplePolygon} from 'manifold-3d';
import {describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {type ShellFace, facePlane} from '../src/faces.ts';
import {getManifold} from '../src/manifold.ts';
import type {ShellMesh} from '../src/mesh.ts';
import {RawTri, makeRegionModel, prepareRawTri} from '../src/regions.ts';
import {BuildingShell, ShellBuild, buildShellFromUnion} from '../src/shell.ts';
import {samePlane} from '../src/tags.ts';
import type {FaceTag, Plane3, Vec3} from '../src/tags.ts';
import {TuckModel, TuckPlane, flipPlane, labelTucks} from '../src/tuck.ts';
import {retagPass, unionShell} from '../src/union.ts';
import {lineDistance} from '../src/vec3.ts';
import {mirrorDifferences, mirrorFixture} from './mirror-oracle.ts';
import {pinnedOutcome} from './pin-table.ts';
import {GAP_DEFECTS} from './residue-pins.ts';
import {
  COVERED_RISE_CELL_CLASH, HOLED_TUCK_CASES, SILENT_TUCK_CASES, THROWING_TUCK_CASES, TuckCase, U8_SEED_6_H300, gapFixture, splitBandFixture,
} from './robustness-fixtures.ts';
import {AREA_TOL, invariantViolations, planHolds} from './shell-invariants.ts';
import {memoBuilds} from './test-builds.ts';

const build = memoBuilds();

/**
 * Every tuck reproducer: those that threw, the silent ones, and the smallest on a holed island. None tucks now (BSA.D378).
 * `CoveredRiseCellClash`, the Cheek reproducer, left them earlier, with the holed roof (holed roof decision 48): its tuck
 * and its Cheek stood on the courtyard cut, and it is held below as built with no tuck.
 */
const ALL_CASES: readonly TuckCase[] = [...THROWING_TUCK_CASES, ...SILENT_TUCK_CASES, ...HOLED_TUCK_CASES];

/** The cases whose x-mirror is the oracle: every one. */
const MIRRORED: readonly TuckCase[] = ALL_CASES;

/** Each case's measured genus: one tunnel through a holed case's courtyard, none elsewhere. */
const genusOf = (c: TuckCase): number => (HOLED_TUCK_CASES.includes(c) ? 1 : 0);

/** The measured Cheek faces: none exposed. */
const cheeksOf = (_: TuckCase): number => 0;

const tuckFaces = (s: BuildingShell): ShellFace[] => s.faces.filter(f => f.tag.kind === 'Tuck');

/** A face's polygon in the two world axes off its normal's largest component, wound counter-clockwise there. */
function planPolygon(ps: Vec3[], n: Vec3): SimplePolygon {
  const ax = [0, 1, 2].reduce((m, k) => (Math.abs(n[k]) > Math.abs(n[m]) ? k : m), 0);
  const [s, t] = [0, 1, 2].filter(k => k !== ax);
  const poly = ps.map(p => [p[s], p[t]] as [number, number]);
  const area = poly.reduce((acc, p, i) => acc + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0);
  return area >= 0 ? poly : [...poly].reverse();
}

/**
 * The oracle for a tuck's area, independent of the labels: on a Tuck face's plane, the area where the mesh's
 * triangles of the two orientations overlap, by `CrossSection`, in the plane's projected axes.
 */
async function overlapArea(b: ShellBuild, face: ShellFace): Promise<number> {
  const wasm = await getManifold();
  const {mesh, tags} = b.union;
  const plane = {n: face.normal, d: face.offset};
  const sides: SimplePolygon[][] = [[], []];
  for (let t = 0; t < mesh.tris.length / 3; t++) {
    const p = tags.planes[mesh.faceIDs[t]];
    const k = samePlane(p, plane) ? 0 : samePlane(p, flipPlane(plane)) ? 1 : -1;
    if (k < 0) continue;
    const ps = [0, 1, 2].map(j => { const v = mesh.tris[3 * t + j]; return [mesh.positions[3 * v], mesh.positions[3 * v + 1], mesh.positions[3 * v + 2]] as Vec3; });
    sides[k].push(planPolygon(ps, face.normal));
  }
  const [a, c] = sides.map(ps => new wasm.CrossSection(ps, 'NonZero'));
  const both = a.intersect(c);
  try {
    // Projected along the normal's largest axis, so scaled by that component.
    return both.area() / Math.max(...face.normal.map(Math.abs));
  } finally {
    [a, c, both].forEach(x => x.delete());
  }
}

/**
 * Every pair of Cells, on any faces, that cover the same ground: Cells on one plane, of either orientation, whose
 * polygons overlap by more than `AREA_TOL`, as readable strings.
 */
async function overlappingCells(s: BuildingShell): Promise<string[]> {
  const wasm = await getManifold();
  const groups: {face: ShellFace; cells: number[]}[] = [];
  for (const c of s.cells) {
    const f = s.faces[c.face];
    const plane = {n: f.normal, d: f.offset};
    let g = groups.find(x => samePlane({n: x.face.normal, d: x.face.offset}, plane) || samePlane({n: x.face.normal, d: x.face.offset}, flipPlane(plane)));
    if (!g) { g = {face: f, cells: []}; groups.push(g); }
    g.cells.push(c.id);
  }
  const out: string[] = [];
  for (const g of groups) {
    const polys = g.cells.map(c => planPolygon(s.cells[c].polygon, g.face.normal));
    const each = polys.map(p => { const x = new wasm.CrossSection([p], 'Positive'); const a = x.area(); x.delete(); return a; });
    const all = new wasm.CrossSection(polys, 'NonZero');
    const union = all.area();
    all.delete();
    const sum = each.reduce((t, a) => t + a, 0);
    if (sum - union > AREA_TOL) out.push(`Cells on face ${g.face.id}'s plane overlap by ${(sum - union).toFixed(3)}`);
  }
  return out;
}

/** No two Cells of a face's plane overlap, and every ShellEdge has a kind. */
async function expectCellsOnce(b: ShellBuild): Promise<void> {
  expect(await overlappingCells(b.shell)).toEqual([]);
  expect(b.shell.edges.filter(e => e.kind === 'Unclassified')).toEqual([]);
}

/** The two layers of every tuck leave no Cell, and no ShellEdge names one: what the labelling promises of a build that has a tuck. */
async function expectTucksLabelled(b: ShellBuild): Promise<void> {
  const tucks = new Set(tuckFaces(b.shell).map(f => f.id));
  expect(b.shell.cells.filter(cell => tucks.has(cell.face))).toEqual([]);
  expect(b.shell.edges.filter(e => e.faces.some(f => tucks.has(f)))).toEqual([]);
  await expectCellsOnce(b);
}

// The covered-storey roofs spec, decision 14 as BSA.D375 amends it, cures every reproducer (BSA.D378): the gable under the
// tower runs its wall's full length, so the fold the tuck needed is gone.
describe.each(ALL_CASES.map(c => [c.fixture.name, c] as const))('covered-storey roofs decision 14 (BSA.D375): %s builds closed, with no tuck', (_, c) => {
  it('builds every invariant, with no tuck and no Unclassified Edge', async () => {
    const b = await build(c.fixture);
    expect(invariantViolations(b, {genus: genusOf(c), cheeks: cheeksOf(c)})).toEqual([]);
    expect(b.shell.report.tucks).toBe(0);
    expect(tuckFaces(b.shell)).toEqual([]);
    expect(b.union.tuck).toEqual({tucks: 0, split: 0, neighbours: 0, added: 0});
    expect(b.shell.report.unclassifiedEdges).toBe(0);
  });

  it('lays its Cells once, and every ShellEdge has a kind', async () => {
    await expectCellsOnce(await build(c.fixture));
  });
});

describe('journal decision 272 on U8Seed6h300, the labelling control (BSA.D378): the tuck it leaves is labelled, not removed', () => {
  it('builds every invariant, with no Unclassified Edge', async () => {
    const b = await build(U8_SEED_6_H300);
    expect(invariantViolations(b, {genus: 0, cheeks: 0})).toEqual([]);
    expect(b.shell.report.unclassifiedEdges).toBe(0);
  });

  it('labels each tuck as two Tuck faces back to back, each the area the two orientations overlap by', async () => {
    const b = await build(U8_SEED_6_H300);
    const faces = tuckFaces(b.shell);
    expect(faces).toHaveLength(2 * b.shell.report.tucks);
    for (const front of faces) {
      const backs = faces.filter(g => samePlane(facePlane(g), flipPlane(facePlane(front))));
      expect(backs).toHaveLength(1);
      expect(front.area).toBeGreaterThan(SHELL_TOLERANCE_CM);
      expect(Math.abs(front.area - backs[0].area)).toBeLessThan(AREA_TOL);
      expect(Math.abs(front.area - await overlapArea(b, front))).toBeLessThan(AREA_TOL);
    }
  });

  it('lays no Cell on a Tuck face, no two Cells cover the same ground, and no ShellEdge names a Tuck face', async () => {
    await expectTucksLabelled(await build(U8_SEED_6_H300));
  });
});

/** One measured rim line: its ends, the kind the true building gives it, and the kinds of its two real faces. */
interface RimLine { a: Vec3; b: Vec3; kind: string; faces: [string, string] }

/**
 * The edges each reproducer has where its tuck stood, read off its plan: the lower storey's Roof meeting the tower's Wall
 * (Roof|Wall, concave: RingJunction), and, where the gable continues past the tower, the tower's end where its Wall
 * meets that Gable (Wall|Gable, concave: InternalCorner). In `TuckGableEnd` the tower's end at x = 200 is the Gable
 * meeting the tower's E Wall, which the true building has once. `TuckSteepGableEnd263`'s 45 degree roof rises from its
 * W eave at (0, 50, 263) to its ridge at z = 313 over 50 cm, and runs on along the tower's wall to x = 200.
 */
const RIMS: Readonly<Record<string, readonly RimLine[]>> = {
  TuckGableEnd250: [
    {a: [100, 50, 307.735], b: [200, 50, 307.735], kind: 'RingJunction', faces: ['Roof', 'Wall']},
    {a: [200, 50, 250], b: [200, 50, 307.735], kind: 'InternalCorner', faces: ['Gable', 'Wall']},
  ],
  TuckRiseGable: [
    {a: [100, 100, 528.868], b: [175, 100, 572.169], kind: 'RingJunction', faces: ['Roof', 'Wall']},
    {a: [100, 100, 500], b: [100, 100, 528.868], kind: 'InternalCorner', faces: ['Gable', 'Wall']},
  ],
  TuckSteepGableEnd263: [
    {a: [0, 50, 263], b: [50, 50, 313], kind: 'RingJunction', faces: ['Roof', 'Wall']},
    {a: [50, 50, 313], b: [200, 50, 313], kind: 'RingJunction', faces: ['Roof', 'Wall']},
  ],
  // `TuckGableEnd250`'s rims on its holed island: the courtyard moves neither.
  TuckGableEndCourtyard250: [
    {a: [100, 50, 307.735], b: [200, 50, 307.735], kind: 'RingJunction', faces: ['Roof', 'Wall']},
    {a: [200, 50, 250], b: [200, 50, 307.735], kind: 'InternalCorner', faces: ['Gable', 'Wall']},
  ],
};

const near = (p: Vec3, q: Vec3): boolean => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= 1e-3;

describe.each(Object.entries(RIMS))('journal decision 272: %s, each edge where its tuck stood is one ShellEdge', (name, lines) => {
  const c = ALL_CASES.find(x => x.fixture.name === name);
  if (!c) throw new Error(`no tuck case ${name}`);
  it.each(lines.map(l => [`${l.kind} (${l.a.join(', ')}) to (${l.b.join(', ')})`, l] as const))('%s', async (_, line) => {
    const {shell} = await build(c.fixture);
    const on = shell.edges.filter(e => [e.a, e.b].every(p => lineDistance(p, line.a, line.b) <= SHELL_TOLERANCE_CM));
    // Exactly one ShellEdge lies on the line, and it runs from end to end of it.
    const covering = on.filter(e => (near(e.a, line.a) && near(e.b, line.b)) || (near(e.a, line.b) && near(e.b, line.a)));
    const inside = on.filter(e => !covering.includes(e) && [e.a, e.b].every(p => {
      const L = Math.hypot(...line.b.map((v, k) => v - line.a[k]));
      const u = p.reduce((t, v, k) => t + (v - line.a[k]) * (line.b[k] - line.a[k]), 0) / (L * L);
      return u > -1e-6 && u < 1 + 1e-6;
    }));
    expect(inside).toEqual([]);
    expect(covering).toHaveLength(1);
    const [edge] = covering;
    expect(edge.kind).toBe(line.kind);
    expect(edge.faces.map(f => shell.faces[f].tag.kind).sort()).toEqual([...line.faces].sort());
    // Every NetEdge on it carries one Cell of each of its two faces: the Cell net reads it as one edge.
    const nets = shell.netEdges.filter(n => n.shellEdge === edge.id);
    expect(nets.length).toBeGreaterThan(0);
    for (const n of nets) expect(n.cells.map(x => shell.cells[x].face).sort((p, q) => p - q)).toEqual([...edge.faces].sort((p, q) => p - q));
  });
});

describe.each(MIRRORED.map(c => [c.fixture.name, c] as const))('journal decision 272: %s against its x-mirror, which has no tuck', (_, c) => {
  it('the mirror builds clean with no tuck, and the build is its mirror image', async () => {
    const tucked = await build(c.fixture);
    const clean = await build(mirrorFixture(c.fixture, c.span));
    expect(invariantViolations(clean, {genus: genusOf(c), cheeks: 0})).toEqual([]);
    expect(clean.shell.report.tucks).toBe(0);
    expect(clean.union.tuck).toEqual({tucks: 0, split: 0, neighbours: 0, added: 0});
    expect(mirrorDifferences(tucked.shell, clean.shell, c.span).differences).toEqual([]);
  });

  it('every Roof face has the same area, boundary ShellEdges and Cells as its mirror', async () => {
    const tucked = (await build(c.fixture)).shell;
    const clean = (await build(mirrorFixture(c.fixture, c.span))).shell;
    const roofs = (s: BuildingShell): number => s.faces.filter(f => f.tag.kind === 'Roof').length;
    expect(roofs(tucked)).toBeGreaterThan(0);
    expect(roofs(tucked)).toBe(roofs(clean));
    expect(mirrorDifferences(tucked, clean, c.span, kind => kind === 'Roof').differences).toEqual([]);
  });
});

// Holed roof decision 48: `CoveredRiseCellClash` tucked its whole storey 1 Cheek on y = 250, a triangle 100 cm deep and
// 200 tan 30 degrees tall, on the courtyard cut. With no cut it has neither, and its x-mirror, which the cut planned
// another way, is now its mirror image.
describe('CoveredRiseCellClash on the holed roof: no tuck, no Cheek', () => {
  it('builds clean with no tuck, the mirror image of its x-mirror about x = 350', async () => {
    const b = await build(COVERED_RISE_CELL_CLASH);
    expect(invariantViolations(b, {genus: 1, cheeks: 0})).toEqual([]);
    expect(b.shell.report.tucks).toBe(0);
    expect(tuckFaces(b.shell)).toEqual([]);
    expect(mirrorDifferences(b.shell, (await build(mirrorFixture(COVERED_RISE_CELL_CLASH, 700))).shell, 700).differences).toEqual([]);
  });
});

/** A build's Tuck layers, by storey, each with its plane, area and outline: what two builds' tucks are compared by. */
const tuckLayers = (s: BuildingShell): string[] => tuckFaces(s).map(f => `storey ${f.tag.storey} n=(${f.normal}) d=${f.offset} area ${f.area.toFixed(3)} loops ${JSON.stringify(f.loops)}`).sort();

describe('journal decision 272 on a holed island (ISSUE-building-shell-all-gable-courtyard-tuck.md)', () => {
  it.each(HOLED_TUCK_CASES.map(c => [c.fixture.name, c] as const))('%s tucks what TuckGableEnd at its height tucks, which is nothing: the courtyard adds no tuck', async (_, c) => {
    const plain = THROWING_TUCK_CASES.find(x => x.fixture.name === `TuckGableEnd${c.fixture.storeyHeight}`);
    if (!plain) throw new Error(`no TuckGableEnd at ${c.fixture.storeyHeight}`);
    const holed = (await build(c.fixture)).shell;
    expect(tuckLayers(holed)).toEqual([]);
    expect(tuckLayers(holed)).toEqual(tuckLayers((await build(plain.fixture)).shell));
  });

  // The regression the issue records: with a holed island's hip solid bottomed at the plate (holed roof decision 25),
  // Manifold's union left a tuck on y = 800 between the N band's gable piece and the E wing's covered rise, which split
  // the Roof on the x = 1000 wall's plane into two faces of one identity, and Cells were laid across the tuck's line.
  // Standing from the floor, as under the cut (journal decision 132), the union leaves no tuck.
  it('the all-gable split band H450-550B100S460D30g leaves no tuck, and its Roof on the x = 1000 wall\'s plane is one face across y = 800', async () => {
    const G = {form: 'gable'} as const;
    const f = splitBandFixture('H450-550B100S460D30g', 450, 550, 100, 460, {a: 30, w: 30});
    f.rings = f.rings.map(r => ({...r, sides: {S: G, E: G, N: G, W: G}}));
    const b = await build(f);
    expect(b.union.tuck.tucks).toBe(0);
    expect(tuckFaces(b.shell)).toEqual([]);
    const t30 = Math.tan(Math.PI / 6);
    const onPlane = (x: number, y: number): number[] => b.shell.faces
      .filter(fc => fc.tag.kind === 'Roof' && Math.abs(fc.normal[0] - 0.5) < 1e-6 && Math.abs(fc.normal[1]) < 1e-6 && planHolds(fc, x, y)).map(fc => fc.id);
    // Either side of y = 800, inside the triangle x 775 to 800 the tuck cut off: one face, at 250 + 210 tan 30 at x = 790.
    expect(onPlane(790, 795)).toHaveLength(1);
    expect(onPlane(790, 805)).toEqual(onPlane(790, 795));
    const [face] = b.shell.faces.filter(fc => fc.id === onPlane(790, 800)[0]);
    expect(Math.abs((face.offset - face.normal[0] * 790 - face.normal[1] * 800) / face.normal[2] - (250 + 210 * t30))).toBeLessThan(SHELL_TOLERANCE_CM);
    expect(invariantViolations(b, {genus: 1, cheeks: 0})).toEqual([]);
  });
});

describe('journal decision 272: coplanar opposite faces with no fold between them are no tuck', () => {
  it('GapOffset1, two islands 1/1024 cm apart, has no Tuck, its cut nothing, and builds exactly its measured defect', async () => {
    const b = await build(gapFixture('Offset', 1));
    expect(b.shell.faces.filter(f => f.tag.kind === 'Tuck')).toEqual([]);
    expect(b.union.tuck).toEqual({tucks: 0, split: 0, neighbours: 0, added: 0});
    expect(invariantViolations(b, {genus: [0, 0], cheeks: 0})).toEqual(pinnedOutcome(GAP_DEFECTS, 'GapOffset1'));
  });
});

describe('journal decision 272: a tuck is a pair of layers, never three', () => {
  /** Triangles on z = 0 over the same ground, the first facing up and the rest down, with each one's faceID. */
  function layers(down: number): {mesh: ShellMesh; model: TuckModel; tags: FaceTag[]} {
    const up: Plane3 = {n: [0, 0, 1], d: 0};
    const positions = Float32Array.from([0, 0, 0, 100, 0, 0, 0, 100, 0]);
    const tris = [0, 1, 2, ...Array.from({length: down}, () => [0, 2, 1]).flat()];
    const mesh: ShellMesh = {positions, tris: Uint32Array.from(tris), faceIDs: Uint32Array.from(tris.slice(0, tris.length / 3).map((_, i) => i))};
    const prepared = (t: number, p: Plane3): RawTri => {
      const v = (j: number): Vec3 => { const k = mesh.tris[3 * t + j]; return [positions[3 * k], positions[3 * k + 1], positions[3 * k + 2]]; };
      const r = prepareRawTri(v(0), v(1), v(2), p.n);
      if (!r) throw new Error('no area');
      return r;
    };
    const back = Array.from({length: down}, (_, i) => i + 1);
    const plane: TuckPlane = {plane: up, front: new Set([0]), back: new Set(back), frontTris: [prepared(0, up)], backTris: back.map(t => prepared(t, flipPlane(up))), outline: []};
    const tag: FaceTag = {kind: 'Gable', storey: 0, wall: 0, plane: -1, part: 0};
    return {mesh, model: {planes: [plane]}, tags: tris.slice(0, tris.length / 3).map(() => tag)};
  }

  it('two layers over the same ground are one tuck, both labelled', () => {
    const {mesh, model, tags} = layers(1);
    const got = labelTucks('Pair', mesh, tags, model);
    expect(got.tucks).toBe(1);
    expect(got.triTags.map(t => t.kind)).toEqual(['Tuck', 'Tuck']);
  });

  it('a third layer is a hard error naming the plane and both areas', () => {
    const {mesh, model, tags} = layers(2);
    expect(() => labelTucks('Three', mesh, tags, model)).toThrow(/^Three: a tuck on the plane n=\(0\.000000, 0\.000000, 1\.000000\) d=0\.000 is no pair of layers: 5000\.000 cm² face one way, 10000\.000 cm² the other$/);
  });
});

describe('journal decision 272: a fold between two faces that are not both Tuck is a hard error', () => {
  // On `U8Seed6h300`, which tucks (BSA.F126): with the labelling taken off, the build throws, naming the fold and its faces,
  // exactly when the labelling found a tuck. A build with no tuck has no fold to leave unlabelled.
  it('fires on U8Seed6h300 with the labelling taken off, where the labelling found a tuck', async () => {
    const wasm = await getManifold();
    const f = U8_SEED_6_H300;
    const u = await unionShell(f);
    const labelled = u.triTags.some(t => t.kind === 'Tuck');
    // The same cut mesh, its tags as the re-tag pass gives them, before the tuck pass labels the layers.
    const {triTags} = retagPass(u.label, u.mesh, makeRegionModel(u.parts, u.tags));
    expect(triTags.some(t => t.kind === 'Tuck')).toBe(false);
    const unlabelled = (): ShellBuild => buildShellFromUnion(wasm, f, {...u, triTags});
    if (labelled) expect(unlabelled).toThrow(/^a fold from \([-\d., ]+\) to \([-\d., ]+\) between face \d+ \(\w+\|\d+\|[^)]*\) and face \d+ \(\w+\|\d+\|[^)]*\): a tuck left unlabelled$/);
    else expect(unlabelled).not.toThrow();
  });
});
