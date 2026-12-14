// Hand-built raw parts and output meshes lying on the plane z = 0, facing up: the synthetic inputs of the re-tag pass and the imprint.
import type {ShellMesh} from '../src/mesh.ts';
import type {RawPart} from '../src/storey.ts';
import type {Plane3} from '../src/tags.ts';

/** A point of the plane z = 0, as x and y. */
export type FlatPoint = readonly [number, number];

/** The plane z = 0 facing up. */
export const UP: Plane3 = {n: [0, 0, 1], d: 0};

/** A raw part of triangles lying on z = 0, wound counter-clockwise, all of one faceID. */
export const flatPart = (id: number, faceID: number, tris: FlatPoint[][]): RawPart => ({
  id, name: `flat ${id}`, storey: 0, kind: 'hip',
  soup: {positions: tris.flat().flatMap(([x, y]) => [x, y, 0]), tris: tris.flat().map((_, i) => i), faceIDs: tris.map(() => faceID)},
  weld: {welded: 0, collapsed: 0, slivers: 0, splits: 0, maxMoveCm: 0},
});

/** An output mesh of triangles lying on z = 0, wound counter-clockwise, all of one faceID. */
export const flatMesh = (tris: FlatPoint[][], faceID: number): ShellMesh => ({
  positions: Float32Array.from(tris.flat().flatMap(([x, y]) => [x, y, 0])),
  tris: Uint32Array.from(tris.flat().map((_, i) => i)),
  faceIDs: Uint32Array.from(tris.map(() => faceID)),
});
