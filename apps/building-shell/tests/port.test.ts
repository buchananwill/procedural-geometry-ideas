// The C++ port's two in-game regressions, as Ring-authored fixtures (`PORT_FIXTURES`): spec decision 32's invariants,
// each defect's assertions, and the full measured topology pinned as reference data for the port.
import {beforeAll, describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {PORT_FIXTURES, ShellFixture} from '../src/fixture.ts';
import {CONVENTION_ROOF_LINES_CUT, ShellBuild, ShellReport, buildShellDetailed} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {ClassedPinTable, pinnedOutcome} from './pin-table.ts';
import {dist, invariantViolations} from './shell-invariants.ts';

const TAN60 = Math.sqrt(3);

const builds = new Map<string, ShellBuild>();
beforeAll(async () => {
  for (const f of PORT_FIXTURES) builds.set(f.name, await buildShellDetailed(f));
}, 60_000);
const get = (name: string): ShellBuild => {
  const b = builds.get(name);
  if (!b) throw new Error(`no shell built for ${name}`);
  return b;
};
const near = (p: Vec3, q: Vec3): boolean => dist(p, q) <= SHELL_TOLERANCE_CM;

/** A port fixture's measured topology: its record counts, its genus and its report. */
interface PortPin {
  genus: number;
  faces: number;
  edges: number;
  netEdges: number;
  cells: number;
  vertices: number;
  report: ShellReport;
}

const report = (r: Partial<ShellReport> & Pick<ShellReport, 'conflicts' | 'partialCells'>): ShellReport => ({
  survivingInternal: 0, unclassifiedEdges: 0, cheeks: 0, tucks: 0, newEdgeKinds: [], newConventions: [CONVENTION_ROOF_LINES_CUT], droppedRings: [], swallowed: [], ...r,
});

/** The port fixtures' names, as `PORT_FIXTURES` lists them. */
const PORT_NAMES = ['PortNarrowUpper300', 'PortNarrowUpperGabled300', 'PortPokeOut300', 'PortPokeOut250'] as const;
type PortName = typeof PORT_NAMES[number];

/**
 * Measured at WP3.6, and re-measured under covered-storey roofs predictions 54 and 58 (amended 2026-12-12, BSA.D372): the lower
 * S gable is clipped off the stretch of wall top the upper storey covers, so the lower S wall's bands are rises, the upper
 * storey emerges instead of being swallowed, and no Wall over Gable conflict stands (54). The four fixtures build rises, so none
 * is C++-replayable any more (gable rise decision 17), and these counts are no longer the port's reference data.
 */
const PINS: Record<PortName, PortPin> = {
  PortNarrowUpper300: {genus: 0, faces: 20, edges: 40, netEdges: 1095, cells: 546, vertices: 550, report: report({conflicts: [], partialCells: 108})},
  PortNarrowUpperGabled300: {genus: 0, faces: 20, edges: 41, netEdges: 1101, cells: 548, vertices: 554, report: report({conflicts: [], partialCells: 104})},
  PortPokeOut300: {genus: 0, faces: 24, edges: 51, netEdges: 1115, cells: 556, vertices: 560, report: report({conflicts: [], partialCells: 110})},
  PortPokeOut250: {genus: 0, faces: 24, edges: 51, netEdges: 1000, cells: 500, vertices: 501, report: report({conflicts: [], partialCells: 98})},
};

/**
 * WP3.6 measured PortPokeOut250's raw Manifold union keeping storey 1's wall-prism top and hip-solid bottom as two
 * coincident opposite Internal triangles each, over x 455.66 to 500 at the plate z = 500. Since WP3.7 the cleaning
 * removes them as a zero-volume sheet, so no port fixture carries a known violation; the table stays for the next.
 */
const KNOWN_VIOLATIONS: ClassedPinTable<PortName> = {};

it("leaves PortPokeOut250 no pillow to remove: the upper storey's hip solid no longer meets its wall prism at the plate (prediction 58)", () => {
  expect(get('PortPokeOut250').union.clean.sheetTris).toBe(0);
});

/** The port fixture of each name. */
const portFixture = (name: PortName): ShellFixture => {
  const f = PORT_FIXTURES.find(x => x.name === name);
  if (!f) throw new Error(`no port fixture named ${name}`);
  return f;
};

it('lists every port fixture by name', () => {
  expect(PORT_FIXTURES.map(f => f.name)).toEqual([...PORT_NAMES]);
});

describe.each(PORT_NAMES.map(name => [name, portFixture(name)] as const))('%s', (name, f) => {
  it("keeps spec decision 32's invariants, with its genus as measured", () => {
    expect(invariantViolations(get(name), {genus: PINS[name].genus, cheeks: 0})).toEqual(pinnedOutcome(KNOWN_VIOLATIONS, name));
  });

  it('has its pinned topology and report (reference data for the C++ port)', () => {
    const {shell, union} = get(name);
    const {report: want, ...counts} = PINS[name];
    expect({
      genus: union.genus, faces: shell.faces.length, edges: shell.edges.length, netEdges: shell.netEdges.length,
      cells: shell.cells.length, vertices: shell.vertices.length,
    }).toEqual(counts);
    expect(shell.report).toEqual(want);
    expect(f.storeyHeight).toBe(name.endsWith('250') ? 250 : 300);
  });
});

// Defects 1 and 2 as predictions 54 and 58 (amended) change them. Storey 1 now emerges over the lower roof rather than being swallowed.
describe.each([
  ['PortNarrowUpper300', 323564.07, 36435.94],
  ['PortNarrowUpperGabled300', 323564.07, 36435.94],
] as const)('%s: defect 1, the lower roof tiled around the upper storey', (name, lowerPlan, upperPlan) => {
  it(`tiles the lower roof with storey 0's Roof Cells, plan area ${lowerPlan}, and storey 1's Roof stands over the other ${upperPlan}`, () => {
    const {shell} = get(name);
    const roof0 = new Set(shell.faces.filter(x => x.tag.kind === 'Roof' && x.tag.storey === 0).map(x => x.id));
    const plan = shell.cells.filter(c => roof0.has(c.face)).reduce((s, c) =>
      s + Math.abs(c.polygon.reduce((a, p, i) => { const q = c.polygon[(i + 1) % c.polygon.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, 0);
    expect(Math.abs(plan - lowerPlan)).toBeLessThan(0.05);
    const roof1 = shell.faces.filter(x => x.tag.kind === 'Roof' && x.tag.storey === 1).reduce((s, f) => s + f.area * Math.abs(f.normal[2]), 0);
    expect(Math.abs(roof1 - upperPlan)).toBeLessThan(0.05);
    expect(plan + roof1).toBeCloseTo(360000, 1);
  });
});

describe.each([
  ['PortPokeOut300', 300, 150, 450],
  ['PortPokeOut250', 250, 100, 500],
] as const)('%s: defect 2, the lower rises', (name, h, x0, x1) => {
  it(`has the rises' Ridges at x = ${x0 / 2} and x = ${x1 + (600 - x1) / 2}, ${x0 / 2} cm long at z = ${(h + (x0 / 2) * TAN60).toFixed(1)}, and no lower Ridge at x = 300`, () => {
    const {shell} = get(name);
    const z = h + (x0 / 2) * TAN60;
    const lower = shell.edges.filter(e => e.kind === 'Ridge' && e.faces.every(fi => shell.faces[fi].tag.storey === 0));
    expect(lower).toHaveLength(2);
    const has = (p: Vec3, q: Vec3): boolean => lower.some(r => (near(r.a, p) && near(r.b, q)) || (near(r.a, q) && near(r.b, p)));
    expect(has([x0 / 2, 0, z], [x0 / 2, x0 / 2, z])).toBe(true);
    expect(has([x1 + (600 - x1) / 2, x0 / 2, z], [x1 + (600 - x1) / 2, 0, z])).toBe(true);
  });

  it(`keeps storey 1's Wall faces on x = ${x0} and x = ${x1}, from the lower plate at ${h} up to the upper plate`, () => {
    const {shell} = get(name);
    for (const [x, nx] of [[x0, -1], [x1, 1]] as const) {
      const walls = shell.faces.filter(fc => fc.tag.kind === 'Wall' && fc.tag.storey === 1 && Math.abs(fc.normal[0] - nx) < 1e-9 && Math.abs(fc.offset - nx * x) <= SHELL_TOLERANCE_CM);
      expect(walls, `Wall on x = ${x}`).toHaveLength(1);
      const zs = walls[0].loops.flat().map(p => p[2]);
      expect(Math.min(...zs)).toBeCloseTo(h, 6);
      expect(Math.max(...zs)).toBeCloseTo(2 * h, 6);
    }
  });
});
