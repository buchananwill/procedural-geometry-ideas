// Covered-storey roofs, unit U3 (`building-shell-covered-storey-roofs-decisions.md`), the crickets as BSA.D424 and BSA.D425 re-specified them:
// decisions 18, 26 to 36, 57, 61, 70 to 77, the cricket clauses of tests 39 and 42, and tests 40, 41 and 75.
import {beforeAll, describe, expect, it} from 'vitest';
import {withCutsAndEnds} from '../src/bury.ts';
import {stackOf, storeysOver, withDrops} from '../src/cover.ts';
import {
  CRICKET_BOUNDS, CRICKET_BOUND_NAMES, CRICKET_EMBED_CM, CRICKET_SINK_CM, CRICKET_TOP_MARGIN_CM, CricketPiece, Junction, cricketPieces, cricketStubs, embedOf, storeyJunctions,
} from '../src/cricket.ts';
import {COVERED_STOREY_FIXTURES, ShellFixture, named, ring, storeysOf, towerThroughPlate} from '../src/fixture.ts';
import {CRICKETS_OFF} from './cricket-free.ts';
import {nudgeFixtures} from './robustness-fixtures.ts';
import {DEFAULT_BUILD_OPTIONS} from '../src/build-options.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {pointSinks} from '../src/point-sinks.ts';
import {tanDeg} from '../src/ring-forms.ts';
import {pieceRect, storeyPieces} from '../src/rise.ts';
import {BBox, Pt, bboxOf} from '../src/roof/model.ts';
import {ShellBuild, buildShellDetailed, buildShellFromUnion} from '../src/shell.ts';
import {StoreyPlan, planStorey} from '../src/storey.ts';
import {inverseRidges} from '../src/trough.ts';
import {unionShellStaged} from '../src/union.ts';
import {inverseRidgeViolations, invariantViolations} from './shell-invariants.ts';
import {cricketEnds} from './cricket-ends.ts';
import {facesWhere} from './shell-queries.ts';
import {memoBuilds, shellFixture} from './test-builds.ts';
import {topHeight} from './top-surface.ts';

const build = memoBuilds();

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

const covered = (name: string): ShellFixture => named(COVERED_STOREY_FIXTURES, name, 'COVERED_STOREY_FIXTURES');

const toDeg = (tan: number): number => (Math.atan(tan) * 180) / Math.PI;

/** Every storey of `f` planned and decided as the pipeline decides it before any cricket: drops, then cuts and ends. */
const decided = (f: ShellFixture): StoreyPlan[] => withCutsAndEnds(wasm, withDrops(wasm, storeysOf(f).map(n => planStorey(f, n))));

/** The crickets of storey `n` of a build. */
const cricketsOf = (b: ShellBuild, n: number): CricketPiece[] => b.union.plans.find(p => p.storey === n)?.crickets ?? [];

/** The junctions storey `n` of `f` owns, read off the build's cricket-free shell. */
const junctionsOf = (b: ShellBuild, f: ShellFixture, n: number): Junction[] => storeyJunctions(b.cricketFree, decided(f), n);

/** The plan rectangles of every cricket of a build: the places a build may differ from the roof alone (tests 39 to 41). */
const cricketBoxes = (b: ShellBuild): BBox[] => b.union.plans.flatMap(p => (p.crickets ?? []).map(c => bboxOf(pieceRect(p.building, c.piece))));

const inBox = (p: Pt, box: BBox): boolean => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1;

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
    const [j, ...rest] = junctionsOf(await build(f), f, 0);
    expect(rest).toEqual([]);
    expect(j.line).toEqual({axis: 'y', at: 400, n: '+y'});
    expect([j.lo, j.hi]).toEqual([expect.closeTo(400, 6), expect.closeTo(600, 6)]);
    expect(j.z).toBeCloseTo(400 * tanDeg(30), 3);
    // The stack's lowest top over the band: storey 1's plate, 250 cm over storey 0's.
    expect(j.back).toEqual({kind: 'face', top: [{gx: 0, gy: 0, c: 250}]});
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

  it('a roof against a Gable face: case #3, owned by storey 1, the gable\'s two rakes its top', async () => {
    const f = covered('ColumnBesideTallGable');
    const [j] = junctionsOf(await build(f), f, 1);
    expect(j.line).toEqual({axis: 'x', at: 500, n: '-x'});
    expect([j.lo, j.hi, j.z]).toEqual([expect.closeTo(4250, 6), expect.closeTo(4750, 6), expect.closeTo(0, 6)]);
    expect(j.back.kind).toBe('face');
    if (j.back.kind !== 'face') throw new Error('not a face');
    // The wing's 45 degree rakes over its 250 cm plate, seen over the column's 500 cm plate: y - 4250 and 4750 - y.
    expect(j.back.top.map(pl => [pl.gy, pl.c]).sort((p, q) => p[0] - q[0])).toEqual([[expect.closeTo(-1, 9), expect.closeTo(4750, 6)], [expect.closeTo(1, 9), expect.closeTo(-4250, 6)]]);
  });

  it('a roof against a roof of its own storey: two islands\' eaves meet in a level trough', async () => {
    const f = shellFixture('TwoIslandsMeeting', [ring([0, 0, 500, 1000], 0, 1, 30), ring([500, 0, 1000, 1000], 0, 1, 30)]);
    const b = await build(f);
    expect(b.cricketFree).toBe(b.shell);
    expect(inverseRidges(b.shell, [])).toEqual([]);
  });

  it('is none where the roof stands above the wall\'s top: the strip, whose roof meets no wall below the storey above', async () => {
    for (const name of ['CutStrip', 'LongBlockTower']) {
      const b = await build(covered(name));
      expect(b.union.plans.flatMap(p => p.crickets ?? [])).toEqual([]);
      expect(b.cricketFree).toBe(b.shell);
    }
  });

  it('is every trough, however short: a 10 cm trough takes its cricket, and the cricket-free shell holds it', async () => {
    const f = shellFixture('ShortJunction', [ring([0, 0, 1000, 1000], 0, 1, 30), ring([495, 0, 505, 400], 1, 1, 30)]);
    const b = await build(f);
    const short = inverseRidges(b.cricketFree, []).filter(r => r.length < 20);
    expect(short.length).toBeGreaterThan(0);
    expect(short.every(r => r.length < 11.44)).toBe(true);
    expect(b.union.plans.flatMap(p => p.crickets ?? []).length).toBeGreaterThanOrEqual(short.length);
  });
});

describe('decision 28: the tips, the sink and the stub', () => {
  it('the rakes start CRICKET_SINK_CM under the tips: z = trough height - sink + tan(pitch) x distance from each tip, over the owner\'s plate', async () => {
    const f = covered('FrontBlock');
    const b = await build(f);
    const [c] = cricketsOf(b, 0);
    expect(CRICKET_SINK_CM).toBe(1);
    const plan = b.union.plans[0];
    const [lo, hi] = c.piece.planes.map(id => plan.building.planes[id]);
    const t = tanDeg(c.deg);
    expect([lo.gx, lo.gy, lo.c]).toEqual([expect.closeTo(t, 9), 0, expect.closeTo(c.junction.z - CRICKET_SINK_CM - t * c.junction.lo, 6)]);
    expect([hi.gx, hi.gy, hi.c]).toEqual([expect.closeTo(-t, 9), 0, expect.closeTo(c.junction.z - CRICKET_SINK_CM + t * c.junction.hi, 6)]);
  });

  it('leaves a level stub of sink / tan(pitch) at each tip, exempt, and a longer trough is none: with no stubs the build holds two inverse ridges of that length', async () => {
    const b = await build(covered('FrontBlock'));
    const [c] = cricketsOf(b, 0);
    const stubs = cricketStubs(b.union.plans);
    expect(stubs).toHaveLength(2);
    expect(inverseRidges(b.shell, stubs)).toEqual([]);
    const bare = inverseRidges(b.shell, []);
    expect(bare).toHaveLength(2);
    for (const r of bare) expect(r.length).toBeCloseTo(CRICKET_SINK_CM / tanDeg(c.deg), 1);
    expect(inverseRidges(b.shell, [stubs[0]])).toHaveLength(1);
  });

  it('a junction no longer than twice its stub leaves the cricket wholly under the roof: it builds no part, but its stubs are recorded (the nudge case ApexEdge12\'s two 0.006 cm troughs)', async () => {
    const f = named(nudgeFixtures(), 'ApexEdge12', 'nudgeFixtures()');
    const b = await build(f);
    const hidden = b.union.plans.flatMap(p => (p.crickets ?? []).filter(c => c.piece.farDist <= 0));
    expect(hidden).toHaveLength(2);
    for (const c of hidden) expect(b.union.parts.some(p => p.name.includes(c.piece.label))).toBe(false);
    expect(cricketStubs(b.union.plans)).toHaveLength(4);
  });
});

describe('decisions 29 and 30: the pitch is the least of four named bounds', () => {
  it('names its four bounds', () => {
    expect(CRICKET_BOUND_NAMES).toEqual(['wallTop', 'sinkPitch', 'buried', 'noInverseRidge']);
    expect(Object.keys(CRICKET_BOUNDS)).toEqual([...CRICKET_BOUND_NAMES]);
    for (const name of CRICKET_BOUND_NAMES) expect(CRICKET_BOUNDS[name]).toBeTypeOf('function');
  });

  it('wallTop (test 42): FrontBlock\'s ridge stands CRICKET_TOP_MARGIN_CM under the wall\'s top, the rakes starting the sink under the tips', async () => {
    const b = await build(covered('FrontBlock'));
    const [c, ...rest] = cricketsOf(b, 0);
    expect(rest).toEqual([]);
    expect(c.bound).toBe('wallTop');
    // 2 (250 - margin - (230.94 - sink)) / 200: the ridge at 250 - margin. (The anchor-based reading, 10.8 degrees, ignores the sink.)
    const length = c.junction.hi - c.junction.lo;
    expect(c.deg).toBeCloseTo(toDeg((2 * (250 - CRICKET_TOP_MARGIN_CM - (c.junction.z - CRICKET_SINK_CM))) / length), 6);
    expect(c.deg).toBeGreaterThan(11.2);
    expect(c.deg).toBeLessThan(11.4);
  });

  it('wallTop on a constructed junction: a level top, and a top whose rakes the tent may follow', async () => {
    const plan = decided(covered('FrontBlock'))[0];
    const line = {axis: 'y', at: 400, n: '+y'} as const;
    const level: Junction = {line, lo: 0, hi: 100, z: 20, back: {kind: 'face', top: [{gx: 0, gy: 0, c: 200}]}};
    expect(CRICKET_BOUNDS.wallTop(plan, level, [])).toBeCloseTo(toDeg((2 * (200 - CRICKET_TOP_MARGIN_CM - (20 - CRICKET_SINK_CM))) / 100), 9);
    const gable: Junction = {line, lo: 0, hi: 100, z: 20, back: {kind: 'face', top: [{gx: 1, gy: 0, c: 20}, {gx: -1, gy: 0, c: 120}]}};
    expect(CRICKET_BOUNDS.wallTop(plan, gable, [])).toBeGreaterThanOrEqual(45);
    const roof: Junction = {...level, back: {kind: 'roof'}};
    expect(CRICKET_BOUNDS.wallTop(plan, roof, [])).toBe(90);
  });

  it('sinkPitch: a 10 degree roof under a storey that stands 250 cm over it bounds the cricket at 10 degrees', async () => {
    const f = shellFixture('GentleFront', [ring([0, 0, 1000, 1000], 0, 1, 10), ring([0, 0, 1000, 400], 1, 1, 10)]);
    const b = await build(f);
    const [c] = cricketsOf(b, 0);
    const above = storeysOver(decided(f)[0], decided(f));
    expect(CRICKET_BOUNDS.sinkPitch(decided(f)[0], c.junction, above)).toBeCloseTo(10, 6);
    expect(c.deg).toBeLessThanOrEqual(10 + 1e-9);
  });

  it('buried: case #1\'s cricket is the steepest that is still buried in both its roofs, 10 degrees where sinkPitch allows 22.5', async () => {
    const f = covered('ColumnBesideTallGable');
    const b = await build(f);
    const [c] = cricketsOf(b, 0);
    const plans = decided(f), plan = plans[0], above = storeysOver(plan, plans);
    expect(c.bound).toBe('buried');
    expect(CRICKET_BOUNDS.sinkPitch(plan, c.junction, above)).toBeCloseTo(22.5, 6);
    expect(CRICKET_BOUNDS.buried(plan, c.junction, above)).toBeCloseTo(c.deg, 9);
    expect(c.deg).toBeGreaterThan(9);
    expect(c.deg).toBeLessThan(11);
    expect(c.piece.farDist).toBeLessThan(Infinity);
  });

  it('noInverseRidge applies where no host face runs level across the line and falls along it: it does not bind on FrontBlock or on case #1', async () => {
    for (const name of ['FrontBlock', 'ColumnBesideTallGable']) {
      const f = covered(name);
      const b = await build(f);
      const plans = decided(f);
      for (const plan of plans) for (const j of junctionsOf(b, f, plan.storey)) expect(CRICKET_BOUNDS.noInverseRidge(plan, j, storeysOver(plan, plans))).toBe(90);
    }
  });
});

describe('decision 32: a junction whose bounds allow no positive pitch builds no cricket, and keeps its trough', () => {
  it('a top lower than the trough allows no pitch: no cricket, and the junction\'s trough is the invariant\'s to name', () => {
    const plan = decided(covered('FrontBlock'))[0];
    const j: Junction = {line: {axis: 'y', at: 400, n: '+y'}, lo: 400, hi: 600, z: 230.94, back: {kind: 'face', top: [{gx: 0, gy: 0, c: 200}]}};
    expect(CRICKET_BOUNDS.wallTop(plan, j, [])).toBe(0);
    expect(cricketPieces({...plan, building: {...plan.building, planes: [...plan.building.planes]}}, [j], [])).toEqual([]);
  });
});

describe('decisions 33 and 34: the piece', () => {
  it('is built by gablePiece as a gable part beside the storey\'s own, its sloped faces Roof and its other faces Cheek, and is no storey piece', async () => {
    const b = await build(covered('FrontBlock'));
    const plan = b.union.plans[0];
    const [c] = plan.crickets ?? [];
    expect(storeyPieces(plan)).not.toContain(c.piece);
    expect(c.piece.wall.id).toBe(-1);
    const part = b.union.parts.find(p => p.name.includes('cricket'));
    if (!part) throw new Error('no cricket part');
    expect(part.kind).toBe('gable');
    const kinds = new Set(part.soup.faceIDs.map(id => b.union.tags.table[id].kind));
    expect([...kinds].sort()).toEqual(['Cheek', 'Roof']);
    expect(b.shell.report.cheeks).toBe(0);
    expect(facesWhere(b, t => t.kind === 'Gable' && t.storey === 0)).toEqual([]);
  });

  it('against a face, stands on the junction\'s line moved CRICKET_EMBED_CM into it, and is ended where it is buried', async () => {
    const b = await build(covered('FrontBlock'));
    const [c] = cricketsOf(b, 0);
    expect(c.piece.wall.a.y).toBeCloseTo(400 - CRICKET_EMBED_CM, 9);
    expect(c.piece.wall.n).toEqual({x: 0, y: 1});
    expect(embedOf(c)).toBeCloseTo(CRICKET_EMBED_CM, 9);
    expect([c.piece.bandLo, c.piece.bandHi]).toEqual([c.junction.lo, c.junction.hi]);
    // The ridge stands 100 tan(pitch) - sink over the trough; the S slope rises tan 30 per cm.
    const ridge = 100 * tanDeg(c.deg) - CRICKET_SINK_CM;
    expect(Math.abs(c.piece.farDist - (CRICKET_EMBED_CM + ridge / tanDeg(30)))).toBeLessThan(0.2);
  });

  it('between two roofs, stands in the back roof where it is first buried and ends where it is buried in the front roof; its storey is the lower\'s', async () => {
    const b = await build(covered('ColumnBesideTallGable'));
    const [c] = cricketsOf(b, 0);
    const back = embedOf(c), front = c.piece.farDist - back;
    expect(back).toBeGreaterThan(CRICKET_EMBED_CM);
    expect(front).toBeGreaterThan(0);
    expect(c.piece.wall.a.x).toBeCloseTo(323.223 - back, 3);
    const part = b.union.parts.find(p => p.name.includes(c.piece.label));
    if (!part) throw new Error('no cricket part');
    expect(part.storey).toBe(0);
    expect(cricketsOf(b, 1).map(k => k.junction.line.at)).toEqual([500]);
  });

  it('is cut by the storey above\'s cutter like any roof part (decision 23): no cricket face lies inside an island that cuts', async () => {
    const b = await build(shellFixture('CutCricket', [ring([0, 0, 1000, 1000], 0, 1, 30), ring([0, 0, 1000, 400], 1, 1, 30), ring([100, 0, 900, 400], 2, 1, 30)]));
    expect(b.union.closed).toBe(true);
    expect(b.shell.report.conflicts).toEqual([]);
    expect(b.shell.report.survivingInternal).toBe(0);
  });
});

describe('decisions 18 and 73: no host holds a cricket', () => {
  it.each(['FrontBlock', 'ColumnBesideTallGable', 'FrameOnPlate'])('%s: every cricket is made from the cricket-free plans and shell alone', async name => {
    const f = covered(name);
    const b = await build(f);
    const plans = decided(f);
    for (const plan of b.union.plans) {
      const own: StoreyPlan = {...plans.find(p => p.storey === plan.storey) ?? plan};
      own.building = {...own.building, planes: [...own.building.planes]};
      const again = cricketPieces(own, junctionsOf(b, f, plan.storey), plans.filter(p => p.storey > plan.storey));
      expect(again.map(c => [c.deg, c.bound, c.piece.farDist])).toEqual((plan.crickets ?? []).map(c => [c.deg, c.bound, c.piece.farDist]));
    }
  }, 300_000);
});

describe('decision 36: the build unions twice, the second adding the crickets\' parts alone', () => {
  it('a build with no inverse ridge is its first union: cricketFree is the shell itself', async () => {
    const b = await build(shellFixture('HippedBox', [ring([0, 0, 1000, 600], 0, 1, 30)]));
    expect(b.cricketFree).toBe(b.shell);
  });

  it('a build with a cricket keeps its first shell, and the crickets\' parts follow every other part', async () => {
    const b = await build(covered('FrontBlock'));
    expect(b.cricketFree).not.toBe(b.shell);
    expect(inverseRidges(b.cricketFree, [])).toHaveLength(1);
    expect(inverseRidges(b.shell, cricketStubs(b.union.plans))).toEqual([]);
    const names = b.union.parts.map(p => p.name.includes('cricket'));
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
    expect(none.union.plans.flatMap(p => p.crickets ?? [])).toHaveLength(1);
    expect(JSON.stringify(on.shell)).toBe(JSON.stringify(none.shell));
    expect(JSON.stringify(off.shell)).not.toBe(JSON.stringify(none.shell));
  });

  it('off, a build places no cricket and is its first union: FrontBlock\'s shell is the cricket-free shell of the build with crickets', async () => {
    const f = covered('FrontBlock');
    const [on, off] = await Promise.all([build(f), buildShellDetailed(f, CRICKETS_OFF)]);
    expect(off.union.plans.flatMap(p => p.crickets ?? [])).toEqual([]);
    expect(off.cricketFree).toBe(off.shell);
    expect(JSON.stringify(off.shell)).toBe(JSON.stringify(on.cricketFree));
    expect(inverseRidges(off.shell, [])).toHaveLength(1);
  });

  it('off, a build with no inverse ridge is the build with crickets', async () => {
    const f = shellFixture('HippedBox', [ring([0, 0, 1000, 600], 0, 1, 30)]);
    const [on, off] = await Promise.all([build(f), buildShellDetailed(f, CRICKETS_OFF)]);
    expect(JSON.stringify(off.shell)).toBe(JSON.stringify(on.shell));
  });

  it('off, the first union reads no junction: `read` is never called and no cricket-free shell is returned', async () => {
    let reads = 0;
    const staged = await unionShellStaged(covered('FrontBlock'), first => { reads++; return buildShellFromUnion(covered('FrontBlock'), first).shell; }, CRICKETS_OFF);
    expect(reads).toBe(0);
    expect(staged.cricketFree).toBeUndefined();
    expect(staged.union.plans.flatMap(p => p.crickets ?? [])).toEqual([]);
  });

  it('invariantViolations leaves decision 76 out for a build whose options turn crickets off, and names the trough otherwise', async () => {
    const off = await buildShellDetailed(covered('FrontBlock'), CRICKETS_OFF);
    const want = {genus: 0, cheeks: 0};
    expect(invariantViolations(off, want, CRICKETS_OFF)).toEqual([]);
    expect(invariantViolations(off, want).filter(l => l.startsWith('inverse ridge'))).toHaveLength(1);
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
    expect(invariantViolations(bare, {genus: 0, cheeks: 0})).toEqual(expect.arrayContaining(lines));
    expect(invariantViolations(b, {genus: 0, cheeks: 0}).filter(l => l.startsWith('inverse ridge'))).toEqual([]);
  });
});

describe('test 41: TowerInRoof', () => {
  const f = covered('TowerInRoof');

  it('the junction on Ring 3\'s S wall is anchored at (500, 1950) and (1000, 1950), 86.6 cm above Ring 0\'s plate', async () => {
    const [c, ...rest] = cricketsOf(await build(f), 2);
    expect(rest).toEqual([]);
    expect(c.junction.line).toEqual({axis: 'y', at: 1950, n: '-y'});
    expect([c.junction.lo, c.junction.hi]).toEqual([expect.closeTo(500, 3), expect.closeTo(1000, 3)]);
    expect(c.junction.z).toBeCloseTo(50 * tanDeg(60), 3);
    expect(c.junction.z).toBeCloseTo(86.6, 1);
  });

  it('its ridge stands CRICKET_TOP_MARGIN_CM below 1000 cm, and no part of it is horizontal but its ridge and stubs', async () => {
    const b = await build(f);
    const [c] = cricketsOf(b, 2);
    expect(c.bound).toBe('wallTop');
    // The ridge: the sink under the trough and half the band at the pitch, over Ring 0's 750 cm plate.
    expect(750 + c.junction.z - CRICKET_SINK_CM + 250 * tanDeg(c.deg)).toBeCloseTo(1000 - CRICKET_TOP_MARGIN_CM, 3);
    expectCleanBuild(b);
    expect(inverseRidgeViolations(b)).toEqual([]);
  });
});

describe('tests 39 and 40: the roof beside a tower is the roof alone, but where a cricket stands', () => {
  /** Plan points over Ring 0 off every vertex and ridge. */
  const along = (start: number): number[] => Array.from({length: Math.ceil((2000 - start) / 97)}, (_, i) => start + 97 * i);
  const SAMPLES: Pt[] = along(13.7).flatMap(x => along(11.3).map(y => ({x, y})));
  const ring0Alone = (g: ShellFixture): ShellFixture => ({...g, name: `${g.name}Ring0Alone`, rings: [g.rings[0]]});

  /** Where the top surface over Ring 0 differs from Ring 0 built alone, outside `rings`' plans and every cricket's plan rectangle. */
  async function differences(g: ShellFixture, plans: BBox[]): Promise<string[]> {
    const [full, alone] = await Promise.all([build(g), build(ring0Alone(g))]);
    const boxes = [...plans, ...cricketBoxes(full)];
    return SAMPLES.filter(p => !boxes.some(box => inBox(p, box))).flatMap(p => {
      const a = topHeight(full.union.mesh, p), b = topHeight(alone.union.mesh, p);
      return a === undefined || b === undefined || Math.abs(a - b) > 0.1 ? [`(${p.x}, ${p.y}): ${a} against ${b}`] : [];
    });
  }

  const tower: BBox = {x0: 1599, y0: 1599, x1: 2201, y1: 2201};

  it.each([1, 2, 4, 5, 6])('TowerThroughPlate at k = %i: outside Ring 2\'s plan and its crickets\' plan rectangles, the top surface over Ring 0 is Ring 0 alone, to 0.1 cm', async k => {
    expect(await differences(towerThroughPlate(k), [tower])).toEqual([]);
  }, 120_000);

  it('TowerThroughPlateShallow (test 40): outside Ring 1\'s and Ring 2\'s plans and their crickets\' plan rectangles, the same, so the 15.5 degree plane that spread to y = 706 is gone', async () => {
    const f = covered('TowerThroughPlateShallow');
    expect(await differences(f, [tower, {x0: 1499, y0: 1499, x1: 3501, y1: 3501}])).toEqual([]);
    const full = await build(f);
    expect(topHeight(full.union.mesh, {x: 1900, y: 800})).toBeCloseTo(await topHeight((await build({...f, name: 'TowerThroughPlateShallowRing0Alone', rings: [f.rings[0]]})).union.mesh, {x: 1900, y: 800}) ?? NaN, 1);
  }, 120_000);
});

describe('decision 70: the column and the wing', () => {
  const SLAB = shellFixture('ColumnAndWingSlab', [ring([0, 0, 1000, 400], 0, 1, 45), ring([0, 0, 500, 400], 1, 1, 45)]);
  const SPLIT = shellFixture('ColumnAndWingSplit', [ring([0, 0, 500, 400], 0, 1, 45), ring([500, 0, 1000, 400], 0, 1, 45), ring([0, 0, 500, 400], 1, 1, 45)]);
  const COLUMN = shellFixture('ColumnAndWingColumn', [ring([0, 0, 500, 400], 0, 2, 45), ring([500, 0, 1000, 400], 0, 1, 45)]);
  const grid = Array.from({length: 39}, (_, i) => 13.3 + 25.1 * i);
  const samples: Pt[] = grid.flatMap(x => Array.from({length: 15}, (_, j) => ({x, y: 11.1 + 25.7 * j})));

  it('the cricket on R2\'s wall against the column is on x = 500, y 0 to 400, at R2\'s plate, at 45 degrees (sinkPitch), its rakes the slab\'s slopes lowered by the sink', async () => {
    for (const f of [SPLIT, COLUMN]) {
      const [c, ...rest] = cricketsOf(await build(f), 0);
      expect(rest).toEqual([]);
      expect([c.junction.line.at, c.junction.lo, c.junction.hi, c.junction.z]).toEqual([500, expect.closeTo(0, 6), expect.closeTo(400, 6), expect.closeTo(0, 6)]);
      expect(c.bound).toBe('sinkPitch');
      expect(c.deg).toBeCloseTo(45, 9);
    }
    expect((await build(SLAB)).union.plans.flatMap(p => p.crickets ?? [])).toEqual([]);
  }, 120_000);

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
  }, 120_000);
});

describe('decisions 71 to 75: a cricket against a gable, test 75 ColumnBesideTallGable', () => {
  const f = covered('ColumnBesideTallGable');

  it('holds two crickets and no inverse ridge: case #1\'s between two roofs, case #3\'s against the gable, case #2 none', async () => {
    const b = await build(f);
    expect(b.union.plans.flatMap(p => (p.crickets ?? []).map(c => [p.storey, c.junction.back.kind, Math.round(c.junction.line.at * 1000) / 1000]))).toEqual([[0, 'roof', 323.223], [1, 'face', 500]]);
    expect(inverseRidgeViolations(b)).toEqual([]);
    const free = inverseRidges(b.cricketFree, []);
    expect(free.map(r => [Math.round(r.a[0] * 1000) / 1000, Math.round(r.a[2] * 1000) / 1000, Math.round(r.length * 1000) / 1000].join('/')).sort()).toEqual(['323.223/573.223/353.553', '500/500/500']);
  });

  it('case #3\'s back face lies CRICKET_EMBED_CM inside the gable, and is ended where it is buried', async () => {
    const [c] = cricketsOf(await build(f), 1);
    expect(c.piece.wall.a.x).toBeCloseTo(500 + CRICKET_EMBED_CM, 9);
    expect(c.piece.farDist).toBeGreaterThan(0);
    expect(c.piece.farDist).toBeLessThan(Infinity);
  });

  it('builds with no Cheek, conflict, Internal face or tuck', async () => {
    const b = await build(f);
    expect(b.union.closed).toBe(true);
    expect(b.shell.report.survivingInternal).toBe(0);
    expect(b.shell.report.cheeks).toBe(0);
    expect(b.shell.report.tucks).toBe(0);
  });
});

describe('decision 77: a point nothing drains from is named in ShellReport.pointSinks', () => {
  it('FrameOnPlate\'s closed well: four crickets round it leave a point sink at each corner, where two stubs meet', async () => {
    const b = await build(covered('FrameOnPlate'));
    expect(b.shell.report.pointSinks).toHaveLength(4);
    for (const [x, y, z] of b.shell.report.pointSinks) {
      expect([268.3, 728.4].some(v => Math.abs(x - v) < 0.1) && [268.3, 731.7].some(v => Math.abs(y - v) < 0.1) || [268.3, 731.7].some(v => Math.abs(x - v) < 0.1) && [268.3, 728.4].some(v => Math.abs(y - v) < 0.1) || [268.3, 731.7].some(v => Math.abs(x - v) < 0.1) && [268.3, 731.7].some(v => Math.abs(y - v) < 0.1)).toBe(true);
      expect(z).toBeCloseTo(518.3, 1);
    }
    const sorted = [...b.shell.report.pointSinks].sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
    expect(b.shell.report.pointSinks).toEqual(sorted);
  }, 300_000);

  it('the closed well before its crickets is one sink, a connected run of level edges at one height', async () => {
    const b = await build(covered('FrameOnPlate'));
    expect(pointSinks(b.cricketFree)).toHaveLength(1);
  }, 300_000);

  it('an eave, a ridge and a trough that drains off one end are no sink: FrontBlock, a hipped box and case #1 hold none', async () => {
    for (const b of [await build(covered('FrontBlock')), await build(covered('ColumnBesideTallGable')), await build(shellFixture('HippedBox', [ring([0, 0, 1000, 600], 0, 1, 30)]))]) {
      expect(b.shell.report.pointSinks).toEqual([]);
    }
    expect(pointSinks((await build(covered('ColumnBesideTallGable'))).cricketFree)).toEqual([]);
  });
});

describe('BSA.D429: a cricket creates no vertical face, and its ridge meets an apex, a ridge or an existing vertical face at each end', () => {
  // Red, under ISSUE-building-shell-cricket-ridge-ends.md: the crickets are built under BSA.D424's rules, whose pitch bounds end a ridge where the cricket
  // is buried, mid-roof. Draft 12's cricket on its 35 degree gable stands at the gable's face at one end and ends in the 22.5 degree roof at the other.
  it('ColumnBesideGable35 (examples/NarrowUpperStorey-draft.input (12).json): no vertical face in view, no ridge end loose', async () => {
    const ends = cricketEnds(await build(covered('ColumnBesideGable35')));
    expect(ends).toEqual({verticalFaces: [], looseEnds: []});
  });

});
