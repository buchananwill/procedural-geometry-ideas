// Step 4, last part: each ShellEdge endpoint's faces (journal decisions 58, 96, 100, 110 and 140; Cell removal decisions
// 36 to 43), read from the manifold's triangle fans alone.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {EdgeAssembly, MeshOrigin, ShellVertex, VertexRegistry, vertexFans} from './edges.ts';
import type {FaceAssembly, FaceSource} from './faces.ts';
import {lineOffset, lineParam, dist3} from './vec3.ts';

/**
 * Per vertex id: the ids of the ShellEdges the vertex lies inside, as a T-point (journal decision 96, F1), ascending. A
 * T-point is a ShellEdge end further than `SHELL_TOLERANCE_CM` along another ShellEdge from both its ends, and within
 * `SHELL_TOLERANCE_CM` of its line. Every such end is listed, two ends within tolerance of each other included.
 */
export function insideEdges(ea: EdgeAssembly, reg: VertexRegistry): number[][] {
  const inside: number[][] = reg.positions.map(() => []);
  const ends = [...new Set(ea.edges.flatMap(e => e.v))];
  for (const edge of ea.edges) {
    const A = reg.positions[edge.v[0]], B = reg.positions[edge.v[1]];
    const length = dist3(A, B);
    for (const id of ends) {
      if (id === edge.v[0] || id === edge.v[1]) continue;
      const P = reg.positions[id];
      const t = lineParam(P, A, B);
      if (t * length <= SHELL_TOLERANCE_CM || (1 - t) * length <= SHELL_TOLERANCE_CM) continue;
      if (lineOffset(P, A, B, t) <= SHELL_TOLERANCE_CM) inside[id].push(edge.id);
    }
  }
  return inside;
}

/** A cyclic list rotated to the rotation that is least in lexicographic order, which is unique for a fan's face ids. */
function leastRotation(faces: readonly number[]): number[] {
  const rotated = (k: number): number[] => [...faces.slice(k), ...faces.slice(0, k)];
  const before = (a: readonly number[], b: readonly number[]): boolean => {
    const i = a.findIndex((x, k) => x !== b[k]);
    return i >= 0 && a[i] < b[i];
  };
  let best = rotated(0);
  for (let k = 1; k < faces.length; k++) {
    const candidate = rotated(k);
    if (before(candidate, best)) best = candidate;
  }
  return best;
}

/**
 * One vertex's faces, sheet by sheet (journal decisions 100, 110 and 140). Each sheet is a triangle fan at one of the
 * vertex's mesh vertices, its faces counter-clockwise seen from outside at their least rotation, or, where no fan
 * reaches both faces of a ShellEdge the vertex lies inside (journal decision 140, F5), those two faces, lower first. The
 * sheets run in order of their lowest face id.
 */
export function vertexFaces(src: FaceSource, asm: FaceAssembly, ea: EdgeAssembly, o: MeshOrigin, inside: readonly number[]): number[] {
  const fans = o.vertices.flatMap(v => vertexFans(src, asm, v));
  const reached = new Set(fans.flatMap(fan => fan.faces));
  const across = inside.map(e => ea.edges[e]).filter(e => !e.faces.every(f => reached.has(f)));
  const sheets = [...fans.map(fan => leastRotation(fan.faces)), ...across.map(e => [...e.faces])];
  return sheets.sort((a, b) => Math.min(...a) - Math.min(...b)).flat();
}

/** Every ShellEdge endpoint's record, indexed by its registry id. */
export function vertexRecords(src: FaceSource, asm: FaceAssembly, ea: EdgeAssembly, reg: VertexRegistry): ShellVertex[] {
  const inside = insideEdges(ea, reg);
  return reg.positions.map((p, id): ShellVertex => ({id, p, faces: vertexFaces(src, asm, ea, reg.origins[id], inside[id])}));
}
