// The small readers of a build that more than one test file asks the same way.
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import type {ShellFace} from '../src/faces.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {FaceTag, Vec3} from '../src/tags.ts';
import type {ShellVertex} from '../src/vertices.ts';
import {dist} from './shell-invariants.ts';

/** Whether two points lie within the shell tolerance of each other. */
export const near = (p: Vec3, q: Vec3): boolean => dist(p, q) <= SHELL_TOLERANCE_CM;

export const facesWhere = (b: ShellBuild, pred: (t: FaceTag) => boolean): ShellFace[] => b.shell.faces.filter(f => pred(f.tag));

/** A tag predicate: a face of `kind` on `storey`. */
export const is = (kind: FaceTag['kind'], storey: number) => (t: FaceTag): boolean => t.kind === kind && t.storey === storey;

/** The plan area the faces cover, by their areas projected onto the floor. */
export const planArea = (fs: ShellFace[]): number => fs.reduce((s, f) => s + f.area * Math.abs(f.normal[2]), 0);

export function vertexNear(b: ShellBuild, p: Vec3): ShellVertex {
  const v = b.shell.vertices.find(x => near(x.p, p));
  if (!v) throw new Error(`no vertex at (${p})`);
  return v;
}
