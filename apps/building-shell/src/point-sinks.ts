// The points of a built shell that nothing drains from (covered-storey roofs decision 77, BSA.D425). The drainage principle reads edges
// (`trough.ts`), so crickets can leave a point where water still collects: where a roof's troughs close on themselves, as round
// `FrameOnPlate`'s well, each corner where two crickets' stubs meet. A warning in `ShellReport.pointSinks`; no geometry changes.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import type {ShellFace} from './faces.ts';
import {makeUnionFind} from './halfedge.ts';
import type {BuildingShell} from './shell.ts';
import type {Vec3} from './tags.ts';
import {FALL_TOL, LEVEL_TOL_CM} from './trough.ts';
import {cross3, dist3, dot3, sub3, unit3} from './vec3.ts';

/** The shell's own three lists: all the warning reads. */
export type PointSinkShell = Pick<BuildingShell, 'faces' | 'edges' | 'vertices'>;

/** A face is flat where its normal stands this close to vertical. */
const FLAT_NORMAL_Z = 1 - 1e-9;

/** A corner turns left (the face's side is the convex one) where the turn's sine, times the edges' lengths, exceeds this. */
const TURN_EPS = 1e-9;

/** Whether a unit direction runs downhill. */
const descends = (d: Vec3): boolean => d[2] < -FALL_TOL;

/**
 * Whether `face` runs downhill from its corner at `p`: whether some direction inside its wedge there runs down. A wedge under a half-turn
 * does where one of its two edges does; a half-turn (a straight boundary) also where the direction square to the boundary into the face
 * does; a wedge over a half-turn does wherever the face is not flat. A face that faces down drains whatever lies on it (an eave).
 */
function drainsFrom(face: ShellFace, p: Vec3): boolean {
  if (face.normal[2] < -FALL_TOL) return true;
  return face.loops.some(loop => loop.some((q, i) => {
    if (dist3(q, p) > SHELL_TOLERANCE_CM) return false;
    const before = loop[(i + loop.length - 1) % loop.length], after = loop[(i + 1) % loop.length];
    const toNext = unit3(sub3(after, q)), toBefore = unit3(sub3(before, q));
    const turn = dot3(cross3(sub3(q, before), sub3(after, q)), face.normal);
    if (turn < -TURN_EPS) return Math.abs(face.normal[2]) < FLAT_NORMAL_Z;
    const inward = cross3(face.normal, toNext);
    return descends(toNext) || descends(toBefore) || (turn <= TURN_EPS && descends(inward));
  }));
}

/** Points in order of x, then y, then z. */
const byPlace = (p: Vec3, q: Vec3): number => p[0] - q[0] || p[1] - q[1] || p[2] - q[2];

/**
 * Decision 77: the point sinks of `shell`, one per sink, its least vertex (x, then y, then z), in that order. A point sink is a level set of
 * the shell, one vertex or a connected run of level edges at one height, from none of whose vertices any face runs downhill, with at least one
 * Roof among the faces at it: an eave, a ridge, a trough that drains off one end and a stub at a tip that drains are none.
 */
export function pointSinks(shell: PointSinkShell): Vec3[] {
  const ids = shell.vertices.map(v => v.id), index = new Map(ids.map((id, k) => [id, k]));
  const uf = makeUnionFind(ids.length);
  for (const e of shell.edges) {
    const [a, b] = e.v.map(id => index.get(id));
    if (a !== undefined && b !== undefined && Math.abs(e.a[2] - e.b[2]) <= LEVEL_TOL_CM) uf.join(a, b);
  }
  const sets = new Map<number, {at: Vec3; drains: boolean; roof: boolean}>();
  shell.vertices.forEach((v, k) => {
    const root = uf.find(k), set = sets.get(root) ?? {at: v.p, drains: false, roof: false};
    const faces = v.faces.map(f => shell.faces[f]);
    sets.set(root, {
      at: byPlace(v.p, set.at) < 0 ? v.p : set.at,
      drains: set.drains || faces.some(f => drainsFrom(f, v.p)),
      roof: set.roof || faces.some(f => f.tag.kind === 'Roof'),
    });
  });
  return [...sets.values()].filter(s => s.roof && !s.drains).map(s => s.at).sort(byPlace);
}
