// Cell removal decisions 38 to 40 (BSA.D416, BSA.D417): a ShellVertex lists its faces sheet by sheet, the sheets in order of their lowest face id,
// each sheet counter-clockwise seen from outside at its least rotation. This reads the order off the faces' own loops, never the manifold's
// triangle fans that wrote it (`edges.ts`'s `vertexFans`).
//
// A face's loop runs counter-clockwise about its outward normal, so at a vertex the face fills the wedge from the ray to its loop's next
// point round to the ray to its previous point. The next face of a counter-clockwise fan starts where this one ends: its next-point ray
// is this face's previous-point ray. Each sheet is one closed fan; the two faces of a ShellEdge a vertex lies inside (journal decision 140,
// F5) are one too, each going on to the other.
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import type {ShellFace} from '../src/faces.ts';
import type {ShellVertex} from '../src/vertices.ts';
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
export function cornersAt(face: Pick<ShellFace, 'loops'>, p: Vec3): FaceCorner[] {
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
 * Every last index at which a closed fan that starts at `list[start]` ends: the faces `start` to it, each corner going on from the one
 * before, the last going on to the first. The two faces of a ShellEdge a vertex lies inside close on each other.
 */
function closedFanEnds(list: readonly number[], start: number, cornersOf: (f: number) => readonly FaceCorner[]): number[] {
  const ends = new Set<number>();
  for (const first of cornersOf(list[start])) {
    let reached = [first];
    for (let i = start + 1; i < list.length && reached.length > 0; i++) {
      reached = cornersOf(list[i]).filter(c => reached.some(p => continues(p, c)));
      if (reached.some(c => continues(c, first))) ends.add(i);
    }
  }
  return [...ends].sort((p, q) => p - q);
}

/** Every way to cut `list` from `start` into sheets that are each a closed counter-clockwise fan. A face meeting the vertex in two fans can close one early, so the cut is not unique. */
function cuts(list: readonly number[], start: number, cornersOf: (f: number) => readonly FaceCorner[]): number[][][] {
  if (start >= list.length) return [[]];
  return closedFanEnds(list, start, cornersOf).flatMap(end => cuts(list, end + 1, cornersOf).map(rest => [list.slice(start, end + 1), ...rest]));
}

/** Whether the cyclic list `sheet` is its own least rotation in lexicographic order (decision 39). */
function atLeastRotation(sheet: readonly number[]): boolean {
  return sheet.every((_, k) => {
    const rotated = [...sheet.slice(k), ...sheet.slice(0, k)];
    const i = rotated.findIndex((x, j) => x !== sheet[j]);
    return i < 0 || rotated[i] > sheet[i];
  });
}

/** Whether `sheets` run in order of their lowest face id (decision 38). */
const inSheetOrder = (sheets: readonly number[][]): boolean =>
  sheets.every((sheet, k) => k === 0 || Math.min(...sheets[k - 1]) <= Math.min(...sheet));

/** What is wrong with the faces a vertex lists, or undefined where some cut of them into sheets is in order. */
function listingFault(list: readonly number[], cornersOf: (f: number) => readonly FaceCorner[]): string | undefined {
  const all = cuts(list, 0, cornersOf);
  if (all.length === 0) return 'out of counter-clockwise order';
  const rotated = all.filter(sheets => sheets.every(atLeastRotation));
  if (rotated.length === 0) return 'not each sheet at its least rotation';
  return rotated.some(inSheetOrder) ? undefined : 'not in order of the sheets\' lowest face id';
}

/** Every vertex whose face list breaks decisions 38 to 40, as text: the sheets in order of lowest face id, each a counter-clockwise fan at its least rotation; empty when each is. */
export function fanOrderViolations(b: {shell: {faces: readonly Pick<ShellFace, 'loops'>[]; vertices: readonly ShellVertex[]}}): string[] {
  const {faces, vertices} = b.shell;
  return vertices.flatMap(v => {
    const corners = new Map<number, FaceCorner[]>();
    const cornersOf = (f: number): FaceCorner[] => {
      let got = corners.get(f);
      if (!got) { got = cornersAt(faces[f], v.p); corners.set(f, got); }
      return got;
    };
    const fault = listingFault(v.faces, cornersOf);
    return fault ? [`vertex ${v.id} lists faces ${v.faces} ${fault}`] : [];
  });
}
