// Covered-storey roofs, unit U3 (`building-shell-covered-storey-roofs-decisions.md`): crickets. Decisions 26 to 35 and 71 to 75, the cricket
// clauses of tests 39 and 42, tests 40, 41 and 75, and prediction 57 with its exception.
import {beforeAll, describe, expect, it} from 'vitest';
import {withCutsAndEnds} from '../src/bury.ts';
import {withDrops} from '../src/cover.ts';
import {CRICKET_BOUNDS, CRICKET_BOUND_NAMES, CRICKET_EMBED_CM, CRICKET_SINK_CM, CRICKET_TOP_MARGIN_CM, CricketPiece, Junction, protectsGable, storeyJunctions} from '../src/cricket.ts';
import {COVERED_STOREY_FIXTURES, ShellFixture, named, ring, storeysOf, towerThroughPlate} from '../src/fixture.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {tanDeg} from '../src/ring-forms.ts';
import {onLineAt, pieceRect, storeyPieces} from '../src/rise.ts';
import {BBox, Pt, bboxOf} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {StoreyPlan, planStorey} from '../src/storey.ts';
import {stackOf, storeysOver} from '../src/cover.ts';
import {facesWhere} from './shell-queries.ts';
import {memoBuilds, shellFixture} from './test-builds.ts';
import {topHeight} from './top-surface.ts';

const build = memoBuilds();

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

const covered = (name: string): ShellFixture => named(COVERED_STOREY_FIXTURES, name, 'COVERED_STOREY_FIXTURES');

const toDeg = (tan: number): number => (Math.atan(tan) * 180) / Math.PI;

/** Every storey of `f` planned and decided as the pipeline decides them: drops, then cuts, ends and crickets. */
const decided = (f: ShellFixture): StoreyPlan[] => withCutsAndEnds(wasm, withDrops(wasm, storeysOf(f).map(n => planStorey(f, n))));

/** The crickets of storey `n` of `f`. */
const cricketsOf = (f: ShellFixture, n: number): CricketPiece[] => decided(f).find(p => p.storey === n)?.crickets ?? [];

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

/**
 * Prediction 57: the horizontal output Edges that join a Roof face of storey n, falling toward the wall, to a Wall face of a storey above
 * n. The roof falls toward the wall where its downhill, the horizontal of its upward normal, points against the wall's outward normal. A
 * cricket's rakes start `CRICKET_SINK_CM` under the roof at the anchors, so a stub no longer than that over the cricket's pitch is left at
 * each end of its band: the Edges inside it are no part of the prediction.
 */
function roofWallEdges(b: ShellBuild): string[] {
  const stubs = b.union.plans.flatMap(p => (p.crickets ?? []).flatMap(c => {
    const length = CRICKET_SINK_CM / tanDeg(c.deg) + SHELL_TOLERANCE_CM;
    return [c.junction.lo, c.junction.hi].map(s => ({at: onLineAt(c.junction.line, s, 0), length}));
  }));
  const inStub = (p: Vec3): boolean => stubs.some(({at, length}) => Math.hypot(p[0] - at.x, p[1] - at.y) <= length);
  return b.shell.edges.filter(e => Math.abs(e.a[2] - e.b[2]) < 0.01 && !(inStub(e.a) && inStub(e.b))).flatMap(e => {
    const [p, q] = e.faces.map(id => b.shell.faces[id]);
    const [roof, wall] = p.tag.kind === 'Roof' ? [p, q] : [q, p];
    if (roof.tag.kind !== 'Roof' || wall.tag.kind !== 'Wall' || wall.tag.storey <= roof.tag.storey) return [];
    const toward = roof.normal[0] * wall.normal[0] + roof.normal[1] * wall.normal[1] < -1e-6;
    return toward ? [`${e.kind} (${e.a.map(v => v.toFixed(1))}) to (${e.b.map(v => v.toFixed(1))})`] : [];
  });
}

describe('decisions 26 to 28: the junction', () => {
  it('is a maximal stretch of an upper wall facing out of its island, the roof meeting it below the stack and falling toward it: FrontBlock\'s N wall', () => {
    const f = covered('FrontBlock');
    const plan = decided(f)[0];
    const stack = stackOf(plan, storeysOver(plan, decided(f)));
    const [j, ...rest] = storeyJunctions(plan, stack);
    expect(rest).toEqual([]);
    expect(j.line).toEqual({axis: 'y', at: 400, n: '+y'});
    expect([j.lo, j.hi]).toEqual([expect.closeTo(400, 6), expect.closeTo(600, 6)]);
    // The S slope: 400 tan 30 above the plate at the wall, under the 250 the stack stands at.
    expect(j.loZ).toBeCloseTo(400 * tanDeg(30), 6);
    expect(j.hiZ).toBeCloseTo(400 * tanDeg(30), 6);
    expect(j.wallTop).toBe(250);
  });

  it('ends where the roof stops falling toward the wall, and a junction inside the roof is one as an abutment at its plate is (decision 27)', () => {
    const wing = covered('SplitWingOneRing');
    const [only] = cricketsOf(wing, 0);
    expect(only.junction.line).toEqual({axis: 'x', at: 1000, n: '+x'});
    expect([only.junction.lo, only.junction.hi, only.junction.loZ]).toEqual([expect.closeTo(0, 6), expect.closeTo(1000, 6), expect.closeTo(0, 6)]);
  });

  it('is none where the roof stands above the wall\'s top: the strip, whose roof meets no wall below the storey above, builds no cricket', () => {
    expect(cricketsOf(covered('CutStrip'), 0)).toEqual([]);
    expect(cricketsOf(covered('LongBlockTower'), 0)).toEqual([]);
  });
});

describe('decisions 29 and 30: the pitch', () => {
  it('FrontBlock\'s cricket takes the wallTop bound, 10.8 degrees less the margin (test 42)', () => {
    const [c, ...rest] = cricketsOf(covered('FrontBlock'), 0);
    expect(rest).toEqual([]);
    expect(c.bound).toBe('wallTop');
    expect(c.deg).toBeCloseTo(toDeg((250 - CRICKET_TOP_MARGIN_CM - 400 * tanDeg(30)) / 100), 6);
    expect(c.deg).toBeGreaterThan(10.7);
    expect(c.deg).toBeLessThan(10.8);
  });

  it('sets the ridge where the two rakes meet: on a junction whose anchors differ, off centre', () => {
    const j: Junction = {line: {axis: 'y', at: 400, n: '+y'}, lo: 0, hi: 100, loZ: 0, hiZ: 20, wallTop: 200};
    const deg = CRICKET_BOUNDS.wallTop(planStorey(covered('FrontBlock'), 0), j);
    if (deg === undefined) throw new Error('wallTop bound is absent');
    // The ridge stands where z = loZ + t s = hiZ + t (100 - s): s = (20 + 100 t) / 2 t, at height (20 + 100 t) / 2, which the margin holds under the 200 cm top.
    expect(deg).toBeCloseTo(toDeg((2 * (200 - CRICKET_TOP_MARGIN_CM) - 20) / 100), 6);
  });

  it('is bounded by the lowest pitch of the roof faces it sinks into (sinkPitch)', () => {
    // A 10 degree roof under a storey that stands 250 over its plate: the wallTop bound allows far more than the roof's own 10. The burial sampled
    // (sinkRidge) holds a flank under the 10 degree hip beside it by the clearance, a hair under.
    const f = shellFixture('GentleFront', [ring([0, 0, 1000, 1000], 0, 1, 10), ring([0, 0, 1000, 400], 1, 1, 10)]);
    const [c] = cricketsOf(f, 0);
    expect(['sinkPitch', 'sinkRidge']).toContain(c.bound);
    expect(c.deg).toBeLessThanOrEqual(10);
    expect(c.deg).toBeGreaterThan(9.5);
    expect(CRICKET_BOUNDS.sinkPitch(planStorey(f, 0), c.junction)).toBeCloseTo(10, 6);
  });

  it('is bounded by the roof surface it sinks into standing across its band (sinkRidge): its flanks sink into it, so it is buried', () => {
    const plan = planStorey(covered('FrontBlock'), 0);
    const j: Junction = {line: {axis: 'y', at: 400, n: '+y'}, lo: 450, hi: 550, loZ: 400 * tanDeg(30), hiZ: 400 * tanDeg(30), wallTop: 1000};
    // The S face of the pyramid stands over this box, up to its apex at 500 tan 30: a ridge over the anchors higher than `2 apex - 2 loZ` over the band is never under it.
    const high = 500 * tanDeg(30);
    const bound = CRICKET_BOUNDS.sinkRidge(plan, j);
    if (bound === undefined) throw new Error('sinkRidge is absent');
    expect(bound).toBeLessThanOrEqual(toDeg((2 * high - 2 * j.loZ) / 100));
    expect(bound).toBeGreaterThan(45);
    expect(CRICKET_BOUNDS.sinkPitch(plan, j)).toBeCloseTo(30, 6);
  });

  it('names its three bounds', () => {
    expect(CRICKET_BOUND_NAMES).toEqual(['wallTop', 'sinkPitch', 'sinkRidge']);
    expect(Object.keys(CRICKET_BOUNDS)).toEqual([...CRICKET_BOUND_NAMES]);
  });
});

describe('decision 32: a junction whose bounds allow no positive pitch builds no cricket', () => {
  /** A 1000 cm square under a storey whose N wall the roof meets 0.05 cm under the wall's top: the margin leaves no pitch. */
  const topPitch = toDeg(249.95 / 400);
  const f = shellFixture('RoofAtWallTop', [ring([0, 0, 1000, 1000], 0, 1, topPitch), ring([0, 0, 1000, 400], 1, 1, 30)]);

  it('builds no cricket, and the roof meets the wall in a horizontal edge: the named exception of prediction 57', async () => {
    const plan = decided(f)[0];
    const stack = stackOf(plan, storeysOver(plan, decided(f)));
    expect(storeyJunctions(plan, stack)).toHaveLength(1);
    expect(plan.crickets).toBeUndefined();
    expect(roofWallEdges(await build(f))).not.toEqual([]);
  });
});

describe('decisions 33 and 34: the piece', () => {
  it('is built by gablePiece as a gable part beside the storey\'s own, its sloped faces Roof and its other faces Cheek, and is no storey piece', async () => {
    const f = covered('FrontBlock');
    const b = await build(f);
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

  it('stands on the junction\'s line moved into the stack, its rakes the planes z = anchor height + tan(pitch) x distance from that anchor', () => {
    const [c] = cricketsOf(covered('FrontBlock'), 0);
    expect(c.piece.wall.a.y).toBeCloseTo(400 - CRICKET_EMBED_CM, 9);
    expect(c.piece.wall.n).toEqual({x: 0, y: 1});
    expect([c.piece.bandLo, c.piece.bandHi]).toEqual([c.junction.lo, c.junction.hi]);
    const plan = decided(covered('FrontBlock'))[0];
    const [lo, hi] = c.piece.planes.map(id => plan.building.planes[id]);
    const t = tanDeg(c.deg);
    expect([lo.gx, lo.gy, lo.c]).toEqual([expect.closeTo(t, 9), 0, expect.closeTo(c.junction.loZ - CRICKET_SINK_CM - t * c.junction.lo, 6)]);
    expect([hi.gx, hi.gy, hi.c]).toEqual([expect.closeTo(-t, 9), 0, expect.closeTo(c.junction.hiZ - CRICKET_SINK_CM + t * c.junction.hi, 6)]);
  });

  it('is ended where it is buried: FrontBlock\'s sinks into the S slope 33 cm in', () => {
    const [c] = cricketsOf(covered('FrontBlock'), 0);
    // The ridge stands 100 tan(pitch) over the rakes' start, CRICKET_SINK_CM under the anchors; the slope rises tan 30 per cm from the anchors' height,
    // and the piece starts CRICKET_EMBED_CM before the wall and ends a clearance past the burial.
    const ridge = 100 * tanDeg(c.deg) - CRICKET_SINK_CM;
    expect(Math.abs(c.piece.farDist - (CRICKET_EMBED_CM + ridge / tanDeg(30)))).toBeLessThan(0.2);
  });

  it('is cut by the storey above\'s cutter like any roof part (decision 23): no cricket face lies inside an island that cuts', async () => {
    const f = shellFixture('CutCricket', [ring([0, 0, 1000, 1000], 0, 1, 30), ring([0, 0, 1000, 400], 1, 1, 30), ring([100, 0, 900, 400], 2, 1, 30)]);
    const b = await build(f);
    expect(b.union.closed).toBe(true);
    expect(b.shell.report.conflicts).toEqual([]);
    expect(b.shell.report.survivingInternal).toBe(0);
  });
});

describe('prediction 57: no horizontal Edge joins a Roof face of storey n, falling toward the wall, to a Wall face above', () => {
  it.each(['FrontBlock', 'TowerInRoof', 'TowerThroughPlateShallow', 'SplitWingOneRing', 'SplitWingStacked', 'ColumnBesideTallGable'])('%s', async name => {
    expect(roofWallEdges(await build(covered(name)))).toEqual([]);
  });

  it.each([4, 5, 6])('TowerThroughPlate at k = %i', async k => {
    expect(roofWallEdges(await build(towerThroughPlate(k)))).toEqual([]);
  });
});

describe('test 41: TowerInRoof', () => {
  const f = covered('TowerInRoof');

  it('the junction on Ring 3\'s S wall is anchored at (500, 1950) and (1000, 1950), 86.6 cm above Ring 0\'s plate', () => {
    const [c, ...rest] = cricketsOf(f, 2);
    expect(rest).toEqual([]);
    expect(c.junction.line).toEqual({axis: 'y', at: 1950, n: '-y'});
    expect([c.junction.lo, c.junction.hi]).toEqual([500, 1000]);
    expect(c.junction.loZ).toBeCloseTo(50 * tanDeg(60), 6);
    expect(c.junction.hiZ).toBeCloseTo(86.6, 1);
  });

  it('its ridge stands CRICKET_TOP_MARGIN_CM below 1000 cm, and no part of it is horizontal', async () => {
    const [c] = cricketsOf(f, 2);
    expect(c.bound).toBe('wallTop');
    const t = tanDeg(c.deg);
    // The ridge: the anchors' height and half the band at the pitch, over Ring 0's 750 cm plate.
    // The bound holds the ridge CRICKET_TOP_MARGIN_CM under 1000 from the anchors; the planes start CRICKET_SINK_CM under them.
    expect(750 + c.junction.loZ + 250 * t).toBeCloseTo(1000 - CRICKET_TOP_MARGIN_CM, 6);
    expect(750 + c.junction.loZ - CRICKET_SINK_CM + 250 * t).toBeCloseTo(1000 - CRICKET_TOP_MARGIN_CM - CRICKET_SINK_CM, 6);
    const b = await build(f);
    expectCleanBuild(b);
    expect(roofWallEdges(b)).toEqual([]);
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

describe('decisions 71 to 75: a cricket against a gable, test 75 ColumnBesideTallGable', () => {
  const f = covered('ColumnBesideTallGable');

  it('stands only in case 3, where the wing\'s gable rises above the column\'s roof: against the gable face, with no bound, at the gable\'s own pitch', () => {
    const plans = decided(f);
    expect(plans.flatMap(p => (p.crickets ?? []).map(c => [p.storey, c.junction.line.at, c.junction.lo, c.junction.hi]))).toEqual([[1, 500, expect.closeTo(4250, 6), expect.closeTo(4750, 6)]]);
    const [c] = plans[1].crickets ?? [];
    expect(c.bound).toBeUndefined();
    expect(c.deg).toBeCloseTo(45, 9);
    expect([c.junction.loZ, c.junction.hiZ]).toEqual([0, 0]);
  });

  it('its planes are the gable\'s two rakes and an end plane at the shallower pitch rising from the far wall at the gable storey\'s plate', () => {
    const plan = decided(f)[1];
    const [c] = plan.crickets ?? [];
    const [rakeUp, rakeDown, end] = c.piece.planes.map(id => plan.building.planes[id]);
    // The wing's S and N slopes at 45 degrees over its 250 cm plate, seen over the column's 500 cm plate; the end plane rises from the W wall at x = 0.
    expect([rakeUp.gy, rakeDown.gy]).toEqual([expect.closeTo(1, 9), expect.closeTo(-1, 9)]);
    expect(rakeUp.c).toBeCloseTo(-4000 - 250, 6);
    expect([end.gx, end.gy, end.c]).toEqual([expect.closeTo(1, 9), expect.closeTo(0, 9), expect.closeTo(-250, 6)]);
  });

  it('is ended where it is buried, 177 cm from the gable face', () => {
    const [c] = decided(f)[1].crickets ?? [];
    expect(c.piece.farDist).toBeCloseTo(176.78, 1);
  });

  it('builds clean, with the gable face standing only where the cricket does not', async () => {
    expectCleanBuild(await build(f));
  });

  it('case 3\'s top surface, moved by -4000 in y, equals case 1\'s to 0.1 cm everywhere over [0, 0, 1000, 1000]', async () => {
    const b = await build(f);
    const grid = Array.from({length: 49}, (_, i) => 10.3 + 20.37 * i);
    const bad = grid.flatMap(x => grid.flatMap(y => {
      const one = topHeight(b.union.mesh, {x, y}), three = topHeight(b.union.mesh, {x, y: y + 4000});
      return one === undefined || three === undefined || Math.abs(one - three) > 0.1 ? [`(${x.toFixed(1)}, ${y.toFixed(1)}): ${one} against ${three}`] : [];
    }));
    expect(bad).toEqual([]);
  });

  it('a wedge\'s host leaves out the crickets that protect it (decision 73): the wing\'s gable wedge is the one the cricket protects', () => {
    const plans = decided(f);
    const [c] = plans[1].crickets ?? [];
    const wing = storeyPieces(plans[0]).find(p => p.wall.a.x === 500 && p.wall.a.y >= 4000);
    if (!wing) throw new Error('no wing gable');
    expect(protectsGable(c, wing)).toBe(true);
    const other = storeyPieces(plans[0]).find(p => p.wall.a.y < 4000);
    if (other) expect(protectsGable(c, other)).toBe(false);
  });
});

describe('decision 35: the bounds are named entries', () => {
  it('each bound is one function of a plan and a junction', () => {
    for (const name of CRICKET_BOUND_NAMES) expect(CRICKET_BOUNDS[name]).toBeTypeOf('function');
  });
});
