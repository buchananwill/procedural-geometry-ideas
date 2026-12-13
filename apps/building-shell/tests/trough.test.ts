// Covered-storey roofs, unit U3 (`building-shell-covered-storey-roofs-decisions.md`): the inverse-ridge check, decisions 26, 28 and 76
// (BSA.D422 to BSA.D425). The check reads only a built shell's faces and Edges, so its controls are builds and its stub rule is shells by hand.
import {describe, expect, it} from 'vitest';
import {ring} from '../src/fixture.ts';
import type {ShellEdge} from '../src/edges.ts';
import type {ShellFace} from '../src/faces.ts';
import {inverseRidges, Stub, TroughShell} from '../src/trough.ts';
import type {Vec3} from '../src/tags.ts';
import {memoBuilds, shellFixture} from './test-builds.ts';

const build = memoBuilds();

const tan = (deg: number): number => Math.tan((deg * Math.PI) / 180);

/** Case #1 of `ColumnBesideTallGable` built alone: the 45 degree slab `[0,0,1000,1000]` under a 22.5 degree box on its left half. */
const CASE_1 = shellFixture('ColumnBesideTallGableCase1', [ring([0, 0, 1000, 1000], 0, 1, 45), ring([0, 0, 500, 1000], 1, 1, 22.5)]);

describe('decision 76: the check on builds, its two controls', () => {
  it('positive: case #1\'s cricket-free shell holds one inverse ridge, where the slab\'s W face rises through the box\'s E face', async () => {
    const {cricketFree} = await build(CASE_1);
    const ridges = inverseRidges(cricketFree, []);
    // The slab's W face, z = 250 + x, meets the box's E face, z = 500 + (500 - x) tan 22.5, where both stand at one height.
    const x = (250 + 500 * tan(22.5)) / (1 + tan(22.5));
    expect(x).toBeCloseTo(323.223, 3);
    expect(ridges).toHaveLength(1);
    const [r] = ridges;
    const [a, b] = [r.a, r.b].sort((p, q) => p[1] - q[1]);
    expect([a[0], b[0]]).toEqual([expect.closeTo(x, 1), expect.closeTo(x, 1)]);
    expect([a[1], b[1]]).toEqual([expect.closeTo(x, 1), expect.closeTo(1000 - x, 1)]);
    expect(a[2]).toBeCloseTo(250 + x, 1);
    expect(r.length).toBeCloseTo(353.553, 2);
    expect(r.sides.map(s => `${s.kind} ${s.storey}`).sort()).toEqual(['Roof 0', 'Roof 1']);
  });

  it('negative: a hipped box\'s ridge is level, both its faces fall away from it, and it holds none', async () => {
    const b = await build(shellFixture('ControlHippedBox', [ring([0, 0, 1000, 600], 0, 1, 30)]));
    expect(b.shell.edges.filter(e => Math.abs(e.a[2] - e.b[2]) < 0.01 && e.a[2] > 250 + 1).length).toBeGreaterThan(0);
    expect(inverseRidges(b.shell, [])).toEqual([]);
    expect(b.cricketFree).toBe(b.shell);
  });

  it('a build with a cricket holds none outside its stubs: case #1\'s shell', async () => {
    const b = await build(CASE_1);
    expect(b.cricketFree).not.toBe(b.shell);
    expect(inverseRidges(b.cricketFree, [])).toHaveLength(1);
  });
});

/** A roof face of a shell by hand, with its unit normal. */
const roofFace = (id: number, normal: Vec3): ShellFace => ({
  id, tag: {kind: 'Roof', storey: 0, wall: -1, plane: id, part: 0}, normal, offset: 0, loops: [], area: 1, sources: [],
});

/** One edge from `a` to `b` between faces 0 (on its left) and 1, vertices `v`. */
const levelEdge = (id: number, a: Vec3, b: Vec3, v: [number, number]): ShellEdge => ({id, kind: 'Valley', a, b, v, faces: [0, 1]});

describe('decisions 28 and 76: a run within a cricket\'s stubs is no inverse ridge (BSA.D425)', () => {
  // Faces 0 and 1 both fall toward a trough along +y: face 0 on its left (the -x side seen from above) rises toward -x, face 1 toward +x.
  const rise = 0.5, len = Math.hypot(rise, 1);
  const faces = [roofFace(0, [rise / len, 0, 1 / len]), roofFace(1, [-rise / len, 0, 1 / len])];
  // A trough along y from 0 to 100 at x = 0, z = 10, in three edges that share end vertices.
  const edge = (id: number, y0: number, y1: number): ShellEdge => levelEdge(id, [0, y0, 10], [0, y1, 10], [id, id + 1]);
  const shell: TroughShell = {faces, edges: [edge(0, 0, 30), edge(1, 30, 60), edge(2, 60, 100)]};
  const stub = (from: number, to: number): Stub => ({a: [0, from, 10], b: [0, to, 10]});

  it('finds the run, however short, with no stub to hold it', () => {
    const [r, ...rest] = inverseRidges(shell, []);
    expect(rest).toEqual([]);
    expect(r.length).toBeCloseTo(100, 9);
  });

  it('exempts a run the stubs cover whole: a short junction\'s two stubs meeting', () => {
    expect(inverseRidges(shell, [stub(0, 55), stub(100, 45)])).toEqual([]);
  });

  it('keeps a run a stub does not reach the end of: the cricket\'s middle is not exempt', () => {
    expect(inverseRidges(shell, [stub(0, 5), stub(100, 95)])).toHaveLength(1);
    expect(inverseRidges(shell, [stub(0, 55)])).toHaveLength(1);
  });

  it('keeps a run beside a stub that is not on its line or its height', () => {
    expect(inverseRidges(shell, [{a: [3, 0, 10], b: [3, 100, 10]}])).toHaveLength(1);
    expect(inverseRidges(shell, [{a: [0, 0, 12], b: [0, 100, 12]}])).toHaveLength(1);
  });
});
