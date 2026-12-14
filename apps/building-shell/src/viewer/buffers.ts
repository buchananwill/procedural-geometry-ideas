// The shell as flat typed arrays, one builder per drawn layer. Pure data: no scene, no DOM. Each builder keeps only what
// the shown storeys hold (see `visibility.ts`) and returns an `owner` array that maps a drawn triangle, segment or point
// back to the record it came from, so a hover can name it.
import type {ShellBuild} from '../shell.ts';
import type {Vec3} from '../tags.ts';
import {RGB, hexToRgb, srgbToLinear} from './colour-metrics.ts';
import {EDGE_KIND_COLOUR, GHOST_LINE_COLOUR, RAW_INTERNAL_GREY, SHELL_KIND_COLOUR, VERTEX_COLOUR} from './palette.ts';
import {StoreySet, edgeShown, faceShown, vertexShown} from './visibility.ts';

/**
 * One drawn layer. `positions` and `colors` are three floats per vertex, with `colors` in linear RGB; `owner` holds one
 * record id per triangle (three vertices), per segment (two) or per point (one), depending on the layer.
 */
export interface DrawBuffers { positions: Float32Array; colors: Float32Array; owner: Int32Array }

export interface Bounds { min: Vec3; max: Vec3 }

/** A palette colour as linear RGB, which is what a vertex-colour attribute holds. */
export const linearRGB = (hex: number): RGB => {
  const [r, g, b] = hexToRgb(hex);
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
};

/** Collects vertices of one colour per owner into a `DrawBuffers`. */
class Writer {
  private pos: number[] = [];
  private col: number[] = [];
  private own: number[] = [];
  /** Adds one primitive: its vertices, drawn in `hex`, owned by record `owner`. */
  push(vertices: readonly Readonly<Vec3>[], hex: number, owner: number): void {
    const [r, g, b] = linearRGB(hex);
    for (const v of vertices) { this.pos.push(v[0], v[1], v[2]); this.col.push(r, g, b); }
    this.own.push(owner);
  }
  done(): DrawBuffers {
    return {positions: Float32Array.from(this.pos), colors: Float32Array.from(this.col), owner: Int32Array.from(this.own)};
  }
}

const at = (positions: ArrayLike<number>, v: number): Vec3 => [positions[3 * v], positions[3 * v + 1], positions[3 * v + 2]];

// ---- Faces --------------------------------------------------------------------------------------------------------

/**
 * The output mesh's triangles of the shown storeys, in their face's kind colour. `ground` picks the Ground faces
 * alone (drawn translucent) or everything else. `owner` is the ShellFace id.
 */
export function faceTriangles(build: ShellBuild, storeys: StoreySet, ground: boolean): DrawBuffers {
  const {mesh} = build.union;
  const w = new Writer();
  for (let t = 0; t < mesh.tris.length / 3; t++) {
    const face = build.shell.faces[build.faces.triFace[t]];
    if ((face.tag.kind === 'Ground') !== ground || !faceShown(build, storeys, face.id)) continue;
    w.push([at(mesh.positions, mesh.tris[3 * t]), at(mesh.positions, mesh.tris[3 * t + 1]), at(mesh.positions, mesh.tris[3 * t + 2])],
      SHELL_KIND_COLOUR[face.tag.kind], face.id);
  }
  return w.done();
}

// ---- Edges and vertices -------------------------------------------------------------------------------------------

/** ShellEdges in their kind colour. `owner` is the ShellEdge id. */
export function edgeSegments(build: ShellBuild, storeys: StoreySet): DrawBuffers {
  const w = new Writer();
  for (const e of build.shell.edges) {
    if (edgeShown(build, storeys, e.id)) w.push([e.a, e.b], EDGE_KIND_COLOUR[e.kind], e.id);
  }
  return w.done();
}

/**
 * The `Unclassified` ShellEdges alone, every one in `hex`: the heavy mark of a defect (journal decision 169), drawn over the
 * Edge layer. `owner` is the ShellEdge id.
 */
export function defectEdgeSegments(build: ShellBuild, storeys: StoreySet, hex: number): DrawBuffers {
  const w = new Writer();
  for (const e of build.shell.edges) {
    if (e.kind === 'Unclassified' && edgeShown(build, storeys, e.id)) w.push([e.a, e.b], hex, e.id);
  }
  return w.done();
}

/** ShellVertices with at least one face of a shown storey. `owner` is the ShellVertex id. */
export function vertexPoints(build: ShellBuild, storeys: StoreySet): DrawBuffers {
  const w = new Writer();
  for (const v of build.shell.vertices) {
    if (vertexShown(build, storeys, v.id)) w.push([v.p], VERTEX_COLOUR, v.id);
  }
  return w.done();
}

// ---- Raw mode -----------------------------------------------------------------------------------------------------

/** Every triangle of every raw part of a shown storey, in its tag's kind colour. `owner` is the part id. */
export function ghostTriangles(build: ShellBuild, storeys: StoreySet): DrawBuffers {
  const {parts, tags} = build.union;
  const w = new Writer();
  for (const part of parts) {
    if (!storeys.has(part.storey)) continue;
    const {positions, tris, faceIDs} = part.soup;
    for (let t = 0; t < tris.length / 3; t++) {
      const kind = tags.table[faceIDs[t]].kind;
      w.push([at(positions, tris[3 * t]), at(positions, tris[3 * t + 1]), at(positions, tris[3 * t + 2])],
        kind === 'Internal' ? RAW_INTERNAL_GREY : SHELL_KIND_COLOUR[kind], part.id);
    }
  }
  return w.done();
}

/**
 * The ghost parts' outlines: every edge between two raw triangles of different faces. An edge inside one raw face (a
 * triangulation diagonal) is left out. `owner` is the part id.
 */
export function ghostSegments(build: ShellBuild, storeys: StoreySet): DrawBuffers {
  const w = new Writer();
  for (const part of build.union.parts) {
    if (!storeys.has(part.storey)) continue;
    const {positions, tris, faceIDs} = part.soup;
    const seen = new Map<string, number>();
    for (let t = 0; t < tris.length / 3; t++) {
      for (let j = 0; j < 3; j++) {
        const a = tris[3 * t + j], b = tris[3 * t + (j + 1) % 3];
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        const other = seen.get(key);
        if (other === undefined) { seen.set(key, faceIDs[t]); continue; }
        if (other !== faceIDs[t]) w.push([at(positions, a), at(positions, b)], GHOST_LINE_COLOUR, part.id);
      }
    }
  }
  return w.done();
}

/** The bounding box of the output mesh: where the camera looks. */
export function meshBounds(build: ShellBuild): Bounds {
  const P = build.union.mesh.positions;
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) {
    const a = i % 3;
    min[a] = Math.min(min[a], P[i]);
    max[a] = Math.max(max[a], P[i]);
  }
  return {min, max};
}
