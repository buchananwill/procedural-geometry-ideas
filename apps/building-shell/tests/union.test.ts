// Steps 2 and 3: the one union and the re-tag pass (spec decisions 12 to 17), decision 32's WP2 invariants on every
// fixture, and the tagged-area assertions of decisions 34 and 35.
import {beforeAll, describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {SHELL_FIXTURES, fixtureByName, storeysOf} from '../src/fixture.ts';
import {getManifold} from '../src/manifold.ts';
import {makeRegionModel} from '../src/regions.ts';
import {triArea} from '../src/mesh.ts';
import {buildStoreyParts, makePartContext, planStorey} from '../src/storey.ts';
import {FaceTag, addFace, makeShellTags} from '../src/tags.ts';
import {
  RETAG_SLACK_CM, ShellUnion, areaByIdentity, prepareRawTri, rawTriHolds, retagPass, taggedArea, unionRawParts, unionShell,
} from '../src/union.ts';
import {FlatPoint, UP, flatMesh, flatPart} from './flat-mesh.ts';
import {AREA_TOL} from './shell-invariants.ts';
import {winningRegionViolations} from './winning-regions.ts';
import {RISE_FRONTS_CM2, UPPER_GABLE_CM2, UPPER_ROOF_CM2, UPPER_WALL_ON_SIDE_CM2, UPPER_WALL_ON_Y0_CM2} from './narrow-upper.ts';

// Tagged areas are asserted to `AREA_TOL`, 0.05 cm², half the last digit the spec quotes (95884.6). Every corner here
// is on the 1/1024 cm grid; the Gable apex's snap moves its area by 0.0024 cm².

const results = new Map<string, ShellUnion>();
beforeAll(async () => {
  for (const f of SHELL_FIXTURES) results.set(f.name, await unionShell(f));
}, 120_000);
function get(name: string): ShellUnion {
  const u = results.get(name);
  if (!u) throw new Error(`no union built for fixture ${name}`);
  return u;
}

/**
 * Spec decision 32 as amended (journal decisions 73 and 74): every clean fixture's genus, and the degenerate twins' as
 * measured (both 0). BridgeOverBlock's block closes a tunnel under the bridge; Bridge's towers on open ground form a
 * capital pi, which has none.
 */
const EXPECTED_GENUS: Record<string, number> = {
  NarrowUpperStorey: 0, NarrowUpperStoreyGabled: 0, TallerUpper: 0, Overhang: 0, Bridge: 0, BridgeOverBlock: 1,
  ValleyWings: 0, SingleStoreyT: 0, DefaultChalet: 0,
  Courtyard: 1, // journal decision 115: the courtyard runs from the ground to the sky
  OverhangApexOnEave: 0, ValleyWingsPierced: 0, // degenerate twins, measured and pinned
};

const kindOf = (kind: FaceTag['kind'], storey: number) => (t: FaceTag): boolean => t.kind === kind && t.storey === storey;

/** Tagged area on the plane y = 0 and off it. */
interface OnOffY0 { on: number; off: number }

/** The output area of `pred`'s triangles lying on the plane y = 0 (outward -y), and off it. */
function splitByY0(u: ShellUnion, pred: (t: FaceTag) => boolean): OnOffY0 {
  const P = u.mesh.positions;
  const onY0 = (t: number): boolean => [0, 1, 2].every(j => Math.abs(P[3 * u.mesh.tris[3 * t + j] + 1]) <= SHELL_TOLERANCE_CM);
  const out = {on: 0, off: 0};
  u.triTags.forEach((tag, t) => {
    if (pred(tag)) out[onY0(t) ? 'on' : 'off'] += triArea(u.mesh, t);
  });
  return out;
}

describe('decision 32 invariants (WP2 part)', () => {
  it.each(SHELL_FIXTURES.map(f => [f.name]))('%s: status OK, closed, survivingInternal 0, cheeks 0', name => {
    const u = get(name);
    expect(u.status).toBe('NoError');
    expect(u.closed).toBe(true);
    expect(u.survivingInternal).toBe(0);
    expect(u.cheeks).toBe(0);
  });

  it('pins a genus for every fixture', () => {
    expect(Object.keys(EXPECTED_GENUS).sort()).toEqual(SHELL_FIXTURES.map(f => f.name).sort());
  });

  it.each(SHELL_FIXTURES)('$name: has its expected genus', f => {
    expect(get(f.name).genus).toBe(EXPECTED_GENUS[f.name]);
  });

  it.each(SHELL_FIXTURES.map(f => [f.name]))('%s: every output triangle carries a faceID some raw part issued', name => {
    const u = get(name);
    expect(u.triTags.length * 3).toBe(u.mesh.tris.length);
    for (const f of u.mesh.faceIDs) expect(u.tags.table[f]).toBeDefined();
  });
});

// Decision 14 clips the lower S gable off the stretch the upper storey covers, so the upper storey emerges. The values are the
// golden set's.
describe.each(['NarrowUpperStorey', 'NarrowUpperStoreyGabled'])('%s (decisions 34 and 35, as predictions 54 and 58 change them)', name => {
  it("has storey 1's Roof area 45570.7", () => {
    expect(Math.abs(taggedArea(get(name), kindOf('Roof', 1)) - UPPER_ROOF_CM2)).toBeLessThan(AREA_TOL);
  });

  it("has storey 1's Wall area 50000 on y = 0 and 36084.4 off it, on x = 200 and x = 400", () => {
    const {on, off} = splitByY0(get(name), kindOf('Wall', 1));
    expect(Math.abs(on - UPPER_WALL_ON_Y0_CM2)).toBeLessThan(AREA_TOL);
    expect(Math.abs(off - 2 * UPPER_WALL_ON_SIDE_CM2)).toBeLessThan(AREA_TOL);
  });

  it("has storey 0's Gable area 34641.0, the two rises' fronts", () => {
    expect(Math.abs(taggedArea(get(name), kindOf('Gable', 0)) - RISE_FRONTS_CM2)).toBeLessThan(AREA_TOL);
  });
});

describe('NarrowUpperStoreyGabled and NarrowUpperStorey', () => {
  it("agree on every storey-0 identity, and differ on storey 1's roof: the gabled S side's Gable 10000, its Roof faces re-cut", () => {
    const ka = areaByIdentity(get('NarrowUpperStorey'), () => true);
    const kb = areaByIdentity(get('NarrowUpperStoreyGabled'), () => true);
    const lower = (k: Map<string, number>): [string, number][] => [...k].filter(([id]) => id.split('|')[1] === '0').sort(([x], [y]) => x.localeCompare(y));
    expect(lower(kb).map(([id]) => id)).toEqual(lower(ka).map(([id]) => id));
    lower(ka).forEach(([id, area], i) => expect(Math.abs(lower(kb)[i][1] - area), id).toBeLessThan(AREA_TOL));
    expect(taggedArea(get('NarrowUpperStorey'), kindOf('Gable', 1))).toBeLessThan(SHELL_TOLERANCE_CM ** 2);
    expect(Math.abs(taggedArea(get('NarrowUpperStoreyGabled'), kindOf('Gable', 1)) - UPPER_GABLE_CM2)).toBeLessThan(AREA_TOL);
  });
});

describe('conflicts (decision 15)', () => {
  it('lists none on the NarrowUpperStorey pair: no Gable stands on the covered stretch (prediction 54)', () => {
    expect(get('NarrowUpperStorey').conflicts).toEqual([]);
    expect(get('NarrowUpperStoreyGabled').conflicts).toEqual([]);
  });

  it('carries every conflict with its fixture name and plane', () => {
    for (const [name, u] of results) for (const c of u.conflicts) expect(c.startsWith(`${name}: n=(`)).toBe(true);
  });
});

describe('positive controls (journal decision 73)', () => {
  it('counts surviving Internal faces when the hip solids are left out', async () => {
    // Overhang has no gable piece, so without its hip solids every wall prism's Internal top is exposed.
    const wasm = await getManifold();
    const f = fixtureByName('Overhang');
    const tags = makeShellTags();
    const ctx = makePartContext(wasm, tags);
    const plans = storeysOf(f).map(n => planStorey(f, n));
    for (const plan of plans) buildStoreyParts(ctx, plan);
    const u = unionRawParts(wasm, 'Overhang without hips', plans, ctx.parts.filter(p => p.kind !== 'hip'), tags);
    expect(u.status).toBe('NoError');
    expect(u.survivingInternal).toBeGreaterThan(0);
  });
});

describe('the re-tag of an Internal triangle judges the whole triangle (BSA.D404)', () => {
  /** An Internal face and a Roof face on one plane, z = 0 facing up. The Roof's raw faces are the square from (0, 0) to (10, 10), as two triangles that share the diagonal. */
  const tags = makeShellTags();
  const internal = addFace(tags, {kind: 'Internal', storey: 0, wall: -1, plane: -1, part: 0}, UP);
  const roof = addFace(tags, {kind: 'Roof', storey: 0, wall: -1, plane: 0, part: 1}, UP);
  const square: FlatPoint[][] = [[[0, 0], [10, 0], [10, 10]], [[0, 0], [10, 10], [0, 10]]];
  /** Inside the square, across its diagonal: held whole by the two raw triangles together, by neither alone. */
  const acrossDiagonal: FlatPoint[] = [[2, 1], [8, 1], [2, 4]];
  /** Its centroid, (7, 3.67), is inside the square, but two of its corners are out of it. */
  const overTheEdge: FlatPoint[] = [[1, 1], [19, 1], [1, 9]];
  /** On the Roof's plane and under none of its raw faces: a true survivor. */
  const beside: FlatPoint[] = [[20, 20], [25, 20], [20, 25]];
  /** Too thin to erode (inradius under `HELD_INSET_CM`), wholly inside the square. */
  const thinInside: FlatPoint[] = [[1, 5], [9, 5], [1, 5.004]];
  /** The audit's probe sliver: too thin to erode, its centroid (6.33, 5.001) inside the square, but x 10 to 19 is off it. */
  const thinOverTheEdge: FlatPoint[] = [[1, 5], [19, 5], [1, 5.004]];
  /** At the area tolerance (about 6e-11 cm^2, under 1e-9), its bounding box inside the square's slack, but its far corner 1.5e-3 cm past the square's edge x = 10, beyond the re-tag slack: the square holds no part of it by area, and not all its corners. */
  const hairPastTheEdge: FlatPoint[] = [[10.0005, 1], [10.0015, 1], [10.0005, 1 + 2 ** -23]];
  /** No area at all, its corners collinear and all inside the square's lower triangle: held whole, as the sliver above is, and not shut out for want of an area to read (BSA.D461, F22). */
  const noAreaInside: FlatPoint[] = [[6, 2], [9, 2], [7.5, 2]];
  const triangles = [acrossDiagonal, overTheEdge, beside, thinInside, thinOverTheEdge, hairPastTheEdge, noAreaInside];
  const parts = [flatPart(0, internal, triangles), flatPart(1, roof, square)];
  const mesh = flatMesh(triangles, internal);
  const retagged = retagPass('flat', mesh, makeRegionModel(parts, tags));
  const source = {label: 'flat', mesh, tags, parts};

  it('gives a triangle a real face holds whole that face, though two of its raw triangles hold it between them', () => {
    expect(retagged.triTags[0].kind).toBe('Roof');
  });

  it('leaves a triangle a real face holds only in part Internal, though the face holds its centroid', () => {
    expect(retagged.triTags[1].kind).toBe('Internal');
  });

  it('leaves a triangle on a real face\'s plane that no raw face stands under Internal, to be counted as a survivor', () => {
    expect(retagged.triTags[2].kind).toBe('Internal');
    expect(retagged.triTags.filter(t => t.kind === 'Internal')).toHaveLength(4);
    expect(retagged.conflicts).toEqual([]);
  });

  it('gives a sliver too thin to erode a real face\'s tag where that face holds all of it', () => {
    expect(retagged.triTags[3].kind).toBe('Roof');
  });

  it('leaves a sliver too thin to erode Internal where part of it is off every raw face, though the face holds its centroid', () => {
    expect(retagged.triTags[4].kind).toBe('Internal');
  });

  it('leaves a triangle at the area tolerance Internal where a corner lies off every raw face, though its bounding box stands under one (BSA.D417)', () => {
    expect(retagged.triTags[5].kind).toBe('Internal');
  });

  it('gives a triangle of no area a real face\'s tag where that face holds all its corners, as it does a sliver (BSA.D461, F22)', () => {
    expect(retagged.triTags[6].kind).toBe('Roof');
  });

  it('has the region invariant accept that re-tag, and refuse a triangle relabelled though no face holds all of it', () => {
    expect(winningRegionViolations({...source, triTags: retagged.triTags})).toEqual([]);
    const wrong = retagged.triTags.map((tag, t) => (t === 1 ? tags.table[roof] : tag));
    const found = winningRegionViolations({...source, triTags: wrong});
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('though no identity\'s raw faces hold all of it');
  });

  it('has the region invariant refuse a sliver too thin to erode relabelled though part of it is off every raw face', () => {
    const wrong = retagged.triTags.map((tag, t) => (t === 4 ? tags.table[roof] : tag));
    const found = winningRegionViolations({...source, triTags: wrong});
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('though no identity\'s raw faces hold all of it');
  });

  it('has the region invariant refuse a triangle at the area tolerance relabelled though a corner is off every raw face (BSA.D417)', () => {
    const wrong = retagged.triTags.map((tag, t) => (t === 5 ? tags.table[roof] : tag));
    const found = winningRegionViolations({...source, triTags: wrong});
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('though no identity\'s raw faces hold all of it');
  });
});

describe('re-tag containment slack (spec decision 16 as amended)', () => {
  // A raw triangle on z = 0, its edge y = 0 facing -y. Float32 noise (5e-4 cm outside) is held; a genuine 5e-3 cm
  // gap, under SHELL_TOLERANCE_CM, is not.
  const tri = prepareRawTri([0, 0, 0], [100, 0, 0], [0, 100, 0], [0, 0, 1]);

  it('is RETAG_SLACK_CM = 1e-3', () => {
    expect(RETAG_SLACK_CM).toBe(1e-3);
  });

  it('holds a centroid 5e-4 cm outside an edge', () => {
    if (!tri) throw new Error('raw triangle refused');
    expect(rawTriHolds(tri, [50, -5e-4, 0])).toBe(true);
  });

  it('does not hold a centroid 5e-3 cm outside an edge', () => {
    if (!tri) throw new Error('raw triangle refused');
    expect(rawTriHolds(tri, [50, -5e-3, 0])).toBe(false);
  });
});

describe('raw parts stay addressable after the union (decision 29)', () => {
  it('keeps every part with its soup, storey and name', () => {
    const u = get('NarrowUpperStoreyGabled');
    expect(u.parts.map(p => [p.id, p.kind, p.storey])).toEqual([
      [0, 'wallPrism', 0], [1, 'hip', 0], [2, 'gable', 0], [3, 'gable', 0], [4, 'wallPrism', 1], [5, 'hip', 1], [6, 'gable', 1],
      // The cricket between the two roofs, its part after every part of the first union (decision 36).
      [7, 'gable', 0],
    ]);
    for (const p of u.parts) expect(p.soup.tris.length).toBeGreaterThan(0);
    expect(fixtureByName(u.label).name).toBe('NarrowUpperStoreyGabled');
  });
});
