// Covered-storey roofs, unit U4 (`building-shell-covered-storey-roofs-decisions.md`): predictions 48 to 55, 57 to 59, 67 and 68, each as a test over the golden set
// and the covered-storey roster (prediction 56 is struck, BSA.D400). A prediction a fixture breaks is a red test, never a pin (BSA.D266); each red names its class in
// `docs/notes/ISSUE-building-shell-cricket-residuals.md` or the tuck and cutter-rim notes, in the test's own comment.
// - The base is `tests/covered-baseline.json`, the golden set at `afe94a6` (`scripts/export-covered-baseline.ts`); the head is a fresh build of each fixture.
// - The stable predictions (50, 51, 52, 67) compare the head built with crickets off to the base: crickets are prediction 57's change, so they are held out of a
//   comparison about the shell without them, and `crickets change only the fixtures that place one` holds them to account separately.
// - The held predictions (49, 54, 55, 57 to 59) read the head as the golden set holds it, crickets on.
import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {beforeAll, describe, expect, it} from 'vitest';
import {z} from 'zod';
import {BUILDS_A_RISE, GoldenEntry, GoldenManifestSchema} from '../src/golden.ts';
import {NEGLIGIBLE_AREA_CM2, SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {CRICKET_LABEL} from '../src/cricket.ts';
import {CUTTER_INSET_CM, planCut} from '../src/cut.ts';
import {ShellFixture, fixtureByName, storeysOf} from '../src/fixture.ts';
import {Wasm, getManifold, regionOf, withSections} from '../src/manifold.ts';
import {insideLoops} from '../src/plan-region.ts';
import {storeyPieces} from '../src/rise.ts';
import {Pt} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import {planStorey} from '../src/storey.ts';
import type {ShellFace} from '../src/faces.ts';
import type {Vec3} from '../src/tags.ts';
import {
  FaceFact, FixtureFacts, TopGrid, counterGains, edgeChanges, factsOfShell, faceChanges, sampleTopGrid, topChanges, topStoreyLosses,
} from './covered-facts.ts';
import {
  BASELINE, CLASS_68, EMERGING_FAMILY, GOLDEN, IN_BASE, NOT_IN_BASE, ROSTER, baseOf, covered, gablesOnCoveredWallTop, inRect, isSingleStorey, plateRects,
  platesFewerThanStanding, roofPartFaces, topOf,
} from './covered-roofs.ts';
import {inverseRidgeViolations, componentGenera} from './shell-invariants.ts';
import {memoBuilds} from './test-builds.ts';

const withCrickets = memoBuilds();
const withoutCrickets = memoBuilds({crickets: false});

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

/** A build's facts: what the baseline holds of the base. */
const factsOf = (b: ShellBuild): FixtureFacts => factsOfShell(b.shell, componentGenera(b.union.mesh), []);

/** Every visible difference of a fixture's shell, built with crickets off, from the base's: faces, then Edge kind totals. */
async function visibleChanges(f: ShellFixture): Promise<string[]> {
  const base = baseOf(f), head = factsOf(await withoutCrickets(f));
  return [...faceChanges(base.faces, head.faces), ...edgeChanges(base.edgeLengths, head.edgeLengths)];
}

const names = (fs: readonly ShellFixture[]): string[] => fs.map(f => f.name);

describe('the baseline: the golden set at the base, afe94a6', () => {
  it('holds every golden fixture but the one that threw at the base', () => {
    expect(NOT_IN_BASE).toEqual(['G5.86h250']);
    expect(Object.keys(BASELINE.fixtures).sort()).toEqual(names(IN_BASE).sort());
    expect(IN_BASE.length).toBe(107);
  });

  it('samples the top surface of exactly the fixtures prediction 68 reads', () => {
    const sampled = IN_BASE.filter(f => baseOf(f).topGrid !== undefined);
    expect(names(sampled).sort()).toEqual(names(CLASS_68.filter(f => f.name in BASELINE.fixtures)).sort());
  });
});

describe('prediction 48: every difference in the golden set is attributed, by fixture, to one prediction of this group', () => {
  // The visible shell (crickets off) differs from the base in the fixtures predictions 58 and 68 name, and in no other. What differs beyond the visible shell is hidden
  // (raw parts and Tuck faces, predictions 50 and 67), the conflicts a clipped or cut gable no longer contests (prediction 54), the report fields the spec adds
  // (predictions 58 and 59, decision 77), and the crickets, which the next test holds to account. `attribution.md` tabulates every fixture.
  it('changes the visible shell of the fixtures predictions 58 and 68 name, and of no other', async () => {
    const changed = (await Promise.all(IN_BASE.map(async f => ((await visibleChanges(f)).length ? [f.name] : [])))).flat();
    const named = [...EMERGING_FAMILY, ...names(CLASS_68)];
    expect(changed.filter(n => !named.includes(n))).toEqual([]);
    expect(changed.length).toBeGreaterThan(0);
  }, 60_000); // an aggregate: it builds every fixture of the baseline with crickets off, the first build of each in the file

  it.each(IN_BASE.map(f => [f.name, f] as const))('%s: crickets change it only where one is placed, and each cricket is a prediction 57 cricket', async (_name, f) => {
    const [on, off] = await Promise.all([withCrickets(f), withoutCrickets(f)]);
    const placed = on.union.parts.filter(p => p.name.includes(CRICKET_LABEL));
    const differs = faceChanges(factsOf(off).faces, factsOf(on).faces).length > 0 || edgeChanges(factsOf(off).edgeLengths, factsOf(on).edgeLengths).length > 0;
    expect(differs).toBe(placed.length > 0);
    expect(off.union.parts.some(p => p.name.includes(CRICKET_LABEL))).toBe(false);
  });
});

describe('prediction 49: no fixture gains a Cheek, an Unclassified Edge, a surviving Internal face or a tuck, or changes genus', () => {
  it.each(IN_BASE.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    const head = factsOf(await withCrickets(f)), base = baseOf(f);
    expect(counterGains(base.counters, head.counters)).toEqual([]);
    expect(head.genus).toEqual(base.genus);
  });
});

describe('prediction 50: a single-storey fixture keeps every face identity and plane, every area within 1 cm2 and every Edge kind total within 0.1 cm', () => {
  it.each(IN_BASE.filter(isSingleStorey).map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect(await visibleChanges(f)).toEqual([]);
  });

  it('has a roster of single-storey fixtures, some of which end a wedge early', async () => {
    const single = IN_BASE.filter(isSingleStorey);
    expect(single.length).toBeGreaterThan(50);
    expect((await Promise.all(single.map(endsAWedgeEarly))).some(Boolean)).toBe(true);
  });
});

describe('prediction 51: a fixture\'s top storey keeps every Roof and Gable identity it builds', () => {
  // The identity is the plane (kind, storey, plane): a Roof's plane id is a Building-local number that the plate Rings' own outline renumbers, which is no change to
  // the face. A plane may grow where a lower storey's part that stood above it is now cut, and lose no more than 1 cm2.
  it.each(IN_BASE.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect(topStoreyLosses(baseOf(f).faces, factsOf(await withoutCrickets(f)).faces, topOf(f))).toEqual([]);
  });
});

/** Whether a built fixture ends any wedge earlier than its plan does: a piece or rise whose `farDist` the build shortened. */
async function endsAWedgeEarly(f: ShellFixture): Promise<boolean> {
  const b = await withoutCrickets(f);
  return storeysOf(f).some(n => {
    const final = b.union.plans.find(p => p.storey === n);
    if (!final) throw new Error(`${f.name}: no plan of storey ${n}`);
    const planned = storeyPieces(planStorey(f, n));
    return storeyPieces(final).some((p, i) => p.farDist < planned[i].farDist - SHELL_TOLERANCE_CM);
  });
}

describe('prediction 52: a visible change from a wedge ending early is a finding, not a prediction', () => {
  // The fixtures whose build ends a wedge early are every one that buries a gable piece or rise in a storey above or in its own hip roof. None of them shows it:
  // each keeps its visible shell, unless prediction 58 or 68 names it, whose change is theirs. The roster is read, not assumed to be non-empty.
  it('shows no ending in any fixture that ends a wedge early and is named by neither prediction 58 nor 68', async () => {
    const reads = await Promise.all(IN_BASE.map(async f => {
      const [ends, changes] = await Promise.all([endsAWedgeEarly(f), visibleChanges(f)]);
      return {name: f.name, ends, shows: changes.length > 0};
    }));
    const ending = reads.filter(r => r.ends).map(r => r.name);
    const visible = reads.filter(r => r.ends && r.shows).map(r => r.name);
    expect(ending.length).toBeGreaterThan(10);
    expect(visible.filter(n => !EMERGING_FAMILY.includes(n) && !names(CLASS_68).includes(n))).toEqual([]);
  }, 60_000);
});

/** A rise record as the baseline holds it: every field, and the piece's `farDist`, which the wedge's ending (decision 17) sets, held apart from the rest. */
const RiseRecordSchema = z.looseObject({piece: z.looseObject({farDist: z.number()})});

/** A list of rise records with each piece's `farDist` taken out, and those `farDist`s beside them. */
interface FarDistSplit { rest: unknown[]; farDists: number[] }

function apartFromFarDist(rises: readonly unknown[]): FarDistSplit {
  const records = rises.map(r => RiseRecordSchema.parse(r));
  return {rest: records.map(({piece: {farDist: _, ...piece}, ...rise}) => ({...rise, piece})), farDists: records.map(r => r.piece.farDist)};
}

describe('prediction 53: a rise on a storey with no storey above keeps its band, pitch, limit plane and caps', () => {
  // Read as the prediction lists it: the rise, its limit plane, its caps and its piece's band, planes and wall are equal field by field. The piece's `farDist` is the one
  // field decision 17 sets (the lesser of the wedge's burial depth and its far wall's), so it may only shorten: 9 fixtures' top-storey rises end early in their own hip roof.
  const withRises = IN_BASE.filter(f => baseOf(f).topRises.length > 0);

  it('is read over fixtures whose top storey builds rises', () => {
    expect(withRises.length).toBeGreaterThan(20);
  });

  it.each(withRises.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    const b = await withoutCrickets(f);
    const top = b.union.plans.find(p => p.storey === topOf(f));
    if (!top) throw new Error(`${f.name}: no plan of its top storey`);
    const [head, base] = [apartFromFarDist(JSON.parse(JSON.stringify(top.rises ?? []))), apartFromFarDist(baseOf(f).topRises)];
    expect(head.rest).toEqual(base.rest);
    expect(head.farDists.filter((far, i) => far > base.farDists[i] + 1e-9)).toEqual([]);
  });
});

describe('prediction 54: no output Gable face of storey n lies on a stretch of wall top that storey n + 1 covers', () => {
  // Red where the cricket-residuals note names the class: a coplanar conflict (class 8) is the symptom of a face contested on the flush wall.
  it.each(ROSTER.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect(gablesOnCoveredWallTop(f, (await withCrickets(f)).shell.faces)).toEqual([]);
  });
});

/** Prediction 55: every face of storey n's roof parts whose plan lies inside a cut island's cutter outline (the island inset `CUTTER_INSET_CM`) and stands above the cutter's start, each a line. */
function cutterIntrusions(b: ShellBuild): string[] {
  return b.union.plans.flatMap(plan => {
    if (!plan.cuts.length) return [];
    const cutters = planCut(wasm, plan).cutters;
    const start = plan.plate + CUTTER_INSET_CM + SHELL_TOLERANCE_CM;
    return roofPartFaces(b, plan.storey).flatMap(face => {
      if (Math.max(...face.loops.flat().map(v => v[2])) <= start) return [];
      const loopsOf = face.loops.map((loop): Pt[] => loop.map(v => ({x: v[0], y: v[1]})));
      const upright = Math.abs(face.normal[2]) < 1e-3;
      const inside = cutters.some(cutter => (upright
        ? loopsOf.some(loop => loop.some((a, i) => {
          const c = loop[(i + 1) % loop.length];
          return [0.25, 0.5, 0.75].some(t => insideLoops(cutter, {x: a.x + (c.x - a.x) * t, y: a.y + (c.y - a.y) * t}));
        }))
        : withSections(keep => regionOf(wasm, keep, loopsOf, 'EvenOdd').intersect(regionOf(wasm, keep, cutter, 'EvenOdd')).area() > NEGLIGIBLE_AREA_CM2)));
      return inside ? [`${face.tag.kind} face ${face.id} of storey ${plan.storey} lies inside a cut island's cutter outline`] : [];
    });
  });
}

describe('prediction 55: no output face from storey n\'s roof parts lies inside an island that cuts storey n, deeper than the cutter inset from its outline', () => {
  it.each(ROSTER.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect(cutterIntrusions(await withCrickets(f))).toEqual([]);
  });
});

describe('prediction 57: no fixture\'s shell holds an inverse ridge', () => {
  // Red inside a class of the cricket-residuals note: `GapAligned1` (class 3, a cricket across two islands) and `Seed4Fuzz134h250` and `Seed4Fuzz134h300` (class 4,
  // decision 33's end check at the front end) keep a trough, which `golden.test.ts` also reports as refused goldens.
  it.each(ROSTER.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect(inverseRidgeViolations(await withCrickets(f))).toEqual([]);
  });
});

describe('prediction 58: ShellReport.swallowed names an upper storey only where its plate lies wholly under a lower roof that builds no gable on a wall top it covers', () => {
  it.each(GOLDEN.map(f => [f.name, f] as const))('%s: swallows nothing', async (_name, f) => {
    expect((await withCrickets(f)).shell.report.swallowed).toEqual([]);
  });

  it('names a swallowed island only on a build that stands no gable on a covered wall top', async () => {
    const swallowing: string[] = [];
    for (const f of ROSTER) {
      const b = await withCrickets(f);
      if (!b.shell.report.swallowed.length) continue;
      swallowing.push(f.name);
      expect(gablesOnCoveredWallTop(f, b.shell.faces)).toEqual([]);
    }
    expect(swallowing).toEqual(['SwallowedTower']);
  });

  // The base is no witness of "swallowed today" for the Port fixtures: `PortPokeOut250` and `PortPokeOut300` built a storey-1 roof there, split in two by the lower gable
  // through it, so the head property is the one asserted: the upper storey's roof stands, and the lower S gable is clipped off the wall top the upper storey covers.
  it.each(EMERGING_FAMILY.map(n => [n, fixtureByName(n)] as const))('%s: the upper storey emerges, and the lower S gable is clipped off the wall top it covers', async (_name, f) => {
    const b = await withCrickets(f);
    expect(factsOf(b).faces.some(x => x.kind === 'Roof' && x.storey === 1)).toBe(true);
    expect(gablesOnCoveredWallTop(f, b.shell.faces)).toEqual([]);
    expect((await visibleChanges(f)).length).toBeGreaterThan(0);
  });

  it('TallerUpper, at 30 degrees, keeps its whole gable below the upper storey\'s walls', async () => {
    const f = fixtureByName('TallerUpper');
    const head = factsOf(await withCrickets(f));
    expect(head.faces.filter(x => x.kind === 'Gable' && x.storey === 0).length).toBeGreaterThan(0);
    expect(await visibleChanges(f)).toEqual([]);
  });
});

describe('the seven input@1 replay files commit 9b57d58 deleted (BSA.D416)', () => {
  // A file is restored only where the golden test's own rule calls its fixture C++-replayable: no side but one whole run, on the lattice, and no rise built (BSA.F74).
  // `TallerUpper` keeps its whole gable at 30 degrees and builds no rise, so its input is back (commit d905f8f, byte for byte the base's); the six that clip their S gable at
  // 60 degrees build two rises each, which the C++ port does not, so they stay without one. `golden.test.ts` ties each flag below to the rule, fixture by fixture.
  const manifest = GoldenManifestSchema.parse(JSON.parse(readFileSync(fileURLToPath(new URL('../golden/manifest.json', import.meta.url)), 'utf8')));
  const entryOf = (name: string): GoldenEntry => {
    const entry = manifest.fixtures.find(e => e.fixture === name);
    if (!entry) throw new Error(`no manifest entry ${name}`);
    return entry;
  };

  it('restores TallerUpper\'s, which builds no rise', () => {
    expect(entryOf('TallerUpper')).toMatchObject({cppReplayable: true, input: 'TallerUpper.input.json'});
    expect(existsSync(fileURLToPath(new URL('../golden/TallerUpper.input.json', import.meta.url)))).toBe(true);
  });

  it.each(EMERGING_FAMILY.map(n => [n] as const))('leaves %s without one: it builds a rise', name => {
    expect(entryOf(name)).toMatchObject({cppReplayable: false, reasons: [BUILDS_A_RISE]});
    expect(existsSync(fileURLToPath(new URL(`../golden/${name}.input.json`, import.meta.url)))).toBe(false);
  });
});

describe('prediction 59: ShellReport.stranded is empty on every fixture', () => {
  it.each(ROSTER.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect((await withCrickets(f)).shell.report.stranded).toEqual([]);
  });
});

describe('prediction 67: a multi-storey fixture whose visible shell keeps every face identity, plane and area may change only its raw parts and hidden faces', () => {
  // A multi-storey fixture that predictions 58 and 68 do not name keeps its visible shell (crickets off). A Tuck is two coincident layers in the solid, a hidden face.
  // Red: none. `U8Seed6h300`'s Tuck grows from 6516 to 19548 cm2 (BSA.F126, `ISSUE-building-shell-union-tuck.md`), which is hidden, so this test does not read it.
  const stable = IN_BASE.filter(f => !isSingleStorey(f) && !EMERGING_FAMILY.includes(f.name) && !CLASS_68.includes(f));

  it('has a roster of multi-storey fixtures', () => {
    expect(stable.length).toBeGreaterThan(15);
  });

  it.each(stable.map(f => [f.name, f] as const))('%s', async (_name, f) => {
    expect(await visibleChanges(f)).toEqual([]);
  });
});

describe('prediction 68: a storey whose plate Rings are fewer than the Rings standing on it changes shape over its plate Rings\' plan, and nowhere else', () => {
  const sampled = CLASS_68.filter(f => f.name in BASELINE.fixtures);

  it.each(sampled.map(f => [f.name, f] as const))('%s: its top surface differs from the base\'s only over a plate Rings\' plan of such a storey', async (_name, f) => {
    const base = baseOf(f).topGrid;
    if (!base) throw new Error(`${f.name}: the baseline samples no top surface of it`);
    const head = sampleTopGrid((await withoutCrickets(f)).union.mesh, base);
    const rects = platesFewerThanStanding(f).flatMap(n => plateRects(f, n));
    const outside = topChanges(base, head, 0.1).filter(p => !rects.some(r => inRect(p, r)));
    expect(outside.map(p => `(${p.x}, ${p.y})`)).toEqual([]);
  });

  it('is read over the Court fixtures among others', () => {
    expect(names(CLASS_68)).toEqual(expect.arrayContaining(['Court5Seed1h300', 'Court16Seed1h250', 'Court14Seed7h250', 'SplitCourt1Seed1h250']));
  });
});

/** A face built to stand where a prediction forbids it, so the check that reads it has something to find. */
const planted = (kind: ShellFace['tag']['kind'], part: number, normal: Vec3, loop: Vec3[]): ShellFace =>
  ({id: -1, tag: {kind, storey: 0, wall: -1, plane: -1, part}, normal, offset: 0, loops: [loop], area: 1, sources: []});

describe('the checks can fail (SF.R17): each flags a case built to break it', () => {
  const face = (kind: FaceFact['kind'], area: number, d = 0): FaceFact => ({kind, storey: 0, n: [0, 0, 1], d, area});
  const counters = {survivingInternal: 0, unclassifiedEdges: 0, cheeks: 0, tucks: 0};

  it('faceChanges flags a plane added, a plane removed, a face count changed and an area over 1 cm2, and passes an area within it and a Tuck', () => {
    expect(faceChanges([face('Roof', 100)], [face('Roof', 100.5)])).toEqual([]);
    expect(faceChanges([face('Tuck', 100)], [face('Tuck', 300)])).toEqual([]);
    expect(faceChanges([face('Roof', 100)], [face('Roof', 102)])).toHaveLength(1);
    expect(faceChanges([face('Roof', 100)], [])).toHaveLength(1);
    expect(faceChanges([], [face('Roof', 100)])).toHaveLength(1);
    expect(faceChanges([face('Roof', 100)], [face('Roof', 60), face('Roof', 40)])).toHaveLength(1);
    expect(faceChanges([face('Roof', 100)], [face('Roof', 100, 5)])).toHaveLength(2);
  });

  it('edgeChanges flags a kind total over 0.1 cm and counterGains a counter that rose, not one that fell', () => {
    expect(edgeChanges({Ridge: 100}, {Ridge: 100.05})).toEqual([]);
    expect(edgeChanges({Ridge: 100}, {Ridge: 100.5, Hip: 3})).toHaveLength(2);
    expect(counterGains(counters, {...counters, tucks: 1})).toHaveLength(1);
    expect(counterGains({...counters, tucks: 2}, {...counters, tucks: 1})).toEqual([]);
  });

  it('topStoreyLosses flags a lost plane and a shrunk one, and passes a grown one', () => {
    const top = (kind: FaceFact['kind'], area: number): FaceFact => ({kind, storey: 1, n: [0, 0, 1], d: 0, area});
    expect(topStoreyLosses([top('Roof', 100)], [top('Roof', 400)], 1)).toEqual([]);
    expect(topStoreyLosses([top('Roof', 100)], [top('Roof', 90)], 1)).toHaveLength(1);
    expect(topStoreyLosses([top('Gable', 100)], [], 1)).toHaveLength(1);
    expect(topStoreyLosses([top('Wall', 100)], [], 1)).toEqual([]);
  });

  it('topChanges flags a height beyond its tolerance and a surface that appears, and passes one within it', () => {
    const grid = (heights: (number | null)[]): TopGrid => ({x0: 0, y0: 0, step: 25, nx: 3, ny: 1, heights});
    expect(topChanges(grid([1, 2, null]), grid([1.05, 2, null]), 0.1)).toEqual([]);
    expect(topChanges(grid([1, 2, null]), grid([1, 2.5, 3]), 0.1)).toEqual([{x: 25, y: 0}, {x: 50, y: 0}]);
  });

  it('gablesOnCoveredWallTop flags a Gable face on FrontBlock\'s S wall top, which its storey 1 covers, and not one on its N wall top', async () => {
    const f = covered('FrontBlock');
    const south = planted('Gable', 0, [0, -1, 0], [[0, 0, 250], [1000, 0, 250], [500, 0, 500]]);
    const north = planted('Gable', 0, [0, 1, 0], [[1000, 1000, 250], [0, 1000, 250], [500, 1000, 500]]);
    expect(gablesOnCoveredWallTop(f, [south])).toHaveLength(1);
    expect(gablesOnCoveredWallTop(f, [north])).toEqual([]);
    expect(gablesOnCoveredWallTop(f, (await withCrickets(f)).shell.faces)).toEqual([]);
  });

  it('cutterIntrusions flags a roof face standing inside CutStrip\'s cutter, and not the build\'s own', async () => {
    const b = await withCrickets(covered('CutStrip'));
    const hip = b.union.parts.find(p => p.storey === 0 && p.kind === 'hip');
    if (!hip) throw new Error('CutStrip has no hip solid of storey 0');
    const roof = planted('Roof', hip.id, [0, 0.7071, 0.7071], [[200, 200, 300], [800, 200, 300], [500, 800, 400]]);
    expect(cutterIntrusions({...b, shell: {...b.shell, faces: [...b.shell.faces, roof]}})).toHaveLength(1);
    expect(cutterIntrusions(b)).toEqual([]);
  });

  it('is read over fixtures that cut and fixtures that end a wedge, so those predictions are not vacuous', async () => {
    const cutting = (await Promise.all(ROSTER.map(withCrickets))).filter(b => b.union.plans.some(p => p.cuts.length > 0));
    expect(cutting.length).toBeGreaterThan(5);
  });
});
