// Covered-storey roofs, unit U4 (`building-shell-covered-storey-roofs-decisions.md`): predictions 48 to 55, 57 to 59, 67 and 68, each as a test over the golden set and the
// covered-storey roster (prediction 56 is struck). A prediction a fixture breaks is a red test, never a pin (BSA.D266), and names its class in `docs/notes/ISSUE-building-shell-cricket-residuals.md`.
// The base is `covered-baseline.json`, the golden set's fixtures built at the branch's base commit. The head is a fresh build; the stable predictions (50, 51, 52, 67) read it without crickets
// (`b.cricketFree`), since crickets are prediction 57's change, and the second stage of prediction 48 holds crickets on against crickets off.
import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {beforeAll, describe, expect, it} from 'vitest';
import {BUILDS_A_RISE, GoldenEntry, GoldenManifestSchema} from '../src/golden.ts';
import type {ShellFixture} from '../src/fixture.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import type {ShellBuild} from '../src/shell.ts';
import {ATTRIBUTION, CRICKET_ATTRIBUTION, CRICKET_CONFLICT_ATTRIBUTION, CURED_BY_CELL_REMOVAL, Difference, PREDICTIONS, attributionViolations, differenceOf} from './covered-attribution.ts';
import {BASELINE, IN_BASE, NOT_IN_BASE, baseOf} from './covered-baseline.ts';
import {
  BASE_COMMIT, FaceFact, FixtureFacts, RiseFact, TopGrid, counterGains, edgeChanges, factsOfBuild, faceChanges, gridOver, rawPartChanges, reachChanges, riseChanges, sampleTopGrid, topChanges, topStoreyLosses,
} from './covered-facts.ts';
import {cutterIntrusions, endsAWedgeEarly, gablesOnCoveredWallTop, swallowedViolations} from './covered-readings.ts';
import {CLASS_68, GOLDEN, ROSTER, cases, covered, golden, isSingleStorey, plateBoxes, platesFewerThanStanding, topOf} from './covered-roofs.ts';
import {CRICKETS_OFF} from './cricket-free.ts';
import {componentGenera, inverseRidgeViolations} from './shell-invariants.ts';
import {cricketParts, facesWhere, inBox, is, plantedFace, withFace} from './shell-queries.ts';
import {found, memoBuilds} from './test-builds.ts';

const withCrickets = memoBuilds();
const withoutCrickets = memoBuilds(CRICKETS_OFF);

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

const names = (fs: readonly ShellFixture[]): string[] => fs.map(f => f.name);

/** A build's facts, its visible shell as the golden set holds it (crickets on). */
const factsOn = (b: ShellBuild): FixtureFacts => factsOfBuild(b, b.shell, componentGenera(b.union.mesh));

/** A build's facts without its crickets: the first union's shell. */
const factsOff = (b: ShellBuild): FixtureFacts => factsOfBuild(b, b.cricketFree, componentGenera(b.union.mesh));

/** How a fixture's build without crickets differs from its base. */
const differenceFromBase = async (f: ShellFixture): Promise<Difference> => differenceOf(baseOf(f), factsOff(await withCrickets(f)));

const ATTRIBUTED = new Map(PREDICTIONS.flatMap(prediction => ATTRIBUTION[prediction].map(name => [name, prediction] as const)));

const predictionOf = (f: ShellFixture) => found(ATTRIBUTED.get(f.name), `attribution of ${f.name}`);

const SHOWN_BY_58_OR_68: readonly string[] = [...ATTRIBUTION['58'], ...ATTRIBUTION['68']];

describe(`the baseline: the golden set at the base, ${BASE_COMMIT}`, () => {
  it('holds every golden fixture but the ones that threw at the base', () => {
    expect(names(NOT_IN_BASE)).toEqual(CURED_BY_CELL_REMOVAL);
    expect(Object.keys(BASELINE.fixtures).sort()).toEqual(names(IN_BASE).sort());
    expect(IN_BASE.length).toBe(GOLDEN.length - CURED_BY_CELL_REMOVAL.length);
  });

  it('samples the top surface of exactly the fixtures prediction 68 reads', () => {
    expect(names(IN_BASE.filter(f => baseOf(f).topGrid !== undefined)).sort()).toEqual(names(CLASS_68).sort());
  });
});

describe('prediction 48: every difference in the golden set is attributed, by fixture, to one prediction of this group', () => {
  it('attributes every fixture the base built to exactly one prediction', () => {
    expect(Object.values(ATTRIBUTION).flat().sort()).toEqual(names(IN_BASE).sort());
  });

  it.each(cases(NOT_IN_BASE))('%s threw at the base, is cured by the Cell removal, and builds clean now', async (_name, f) => {
    const {union, shell} = await withCrickets(f);
    expect(union.closed).toBe(true);
    expect(shell.report.conflicts).toEqual([]);
  });

  it.each(cases(IN_BASE))('%s: its difference without crickets is the one its prediction explains', async (_name, f) => {
    expect(attributionViolations(predictionOf(f), f, await differenceFromBase(f))).toEqual([]);
  });

  it.each(cases(IN_BASE))('%s: crickets change its shell only where it places one, and it is a listed cricket fixture', async (_name, f) => {
    const b = await withCrickets(f);
    const [on, off] = [factsOn(b), factsOff(b)];
    const placed = cricketParts(b).length > 0;
    expect(placed).toBe(CRICKET_ATTRIBUTION.includes(f.name));
    expect(faceChanges(off.faces, on.faces).length + edgeChanges(off.edgeLengths, on.edgeLengths).length > 0).toBe(placed);
  });

  it.each(cases(IN_BASE))('%s: crickets add a conflict only where it is a listed conflict fixture, and take none away', async (_name, f) => {
    const {shell, cricketFree} = await withCrickets(f);
    const added = shell.report.conflicts.filter(c => !cricketFree.report.conflicts.includes(c));
    expect(cricketFree.report.conflicts.filter(c => !shell.report.conflicts.includes(c))).toEqual([]);
    expect(added.length > 0).toBe(CRICKET_CONFLICT_ATTRIBUTION.includes(f.name));
  });
});

describe('prediction 49: no fixture gains a Cheek, an Unclassified Edge, a surviving Internal face or a tuck, or changes genus', () => {
  it.each(cases(IN_BASE))('%s', async (_name, f) => {
    const [head, base] = [factsOn(await withCrickets(f)), baseOf(f)];
    expect(counterGains(base.counters, head.counters)).toEqual([]);
    expect(head.genus).toEqual(base.genus);
  });
});

describe('prediction 50: a single-storey fixture keeps every face identity and plane, every area within 1 cm2 and every Edge kind total within 0.1 cm', () => {
  const single = IN_BASE.filter(isSingleStorey);

  it.each(cases(single))('%s', async (_name, f) => {
    expect((await differenceFromBase(f)).visible).toEqual([]);
  });

  it('is read over single-storey fixtures, some of which end a wedge early', async () => {
    expect(single.length).toBeGreaterThan(50);
    expect((await Promise.all(single.map(async f => endsAWedgeEarly(f, await withCrickets(f))))).some(Boolean)).toBe(true);
  });
});

describe('prediction 51: a fixture\'s top storey keeps every Roof and Gable identity it builds', () => {
  // A plane may grow where a lower storey's part that stood above it is now cut, and lose no more than 1 cm2.
  it.each(cases(IN_BASE))('%s', async (_name, f) => {
    expect(topStoreyLosses(baseOf(f).faces, factsOff(await withCrickets(f)).faces, topOf(f))).toEqual([]);
  });
});

describe('prediction 52: a visible change from a wedge ending early is a finding, not a prediction', () => {
  it('shows no ending in any fixture that ends a wedge early and is named by neither prediction 58 nor 68', async () => {
    const reads = await Promise.all(IN_BASE.map(async f => ({name: f.name, ends: endsAWedgeEarly(f, await withCrickets(f)), shows: (await differenceFromBase(f)).visible.length > 0})));
    expect(reads.filter(r => r.ends).length).toBeGreaterThan(10);
    expect(reads.filter(r => r.ends && r.shows).map(r => r.name).filter(n => !SHOWN_BY_58_OR_68.includes(n))).toEqual([]);
  }, 30_000); // an aggregate over every fixture the base built
});

describe('prediction 53: a rise on a storey with no storey above keeps its band, pitch, limit plane and caps, and its far reach may only shorten', () => {
  it('is read over fixtures whose top storey builds rises', () => {
    expect(IN_BASE.filter(f => baseOf(f).topRises.length > 0).length).toBeGreaterThan(20);
  });

  it.each(cases(IN_BASE))('%s', async (_name, f) => {
    expect(riseChanges(baseOf(f).topRises, factsOn(await withCrickets(f)).topRises)).toEqual([]);
  });

  // The shortening is decision 17's ending in the rise's own storey's hip roof (BSA.D453, BSA.D461 F13): a far reach shortens exactly in the fixtures prediction 50 attributes, and each
  // of them ends a wedge early, the cause itself read off the plans.
  it.each(cases(IN_BASE))('%s: its far reach shortens only where decision 17 ends a wedge early, in a fixture prediction 50 names', async (_name, f) => {
    const b = await withCrickets(f);
    const shortens = reachChanges(baseOf(f).topRises, factsOn(b).topRises).length > 0;
    expect(shortens).toBe(ATTRIBUTION['50'].includes(f.name));
    if (shortens) expect(endsAWedgeEarly(f, b)).toBe(true);
  });
});

describe('prediction 54: no output Gable face of storey n lies on a stretch of wall top that storey n + 1 covers', () => {
  it.each(cases(ROSTER))('%s', async (_name, f) => {
    expect(gablesOnCoveredWallTop(f, (await withCrickets(f)).shell.faces)).toEqual([]);
  });
});

describe('prediction 55: no output face from storey n\'s roof parts lies inside an island that cuts storey n, deeper than the cutter inset from its outline', () => {
  it.each(cases(ROSTER))('%s', async (_name, f) => {
    expect(cutterIntrusions(wasm, await withCrickets(f))).toEqual([]);
  });
});

describe('prediction 57: no fixture\'s shell holds an inverse ridge', () => {
  // Red inside a class of the cricket-residuals note: `GapAligned1` (class 3, a cricket across two islands) and `Seed4Fuzz134h250` and `Seed4Fuzz134h300` (class 4,
  // decision 33's end check at the front end) keep a trough.
  it.each(cases(ROSTER))('%s', async (_name, f) => {
    expect(inverseRidgeViolations(await withCrickets(f))).toEqual([]);
  });
});

describe('prediction 58: ShellReport.swallowed names an upper storey only where its plate lies wholly under a lower roof that builds no gable on a wall top the upper storey covers', () => {
  it.each(cases(GOLDEN))('%s: swallows nothing', async (_name, f) => {
    expect((await withCrickets(f)).shell.report.swallowed).toEqual([]);
  });

  it('names a swallowed island only on a build whose lower roof covers it and which stands no gable on a covered wall top', async () => {
    const builds = await Promise.all(ROSTER.map(async f => [f, await withCrickets(f)] as const));
    const swallowing = builds.filter(([, b]) => b.shell.report.swallowed.length > 0);
    expect(swallowing.map(([f]) => f.name)).toEqual(['SwallowedTower']);
    for (const [f, b] of swallowing) {
      expect(swallowedViolations(b, b.shell.report.swallowed)).toEqual([]);
      expect(gablesOnCoveredWallTop(f, b.shell.faces)).toEqual([]);
    }
  });

  it.each(cases(ATTRIBUTION['58'].map(n => golden(n))))('%s: the upper storey emerges, and the lower S gable is clipped off the wall top it covers', async (_name, f) => {
    const b = await withCrickets(f);
    expect(facesWhere(b, is('Roof', 1)).length).toBeGreaterThan(0);
    expect(gablesOnCoveredWallTop(f, b.shell.faces)).toEqual([]);
    expect((await differenceFromBase(f)).visible.length).toBeGreaterThan(0);
  });

  it('TallerUpper, at 30 degrees, keeps its whole gable below the upper storey\'s walls', async () => {
    const f = golden('TallerUpper');
    expect(facesWhere(await withCrickets(f), is('Gable', 0)).length).toBeGreaterThan(0);
    expect((await differenceFromBase(f)).visible).toEqual([]);
  });
});

describe('the input@2 replay files of the NarrowUpper family (BSA.D416, BSA.D467)', () => {
  // A file is restored where the golden test's own rules call its fixture replayable: cppReplayable (no side but one whole run, on the lattice, and no rise
  // built, BSA.F74), or riseReplayable (every side's runs tile it, on the lattice, BSA.D374), which admits a fixture that builds a rise.
  const manifest = GoldenManifestSchema.parse(JSON.parse(readFileSync(fileURLToPath(new URL('../golden/manifest.json', import.meta.url)), 'utf8')));
  const entryOf = (name: string): GoldenEntry => found(manifest.fixtures.find(e => e.fixture === name), `manifest entry ${name}`);
  const inputFile = (name: string): string => fileURLToPath(new URL(`../golden/${name}.input.json`, import.meta.url));

  it('restores TallerUpper\'s, which builds no rise', () => {
    expect(entryOf('TallerUpper')).toMatchObject({cppReplayable: true, riseReplayable: true, input: 'TallerUpper.input.json'});
    expect(existsSync(inputFile('TallerUpper'))).toBe(true);
  });

  it.each(ATTRIBUTION['58'].map(n => [n] as const))('restores %s\'s input: it builds a rise, so it is riseReplayable and not cppReplayable', name => {
    expect(entryOf(name)).toMatchObject({cppReplayable: false, reasons: [BUILDS_A_RISE], riseReplayable: true, input: `${name}.input.json`});
    expect(existsSync(inputFile(name))).toBe(true);
  });
});

describe('prediction 59: ShellReport.stranded is empty on every fixture', () => {
  it.each(cases(ROSTER))('%s', async (_name, f) => {
    expect((await withCrickets(f)).shell.report.stranded).toEqual([]);
  });
});

describe('prediction 67: a multi-storey fixture whose visible shell keeps every face identity, plane and area may change only its raw parts and hidden faces', () => {
  const stable = IN_BASE.filter(f => !isSingleStorey(f) && !SHOWN_BY_58_OR_68.includes(f.name));

  it('has a roster of multi-storey fixtures', () => {
    expect(stable.length).toBeGreaterThan(15);
  });

  it.each(cases(stable))('%s', async (_name, f) => {
    expect((await differenceFromBase(f)).visible).toEqual([]);
  });
});

/** The plan points where a fixture's top surface differs from the base's, and those among them outside every plate Ring of its class's storeys. */
interface TopChanges { all: string[]; outside: string[] }

describe('prediction 68: a storey whose plate Rings are fewer than the Rings standing on it changes shape over its plate Rings\' plan, and nowhere else', () => {
  /** A fixture's top surface built without crickets against the base's. */
  async function topChangesOf(f: ShellFixture): Promise<TopChanges> {
    const base = found(baseOf(f).topGrid, `base top surface of ${f.name}`);
    const changes = topChanges(base, sampleTopGrid((await withoutCrickets(f)).union.mesh, base));
    const boxes = platesFewerThanStanding(f).flatMap(n => plateBoxes(f, n));
    return {all: changes.map(p => `(${p.x}, ${p.y})`), outside: changes.filter(p => !boxes.some(box => inBox(p, box))).map(p => `(${p.x}, ${p.y})`)};
  }

  it.each(cases(CLASS_68))('%s: its top surface differs from the base\'s nowhere outside the plate Rings\' plan of such a storey', async (_name, f) => {
    expect((await topChangesOf(f)).outside).toEqual([]);
  });

  it.each(cases(ATTRIBUTION['68'].map(n => golden(n))))('%s: its top surface does differ over the plate Rings\' plan', async (_name, f) => {
    expect((await topChangesOf(f)).all.length).toBeGreaterThan(0);
  });
});

describe('the checks can fail (SF.R17): each flags a case built to break it', () => {
  const face = (kind: FaceFact['kind'], area: number, d = 0): FaceFact => ({kind, storey: 0, n: [0, 0, 1], d, area});
  const counters = {survivingInternal: 0, unclassifiedEdges: 0, cheeks: 0, tucks: 0};
  const rise = (farDist: number, deg = 45): RiseFact => ({
    lo: 0, hi: 100, deg, limit: 'ridgeSlope', facing: 'centreLine', apart: false, bandLo: 0, bandHi: 100, planes: [1], wall: {a: {x: 0, y: 0}, b: {x: 100, y: 0}}, farDist,
  });
  const difference = (visible: string[], base: string[], head: string[], hidden: string[]): Difference => ({visible, conflicts: {base, head}, hidden});

  it('faceChanges flags a plane added, a plane removed, a face count changed and an area over 1 cm2, and passes an area within it and a Tuck', () => {
    expect(faceChanges([face('Roof', 100)], [face('Roof', 100.5)])).toEqual([]);
    expect(faceChanges([face('Tuck', 100)], [face('Tuck', 300)])).toEqual([]);
    expect(faceChanges([face('Roof', 100)], [face('Roof', 102)])).toHaveLength(1);
    expect(faceChanges([face('Roof', 100)], [])).toHaveLength(1);
    expect(faceChanges([], [face('Roof', 100)])).toHaveLength(1);
    expect(faceChanges([face('Roof', 100)], [face('Roof', 60), face('Roof', 40)])).toHaveLength(1);
    expect(faceChanges([face('Roof', 100)], [face('Roof', 100, 5)])).toHaveLength(2);
  });

  it('edgeChanges flags a kind total over 0.1 cm, counterGains a counter that rose and not one that fell, and rawPartChanges a part added, dropped or resized by over 1 cm3', () => {
    expect(edgeChanges({Ridge: 100}, {Ridge: 100.05})).toEqual([]);
    expect(edgeChanges({Ridge: 100}, {Ridge: 100.5, Hip: 3})).toHaveLength(2);
    expect(counterGains(counters, {...counters, tucks: 1})).toHaveLength(1);
    expect(counterGains({...counters, tucks: 2}, {...counters, tucks: 1})).toEqual([]);
    expect(rawPartChanges({a: 10, b: 10, c: 10}, {a: 10.5, b: 12, d: 10})).toHaveLength(3);
  });

  it('topStoreyLosses flags a lost plane and a shrunk one, and passes a grown one', () => {
    const top = (kind: FaceFact['kind'], area: number): FaceFact => ({kind, storey: 1, n: [0, 0, 1], d: 0, area});
    expect(topStoreyLosses([top('Roof', 100)], [top('Roof', 400)], 1)).toEqual([]);
    expect(topStoreyLosses([top('Roof', 100)], [top('Roof', 90)], 1)).toHaveLength(1);
    expect(topStoreyLosses([top('Gable', 100)], [], 1)).toHaveLength(1);
    expect(topStoreyLosses([top('Wall', 100)], [], 1)).toEqual([]);
  });

  it('riseChanges flags a rise gained, one lost, a field changed and a far reach lengthened, and passes a far reach shortened', () => {
    expect(riseChanges([rise(500)], [rise(300)])).toEqual([]);
    expect(riseChanges([rise(500)], [rise(500)])).toEqual([]);
    expect(riseChanges([rise(500)], [rise(600)])).toHaveLength(1);
    expect(riseChanges([rise(500)], [rise(500, 30)])).toHaveLength(1);
    expect(riseChanges([], [rise(500)])).toHaveLength(1);
    expect(riseChanges([rise(500)], [])).toHaveLength(1);
  });

  it('topChanges flags a height beyond its tolerance and a surface that appears, and passes one within it', () => {
    const grid = (heights: (number | null)[]): TopGrid => ({xs: [0, 25, 50], ys: [0], rows: [heights]});
    expect(topChanges(grid([1, 2, null]), grid([1.05, 2, null]))).toEqual([]);
    expect(topChanges(grid([1, 2, null]), grid([1, 2.5, 3]))).toEqual([{x: 25, y: 0}, {x: 50, y: 0}]);
  });

  it('attributionViolations flags a fixture whose difference its prediction does not explain', () => {
    const [front, tower] = [covered('FrontBlock'), covered('SwallowedTower')];
    const wallOverGable = ['x: n=(0, -1, 0) d=0: Wall storey 1 wall 0 (part 3) over Gable storey 0 wall 0 (part 2)'];
    expect(attributionViolations('67', front, difference([], [], [], ['a: volume'])).length).toBe(0);
    expect(attributionViolations('67', front, difference(['a'], [], [], ['a: volume']))).toHaveLength(1);
    expect(attributionViolations('67', front, difference([], [], [], []))).toHaveLength(1);
    expect(attributionViolations('67', front, difference([], wallOverGable, [], ['a']))).toHaveLength(1);
    expect(attributionViolations('50', front, difference([], [], [], ['a']))).toHaveLength(1);
    expect(attributionViolations('54', front, difference([], wallOverGable, [], ['a']))).toEqual([]);
    expect(attributionViolations('54', front, difference([], ['other'], [], ['a']))).toHaveLength(1);
    expect(attributionViolations('report', tower, difference([], [], [], []))).toEqual([]);
    expect(attributionViolations('report', tower, difference([], [], [], ['a']))).toHaveLength(1);
  });

  it('gablesOnCoveredWallTop flags a Gable face on FrontBlock\'s S wall top, which its storey 1 covers, and not one on its N wall top', async () => {
    const f = covered('FrontBlock');
    const south = plantedFace('Gable', {}, [0, -1, 0], [[0, 0, 250], [1000, 0, 250], [500, 0, 500]]);
    const north = plantedFace('Gable', {}, [0, 1, 0], [[1000, 1000, 250], [0, 1000, 250], [500, 1000, 500]]);
    expect(gablesOnCoveredWallTop(f, [south])).toHaveLength(1);
    expect(gablesOnCoveredWallTop(f, [north])).toEqual([]);
    expect(gablesOnCoveredWallTop(f, (await withCrickets(f)).shell.faces)).toEqual([]);
  });

  it('gablesOnCoveredWallTop flags a face whose covered stretch is narrow and lies between its probes', () => {
    const narrow = plantedFace('Gable', {}, [0, -1, 0], [[990, 0, 250], [2000, 0, 250], [1500, 0, 500]]);
    expect(gablesOnCoveredWallTop(covered('FrontBlock'), [narrow])).toHaveLength(1);
  });

  it('cutterIntrusions flags a roof face standing inside CutStrip\'s cutter, and not the build\'s own', async () => {
    const b = await withCrickets(covered('CutStrip'));
    const hip = found(b.union.parts.find(p => p.storey === 0 && p.kind === 'hip'), 'a hip solid of storey 0');
    const roof = plantedFace('Roof', {part: hip.id}, [0, 0.7071, 0.7071], [[200, 200, 300], [800, 200, 300], [500, 800, 400]]);
    expect(cutterIntrusions(wasm, withFace(b, roof))).toHaveLength(1);
    expect(cutterIntrusions(wasm, b)).toEqual([]);
  });

  it('swallowedViolations flags an island that no lower roof covers, and passes the one SwallowedTower swallows', async () => {
    const tower = await withCrickets(covered('SwallowedTower'));
    expect(tower.shell.report.swallowed).not.toEqual([]);
    expect(swallowedViolations(tower, tower.shell.report.swallowed)).toEqual([]);
    const front = await withCrickets(covered('FrontBlock'));
    expect(swallowedViolations(front, [{storey: 1, island: 0}])).toEqual([expect.stringContaining('no lower roof stands over')]);
  });

  it('is read over fixtures that cut and fixtures that end a wedge, so those predictions are not vacuous', async () => {
    const builds = await Promise.all(ROSTER.map(withCrickets));
    expect(builds.filter(b => b.union.plans.some(p => p.cuts.length > 0)).length).toBeGreaterThan(5);
    expect(ROSTER.filter((f, i) => endsAWedgeEarly(f, builds[i])).length).toBeGreaterThan(5);
  });
});
