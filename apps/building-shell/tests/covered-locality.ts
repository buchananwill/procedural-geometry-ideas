// Covered-storey roofs locality (decisions 60 to 65), as readings of a build: the cause of each feature (decision 61), whether it is local (62 and 63), which wall of
// which plate Ring generates each Roof face (64) and whether a storey's roof parts are connected to its eaves or its walls (65). Each reading returns violation lines, so
// a test asserts there are none and a failing build names its face.
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {CRICKET_LABEL} from '../src/cricket.ts';
import type {ShellFace} from '../src/faces.ts';
import {ShellFixture} from '../src/fixture.ts';
import {insideIsland} from '../src/plan-region.ts';
import {ringSideLines} from '../src/ring-forms.ts';
import {storeyPieces} from '../src/rise.ts';
import {Comp, Pt, Rect, Wall} from '../src/roof/model.ts';
import type {ShellBuild} from '../src/shell.ts';
import type {StoreyPlan} from '../src/storey.ts';
import {Vec3} from '../src/tags.ts';
import {InverseRidge, inverseRidges} from '../src/trough.ts';
import {plateRings} from '../src/cover.ts';
import {roofPartFaces} from './covered-roofs.ts';

/** A feature touches its cause's wall in plan where the two share this much boundary: anything shorter is a sliver, and contiguity along a sliver decides nothing (decision 62). */
export const TOUCH_LENGTH_CM = 1;

/** The plan points that stand for a face: every vertex of every loop, and the middle of every edge. */
function planPoints(face: ShellFace): Pt[] {
  return face.loops.flatMap(loop => loop.flatMap((a, i): Pt[] => {
    const c = loop[(i + 1) % loop.length];
    return [{x: a[0], y: a[1]}, {x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2}];
  }));
}

/** Whether the face's plan region stands wholly over the island `comp`, its boundary included. */
const standsOver = (face: ShellFace, comp: Comp): boolean => planPoints(face).every(p => insideIsland(comp, p, true));

/** The plan rectangle of a face's loops: `[x0, y0, x1, y1]`. */
export function planBox(faces: readonly ShellFace[]): Rect {
  const xs = faces.flatMap(f => f.loops.flat().map(v => v[0])), ys = faces.flatMap(f => f.loops.flat().map(v => v[1]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** The ring indices (`StoreyRing.index`) of the Rings among `rings` whose side lies on the wall `w` with the footprint on the wall's side and shares more than a tolerance of its span. */
export function ringsOfWall(rings: ReturnType<typeof plateRings>, w: Wall): number[] {
  const alongX = w.a.y === w.b.y;
  const [lo, hi] = alongX ? [Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x)] : [Math.min(w.a.y, w.b.y), Math.max(w.a.y, w.b.y)];
  const at = alongX ? w.a.y : w.a.x;
  const inward = alongX ? Math.sign(w.n.y) : Math.sign(w.n.x);
  return rings.filter(({ring}) => Object.values(ringSideLines(ring.rect)).some(line => {
    const side = line.n.startsWith('+') ? 1 : -1;
    return line.axis === (alongX ? 'y' : 'x') && Math.abs(line.at - at) <= SHELL_TOLERANCE_CM && side === inward
      && Math.min(hi, line.hi) - Math.max(lo, line.lo) > SHELL_TOLERANCE_CM;
  })).map(r => r.index);
}

/** The plan a face's storey is built from. */
function planOf(b: ShellBuild, storey: number): StoreyPlan {
  const plan = b.union.plans.find(p => p.storey === storey);
  if (!plan) throw new Error(`${b.shell.fixture}: no plan of storey ${storey}`);
  return plan;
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
  const part = b.union.parts.find(p => p.id === face.tag.part);
  return pieces.filter(p => part?.name.includes(`(${p.label})`)).map(p => p.wall);
}

/** A feature of a storey's roof: a Roof or Gable face of its roof parts, no cricket's. */
export function roofFeatures(b: ShellBuild): ShellFace[] {
  const cricketParts = new Set(b.union.parts.filter(p => p.name.includes(CRICKET_LABEL)).map(p => p.id));
  return b.union.plans.flatMap(plan => roofPartFaces(b, plan.storey)).filter(f => (f.tag.kind === 'Roof' || f.tag.kind === 'Gable') && !cricketParts.has(f.tag.part));
}

/** The length two collinear plan segments share, 0 where they do not lie on one line. */
function sharedLength(a: Pt, c: Pt, p: Pt, q: Pt): number {
  const cross = (u: Pt, v: Pt, w: Pt): number => ((v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x)) / Math.hypot(v.x - u.x, v.y - u.y);
  if (!(Math.hypot(a.x - c.x, a.y - c.y) > 0) || Math.abs(cross(a, c, p)) > SHELL_TOLERANCE_CM || Math.abs(cross(a, c, q)) > SHELL_TOLERANCE_CM) return 0;
  const len = Math.hypot(c.x - a.x, c.y - a.y);
  const at = (v: Pt): number => ((v.x - a.x) * (c.x - a.x) + (v.y - a.y) * (c.y - a.y)) / len;
  const [lo, hi] = [Math.max(0, Math.min(at(p), at(q))), Math.min(len, Math.max(at(p), at(q)))];
  return Math.max(0, hi - lo);
}

/** How much of a face's plan boundary lies along the wall `w`. */
function boundaryAlong(face: ShellFace, w: Wall): number {
  return face.loops.reduce((sum, loop) => sum + loop.reduce((s, a, i) => {
    const c = loop[(i + 1) % loop.length];
    return s + sharedLength(w.a, w.b, {x: a[0], y: a[1]}, {x: c[0], y: c[1]});
  }, 0), 0);
}

/**
 * Decisions 61, 62 and 64 over a build's roof features (no cricket's): each has a cause, the wall of a plate Ring of its storey that generates its plane; and each
 * stands over the plate island of that wall, or touches the wall along more than `TOUCH_LENGTH_CM`. A Roof or Gable face of storey n that none of storey n's plate
 * Rings' walls generates is one a Ring passing through storey n, or standing on another storey, has shaped.
 */
export function featureLocality(f: ShellFixture, b: ShellBuild): string[] {
  return roofFeatures(b).flatMap((face): string[] => {
    const plan = planOf(b, face.tag.storey);
    const walls = causeWalls(b, plan, face);
    const named = `${face.tag.kind} face ${face.id} of storey ${face.tag.storey}`;
    const plate = plateRings(f, face.tag.storey);
    const generating = walls.filter(w => ringsOfWall(plate, w).length > 0);
    if (!generating.length) return [`${named}: no wall of a plate Ring of the storey generates it`];
    const local = generating.some(w => standsOver(face, plan.building.comps[w.comp]) || boundaryAlong(face, w) > TOUCH_LENGTH_CM);
    return local ? [] : [`${named}: stands over no plate island of its cause and touches its wall along no more than ${TOUCH_LENGTH_CM} cm`];
  });
}

/** The edges of a cricket-free shell that make a junction's trough, matched to a cricket's junction by its ends. */
function troughOf(ridges: readonly InverseRidge[], ends: readonly [Vec3, Vec3]): InverseRidge | undefined {
  const near = (p: Vec3, q: Vec3): boolean => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.05 && Math.abs(p[2] - q[2]) <= 0.05;
  return ridges.find(r => (near(r.a, ends[0]) && near(r.b, ends[1])) || (near(r.a, ends[1]) && near(r.b, ends[0])));
}

/** One cricket as the locality decisions read it: its storey, the Rings that cause it, and the plan rectangle of its output faces. */
export interface CricketCause { storey: number; label: string; causes: number[]; box: Rect | undefined }

/** The Rings whose sides generate a face of the cricket-free shell (decision 61): a Roof's walls' Rings, a Wall's or Gable's source sides' Rings. */
function ringsOfFace(f: ShellFixture, b: ShellBuild, face: ShellFace): number[] {
  if (face.tag.kind === 'Roof' || face.tag.kind === 'Gable') {
    const plan = planOf(b, face.tag.storey);
    return causeWalls(b, plan, face).flatMap(w => ringsOfWall(plateRings(f, face.tag.storey), w));
  }
  return face.sources.map(s => s.ringModelIndex);
}

/** The face of `faces` with id `id`. */
function faceOf(faces: readonly ShellFace[], id: number): ShellFace {
  const face = faces.find(x => x.id === id);
  if (!face) throw new Error(`no face ${id}`);
  return face;
}

/** The crickets of a build, each with its causes: the Rings whose sides generate the two faces of its trough in the cricket-free shell (decision 61). */
export function cricketCauses(f: ShellFixture, b: ShellBuild): CricketCause[] {
  const ridges = inverseRidges(b.cricketFree, []);
  const parts = b.union.parts.filter(p => p.name.includes(CRICKET_LABEL));
  return b.union.plans.flatMap(plan => (plan.crickets ?? []).flatMap((c): CricketCause[] => {
    const {line, lo, hi, z} = c.junction;
    const [p, q]: [Vec3, Vec3] = line.axis === 'y' ? [[lo, line.at, plan.plate + z], [hi, line.at, plan.plate + z]] : [[line.at, lo, plan.plate + z], [line.at, hi, plan.plate + z]];
    const trough = troughOf(ridges, [p, q]);
    if (!trough) return [{storey: plan.storey, label: c.piece.label, causes: [], box: undefined}];
    const causes = [...new Set(trough.sides.flatMap(s => ringsOfFace(f, b, faceOf(b.cricketFree.faces, s.face))))];
    const own = parts.filter(part => part.name.includes(c.piece.label));
    const faces = b.shell.faces.filter(face => own.some(part => part.id === face.tag.part));
    return [{storey: plan.storey, label: c.piece.label, causes, box: faces.length ? planBox(faces) : undefined}];
  }));
}

/** Whether two plan rectangles overlap or touch, within the shell tolerance. */
const meets = ([a0, b0, a1, b1]: Rect, [c0, d0, c1, d1]: Rect): boolean =>
  a0 <= c1 + SHELL_TOLERANCE_CM && c0 <= a1 + SHELL_TOLERANCE_CM && b0 <= d1 + SHELL_TOLERANCE_CM && d0 <= b1 + SHELL_TOLERANCE_CM;

/** Decisions 61 and 62 over a build's crickets: each has a cause, and its plan meets the plan of one of its causing Rings (it stands over its plate or against its wall). */
export function cricketLocality(f: ShellFixture, b: ShellBuild): string[] {
  return cricketCauses(f, b).flatMap((c): string[] => {
    if (!c.causes.length) return [`cricket ${c.label}: no Ring causes it`];
    if (!c.box) return [];
    const box = c.box;
    return c.causes.some(i => meets(box, f.rings[i].rect)) ? [] : [`cricket ${c.label}: its plan stands clear of every Ring that causes it`];
  });
}

/**
 * Decision 65: every output face of storey n's roof parts is joined to storey n's eaves or to a Wall face of storey n through faces of storey n's roof parts: a face
 * that has an Edge to a Wall face of the storey, or of kind Eaves, or to another such face already reached. Each face not reached is a line.
 */
export function detachedRoofFaces(b: ShellBuild): string[] {
  return b.union.plans.flatMap(plan => {
    const parts = roofPartFaces(b, plan.storey).filter(face => face.tag.kind === 'Roof' || face.tag.kind === 'Gable' || face.tag.kind === 'Cheek');
    const ids = new Set(parts.map(face => face.id));
    const walls = new Set(b.shell.faces.filter(face => face.tag.kind === 'Wall' && face.tag.storey === plan.storey).map(face => face.id));
    const reached = new Set<number>(parts.filter(face => b.shell.edges.some(e => e.faces.includes(face.id) && (e.kind === 'Eaves' || e.faces.some(o => walls.has(o))))).map(face => face.id));
    for (let grew = true; grew;) {
      grew = false;
      for (const e of b.shell.edges) {
        const [p, q] = e.faces;
        if (ids.has(p) && ids.has(q) && reached.has(p) !== reached.has(q)) { reached.add(p); reached.add(q); grew = true; }
      }
    }
    return parts.filter(face => !reached.has(face.id)).map(face => `${face.tag.kind} face ${face.id} of storey ${plan.storey} is joined to neither its eaves nor a Wall face of the storey`);
  });
}
