// Cell removal decision 39 (BSA.D416): a ShellVertex lists its faces counter-clockwise seen from outside, sheet by sheet. This reads the
// order off the faces' own loops, never the manifold's triangle fans that wrote it (`edges.ts`'s `vertexFans`).
//
// A face's loop runs counter-clockwise about its outward normal, so at a vertex the face fills the wedge from the ray to its loop's next
// point round to the ray to its previous point. The next face of a counter-clockwise fan starts where this one ends: its next-point ray
// is this face's previous-point ray. Each sheet is one closed fan; the two faces of a ShellEdge a vertex lies inside (journal decision 140,
// F5) are one too, each going on to the other.
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import type {ShellFace} from '../src/faces.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';
import {dist3, dot3, lineDistance, segmentDistance, sub3} from '../src/vec3.ts';

/** One corner of a face at a vertex: the rays from the vertex to the previous and the next point of the face's loop. A face meeting the vertex twice has two. */
export interface FaceCorner { back: Vec3; forward: Vec3 }

/** How near a loop point is the vertex's own: two steps of the 1/1024 cm grid, since a loop holds the mesh's positions and the vertex its snapped one. */
const SAME_POINT_CM = 2 / 1024;

/**
 * The corners of `face` at `p`: a loop point at `p`, or `p` inside a loop side, further than `SHELL_TOLERANCE_CM` from both its ends and
 * within it of the side's line (a T-point, journal decision 96, F1), where the face's boundary passes straight through. Another vertex
 * within tolerance of `p` is its own vertex, and a loop side that short is a short ray.
 */
export function cornersAt(face: ShellFace, p: Vec3): FaceCorner[] {
  const corners: FaceCorner[] = [];
  for (const loop of face.loops) {
    loop.forEach((a, i) => {
      const prev = loop[(i + loop.length - 1) % loop.length], next = loop[(i + 1) % loop.length];
      if (dist3(a, p) <= SAME_POINT_CM) corners.push({back: sub3(prev, p), forward: sub3(next, p)});
      else if (dist3(a, p) > SHELL_TOLERANCE_CM && dist3(next, p) > SHELL_TOLERANCE_CM && segmentDistance(p, [a, next]) <= SHELL_TOLERANCE_CM) {
        corners.push({back: sub3(a, p), forward: sub3(next, p)});
      }
    });
  }
  return corners;
}

/** Whether two rays from one point run the same way: the shorter one's end within `SHELL_TOLERANCE_CM`, or half its length where it is shorter, of the other's line. */
function sameRay(a: Vec3, b: Vec3): boolean {
  const [short, long] = Math.hypot(...a) <= Math.hypot(...b) ? [a, b] : [b, a];
  return dot3(a, b) > 0 && lineDistance(short, [0, 0, 0], long) <= Math.min(SHELL_TOLERANCE_CM, Math.hypot(...short) / 2);
}

/** Whether `corner` goes on from `previous`: it starts where `previous` ends. */
const continues = (previous: FaceCorner, corner: FaceCorner): boolean => sameRay(previous.back, corner.forward);

/**
 * The last index of the shortest closed fan that starts at `list[start]`: the faces `start` to it, each corner going on from the one
 * before, the last going on to the first. Undefined where none closes. The two faces of a ShellEdge a vertex lies inside close on each other.
 */
function closedFanEnd(list: readonly number[], start: number, cornersOf: (f: number) => readonly FaceCorner[]): number | undefined {
  for (const first of cornersOf(list[start])) {
    let reached = [first];
    for (let i = start + 1; i < list.length && reached.length > 0; i++) {
      reached = cornersOf(list[i]).filter(c => reached.some(p => continues(p, c)));
      if (reached.some(c => continues(c, first))) return i;
    }
  }
  return undefined;
}

/** Whether `list`, the faces a vertex lists, run in sheets, each a closed counter-clockwise fan. */
function inFanOrder(list: readonly number[], cornersOf: (f: number) => readonly FaceCorner[]): boolean {
  for (let start = 0; start < list.length;) {
    const end = closedFanEnd(list, start, cornersOf);
    if (end === undefined) return false;
    start = end + 1;
  }
  return true;
}

/** Every vertex whose face list is not in counter-clockwise order, as text; empty when each is. */
export function fanOrderViolations(b: Pick<ShellBuild, 'shell'>): string[] {
  const {faces, vertices} = b.shell;
  return vertices.flatMap(v => {
    const corners = new Map<number, FaceCorner[]>();
    const cornersOf = (f: number): FaceCorner[] => {
      let got = corners.get(f);
      if (!got) { got = cornersAt(faces[f], v.p); corners.set(f, got); }
      return got;
    };
    return inFanOrder(v.faces, cornersOf) ? [] : [`vertex ${v.id} lists faces ${v.faces} out of counter-clockwise order`];
  });
}
