// Covered-storey roofs, unit U3 (`building-shell-covered-storey-roofs-decisions.md`), the crickets as BSA.D424, BSA.D425 and BSA.D433 specify them, placed by construction:
// decisions 18, 26 to 36, 57, 61, 70 to 78, the cricket clauses of tests 39 and 42, and tests 40, 41 and 75. The generated layouts are `cricket-sweep.test.ts`'s.
import {beforeAll, describe, expect, it} from 'vitest';
import {withCutsAndEnds} from '../src/bury.ts';
import {withDrops} from '../src/cover.ts';
import {
  CRICKET_EMBED_CM, CRICKET_LABEL, CRICKET_SINK_CM, CRICKET_TOP_MARGIN_CM, CricketPiece, Junction, cricketKey, cricketPieces, cricketRidge, cricketStubs, sideTarget, storeyJunctions, withCrickets, withOwnBuilding,
} from '../src/cricket.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {ShellFixture, named, ring, storeysOf, towerThroughPlate} from '../src/fixture.ts';
import {CRICKETS_OFF} from './cricket-free.ts';
import {SOLID_EXPECTED, drawnFixture, gapFixture, nudgeFixtures} from './robustness-fixtures.ts';
import {DEFAULT_BUILD_OPTIONS} from '../src/build-options.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {pointSinks} from '../src/point-sinks.ts';
import {degOfTan, tanDeg} from '../src/ring-forms.ts';
import {storeyPieces} from '../src/rise.ts';
import {BBox, Pt} from '../src/roof/model.ts';
import {ShellBuild, buildShellDetailed, buildShellFromUnion} from '../src/shell.ts';
import {StoreyPlan, buildCrickets, cricketsOf, cricketsOfPlan, makePartContext, planStorey} from '../src/storey.ts';
import {inverseRidges} from '../src/trough.ts';
import {unionShellStaged} from '../src/union.ts';
import type {ShellFace} from '../src/faces.ts';
import type {Piece} from '../src/roof/algoB.ts';
import {makeShellTags, type Vec3} from '../src/tags.ts';
import {add3, dist3} from '../src/vec3.ts';
import type {ShellVertex} from '../src/vertices.ts';
import {CricketEnds, apexReaches, cricketEnds, cricketFinds, endClasses, ridgeClearances, troughUnder} from './cricket-ends.ts';
import {inverseRidgeViolations, invariantViolations} from './shell-invariants.ts';
import {covered} from './covered-roofs.ts';
import {cricketCauses} from './covered-locality.ts';
import {cricketBoxes, facesWhere, inBox, partsOfPiece} from './shell-queries.ts';
import {found, memoBuilds, shellFixture} from './test-builds.ts';
import {topHeight, topSurfaceDifferences} from './top-surface.ts';

const build = memoBuilds();

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

/** Every storey of `f` planned and decided as the pipeline decides it before any cricket: drops, then cuts and ends. */
const decided = (f: ShellFixture): StoreyPlan[] => withCutsAndEnds(wasm, withDrops(wasm, storeysOf(f).map(n => planStorey(f, n))));

/** The crickets of storey `n` of a build. */
const cricketsOfStorey = (b: ShellBuild, n: number): CricketPiece[] => cricketsOf(b.union.plans.filter(p => p.storey === n));

/** A hipped box with no inverse ridge, and Court13 at 250 cm, whose ridge stands under an off-centre apex. */
const HIPPED_BOX = shellFixture('HippedBox', [ring([0, 0, 1000, 600], 0, 1, 30)]);
const court13 = (): ShellFixture => drawnFixture('courtyard', 's1h250/Court13');

/** The junctions storey `n` of `f` owns, read off the build's cricket-free shell. */
const junctionsOf = (b: ShellBuild, f: ShellFixture, n: number): Junction[] => storeyJunctions(b.cricketFree, decided(f), n);

/** Every junction of `f`'s build with the storey plan, decided as the pipeline decides it, that owns it. */
const junctionPairs = (b: ShellBuild, f: ShellFixture): (readonly [StoreyPlan, Junction])[] =>
  decided(f).flatMap(p => junctionsOf(b, f, p.storey).map(j => [p, j] as const));

/** The plate of storey `n` of a build. */
const plateOf = (b: ShellBuild, n: number): number => found(b.union.plans.find(p => p.storey === n), `storey ${n}`).plate;

/** The faces of the cricket-free shell standing behind a junction's trough, by kind and storey. */
const backFacesOf = (b: ShellBuild, j: Junction): [kind: string, storey: number][] =>
  (j.back.kind === 'face' ? j.back.faces : []).map(id => [b.cricketFree.faces[id].tag.kind, b.cricketFree.faces[id].tag.storey]);

/** The one cricket of a build whose two rakes take unequal pitches, with the plan it belongs to: under an off-centre apex (decision 29). */
function unequalCricket(b: ShellBuild): [StoreyPlan, CricketPiece] {
  const pairs = b.union.plans.flatMap(plan => cricketsOfPlan(plan).map((c): [StoreyPlan, CricketPiece] => [plan, c]));
  return found(pairs.find(([, c]) => Math.abs(c.deg.lo - c.deg.hi) > 1), 'a cricket with unequal rakes');
}

/**
 * What the built shell and the cricket-free shell say of a cricket's rakes (BSA.D461, F15), the pitches the Roof faces of its parts give by their normals and the pitches its
 * ridge's height and place and its trough give by the sink: both read off the shells, so neither is `plan.crickets`, `rakeTans` or the pitch the cricket records. Sorted, in degrees.
 */
function rakeReadings(b: ShellBuild, piece: Piece): {built: number[]; expected: number[]} {
  const ids = new Set(partsOfPiece(b, piece).map(p => p.id));
  const roofs = b.shell.faces.filter(f => ids.has(f.tag.part) && f.tag.kind === 'Roof');
  const points = roofs.flatMap(f => f.loops.flat());
  const ridgeZ = Math.max(...points.map(p => p[2]));
  const ridge = points.filter(p => p[2] > ridgeZ - SHELL_TOLERANCE_CM);
  const trough = found(troughUnder(inverseRidges(b.cricketFree, []), {z: ridgeZ, ends: ridge}), 'the cricket\'s trough in the cricket-free shell');
  const along = Math.abs(trough.b[0] - trough.a[0]) >= Math.abs(trough.b[1] - trough.a[1]) ? 0 : 1;
  const at = ridge.reduce((sum, p) => sum + p[along], 0) / ridge.length;
  const [lo, hi] = [trough.a[along], trough.b[along]].sort((p, q) => p - q);
  const rise = ridgeZ - (trough.a[2] + trough.b[2]) / 2 + CRICKET_SINK_CM;
  const degrees = (tan: number): number => (Math.atan(tan) * 180) / Math.PI;
  /** The pitches ascending, those within 0.01 degrees of one another counted once: a face the union splits, and two rakes at one pitch. */
  const distinct = (pitches: number[]): number[] => pitches.sort((p, q) => p - q).filter((d, i, all) => i === 0 || d - all[i - 1] > 0.01);
  return {
    built: distinct(roofs.map(f => degrees(Math.hypot(f.normal[0], f.normal[1]) / f.normal[2]))),
    expected: distinct([degrees(rise / (at - lo)), degrees(rise / (hi - at))]),
  };
}

/** A build that is closed, shows no Internal face, no conflict, no Cheek and no tuck. */
const expectCleanBuild = (b: ShellBuild): void => {
  expect(b.union.closed).toBe(true);
  expect(b.shell.report.survivingInternal).toBe(0);
  expect(b.shell.report.conflicts).toEqual([]);
  expect(b.shell.report.cheeks).toBe(0);
  expect(b.shell.report.tucks).toBe(0);
};

describe('decision 26: a junction is an inverse ridge of the cricket-free shell, of any kind', () => {
  it('a roof against a Wall: FrontBlock\'s N wall, on storey 0 below the stack it stands in', async () => {
    const f = covered('FrontBlock');
    const b = await build(f);
    const [j, ...rest] = junctionsOf(b, f, 0);
    expect(rest).toEqual([]);
    expect(j.line).toEqual({axis: 'y', at: 400, n: '+y'});
    expect([j.lo, j.hi]).toEqual([expect.closeTo(400, 6), expect.closeTo(600, 6)]);
    expect(j.z).toBeCloseTo(400 * tanDeg(30), 3);
    expect(j.back.kind).toBe('face');
    expect(backFacesOf(b, j).length).toBeGreaterThan(0);
    expect(backFacesOf(b, j).every(([kind, storey]) => kind === 'Wall' && storey === 1)).toBe(true);
  });

  it('a roof against a roof of a storey above: case #1 of ColumnBesideTallGable, owned by the lower storey, its back the roof at the smaller x', async () => {
    const f = covered('ColumnBesideTallGable');
    const b = await build(f);
    const [j, ...rest] = junctionsOf(b, f, 0);
    expect(rest).toEqual([]);
    expect(j.line).toEqual({axis: 'x', at: expect.closeTo(323.223, 3), n: '+x'});
    expect([j.lo, j.hi]).toEqual([expect.closeTo(323.223, 3), expect.closeTo(676.777, 3)]);
    expect(j.z).toBeCloseTo(323.223, 3);
    expect(j.back).toEqual({kind: 'roof'});
    expect(junctionsOf(b, f, 1).map(k => k.line.at)).toEqual([500]);
  });

  it('a roof against a Gable face: case #3, owned by storey 1, the gable faces by their ids in the cricket-free shell', async () => {
    const f = covered('ColumnBesideTallGable');
    const b = await build(f);
    const [j] = junctionsOf(b, f, 1);
    expect(j.line).toEqual({axis: 'x', at: 500, n: '-x'});
    expect([j.lo, j.hi, j.z]).toEqual([expect.closeTo(4250, 6), expect.closeTo(4750, 6), expect.closeTo(0, 6)]);
    expect(j.back.kind).toBe('face');
    expect(backFacesOf(b, j).length).toBeGreaterThan(0);
    expect(backFacesOf(b, j).every(([kind, storey]) => kind === 'Gable' && storey === 0)).toBe(true);
  });

  it.each([['s1h250/Fuzz107', 30], ['s4h250/Fuzz73', 10], ['s2h250/Fuzz117', 130]])('a roof against a roof of its own storey: %s holds a trough of %i cm between two roofs of storey 0, owned by it, which takes its cricket', async (key, length) => {
    const f = drawnFixture('random', key);
    const b = await build(f);
    const own = inverseRidges(b.cricketFree, []).filter(r => r.sides.every(s => s.kind === 'Roof' && s.storey === 0));
    expect(own.map(r => Math.round(r.length))).toContain(length);
    const [j] = junctionsOf(b, f, 0).filter(k => Math.abs(k.hi - k.lo - length) < 0.5);
    expect(j.back).toEqual({kind: 'roof'});
    expect(cricketsOfStorey(b, 0).map(c => c.junction.line.at)).toContain(j.line.at);
    expect(inverseRidgeViolations(b)).toEqual([]);
  });

  it('is none where the roof stands above the wall\'s top: the strip, whose roof meets no wall below the storey above', async () => {
    for (const name of ['CutStrip', 'LongBlockTower']) {
      const b = await build(covered(name));
      expect(cricketsOf(b.union.plans)).toEqual([]);
      expect(b.cricketFree).toBe(b.shell);
    }
  });

  it('is every trough, however short: a 10 cm trough takes its cricket, and the cricket-free shell holds it', async () => {
    const f = shellFixture('ShortJunction', [ring([0, 0, 1000, 1000], 0, 1, 30), ring([495, 0, 505, 400], 1, 1, 30)]);
    const b = await build(f);
    const short = inverseRidges(b.cricketFree, []).filter(r => r.length < 20);
    expect(short.length).toBeGreaterThan(0);
    expect(short.every(r => r.length < 11.44)).toBe(true);
    expect(cricketsOf(b.union.plans).length).toBeGreaterThanOrEqual(short.length);
  });
});

describe('decision 28: the tips, the sink and the stub', () => {
  it('the rakes start CRICKET_SINK_CM under the tips: z = trough height - sink + tan(pitch) x distance from each tip, over the owner\'s plate', async () => {
    const f = covered('FrontBlock');
    const b = await build(f);
    const [c] = cricketsOfStorey(b, 0);
    expect(CRICKET_SINK_CM).toBe(1);
    const plan = b.union.plans[0];
    const [lo, hi] = c.piece.planes.map(id => plan.building.planes[id]);
    const [tLo, tHi] = [tanDeg(c.deg.lo), tanDeg(c.deg.hi)];
    expect([lo.gx, lo.gy, lo.c]).toEqual([expect.closeTo(tLo, 9), 0, expect.closeTo(c.junction.z - CRICKET_SINK_CM - tLo * c.junction.lo, 6)]);
    expect([hi.gx, hi.gy, hi.c]).toEqual([expect.closeTo(-tHi, 9), 0, expect.closeTo(c.junction.z - CRICKET_SINK_CM + tHi * c.junction.hi, 6)]);
  });

  it('leaves a level stub of sink / tan(pitch) at each tip, exempt, and a longer trough is none: with no stubs the build holds two inverse ridges of that length', async () => {
    const b = await build(covered('FrontBlock'));
    const [c] = cricketsOfStorey(b, 0);
    const stubs = cricketStubs(b.union.plans);
    expect(stubs).toHaveLength(2);
    expect(inverseRidges(b.shell, stubs)).toEqual([]);
    const bare = inverseRidges(b.shell, []);
    expect(bare).toHaveLength(2);
    for (const r of bare) expect(r.length).toBeCloseTo(CRICKET_SINK_CM / tanDeg(c.deg.lo), 1);
    expect(inverseRidges(b.shell, [stubs[0]])).toHaveLength(1);
  });

  it('each tip\'s stub is the sink over the tan of that tip\'s own rake: under an off-centre apex the two rakes and their stubs differ (Court13 at 250 cm)', async () => {
    const [plan, c] = unequalCricket(await build(court13()));
    const [stubLo, stubHi] = cricketStubs([{...plan, crickets: [c]}]).map(s => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]));
    expect(c.deg.lo).toBeCloseTo(38.02, 2);
    expect(c.deg.hi).toBeCloseTo(30.92, 2);
    expect(stubLo).toBeCloseTo(CRICKET_SINK_CM / tanDeg(c.deg.lo), 6);
    expect(stubHi).toBeCloseTo(CRICKET_SINK_CM / tanDeg(c.deg.hi), 6);
    expect(stubLo).not.toBeCloseTo(stubHi, 1);
  });
});

describe('decision 29: the ridge stands over the apex of a Gable face behind the trough where it lies inside the band, and over the band\'s middle otherwise', () => {
  it('an apex off the trough\'s middle moves the ridge under it, and the two rakes take unequal pitches: Court13 at 250 cm, 38.02 and 30.92 degrees', async () => {
    const b = await build(court13());
    const [, c] = unequalCricket(b);
    expect(c.ridge.at).toBeCloseTo(558.451, 3);
    expect(c.ridge.at - c.junction.lo).toBeCloseTo(31.83, 1);
    expect(c.junction.hi - c.ridge.at).toBeCloseTo(41.55, 1);
    expect([c.deg.lo, c.deg.hi]).toEqual([expect.closeTo(38.02, 2), expect.closeTo(30.92, 2)]);
    // The built rakes stand at the pitches the ridge's height and place and the trough give, read off the shells.
    const {built, expected} = rakeReadings(b, c.piece);
    expect(built).toHaveLength(2);
    expect(built).toEqual(expected.map(d => expect.closeTo(d, 2)));
    expect(built).toEqual([expect.closeTo(30.92, 2), expect.closeTo(38.02, 2)]);
  });

  it('an apex outside the band leaves the ridge over its middle, meeting the gable face below its rake: GableUnderTowerCorner', async () => {
    const b = await build(covered('GableUnderTowerCorner'));
    const gables = b.union.plans.flatMap(p => cricketsOfPlan(p).filter(c => backFacesOf(b, c.junction).some(([kind]) => kind === 'Gable')));
    expect(gables.length).toBeGreaterThan(0);
    for (const c of gables) {
      expect(c.ridge.at).toBeCloseTo((c.junction.lo + c.junction.hi) / 2, 6);
      expect(c.deg.lo).toBeCloseTo(c.deg.hi, 9);
    }
  });

  it('the pitches follow the ridge: tan(pitch) = (ridge height - trough height + sink) / (distance from the tip to the ridge)', async () => {
    const b = await build(covered('FrontBlock'));
    const [c] = cricketsOfStorey(b, 0);
    const {built, expected} = rakeReadings(b, c.piece);
    expect(built).toEqual(expected.map(d => expect.closeTo(d, 2)));
    expect(built).toEqual([expect.closeTo(c.deg.lo, 2)]);
  });
});

describe('decisions 30 and 32: the ridge stands under the lower of its two targets, read off the cricket-free shell', () => {
  it('a face target is the wall\'s top, a peak target the roof\'s own top: FrontBlock (test 42)', async () => {
    const f = covered('FrontBlock');
    const b = await build(f);
    const [j] = junctionsOf(b, f, 0), plate = plateOf(b, 0);
    const back = sideTarget(b.cricketFree, j, plate, 500, 'back'), front = sideTarget(b.cricketFree, j, plate, 500, 'front');
    expect(back).toEqual({kind: 'face', z: expect.closeTo(250, 6), at: 0});
    expect(front).toEqual({kind: 'peak', z: expect.closeTo(288.675, 2), at: expect.closeTo(100, 4)});
  });

  it('test 42: FrontBlock\'s ridge is set by the back target, storey 1\'s wall top at 500, and stands at 499.9, under the front target; its pitch is atan((19 + 1) / 100)', async () => {
    const b = await build(covered('FrontBlock'));
    const [c, ...rest] = cricketsOfStorey(b, 0);
    expect(rest).toEqual([]);
    expect(c.ridge.back.z).toBeLessThan(c.ridge.front.z);
    expect(plateOf(b, 0) + c.ridge.z).toBeCloseTo(500 - CRICKET_TOP_MARGIN_CM, 6);
    expect(c.deg.lo).toBeCloseTo(degOfTan((c.ridge.z - c.junction.z + CRICKET_SINK_CM) / 100), 9);
    expect(c.deg.lo).toBeCloseTo(11.29, 2);
    expect(c.deg.hi).toBeCloseTo(c.deg.lo, 9);
  });

  it('between two roofs the lower of the two peaks sets the ridge: case #1 of ColumnBesideTallGable stands 0.1 cm under the box\'s ridge, 603.55 (decision 75)', async () => {
    const b = await build(covered('ColumnBesideTallGable'));
    const [c] = cricketsOfStorey(b, 0);
    expect([c.ridge.back.kind, c.ridge.front.kind]).toEqual(['peak', 'peak']);
    expect(plateOf(b, 0) + c.ridge.back.z).toBeCloseTo(603.553, 3);
    expect(plateOf(b, 0) + c.ridge.z).toBeCloseTo(603.553 - CRICKET_TOP_MARGIN_CM, 3);
    expect(c.ridge.at).toBeCloseTo(500, 3);
  });

  it('an apex above the front roof\'s ridge yields to it: case #3 stands 0.1 cm under the column\'s ridge, 146.5 cm under the gable\'s apex', async () => {
    const b = await build(covered('ColumnBesideTallGable'));
    const [c] = cricketsOfStorey(b, 1);
    expect(c.ridge.front.z).toBeLessThan(c.ridge.back.z);
    expect(plateOf(b, 1) + c.ridge.z).toBeCloseTo(603.45, 2);
    expect(c.deg.lo).toBeCloseTo(22.68, 2);
    expect(c.deg.hi).toBeCloseTo(c.deg.lo, 9);
  });

  it('decision 32: a junction whose lower target stands no more than the margin over its trough has no ridge, and builds no cricket: ApexEdge12\'s 0.006 cm troughs', async () => {
    const f = named(nudgeFixtures(), 'ApexEdge12', 'nudgeFixtures()');
    const b = await build(f);
    const junctions = junctionPairs(b, f);
    expect(junctions.length).toBeGreaterThan(0);
    for (const [plan, j] of junctions) {
      expect(cricketRidge(b.cricketFree, j, plan.plate)).toBeUndefined();
      expect(cricketPieces(withOwnBuilding(plan), [j], b.cricketFree)).toEqual([]);
    }
  });

  it.each([
    ['decision 32: a junction whose back roof lies on another island of its owner\'s roof builds no cricket, since the end check refuses it: GapAligned1', () => gapFixture('Aligned', 1)],
    ['decision 33: a junction whose front roof peaks at a hip crossing the band has a ridge, but its section stands out at the end, so it builds no cricket (spec section 3): Fuzz4 at 250 cm', () => drawnFixture('random', 's1h250/Fuzz4')],
  ])('%s', async (_, make) => {
    const f = make();
    const b = await build(f);
    const junctions = junctionPairs(b, f);
    expect(junctions.length).toBeGreaterThan(0);
    for (const [plan, j] of junctions) {
      expect(cricketRidge(b.cricketFree, j, plan.plate)).toBeDefined();
      expect(cricketPieces(withOwnBuilding(plan), [j], b.cricketFree)).toEqual([]);
    }
  });
});

describe('decisions 33 and 34: the piece', () => {
  it('is built by gablePiece as a gable part beside the storey\'s own, its sloped faces Roof and its other faces Cheek, and is no storey piece', async () => {
    const b = await build(covered('FrontBlock'));
    const plan = b.union.plans[0];
    const [c] = cricketsOfPlan(plan);
    expect(storeyPieces(plan)).not.toContain(c.piece);
    expect(c.piece.wall.id).toBe(-1);
    const part = b.union.parts.find(p => p.name.includes(CRICKET_LABEL));
    if (!part) throw new Error('no cricket part');
    expect(part.kind).toBe('gable');
    const kinds = new Set(part.soup.faceIDs.map(id => b.union.tags.table[id].kind));
    expect([...kinds].sort()).toEqual(['Cheek', 'Roof']);
    expect(b.shell.report.cheeks).toBe(0);
    expect(facesWhere(b, t => t.kind === 'Gable' && t.storey === 0)).toEqual([]);
  });

  it('against a face, stands CRICKET_EMBED_CM behind the junction\'s line, and ends where the front roof first stands the clearance over the ridge', async () => {
    const b = await build(covered('FrontBlock'));
    const [c] = cricketsOfStorey(b, 0);
    expect(c.piece.wall.a.y).toBeCloseTo(400 - CRICKET_EMBED_CM, 9);
    expect(c.piece.wall.n).toEqual({x: 0, y: 1});
    expect(c.ridge.backEnd).toBe(CRICKET_EMBED_CM);
    expect([c.piece.bandLo, c.piece.bandHi]).toEqual([c.junction.lo, c.junction.hi]);
    // The S slope rises tan 30 per cm from the trough; the mesh's vertices lie on a 1/1024 cm grid, so the junction's height and the slope's read from it are good to 0.005 cm.
    expect(c.ridge.frontEnd).toBeCloseTo((c.ridge.z + SHELL_TOLERANCE_CM - c.junction.z) / tanDeg(30), 2);
    expect(c.piece.farDist).toBeCloseTo(c.ridge.backEnd + c.ridge.frontEnd, 9);
  });

  it('between two roofs, stands in the back roof where it first stands the clearance over the ridge and ends the same way in the front roof; its storey is the lower\'s', async () => {
    const b = await build(covered('ColumnBesideTallGable'));
    const [c] = cricketsOfStorey(b, 0);
    expect(c.ridge.backEnd).toBeGreaterThan(CRICKET_EMBED_CM);
    expect(c.ridge.frontEnd).toBeGreaterThan(0);
    expect(c.piece.wall.a.x).toBeCloseTo(323.223 - c.ridge.backEnd, 3);
    expect(c.piece.farDist).toBeCloseTo(c.ridge.backEnd + c.ridge.frontEnd, 9);
    // The front end is where the slab's 45 degree W face first stands the clearance over the ridge.
    expect(c.ridge.frontEnd).toBeCloseTo((c.ridge.z + SHELL_TOLERANCE_CM - c.junction.z) / tanDeg(45), 3);
    const part = b.union.parts.find(p => p.name.includes(c.piece.label));
    if (!part) throw new Error('no cricket part');
    expect(part.storey).toBe(0);
    expect(cricketsOfStorey(b, 1).map(k => k.junction.line.at)).toEqual([500]);
  });

  it('is cut by the storey above\'s cutter like any roof part (decision 23): no cricket face lies inside an island that cuts', async () => {
    const b = await build(shellFixture('CutCricket', [ring([0, 0, 1000, 1000], 0, 1, 30), ring([0, 0, 1000, 400], 1, 1, 30), ring([100, 0, 900, 400], 2, 1, 30)]));
    expectCleanBuild(b);
  });
});

describe('decisions 18 and 73: a cricket has no host, and no host holds a cricket', () => {
  // BSA.D461, F18: the crickets of a plan are made alone, each from the cricket-free shell with every other junction's cricket refused, and the raw part each makes is compared
  // with the part the build holds for it: the geometry of the part, read off the part's own mesh. A cricket made in company, in a host that held another, would differ.
  it.each(['FrontBlock', 'ColumnBesideTallGable', 'FrameOnPlate'])('%s: each cricket made alone is the raw part the build holds for it, vertex for vertex', async name => {
    const f = covered(name);
    const b = await build(f);
    const keys = b.union.plans.flatMap(plan => cricketsOfPlan(plan).map(c => cricketKey(plan.storey, c.junction)));
    expect(keys.length).toBeGreaterThan(0);
    for (const plan of b.union.plans) {
      for (const c of cricketsOfPlan(plan)) {
        const key = cricketKey(plan.storey, c.junction);
        const alone = withCrickets(b.cricketFree, decided(f), new Set(keys.filter(k => k !== key)));
        expect(alone.flatMap(cricketsOfPlan)).toHaveLength(1);
        const ctx = makePartContext(wasm, makeShellTags());
        const made = alone.flatMap(p => buildCrickets(ctx, p)), held = partsOfPiece(b, c.piece);
        expect(made).toHaveLength(1);
        expect(held).toHaveLength(1);
        expect(Array.from(made[0].soup.positions)).toEqual(Array.from(held[0].soup.positions));
        expect(Array.from(made[0].soup.tris)).toEqual(Array.from(held[0].soup.tris));
      }
    }
  });

  it.each(['FrontBlock', 'ColumnBesideTallGable', 'FrameOnPlate'])('%s: the junctions in the other order make the crickets the build holds, in that order', async name => {
    const f = covered(name);
    const b = await build(f);
    const plans = decided(f);
    for (const plan of b.union.plans) {
      const before = found(plans.find(p => p.storey === plan.storey), `storey ${plan.storey} decided`);
      const junctions = junctionsOf(b, f, plan.storey);
      const reversed = cricketPieces(withOwnBuilding(before), [...junctions].reverse(), b.cricketFree).reverse();
      expect(reversed.map(c => [c.ridge, c.deg, c.piece.farDist])).toEqual(cricketsOfPlan(plan).map(c => [c.ridge, c.deg, c.piece.farDist]));
    }
  });
});

describe('decision 36: the build unions twice, the second adding the crickets\' parts alone', () => {
  it('a build with no inverse ridge is its first union: cricketFree is the shell itself', async () => {
    const b = await build(HIPPED_BOX);
    expect(b.cricketFree).toBe(b.shell);
  });

  it('a build with a cricket keeps its first shell, and the crickets\' parts follow every other part', async () => {
    const b = await build(covered('FrontBlock'));
    expect(b.cricketFree).not.toBe(b.shell);
    expect(inverseRidges(b.cricketFree, [])).toHaveLength(1);
    expect(inverseRidges(b.shell, cricketStubs(b.union.plans))).toEqual([]);
    const names = b.union.parts.map(p => p.name.includes(CRICKET_LABEL));
    expect(names.lastIndexOf(false)).toBeLessThan(names.indexOf(true));
    expect(names.filter(Boolean)).toHaveLength(1);
  });
});

describe('decision 35 (BSA.D431): crickets have an off switch, a build option on by default', () => {
  it('DEFAULT_BUILD_OPTIONS turns crickets on', () => {
    expect(DEFAULT_BUILD_OPTIONS).toEqual({crickets: true});
  });

  it('a build given no options places FrontBlock\'s cricket, as one given `{crickets: true}` written out does, and not as one given crickets off does', async () => {
    const f = covered('FrontBlock');
    const [none, on, off] = await Promise.all([buildShellDetailed(f), buildShellDetailed(f, {crickets: true}), buildShellDetailed(f, CRICKETS_OFF)]);
    expect(cricketsOf(none.union.plans)).toHaveLength(1);
    expect(JSON.stringify(on.shell)).toBe(JSON.stringify(none.shell));
    expect(JSON.stringify(off.shell)).not.toBe(JSON.stringify(none.shell));
  });

  it('off, a build places no cricket and is its first union: FrontBlock\'s shell is the cricket-free shell of the build with crickets', async () => {
    const f = covered('FrontBlock');
    const [on, off] = await Promise.all([build(f), buildShellDetailed(f, CRICKETS_OFF)]);
    expect(cricketsOf(off.union.plans)).toEqual([]);
    expect(off.cricketFree).toBe(off.shell);
    expect(JSON.stringify(off.shell)).toBe(JSON.stringify(on.cricketFree));
    expect(inverseRidges(off.shell, [])).toHaveLength(1);
  });

  it('off, a build with no inverse ridge is the build with crickets', async () => {
    const [on, off] = await Promise.all([build(HIPPED_BOX), buildShellDetailed(HIPPED_BOX, CRICKETS_OFF)]);
    expect(JSON.stringify(off.shell)).toBe(JSON.stringify(on.shell));
  });

  it('off, the first union reads no junction: `read` is never called and no cricket-free shell is returned', async () => {
    let reads = 0;
    const staged = await unionShellStaged(covered('FrontBlock'), first => { reads++; return buildShellFromUnion(covered('FrontBlock'), first, undefined).shell; }, CRICKETS_OFF);
    expect(reads).toBe(0);
    expect(staged.cricketFree).toBeUndefined();
    expect(cricketsOf(staged.union.plans)).toEqual([]);
  });

  it('invariantViolations leaves decision 76 out for a build whose options turn crickets off, and names the trough otherwise', async () => {
    const off = await buildShellDetailed(covered('FrontBlock'), CRICKETS_OFF);
    expect(invariantViolations(off, SOLID_EXPECTED, CRICKETS_OFF)).toEqual([]);
    expect(invariantViolations(off, SOLID_EXPECTED).filter(l => l.startsWith('inverse ridge'))).toHaveLength(1);
  });
});

describe('prediction 57 and decision 76: no fixture\'s shell holds an inverse ridge', () => {
  it.each(['FrontBlock', 'TowerInRoof', 'TowerThroughPlateShallow', 'SplitWingOneRing', 'SplitWingStacked', 'CourtyardBesideTower', 'ColumnBesideTallGable', 'FrameOnPlate'])('%s', async name => {
    expect(inverseRidgeViolations(await build(covered(name)))).toEqual([]);
  });

  it.each([4, 5, 6])('TowerThroughPlate at k = %i', async k => {
    expect(inverseRidgeViolations(await build(towerThroughPlate(k)))).toEqual([]);
  });

  it('invariantViolations reports an inverse ridge by its ends, its length and its faces\' kinds: the build read as if it had no cricket', async () => {
    const f = covered('FrontBlock');
    const b = await build(f);
    const bare: ShellBuild = {...b, union: {...b.union, plans: decided(f)}};
    const lines = inverseRidgeViolations(bare);
    expect(lines).toHaveLength(2);
    expect(lines.every(l => l.startsWith('inverse ridge (') && l.endsWith('between Roof 0 and Wall 1'))).toBe(true);
    expect(invariantViolations(bare, SOLID_EXPECTED)).toEqual(expect.arrayContaining(lines));
    expect(invariantViolations(b, SOLID_EXPECTED).filter(l => l.startsWith('inverse ridge'))).toEqual([]);
  });
});

describe('test 41: TowerInRoof', () => {
  const f = covered('TowerInRoof');

  it('the junction on Ring 3\'s S wall is anchored at (500, 1950) and (1000, 1950), 86.6 cm above Ring 0\'s plate', async () => {
    const [c, ...rest] = cricketsOfStorey(await build(f), 2);
    expect(rest).toEqual([]);
    expect(c.junction.line).toEqual({axis: 'y', at: 1950, n: '-y'});
    expect([c.junction.lo, c.junction.hi]).toEqual([expect.closeTo(500, 3), expect.closeTo(1000, 3)]);
    expect(c.junction.z).toBeCloseTo(50 * tanDeg(60), 3);
    expect(c.junction.z).toBeCloseTo(86.6, 1);
  });

  it('its ridge stands CRICKET_TOP_MARGIN_CM below 1000 cm, over Ring 0\'s 750 cm plate, and no part of it is horizontal but its ridge and stubs', async () => {
    const b = await build(f);
    const [c] = cricketsOfStorey(b, 2);
    expect(plateOf(b, 2) + c.ridge.z).toBeCloseTo(1000 - CRICKET_TOP_MARGIN_CM, 6);
    expect(c.ridge.back.kind).toBe('face');
    expectCleanBuild(b);
    expect(inverseRidgeViolations(b)).toEqual([]);
  });
});

describe('tests 39 and 40: the roof beside a tower is the roof alone, but where a cricket stands', () => {
  /** Plan points over Ring 0 off every vertex and ridge. */
  const along = (start: number): number[] => Array.from({length: Math.ceil((2000 - start) / 97)}, (_, i) => start + 97 * i);
  const SAMPLES: Pt[] = along(13.7).flatMap(x => along(11.3).map(y => ({x, y})));
  const ring0Alone = (g: ShellFixture): ShellFixture => ({...g, name: `${g.name}Ring0Alone`, rings: [g.rings[0]]});

  /** Where the top surface over Ring 0 differs from Ring 0 built alone, outside the plans of `rings` and the plan rectangle of every cricket whose trough those Rings cause (BSA.D461, F20). */
  async function differences(g: ShellFixture, plans: BBox[], rings: readonly number[]): Promise<string[]> {
    const [full, alone] = await Promise.all([build(g), build(ring0Alone(g))]);
    const boxes = [...plans, ...cricketCauses(g, full).filter(c => c.causes.some(r => rings.includes(r))).map(c => c.box)];
    return topSurfaceDifferences(full.union.mesh, alone.union.mesh, SAMPLES.filter(p => !boxes.some(box => inBox(p, box))));
  }

  const tower: BBox = {x0: 1599, y0: 1599, x1: 2201, y1: 2201};

  it.each([1, 2, 4, 5, 6])('TowerThroughPlate at k = %i: outside Ring 2\'s plan and its crickets\' plan rectangles, the top surface over Ring 0 is Ring 0 alone, to 0.1 cm', async k => {
    expect(await differences(towerThroughPlate(k), [tower], [2])).toEqual([]);
  });

  it('TowerThroughPlateShallow (test 40): outside Ring 1\'s and Ring 2\'s plans and their crickets\' plan rectangles, the same, so the 15.5 degree plane that spread to y = 706 is gone', async () => {
    const f = covered('TowerThroughPlateShallow');
    expect(await differences(f, [tower, {x0: 1499, y0: 1499, x1: 3501, y1: 3501}], [1, 2])).toEqual([]);
    const full = await build(f);
    expect(topHeight(full.union.mesh, {x: 1900, y: 800})).toBeCloseTo(await topHeight((await build(ring0Alone(f))).union.mesh, {x: 1900, y: 800}) ?? NaN, 1);
  });
});

describe('decision 70: the column and the wing', () => {
  const SLAB = shellFixture('ColumnAndWingSlab', [ring([0, 0, 1000, 400], 0, 1, 45), ring([0, 0, 500, 400], 1, 1, 45)]);
  const SPLIT = shellFixture('ColumnAndWingSplit', [ring([0, 0, 500, 400], 0, 1, 45), ring([500, 0, 1000, 400], 0, 1, 45), ring([0, 0, 500, 400], 1, 1, 45)]);
  const COLUMN = shellFixture('ColumnAndWingColumn', [ring([0, 0, 500, 400], 0, 2, 45), ring([500, 0, 1000, 400], 0, 1, 45)]);
  const grid = Array.from({length: 39}, (_, i) => 13.3 + 25.1 * i);
  const samples: Pt[] = grid.flatMap(x => Array.from({length: 15}, (_, j) => ({x, y: 11.1 + 25.7 * j})));

  it('the cricket on R2\'s wall against the column is on x = 500, y 0 to 400, at R2\'s plate; its ridge stands at y = 200, 0.1 cm under R2\'s ridge, and both rakes take 45.13 degrees', async () => {
    for (const f of [SPLIT, COLUMN]) {
      const b = await build(f);
      const [c, ...rest] = cricketsOfStorey(b, 0);
      expect(rest).toEqual([]);
      expect([c.junction.line.at, c.junction.lo, c.junction.hi, c.junction.z]).toEqual([500, expect.closeTo(0, 6), expect.closeTo(400, 6), expect.closeTo(0, 6)]);
      expect(c.ridge.at).toBeCloseTo(200, 6);
      expect(c.ridge.z).toBeCloseTo(200 - CRICKET_TOP_MARGIN_CM, 6);
      expect(c.deg.lo).toBeCloseTo(45.13, 2);
      expect(c.deg.hi).toBeCloseTo(c.deg.lo, 9);
    }
    expect(cricketsOf((await build(SLAB)).union.plans)).toEqual([]);
  });

  it('all three top surfaces agree to 0.1 cm outside the cricket\'s plan rectangle, and within it the split\'s stands up to the sink under the slab\'s', async () => {
    const [slab, split, column] = await Promise.all([build(SLAB), build(SPLIT), build(COLUMN)]);
    const boxes = [...cricketBoxes(split), ...cricketBoxes(column)];
    const at = (b: ShellBuild, p: Pt): number => topHeight(b.union.mesh, p) ?? NaN;
    const outside = samples.filter(p => !boxes.some(box => inBox(p, box)));
    expect(outside.length).toBeGreaterThan(100);
    expect(outside.flatMap(p => (Math.abs(at(slab, p) - at(split, p)) > 0.1 || Math.abs(at(slab, p) - at(column, p)) > 0.1 ? [`(${p.x}, ${p.y})`] : []))).toEqual([]);
    const inside = samples.filter(p => boxes.some(box => inBox(p, box)));
    expect(inside.length).toBeGreaterThan(10);
    for (const p of inside) {
      expect(at(split, p) - at(slab, p)).toBeLessThanOrEqual(0.1);
      expect(at(slab, p) - at(split, p)).toBeLessThanOrEqual(CRICKET_SINK_CM + 0.1);
    }
  });
});

describe('decisions 71 to 75: a cricket against a gable, test 75 ColumnBesideTallGable', () => {
  const f = covered('ColumnBesideTallGable');

  it('holds two crickets and no inverse ridge: case #1\'s between two roofs, case #3\'s against the gable, case #2 none', async () => {
    const b = await build(f);
    expect(b.union.plans.flatMap(p => cricketsOfPlan(p).map(c => [p.storey, c.junction.back.kind, Math.round(c.junction.line.at * 1000) / 1000]))).toEqual([[0, 'roof', 323.223], [1, 'face', 500]]);
    expect(inverseRidgeViolations(b)).toEqual([]);
    const free = inverseRidges(b.cricketFree, []);
    expect(free.map(r => [Math.round(r.a[0] * 1000) / 1000, Math.round(r.a[2] * 1000) / 1000, Math.round(r.length * 1000) / 1000].join('/')).sort()).toEqual(['323.223/573.223/353.553', '500/500/500']);
  });

  it('case #1\'s ridge stands at y = 500 under the box\'s ridge and descends into the slab\'s W face at x = 353.46 in front; both rakes take 10.02 degrees', async () => {
    const [c] = cricketsOfStorey(await build(f), 0);
    expect(c.ridge.at).toBeCloseTo(500, 3);
    expect(c.junction.line.at + c.ridge.frontEnd).toBeCloseTo(353.46, 2);
    expect([c.deg.lo, c.deg.hi]).toEqual([expect.closeTo(10.02, 2), expect.closeTo(10.02, 2)]);
  });

  it('case #3\'s back face lies CRICKET_EMBED_CM inside the gable, and its ridge yields to the column\'s: both rakes take 22.68 degrees', async () => {
    const [c] = cricketsOfStorey(await build(f), 1);
    expect(c.piece.wall.a.x).toBeCloseTo(500 + CRICKET_EMBED_CM, 9);
    expect(c.ridge.backEnd).toBe(CRICKET_EMBED_CM);
    expect(c.piece.farDist).toBeCloseTo(c.ridge.backEnd + c.ridge.frontEnd, 9);
    expect([c.deg.lo, c.deg.hi]).toEqual([expect.closeTo(22.68, 2), expect.closeTo(22.68, 2)]);
  });

  it('builds with no Cheek, conflict, Internal face or tuck', async () => {
    expectCleanBuild(await build(f));
  });
});

describe('decision 77: a point nothing drains from is named in ShellReport.pointSinks', () => {
  it('FrameOnPlate\'s closed well: four crickets round it leave a point sink at each corner, where two stubs meet', async () => {
    const b = await build(covered('FrameOnPlate'));
    expect(b.shell.report.pointSinks).toHaveLength(4);
    expect(b.shell.report.pointSinks).toEqual([
      [expect.closeTo(268.3, 1), expect.closeTo(268.3, 1), expect.closeTo(518.3, 1)], [expect.closeTo(268.3, 1), expect.closeTo(728.35, 1), expect.closeTo(518.3, 1)],
      [expect.closeTo(728.35, 1), expect.closeTo(268.3, 1), expect.closeTo(518.3, 1)], [expect.closeTo(728.35, 1), expect.closeTo(731.7, 1), expect.closeTo(518.3, 1)],
    ]);
  });

  it('the closed well before its crickets is one sink, a connected run of level edges at one height', async () => {
    const b = await build(covered('FrameOnPlate'));
    expect(pointSinks(b.cricketFree)).toHaveLength(1);
  });

  it('an eave, a ridge and a trough that drains off one end are no sink: FrontBlock, a hipped box and case #1 hold none', async () => {
    const [frontBlock, column, box] = await Promise.all([build(covered('FrontBlock')), build(covered('ColumnBesideTallGable')), build(HIPPED_BOX)]);
    for (const b of [frontBlock, column, box]) expect(b.shell.report.pointSinks).toEqual([]);
    expect(pointSinks(column.cricketFree)).toEqual([]);
  });
});

describe('decision 78 (BSA.D429, BSA.D430): the readings of a built shell, which can fail', () => {
  const NO_ENDS: CricketEnds = {verticalFaces: [], looseEnds: [], ridgesAbove: [], apexMisses: []};

  /** `b` with its shell's faces and vertices as `bend` makes them, to read a build that did what the placement does not. */
  const bent = (b: ShellBuild, faces: ShellFace[], vertices: ShellVertex[]): ShellBuild => ({...b, shell: {...b.shell, faces, vertices}});

  it('ColumnBesideGable35 (examples/NarrowUpperStorey-draft.input (12).json): no vertical face in view, no ridge end loose, no ridge over a roof\'s top, the apex attached, and each reading found its cricket', async () => {
    const b = await build(covered('ColumnBesideGable35'));
    expect(cricketEnds(b)).toEqual(NO_ENDS);
    expect(cricketFinds(b)).toEqual({parts: 1, ridges: 1, ridgeEnds: 2, troughs: 1});
    expect(apexReaches(b)).toHaveLength(1);
    expect(ridgeClearances(b)).toHaveLength(1);
  });

  it('draft 12: the ridge stands 0.45 cm under the apex at 599.654 and runs level to x = 259.39, descending into the column\'s roof 9.4 cm short of its ridge; both rakes take 35.15 degrees', async () => {
    const b = await build(covered('ColumnBesideGable35'));
    const [c, ...rest] = cricketsOf(b.union.plans);
    expect(rest).toEqual([]);
    expect(plateOf(b, 1) + c.ridge.z).toBeCloseTo(599.654, 3);
    expect(plateOf(b, 1) + c.ridge.back.z).toBeCloseTo(599.754, 3);
    expect(plateOf(b, 1) + c.ridge.front.z).toBeCloseTo(603.553, 3);
    expect(c.junction.line.at - c.ridge.frontEnd).toBeCloseTo(259.39, 2);
    expect([c.deg.lo, c.deg.hi]).toEqual([expect.closeTo(35.15, 2), expect.closeTo(35.15, 2)]);
    // Its ends: the back against the wing's gable face, the front descending into a roof.
    expect(endClasses(b)).toEqual({face: 1, ridge: 0, nearRidge: 0, slope: 1, none: 0});
    const [reach] = apexReaches(b);
    expect(reach.reach).toBeLessThan(1);
    const [clearance] = ridgeClearances(b);
    expect(clearance.clearance).toBeLessThan(0);
  });

  it('an upright face of a cricket\'s part reads as a vertical face: FrontBlock\'s crickets leave none, and the same build with its wall prisms read as crickets leaves some', async () => {
    const b = await build(covered('FrontBlock'));
    expect(cricketEnds(b)).toEqual(NO_ENDS);
    expect(cricketFinds(b)).toEqual({parts: 1, ridges: 1, ridgeEnds: 2, troughs: 1});
    const wrong: ShellBuild = {...b, union: {...b.union, parts: b.union.parts.map(p => (p.name.includes('wall prism') ? {...p, name: `${CRICKET_LABEL} ${p.name}`} : p))}};
    expect(cricketEnds(wrong).verticalFaces.length).toBeGreaterThan(0);
  });

  it('a ridge end that meets no face, ridge or roof reads as loose: draft 12\'s front end, whose vertex is given a face that is no Roof', async () => {
    const b = await build(covered('ColumnBesideGable35'));
    const {faces, vertices} = b.shell;
    const soffit: ShellFace = {...faces[0], id: faces.length, tag: {...faces[0].tag, kind: 'Underside'}, normal: [0, 0, -1]};
    const loose = bent(b, [...faces, soffit], vertices.map(v => (v.faces.every(i => faces[i].tag.kind === 'Roof') ? {...v, faces: [...v.faces, soffit.id]} : v)));
    expect(endClasses(loose)).toEqual({face: 1, ridge: 0, nearRidge: 0, slope: 0, none: 1});
    expect(cricketEnds(loose).looseEnds).toEqual([expect.stringMatching(/^ridge end at \(259\.4/)]);
  });

  it('a ridge standing over the top of its trough\'s Roof faces reads as above them: ColumnBesideTallGable\'s two ridges stand 0.1 cm under, and read 4.9 cm over those faces lowered 5 cm', async () => {
    const b = await build(covered('ColumnBesideTallGable'));
    expect(ridgeClearances(b).map(r => r.clearance)).toEqual([expect.closeTo(-CRICKET_TOP_MARGIN_CM, 2), expect.closeTo(-CRICKET_TOP_MARGIN_CM, 2)]);
    expect(cricketEnds(b).ridgesAbove).toEqual([]);
    const lowered = (f: ShellFace): ShellFace => (f.tag.kind === 'Roof' ? {...f, loops: f.loops.map(loop => loop.map((p): Vec3 => [p[0], p[1], p[2] - 5]))} : f);
    const low: ShellBuild = {...b, cricketFree: {...b.cricketFree, faces: b.cricketFree.faces.map(lowered)}};
    expect(ridgeClearances(low).map(r => r.clearance)).toEqual([expect.closeTo(5 - CRICKET_TOP_MARGIN_CM, 2), expect.closeTo(5 - CRICKET_TOP_MARGIN_CM, 2)]);
    expect(cricketEnds(low).ridgesAbove).toHaveLength(2);
  });

  it('a gable cricket whose back end lies away from its apex reads as a miss: draft 12\'s back end moved 5 cm; and a ridge that no longer stands under the apex is no gable cricket', async () => {
    const b = await build(covered('ColumnBesideGable35'));
    const [{at: apex}] = apexReaches(b);
    const shifted = (by: Vec3): ShellBuild => bent(b, b.shell.faces, b.shell.vertices.map(v => (dist3(v.p, apex) < 1 ? {...v, p: add3(v.p, by)} : v)));
    expect(cricketEnds(shifted([5, 0, 0])).apexMisses).toEqual([expect.stringMatching(/^ridge back end lies 5\.0\d cm from the gable's apex/)]);
    expect(apexReaches(shifted([0, 5, 0]))).toEqual([]);
  });
});
