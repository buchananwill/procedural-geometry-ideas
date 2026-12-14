// Covered-storey roofs, unit U4 (`building-shell-covered-storey-roofs-decisions.md`): locality, decisions 60 to 65 as invariants over the golden set, the covered-storey roster and
// `TowerThroughPlate` at every storey count, and decision 66's perturbation test on `TowerThroughPlate` at k = 4.
// A violation is a red test, never a pin (BSA.D266); a red inside a class the cricket-residuals note rules names its class in its comment.
import {describe, expect, it} from 'vitest';
import {plateRings} from '../src/cover.ts';
import {FixtureRing, ShellFixture, storeysOf, towerThroughPlate} from '../src/fixture.ts';
import type {RingSides} from '../src/fixture.ts';
import {insideIsland} from '../src/plan-region.ts';
import type {BBox, Pt} from '../src/roof/model.ts';
import {boxesContact, cricketCauses, cricketLocality, cricketViolations, detachedRoofFaces, featureLocality, isContact} from './covered-locality.ts';
import {LOCALITY_ROSTER, boxOfRect, cases, centreOf, covered} from './covered-roofs.ts';
import {cricketBoxes, inBox, plantedFace, planOf, withFace} from './shell-queries.ts';
import {found, memoBuilds} from './test-builds.ts';
import {sampleAxis, topSurfaceDifferences} from './top-surface.ts';

const build = memoBuilds();

describe('decisions 60 to 62: no Ring\'s storey count, pitch or gable or hip setting creates a non-local feature', () => {
  // A feature is a Roof or Gable face of a storey's roof parts, or a cricket. Its cause is the Ring whose side generates its plane (a cricket's: the Rings whose sides
  // generate its trough's two faces), and it is local where it stands over the plate island of its cause or touches its cause's wall in plan. A Roof face also stands over an
  // island that a wall generating it belongs to (decision 64). Red under class 9's root of the cricket-residuals note (BSA.D458): `GapAligned1`'s four Roof faces span its two Rings, which stand 0.001 cm apart and fuse in the union.
  it.each(cases(LOCALITY_ROSTER))('%s: every roof face has a cause among the plate Rings of its storey and is local to it', async (_name, f) => {
    expect(featureLocality(f, await build(f))).toEqual([]);
  });

  it.each(cases(LOCALITY_ROSTER))('%s: every cricket has a cause and stands over it or against it', async (_name, f) => {
    expect(cricketLocality(f, await build(f))).toEqual([]);
  });
});

describe('decision 63: plate Rings that share one plate island are one cause', () => {
  it('TowerThroughPlate at k = 3: Ring 0 and the tower both end on storey 2 and share its island, so the tower\'s slopes over Ring 0 are local', async () => {
    const f = towerThroughPlate(3);
    const b = await build(f);
    const rings = plateRings(f, 2);
    expect(rings.map(r => r.index)).toEqual([0, 2]);
    const {comps} = planOf(b, 2).building;
    expect(comps).toHaveLength(1);
    expect(rings.every(r => insideIsland(comps[0], centreOf(r.ring.rect)))).toBe(true);
    expect(featureLocality(f, b)).toEqual([]);
  });

  it.each(cases(LOCALITY_ROSTER))('%s: every plate Ring of every storey lies in one island of that storey\'s roof Building', async (_name, f) => {
    const b = await build(f);
    for (const n of storeysOf(f)) {
      const {comps} = planOf(b, n).building;
      const homes = plateRings(f, n).map(r => comps.filter(comp => insideIsland(comp, centreOf(r.ring.rect), true)).length);
      expect(homes.every(h => h === 1)).toBe(true);
    }
  });
});

describe('decision 65: every output face of storey n\'s roof parts is connected to that storey\'s eaves, a Wall face of that storey, or a Roof face above it at a valley', () => {
  it.each(cases(LOCALITY_ROSTER))('%s', async (_name, f) => {
    expect(detachedRoofFaces(await build(f))).toEqual([]);
  });
});

/** What a variant changes of one Ring of `TowerThroughPlate` at k = 4. */
type RingChange = Partial<Pick<FixtureRing, 'storeys' | 'defaultDeg' | 'sides'>>;

/** One variation of `TowerThroughPlate` at k = 4: the Ring varied, by its index, and its change. */
interface TowerVariant { name: string; ring: 1 | 2; change: RingChange }

const gabled = (...sides: ('S' | 'E' | 'N' | 'W')[]): RingSides => Object.fromEntries(sides.map(s => [s, {form: 'gable'}]));

/** Decision 66's variants, each one Ring varied alone: the tower (Ring 2) and Ring 1. The tower's sides between hip and gable are each side gabled alone, and all four. */
const VARIANTS: readonly TowerVariant[] = [
  ...[4, 5, 6].map((storeys): TowerVariant => ({name: `tower over ${storeys} storeys`, ring: 2, change: {storeys}})),
  ...[15.5, 22.5, 45].map((defaultDeg): TowerVariant => ({name: `tower at ${defaultDeg} degrees`, ring: 2, change: {defaultDeg}})),
  ...(['S', 'E', 'N', 'W'] as const).map((side): TowerVariant => ({name: `tower gabled on ${side}`, ring: 2, change: {sides: gabled(side)}})),
  {name: 'tower gabled on all four sides', ring: 2, change: {sides: gabled('S', 'E', 'N', 'W')}},
  ...[1, 2].map((storeys): TowerVariant => ({name: `Ring 1 over ${storeys} storeys`, ring: 1, change: {storeys}})),
  ...[22.5, 45].map((defaultDeg): TowerVariant => ({name: `Ring 1 at ${defaultDeg} degrees`, ring: 1, change: {defaultDeg}})),
];

const TOWER_K4 = towerThroughPlate(4);

/** `TowerThroughPlate` at k = 4 with the variant's Ring changed. */
const towerVariant = (v: TowerVariant): ShellFixture => ({...TOWER_K4, name: `TowerPerturbed ${v.name}`, rings: TOWER_K4.rings.map((r, i) => (i === v.ring ? {...r, ...v.change} : r))});

/** Ring 0 of `TowerThroughPlate` at k = 4, built alone. */
const RING_0_ALONE: ShellFixture = {...TOWER_K4, name: 'TowerPerturbed Ring 0 alone', rings: [TOWER_K4.rings[0]]};

const RING_0: BBox = boxOfRect(TOWER_K4.rings[0].rect);

/** How far outside an exempt box a probe lies, so a change that leaks past the box is read. */
const PROBE_REACH_CM = 1;

/** The points of a plan lattice over `box`, sampled either side of every sample line. */
const latticeOver = (box: BBox): Pt[] => sampleAxis(box.x0, box.x1).flatMap(x => sampleAxis(box.y0, box.y1).map((y): Pt => ({x, y})));

/** The points `PROBE_REACH_CM` outside each edge of `box`, along it. */
const rimOf = ({x0, y0, x1, y1}: BBox): Pt[] => [
  ...sampleAxis(x0, x1).flatMap(x => [{x, y: y0 - PROBE_REACH_CM}, {x, y: y1 + PROBE_REACH_CM}]),
  ...sampleAxis(y0, y1).flatMap(y => [{x: x0 - PROBE_REACH_CM, y}, {x: x1 + PROBE_REACH_CM, y}]),
];

describe('decision 66: the perturbation test on TowerThroughPlate at k = 4', () => {
  /** The points over Ring 0, outside every box of `exempt`, where `f`'s top surface is not Ring 0 built alone's to 0.1 cm. */
  async function differing(f: ShellFixture, exempt: readonly BBox[]): Promise<string[]> {
    const [b, solo] = await Promise.all([build(f), build(RING_0_ALONE)]);
    const probes = [...latticeOver(RING_0), ...exempt.flatMap(rimOf)].filter(p => inBox(p, RING_0) && !exempt.some(box => inBox(p, box)));
    return topSurfaceDifferences(b.union.mesh, solo.union.mesh, probes);
  }

  it('can fail: with nothing exempt, the tower at k = 4 differs from Ring 0 built alone over its own plan', async () => {
    expect((await differing(towerVariant(VARIANTS[0]), [])).length).toBeGreaterThan(20);
  });

  it('reads a probe either side of every 25 cm line, and a rim outside a box', () => {
    expect(sampleAxis(0, 60)).toEqual([1, 24, 26, 49, 51]);
    const box: BBox = {x0: 100.5, y0: 200, x1: 140, y1: 230};
    expect(rimOf(box).every(p => !inBox(p, box))).toBe(true);
    expect(rimOf(box).some(p => p.x === 99.5)).toBe(true);
  });

  // The exempt places are the varied Ring's plan and the plan rectangle of every cricket in the build (BSA.D453): a cricket is a local feature of the Rings that cause its trough.
  it.each(VARIANTS.map(v => [v.name, v] as const))('%s: the top surface over Ring 0 outside the varied Ring\'s plan and every cricket\'s plan rectangle equals Ring 0 built alone to 0.1 cm', async (_name, v) => {
    const f = towerVariant(v);
    expect(await differing(f, [boxOfRect(f.rings[v.ring].rect), ...cricketBoxes(await build(f))])).toEqual([]);
  });
});

describe('the readings can fail (SF.R17): each finds a case built to break it', () => {
  it('featureLocality finds a roof face no wall generates, one over another island beside its cause, and one touching its cause\'s wall by a sliver or by more', async () => {
    const f = covered('OneStoreyBesideTwo');
    const b = await build(f);
    const {building} = planOf(b, 0);
    const hip = found(b.union.parts.find(p => p.storey === 0 && p.kind === 'hip'), 'a hip solid of storey 0');
    const roof = (plane: number, loop: [number, number, number][]) => withFace(b, plantedFace('Roof', {part: hip.id, plane}, [0, 0, 1], loop));
    const plane = building.planes[0];
    expect(featureLocality(f, b)).toEqual([]);
    expect(featureLocality(f, roof(999, [[100, 100, 300], [200, 100, 300], [200, 200, 300]]))).toEqual([expect.stringContaining('no wall of a plate Ring')]);
    expect(featureLocality(f, roof(plane.id, [[2100, 100, 300], [2200, 100, 300], [2200, 200, 300]])))
      .toEqual([expect.stringContaining('stands over no plate island of its cause'), expect.stringContaining('no plate island that a wall generating it belongs to')]);
    const wall = found(building.walls.find(w => plane.walls.includes(w.id)), 'a wall of the first plane');
    const along = (length: number) => roof(plane.id, [[wall.a.x, wall.a.y, 300], [wall.a.x + wall.dir.x * length, wall.a.y + wall.dir.y * length, 300], [wall.a.x - wall.n.x * 100, wall.a.y - wall.n.y * 100, 300]]);
    expect(featureLocality(f, along(0.5))).toEqual([expect.stringContaining('touches its wall along no more than 1 cm'), expect.stringContaining('no plate island that a wall generating it belongs to')]);
    expect(featureLocality(f, along(2))).toEqual([expect.stringContaining('no plate island that a wall generating it belongs to')]);
  });

  it('a boundary of 1 cm or under is a sliver, and more is contact', () => {
    expect([0.5, 1, 1.5, 2].map(isContact)).toEqual([false, false, true, true]);
  });

  it('boxesContact passes an overlap and a shared boundary of more than a sliver, and refuses a corner, a sliver of either, and a gap', () => {
    const box = (x0: number, y0: number, x1: number, y1: number): BBox => ({x0, y0, x1, y1});
    const ring = box(0, 0, 100, 100);
    expect(boxesContact(box(50, 50, 150, 150), ring)).toBe(true);
    expect(boxesContact(box(100, 20, 150, 80), ring)).toBe(true);
    expect(boxesContact(box(100, 99, 150, 150), ring)).toBe(false);
    expect(boxesContact(box(100, 98, 150, 150), ring)).toBe(true);
    expect(boxesContact(box(100, 100, 150, 150), ring)).toBe(false);
    expect(boxesContact(box(99.5, 20, 150, 80), ring)).toBe(false);
    expect(boxesContact(box(101, 20, 150, 80), ring)).toBe(false);
  });

  it('cricketViolations finds a cricket no Ring causes, and one whose causing Rings stand clear of it, and passes the build\'s own', async () => {
    const f = covered('ColumnBesideTallGable');
    const crickets = cricketCauses(f, await build(f));
    expect(crickets.length).toBeGreaterThan(0);
    expect(cricketViolations(f, crickets)).toEqual([]);
    const clear = crickets.map(c => ({...c, box: {x0: c.box.x0 + 9000, y0: c.box.y0, x1: c.box.x1 + 9000, y1: c.box.y1}}));
    expect(cricketViolations(f, clear)).toEqual(crickets.map(c => expect.stringContaining(`cricket ${c.label}: its plan stands clear`)));
    expect(cricketViolations(f, crickets.map(c => ({...c, causes: []})))).toEqual(crickets.map(c => `cricket ${c.label}: no Ring causes it`));
  });

  it('detachedRoofFaces finds a roof face joined to nothing', async () => {
    const b = await build(covered('OneStoreyBesideTwo'));
    const hip = found(b.union.parts.find(p => p.storey === 0 && p.kind === 'hip'), 'a hip solid of storey 0');
    const loose = plantedFace('Roof', {part: hip.id, plane: 0}, [0, 0, 1], [[100, 100, 900], [200, 100, 900], [200, 200, 900]]);
    expect(detachedRoofFaces(withFace(b, loose))).toHaveLength(1);
  });

  it('detachedRoofFaces joins FrameOnPlate\'s storey 0 roof to the storey 1 roof at valleys, and finds it detached where those are no valleys or stand over no island', async () => {
    const b = await build(covered('FrameOnPlate'));
    expect(detachedRoofFaces(b)).toEqual([]);
    const noValleys = {...b, shell: {...b.shell, edges: b.shell.edges.map(e => (e.kind === 'Valley' ? {...e, kind: 'RoofInterior' as const} : e))}};
    expect(detachedRoofFaces(noValleys).length).toBeGreaterThan(0);
    const noIslands = {...b, union: {...b.union, plans: b.union.plans.map(p => ({...p, building: {...p.building, comps: []}}))}};
    expect(detachedRoofFaces(noIslands).length).toBeGreaterThan(0);
  });
});
