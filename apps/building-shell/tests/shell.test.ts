// Step 4 end to end on every fixture: decision 32's WP3 invariants, the vertex set, the report (decision 33), and each
// fixture's own assertions (decisions 34 to 40). The vertex rules are `vertices.test.ts`'s.
import {beforeAll, describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {EdgeKind, ShellEdge, snapPoint} from '../src/edges.ts';
import {errorMessage} from '../src/errors.ts';
import {ShellFace, facePlane, loopArea} from '../src/faces.ts';
import {FixtureRing, RingSides, SHELL_FIXTURES, STOREY_HEIGHT_CM, ShellFixture, fixtureByName, ring} from '../src/fixture.ts';
import {getManifold} from '../src/manifold.ts';
import {tanDeg} from '../src/ring-forms.ts';
import {CASES} from '../src/roof/cases.ts';
import {Rect, Sel, buildFromRects} from '../src/roof/model.ts';
import {CONVENTION_CHEEK, CONVENTION_CORNER_BY_GEOMETRY, ShellBuild, ShellReport, buildShellDetailed, buildShellFromUnion} from '../src/shell.ts';
import {planChecked} from '../src/storey.ts';
import {FaceTag, Vec3, clusterKeyOf} from '../src/tags.ts';
import {unionPlans} from '../src/union.ts';
import {SNAP_STEPS_PER_CM} from '../src/weld.ts';
import {AREA_TOL, dist, faceLoopViolations, planHolds, tagPlaneViolations} from './shell-invariants.ts';
import {RISE_FRONTS_CM2, UPPER_GABLE_CM2, UPPER_ROOF_CM2, UPPER_WALL_ON_SIDE_CM2, UPPER_WALL_ON_Y0_CM2} from './narrow-upper.ts';
import {HIP_TOUCH_OFF, HIP_TOUCH_ON} from './robustness-fixtures.ts';
import {CRICKET_SINK_CM, CRICKET_TOP_MARGIN_CM} from '../src/cricket.ts';
import {facesWhere, is, near, planArea, vertexNear} from './shell-queries.ts';

const TAN30 = Math.tan(Math.PI / 6);
const TAN60 = Math.sqrt(3);

/**
 * The correctness reviewer's U (storey.test.ts): one surviving Cheek, on x = 200 over the spine. Its y = 0 line is
 * gabled over [0, 200] only, which Ring authoring cannot say (the whole union wall takes one form, spec decision 3), so
 * its storey is built from roof-gable `Sel`s, below the fixture layer, exactly as before Ring forms.
 */
const U_RECTS: Rect[] = [[0, 0, 200, 600], [0, 0, 1000, 200], [800, 0, 1000, 600]];
const U_SELS: Sel[] = [{y: 0, to: 200, form: 'gable'}];
const oneStoreyRings = (rects: Rect[], deg: number, sides: RingSides[] = []): FixtureRing[] =>
  rects.map((rect, i) => ring(rect, 0, 1, deg, sides[i]));
const U_PROBE: ShellFixture = {name: 'UProbe', cellSize: 50, storeyHeight: STOREY_HEIGHT_CM, rings: oneStoreyRings(U_RECTS, 45)};

async function buildUProbe(): Promise<ShellBuild> {
  const wasm = await getManifold();
  const plan = planChecked(U_PROBE.name, 0, 0, STOREY_HEIGHT_CM, buildFromRects(U_RECTS, U_SELS, tanDeg(45)));
  return buildShellFromUnion(U_PROBE, unionPlans(wasm, U_PROBE.name, [plan]));
}

/** One fixture's build, or the error it threw (journal decision 100, N6). */
type BuildOutcome = ShellBuild | Error;

/** Each build, or the error it threw: a fixture that fails to build fails its own tests, not the whole file. */
const builds = new Map<string, BuildOutcome>();
/** One named build to run before the tests: the fixture's name and how to build it. */
type BuildJob = [name: string, build: () => Promise<ShellBuild>];

beforeAll(async () => {
  const jobs: BuildJob[] = [
    ...[...SHELL_FIXTURES, ...FIXTURE_PROBES].map((f): BuildJob => [f.name, () => buildShellDetailed(f)]),
    [U_PROBE.name, buildUProbe],
  ];
  for (const [name, build] of jobs) {
    try {
      builds.set(name, await build());
    } catch (e) {
      builds.set(name, e instanceof Error ? e : new Error(errorMessage(e)));
    }
  }
}, 120_000);
function get(name: string): ShellBuild {
  const b = builds.get(name);
  if (!b) throw new Error(`no shell built for ${name}`);
  if (b instanceof Error) throw b;
  return b;
}
const FIXTURE_PROBES = [HIP_TOUCH_OFF, HIP_TOUCH_ON];
const ALL = [...SHELL_FIXTURES.map(f => f.name), U_PROBE.name, ...FIXTURE_PROBES.map(f => f.name)];

// ---- Helpers ----------------------------------------------------------------------------------------------------

/** The ShellEdges of `kind` running between `p` and `q`, either way round. */
function edgesBetween(b: ShellBuild, kind: EdgeKind, p: Vec3, q: Vec3): ShellEdge[] {
  return b.shell.edges.filter(e => e.kind === kind && ((near(e.a, p) && near(e.b, q)) || (near(e.a, q) && near(e.b, p))));
}
function expectEdge(b: ShellBuild, kind: EdgeKind, p: Vec3, q: Vec3): void {
  expect(edgesBetween(b, kind, p, q).map(e => e.id), `${kind} from (${p}) to (${q})`).toHaveLength(1);
}
const sumArea = (fs: ShellFace[]): number => fs.reduce((s, f) => s + f.area, 0);
const loopXs = (fs: ShellFace[]): number[] => fs.flatMap(f => f.loops.flat().map(p => p[0]));
const tagOf = (b: ShellBuild, f: number): FaceTag => b.shell.faces[f].tag;

// ---- Decision 32's WP3 invariants -------------------------------------------------------------------------------

describe('decision 32 invariants (WP3 part)', () => {
  // Spec decision 32 as amended (journal decisions 110 and 122, F-E): each face's loops against its own triangles.
  it.each(ALL)("%s: every ShellFace's loops lie within tolerance of its triangles' boundary, by Hausdorff distance", name => {
    expect(faceLoopViolations(get(name))).toEqual([]);
  });

  // Journal decision 110, C3.
  it.each(ALL)("%s: every output triangle lies on its tag's generating plane", name => {
    expect(tagPlaneViolations(get(name))).toEqual([]);
  });
});

// ---- Vertices and Edges -----------------------------------------------------------------------------------------

describe('vertices and Edges (journal decision 58)', () => {
  it.each(ALL)('%s: vertices are unique grid points, and ShellEdge ends are vertices', name => {
    const b = get(name);
    const keys = new Set(b.shell.vertices.map(v => v.p.join(',')));
    expect(keys.size).toBe(b.shell.vertices.length);
    for (const v of b.shell.vertices) expect(snapPoint(v.p)).toEqual(v.p);
    for (const e of b.shell.edges) {
      expect(b.shell.vertices[e.v[0]].p).toEqual(snapPoint(e.a));
      expect(b.shell.vertices[e.v[1]].p).toEqual(snapPoint(e.b));
    }
  });

  it("orders a ground corner's faces counter-clockwise from outside: y = 0 wall, x = 0 wall, Ground", () => {
    const b = get('NarrowUpperStorey');
    const v = vertexNear(b, [0, 0, 0]);
    const on = (n: Vec3): number => b.shell.faces.findIndex(f => f.tag.storey === 0 && near(f.normal, n) && v.faces.includes(f.id));
    const want = [on([0, -1, 0]), on([-1, 0, 0]), on([0, 0, -1])];
    const k = v.faces.indexOf(want[0]);
    expect([...v.faces.slice(k), ...v.faces.slice(0, k)]).toEqual(want);
  });

  it.each(ALL)('%s: no ShellEdge joins two faces of one identity (open question 4)', name => {
    const b = get(name);
    const id = (f: number): string => b.faces.identities[f];
    expect(b.shell.edges.filter(e => id(e.faces[0]) === id(e.faces[1])).map(e => e.id)).toEqual([]);
  });
});

// ---- The report (decision 33) ---------------------------------------------------------------------------------------

/** A fixture's report as measured: its conflict count (union.test.ts pins the strings) and the rest exactly. */
type KindsPin = Pick<ShellReport, 'newEdgeKinds' | 'newConventions'>;
type ReportPin = KindsPin & {conflicts: number};
// The shell's conventions are the Cheek's and the corner's (Cell removal decisions 6 and 7).
const SOFFIT: KindsPin = {newEdgeKinds: ['SoffitEdge', 'SoffitJunction'], newConventions: []};
const NONE: KindsPin = {newEdgeKinds: [], newConventions: []};
const CORNERED: KindsPin = {newEdgeKinds: [], newConventions: [CONVENTION_CORNER_BY_GEOMETRY]};
const REPORTS: Record<string, ReportPin> = {
  // NarrowUpperStorey's 60 degree gable would stand through the storey above, so decision 14 clips its covered stretch and no
  // Wall over Gable conflict stands. TallerUpper's 30 degree gable stays under it and is kept whole; the rim the cut leaves of it under
  // the flush wall above is Internal (covered-storey roofs decision 23, BSA.F132), so its one conflict is cured.
  NarrowUpperStorey: {conflicts: 0, ...NONE},
  NarrowUpperStoreyGabled: {conflicts: 0, ...NONE},
  TallerUpper: {conflicts: 0, ...NONE},
  Overhang: {conflicts: 0, ...SOFFIT},
  OverhangApexOnEave: {conflicts: 0, ...SOFFIT},
  Bridge: {conflicts: 0, ...SOFFIT},
  BridgeOverBlock: {conflicts: 0, ...SOFFIT},
  ValleyWings: {conflicts: 0, ...CORNERED},
  ValleyWingsPierced: {conflicts: 0, ...CORNERED},
  SingleStoreyT: {conflicts: 0, ...CORNERED},
  DefaultChalet: {conflicts: 0, ...NONE},
  // Journal decision 115: the courtyard's four inner corners are InternalCorners.
  Courtyard: {conflicts: 0, ...CORNERED},
};

describe('the report (decision 33)', () => {
  it('pins a report for every fixture', () => {
    expect(Object.keys(REPORTS).sort()).toEqual(SHELL_FIXTURES.map(f => f.name).sort());
  });

  it.each(SHELL_FIXTURES.map(f => f.name))('%s: matches its measured report', name => {
    const {report} = get(name).shell;
    const want = REPORTS[name];
    expect(report.conflicts).toHaveLength(want.conflicts);
    expect(report.survivingInternal).toBe(0);
    expect(report.unclassifiedEdges).toBe(0);
    expect(report.cheeks).toBe(0);
    expect(report.newEdgeKinds).toEqual(want.newEdgeKinds);
    expect(report.newConventions).toEqual(want.newConventions);
  });

  it.each(ALL)('%s: lists the corner convention exactly when an InternalCorner is emitted (journal decision 90)', name => {
    const {report, edges} = get(name).shell;
    expect(report.newConventions.includes(CONVENTION_CORNER_BY_GEOMETRY)).toBe(edges.some(e => e.kind === 'InternalCorner'));
  });
});

// ---- A surviving Cheek (journal decision 77) --------------------------------------------------------------------

describe('a surviving Cheek reads as a Gable (UProbe)', () => {
  it('has one Cheek face and every Edge of it classified', () => {
    const b = get(U_PROBE.name);
    const {shell} = b;
    expect(shell.report.cheeks).toBe(1);
    expect(shell.report.unclassifiedEdges).toBe(0);
    expect(shell.report.newConventions).toContain(CONVENTION_CHEEK);
    const cheeks = shell.faces.filter(f => f.tag.kind === 'Cheek');
    expect(cheeks).toHaveLength(1);
    const around = shell.edges.filter(e => e.faces.includes(cheeks[0].id));
    expect(around.length).toBeGreaterThan(0);
    for (const e of around) expect(e.kind).not.toBe('Unclassified');
    // The Cheek stands on the band end x = 200 beside the arm wall's Gable: a flat vertical GableVertical between them.
    expect(around.map(e => e.kind)).toContain('GableVertical');
  });
});

// ---- The fixtures (decisions 34 to 40) ------------------------------------------------------------------------------

/** Every fixture's storey height (journal decision 102): plates at 250, 500 and 750. */
const H = STOREY_HEIGHT_CM;

// Decision 14 clips the lower S gable off the stretch of wall top the upper storey covers (x 200 to 400), so the lower roof
// there is a hip slope, the S wall's two outer bands are rises, and the upper storey emerges instead of being swallowed. The
// values below are the golden set's (`golden/NarrowUpperStorey.json`).
describe.each(['NarrowUpperStorey', 'NarrowUpperStoreyGabled'])('%s (decisions 34 and 35, as predictions 54 and 58 change them)', name => {
  it("has storey 1's Roof faces over a surface of 39747.7: 45570.7 less the roof-roof cricket's 5822.9", () => {
    expect(Math.abs(sumArea(facesWhere(get(name), is('Roof', 1))) - UPPER_ROOF_CM2)).toBeLessThan(AREA_TOL);
  });

  it("has storey 1's Wall faces on y = 0 (50000) and on x = 200 and x = 400 (18042.2 each, prediction 58)", () => {
    const walls = facesWhere(get(name), is('Wall', 1)).map(f => [...f.normal.map(Math.round), Math.round(f.offset), Math.round(f.area * 10) / 10]);
    expect(walls).toEqual(expect.arrayContaining([[0, -1, 0, 0, UPPER_WALL_ON_Y0_CM2], [-1, 0, 0, -200, UPPER_WALL_ON_SIDE_CM2], [1, 0, 0, 400, UPPER_WALL_ON_SIDE_CM2]]));
    expect(walls).toHaveLength(3);
  });

  it("has storey 0's two Gable faces on y = 0, the rises' fronts over x 0 to 200 and 400 to 600, 34641 in all (predictions 54 and 58)", () => {
    expect(Math.abs(sumArea(facesWhere(get(name), is('Gable', 0))) - RISE_FRONTS_CM2)).toBeLessThan(AREA_TOL);
  });

  it('has the rises\' Ridges at x = 100 and x = 500, 100 cm long at z = 423.2, and no GableVertical or GableHorizontal', () => {
    const b = get(name);
    expectEdge(b, 'Ridge', [100, 0, H + 100 * TAN60], [100, 100, H + 100 * TAN60]);
    expectEdge(b, 'Ridge', [500, 0, H + 100 * TAN60], [500, 100, H + 100 * TAN60]);
    expect(b.shell.edges.filter(e => e.kind === 'GableVertical' || e.kind === 'GableHorizontal')).toEqual([]);
  });

  it('has FloorLine at z = 250 over x 200 to 400, WallPlate at z = 250 over x 0 to 200 and x 400 to 600 on the upper storey\'s own wall bases', () => {
    const b = get(name);
    expectEdge(b, 'FloorLine', [200, 0, H], [400, 0, H]);
    expectEdge(b, 'WallPlate', [0, 0, H], [200, 0, H]);
    expectEdge(b, 'WallPlate', [400, 0, H], [600, 0, H]);
  });
});

describe('NarrowUpperStoreyGabled (decision 35, as prediction 58 changes it)', () => {
  it("differs from NarrowUpperStorey by storey 1's Gable on y = 0 (10000), where NarrowUpperStorey has a fourth Roof face", () => {
    const kinds = (n: string): string[] => facesWhere(get(n), t => t.storey === 1).map(f => f.tag.kind).sort();
    expect(kinds('NarrowUpperStorey')).toEqual(['Roof', 'Roof', 'Roof', 'Roof', 'Wall', 'Wall', 'Wall']);
    expect(kinds('NarrowUpperStoreyGabled')).toEqual(['Gable', 'Roof', 'Roof', 'Roof', 'Wall', 'Wall', 'Wall']);
    const gable = facesWhere(get('NarrowUpperStoreyGabled'), is('Gable', 1));
    expect(Math.abs(sumArea(gable) - UPPER_GABLE_CM2)).toBeLessThan(AREA_TOL);
  });
});

describe('TallerUpper (decision 36)', () => {
  const low = H + 200 * TAN30; // 365.5
  const apex = H + 300 * TAN30; // 423.2

  it("has storey 1's Roof faces over plan area 40000", () => {
    expect(Math.abs(planArea(facesWhere(get('TallerUpper'), is('Roof', 1))) - 40000)).toBeLessThan(AREA_TOL);
  });

  it('has its lower Ridge only from y = 200 to y = 300 at x = 300', () => {
    const b = get('TallerUpper');
    const lower = b.shell.edges.filter(e => e.kind === 'Ridge' && e.faces.every(f => is('Roof', 0)(tagOf(b, f))));
    expect(lower).toHaveLength(1);
    expectEdge(b, 'Ridge', [300, 200, apex], [300, 300, apex]);
  });

  it('has RingJunctions along x = 200 and x = 400 at z = 365.5 over y 0 to 200', () => {
    const b = get('TallerUpper');
    expectEdge(b, 'RingJunction', [200, 0, low], [200, 200, low]);
    expectEdge(b, 'RingJunction', [400, 0, low], [400, 200, low]);
  });

  it('has two sloped RingJunctions on y = 200 meeting at (300, 200, 423.2)', () => {
    const b = get('TallerUpper');
    expectEdge(b, 'RingJunction', [200, 200, low], [300, 200, apex]);
    expectEdge(b, 'RingJunction', [300, 200, apex], [400, 200, low]);
  });
});

describe('Overhang (decision 37)', () => {
  const apex = H + 300 * TAN30; // 423.2

  it("has storey 1's Underside only over x 600 to 900, area 180000", () => {
    const u = facesWhere(get('Overhang'), is('Underside', 1));
    expect(Math.abs(sumArea(u) - 180000)).toBeLessThan(AREA_TOL);
    for (const x of loopXs(u)) { expect(x).toBeGreaterThanOrEqual(600 - SHELL_TOLERANCE_CM); expect(x).toBeLessThanOrEqual(900 + SHELL_TOLERANCE_CM); }
  });

  it("has storey 0's Roof only over x 0 to 300, plan area 180000", () => {
    const r = facesWhere(get('Overhang'), is('Roof', 0));
    expect(Math.abs(planArea(r) - 180000)).toBeLessThan(AREA_TOL);
    for (const x of loopXs(r)) expect(x).toBeLessThanOrEqual(300 + SHELL_TOLERANCE_CM);
  });

  it('has SoffitEdge along x = 900, and along y = 0 and y = 600 over x 600 to 900', () => {
    const b = get('Overhang');
    expectEdge(b, 'SoffitEdge', [900, 0, H], [900, 600, H]);
    expectEdge(b, 'SoffitEdge', [600, 0, H], [900, 0, H]);
    expectEdge(b, 'SoffitEdge', [600, 600, H], [900, 600, H]);
  });

  it('has SoffitJunction along x = 600 at z = 250', () => {
    expectEdge(get('Overhang'), 'SoffitJunction', [600, 0, H], [600, 600, H]);
  });

  it('has a ^-shaped RingJunction on x = 300 through (300, 0, 250), (300, 300, 423.2) and (300, 600, 250)', () => {
    const b = get('Overhang');
    expectEdge(b, 'RingJunction', [300, 0, H], [300, 300, apex]);
    expectEdge(b, 'RingJunction', [300, 300, apex], [300, 600, H]);
  });
});

describe('Bridge (decision 38)', () => {
  it('has no Roof face of storey 0 or storey 1', () => {
    expect(facesWhere(get('Bridge'), t => t.kind === 'Roof' && t.storey < 2)).toEqual([]);
  });

  it("has storey 2's Underside over x 200 to 800, area 360000", () => {
    const u = facesWhere(get('Bridge'), is('Underside', 2));
    expect(Math.abs(sumArea(u) - 360000)).toBeLessThan(AREA_TOL);
    for (const x of loopXs(u)) { expect(x).toBeGreaterThanOrEqual(200 - SHELL_TOLERANCE_CM); expect(x).toBeLessThanOrEqual(800 + SHELL_TOLERANCE_CM); }
  });

  it.each([200, 800])('has SoffitJunction, FloorLine and GroundLine along the inner wall x = %i', x => {
    const b = get('Bridge');
    expectEdge(b, 'SoffitJunction', [x, 0, 2 * H], [x, 600, 2 * H]);
    expectEdge(b, 'FloorLine', [x, 0, H], [x, 600, H]);
    expectEdge(b, 'GroundLine', [x, 0, 0], [x, 600, 0]);
  });
});

describe('BridgeOverBlock (decision 38)', () => {
  const apex = H + 300 * TAN30; // 423.2
  const low = H + 200 * TAN30; // 365.5
  // The crickets (covered-storey roofs decisions 26, 29 and 30): the block's W and E hip faces fall toward the towers' inner walls, so a cricket stands on each. Its
  // ridge is at y = 300, `CRICKET_TOP_MARGIN_CM` under the block's Ridge, and runs from the tower's wall to where the block's hip face stands over it.
  const ridgeTop = apex - CRICKET_TOP_MARGIN_CM;
  const ridgeEnd = (ridgeTop - H) / TAN30;
  // Its rakes start `CRICKET_SINK_CM` under the junction's tips, 100 cm from the ridge, so each tip keeps a level stub of that sink over the rakes' tangent.
  const stub = CRICKET_SINK_CM / ((ridgeTop - low + CRICKET_SINK_CM) / 100);

  it("has storey 0's Roof over x 200 to 800, its Ridge whole from x 300 to 700 at z 423.2 and a cricket's Ridge from each tower's wall to under it, 0.1 cm lower", () => {
    const b = get('BridgeOverBlock');
    const r = facesWhere(b, is('Roof', 0));
    expect(Math.abs(planArea(r) - 360000)).toBeLessThan(AREA_TOL);
    for (const x of loopXs(r)) { expect(x).toBeGreaterThanOrEqual(200 - SHELL_TOLERANCE_CM); expect(x).toBeLessThanOrEqual(800 + SHELL_TOLERANCE_CM); }
    const ridge = edgesBetween(b, 'Ridge', [300, 300, apex], [700, 300, apex]);
    expect(ridge).toHaveLength(1);
    expect(ridge[0].faces.every(f => is('Roof', 0)(tagOf(b, f)))).toBe(true);
    for (const [x0, x1] of [[200, ridgeEnd], [1000 - ridgeEnd, 800]]) expect(edgesBetween(b, 'Ridge', [x0, 300, ridgeTop], [x1, 300, ridgeTop])).toHaveLength(1);
  });

  it('has no Roof face of storey 1', () => {
    expect(facesWhere(get('BridgeOverBlock'), is('Roof', 1))).toEqual([]);
  });

  it("has storey 2's Underside over x 200 to 800, area 360000", () => {
    const u = facesWhere(get('BridgeOverBlock'), is('Underside', 2));
    expect(Math.abs(sumArea(u) - 360000)).toBeLessThan(AREA_TOL);
    for (const x of loopXs(u)) { expect(x).toBeGreaterThanOrEqual(200 - SHELL_TOLERANCE_CM); expect(x).toBeLessThanOrEqual(800 + SHELL_TOLERANCE_CM); }
  });

  it.each([200, 800])("meets the tower's inner wall x = %i by sloped RingJunctions, the hip's to y = 200 and the cricket's to the Ridge's end, a stub between", x => {
    const b = get('BridgeOverBlock');
    expectEdge(b, 'RingJunction', [x, 0, H], [x, 200, low]);
    expectEdge(b, 'RingJunction', [x, 200, low], [x, 200 + stub, low]);
    expectEdge(b, 'RingJunction', [x, 200 + stub, low], [x, 300, ridgeTop]);
    expectEdge(b, 'RingJunction', [x, 300, ridgeTop], [x, 400 - stub, low]);
    expectEdge(b, 'RingJunction', [x, 400 - stub, low], [x, 400, low]);
    expectEdge(b, 'RingJunction', [x, 400, low], [x, 600, H]);
    for (const e of b.shell.edges.filter(e => e.faces.some(f => is('Roof', 0)(tagOf(b, f))) && e.faces.some(f => is('Wall', 1)(tagOf(b, f))))) {
      expect(e.kind).toBe('RingJunction');
    }
  });
});

describe('ValleyWings (decision 39)', () => {
  it("has a Valley on x + y = 1000 ending on storey 1's y = 300 wall at (700, 300, 350), where two RingJunctions meet", () => {
    const b = get('ValleyWings');
    const valleys = b.shell.edges.filter(e => e.kind === 'Valley' && e.faces.every(f => is('Roof', 0)(tagOf(b, f))));
    expect(valleys).toHaveLength(1);
    const [v] = valleys;
    for (const p of [v.a, v.b]) expect(Math.abs(p[0] + p[1] - 1000)).toBeLessThanOrEqual(SHELL_TOLERANCE_CM);
    const end: Vec3 = [700, 300, H + 100];
    expect(near(v.a, end) || near(v.b, end)).toBe(true);
    const meet = b.shell.edges.filter(e => e.kind === 'RingJunction' && (near(e.a, end) || near(e.b, end)));
    expect(meet).toHaveLength(2);
    for (const e of meet) expect(e.faces.some(f => is('Wall', 1)(tagOf(b, f)))).toBe(true);
  });

  it('has no Roof face of storey 0 meeting a Roof face of storey 1, by a shared Edge or a shared vertex', () => {
    const b = get('ValleyWings');
    const kinds = (e: ShellEdge): string => e.faces.map(f => `${tagOf(b, f).kind}${tagOf(b, f).storey}`).sort().join('|');
    expect(b.shell.edges.filter(e => kinds(e) === 'Roof0|Roof1')).toEqual([]);
    // Journal decision 96, F8: nor at a vertex.
    const both = b.shell.vertices.filter(v => v.faces.some(f => is('Roof', 0)(tagOf(b, f))) && v.faces.some(f => is('Roof', 1)(tagOf(b, f))));
    expect(both.map(v => v.p)).toEqual([]);
  });

  it('has no Unclassified Edge', () => {
    expect(get('ValleyWings').shell.edges.filter(e => e.kind === 'Unclassified')).toEqual([]);
  });
});

describe('SingleStoreyT (decision 40)', () => {
  const case2a = CASES.find(c => c.id === '2a');

  it("has its Roof and Gable top surface at case 2a's expected(p) plus the plate, on a 25 cm grid inside the footprint", () => {
    if (!case2a?.expected) throw new Error('case 2a has no expected(p)');
    const expected = case2a.expected;
    const roofs = facesWhere(get('SingleStoreyT'), t => t.kind === 'Roof');
    const strictlyInside = (x: number, y: number): boolean =>
      (x > 0 && x < 1000 && y > 0 && y < 500) || (x >= 1000 && x < 1400 && y > 150 && y < 350);
    let checked = 0;
    for (let x = 25; x < 1400; x += 25) {
      for (let y = 25; y < 500; y += 25) {
        if (!strictlyInside(x, y)) continue;
        const zs = roofs.filter(f => planHolds(f, x, y)).map(f => (f.offset - f.normal[0] * x - f.normal[1] * y) / f.normal[2]);
        expect(zs.length, `no Roof face over (${x}, ${y})`).toBeGreaterThan(0);
        expect(Math.abs(Math.max(...zs) - (H + expected({x, y}))), `top at (${x}, ${y})`).toBeLessThanOrEqual(SHELL_TOLERANCE_CM);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(800);
  });

  // Interpretation, reported to the arc lead: "its report is empty" is read as empty of findings. Taken literally it
  // cannot hold: its two InternalCorners list journal decision 90's convention, which the spec says is not a defect. It
  // is pinned in REPORTS above.
  it('has a report empty of findings: no conflict, no surviving Internal, no Unclassified Edge, no Cheek, no new kind', () => {
    const {report} = get('SingleStoreyT').shell;
    expect({conflicts: report.conflicts, survivingInternal: report.survivingInternal, unclassifiedEdges: report.unclassifiedEdges,
      cheeks: report.cheeks, newEdgeKinds: report.newEdgeKinds}).toEqual({
      conflicts: [], survivingInternal: 0, unclassifiedEdges: 0, cheeks: 0, newEdgeKinds: [],
    });
  });
});

describe('DefaultChalet (decision 40, journal decision 103)', () => {
  const TAN22_5 = Math.tan(Math.PI / 8);
  const ridgeZ = H + 500 * TAN22_5; // 457.1

  it('has one Ridge, from (0, 500, 457.1) to (1000, 500, 457.1)', () => {
    const b = get('DefaultChalet');
    expect(b.shell.edges.filter(e => e.kind === 'Ridge')).toHaveLength(1);
    expectEdge(b, 'Ridge', [0, 500, ridgeZ], [1000, 500, ridgeZ]);
  });

  // The Gable's base corners lie on the 1/1024 cm grid; its apex at z = 457.10678 does not, and the raw parts' snap
  // (spec decision 11) moves it at most half a grid step, so over the 1000 cm base the area may move 500 / 2048 cm².
  // Measured: 103553.23, the apex snapped to 457.10645.
  it('has two Gable faces, each of area 103553.4 to within the apex snap', () => {
    const gables = facesWhere(get('DefaultChalet'), t => t.kind === 'Gable');
    expect(gables).toHaveLength(2);
    for (const f of gables) expect(Math.abs(f.area - 500 * 500 * TAN22_5)).toBeLessThanOrEqual(500 / (2 * SNAP_STEPS_PER_CM));
  });

  it('has four Verge Edges and two Eaves Edges', () => {
    const {edges} = get('DefaultChalet').shell;
    expect(edges.filter(e => e.kind === 'Verge')).toHaveLength(4);
    expect(edges.filter(e => e.kind === 'Eaves')).toHaveLength(2);
  });

  it('has a report empty of findings, in the sense SingleStoreyT has', () => {
    const {report} = get('DefaultChalet').shell;
    expect({conflicts: report.conflicts, survivingInternal: report.survivingInternal, unclassifiedEdges: report.unclassifiedEdges,
      cheeks: report.cheeks, newEdgeKinds: report.newEdgeKinds}).toEqual({
      conflicts: [], survivingInternal: 0, unclassifiedEdges: 0, cheeks: 0, newEdgeKinds: [],
    });
  });
});

// ---- The degenerate twins: decision 32's invariants plus their measured topology -----------------------------------

/** Faces per kind and storey, ShellEdges per kind, and the vertex count, as measured. */
interface TwinTopology { faces: Record<string, number>; edges: Record<string, number>; vertices: number }
const TWIN_TOPOLOGY: Record<string, TwinTopology> = {
  OverhangApexOnEave: {
    faces: {Ground0: 1, Roof0: 3, Roof1: 4, Underside1: 1, Wall0: 4, Wall1: 5},
    edges: {Eaves: 8, ExternalCorner: 8, FloorLine: 2, GroundLine: 4, Hip: 6, RingJunction: 2, SoffitEdge: 3, SoffitJunction: 1},
    vertices: 18,
  },
  // Re-measured under journal decision 96's plane identity: the L's two collinear walls on y = 0 and on x = 1000 are
  // now one face each (Wall0 8 -> 6), so their flat WallVertical seams go (2 -> 0) and the Eaves and GroundLines they
  // split join (12 -> 10, 8 -> 6).
  ValleyWingsPierced: {
    faces: {Gable0: 2, Ground0: 1, Roof0: 4, Roof1: 4, Wall0: 6, Wall1: 6},
    edges: {Eaves: 10, ExternalCorner: 9, GroundLine: 6, Hip: 5, InternalCorner: 1, Ridge: 2, RingJunction: 6, Valley: 5, Verge: 4, WallPlate: 2},
    vertices: 29,
  },
};

describe.each(Object.keys(TWIN_TOPOLOGY))('%s (degenerate twin)', name => {
  const count = (keys: string[]): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const k of [...keys].sort()) out[k] = (out[k] ?? 0) + 1;
    return out;
  };

  it('has its measured faces and Edges', () => {
    const b = get(name);
    expect(count(b.shell.faces.map(f => `${f.tag.kind}${f.tag.storey}`))).toEqual(TWIN_TOPOLOGY[name].faces);
    expect(count(b.shell.edges.map(e => e.kind))).toEqual(TWIN_TOPOLOGY[name].edges);
    expect(b.shell.vertices.length).toBe(TWIN_TOPOLOGY[name].vertices);
  });
});

describe('OverhangApexOnEave pinch (decision 37)', () => {
  it("splits storey 1's x = 250 wall into two faces touching only at (250, 250, 500)", () => {
    const b = get('OverhangApexOnEave');
    const pinch: Vec3 = [250, 250, 2 * H];
    const halves = facesWhere(b, is('Wall', 1)).filter(f => near(f.normal, [-1, 0, 0]) && Math.abs(f.offset + 250) <= SHELL_TOLERANCE_CM);
    expect(halves).toHaveLength(2);
    for (const f of halves) expect(f.loops.flat().some(p => near(p, pinch))).toBe(true);
    expect(b.shell.edges.filter(e => e.faces.includes(halves[0].id) && e.faces.includes(halves[1].id))).toEqual([]);
    expect(vertexNear(b, pinch).faces.filter(f => f === halves[0].id || f === halves[1].id)).toHaveLength(2);
  });
});

// ---- The correctness review's findings (journal decision 96) ------------------------------------------------------

describe('F2: a hole touching its face\'s outer loop is two simple loops', () => {
  it("gives storey 0's west roof face an outer loop and storey 1's footprint as a hole touching it at (100, 100, 350)", () => {
    const b = get(HIP_TOUCH_ON.name);
    const west = facesWhere(b, is('Roof', 0)).filter(f => near(f.normal, [-Math.SQRT1_2, 0, Math.SQRT1_2]));
    expect(west).toHaveLength(1);
    const [outer, hole, ...rest] = west[0].loops;
    expect(rest).toEqual([]);
    for (const loop of [outer, hole]) expect(new Set(loop.map(p => snapPoint(p).join(','))).size).toBe(loop.length);
    expect(loopArea(outer, west[0].normal)).toBeGreaterThan(0);
    // The footprint [50, 100] x [100, 200] on z = 250 + x, and the cricket on its E wall (covered-storey roofs decisions 26 and 33): its ridge stands `CRICKET_TOP_MARGIN_CM` under
    // the W face's own height 150 cm from the wall, so the hole is the footprint with the cricket's triangle joined by two stubs, its apex at (149.9, 150, 399.9). Its plan is the
    // footprint's 5000 cm2 and the triangle's 2446.0 (a base of 98.04 over a height of 49.9), 7446.0 cm2, which the 45 degree face makes 10530.24.
    const corners: Vec3[] = [[50, 100, H + 50], [100, 100, H + 100], [100, 200, H + 100], [50, 200, H + 50]];
    expect(Math.abs(loopArea(hole, west[0].normal) + 10530.24)).toBeLessThan(AREA_TOL);
    expect(hole).toHaveLength(7);
    for (const c of corners) expect(hole.some(p => near(p, c))).toBe(true);
    expect(hole.some(p => near(p, [150 - CRICKET_TOP_MARGIN_CM, 150, H + 150 - CRICKET_TOP_MARGIN_CM]))).toBe(true);
    expect(outer.some(p => near(p, [100, 100, H + 100]))).toBe(true);
  });
});

describe('F6: the shell does not depend on how the plan was split into Rings', () => {
  /** A face by what it is: identity on its plane, area, and its loops' points; never its id, wall or part. */
  const faceSig = (b: ShellBuild, f: ShellFace): string => {
    const loops = f.loops.map(l => l.map(p => snapPoint(p).map(x => x.toFixed(2)).join(',')).sort().join(' ')).sort();
    return `${f.tag.kind}|${f.tag.storey}|${clusterKeyOf(facePlane(f), b.union.tags.clusters)}|${f.area.toFixed(1)}|${loops.join(' / ')}`;
  };
  const edgeSig = (b: ShellBuild, e: ShellEdge): string => {
    const ends = [e.a, e.b].map(p => snapPoint(p).map(x => x.toFixed(2)).join(',')).sort();
    return `${e.kind}|${ends.join(' ')}|${e.faces.map(f => faceSig(b, b.shell.faces[f])).sort().join(' & ')}`;
  };

  it("builds Bridge's storey 2 from 3 Rings exactly as from 1, face for face and Edge for Edge", async () => {
    const three = get('Bridge');
    const bridge = fixtureByName('Bridge');
    const one = await buildShellDetailed({
      ...bridge, name: 'BridgeOneRing',
      rings: [ring([0, 0, 200, 600], 0, 2, 30), ring([800, 0, 1000, 600], 0, 2, 30), ring([0, 0, 1000, 600], 2, 1, 30)],
    });
    expect(three.shell.faces.map(f => faceSig(three, f)).sort()).toEqual(one.shell.faces.map(f => faceSig(one, f)).sort());
    expect(three.shell.edges.map(e => edgeSig(three, e)).sort()).toEqual(one.shell.edges.map(e => edgeSig(one, e)).sort());
    expect(three.shell.vertices.length).toBe(one.shell.vertices.length);
  });

  it("gives Bridge's storey 2 one Wall face per wall plane and no flat WallVertical seam", () => {
    const b = get('Bridge');
    expect(facesWhere(b, is('Wall', 2))).toHaveLength(4);
    expect(b.shell.edges.filter(e => e.kind === 'WallVertical')).toEqual([]);
  });
});

describe('fixture coverage', () => {
  it('builds every fixture in the roster', () => {
    for (const f of SHELL_FIXTURES) expect(fixtureByName(f.name).name).toBe(get(f.name).shell.fixture);
  });
});
