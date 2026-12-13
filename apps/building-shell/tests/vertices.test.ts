// The vertex rules (Cell removal decisions 36 to 43): a ShellVertex is exactly a ShellEdge endpoint, with its id, and lists
// its faces alone, sheet by sheet, each fan at its least rotation. The F1 T-point, the F3 face-twice and the C1 pinch are
// held on the builds that found them.
import {describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {VertexRegistry, snapPoint} from '../src/edges.ts';
import type {ShellFace} from '../src/faces.ts';
import {fixtureByName} from '../src/fixture.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {FaceTag, Vec3} from '../src/tags.ts';
import {insideEdges} from '../src/vertices.ts';
import {flushOverReflexFixture} from './robustness-fixtures.ts';
import {dist} from './shell-invariants.ts';
import {HIP_TOUCH_OFF, memoBuilds} from './test-builds.ts';

const build = memoBuilds();

const near = (p: Vec3, q: Vec3): boolean => dist(p, q) <= SHELL_TOLERANCE_CM;
const facesWhere = (b: ShellBuild, pred: (t: FaceTag) => boolean): ShellFace[] => b.shell.faces.filter(f => pred(f.tag));
const is = (kind: FaceTag['kind'], storey: number) => (t: FaceTag): boolean => t.kind === kind && t.storey === storey;

function vertexNear(b: ShellBuild, p: Vec3): ShellBuild['shell']['vertices'][number] {
  const v = b.shell.vertices.find(x => near(x.p, p));
  if (!v) throw new Error(`no vertex at (${p})`);
  return v;
}

/** The lexicographically least rotation of a list, found by trying every rotation: the oracle for the fan's order. */
function leastRotationOf(xs: readonly number[]): number[] {
  const rotations = xs.map((_, k) => [...xs.slice(k), ...xs.slice(0, k)]);
  return rotations.reduce((best, r) => {
    const i = r.findIndex((x, k) => x !== best[k]);
    return i >= 0 && r[i] < best[i] ? r : best;
  });
}

const ROSTER = ['SingleStoreyT', 'Overhang', 'OverhangApexOnEave', 'ValleyWingsPierced', 'Courtyard'] as const;

describe('the vertex set (decision 36)', () => {
  it.each(ROSTER)('%s: is exactly the ShellEdge endpoints, each at its own id and grid position, listing faces alone', async name => {
    const b = await build(fixtureByName(name));
    const ends = new Set(b.shell.edges.flatMap(e => e.v));
    expect(b.shell.vertices.map(v => v.id)).toEqual([...b.shell.vertices.keys()]);
    expect(new Set(b.shell.vertices.map(v => v.id))).toEqual(ends);
    for (const e of b.shell.edges) {
      expect(b.shell.vertices[e.v[0]].p).toEqual(snapPoint(e.a));
      expect(b.shell.vertices[e.v[1]].p).toEqual(snapPoint(e.b));
    }
    for (const v of b.shell.vertices) expect(Object.keys(v).sort()).toEqual(['faces', 'id', 'p']);
  });
});

describe('a fan at its least rotation (decision 39)', () => {
  it('lists the pinched west roof face twice at (70, 70, 320), where one face meets the vertex twice, from the least rotation of the fan', async () => {
    const b = await build(HIP_TOUCH_OFF);
    const x = vertexNear(b, [70, 70, HIP_TOUCH_OFF.storeyHeight + 70]);
    const west = facesWhere(b, is('Roof', 0)).filter(f => near(f.normal, [-Math.SQRT1_2, 0, Math.SQRT1_2]));
    expect(west).toHaveLength(1);
    expect(x.faces.filter(f => f === west[0].id)).toHaveLength(2);
    expect(x.faces).toEqual(leastRotationOf(x.faces));
  });
});

describe('F1: a ShellEdge end inside another ShellEdge is a T-point', () => {
  it("is listed inside storey 0's hip at storey 1's corner (70, 70, 320), off the lattice, which the hip passes through", async () => {
    const b = await build(HIP_TOUCH_OFF);
    const X: Vec3 = [70, 70, HIP_TOUCH_OFF.storeyHeight + 70];
    const x = vertexNear(b, X);
    const hips = b.shell.edges.filter(e => e.kind === 'Hip' && e.faces.every(f => is('Roof', 0)(b.shell.faces[f].tag))
      && Math.abs(e.a[0] - e.a[1]) <= SHELL_TOLERANCE_CM && Math.abs(e.b[0] - e.b[1]) <= SHELL_TOLERANCE_CM);
    const through = hips.filter(e => !near(e.a, X) && !near(e.b, X) && Math.min(e.a[0], e.b[0]) < 70 && Math.max(e.a[0], e.b[0]) > 70);
    expect(through).toHaveLength(1);
    expect(b.shell.edges.filter(e => e.v.includes(x.id)).length).toBeGreaterThan(0);
    const reg: VertexRegistry = {positions: b.shell.vertices.map(v => v.p), origins: [], byKey: new Map()};
    const inside = insideEdges(b.edges, reg);
    expect(inside[x.id]).toEqual([through[0].id]);
    expect(inside.flatMap((edges, id) => (edges.length && id !== x.id ? [id] : []))).toEqual([]);
    for (const f of through[0].faces) expect(x.faces).toContain(f);
  });
});

describe('F3: a face meeting a vertex twice', () => {
  it("names storey 0's pinched west roof face twice at (70, 70, 320)", async () => {
    const b = await build(HIP_TOUCH_OFF);
    const x = vertexNear(b, [70, 70, HIP_TOUCH_OFF.storeyHeight + 70]);
    const west = facesWhere(b, is('Roof', 0)).filter(f => near(f.normal, [-Math.SQRT1_2, 0, Math.SQRT1_2]));
    expect(west).toHaveLength(1);
    expect(x.faces.filter(f => f === west[0].id).length).toBe(2);
  });
});

describe('C1: an upper wall flush over a lower reflex corner pinches one vertex into two sheets (journal decision 110)', () => {
  it.each([250, 300])("lists FlushOverReflex's pinch faces sheet by sheet at %i cm storeys, the sheets in order of lowest face id", async h => {
    const b = await build({...flushOverReflexFixture(h), name: `FlushOverReflex${h}`});
    const tag = (id: number): FaceTag => b.shell.faces[id].tag;
    const below = (id: number): boolean => (tag(id).kind === 'Wall' && tag(id).storey === 0) || tag(id).kind === 'Underside';
    const v = b.shell.vertices.filter(x => near(x.p, [300, 300, h]));
    expect(v, `one vertex at (300, 300, ${h})`).toHaveLength(1);
    const sheets = [v[0].faces.filter(below), v[0].faces.filter(id => !below(id))];
    expect(sheets.map(s => s.length > 0)).toEqual([true, true]);
    const [first, second] = [...sheets].sort((a, c) => Math.min(...a) - Math.min(...c));
    expect(v[0].faces).toEqual([...first, ...second]);
  });
});
