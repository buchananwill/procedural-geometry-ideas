// Spec decision 15 as amended (journal decision 111, F41): the imprint cuts the union along every winner boundary
// before any tag is decided, so every output triangle lies wholly within one winning region. The invariant runs on
// every fixture and on the robustness sets; the 300 cm cases a corner probe found mislabelled are named regressions.
import {beforeAll, describe, expect, it} from 'vitest';
import {SHELL_FIXTURES, STOREY_HEIGHT_CM, ShellFixture, ring} from '../src/fixture.ts';
import {getManifold} from '../src/manifold.ts';
import {makeRegionModel} from '../src/regions.ts';
import {FaceTag} from '../src/tags.ts';
import {ShellUnion, retagPass, taggedArea, unionParts, unionShell} from '../src/union.ts';
import {REVIEWER_STOREY_HEIGHT_CM, randomFixtures, sweepFixtures} from './robustness-fixtures.ts';
import {AREA_TOL} from './shell-invariants.ts';
import {winningRegionViolations} from './winning-regions.ts';

const kindOf = (kind: FaceTag['kind'], storey: number) => (t: FaceTag): boolean => t.kind === kind && t.storey === storey;

/** Every robustness case, as the robustness gate runs them: the pitch sweep and seed 1's 80 random fixtures. */
const robustnessCases = (h: number): ShellFixture[] => [...sweepFixtures(h), ...randomFixtures(1, 80, h)];

/**
 * The cases the imprint cuts, as measured. At 300 cm: the four a corner probe found mislabelled (P36.089u, P39.376u,
 * P49.583u, P55.984u), and P30.380u and P31.937u, whose straddling triangles the centroid happened to tag right. At
 * 250: P45.085u. Among the fixtures, NarrowUpperStoreyGabled alone (F41). Fuzz47 was cut at both heights until gable
 * rise decision 3 (WP-G2, journal decision 206) made its contested wall a hip with a rise: it needs no cut now, and its
 * test below holds that.
 */
// Covered-storey roofs decision 14 as BSA.D375 amends it: a gable that would stand through the storey above no longer stands on
// the covered stretch, so the coplanar Wall over Gable that some of these cases had is gone: the imprint cuts four cases at 300
// cm now (it cut six) and none at 250 (it cut P45.085u). A gable that stays under the storey above is kept, and its cases still need it.
const IMPRINTED: Record<number, string[]> = {
  300: ['P30.380u', 'P31.937u', 'P36.089u', 'P39.376u'],
  250: [],
};

/** The 300 cm cases the corner probe found mislabelled (journal decision 111), Fuzz47 apart since WP-G2, which still need the imprint. */
const REGRESSIONS = ['P36.089u', 'P39.376u'];

/** The two of those the clip of decision 14 cures: their gable would stand through the storey above. */
const CURED_REGRESSIONS = ['P49.583u', 'P55.984u'];

/** The region invariant's verdict on the same union with the imprint left out: cleaned, then re-tagged as it stands. */
async function withoutImprint(u: ShellUnion): Promise<string[]> {
  const wasm = await getManifold();
  const bare = unionParts(wasm, u.parts, u.tags.planes);
  const {triTags} = retagPass(u.label, bare.mesh, makeRegionModel(u.parts, u.tags));
  return winningRegionViolations({...u, mesh: bare.mesh, triTags});
}

describe('the imprint on the fixtures (spec decision 15 as amended)', () => {
  const results = new Map<string, ShellUnion>();
  beforeAll(async () => {
    for (const f of SHELL_FIXTURES) results.set(f.name, await unionShell(f));
  }, 120_000);
  const get = (name: string): ShellUnion => {
    const u = results.get(name);
    if (!u) throw new Error(`no union built for ${name}`);
    return u;
  };

  it.each(SHELL_FIXTURES.map(f => [f.name]))('%s: every output triangle lies within one winning region, tagged its winner', name => {
    expect(winningRegionViolations(get(name))).toEqual([]);
  });

  // Covered-storey roofs predictions 54 and 58 (amended): NarrowUpperStoreyGabled, the one fixture the imprint cut (F41), has no
  // Wall over Gable on y = 0 now, since the lower gable is clipped off the covered stretch.
  it('cuts no fixture, and leaves NarrowUpperStoreyGabled closed', () => {
    expect(SHELL_FIXTURES.filter(f => get(f.name).imprint.added > 0).map(f => f.name)).toEqual([]);
    const u = get('NarrowUpperStoreyGabled');
    expect({status: u.status, closed: u.closed, genus: u.genus}).toEqual({status: 'NoError', closed: true, genus: 0});
  });

  it("gives NarrowUpperStoreyGabled storey 1's Wall 50000 on y = 0 and storey 0's Gable 34641 (F41, as prediction 58 changes it)", () => {
    const u = get('NarrowUpperStoreyGabled');
    expect(Math.abs(taggedArea(u, kindOf('Wall', 1)) - (200 * STOREY_HEIGHT_CM + 2 * 18042.2))).toBeLessThan(AREA_TOL);
    expect(Math.abs(taggedArea(u, kindOf('Gable', 0)) - 2 * 17320.51)).toBeLessThan(AREA_TOL);
  });

  it('needs no imprint: NarrowUpperStoreyGabled does not straddle without it (prediction 54)', async () => {
    expect((await withoutImprint(get('NarrowUpperStoreyGabled'))).some(v => v.includes('straddles'))).toBe(false);
  });
});

describe.each([REVIEWER_STOREY_HEIGHT_CM, STOREY_HEIGHT_CM])('the imprint on the robustness sets at %i cm storeys', h => {
  const cases = robustnessCases(h);
  const results = new Map<string, ShellUnion>();
  beforeAll(async () => {
    for (const f of cases) results.set(f.name, await unionShell(f));
  }, 300_000);

  it('runs every sweep and random case', () => {
    expect(results.size).toBe(660);
  });

  it('keeps every output triangle within one winning region, tagged its winner, in every case', () => {
    const found = [...results.values()].flatMap(u => winningRegionViolations(u));
    expect(found).toEqual([]);
  });

  it('cuts exactly the measured cases, each left a closed manifold of genus 0', () => {
    const cut = [...results.values()].filter(u => u.imprint.added > 0);
    expect(cut.map(u => u.label).sort()).toEqual(IMPRINTED[h]);
    for (const u of cut) expect({label: u.label, status: u.status, closed: u.closed, genus: u.genus}).toEqual({label: u.label, status: 'NoError', closed: true, genus: 0});
  });
});

describe('the corner probe\'s mislabelled cases (journal decision 111): named regressions at 300 cm', () => {
  const all = robustnessCases(REVIEWER_STOREY_HEIGHT_CM);
  it.each(REGRESSIONS)('%s: straddles without the imprint; with it, is cut and every triangle lies within one region', async name => {
    const f = all.find(c => c.name === name);
    if (!f) throw new Error(`no robustness case ${name}`);
    const u = await unionShell(f);
    expect((await withoutImprint(u)).some(v => v.includes('straddles'))).toBe(true);
    expect(u.imprint.split).toBeGreaterThan(0);
    expect(u.closed).toBe(true);
    expect(winningRegionViolations(u)).toEqual([]);
  });

  it.each(CURED_REGRESSIONS)('%s: no longer straddles without the imprint (decision 14), is cut by none, and every triangle lies within one region', async name => {
    const f = all.find(c => c.name === name);
    if (!f) throw new Error(`no robustness case ${name}`);
    const u = await unionShell(f);
    expect((await withoutImprint(u)).some(v => v.includes('straddles'))).toBe(false);
    expect(u.imprint.added).toBe(0);
    expect(u.closed).toBe(true);
    expect(winningRegionViolations(u)).toEqual([]);
  });

  // WP-G2 (gable rise decision 3, journal decision 206): Fuzz47's contested wall, a whole-wall gable until then, is a hip
  // with a rise. The straddle the imprint cut was on that gable; the rise leaves none, so nothing is cut, and every
  // triangle still lies within one region.
  it('Fuzz47: builds a rise where its contested gable stood, needs no imprint cut, and every triangle lies within one region', async () => {
    const f = all.find(c => c.name === 'Fuzz47');
    if (!f) throw new Error('no robustness case Fuzz47');
    const u = await unionShell(f);
    expect(u.plans.some(p => p.rises?.length)).toBe(true);
    expect(u.imprint.added).toBe(0);
    expect((await withoutImprint(u)).some(v => v.includes('straddles'))).toBe(false);
    expect(u.closed).toBe(true);
    expect(winningRegionViolations(u)).toEqual([]);
  });
});

/**
 * Journal decision 122, F-A: the combined reviewer's off-centre cases (probe A), storey 0 `[0,0,600,600]` gabled on
 * y = 0 at 60 degrees under a gabled storey 1. With the imprint left out, seven sample points per triangle found no
 * straddle in these three, and a dense check did; the exact polygon test finds it.
 */
const offCentre = (name: string, upper: [number, number, number, number]): ShellFixture => ({
  name, cellSize: 50, storeyHeight: STOREY_HEIGHT_CM,
  rings: [ring([0, 0, 600, 600], 0, 1, 60, {S: {form: 'gable'}}), ring(upper, 1, 1, 45, {S: {form: 'gable'}})],
});

describe.each([
  ['OffE60', [150, 0, 250, 200]], ['OffF60', [160, 0, 290, 200]], ['OffG60', [350, 0, 450, 200]],
] as const)("F-A's reproducer %s", (name, upper) => {
  it('no longer straddles without the imprint (prediction 54: no Gable stands on the covered stretch); every triangle lies within one region', async () => {
    const u = await unionShell(offCentre(name, [...upper]));
    expect((await withoutImprint(u)).some(v => v.includes('straddles'))).toBe(false);
    expect(u.imprint.added).toBe(0);
    expect(winningRegionViolations(u)).toEqual([]);
  });
});
