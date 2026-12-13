// BSA.D429, as a reading of a built shell: the vertical faces its crickets leave in view, and each cricket's ridge ends that meet no apex, ridge or existing vertical face.
import {edgesAtVertex} from '../src/edges.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {Vec3} from '../src/tags.ts';

/** What a build's crickets leave against BSA.D429. */
export interface CricketEnds {
  /** Vertical faces of a cricket's own parts in view: a band end, a mini gable or a back face standing out of its wall, each with its kind and place. */
  verticalFaces: string[];
  /** Ridge ends that meet no apex, ridge or vertical face the cricket did not make, each with its place. */
  looseEnds: string[];
}

/** A face stands upright where its normal has no vertical part. */
const UPRIGHT = 1e-3;

/** A face's smaller bound: below this a face is round-off, no face. */
const MIN_AREA_CM2 = 1e-4;

const at = (p: Vec3): string => `(${p.map(v => Math.round(v * 100) / 100).join(', ')})`;

/** Decision 34's raw parts of a build's crickets: their ids. */
const cricketParts = (b: ShellBuild): Set<number> => new Set(b.union.parts.filter(p => p.name.includes('cricket')).map(p => p.id));

export function cricketEnds(b: ShellBuild): CricketEnds {
  const parts = cricketParts(b), {faces, edges, vertices} = b.shell;
  const upright = (i: number): boolean => Math.abs(faces[i].normal[2]) < UPRIGHT;
  const verticalFaces = faces.filter(f => parts.has(f.tag.part) && upright(f.id) && f.area > MIN_AREA_CM2).map(f => `${f.tag.kind} face ${f.id} of ${f.area.toFixed(1)} cm2 on ${at(f.loops[0][0])}`);
  const ridges = new Map<number, typeof edges>();
  for (const e of edges) {
    const [p, q] = e.faces.map(i => faces[i]);
    const level = Math.abs(e.a[2] - e.b[2]) < 0.01;
    if (level && p.tag.kind === 'Roof' && q.tag.kind === 'Roof' && parts.has(p.tag.part) && p.tag.part === q.tag.part) ridges.set(p.tag.part, [...(ridges.get(p.tag.part) ?? []), e]);
  }
  const own = new Set([...ridges.values()].flat().map(e => e.id));
  const meets = (v: number): boolean => vertices[v].faces.some(i => !parts.has(faces[i].tag.part) && upright(i) && ['Wall', 'Gable', 'Cheek'].includes(faces[i].tag.kind))
    || edgesAtVertex(edges, v).some(e => !own.has(e.id) && (e.kind === 'Ridge' || e.kind === 'Hip'));
  const looseEnds = [...ridges.values()].flatMap(list => {
    const count = new Map<number, number>();
    for (const e of list) for (const v of e.v) count.set(v, (count.get(v) ?? 0) + 1);
    return [...count].filter(([v, n]) => n === 1 && !meets(v)).map(([v]) => `ridge end at ${at(vertices[v].p)}`);
  });
  return {verticalFaces, looseEnds};
}
