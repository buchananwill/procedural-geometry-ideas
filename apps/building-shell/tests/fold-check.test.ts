// The per-storey fold check of `invariantViolations` (BSA.D412, BSA.F136): a plan point under more than one Roof layer of
// one storey, or a Roof triangle that faces down. A building that stacks one storey's roof under another's is not a fold.
import {describe, expect, it} from 'vitest';
import {fixtureByName} from '../src/fixture.ts';
import type {ShellUnion} from '../src/union.ts';
import {foldViolations} from './roof-coverage.ts';
import {memoBuilds} from './test-builds.ts';

const build = memoBuilds();
const stacked = async (): Promise<ShellUnion> => (await build(fixtureByName('BridgeOverBlock'))).union;

describe('foldViolations', () => {
  it("finds no fold in BridgeOverBlock, whose block's roof lies under the bridge's roof", async () => {
    expect(foldViolations(await stacked())).toEqual([]);
  });

  // Eight more than before the crickets (and 8 more face-down triangles) (covered-storey roofs decision 26): the two crickets on the towers' inner walls cut eight more Roof triangles.
  it("finds BridgeOverBlock's 14430 plan points under two Roof layers once its Roofs are read as one storey's", async () => {
    const u = await stacked();
    const oneStorey: ShellUnion = {...u, triTags: u.triTags.map(t => ({...t, storey: 0}))};
    expect(foldViolations(oneStorey)).toEqual(['storey 0: 14430 plan points under more than one Roof layer, the first (233.33, 167.24) at z 346.56 / 846.56']);
  });

  it("finds each storey's Roof triangles that face down when every triangle is wound the other way", async () => {
    const u = await stacked();
    const {tris} = u.mesh;
    const reversed = tris.map((_, i) => tris[i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1]);
    expect(foldViolations({...u, mesh: {...u.mesh, tris: reversed}})).toEqual([
      'storey 0: 24 Roof triangles face down, the first with its plan centroid at (233.33, 167.24)',
      'storey 2: 10 Roof triangles face down, the first with its plan centroid at (166.67, 100.00)',
    ]);
  });
});
