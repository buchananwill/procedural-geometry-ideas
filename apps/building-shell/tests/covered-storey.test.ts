// Covered-storey roofs, unit U1 (`building-shell-covered-storey-roofs-decisions.md`): the plate outline and the drops.
// Decisions 1 to 16 and 20, `ShellReport.swallowed`, and tests 37, 38, 39 (without its cricket clauses), the first clause
// of 42, and 46.
import {describe, expect, it} from 'vitest';
import {coverClip, keptRoofHeight, plateRings, wallTopCover, withDrops} from '../src/cover.ts';
import {
  COVERED_STOREY_FIXTURES, TOWER_STOREY_COUNTS, ShellFixture, fixtureByName, storeyRings, towerThroughPlate,
} from '../src/fixture.ts';
import {RISE_CAP_NAMES} from '../src/rise.ts';
import {GableRise, claimedBands} from '../src/ring-forms.ts';
import {Pt, Wall, buildFromRects} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import {swallowedWarning} from '../src/shell.ts';
import {StoreyPlan, planBuilding, planStorey} from '../src/storey.ts';
import {memoBuilds} from './test-builds.ts';
import {topHeight} from './top-surface.ts';

const build = memoBuilds();

const covered = (name: string): ShellFixture => {
  const f = COVERED_STOREY_FIXTURES.find(x => x.name === name);
  if (!f) throw new Error(`no covered-storey fixture ${name}`);
  return f;
};

/** The wall of a plan's roof Building on `axis = at` whose inward normal has the sign `inward`. */
function wallOn(plan: StoreyPlan, axis: 'x' | 'y', at: number, inward: -1 | 1): Wall {
  const w = plan.building.walls.find(o => (axis === 'y'
    ? o.a.y === at && o.b.y === at && Math.sign(o.n.y) === inward
    : o.a.x === at && o.b.x === at && Math.sign(o.n.x) === inward));
  if (!w) throw new Error(`no wall on ${axis} = ${at} facing ${inward}`);
  return w;
}

/** A shell's faces by kind, storey, wall, plane id, plane and area (0.1 cm²), without ids, sources or parts. */
const faceList = (b: ShellBuild): string[] => b.shell.faces.map(f =>
  [f.tag.kind, f.tag.storey, f.tag.wall, f.tag.plane, f.normal.map(v => v.toFixed(5)).join(','), f.offset.toFixed(3), f.area.toFixed(1)].join('|')).sort();

/** A shell's Edges by kind and ends (0.01 cm), each end pair in order. */
const edgeList = (b: ShellBuild): string[] => b.shell.edges.map(e => {
  const ends = [e.a, e.b].map(p => p.map(v => v.toFixed(2)).join(',')).sort();
  return `${e.kind}|${ends.join('>')}`;
}).sort();

const sameShell = (a: ShellBuild, b: ShellBuild): void => {
  expect(faceList(a)).toEqual(faceList(b));
  expect(edgeList(a)).toEqual(edgeList(b));
  expect(a.shell.cells.length).toBe(b.shell.cells.length);
  expect(a.shell.report).toEqual(b.shell.report);
};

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

  it('a top storey is solved over every Ring standing on it (decision 8)', () => {
    const f = towerThroughPlate(4);
    expect(plateRings(f, 3).map(r => r.index)).toEqual(storeyRings(f, 3).map(r => r.index));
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
  const south = (f: ShellFixture): GableRise[] => coverClip(f, 0)({axis: 'y', at: 0, n: '+y'}, band(f));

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
    expect(coverClip(f, 0)({axis: 'x', at: 0, n: '+x'}, w)).toEqual(w);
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
    expect(coverClip(f, 0)(line, wide).map(r => [r.lo, r.hi])).toEqual([[0, 1000]]);
  });
});

describe('decision 20: the wall-top cap is deleted', () => {
  it('names the floor cap and the maxHeight cap only', () => {
    expect([...RISE_CAP_NAMES]).toEqual(['maxHeight', 'floor']);
  });
});

describe('decisions 9 to 12: islands that build no roof', () => {
  it('an island storey n + 1\'s plan wholly holds is covered; one it holds in part is kept', () => {
    const small = planBuilding('covered', 0, 0, 250, buildFromRects([[0, 0, 400, 400]], []));
    const whole = planBuilding('covered', 1, 250, 500, buildFromRects([[0, 0, 500, 500]], []));
    const half = planBuilding('covered', 1, 250, 500, buildFromRects([[0, 0, 200, 400]], []));
    expect(withDrops([small, whole]).map(p => p.drops)).toEqual([['covered'], ['kept']]);
    expect(withDrops([small, half]).map(p => p.drops)).toEqual([['kept'], ['kept']]);
  });

  it('decides the drops without changing the plans it is given', () => {
    const small = planBuilding('covered', 0, 0, 250, buildFromRects([[0, 0, 400, 400]], []));
    const whole = planBuilding('covered', 1, 250, 500, buildFromRects([[0, 0, 500, 500]], []));
    const [decided] = withDrops([small, whole]);
    expect(decided).not.toBe(small);
    expect(small.drops).toEqual(['kept']);
  });

  it('a plate under a frame of Rings with an open well keeps its roof, whatever the wall tops', () => {
    const base = planBuilding('frame', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], []));
    const frame = planBuilding('frame', 1, 250, 500, buildFromRects([[0, 0, 1000, 300], [0, 700, 1000, 1000], [0, 300, 300, 700], [700, 300, 1000, 700]], []));
    expect(withDrops([base, frame]).map(p => p.drops)).toEqual([['kept'], ['kept']]);
  });

  it('a tower wholly under the storey below\'s roof is swallowed, and builds no roof part', async () => {
    const f = covered('SwallowedTower');
    expect(withDrops([0, 1].map(n => planStorey(f, n))).map(p => p.drops)).toEqual([['kept'], ['swallowed']]);
    const b = await build(f);
    expect(b.shell.report.swallowed).toEqual([{storey: 1, island: 0}]);
    expect(b.union.parts.filter(p => p.storey === 1).map(p => p.kind)).toEqual(['wallPrism']);
    expect(b.shell.faces.filter(face => face.tag.storey === 1)).toEqual([]);
    expect(b.union.closed).toBe(true);
    expect(b.shell.report.survivingInternal).toBe(0);
  });

  it('a tower the lower roof stands level with, or under, is kept', () => {
    // The pyramid of storey 0 stands 250 + 350 = 600 cm over the tower's corners, level with a plate at 600 and under one above it.
    const base = planBuilding('level', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], [], 1));
    const tower = (plate: number): StoreyPlan => planBuilding('level', 1, plate - 250, plate, buildFromRects([[350, 350, 650, 650]], []));
    expect(withDrops([base, tower(500)]).map(p => p.drops)).toEqual([['kept'], ['swallowed']]);
    expect(withDrops([base, tower(600)]).map(p => p.drops)).toEqual([['kept'], ['kept']]);
    expect(withDrops([base, tower(700)]).map(p => p.drops)).toEqual([['kept'], ['kept']]);
  });

  it('a swallowed lower roof swallows nothing: the roof it would stand under is dropped', () => {
    const swallowed = {...planBuilding('dropped', 0, 0, 250, buildFromRects([[0, 0, 1000, 1000]], [], 1)), drops: ['swallowed' as const]};
    expect(keptRoofHeight(swallowed, {x: 500, y: 500})).toBeUndefined();
  });

  it('the warning names each swallowed island', () => {
    expect(swallowedWarning([])).toBeNull();
    expect(swallowedWarning([{storey: 1, island: 0}])).toBe('island 0 of storey 1 lies under a lower storey\'s roof: it builds no roof');
    expect(swallowedWarning([{storey: 1, island: 0}, {storey: 2, island: 1}, {storey: 3, island: 0}]))
      .toBe('island 0 of storey 1, island 1 of storey 2 and island 0 of storey 3 lie under a lower storey\'s roof: they build no roof');
  });

  it('no stacked or split fixture swallows an island', async () => {
    for (const name of ['StackedGableOneRing', 'StackedGableThreeRings', 'StackedGableOneUnderTwo', 'SplitWingOneRing', 'SplitWingStacked', 'FrontBlock']) {
      expect((await build(covered(name))).shell.report.swallowed, name).toEqual([]);
    }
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
    expect(keptRoofHeight(plan, {x: 50, y: 300})).toBeCloseTo(250 + 300 * Math.tan((22.5 * Math.PI) / 180), 6);
  });

  it('reads no island whose roof is dropped', () => {
    const plan = planStorey(covered('SwallowedTower'), 0);
    const at: Pt = {x: 500, y: 500};
    expect(keptRoofHeight({...plan, drops: ['covered']}, at)).toBeUndefined();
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
      expect([...new Set(gables.map(f => `${f.tag.storey}|${f.tag.wall}`))].map(k => k.split('|')[0])).toEqual(['2']);
    }
  });
});

describe('test 38: the split wing', () => {
  it('builds the same shell with the two-storey Ring whole and split in two', async () => {
    sameShell(await build(covered('SplitWingOneRing')), await build(covered('SplitWingStacked')));
  });
});

describe('test 39: TowerThroughPlate', () => {
  /** Plan points over Ring 0 outside the tower's plan, off every vertex and ridge. */
  const SAMPLES: [number, number][] = [];
  for (let x = 13.7; x < 2000; x += 97) for (let y = 11.3; y < 2000; y += 97) if (!(x > 1599 && x < 2201 && y > 1599 && y < 2201)) SAMPLES.push([x, y]);

  const ring0Alone = (f: ShellFixture): ShellFixture => ({...f, name: `${f.name}Ring0Alone`, rings: [f.rings[0]]});

  it('k = 3: the tower and Ring 0 end on storey 2 and share its one solve', () => {
    const f = towerThroughPlate(3);
    expect(plateRings(f, 2).map(r => r.index)).toEqual([0, 2]);
    expect(planStorey(f, 2).building.comps).toHaveLength(1);
  });

  it.each(TOWER_STOREY_COUNTS.filter(k => k !== 3))('k = %i: the top surface over Ring 0 outside the tower equals Ring 0 built alone, to 0.1 cm', async k => {
    const f = towerThroughPlate(k);
    const [full, alone] = await Promise.all([build(f), build(ring0Alone(f))]);
    const bad = SAMPLES.flatMap(([x, y]) => {
      const a = topHeight(full.union.mesh, x, y), b = topHeight(alone.union.mesh, x, y);
      return a === undefined || b === undefined || Math.abs(a - b) > 0.1 ? [`(${x}, ${y}): ${a} against ${b}`] : [];
    });
    expect(bad).toEqual([]);
  }, 120_000);
});

describe('test 46: the swallowed tower', () => {
  it('names the tower\'s island in `swallowed` and builds no roof part for it', async () => {
    const b = await build(covered('SwallowedTower'));
    expect(b.shell.report.swallowed).toEqual([{storey: 1, island: 0}]);
    expect(b.union.plans.map(p => p.drops)).toEqual([['kept'], ['swallowed']]);
  });
});
