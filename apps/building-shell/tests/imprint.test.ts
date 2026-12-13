// Spec decision 15 as amended (journal decision 111, F41): the imprint cuts the union along every winner boundary
// before any tag is decided, so every output triangle lies wholly within one winning region. The invariant runs on
// every fixture and on the robustness sets; the 300 cm cases a corner probe found mislabelled are named regressions.
import {beforeAll, describe, expect, it} from 'vitest';
import {SHELL_FIXTURES, STOREY_HEIGHT_CM, ShellFixture, named, ring} from '../src/fixture.ts';
import {imprintRegions} from '../src/imprint.ts';
import {makeRegionModel} from '../src/regions.ts';
import {FaceTag, addFace, makeShellTags} from '../src/tags.ts';
import {triArea} from '../src/mesh.ts';
import {ShellUnion, retagPass, taggedArea, unionShell} from '../src/union.ts';
import {FlatPoint, UP, flatMesh, flatPart} from './flat-mesh.ts';
import {REVIEWER_STOREY_HEIGHT_CM, randomFixtures, sweepFixtures} from './robustness-fixtures.ts';
import {RISE_FRONTS_CM2, UPPER_WALL_ON_SIDE_CM2, UPPER_WALL_ON_Y0_CM2} from './narrow-upper.ts';
import {AREA_TOL} from './shell-invariants.ts';
import {winningRegionViolations} from './winning-regions.ts';

const kindOf = (kind: FaceTag['kind'], storey: number) => (t: FaceTag): boolean => t.kind === kind && t.storey === storey;

/** Every robustness case, as the robustness gate runs them: the pitch sweep and seed 1's 80 random fixtures. */
const robustnessCases = (h: number): ShellFixture[] => [...sweepFixtures(h), ...randomFixtures(1, 80, h)];

/**
 * The cases the corner probe found mislabelled: its four that decision 14's clip and the cut cure (journal decision 111), and Fuzz47,
 * whose contested gable is a hip with a rise (journal decision 206).
 */
const CURED_REGRESSIONS = ['P36.089u', 'P39.376u', 'P49.583u', 'P55.984u', 'Fuzz47'];

describe('the imprint on the fixtures (spec decision 15 as amended)', () => {
  const results = new Map<string, ShellUnion>();
  beforeAll(async () => {
    for (const f of SHELL_FIXTURES) results.set(f.name, await unionShell(f));
  }, 120_000);
  const get = (name: string): ShellUnion => {
    const u = results.get(name);
    if (!u) throw new Error(`no union built for ${name}`);
    return u;
  };

  it.each(SHELL_FIXTURES.map(f => [f.name]))('%s: every output triangle lies within one winning region, tagged its winner', name => {
    expect(winningRegionViolations(get(name))).toEqual([]);
  });

  // Covered-storey roofs predictions 54 and 58 (amended): NarrowUpperStoreyGabled, the one fixture the imprint cut (F41), has no
  // Wall over Gable on y = 0 now, since the lower gable is clipped off the covered stretch.
  it('finds the winner boundaries of NarrowUpperStoreyGabled and leaves it closed', () => {
    expect(get('NarrowUpperStoreyGabled').imprint.boundaries).toBeGreaterThan(0);
    const u = get('NarrowUpperStoreyGabled');
    expect({status: u.status, closed: u.closed, genus: u.genus}).toEqual({status: 'NoError', closed: true, genus: 0});
  });

  it("gives NarrowUpperStoreyGabled storey 1's Wall 50000 on y = 0 and storey 0's Gable 34641 (F41, as prediction 58 changes it)", () => {
    const u = get('NarrowUpperStoreyGabled');
    expect(Math.abs(taggedArea(u, kindOf('Wall', 1)) - (UPPER_WALL_ON_Y0_CM2 + 2 * UPPER_WALL_ON_SIDE_CM2))).toBeLessThan(AREA_TOL);
    expect(Math.abs(taggedArea(u, kindOf('Gable', 0)) - RISE_FRONTS_CM2)).toBeLessThan(AREA_TOL);
  });
});

describe.each([REVIEWER_STOREY_HEIGHT_CM, STOREY_HEIGHT_CM])('the imprint on the robustness sets at %i cm storeys', h => {
  const cases = robustnessCases(h);
  const results = new Map<string, ShellUnion>();
  beforeAll(async () => {
    for (const f of cases) results.set(f.name, await unionShell(f));
  }, 300_000);

  it('runs every sweep and random case', () => {
    expect(results.size).toBe(660);
  });

  it('keeps every output triangle within one winning region, tagged its winner, in every case', () => {
    const found = [...results.values()].flatMap(u => winningRegionViolations(u));
    expect(found).toEqual([]);
  });
});

describe('the corner probe\'s mislabelled cases (journal decision 111): named regressions at 300 cm', () => {
  const all = robustnessCases(REVIEWER_STOREY_HEIGHT_CM);
  it.each(CURED_REGRESSIONS)('%s: builds closed, and every triangle lies within one region', async name => {
    const u = await unionShell(named(all, name, 'the robustness cases'));
    expect(u.closed).toBe(true);
    expect(winningRegionViolations(u)).toEqual([]);
  });

  it('Fuzz47 builds a rise where its contested gable stood', async () => {
    expect((await unionShell(named(all, 'Fuzz47', 'the robustness cases'))).plans.some(p => p.rises?.length)).toBe(true);
  });
});

/**
 * Journal decision 122, F-A: the combined reviewer's off-centre cases (probe A), storey 0 `[0,0,600,600]` gabled on
 * y = 0 at 60 degrees under a gabled storey 1. With the imprint left out, seven sample points per triangle found no
 * straddle in these three, and a dense check did; the exact polygon test finds it.
 */
const offCentre = (name: string, upper: [number, number, number, number]): ShellFixture => ({
  name, cellSize: 50, storeyHeight: STOREY_HEIGHT_CM,
  rings: [ring([0, 0, 600, 600], 0, 1, 60, {S: {form: 'gable'}}), ring(upper, 1, 1, 45, {S: {form: 'gable'}})],
});

describe.each([
  ['OffE60', [150, 0, 250, 200]], ['OffF60', [160, 0, 290, 200]], ['OffG60', [350, 0, 450, 200]],
] as const)("F-A's reproducer %s", (name, upper) => {
  it('has every triangle within one region (prediction 54: no Gable stands on the covered stretch)', async () => {
    const u = await unionShell(offCentre(name, [...upper]));
    expect(winningRegionViolations(u)).toEqual([]);
  });
});

/**
 * The imprint's cut, anchored on a synthetic mesh (BSA.D416): no production build in the roster needs the cut, since Manifold's triangulation
 * has not straddled a winner boundary, but decision 15's every triangle within one winning region must hold by construction. A Roof's raw
 * square and a Wall's, side by side on z = 0, and one output triangle across their shared edge x = 10.
 */
describe('the imprint cuts an output triangle that straddles a winner boundary (spec decision 15)', () => {
  const tags = makeShellTags();
  const roof = addFace(tags, {kind: 'Roof', storey: 0, wall: -1, plane: 0, part: 0}, UP);
  const wall = addFace(tags, {kind: 'Wall', storey: 0, wall: 0, plane: -1, part: 1}, UP);
  const squareOver = (x0: number): FlatPoint[][] => [[[x0, 0], [x0 + 10, 0], [x0 + 10, 10]], [[x0, 0], [x0 + 10, 10], [x0, 10]]];
  const parts = [flatPart(0, roof, squareOver(0)), flatPart(1, wall, squareOver(10))];
  const model = makeRegionModel(parts, tags);
  /** Corners (2, 1), (18, 1), (2, 9): 64 cm^2, of which 16 lie over the Wall's square, right of x = 10. */
  const straddling: FlatPoint[][] = [[[2, 1], [18, 1], [2, 9]]];
  const mesh = flatMesh(straddling, roof);
  const source = (m: typeof mesh, triTags: ReturnType<typeof retagPass>['triTags']) => ({label: 'straddle', mesh: m, tags, parts, triTags});

  it('is straddled without the imprint: the centroid reads Roof for the whole triangle, and the region invariant says so', () => {
    const bare = retagPass('straddle', mesh, model);
    expect(bare.triTags.map(t => t.kind)).toEqual(['Roof']);
    const found = winningRegionViolations(source(mesh, bare.triTags));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('straddles regions won by');
  });

  it('cuts the triangle along x = 10, keeps its area, and tags each piece its region\'s winner', () => {
    const cut = imprintRegions(mesh, model);
    expect(cut.stats.boundaries).toBeGreaterThan(0);
    expect(cut.stats.split).toBe(1);
    expect(cut.stats.added).toBeGreaterThan(0);
    const {triTags} = retagPass('straddle', cut.mesh, model);
    expect(winningRegionViolations(source(cut.mesh, triTags))).toEqual([]);
    const areaOf = (kind: FaceTag['kind']): number => triTags.reduce((s, t, i) => (t.kind === kind ? s + triArea(cut.mesh, i) : s), 0);
    expect(areaOf('Roof')).toBeCloseTo(48, 6);
    expect(areaOf('Wall')).toBeCloseTo(16, 6);
  });
});
