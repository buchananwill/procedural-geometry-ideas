// Covered-storey roofs locality (decisions 60 to 65), as readings of a build: the cause of each feature (decision 61), whether it is local (62 and 63), which wall of
// which plate Ring generates each Roof face (64) and whether a storey's roof parts are connected to its eaves or its walls (65). Each reading returns violation lines, so
// a test asserts there are none and a failing build names its face.
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {plateRings} from '../src/cover.ts';
import {cricketsOfPlan} from '../src/storey.ts';
import type {ShellFace} from '../src/faces.ts';
import type {ShellFixture, StoreyRing} from '../src/fixture.ts';
import {makeUnionFind} from '../src/halfedge.ts';
import {insideIsland} from '../src/plan-region.ts';
import {ringSideLines} from '../src/ring-forms.ts';
import {inwardOf, onLineAt, pieceRect, storeyPieces} from '../src/rise.ts';
import type {BBox, Comp, Pt, Wall} from '../src/roof/model.ts';
import {bboxOf, dot} from '../src/roof/model.ts';
import {alongX, fixedOf, spanOf} from '../src/roof/wall-line.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {StoreyPlan} from '../src/storey.ts';
import type {Vec3} from '../src/tags.ts';
import {inverseRidges} from '../src/trough.ts';
import {troughUnder} from './cricket-ends.ts';
import {boxOfRect} from './covered-roofs.ts';
import {roofPartFaces} from './covered-readings.ts';
import {cricketParts, faceSegments, partsOfPiece, planOf} from './shell-queries.ts';

/** A feature touches its cause's wall in plan where the two share more than this much boundary: anything shorter is a sliver, and contiguity along a sliver decides nothing (decision 62). */
export const TOUCH_LENGTH_CM = 1;

/** Whether a stretch of shared boundary is more than a sliver. */
export const isContact = (length: number): boolean => length > TOUCH_LENGTH_CM;

const toPt = (v: Vec3): Pt => ({x: v[0], y: v[1]});

/** The plan points that stand for a face: every vertex of every loop, and the middle of every edge. */
const planPoints = (face: ShellFace): Pt[] => faceSegments(face).flatMap(([a, c]) => [toPt(a), {x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2}]);

/** Whether the face's plan region stands wholly over the island `comp`, its boundary included. */
const standsOver = (face: ShellFace, comp: Comp): boolean => planPoints(face).every(p => insideIsland(comp, p, true));

/** The index (`StoreyRing.index`) of every Ring among `rings` whose side lies on the wall `w`, facing its way, and shares more than a tolerance of its span. */
export function ringsOfWall(rings: readonly StoreyRing[], w: Wall): number[] {
  const [lo, hi] = spanOf(w);
  return rings.filter(({ring}) => Object.values(ringSideLines(ring.rect)).some(line =>
    (line.axis === 'y') === alongX(w) && Math.abs(line.at - fixedOf(w)) <= SHELL_TOLERANCE_CM && dot(inwardOf(line.n), w.n) > 0.5
    && Math.min(hi, line.hi) - Math.max(lo, line.lo) > SHELL_TOLERANCE_CM)).map(r => r.index);
}

/**
 * The walls that generate a Roof or Gable face of a storey's roof parts (decision 61): a Roof face's plane's walls in the roof Building, and the wall of a piece standing
 * on the plane (a rise's is made, and lies inside the island where a flush Ring shares its wall); a Gable face's own wall, or the wall of the piece it belongs to where it has none.
 */
function causeWalls(b: ShellBuild, plan: StoreyPlan, face: ShellFace): Wall[] {
  const pieces = storeyPieces(plan);
  if (face.tag.kind === 'Roof') {
    const own = plan.building.planes.find(p => p.id === face.tag.plane)?.walls ?? [];
    return [...plan.building.walls.filter(w => own.includes(w.id)), ...pieces.filter(p => p.planes.includes(face.tag.plane)).map(p => p.wall)];
  }
  if (face.tag.wall >= 0) return plan.building.walls.filter(w => w.id === face.tag.wall);
  return pieces.filter(p => partsOfPiece(b, p).some(part => part.id === face.tag.part)).map(p => p.wall);
}

/** A feature of a storey's roof: a Roof or Gable face of its roof parts, no cricket's. */
export function roofFeatures(b: ShellBuild): ShellFace[] {
  const crickets = new Set(cricketParts(b).map(p => p.id));
  return b.union.plans.flatMap(plan => roofPartFaces(b, plan.storey)).filter(f => (f.tag.kind === 'Roof' || f.tag.kind === 'Gable') && !crickets.has(f.tag.part));
}

/** The length two collinear plan segments share, 0 where they do not lie on one line. */
function sharedLength([a, c]: [Pt, Pt], [p, q]: [Pt, Pt]): number {
  const len = Math.hypot(c.x - a.x, c.y - a.y);
  if (!(len > 0)) return 0;
  const off = (v: Pt): number => ((c.x - a.x) * (v.y - a.y) - (c.y - a.y) * (v.x - a.x)) / len;
  if (Math.abs(off(p)) > SHELL_TOLERANCE_CM || Math.abs(off(q)) > SHELL_TOLERANCE_CM) return 0;
  const at = (v: Pt): number => ((v.x - a.x) * (c.x - a.x) + (v.y - a.y) * (c.y - a.y)) / len;
  return Math.max(0, Math.min(len, Math.max(at(p), at(q))) - Math.max(0, Math.min(at(p), at(q))));
}

/** How much of a face's plan boundary lies along the wall `w`. */
const boundaryAlong = (face: ShellFace, w: Wall): number =>
  faceSegments(face).reduce((sum, [p, q]) => sum + sharedLength([w.a, w.b], [toPt(p), toPt(q)]), 0);

/**
 * Decisions 61, 62 and 64 over a build's roof features (no cricket's): each has a cause, the wall of a plate Ring of its storey that generates its plane; each
 * stands over the plate island of that wall, or touches the wall along more than `TOUCH_LENGTH_CM`; and each Roof face stands over the island of a wall that generates it.
 * A Roof or Gable face of storey n that none of storey n's plate Rings' walls generates is one a Ring passing through storey n, or standing on another storey, has shaped.
 */
export function featureLocality(f: ShellFixture, b: ShellBuild): string[] {
  return roofFeatures(b).flatMap((face): string[] => {
    const plan = planOf(b, face.tag.storey);
    const plate = plateRings(f, face.tag.storey);
    const generating = causeWalls(b, plan, face).filter(w => ringsOfWall(plate, w).length > 0);
    const name = `${face.tag.kind} face ${face.id} of storey ${face.tag.storey}`;
    if (!generating.length) return [`${name}: no wall of a plate Ring of the storey generates it`];
    const overOwnIsland = generating.some(w => standsOver(face, plan.building.comps[w.comp]));
    return [
      ...(overOwnIsland || generating.some(w => isContact(boundaryAlong(face, w))) ? [] : [`${name}: stands over no plate island of its cause and touches its wall along no more than ${TOUCH_LENGTH_CM} cm`]),
      ...(face.tag.kind === 'Roof' && !overOwnIsland ? [`${name}: stands over no plate island that a wall generating it belongs to`] : []),
    ];
  });
}

/** One cricket as the locality decisions read it: its storey, the Rings that cause it, and its plan rectangle. */
export interface CricketCause { storey: number; label: string; causes: number[]; box: BBox }

/** The Rings whose sides generate a face of the cricket-free shell (decision 61): a Roof's walls' Rings, a Wall's or Gable's source sides' Rings. */
function ringsOfFace(f: ShellFixture, b: ShellBuild, face: ShellFace): number[] {
  if (face.tag.kind !== 'Roof') return face.sources.map(s => s.ringModelIndex);
  return causeWalls(b, planOf(b, face.tag.storey), face).flatMap(w => ringsOfWall(plateRings(f, face.tag.storey), w));
}

/** The crickets of a build, each with its causes: the Rings whose sides generate the two faces of its trough in the cricket-free shell (decision 61). */
export function cricketCauses(f: ShellFixture, b: ShellBuild): CricketCause[] {
  const ridges = inverseRidges(b.cricketFree, []);
  return b.union.plans.flatMap(plan => cricketsOfPlan(plan).map((c): CricketCause => {
    const {line, lo, hi, z} = c.junction;
    const ends = [lo, hi].map((s): Vec3 => { const p = onLineAt(line, s, 0); return [p.x, p.y, plan.plate + z]; });
    const trough = troughUnder(ridges, {z: plan.plate + z, ends});
    const causes = trough ? [...new Set(trough.sides.flatMap(s => ringsOfFace(f, b, b.cricketFree.faces[s.face])))] : [];
    return {storey: plan.storey, label: c.piece.label, causes, box: bboxOf(pieceRect(plan.building, c.piece))};
  }));
}

/** Whether two boxes share a plan area, or a boundary, of more than a sliver (decision 62): both overlaps are contact, or one is nil and the other contact. */
export function boxesContact(a: BBox, b: BBox): boolean {
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  const touching = (across: number, along: number): boolean => Math.abs(across) <= SHELL_TOLERANCE_CM && isContact(along);
  return (isContact(ox) && isContact(oy)) || touching(ox, oy) || touching(oy, ox);
}

/** Decisions 61 and 62 over crickets: each has a cause, and its plan stands over the plan of one of its causing Rings or against its wall. */
export function cricketViolations(f: ShellFixture, crickets: readonly CricketCause[]): string[] {
  return crickets.flatMap((c): string[] => {
    if (!c.causes.length) return [`cricket ${c.label}: no Ring causes it`];
    return c.causes.some(i => boxesContact(c.box, boxOfRect(f.rings[i].rect))) ? [] : [`cricket ${c.label}: its plan stands clear of every Ring that causes it`];
  });
}

/** Decisions 61 and 62 over a build's crickets. */
export const cricketLocality = (f: ShellFixture, b: ShellBuild): string[] => cricketViolations(f, cricketCauses(f, b));

/** Whether an edge anchors `face`, a roof part of storey `plan.storey`, through the face `other` on its far side (decision 65). */
function anchors(plan: StoreyPlan, kind: string, face: ShellFace, other: ShellFace): boolean {
  if (kind === 'Eaves') return true;
  if (other.tag.kind === 'Wall' && other.tag.storey === plan.storey) return true;
  return kind === 'Valley' && other.tag.kind === 'Roof' && other.tag.storey > plan.storey && plan.building.comps.some(comp => standsOver(face, comp));
}

/**
 * Decision 65, as amended (BSA.D453): every output face of storey n's roof parts is joined, through faces of those parts, to that storey's eaves, to a Wall face of that
 * storey, or to a Roof face of a storey above it at a valley, the face standing over its own plate island. Each face not reached is a line.
 */
export function detachedRoofFaces(b: ShellBuild): string[] {
  return b.union.plans.flatMap(plan => {
    const parts = roofPartFaces(b, plan.storey).filter(face => face.tag.kind === 'Roof' || face.tag.kind === 'Gable' || face.tag.kind === 'Cheek');
    const at = new Map(parts.map((face, i) => [face.id, i]));
    const together = makeUnionFind(parts.length);
    const anchored = new Set<number>();
    for (const edge of b.shell.edges) {
      const [p, q] = edge.faces;
      const [i, j] = [at.get(p), at.get(q)];
      if (i !== undefined && j !== undefined) together.join(i, j);
      if (i !== undefined && anchors(plan, edge.kind, parts[i], b.shell.faces[q])) anchored.add(i);
      if (j !== undefined && anchors(plan, edge.kind, parts[j], b.shell.faces[p])) anchored.add(j);
    }
    const reached = new Set([...anchored].map(together.find));
    return parts.filter((_, i) => !reached.has(together.find(i)))
      .map(face => `${face.tag.kind} face ${face.id} of storey ${plan.storey} is joined to neither its eaves, a Wall face of the storey, nor a Roof face above at a valley`);
  });
}
