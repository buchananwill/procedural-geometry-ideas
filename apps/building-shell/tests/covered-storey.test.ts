// Covered-storey roofs, unit U1 (`building-shell-covered-storey-roofs-decisions.md`): the plate outline and the drops.
// Decisions 1 to 16, `ShellReport.swallowed`, and tests 37, 38, 39 (without its cricket clauses), the first clause of 42,
// and 46.
// Unit U2: the ends and the cuts. Decisions 17 to 19 and 21 to 25, 36 less its crickets (decision 20, the wall-top cap's deletion, is struck: BSA.D400),
// `ShellReport.stranded`, and tests 43, 44 and 45.
import {beforeAll, describe, expect, it} from 'vitest';
import {buryDepth, insideWithin, withCutsAndEnds} from '../src/bury.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {PlanIsland, coverClip, plateRings, stackOfFixture, stackTopAt, wallTopCover, withDrops} from '../src/cover.ts';
import {CUTTER_INSET_CM, cutIslandsOver, planCut} from '../src/cut.ts';
import {
  COURTYARD_RECTS, COVERED_STOREY_FIXTURES, TOWER_STOREY_COUNTS, ShellFixture, SideForm, fixtureByName, named, ring, storeyRings, towerThroughPlate,
} from '../src/fixture.ts';
import {keptRoofHeight} from '../src/kept-roof.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {GableRise, claimedBands, tanDeg} from '../src/ring-forms.ts';
import {pieceFar} from '../src/rise.ts';
import {Pt, Rect, Wall, buildFromRects, compLoops, polyArea} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import {strandedWarning, swallowedWarning} from '../src/shell.ts';
import {PartKind, RawPart, StoreyPlan, buildStoreyParts, coveredZones, makePartContext, planBuilding, planStorey} from '../src/storey.ts';
import {makeShellTags} from '../src/tags.ts';
import {strandedPieces, unionPlans} from '../src/union.ts';
import {weldAndSnap} from '../src/weld.ts';
import {eventDepths} from '../src/wedge-events.ts';
import {buryExcess, hostOf} from '../src/wedge-host.ts';
import {sourceLabel} from '../src/viewer/readout.ts';
import {faceSignature, memoBuilds, shellFixture} from './test-builds.ts';
import {topHeight} from './top-surface.ts';

const build = memoBuilds();

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

const covered = (name: string): ShellFixture => named(COVERED_STOREY_FIXTURES, name, 'COVERED_STOREY_FIXTURES');

/** A box's corners: `[x0, y0, z0, x1, y1, z1]`. */
type Rect3 = [number, number, number, number, number, number];

/** The covered-storey roster's builds beside their names, less the fixtures named in `except`. */
async function rosterBuilds(except: readonly string[] = []): Promise<[string[], ShellBuild[]]> {
  const names = COVERED_STOREY_FIXTURES.map(f => f.name).filter(name => !except.includes(name));
  return [names, await Promise.all(names.map(name => build(covered(name))))];
}

/** The wall of a plan's roof Building on `axis = at` whose inward normal has the sign `inward`. */
function wallOn(plan: StoreyPlan, axis: 'x' | 'y', at: number, inward: -1 | 1): Wall {
  const w = plan.building.walls.find(o => (axis === 'y'
    ? o.a.y === at && o.b.y === at && Math.sign(o.n.y) === inward
    : o.a.x === at && o.b.x === at && Math.sign(o.n.x) === inward));
  if (!w) throw new Error(`no wall on ${axis} = ${at} facing ${inward}`);
  return w;
}

/** A shell's faces by identity (storey, wall, plane id), kind, plane and area, without ids, sources or parts. */
const faceList = (b: ShellBuild): string[] => b.shell.faces.map(f => `${f.tag.storey}|${f.tag.wall}|${f.tag.plane}|${faceSignature(f)}`).sort();

/** A shell's Edges by kind and ends (0.01 cm), each end pair in order. */
const edgeList = (b: ShellBuild): string[] => b.shell.edges.map(e => {
  const ends = [e.a, e.b].map(p => p.map(v => v.toFixed(2)).join(',')).sort();
  return `${e.kind}|${ends.join('>')}`;
}).sort();

/** A build that is closed, shows no Internal face and reports no conflict. */
const expectCleanBuild = (b: ShellBuild): void => {
  expect(b.union.closed).toBe(true);
  expect(b.shell.report.survivingInternal).toBe(0);
  expect(b.shell.report.conflicts).toEqual([]);
};

const sameShell = (a: ShellBuild, b: ShellBuild): void => {
  expect(faceList(a)).toEqual(faceList(b));
  expect(edgeList(a)).toEqual(edgeList(b));
  expect(a.shell.report).toEqual(b.shell.report);
};

/** The `drops` of every plan `withDrops` decides, in the order the plans were given. */
const dropsOf = (plans: StoreyPlan[]): StoreyPlan['drops'][] => withDrops(wasm, plans).map(p => p.drops);

describe('decision 1 and 5: a storey\'s plate Rings', () => {
  it('a Ring over several storeys is a plate Ring of its top storey only', () => {
    const f = covered('StackedGableOneRing');
    expect([0, 1, 2].map(n => plateRings(f, n).map(r => r.index))).toEqual([[], [], [0]]);
  });

  it('stacked Rings, each wholly held by the storey above, are plate Rings of the top storey only', () => {
    expect([0, 1, 2].map(n => plateRings(covered('StackedGableThreeRings'), n).map(r => r.index))).toEqual([[], [], [2]]);
    expect([0, 1, 2].map(n => plateRings(covered('StackedGableOneUnderTwo'), n).map(r => r.index))).toEqual([[], [], [1]]);
  });

  it('a wing beside a taller Ring keeps its own plate Ring on the storey it ends on', () => {
    expect(plateRings(covered('SplitWingOneRing'), 0).map(r => r.index)).toEqual([1]);
    expect(plateRings(covered('SplitWingStacked'), 0).map(r => r.index)).toEqual([2]);
  });

  it('a storey with no plate Ring builds no roof part, and its wall prisms stand', async () => {
    const f = covered('StackedGableOneRing');
    const plan = planStorey(f, 0);
    expect(plan.building.comps).toEqual([]);
    expect(plan.roof.faces).toEqual([]);
    expect(plan.wallBuilding.comps).toHaveLength(1);
    const parts = (await build(f)).union.parts;
    expect(parts.filter(p => p.storey === 0).map(p => p.kind)).toEqual(['wallPrism']);
  });

  it('plate Rings that end on one storey share one solve (decision 6)', () => {
    const f = towerThroughPlate(3);
    expect(plateRings(f, 2).map(r => r.index)).toEqual([0, 2]);
    expect(planStorey(f, 2).building.comps).toHaveLength(1);
  });

  it('a Ring the storey above wholly holds is no plate Ring, and its authored sides are checked all the same', () => {
    const f = covered('StackedGableThreeRings');
    const cut = {form: 'cut'} as unknown as SideForm;
    const bad: ShellFixture = {...f, rings: [{...f.rings[0], sides: {W: cut}}, ...f.rings.slice(1)]};
    expect(plateRings(bad, 0)).toEqual([]);
    expect(() => planStorey(bad, 0)).toThrow(/StackedGableThreeRings storey 0: Ring 0 side W is authored cut/);
  });

  it('a top storey is solved over every Ring standing on it (decision 8)', () => {
    const f = towerThroughPlate(4);
    expect(plateRings(f, 3).map(r => r.index)).toEqual(storeyRings(f, 3).map(r => r.index));
  });
});

describe('decisions 2 to 4: the roof outline and the wall outline differ', () => {
  const f = covered('OneStoreyBesideTwo');

  it('a storey whose wall outline holds two islands and its roof outline one builds a prism for each and one roof', async () => {
    const plan = planStorey(f, 0);
    expect([plan.wallBuilding.comps.length, plan.building.comps.length]).toEqual([2, 1]);
    const b = await build(f);
    expect(b.union.parts.filter(p => p.storey === 0).map(p => p.kind)).toEqual(['wallPrism', 'hip', 'wallPrism']);
    expectCleanBuild(b);
  });

  it('the readout looks a Wall face up in the wall outline, and a Gable or Cheek face in the roof outline', async () => {
    const b = await build(f);
    // Wall 7 is the second island's W wall: the roof outline has four walls, ids 0 to 3, so only the wall outline holds it.
    const wall = b.shell.faces.find(face => face.tag.kind === 'Wall' && face.tag.storey === 0 && face.tag.wall === 7);
    if (!wall) throw new Error('no Wall face on wall 7');
    expect(sourceLabel(b, wall.tag)).toBe('wall 7 (x=2000 y[0,1000])');
    const roofTag = {...wall.tag, kind: 'Gable' as const};
    expect(sourceLabel(b, roofTag)).toBe('wall 7');
  });

  it('a hole wall of the roof outline that no wall of the wall outline holds builds, closed, with no Internal face showing', async () => {
    expectCleanBuild(await build(covered('CourtyardBesideTower')));
  });
});

describe('decision 13: how a wall top stands against the storey above', () => {
  const front = covered('FrontBlock');
  const wing = covered('SplitWingStacked');

  it('covered where storey n + 1 holds the point just inside the wall', () => {
    const plan = planStorey(front, 0);
    expect(wallTopCover(front, 0, wallOn(plan, 'y', 0, 1), {x: 500, y: 0})).toBe('covered');
    expect(wallTopCover(front, 0, wallOn(plan, 'x', 1000, -1), {x: 1000, y: 200})).toBe('covered');
  });

  it('exposed where it holds neither side', () => {
    const plan = planStorey(front, 0);
    expect(wallTopCover(front, 0, wallOn(plan, 'y', 1000, -1), {x: 500, y: 1000})).toBe('exposed');
    expect(wallTopCover(front, 0, wallOn(plan, 'x', 1000, -1), {x: 1000, y: 700})).toBe('exposed');
  });

  it('abutted where it holds only the point just outside', () => {
    const plan = planStorey(wing, 0);
    expect(wallTopCover(wing, 0, wallOn(plan, 'x', 1000, 1), {x: 1000, y: 500})).toBe('abutted');
  });

  it('a storey with no storey above exposes every wall top', () => {
    const f = covered('SwallowedTower');
    const plan = planStorey(f, 1);
    expect(wallTopCover(f, 1, wallOn(plan, 'y', 350, 1), {x: 500, y: 350})).toBe('exposed');
  });
});

describe('decisions 14 and 15: claimed bands are clipped to the stretches that are not covered', () => {
  const band = (f: ShellFixture): GableRise[] => claimedBands(storeyRings(f, 0), {axis: 'y', at: 0, n: '+y'});
  const south = (f: ShellFixture): GableRise[] => coverClip(f, 0)({axis: 'y', at: 0, n: '+y'}, band(f), planStorey(f, 0).building);

  it('a band wholly covered is clipped away', () => {
    const f = covered('FrontBlock');
    expect(band(f).map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
    expect(south(f)).toEqual([]);
  });

  it('a band covered in the middle is two bands, each with the band\'s settings', () => {
    const f = fixtureByName('NarrowUpperStorey');
    expect(south(f).map(r => [r.lo, r.hi, r.deg])).toEqual([[0, 200, 60], [400, 600, 60]]);
  });

  it('a band no storey above covers comes back whole', () => {
    const f = fixtureByName('DefaultChalet');
    const w: GableRise[] = claimedBands(storeyRings(f, 0), {axis: 'x', at: 0, n: '+x'});
    expect(coverClip(f, 0)({axis: 'x', at: 0, n: '+x'}, w, planStorey(f, 0).building)).toEqual(w);
  });

  it('a covered stretch starts no gable: no Gable face of storey 0 survives the front block (test 42)', async () => {
    const b = await build(covered('FrontBlock'));
    expect(b.shell.faces.filter(f => f.tag.kind === 'Gable' && f.tag.storey === 0)).toEqual([]);
    expect(b.shell.report.conflicts).toEqual([]);
  });

  it('an abutted wall top still starts its gable', () => {
    const stacked = covered('SplitWingStacked');
    const f: ShellFixture = {...stacked, rings: [stacked.rings[0], stacked.rings[1], {...stacked.rings[2], sides: {W: {form: 'gable'}}}]};
    const line = {axis: 'x', at: 1000, n: '+x'} as const;
    const wide = claimedBands(storeyRings(f, 0), line);
    expect(wide.map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
    expect(coverClip(f, 0)(line, wide, planStorey(f, 0).building).map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
  });

  it('a gable whose end walls are pitched below its own stands as high as its end walls let it: kept where that fits the stack, though its own pitch would not', () => {
    // The S gable is 45 degrees, its end walls 30: claimed whole, its apex over x 500 is 500 tan 30 = 289 cm, under the 400 cm a 400 cm storey above allows.
    const f = shellFixture('MixedEnds', [ring([0, 0, 1000, 1000], 0, 1, 30, {S: {form: 'gable', deg: 45}}), ring([200, 0, 800, 1000], 1, 1, 30)], 400);
    expect(south(f).map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
    const steep = shellFixture('SteepEnds', [ring([0, 0, 1000, 1000], 0, 1, 45, {S: {form: 'gable', deg: 45}}), ring([200, 0, 800, 1000], 1, 1, 45)], 400);
    expect(south(steep).map(r => [r.lo, r.hi])).toEqual([[0, 200], [800, 1000]]);
  });

  const stacks = (leftStoreys: number, rightStoreys: number, deg: number, height: number): ShellFixture => shellFixture(`Stacks${leftStoreys}${rightStoreys}`, [
    ring([0, 0, 1000, 1000], 0, 1, deg, {S: {form: 'gable'}}), ring([0, 0, 500, 1000], 1, leftStoreys, deg), ring([500, 0, 1000, 1000], 1, rightStoreys, deg),
  ], height);

  it('a run of covered stretches under different stacks is kept where every stretch fits under its own, and clipped whole where one does not', () => {
    // The apex over x 500 stands 500 tan 30 = 289 cm: under both the 300 cm and the 600 cm the two stacks allow.
    expect(south(stacks(2, 1, 30, 300)).map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
    expect(south(stacks(1, 2, 30, 300)).map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
    // At 45 degrees the apex stands 500 cm: the 500 cm the taller stack allows holds it, the 250 cm the other allows does not.
    expect(south(stacks(2, 1, 45, 250))).toEqual([]);
    expect(south(stacks(1, 2, 45, 250))).toEqual([]);
  });

  it('bands that no longer tile the span are rises, not an algorithm B gable, and a clipped end takes the rise\'s own pitch (decision 15)', () => {
    const plan = planStorey(fixtureByName('NarrowUpperStorey'), 0);
    const rises = plan.rises ?? [];
    expect(plan.roof.pieces).toEqual([]);
    expect(rises.map(r => [r.rise.lo, r.rise.hi])).toEqual([[0, 200], [400, 600]]);
    // Each rise has one rake from its clipped end, at its own pitch; its other end is the convex corner, which takes the end wall's plane.
    const rakes = rises.flatMap(r => r.piece.planes.map(id => plan.building.planes[id]).filter(pl => pl.label.startsWith('rake')));
    expect(rakes.map(pl => pl.label)).toEqual(['rake from 200 on y=0 x[0,600]', 'rake from 400 on y=0 x[0,600]']);
    for (const pl of rakes) expect(Math.abs(pl.gx)).toBeCloseTo(tanDeg(60), 9);
  });
});

describe('decision 14 as the user\'s draft 10 amends it (BSA.D375): a covered stretch keeps its gable under the storey it stays below', () => {
  const draft = covered('GableUnderTowerCorner');
  const bandsOf = (f: ShellFixture, n: number): number[][] => planStorey(f, n).roof.pieces.map(p => [p.bandLo, p.bandHi]);

  it('stackTopAt is the plate of the highest storey whose plan, with every plan between, holds the point', () => {
    expect(stackTopAt(draft, 1, {x: 1800, y: 2000})).toBe(750);
    expect(stackTopAt(draft, 0, {x: 1800, y: 1800})).toBe(750);
    expect(stackTopAt(draft, 1, {x: 500, y: 500})).toBe(500);
    expect(stackTopAt(covered('FrontBlock'), 0, {x: 500, y: 200})).toBe(500);
  });

  it('stackTopAt stops at the first storey whose plan does not hold the point, whatever stands above it, and over a hole', () => {
    const [low, wide, narrow, far] = [[0, 0, 1000, 1000], [0, 0, 1000, 1000], [0, 0, 400, 1000], [600, 0, 1000, 1000]];
    const broken = shellFixture('BrokenStack', [low, wide, narrow, far].map((r, k) => ring(r as [number, number, number, number], k, 1, 30)));
    expect(stackTopAt(broken, 0, {x: 700, y: 500})).toBe(500);
    expect(stackTopAt(broken, 2, {x: 700, y: 500})).toBe(1000);
    expect(stackTopAt(broken, 0, {x: 200, y: 500})).toBe(750);
    const holed = shellFixture('HoledStack', [ring([0, 0, 1000, 1000], 0, 1, 30), ...COURTYARD_RECTS.map(r => ring(r, 1, 1, 30))]);
    expect(stackTopAt(holed, 0, {x: 500, y: 500})).toBe(250);
    expect(stackTopAt(holed, 0, {x: 150, y: 500})).toBe(500);
  });

  it('GableUnderTowerCorner keeps its N and S gables over x 0 to 2000, though the tower covers the N wall top over x 1600 to 2000', () => {
    expect(bandsOf(draft, 1)).toEqual([[0, 2000], [0, 2000]]);
    expect(planStorey(draft, 1).rises ?? []).toEqual([]);
  });

  it('GableUnderTowerCorner\'s N and S gables share one ridge at x = 1000', async () => {
    const b = await build(draft);
    const ridges = b.shell.edges.filter(e => e.kind === 'Ridge');
    const z = 500 + 1000 * tanDeg(22.5);
    expect(ridges.filter(e => e.a[0] === e.b[0] && Math.abs(e.a[0] - 1000) < 0.01 && Math.abs(Math.abs(e.a[1] - e.b[1]) - 2000) < 0.01)).toHaveLength(1);
    expect(ridges.some(e => Math.abs(e.a[2] - z) < 0.01)).toBe(true);
  });

  it('GableUnderTowerCorner builds closed, with no Internal face and no conflict', async () => {
    const b = await build(draft);
    expectCleanBuild(b);
    expect(b.shell.report.cheeks).toBe(0);
  });

  // Prediction 49: no fixture gains a tuck. The fixture measures one (BSA.F87's open defect); this test is red until it is fixed.
  it('GableUnderTowerCorner builds with no tuck (prediction 49)', async () => {
    expect((await build(draft)).shell.report.tucks).toBe(0);
  });

  it('TallerUpper at 30 keeps its whole gable: its apex, 173 cm, stands under the storey above\'s 250', () => {
    expect(bandsOf(fixtureByName('TallerUpper'), 0)).toEqual([[0, 600]]);
  });

  it('NarrowUpperStorey at 60 is clipped: its apex, 520 cm, would stand through the storey above', () => {
    expect(bandsOf(fixtureByName('NarrowUpperStorey'), 0)).toEqual([]);
  });
});

describe('decisions 9 to 12: islands that build no roof', () => {
  const small = planBuilding('covered', 0, 0, 250, buildFromRects([[0, 0, 400, 400]], []));
  const whole = planBuilding('covered', 1, 250, 500, buildFromRects([[0, 0, 500, 500]], []));
  const half = planBuilding('covered', 1, 250, 500, buildFromRects([[0, 0, 200, 400]], []));

  it('an island storey n + 1\'s plan wholly holds is covered; one it holds in part is kept', () => {
    expect(dropsOf([small, whole])).toEqual([['covered'], ['kept']]);
    expect(dropsOf([small, half])).toEqual([['kept'], ['kept']]);
  });

  it('decides the drops without changing the plans it is given', () => {
    const [decided] = withDrops(wasm, [small, whole]);
    expect(decided).not.toBe(small);
    expect(small.drops).toEqual(['kept']);
  });

  it('a plate under a frame of Rings with an open well keeps its roof, whatever the wall tops', () => {
    const base = planBuilding('frame', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], []));
    const frame = planBuilding('frame', 1, 250, 500, buildFromRects([[0, 0, 1000, 300], [0, 700, 1000, 1000], [0, 300, 300, 700], [700, 300, 1000, 700]], []));
    expect(dropsOf([base, frame])).toEqual([['kept'], ['kept']]);
  });

  it('a tower wholly under the storey below\'s roof is swallowed, whatever order the plans come in', () => {
    const f = covered('SwallowedTower');
    const [base, tower] = [0, 1].map(n => planStorey(f, n));
    expect(dropsOf([base, tower])).toEqual([['kept'], ['swallowed']]);
    expect(dropsOf([tower, base])).toEqual([['swallowed'], ['kept']]);
  });

  it('a tower the lower roof stands level with, or under, is kept', () => {
    // The pyramid of storey 0 stands 250 + 350 = 600 cm over the tower's corners, level with a plate at 600 and under one above it.
    const base = planBuilding('level', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], [], 1));
    const tower = (plate: number): StoreyPlan => planBuilding('level', 1, plate - 250, plate, buildFromRects([[350, 350, 650, 650]], []));
    expect(dropsOf([base, tower(500)])).toEqual([['kept'], ['swallowed']]);
    expect(dropsOf([base, tower(600)])).toEqual([['kept'], ['kept']]);
    expect(dropsOf([base, tower(700)])).toEqual([['kept'], ['kept']]);
  });

  it('an island is swallowed where the storey above holds the part of it the lower roof does not stand over', () => {
    // The 600 cm island's outer 50 cm lies outside the pyramid's 500 cm contour. A frame of storey 2 holds exactly that strip.
    const base = planBuilding('strip', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], [], 1));
    const island = planBuilding('strip', 1, 250, 500, buildFromRects([[200, 200, 800, 800]], []));
    const frame = planBuilding('strip', 2, 500, 750, buildFromRects([[200, 200, 800, 260], [200, 740, 800, 800], [200, 260, 260, 740], [740, 260, 800, 740]], []));
    expect(dropsOf([base, island])).toEqual([['kept'], ['kept']]);
    expect(dropsOf([base, island, frame])).toEqual([['kept'], ['swallowed'], ['kept']]);
  });

  it('a roof raised by a gable piece swallows an island the hip alone would leave standing', () => {
    // The W and E gables run the S and N slopes to the end walls: over y 300 to 400 the roof stands 300 to 400 cm above the plate, where the hip stands 20 to 100.
    const gabled = planStorey(shellFixture('GabledBase', [ring([0, 0, 1000, 1000], 0, 1, 45, {W: {form: 'gable'}, E: {form: 'gable'}})]), 0);
    const hipped = planStorey(shellFixture('HippedBase', [ring([0, 0, 1000, 1000], 0, 1, 45)]), 0);
    const island = planBuilding('island', 1, 250, 500, buildFromRects([[20, 300, 100, 400]], []));
    expect(gabled.roof.pieces).not.toEqual([]);
    expect(dropsOf([gabled, island])).toEqual([['kept'], ['swallowed']]);
    expect(dropsOf([hipped, island])).toEqual([['kept'], ['kept']]);
  });

  it('a roof raised by a rise swallows an island the hip alone would leave standing', () => {
    // NarrowUpperStorey's rise over x 0 to 200 has its ridge at x = 100, 250 + 100 tan 60 = 423 cm up, over y 0 to 100; its hip there is 354 cm or less.
    const base = planStorey(fixtureByName('NarrowUpperStorey'), 0);
    const island = planBuilding('island', 1, 150, 400, buildFromRects([[90, 20, 110, 80]], []));
    expect(base.rises).not.toEqual([]);
    expect(dropsOf([base, island])).toEqual([['kept'], ['swallowed']]);
  });

  it('a holed roof swallows an island over its ring, and none over its hole', () => {
    const base = planStorey(fixtureByName('Courtyard'), 0);
    const overRidge = planBuilding('over', 1, 250, 300, buildFromRects([[400, 140, 600, 160]], []));
    const overHole = planBuilding('over', 1, 250, 300, buildFromRects([[400, 400, 600, 600]], []));
    expect(dropsOf([base, overRidge])).toEqual([['kept'], ['swallowed']]);
    expect(dropsOf([base, overHole])).toEqual([['kept'], ['kept']]);
  });

  it('a gable piece is read over its own island only: an island inside another\'s courtyard stands under its own roof', () => {
    // Island 0 is a ring round a courtyard, with W and E gables whose pieces, given no far wall, reach across the courtyard to island 1 standing in it.
    const rects = [...COURTYARD_RECTS, [450, 450, 550, 550]] as Rect[];
    const planned = planBuilding('notch', 0, 0, 250, buildFromRects(rects, [{x: 0, form: 'gable'}, {x: 1000, form: 'gable'}]));
    const base = {...planned, roof: {...planned.roof, pieces: planned.roof.pieces.map(p => ({...p, farDist: Infinity}))}};
    const island = planBuilding('notch', 1, 250, 500, buildFromRects([[460, 460, 540, 540]], []));
    expect(base.roof.pieces).not.toEqual([]);
    expect(keptRoofHeight(base, {x: 500, y: 500})).toBeLessThan(500);
    expect(dropsOf([base, island])).toEqual([['kept', 'kept'], ['kept']]);
  });

  it('a storey over a roof that is itself dropped is not swallowed by it (decision 12)', () => {
    // Storey 1's 60 degree roof stands over storey 2's island, and storey 0's roof does not; storey 1 is swallowed by storey 0, so it swallows nothing.
    const base = planBuilding('stack', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], [], 1));
    const middle = planBuilding('stack', 1, 250, 500, buildFromRects([[300, 300, 700, 700]], [], tanDeg(60)));
    const top = planBuilding('stack', 2, 500, 700, buildFromRects([[440, 440, 560, 560]], []));
    expect(dropsOf([base, middle, top])).toEqual([['kept'], ['swallowed'], ['kept']]);
    expect(dropsOf([top, middle, base])).toEqual([['kept'], ['swallowed'], ['kept']]);
  });

  it('the warning names each swallowed island', () => {
    expect(swallowedWarning([])).toBeNull();
    expect(swallowedWarning([{storey: 1, island: 0}])).toBe('island 0 of storey 1 lies under a lower storey\'s roof: it builds no roof');
    expect(swallowedWarning([{storey: 1, island: 0}, {storey: 2, island: 1}, {storey: 3, island: 0}]))
      .toBe('island 0 of storey 1, island 1 of storey 2 and island 0 of storey 3 lie under a lower storey\'s roof: they build no roof');
  });

  it('no stacked, split or beside fixture swallows an island', async () => {
    const [names, builds] = await rosterBuilds(['SwallowedTower']);
    builds.forEach((b, i) => expect(b.shell.report.swallowed, names[i]).toEqual([]));
  });
});

describe('decision 10: the kept roof as solved', () => {
  it('is the hip roof on a pyramid', () => {
    const plan = planStorey(covered('SwallowedTower'), 0);
    expect(keptRoofHeight(plan, {x: 500, y: 500})).toBeCloseTo(750, 6);
    expect(keptRoofHeight(plan, {x: 350, y: 350})).toBeCloseTo(600, 6);
  });

  it('is undefined off the roof', () => {
    const plan = planStorey(covered('SwallowedTower'), 0);
    expect(keptRoofHeight(plan, {x: -10, y: 500})).toBeUndefined();
    expect(keptRoofHeight(plan, {x: 500, y: 1010})).toBeUndefined();
  });

  it('is raised by the gable pieces', () => {
    // DefaultChalet gables its W and E walls: the S slope runs to them, so at (50, 300) it stands 300 tan 22.5 over the plate, where the hip stands 50 tan 22.5.
    const plan = planStorey(fixtureByName('DefaultChalet'), 0);
    expect(keptRoofHeight(plan, {x: 50, y: 300})).toBeCloseTo(250 + 300 * tanDeg(22.5), 6);
  });

  it('reads no island whose roof is dropped, covered or swallowed', () => {
    const plan = planStorey(covered('SwallowedTower'), 0);
    const at: Pt = {x: 500, y: 500};
    expect(keptRoofHeight({...plan, drops: ['covered']}, at)).toBeUndefined();
    expect(keptRoofHeight({...plan, drops: ['swallowed']}, at)).toBeUndefined();
  });
});

describe('test 37: the stack', () => {
  const names = ['StackedGableOneRing', 'StackedGableThreeRings', 'StackedGableOneUnderTwo'];

  it('builds identical face lists in three forms', async () => {
    const [one, three, under] = await Promise.all(names.map(n => build(covered(n))));
    expect(faceList(three)).toEqual(faceList(one));
    expect(faceList(under)).toEqual(faceList(one));
  });

  it.each(names)('%s: every end wall carries exactly one Gable identity, the top storey\'s', async name => {
    const b = await build(covered(name));
    for (const side of [-1, 1]) {
      const gables = b.shell.faces.filter(f => f.tag.kind === 'Gable' && Math.sign(f.normal[0]) === side && Math.abs(f.normal[0]) > 0.99);
      expect([...new Set(gables.map(f => `${f.tag.storey}|${f.tag.wall}`))]).toHaveLength(1);
      expect(gables.every(f => f.tag.storey === 2)).toBe(true);
    }
  });
});

describe('test 38: the split wing', () => {
  it('builds the same shell with the two-storey Ring whole and split in two', async () => {
    const [whole, split] = await Promise.all([build(covered('SplitWingOneRing')), build(covered('SplitWingStacked'))]);
    sameShell(whole, split);
  });
});

describe('test 39: TowerThroughPlate', () => {
  /** Plan points over Ring 0 outside the tower's plan, off every vertex and ridge. */
  const along = (start: number): number[] => Array.from({length: Math.ceil((2000 - start) / 97)}, (_, i) => start + 97 * i);
  const SAMPLES: Pt[] = along(13.7).flatMap(x => along(11.3).map(y => ({x, y}))).filter(({x, y}) => !(x > 1599 && x < 2201 && y > 1599 && y < 2201));

  const ring0Alone = (f: ShellFixture): ShellFixture => ({...f, name: `${f.name}Ring0Alone`, rings: [f.rings[0]]});

  it.each(TOWER_STOREY_COUNTS.filter(k => k !== 3))('k = %i: the top surface over Ring 0 outside the tower equals Ring 0 built alone, to 0.1 cm', async k => {
    const f = towerThroughPlate(k);
    const [full, alone] = await Promise.all([build(f), build(ring0Alone(f))]);
    const bad = SAMPLES.flatMap(p => {
      const a = topHeight(full.union.mesh, p), b = topHeight(alone.union.mesh, p);
      return a === undefined || b === undefined || Math.abs(a - b) > 0.1 ? [`(${p.x}, ${p.y}): ${a} against ${b}`] : [];
    });
    expect(bad).toEqual([]);
  }, 120_000);
});

describe('test 46: the swallowed tower', () => {
  it('names the tower\'s island in `swallowed` and builds no roof part for it', async () => {
    const b = await build(covered('SwallowedTower'));
    expect(b.shell.report.swallowed).toEqual([{storey: 1, island: 0}]);
    expect(b.union.parts.filter(p => p.storey === 1).map(p => p.kind)).toEqual(['wallPrism']);
    expect(b.shell.faces.filter(face => face.tag.storey === 1)).toEqual([]);
    expectCleanBuild(b);
  });
});

// ---- Unit U2: the cutter, the wedge's end and the stranded check ------------------------------------------------------

/** World height of a hip roof at 45 degrees over `[x0, y0, x1, y1]` at plan point `p`: `plate` and the distance to the nearest wall. */
const pyramidAt = (plate: number, [x0, y0, x1, y1]: Rect, {x, y}: Pt): number => plate + Math.min(x - x0, x1 - x, y - y0, y1 - y);

describe('decisions 22 to 24: which islands cut', () => {
  const cutIslands = (f: ShellFixture, n: number): PlanIsland[] => cutIslandsOver(wasm, planStorey(f, n), stackOfFixture(f, n));

  it('the cutter is inset more than the shell\'s tolerance', () => {
    expect(CUTTER_INSET_CM).toBe(1);
    expect(CUTTER_INSET_CM).toBeGreaterThan(SHELL_TOLERANCE_CM);
  });

  it('an island whose outline stands over a roof no higher than the stack cuts', () => {
    const f = covered('CutStrip');
    const cuts = cutIslands(f, 0);
    expect(cuts.map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    expect(cuts[0].loops).toHaveLength(1);
  });

  describe('the cutter\'s own outline (decision 23: every cut face lies inside the stack, BSA.F132)', () => {
    /** A 1000 cm square under a 45 degree hip (plate 250), under a one-storey island of `[e, e, 1000 - e, 1000 - e]` (plate 500): the roof stands 250 + e at the island's outline and 251 + e a centimetre inside. */
    const underIslandAt = (e: number): ShellFixture => shellFixture(`RimAt${e}`, [ring([0, 0, 1000, 1000], 0, 1, 45), ring([e, e, 1000 - e, 1000 - e], 1, 1, 45)]);

    it('an island the roof stands under at its outline and through a centimetre inside cuts', () => {
      expect(cutIslands(underIslandAt(240), 0).map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    });

    it('an island the roof stands under at its outline, but through a centimetre inside, cuts nothing: its rim would show a cut face above the storey over it', () => {
      // The roof stands 499.5 at the outline, under the 500 cm plate, and 500.5 at the cutter's outline.
      expect(cutIslands(underIslandAt(249.5), 0)).toEqual([]);
    });
  });

  it('an island too thin to inset is no cut island, though the roof stands under the stack at its outline (BSA.D404): it stays out of the cuts, so no cutter and no rim face is made for it', () => {
    const wideEnough = (w: number): ShellFixture => shellFixture(`Strip${w}`, [ring([0, 0, 1000, 1000], 0, 1, 45), ring([100, 100, 100 + w, 600], 1, 1, 45)]);
    // With an inset of 1 cm each side, a strip 3 cm wide keeps a cutter outline 1 cm wide, and one 1.5 cm wide keeps none.
    expect(cutIslands(wideEnough(3), 0).map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    expect(cutIslands(wideEnough(1.5), 0)).toEqual([]);
    const [ended] = withCutsAndEnds(wasm, [planStorey(wideEnough(1.5), 0), planStorey(wideEnough(1.5), 1)]);
    expect(ended.cuts).toEqual([]);
    expect(planCut(wasm, ended).cutters).toEqual([]);
  });

  it('an island the roof pokes above at its outline cuts nothing, all or nothing: the tower of the long block', () => {
    const f = covered('LongBlockTower');
    expect(cutIslands(f, 0)).toEqual([]);
  });

  it('an island that holds a well the roof pokes above at cuts nothing: the frame', () => {
    const f = covered('FrameOnPlate');
    expect(cutIslands(f, 0)).toEqual([]);
  });

  it('an island over no kept roof of storey n cuts nothing (decision 24): a storey beside the plate, not over it', () => {
    const f = shellFixture('BesideNotOver', [ring([0, 0, 500, 500], 0, 1, 45), ring([600, 0, 900, 500], 1, 1, 45)]);
    expect(cutIslands(f, 0)).toEqual([]);
  });

  it('a storey with nothing above it has no cut', () => {
    const f = covered('CutStrip');
    expect(cutIslands(f, 1)).toEqual([]);
  });
});

describe('decisions 17 to 19: where a wedge ends', () => {
  /** A 1000 x 600 roof at `deg` degrees (plate 250) gabled on its west wall: its wedge's planes are the hip roof's own from 300 cm in. */
  const gabledWest = (deg = 45): StoreyPlan => planBuilding('wedge', 0, 0, 250, buildFromRects([[0, 0, 1000, 600]], [{x: 0, form: 'gable'}], tanDeg(deg)));
  const bothEnds = planBuilding('ends', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], [{x: 0, form: 'gable'}, {x: 1000, form: 'gable'}]));
  /** A 10 degree gabled storey 0 under a flush storey 1: the wedge stands out nowhere. */
  const hiddenPair = (): [StoreyPlan, StoreyPlan] => [
    planBuilding('hidden', 0, 0, 250, buildFromRects([[0, 0, 1000, 600]], [{x: 0, form: 'gable'}], tanDeg(10))),
    planBuilding('hidden', 1, 250, 500, buildFromRects([[0, 0, 1000, 600]], [])),
  ];
  /** A 45 degree hip storey over `rect`, `height` cm tall: its floor, unless given, the top of the storeys below it, each 250 cm tall. */
  const storeyOver = (storey: number, rect: Rect, floor = storey * 250, height = 250): StoreyPlan =>
    planBuilding('host', storey, floor, floor + height, buildFromRects([rect], []));
  const whole: Rect = [0, 0, 1000, 600];
  /** The most a section's gap may be for it to lie inside its host (decision 19, BSA.D396). */
  const INSIDE = -SHELL_TOLERANCE_CM;

  it('a gable wedge whose far wall is a hip is never buried: past 300 cm its planes are the hip roof\'s own, so its section lies on the roof and not inside it (BSA.D396)', () => {
    const plan = gabledWest();
    const [piece] = plan.roof.pieces;
    expect(buryDepth(plan, piece, [])).toBeUndefined();
    expect(buryExcess(plan, piece, [], 100)).toBeCloseTo(200, 3);
    expect(buryExcess(plan, piece, [], 400)).toBeCloseTo(0, 6);
  });

  it('a grazing apex is no burial: the wedges of a square gabled W and E stand level with the hip roof at their ridge, and run to their far walls (BSA.D396)', () => {
    // Each wedge's apex stands 500 cm over the plate along y = 500; the hip roof stands min(d, 1000 - d) there, so the gap is |d - 500| at best and 0 at 500 cm.
    const [west, east] = bothEnds.roof.pieces;
    for (const piece of [west, east]) {
      expect(buryDepth(bothEnds, piece, [])).toBeUndefined();
      expect(buryExcess(bothEnds, piece, [], 500)).toBeCloseTo(0, 6);
      expect(buryExcess(bothEnds, piece, [], 499)).toBeGreaterThan(INSIDE);
    }
  });

  it('a wedge that stands out to its reach is never buried: the wedge of the hip roof cut off 100 cm in', () => {
    const plan = gabledWest();
    const [piece] = plan.roof.pieces;
    expect(buryDepth(plan, {...piece, farDist: 100}, [])).toBeUndefined();
  });

  it('a wedge whose start lies inside the storey above has not stood out, so it runs on until it has stood out and is buried, and ends a tolerance inside the step that buries it (BSA.D391, BSA.D396)', () => {
    const lower = gabledWest(30);
    const [piece] = lower.roof.pieces;
    const hiding = storeyOver(1, [0, 0, 200, 600]);
    const burying = planBuilding('host', 1, 250, 500, buildFromRects([[0, 0, 200, 600], [300, 0, 400, 600]], []));
    expect(buryDepth(lower, piece, [hiding])).toBeUndefined();
    expect(buryDepth(lower, piece, [])).toBeUndefined();
    expect(buryDepth(lower, piece, [burying])).toBeCloseTo(300 + SHELL_TOLERANCE_CM, 6);
  });

  it('a wedge that stands out, is buried by a storey above for a stretch and would stand out again past it, ends a tolerance inside the step where it is first buried (BSA.D391, BSA.D396)', () => {
    const lower = gabledWest(30);
    const [piece] = lower.roof.pieces;
    const slab = storeyOver(1, [100, 0, 200, 600]);
    const depth = buryDepth(lower, piece, [slab]);
    expect(depth).toBeCloseTo(100 + SHELL_TOLERANCE_CM, 6);
    if (depth === undefined) throw new Error('the wedge is never buried');
    expect(buryExcess(lower, piece, [slab], depth)).toBeLessThanOrEqual(INSIDE);
    expect(buryExcess(lower, piece, [slab], 150)).toBeLessThanOrEqual(INSIDE);
    expect(buryExcess(lower, piece, [slab], 99)).toBeGreaterThan(INSIDE);
    expect(buryExcess(lower, piece, [slab], 250)).toBeGreaterThan(INSIDE);
  });

  it('a wedge buried at a step that is narrower than the clearance ends where the step is, not past it', () => {
    const lower = gabledWest(30);
    const [piece] = lower.roof.pieces;
    const sliver = storeyOver(1, [100, 0, 100 + SHELL_TOLERANCE_CM / 2, 600]);
    expect(buryDepth(lower, piece, [sliver])).toBeCloseTo(100, 6);
  });

  it('a wedge buried a hair past a step, where the gap after the step is just above the clearance, still ends a tolerance inside the run it begins (BSA.D404)', () => {
    const lower = gabledWest(30);
    const [piece] = lower.roof.pieces;
    // The wedge's apex stands 300 tan 30 over its plate. The storey above is 100 cm wide at x = 100 to 200 with its plate 0.003 cm over that apex, so
    // its roof, 1 cm higher per cm in, buries the section from 0.007 cm in: the run's root is 0.007 cm past the step, not at it.
    const apex = 250 + 300 * tanDeg(30);
    const over = 0.003;
    const slab = storeyOver(1, [100, 0, 200, 600], 250, apex + over - 250);
    expect(buryDepth(lower, piece, [slab])).toBeCloseTo(100 + (-INSIDE - over) + SHELL_TOLERANCE_CM, 4);
  });

  it('a wedge wholly inside the storey above stands out nowhere: it ends at depth 0, builds no part, its roof cut away under that storey', () => {
    const [lower, upper] = hiddenPair();
    const [piece] = lower.roof.pieces;
    expect(buryDepth(lower, piece, [upper])).toBe(0);
    const [ended] = withCutsAndEnds(wasm, [lower, upper]);
    expect(ended.roof.pieces.map(p => p.farDist)).toEqual([0]);
    expect(ended.cuts.map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    const parts = buildStoreyParts(makePartContext(wasm, makeShellTags()), ended);
    expect(parts.map(p => p.kind)).toEqual(['wallPrism', 'hip']);
  });

  it('ends the wedges of every plan top down and leaves the plans it is given as they were', () => {
    const plan = gabledWest(30);
    const slab = storeyOver(1, [100, 0, 200, 600]);
    const [ended, top] = withCutsAndEnds(wasm, [plan, slab]);
    expect(ended.roof.pieces[0].farDist).toBeCloseTo(100 + SHELL_TOLERANCE_CM, 6);
    expect(plan.roof.pieces[0].farDist).toBe(1000);
    expect(top).toEqual(slab);
  });

  it('keeps the raw parts, their faceIDs and their tags in issue order through unionPlans: a wedge ended at a step and a hip solid the storey above cuts leave no faceID that no part carries', () => {
    const {parts, tags} = unionPlans(wasm, 'order', [gabledWest(30), storeyOver(1, [100, 0, 200, 600])]);
    expect(parts.map(p => p.name.replace(/ \(.*\)$/, ''))).toEqual([
      'wedge storey 0 wall prism island 0', 'wedge storey 0 hip solid island 0', 'wedge storey 0 gable piece 0', 'host storey 1 wall prism island 0', 'host storey 1 hip solid island 0',
    ]);
    const carried = parts.map(p => [...new Set(p.soup.faceIDs)].sort((a, b) => a - b));
    carried.forEach((ids, k) => ids.forEach(id => expect(tags.table[id].part, `faceID ${id}`).toBe(k)));
    carried.slice(1).forEach((ids, k) => expect(ids[0], `part ${k + 1}`).toBeGreaterThan(carried[k][carried[k].length - 1]));
    expect(carried.flat()).toHaveLength(tags.table.length);
    // The cutter's bottom, the one plane facing straight up at 1 cm over the plate, lands on the cut hip solid.
    expect(parts[1].soup.faceIDs.some(id => tags.planes[id].n[2] === 1 && tags.planes[id].d === 250 + CUTTER_INSET_CM)).toBe(true);
  });

  describe('the host (decision 18)', () => {
    const steep = gabledWest(60);
    const [steepPiece] = steep.roof.pieces;
    /** The steep wedge's top over its ridge, above its plate. */
    const ridge = 300 * tanDeg(60);

    it('a storey over a missing storey is no part of the host: a flat wedge is not buried against its own roof, and is against the stack where nothing is missing', () => {
      const lower = gabledWest(30);
      const [piece] = lower.roof.pieces;
      expect(buryDepth(lower, piece, [storeyOver(2, whole)])).toBeUndefined();
      expect(buryDepth(lower, piece, [storeyOver(1, whole), storeyOver(2, whole)])).toBe(0);
    });

    it('a host of two storeys: each storey that stands unbroken over the wedge\'s plate buries it sooner, a tolerance inside its ridge', () => {
      expect(buryDepth(steep, steepPiece, [])).toBeUndefined();
      expect(buryDepth(steep, steepPiece, [storeyOver(1, whole)])).toBeCloseTo(ridge - 250 + SHELL_TOLERANCE_CM, 4);
      expect(buryDepth(steep, steepPiece, [storeyOver(1, whole), storeyOver(2, whole)])).toBeCloseTo(ridge - 500 + SHELL_TOLERANCE_CM, 4);
    });

    it('a storey above joins the host through the roof of the storey below it where that roof reaches its floor, and not where a cut removed that roof', () => {
      const s1 = storeyOver(1, whole);
      const s2 = storeyOver(2, whole, 600);
      const cut = {...s1, cuts: [{storey: 2, island: 0, loops: compLoops(s2.building.comps[0])}]};
      // The join is a step at 600 - 500 - tolerance cm in, and the wedge ends a tolerance past it.
      expect(buryDepth(steep, steepPiece, [s1, s2])).toBeCloseTo(600 - 500, 4);
      // Without the lower roof the wedge's flanks stand on the hip roof's own planes, and the wedge is buried only where its far plane sinks under the lower storey's prism (500) by the clearance.
      // That depth is an event of the search (where the far plane crosses the clearance under the prism's top), so the run begins at an event and the wedge ends a tolerance past it (BSA.D404).
      expect(buryDepth(steep, steepPiece, [cut, s2])).toBeCloseTo(1000 - (500 - 250 - SHELL_TOLERANCE_CM) / tanDeg(60) + SHELL_TOLERANCE_CM, 4);
    });
  });

  describe('the event set (BSA.D394)', () => {
    const plan = gabledWest(30);
    const [piece] = plan.roof.pieces;
    const reach = pieceFar(plan.building, piece);
    /** A storey over everything past 320 cm: the wedge is inside it from there, and the hip roof's ridge ends at 300 cm, so a reading across both is not on a line. */
    const past = hostOf(plan, piece, [storeyOver(1, [320, 0, 1000, 600])]);

    it('reads only what stands over the wedge\'s rectangle: an L-shaped storey whose bounding box meets it and whose plan does not adds no level and no event', () => {
      const lShaped = planBuilding('L', 1, 250, 500, buildFromRects([[0, 700, 1500, 1000], [1200, 0, 1500, 700]], []));
      const alone = hostOf(plan, piece, []);
      const beside = hostOf(plan, piece, [lShaped]);
      expect(beside.levels).toHaveLength(1);
      expect(eventDepths(beside, reach)).toEqual(eventDepths(alone, reach));
    });

    it('halves an interval whose readings are not on a line, and finds the run inside the host to the end of the interval', () => {
      const runs = insideWithin(past, 300, 340);
      expect(runs).toHaveLength(1);
      expect(runs[0].lo).toBeCloseTo(320, 6);
      expect(runs[0].hi).toBe(340);
    });

    it('halves an interval whose kink lies between the readings at an eighth and a quarter of the way across, where the quarter points and the middle read one line (BSA.D416)', () => {
      const runs = insideWithin(past, 300, 400);
      expect(runs).toHaveLength(1);
      expect(runs[0].lo).toBeCloseTo(320, 6);
      expect(runs[0].hi).toBe(400);
    });

    it('reads an interval no wider than a micron once, at its middle', () => {
      expect(insideWithin(past, 330, 330 + 5e-7)).toEqual([{lo: 330, hi: 330 + 5e-7}]);
      expect(insideWithin(past, 100, 100 + 5e-7)).toEqual([]);
    });
  });
});

describe('decision 23: the cutter', () => {
  const plan = planBuilding('cutter', 0, 0, 250, buildFromRects([[0, 0, 1000, 600]], []));
  const cutterOf = (loops: Pt[][]): Pt[][][] => {
    const island: PlanIsland = {storey: 1, island: 0, loops};
    return planCut(wasm, {...plan, cuts: [island]}).cutters;
  };
  const square = (x0: number, y0: number, x1: number, y1: number): Pt[] => [{x: x0, y: y0}, {x: x1, y: y0}, {x: x1, y: y1}, {x: x0, y: y1}];

  it('insets an island with a hole by the cutter inset: the outer loop counter-clockwise, the hole clockwise', () => {
    const hole = square(30, 30, 70, 70).reverse();
    const [loops] = cutterOf([square(0, 0, 100, 100), hole]);
    expect(loops.map(l => polyArea(l)).sort((p, q) => q - p)).toEqual([expect.closeTo(98 ** 2, 3), expect.closeTo(-(42 ** 2), 3)]);
  });

  it('an inset that pinches an island in two makes two cutters\' loops', () => {
    // Two 50 cm squares joined by a neck 1.5 cm wide, which an inset of 1 cm on each side removes.
    const dumbbell: Pt[] = [
      {x: 0, y: 0}, {x: 50, y: 0}, {x: 50, y: 24.25}, {x: 100, y: 24.25}, {x: 100, y: 0}, {x: 150, y: 0},
      {x: 150, y: 50}, {x: 100, y: 50}, {x: 100, y: 25.75}, {x: 50, y: 25.75}, {x: 50, y: 50}, {x: 0, y: 50},
    ];
    const [loops] = cutterOf([dumbbell]);
    expect(loops).toHaveLength(2);
    for (const loop of loops) expect(polyArea(loop)).toBeCloseTo(48 ** 2, 3);
  });

  describe('the zones an upper island\'s walls cover on a gable piece\'s planes (`coveredZones`, BSA.D416)', () => {
    const cutBy = (...islands: Pt[][][]): StoreyPlan => ({...plan, upper: islands.map((loops, island): PlanIsland => ({storey: 1, island, loops}))});
    const wall = (lo: number, hi: number) => [{wall: -1, lo, hi, internal: true}];

    it('is Internal over the span of the wall the plane carries, and only there, measured along the plane\'s line', () => {
      const island = cutBy([square(100, 100, 400, 300)]);
      expect(coveredZones(island, {n: [0, -1, 0], d: -100}, 0)).toEqual(wall(100, 400));
      expect(coveredZones(island, {n: [1, 0, 0], d: 400}, 1)).toEqual(wall(100, 300));
    });

    it('matches a plane only where it faces the way the wall does, and stands where the wall does', () => {
      const island = cutBy([square(100, 100, 400, 300)]);
      expect(coveredZones(island, {n: [0, 1, 0], d: 100}, 0)).toEqual([]);
      expect(coveredZones(island, {n: [0, -1, 0], d: -101}, 0)).toEqual([]);
    });

    it('matches the wall of a hole, which faces into the hole', () => {
      const island = cutBy([square(0, 0, 1000, 600), square(300, 200, 700, 400).reverse()]);
      expect(coveredZones(island, {n: [0, -1, 0], d: -400}, 0)).toEqual(wall(300, 700));
      expect(coveredZones(island, {n: [0, 1, 0], d: 400}, 0)).toEqual([]);
      expect(coveredZones(island, {n: [0, 1, 0], d: 600}, 0)).toEqual(wall(0, 1000));
    });

    it('lists the walls of every upper island on the plane, and none where no storey stands above', () => {
      const two = cutBy([square(100, 100, 400, 300)], [square(600, 100, 900, 300)]);
      expect(coveredZones(two, {n: [0, -1, 0], d: -100}, 0)).toEqual([...wall(100, 400), ...wall(600, 900)]);
      expect(coveredZones(plan, {n: [0, -1, 0], d: -100}, 0)).toEqual([]);
    });
  });

  it('cuts a gable piece, leaving it closed and showing no Internal face: a gabled wing under a storey that covers part of its band', async () => {
    // The upper storey's prism covers the section over y = 200 to 400 only, so the wedge is never buried (its flanks stand on the hip roof outside it) and runs its whole 1000 cm; the cutter subtracts from the piece over x = 101 to 399, y = 201 to 399.
    const f = shellFixture('CutGable', [ring([0, 0, 1000, 600], 0, 1, 30, {W: {form: 'gable'}}), ring([100, 200, 400, 400], 1, 1, 45)]);
    const [ended] = withCutsAndEnds(wasm, [planStorey(f, 0), planStorey(f, 1)]);
    expect(ended.cuts.map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    expect(ended.roof.pieces[0].farDist).toBe(1000);
    const ctx = makePartContext(wasm, makeShellTags());
    const gable = buildStoreyParts(ctx, ended).find(p => p.kind === 'gable');
    if (!gable) throw new Error('the cut left no gable part');
    expect(gable.soup.faceIDs.some(id => ctx.tags.table[id].kind === 'Internal')).toBe(true);
    const b = await build(f);
    expect(b.union.parts.filter(p => p.storey === 0 && p.kind === 'gable')).toHaveLength(1);
    expectCleanBuild(b);
    expect(b.shell.report.stranded).toEqual([]);
  });
});

describe('test 43: the strip', () => {
  const f = covered('CutStrip');
  const storey1: Rect = [50, 0, 1000, 1000];
  /** Storey 1's roof: its 500 cm plate and the 22.5 degree hip over its plan. */
  const at22 = (p: Pt): number => 500 + tanDeg(22.5) * pyramidAt(0, storey1, p);

  it('storey 1\'s island cuts, and no part of storey 0\'s roof stands above storey 1\'s roof', async () => {
    const b = await build(f);
    const samples: Pt[] = [{x: 500, y: 500}, {x: 300, y: 700}, {x: 800, y: 200}, {x: 100, y: 450}, {x: 600, y: 900}];
    for (const p of samples) expect(topHeight(b.union.mesh, p), `(${p.x}, ${p.y})`).toBeCloseTo(at22(p), 1);
    expect(b.union.plans[0].cuts.map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    expectCleanBuild(b);
  });
});

describe('test 44: the long block', () => {
  const f = covered('LongBlockTower');

  it('the tower cuts nothing, and the lower ridge sinks into its slopes at x = 950 and x = 1050', async () => {
    const b = await build(f);
    expect(b.union.plans[0].cuts).toEqual([]);
    expectCleanBuild(b);
    // The lower ridge stands 250 + 500 = 750 along y = 500; the tower's pyramid stands 500 + min distance to its walls.
    const top = (x: number): number | undefined => topHeight(b.union.mesh, {x, y: 500});
    expect(top(900)).toBeCloseTo(750, 1);
    expect(top(950)).toBeCloseTo(750, 1);
    expect(top(1000)).toBeCloseTo(800, 1);
    expect(top(1050)).toBeCloseTo(750, 1);
    expect(top(1100)).toBeCloseTo(750, 1);
  });
});

describe('BSA.D416: a gable kept under the flush wall of an island that cuts nothing', () => {
  /** Storey 0 `[0, 0, 2000, 1000]` at 45 with a gable run over x 600 to 1000 on its S side; storey 1's tower, flush on y = 0, stands over x 700 to 900. The ridge, 750, is above the stack, 500, so the tower cuts nothing. */
  const tower = shellFixture('FlushTowerOverGable', [
    ring([0, 0, 2000, 1000], 0, 1, 45, {S: {form: 'hip', runs: [{from: 600, to: 1000, form: 'gable', deg: 45}]}}),
    ring([700, 0, 900, 800], 1, 1, 45),
  ]);

  it('is read as an upper island though it cuts nothing, so the gable face under its wall never contests the wall (prediction 54)', async () => {
    const b = await build(tower);
    expect(b.union.plans[0].cuts).toEqual([]);
    expect(b.union.plans[0].upper.map(c => [c.storey, c.island])).toEqual([[1, 0]]);
    expectCleanBuild(b);
  });
});

describe('test 45: the frame', () => {
  const f = covered('FrameOnPlate');

  it('storey 0 keeps its roof, and the well shows its four 45 degree faces', async () => {
    const b = await build(f);
    expect(b.union.plans[0].cuts).toEqual([]);
    expectCleanBuild(b);
    const well: Pt[] = [{x: 400, y: 500}, {x: 600, y: 500}, {x: 500, y: 400}, {x: 500, y: 600}];
    for (const p of well) expect(topHeight(b.union.mesh, p), `(${p.x}, ${p.y})`).toBeCloseTo(pyramidAt(250, [0, 0, 1000, 1000], p), 1);
    const slopes = b.shell.faces.filter(face => face.tag.kind === 'Roof' && face.tag.storey === 0 && Math.abs(Math.abs(face.normal[2]) - Math.SQRT1_2) < 1e-6);
    expect(new Set(slopes.map(face => face.normal.map(v => v.toFixed(4)).join(','))).size).toBe(4);
  });
});

describe('decision 25: the stranded warning', () => {
  it('names each stranded piece by its storey', () => {
    expect(strandedWarning([])).toBeNull();
    expect(strandedWarning([{storey: 1}])).toBe('a piece of storey 1\'s roof is cut off above an upper storey: it touches no plate');
    expect(strandedWarning([{storey: 0}, {storey: 0}, {storey: 2}]))
      .toBe('a piece of storey 0\'s roof, a piece of storey 0\'s roof and a piece of storey 2\'s roof are cut off above an upper storey: they touch no plate');
  });

  /** A box as a closed raw part: its 12 triangles wound outward. */
  function boxPart(id: number, storey: number, kind: PartKind, [x0, y0, z0, x1, y1, z1]: Rect3): RawPart {
    const positions = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
    const quads = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    const tris = quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
    const raw = {positions, tris, faceIDs: Array.from({length: tris.length / 3}, () => 0)};
    const {soup, stats} = weldAndSnap(raw, SHELL_TOLERANCE_CM);
    return {id, name: `box ${id}`, storey, kind, soup, weld: stats};
  }
  const lowerPlan = [planBuilding('stranded', 0, 0, 250, buildFromRects([[0, 0, 300, 100]], []))];

  it('names a piece of storey n\'s roof that the storey above cuts off from its plate', () => {
    const roof = boxPart(0, 0, 'hip', [0, 0, 250, 300, 100, 450]);
    const wall = boxPart(1, 1, 'wallPrism', [0, 0, 250, 300, 100, 350]);
    expect(strandedPieces(wasm, lowerPlan, [roof, wall])).toEqual([{storey: 0}]);
  });

  it('names each of two pieces cut off', () => {
    const roofs = [boxPart(0, 0, 'hip', [0, 0, 250, 100, 100, 450]), boxPart(1, 0, 'gable', [200, 0, 250, 300, 100, 450])];
    const wall = boxPart(2, 1, 'wallPrism', [0, 0, 250, 300, 100, 350]);
    expect(strandedPieces(wasm, lowerPlan, [...roofs, wall])).toEqual([{storey: 0}, {storey: 0}]);
  });

  it('names no piece that still reaches its plate, nor a roof with nothing above it', () => {
    const roof = boxPart(0, 0, 'hip', [0, 0, 250, 300, 100, 450]);
    const wall = boxPart(1, 1, 'wallPrism', [0, 0, 250, 150, 100, 450]);
    expect(strandedPieces(wasm, lowerPlan, [roof, wall])).toEqual([]);
    expect(strandedPieces(wasm, lowerPlan, [roof])).toEqual([]);
  });

  it('no fixture of the covered-storey roster strands a piece', async () => {
    const [names, builds] = await rosterBuilds();
    builds.forEach((b, i) => expect(b.shell.report.stranded, names[i]).toEqual([]));
  });
});
