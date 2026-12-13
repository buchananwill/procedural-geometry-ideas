// Covered-storey roofs decision 77 (BSA.D425): the point sinks of a shell (`point-sinks.ts`), on shells made by hand, so each way a face drains a point is read
// from one face: a convex corner, a straight boundary, a reflex corner of a flat or a sloped face, a corner of a hole, a face that faces down, and a vertex that
// lies inside an edge of a face's loop. A point sink is a level set of the shell from none of whose vertices any face runs downhill, with a Roof at it.
import {describe, expect, it} from 'vitest';
import type {ShellFace} from '../src/faces.ts';
import {pointSinks} from '../src/point-sinks.ts';
import type {ShellKind, Vec3} from '../src/tags.ts';
import type {ShellVertex} from '../src/vertices.ts';
import {handFace, levelEdge} from './hand-shells.ts';

/** A face of `kind` over `loops`, the first its outer loop, whose plane is the plane through the first three points of that loop. */
const faceOf = (id: number, kind: ShellKind, ...loops: Vec3[][]): ShellFace => ({...handFace(id, kind, ...loops[0]), loops});

const same = (p: Vec3, q: Vec3): boolean => p.every((c, k) => c === q[k]);

/** One vertex record for each distinct point of the faces' loops, listing the faces whose loops hold it. */
function verticesOf(faces: readonly ShellFace[]): ShellVertex[] {
  const points = faces.flatMap(f => f.loops.flat()).filter((p, i, all) => all.findIndex(q => same(p, q)) === i);
  return points.map((p, id) => ({id, p, faces: faces.filter(f => f.loops.some(loop => loop.some(q => same(p, q)))).map(f => f.id)}));
}

/** The sinks of a shell of `faces`, its level edges the given pairs of its points, and `extra` vertex records beside the faces' own corners. */
function sinksOf(faces: ShellFace[], edges: [Vec3, Vec3][] = [], extra: ShellVertex[] = []): Vec3[] {
  const corners = verticesOf(faces);
  const vertices = [...corners, ...extra.map((v, k) => ({...v, id: corners.length + k}))];
  const at = (p: Vec3): number => vertices.findIndex(v => same(v.p, p));
  const level = edges.map(([a, b], id) => levelEdge(id, a, b, [at(a), at(b)]));
  return pointSinks({faces, edges: level, vertices});
}

/** A roof rising 0.5 cm per cm over y, from y = 0 to 10, over x 0 to 10: its low edge is the eave, y = 0. */
const RISING: Vec3[] = [[0, 0, 0], [10, 0, 0], [10, 10, 5], [0, 10, 5]];

/** A roof falling 0.5 cm per cm over y, from y = 0 to 10, over x 0 to 10: its high edge is the ridge, y = 0. */
const FALLING: Vec3[] = [[0, 0, 5], [10, 0, 5], [10, 10, 0], [0, 10, 0]];

/** The corners of an L, as xy pairs, lifted by `z`. */
const lifted = (xy: [number, number][], z: (x: number) => number): Vec3[] => xy.map(([x, y]) => [x, y, z(x)]);
const L: [number, number][] = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]];
const HOLE: [number, number][] = [[5, 5], [5, 15], [15, 15], [15, 5]];

describe('decision 77: a point nothing drains from is a sink', () => {
  it('the low corners of a lone roof, which rises from them, are sinks, each its own level set', () => {
    expect(sinksOf([faceOf(0, 'Roof', RISING)])).toEqual([[0, 0, 0], [10, 0, 0]]);
  });

  it('a level edge joins them into one sink, its least vertex', () => {
    expect(sinksOf([faceOf(0, 'Roof', RISING)], [[[0, 0, 0], [10, 0, 0]]])).toEqual([[0, 0, 0]]);
  });

  it('a face that faces down drains whatever lies on it: an eave with a soffit under it is no sink', () => {
    const soffit = faceOf(1, 'Underside', [[0, 0, 0], [10, 0, 0], [10, -5, 0], [0, -5, 0]]);
    expect(sinksOf([faceOf(0, 'Roof', RISING), soffit], [[[0, 0, 0], [10, 0, 0]]])).toEqual([]);
  });

  it('a set with no Roof at it is no sink: the same rising face as a Wall has none', () => {
    expect(sinksOf([faceOf(0, 'Wall', RISING)])).toEqual([]);
  });

  it('a corner of the high edge drains: the face runs downhill from it along its edge, so only the low corners are sinks', () => {
    expect(sinksOf([faceOf(0, 'Roof', FALLING)])).toEqual([[0, 10, 0], [10, 10, 0]]);
  });
});

describe('decision 77: a straight boundary', () => {
  const ridge = (corner: Vec3[]): Vec3[] => [corner[0], [5, 0, corner[0][2]], ...corner.slice(1)];

  it('a face falling away from a boundary drains a point on it: the middle of a ridge top is no sink', () => {
    const sinks = sinksOf([faceOf(0, 'Roof', ridge(FALLING))], [[[0, 0, 5], [5, 0, 5]], [[5, 0, 5], [10, 0, 5]]]);
    expect(sinks).toEqual([[0, 10, 0], [10, 10, 0]]);
  });

  it('a face rising from a boundary drains none of it: the middle of an eave is a sink with its ends', () => {
    expect(sinksOf([faceOf(0, 'Roof', ridge(RISING))], [[[0, 0, 0], [5, 0, 0]], [[5, 0, 0], [10, 0, 0]]])).toEqual([[0, 0, 0]]);
  });

  it('a vertex inside an edge of the face\'s loop, no corner of it, stands on a straight boundary there: falling away it drains, and rising it does not', () => {
    const inside = (p: Vec3): ShellVertex => ({id: 0, p, faces: [0]});
    expect(sinksOf([faceOf(0, 'Roof', FALLING)], [], [inside([5, 0, 5])])).toEqual([[0, 10, 0], [10, 10, 0]]);
    expect(sinksOf([faceOf(0, 'Roof', RISING)], [], [inside([5, 0, 0])])).toEqual([[0, 0, 0], [5, 0, 0], [10, 0, 0]]);
  });

  it.each([-0.005, 0.005])('a vertex %f cm off its edge\'s chord, which the mesh drops, is still on a straight boundary: falling away it drains, rising it does not, on either side', off => {
    const inside = (p: Vec3): ShellVertex => ({id: 0, p, faces: [0]});
    expect(sinksOf([faceOf(0, 'Roof', FALLING)], [], [inside([5, off, 5])])).toEqual([[0, 10, 0], [10, 10, 0]]);
    expect(sinksOf([faceOf(0, 'Roof', RISING)], [], [inside([5, off, 0])])).toEqual([[0, 0, 0], [5, off, 0], [10, 0, 0]]);
  });
});

describe('decision 77: a reflex corner', () => {
  it('a flat face runs nowhere downhill from a reflex corner, so each corner of a flat L is a sink', () => {
    expect(sinksOf([faceOf(0, 'Roof', lifted(L, () => 0))])).toContainEqual([10, 10, 0]);
  });

  it('a sloped face runs downhill from a reflex corner: the sloped L has no sink there, and keeps the two low corners', () => {
    const sinks = sinksOf([faceOf(0, 'Roof', lifted(L, x => 0.1 * x))]);
    expect(sinks).not.toContainEqual([10, 10, 1]);
    expect(sinks).toEqual([[0, 0, 0], [0, 20, 0]]);
  });

  it('a corner of a hole is a reflex corner of the face: a flat roof round a hole has sinks at its corners, a sloped one none', () => {
    const outer = lifted(L, () => 0), holeFlat = lifted([...HOLE], () => 0);
    expect(sinksOf([faceOf(0, 'Roof', outer, holeFlat)])).toContainEqual([5, 5, 0]);
    const sloped = sinksOf([faceOf(0, 'Roof', lifted(L, x => 0.1 * x), lifted([...HOLE], x => 0.1 * x))]);
    expect(sloped.some(p => p[0] > 0 && p[0] < 20)).toBe(false);
  });
});
