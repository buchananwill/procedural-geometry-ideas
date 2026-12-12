// The top of a shell as seen from above: the highest point of the output mesh over a plan point. Independent of the
// pipeline's own roof records, so a test can hold two builds to each other.
import type {ShellMesh} from '../src/mesh.ts';
import type {Pt} from '../src/roof/model.ts';

/** How far outside a triangle a plan point may fall, in barycentric weight, and still count as on it. */
const EDGE_SLACK = 1e-9;

/** The highest `z` of any output triangle over plan point `p`; undefined where the mesh has nothing over it. A vertical triangle has no plan area and is passed over. */
export function topHeight(mesh: ShellMesh, {x, y}: Pt): number | undefined {
  const P = mesh.positions;
  let best: number | undefined;
  for (let t = 0; t < mesh.tris.length / 3; t++) {
    const [a, b, c] = [0, 1, 2].map(j => 3 * mesh.tris[3 * t + j]);
    const det = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]);
    if (Math.abs(det) < 1e-9) continue;
    const wa = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / det;
    const wb = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / det;
    const wc = 1 - wa - wb;
    if (wa < -EDGE_SLACK || wb < -EDGE_SLACK || wc < -EDGE_SLACK) continue;
    const z = wa * P[a + 2] + wb * P[b + 2] + wc * P[c + 2];
    if (best === undefined || z > best) best = z;
  }
  return best;
}
