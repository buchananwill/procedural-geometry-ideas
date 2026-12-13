// Covered-storey roofs, unit U4 (`building-shell-covered-storey-roofs-decisions.md`): locality, decisions 60 to 65 as invariants over the golden set and the covered-storey
// roster, and decision 66's perturbation test on `TowerThroughPlate` at k = 4.
// A violation is a red test, never a pin (BSA.D266); a red inside a class the cricket-residuals note rules names its class in its comment.
import {describe, expect, it} from 'vitest';
import {plateRings} from '../src/cover.ts';
import {FixtureRing, ShellFixture, ring, storeysOf, towerThroughPlate} from '../src/fixture.ts';
import type {RingSides} from '../src/fixture.ts';
import {insideIsland} from '../src/plan-region.ts';
import type {ShellFace} from '../src/faces.ts';
import {Pt, Rect} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {topHeight} from './top-surface.ts';
import {CricketCause, cricketCauses, cricketLocality, detachedRoofFaces, featureLocality} from './covered-locality.ts';
import {ROSTER, covered, inRect} from './covered-roofs.ts';
import {memoBuilds, shellFixture} from './test-builds.ts';

const build = memoBuilds();

const named = (fs: readonly ShellFixture[]): (readonly [string, ShellFixture])[] => fs.map(f => [f.name, f] as const);

describe('decisions 60 to 62: no Ring\'s storey count, pitch or gable or hip setting creates a non-local feature', () => {
  // A feature is a Roof or Gable face of a storey's roof parts, or a cricket. Its cause is the Ring whose side generates its plane (a cricket's: the Rings whose sides
  // generate its trough's two faces), and it is local where it stands over the plate island of its cause or touches its cause's wall in plan.
  it.each(named(ROSTER))('%s: every roof face has a cause among the plate Rings of its storey and is local to it', async (_name, f) => {
    expect(featureLocality(f, await build(f))).toEqual([]);
  });

  it.each(named(ROSTER))('%s: every cricket has a cause and stands over it or against it', async (_name, f) => {
    expect(cricketLocality(f, await build(f))).toEqual([]);
  });

  it.each(named(towerStoreyCounts()))('%s: the tower at any storey count is local', async (_name, f) => {
    expect(featureLocality(f, await build(f))).toEqual([]);
    expect(cricketLocality(f, await build(f))).toEqual([]);
  });
});

/** `TowerThroughPlate` at k = 1 to 6 (decision 39), the fixtures the locality decisions are named for. */
function towerStoreyCounts(): ShellFixture[] {
  return [1, 2, 3, 4, 5, 6].map(towerThroughPlate);
}

describe('decision 63: plate Rings that share one plate island are one cause', () => {
  it('TowerThroughPlate at k = 3: Ring 0 and the tower both end on storey 2 and share its island, so the tower\'s slopes over Ring 0 are local', async () => {
    const f = towerThroughPlate(3);
    const b = await build(f);
    const rings = plateRings(f, 2);
    expect(rings.map(r => r.index)).toEqual([0, 2]);
    const plan = b.union.plans.find(p => p.storey === 2);
    expect(plan?.building.comps).toHaveLength(1);
    expect(rings.every(r => plan?.building.comps.some(comp => insideIsland(comp, {x: (r.ring.rect[0] + r.ring.rect[2]) / 2, y: (r.ring.rect[1] + r.ring.rect[3]) / 2})))).toBe(true);
    expect(featureLocality(f, b)).toEqual([]);
  });

  it.each(named(ROSTER))('%s: every plate Ring of every storey lies in one island of that storey\'s roof Building', async (_name, f) => {
    const b = await build(f);
    for (const n of storeysOf(f)) {
      const plan = b.union.plans.find(p => p.storey === n);
      const homes = plateRings(f, n).map(r => plan?.building.comps.filter(comp => insideIsland(comp, {x: (r.ring.rect[0] + r.ring.rect[2]) / 2, y: (r.ring.rect[1] + r.ring.rect[3]) / 2}, true)).length);
      expect(homes.every(h => h === 1)).toBe(true);
    }
  });
});

describe('decision 65: every output face of storey n\'s roof parts is connected to that storey\'s eaves or to a Wall face of that storey', () => {
  it.each(named(ROSTER))('%s', async (_name, f) => {
    expect(detachedRoofFaces(await build(f))).toEqual([]);
  });
});

/** One variation of `TowerThroughPlate` at k = 4: the Ring varied (by its index) and the parameters. */
interface TowerVariant { name: string; ring: 1 | 2; tower: {storeys: number; deg: number; sides: RingSides}; ring1: {storeys: number; deg: number} }

const BASE_TOWER = {storeys: 4, deg: 22.5, sides: {}} as const;
const BASE_RING1 = {storeys: 1, deg: 45} as const;
const gabled = (...sides: ('S' | 'E' | 'N' | 'W')[]): RingSides => Object.fromEntries(sides.map(s => [s, {form: 'gable'}]));

/** Decision 66's variants, each one Ring varied alone from `TowerThroughPlate` at k = 4 (the tower's sides between hip and gable: each side gabled alone, and all four). */
const VARIANTS: readonly TowerVariant[] = [
  ...[4, 5, 6].map((storeys): TowerVariant => ({name: `tower over ${storeys} storeys`, ring: 2, tower: {...BASE_TOWER, storeys}, ring1: BASE_RING1})),
  ...[15.5, 22.5, 45].map((deg): TowerVariant => ({name: `tower at ${deg} degrees`, ring: 2, tower: {...BASE_TOWER, deg}, ring1: BASE_RING1})),
  ...(['S', 'E', 'N', 'W'] as const).map((side): TowerVariant => ({name: `tower gabled on ${side}`, ring: 2, tower: {...BASE_TOWER, sides: gabled(side)}, ring1: BASE_RING1})),
  {name: 'tower gabled on all four sides', ring: 2, tower: {...BASE_TOWER, sides: gabled('S', 'E', 'N', 'W')}, ring1: BASE_RING1},
  ...[1, 2].map((storeys): TowerVariant => ({name: `Ring 1 over ${storeys} storeys`, ring: 1, tower: BASE_TOWER, ring1: {...BASE_RING1, storeys}})),
  ...[22.5, 45].map((deg): TowerVariant => ({name: `Ring 1 at ${deg} degrees`, ring: 1, tower: BASE_TOWER, ring1: {...BASE_RING1, deg}})),
];

const RING_0: FixtureRing = ring([0, 0, 2000, 2000], 0, 3, 60, {E: {form: 'hip', deg: 22.5}, W: {form: 'hip', deg: 22.5}});

/** `TowerThroughPlate` with its tower and Ring 1 as `v` sets them. */
const towerVariant = (v: TowerVariant): ShellFixture => shellFixture(`TowerPerturbed ${v.name}`, [
  RING_0, ring([1500, 1500, 3500, 3500], 0, v.ring1.storeys, v.ring1.deg), ring([1600, 1600, 2200, 2200], 0, v.tower.storeys, v.tower.deg, v.tower.sides),
]);

describe('decision 66: the perturbation test on TowerThroughPlate at k = 4', () => {
  const rect0: Rect = [0, 0, 2000, 2000];
  const STEP = 50;
  const points = Array.from({length: (2000 / STEP) ** 2}, (_, k) => ({x: STEP / 2 + (k % (2000 / STEP)) * STEP, y: STEP / 2 + Math.floor(k / (2000 / STEP)) * STEP}));
  const alone = shellFixture('TowerPerturbed Ring 0 alone', [RING_0]);

  /** The points of Ring 0's plan, outside `exempt`, where the variant's top surface is not Ring 0 built alone's to 0.1 cm. */
  async function differing(v: TowerVariant, exempt: (p: Pt) => boolean): Promise<string[]> {
    const [b, solo] = await Promise.all([build(towerVariant(v)), build(alone)]);
    return points.filter(p => inRect(p, rect0) && !exempt(p)).flatMap(p => {
      const [here, there] = [topHeight(b.union.mesh, p), topHeight(solo.union.mesh, p)];
      return here === undefined || there === undefined || Math.abs(here - there) > 0.1 ? [`(${p.x}, ${p.y}): ${here} against ${there}`] : [];
    });
  }

  const boxes = async (v: TowerVariant, wanted: (c: CricketCause) => boolean): Promise<Rect[]> => {
    const f = towerVariant(v);
    return cricketCauses(f, await build(f)).filter(wanted).flatMap(c => (c.box ? [c.box] : []));
  };

  it('the unvaried variant is TowerThroughPlate at k = 4', () => {
    const base = towerVariant({name: 'base', ring: 2, tower: BASE_TOWER, ring1: BASE_RING1});
    expect(base.rings).toEqual(towerThroughPlate(4).rings);
  });

  it('can fail: with nothing exempt, the tower at k = 4 differs from Ring 0 built alone over its own plan', async () => {
    const v = VARIANTS[0];
    expect((await differing(v, () => false)).length).toBeGreaterThan(20);
  });

  // Decision 66 reads "outside the varied Ring's plan and its crickets' plan rectangles": the exempt crickets are those the varied Ring causes (decision 61).
  // RED for the four Ring 1 variants, outside every class (a finding for the lead): the unvaried tower's own cricket on its W wall, caused by Ring 0 and the tower
  // (box x 1396.7 to 1600, y 1601.8 to 1902.6), raises Ring 0's top by up to 19.7 cm at (1475, 1775), west of Ring 1's plan, and no Ring 1 variant exempts it.
  it.each(VARIANTS.map(v => [v.name, v] as const))('%s: the top surface over Ring 0 outside the varied Ring\'s plan and its crickets\' plan rectangles equals Ring 0 built alone to 0.1 cm', async (_name, v) => {
    const varied = towerVariant(v).rings[v.ring].rect;
    const own = await boxes(v, c => c.causes.includes(v.ring));
    expect(await differing(v, p => inRect(p, varied) || own.some(box => inRect(p, box)))).toEqual([]);
  });

  // The reading under which the decision's text holds for every variant: the crickets of every Ring standing in the build are the build's own, so a Ring 1 variant
  // exempts the tower's cricket as the tower variants do. Held beside the literal test above, for the lead to rule between them.
  it.each(VARIANTS.map(v => [v.name, v] as const))('%s: the same, exempting the crickets of every Ring in the build (the alternative reading)', async (_name, v) => {
    const varied = towerVariant(v).rings[v.ring].rect;
    const all = await boxes(v, () => true);
    expect(await differing(v, p => inRect(p, varied) || all.some(box => inRect(p, box)))).toEqual([]);
  });
});

/** A face built to stand where a decision forbids it, so the reading that finds it has something to find. */
const planted = (kind: ShellFace['tag']['kind'], tag: Partial<ShellFace['tag']>, normal: Vec3, loop: Vec3[]): ShellFace =>
  ({id: -1, tag: {kind, storey: 0, wall: -1, plane: -1, part: -1, ...tag}, normal, offset: 0, loops: [loop], area: 1, sources: []});

describe('the readings can fail (SF.R17): each finds a case built to break it', () => {
  it('featureLocality finds a roof face no wall generates, and one standing over another island beside its cause', async () => {
    const f = covered('OneStoreyBesideTwo');
    const b = await build(f);
    const hip = b.union.parts.find(p => p.storey === 0 && p.kind === 'hip');
    if (!hip) throw new Error('OneStoreyBesideTwo has no hip solid of storey 0');
    const roof = (plane: number, loop: Vec3[]): ShellFace => planted('Roof', {part: hip.id, plane}, [0, 0, 1], loop);
    const withFace = (face: ShellFace): ShellBuild => ({...b, shell: {...b.shell, faces: [...b.shell.faces, face]}});
    expect(featureLocality(f, b)).toEqual([]);
    expect(featureLocality(f, withFace(roof(999, [[100, 100, 300], [200, 100, 300], [200, 200, 300]])))).toHaveLength(1);
    expect(featureLocality(f, withFace(roof(b.union.plans[0].building.planes[0].id, [[2100, 100, 300], [2200, 100, 300], [2200, 200, 300]])))).toHaveLength(1);
  });

  it('detachedRoofFaces finds a roof face joined to nothing', async () => {
    const f = covered('OneStoreyBesideTwo');
    const b = await build(f);
    const hip = b.union.parts.find(p => p.storey === 0 && p.kind === 'hip');
    if (!hip) throw new Error('OneStoreyBesideTwo has no hip solid of storey 0');
    const loose = planted('Roof', {part: hip.id, plane: 0}, [0, 0, 1], [[100, 100, 900], [200, 100, 900], [200, 200, 900]]);
    expect(detachedRoofFaces({...b, shell: {...b.shell, faces: [...b.shell.faces, loose]}})).toHaveLength(1);
  });

  it('cricketLocality finds a cricket whose causing Rings stand clear of it', async () => {
    const f = covered('ColumnBesideTallGable');
    const b = await build(f);
    expect(cricketCauses(f, b).length).toBeGreaterThan(0);
    expect(cricketLocality(f, b)).toEqual([]);
    const moved: ShellFixture = {...f, rings: f.rings.map(r => ({...r, rect: [r.rect[0] + 9000, r.rect[1], r.rect[2] + 9000, r.rect[3]]}))};
    expect(cricketLocality(moved, b).length).toBeGreaterThan(0);
  });
});
