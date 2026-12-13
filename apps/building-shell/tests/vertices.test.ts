// The vertex rules (Cell removal decisions 36 to 43): a ShellVertex is exactly a ShellEdge endpoint, with its id, and lists
// its faces alone, sheet by sheet, each fan at its least rotation. The F1 T-point, the F5 across sheet, the F3 face-twice
// and the C1 pinch are held on the builds that found them.
import {describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {VertexRegistry, edgesAtVertex, meshOrigin, snapPoint, vertexAt, vertexFans} from '../src/edges.ts';
import {fixtureByName} from '../src/fixture.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {FaceTag, Vec3} from '../src/tags.ts';
import {ShellVertex, insideEdges} from '../src/vertices.ts';
import {cornersAt, fanOrderViolations} from './fan-order.ts';
import {HIP_TOUCH_OFF, UPPER_U_EDGE_CONTACT, flushOverReflexFixture, nudgeFixtures, pitchEndFixtures} from './robustness-fixtures.ts';
import {facesWhere, is, near, vertexNear} from './shell-queries.ts';
import {memoBuilds} from './test-builds.ts';

const build = memoBuilds();

/** The registry of a build's vertices: each ShellVertex's position, registered in id order. */
function registryOf(b: ShellBuild): VertexRegistry {
  const reg: VertexRegistry = {positions: [], origins: [], byKey: new Map()};
  for (const v of b.shell.vertices) vertexAt(reg, v.p, meshOrigin(v.id, v.p));
  return reg;
}

/** The faces every triangle fan at the manifold's vertices at `p` reaches. */
function fanFacesAt(b: ShellBuild, p: Vec3): number[] {
  const {positions} = b.union.mesh;
  const at = Array.from({length: positions.length / 3}, (_, i) => i)
    .filter(i => near(snapPoint([positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]), p));
  return at.flatMap(vertex => vertexFans(b.union, b.faces, vertex).flatMap(fan => fan.faces));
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

describe('a fan at its least rotation (decision 39) and a face meeting a vertex twice (F3)', () => {
  it("lists storey 0's pinched west roof face twice at (70, 70, 320), the fan from its least rotation", async () => {
    const b = await build(HIP_TOUCH_OFF);
    const x = vertexNear(b, [70, 70, HIP_TOUCH_OFF.storeyHeight + 70]);
    const west = facesWhere(b, is('Roof', 0)).filter(f => near(f.normal, [-Math.SQRT1_2, 0, Math.SQRT1_2]));
    expect(west.map(f => f.id)).toEqual([5]);
    // Faces 5 and 6 are storey 0's west and south roof faces, 9 and 10 storey 1's south and east walls (the cricket on the footprint's E wall adds faces, so the ids differ from before U3's: 9 and 11).
    expect(x.faces).toEqual([5, 6, 5, 10, 9]);
  });
});

describe('F1: a ShellEdge end inside another ShellEdge is a T-point', () => {
  it("is listed inside storey 0's hip at storey 1's corner (70, 70, 320), which the hip passes through", async () => {
    const b = await build(HIP_TOUCH_OFF);
    const X: Vec3 = [70, 70, HIP_TOUCH_OFF.storeyHeight + 70];
    const x = vertexNear(b, X);
    const hips = b.shell.edges.filter(e => e.kind === 'Hip' && e.faces.every(f => is('Roof', 0)(b.shell.faces[f].tag))
      && Math.abs(e.a[0] - e.a[1]) <= SHELL_TOLERANCE_CM && Math.abs(e.b[0] - e.b[1]) <= SHELL_TOLERANCE_CM);
    const through = hips.filter(e => !near(e.a, X) && !near(e.b, X) && Math.min(e.a[0], e.b[0]) < 70 && Math.max(e.a[0], e.b[0]) > 70);
    expect(through).toHaveLength(1);
    expect(edgesAtVertex(b.shell.edges, x.id).length).toBeGreaterThan(0);
    const inside = insideEdges(b.edges, registryOf(b));
    expect(inside[x.id]).toEqual([through[0].id]);
    expect(inside.flatMap((edges, id) => (edges.length && id !== x.id ? [id] : []))).toEqual([]);
    for (const f of through[0].faces) expect(x.faces).toContain(f);
  });
});

describe('F5: a vertex inside a ShellEdge that no fan at it reaches lists that ShellEdge\'s two faces as their own sheet', () => {
  // WP5's review: storey 1's band touches storey 0 only along storey 0's north eave, y = 400 at z = 250, and its Underside
  // (face 10) runs straight past the U's inner corners there, so each corner lies inside the SoffitJunction between
  // storey 0's north Wall (face 3) and that Underside, which the fans at the corner (6, 11, 9 and 6, 13, 11) never reach.
  it.each([
    [[200, 400, 250], [3, 10, 6, 11, 9]],
    [[800, 400, 250], [3, 10, 6, 13, 11]],
  ] as const)('UpperUJoinedByEdgeContact at %j lists %j', async (p, faces) => {
    const b = await build(UPPER_U_EDGE_CONTACT);
    expect(fanFacesAt(b, [...p])).not.toContain(3);
    expect(fanFacesAt(b, [...p])).not.toContain(10);
    expect(vertexNear(b, [...p]).faces).toEqual(faces);
  }, 60_000);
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
    // Faces 4 and 5 are storey 0's walls and 17 storey 1's underside; 10 and 11 are storey 0's roof faces and 16 storey 1's wall.
    expect(v[0].faces).toEqual([4, 5, 17, 10, 16, 11]);
  });
});

describe('decision 39 as an invariant (BSA.D416): each vertex lists its faces counter-clockwise seen from outside', () => {
  /** `b` with vertex `id`'s faces replaced. */
  const listing = (b: ShellBuild, id: number, faces: number[]): Pick<ShellBuild, 'shell'> =>
    ({shell: {...b.shell, vertices: b.shell.vertices.map(v => (v.id === id ? {...v, faces} : v))}});
  const BUILDS: [string, () => Promise<ShellBuild>][] = [
    ...ROSTER.map((name): [string, () => Promise<ShellBuild>] => [name, () => build(fixtureByName(name))]),
    ['HipTouchOff (F3, a face twice)', () => build(HIP_TOUCH_OFF)],
    ['UpperUJoinedByEdgeContact (F5, across sheets)', () => build(UPPER_U_EDGE_CONTACT)],
    ['FlushOverReflex300 (C1, two sheets)', () => build({...flushOverReflexFixture(300), name: 'FlushOverReflex300'})],
  ];

  it.each(BUILDS)('%s: every vertex is in order', async (_, make) => {
    expect(fanOrderViolations(await make())).toEqual([]);
  });

  it('accepts a fan at its least rotation, and refuses it from another rotation, reversed or with two of its faces swapped (decision 39)', async () => {
    const b = await build(HIP_TOUCH_OFF);
    const x = vertexNear(b, [70, 70, HIP_TOUCH_OFF.storeyHeight + 70]);
    expect(x.faces).toEqual([5, 6, 5, 10, 9]);
    expect(fanOrderViolations(listing(b, x.id, [5, 6, 5, 10, 9]))).toEqual([]);
    expect(fanOrderViolations(listing(b, x.id, [10, 9, 5, 6, 5]))).toEqual([`vertex ${x.id} lists faces 10,9,5,6,5 not each sheet at its least rotation`]);
    expect(fanOrderViolations(listing(b, x.id, [9, 10, 5, 6, 5]))).toEqual([`vertex ${x.id} lists faces 9,10,5,6,5 out of counter-clockwise order`]);
    expect(fanOrderViolations(listing(b, x.id, [5, 6, 5, 9, 10]))).toHaveLength(1);
  });

  it('refuses a vertex whose sheets are not in order of their lowest face id (decision 38)', async () => {
    const b = await build({...flushOverReflexFixture(300), name: 'FlushOverReflex300'});
    const x = vertexNear(b, [300, 300, 300]);
    expect(x.faces).toEqual([4, 5, 17, 10, 16, 11]);
    expect(fanOrderViolations(listing(b, x.id, [10, 16, 11, 4, 5, 17]))).toEqual([`vertex ${x.id} lists faces 10,16,11,4,5,17 not in order of the sheets' lowest face id`]);
  });

  it("refuses a T-point's extra sheet with its higher face first, and with the sheets out of order (decisions 38 and 40)", async () => {
    const b = await build(UPPER_U_EDGE_CONTACT);
    const x = vertexNear(b, [200, 400, 250]);
    expect(x.faces).toEqual([3, 10, 6, 11, 9]);
    expect(fanOrderViolations(listing(b, x.id, [10, 3, 6, 11, 9]))).toEqual([`vertex ${x.id} lists faces 10,3,6,11,9 not each sheet at its least rotation`]);
    expect(fanOrderViolations(listing(b, x.id, [6, 11, 9, 3, 10]))).toEqual([`vertex ${x.id} lists faces 6,11,9,3,10 not in order of the sheets' lowest face id`]);
  });

  /** Every order of `items`. */
  const orders = <T>(items: readonly T[]): T[][] =>
    items.length <= 1 ? [[...items]] : items.flatMap((x, i) => orders([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [x, ...rest]));

  it.each([
    ['ApexEdge5', () => nudgeFixtures().find(f => f.name === 'ApexEdge5')],
    ['G5.86h250', () => pitchEndFixtures().find(f => f.name === 'G5.86h250')],
  ])('%s: refuses every other order of the faces at each clustered vertex, whose rays are all under 0.02 cm (BSA.D417)', async (_, fixture) => {
    const f = fixture();
    if (!f) throw new Error('no such fixture');
    const b = await build(f);
    const shortest = (v: ShellVertex): number => Math.min(...v.faces.flatMap(id => cornersAt(b.shell.faces[id], v.p).flatMap(c => [Math.hypot(...c.back), Math.hypot(...c.forward)])));
    const clustered = b.shell.vertices.filter(v => v.faces.length >= 3 && v.faces.length <= 6 && new Set(v.faces).size === v.faces.length && shortest(v) < 0.02);
    expect(clustered.length).toBeGreaterThan(0);
    for (const v of clustered) {
      expect(fanOrderViolations(listing(b, v.id, v.faces)), `vertex ${v.id} as built`).toEqual([]);
      for (const faces of orders(v.faces).filter(o => o.join() !== v.faces.join())) {
        expect(fanOrderViolations(listing(b, v.id, faces)), `vertex ${v.id} listed ${faces}`).toHaveLength(1);
      }
    }
  });

  it('refuses a swapped pair at every vertex of the Courtyard that lists four faces or more in one sheet', async () => {
    const b = await build(fixtureByName('Courtyard'));
    const fans = b.shell.vertices.filter(v => v.faces.length >= 4 && new Set(v.faces).size === v.faces.length);
    expect(fans.length).toBeGreaterThan(0);
    for (const v of fans) expect(fanOrderViolations(listing(b, v.id, [v.faces[1], v.faces[0], ...v.faces.slice(2)])), `vertex ${v.id}`).toHaveLength(1);
  });
});
