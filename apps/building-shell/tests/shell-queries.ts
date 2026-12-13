// The small readers of a build that more than one test file asks the same way.
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {CRICKET_LABEL} from '../src/cricket.ts';
import type {ShellFace} from '../src/faces.ts';
import {pieceRect} from '../src/rise.ts';
import type {BBox, Pt} from '../src/roof/model.ts';
import {bboxOf} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Piece} from '../src/roof/algoB.ts';
import type {RawPart, StoreyPlan} from '../src/storey.ts';
import {cricketsOfPlan} from '../src/storey.ts';
import type {FaceTag, Vec3} from '../src/tags.ts';
import type {ShellVertex} from '../src/vertices.ts';
import {dist} from './shell-invariants.ts';
import {found} from './test-builds.ts';

/** Whether two points lie within `within` of each other, the shell tolerance unless given. */
export const near = (p: Vec3, q: Vec3, within = SHELL_TOLERANCE_CM): boolean => dist(p, q) <= within;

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

/** The plan of storey `storey` of a build. */
export const planOf = (b: ShellBuild, storey: number): StoreyPlan => found(b.union.plans.find(p => p.storey === storey), `plan of storey ${storey}`);

/** A build, or a union held alone: the readers of a build's crickets ask the union only. */
type Unioned = Pick<ShellBuild, 'union'>;

/** The raw parts a build's crickets made, told by the name every cricket's piece carries. */
export const cricketParts = (b: Unioned): RawPart[] => b.union.parts.filter(p => p.name.includes(CRICKET_LABEL));

/** The raw parts built from `piece`, told by its label in the part's name. */
export const partsOfPiece = (b: ShellBuild, piece: Piece): RawPart[] => b.union.parts.filter(p => p.name.includes(`(${piece.label})`));

/** The plan rectangle of every cricket of a build: the places a build may differ from the roof alone (tests 39 to 41, decision 66). */
export const cricketBoxes = (b: Unioned): BBox[] => b.union.plans.flatMap(p => cricketsOfPlan(p).map(c => bboxOf(pieceRect(p.building, c.piece))));

/** Whether `p` lies in `box`, its edge included. */
export const inBox = (p: Pt, box: BBox): boolean => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1;

/** The consecutive vertex pairs of every loop of a face, each loop closed. */
export const faceSegments = (face: ShellFace): [Vec3, Vec3][] =>
  face.loops.flatMap(loop => loop.map((a, i): [Vec3, Vec3] => [a, loop[(i + 1) % loop.length]]));

/** A face built to stand where a rule forbids it, so the check that reads it has something to find. */
export const plantedFace = (kind: FaceTag['kind'], tag: Partial<FaceTag>, normal: Vec3, loop: Vec3[]): ShellFace =>
  ({id: -1, tag: {kind, storey: 0, wall: -1, plane: -1, part: -1, ...tag}, normal, offset: 0, loops: [loop], area: 1, sources: []});

/** `b` with `face` among its shell's faces. */
export const withFace = (b: ShellBuild, face: ShellFace): ShellBuild => ({...b, shell: {...b.shell, faces: [...b.shell.faces, face]}});
