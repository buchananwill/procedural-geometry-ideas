// Covered-storey roofs predictions 50 to 55 and 58 as readings of a build. Each returns violation lines, so a test asserts there are none and a failing build names its face.
import {NEGLIGIBLE_AREA_CM2, SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {planOutline} from '../src/cover.ts';
import {CUTTER_INSET_CM, planCut} from '../src/cut.ts';
import type {ShellFace} from '../src/faces.ts';
import {ShellFixture, storeysOf} from '../src/fixture.ts';
import {Wasm, regionOf, withSections} from '../src/manifold.ts';
import {insideIsland, insideLoops} from '../src/plan-region.ts';
import {storeyPieces} from '../src/rise.ts';
import {Building, Pt, add, compLoops, mul, pointInPoly} from '../src/roof/model.ts';
import {WALL_LINE_EPS} from '../src/roof/wall-line.ts';
import type {PlateIslandRef, ShellBuild} from '../src/shell.ts';
import type {PartKind} from '../src/storey.ts';
import {planStorey} from '../src/storey.ts';
import type {Vec3} from '../src/tags.ts';
import {faceSegments, planOf} from './shell-queries.ts';
import {SAMPLE_PERIOD_CM, sampleAxis} from './top-surface.ts';

/** The faces of storey `n` that come from its roof parts (hip solids, gable pieces, rises and crickets) rather than its wall prisms, by the part each carries. */
export function roofPartFaces(b: ShellBuild, n: number, kinds: readonly PartKind[] = ['hip', 'gable']): ShellFace[] {
  const kindOf = new Map(b.union.parts.map(p => [p.id, p.kind]));
  return b.shell.faces.filter(f => {
    const kind = kindOf.get(f.tag.part);
    return f.tag.storey === n && kind !== undefined && kinds.includes(kind);
  });
}

/** The vertices of a face's loops as plan points. */
const planOfLoops = (face: ShellFace): Pt[][] => face.loops.map(loop => loop.map(v => ({x: v[0], y: v[1]})));

/** The first plan point of the wall-top stretch `a` to `c` that `above` holds just inside the wall, or undefined where no stretch of it is held. */
function coveredStretch(above: Building, [a, c]: [Vec3, Vec3], inward: Pt): Pt | undefined {
  const alongX = Math.abs(c[0] - a[0]) >= Math.abs(c[1] - a[1]);
  const [from, to] = alongX ? [a[0], c[0]].sort((p, q) => p - q) : [a[1], c[1]].sort((p, q) => p - q);
  // The cover changes only where the outline turns, so each stretch between two of its vertices' coordinates is wholly covered or not.
  const breaks = [from, ...above.comps.flatMap(compLoops).flat().map(p => (alongX ? p.x : p.y)).filter(s => s > from && s < to).sort((p, q) => p - q), to];
  for (let i = 0; i + 1 < breaks.length; i++) {
    if (breaks[i + 1] - breaks[i] <= SHELL_TOLERANCE_CM) continue;
    const mid = (breaks[i] + breaks[i + 1]) / 2;
    const at = alongX ? {x: mid, y: a[1]} : {x: a[0], y: mid};
    if (above.inside(add(at, mul(inward, WALL_LINE_EPS)))) return at;
  }
  return undefined;
}

/** Whether a segment lies at the lowest level of its face. */
const isBottomEdge = (level: number, [a, c]: [Vec3, Vec3]): boolean => Math.abs(a[2] - level) <= SHELL_TOLERANCE_CM && Math.abs(c[2] - level) <= SHELL_TOLERANCE_CM;

/**
 * Prediction 54: every Gable face of storey n among `faces` that stands on a stretch of wall top storey n + 1 covers (decision 13: storey n + 1's plan holds the point just
 * inside the wall), each a line naming the face and a point of the stretch. A face is read along its bottom edges, each cut where the covering plan's outline turns.
 */
export function gablesOnCoveredWallTop(f: ShellFixture, faces: readonly ShellFace[]): string[] {
  const outlineAbove = new Map(storeysOf(f).map(n => [n, planOutline(f, n + 1)]));
  return faces.flatMap(face => {
    const above = outlineAbove.get(face.tag.storey);
    if (face.tag.kind !== 'Gable' || !above) return [];
    const inward = {x: -face.normal[0], y: -face.normal[1]};
    const level = Math.min(...face.loops.flat().map(v => v[2]));
    const hit = faceSegments(face).filter(segment => isBottomEdge(level, segment)).map(segment => coveredStretch(above, segment, inward)).find(p => p !== undefined);
    return hit ? [`Gable face ${face.id} of storey ${face.tag.storey} stands on a wall top storey ${face.tag.storey + 1} covers, at (${hit.x.toFixed(2)}, ${hit.y.toFixed(2)})`] : [];
  });
}

/** Where along a boundary segment of an upright face the probes lie, as fractions of it. */
const SEGMENT_PROBES = [0.25, 0.5, 0.75];

/** Whether an upright face's boundary passes inside the cutter outline `cutter`. */
const uprightFaceInside = (face: ShellFace, cutter: Pt[][]): boolean =>
  faceSegments(face).some(([a, c]) => SEGMENT_PROBES.some(t => insideLoops(cutter, {x: a[0] + (c[0] - a[0]) * t, y: a[1] + (c[1] - a[1]) * t})));

/** Whether a sloping face's plan region overlaps the cutter outline `cutter` by more than a negligible area. */
const slopedFaceInside = (wasm: Wasm, face: ShellFace, cutter: Pt[][]): boolean =>
  withSections(keep => regionOf(wasm, keep, planOfLoops(face), 'EvenOdd').intersect(regionOf(wasm, keep, cutter, 'EvenOdd')).area() > NEGLIGIBLE_AREA_CM2);

/** A face is upright where its normal lies level. */
const UPRIGHT_NORMAL_Z = 1e-3;

/** Prediction 55: every face of storey n's roof parts whose plan lies inside a cut island's cutter outline (the island inset `CUTTER_INSET_CM`) and stands above the cutter's start, each a line. */
export function cutterIntrusions(wasm: Wasm, b: ShellBuild): string[] {
  return b.union.plans.filter(plan => plan.cuts.length > 0).flatMap(plan => {
    const {cutters} = planCut(wasm, plan);
    const start = plan.plate + CUTTER_INSET_CM + SHELL_TOLERANCE_CM;
    return roofPartFaces(b, plan.storey).filter(face => Math.max(...face.loops.flat().map(v => v[2])) > start).filter(face => {
      const upright = Math.abs(face.normal[2]) < UPRIGHT_NORMAL_Z;
      return cutters.some(cutter => (upright ? uprightFaceInside(face, cutter) : slopedFaceInside(wasm, face, cutter)));
    }).map(face => `${face.tag.kind} face ${face.id} of storey ${plan.storey} lies inside a cut island's cutter outline`);
  });
}

/** Whether a build's storey ends a wedge earlier than its plan does: a piece or rise whose `farDist` the build shortened (decision 17). */
export function endsAWedgeEarly(f: ShellFixture, b: ShellBuild): boolean {
  return storeysOf(f).some(n => {
    const planned = storeyPieces(planStorey(f, n));
    return storeyPieces(planOf(b, n)).some((p, i) => p.farDist < planned[i].farDist - SHELL_TOLERANCE_CM);
  });
}

/** The height of the output faces of storeys below `storey` that stand over `p`, the highest; undefined where none does. */
function lowerRoofAt(b: ShellBuild, storey: number, p: Pt): number | undefined {
  const heights = b.shell.faces
    .filter(face => face.tag.storey < storey && (face.tag.kind === 'Roof' || face.tag.kind === 'Gable') && Math.abs(face.normal[2]) > UPRIGHT_NORMAL_Z)
    .filter(face => planOfLoops(face).filter(loop => pointInPoly(p, loop)).length % 2 === 1)
    .map(face => (face.offset - face.normal[0] * p.x - face.normal[1] * p.y) / face.normal[2]);
  return heights.length ? Math.max(...heights) : undefined;
}

/**
 * Prediction 58, the first half: each island of `swallowed` lies wholly under a lower roof of the build. Every sample of the island's plate outside storey n + 1's plan
 * is a line where no output roof or gable of a lower storey stands over it, at least `SHELL_TOLERANCE_CM` above the plate; an island with no sample is a line.
 */
export function swallowedViolations(b: ShellBuild, swallowed: readonly PlateIslandRef[]): string[] {
  return swallowed.flatMap(({storey, island}): string[] => {
    const plan = planOf(b, storey), comp = plan.building.comps[island];
    const above = b.union.plans.filter(p => p.storey === storey + 1).flatMap(p => p.wallBuilding.comps);
    const {x0, y0, x1, y1} = plan.building.bbox;
    const samples = sampleAxis(x0 - SAMPLE_PERIOD_CM, x1 + SAMPLE_PERIOD_CM).flatMap(x => sampleAxis(y0 - SAMPLE_PERIOD_CM, y1 + SAMPLE_PERIOD_CM).map((y): Pt => ({x, y})))
      .filter(p => insideIsland(comp, p) && !above.some(held => insideIsland(held, p)));
    if (!samples.length) return [`storey ${storey} island ${island} is swallowed and has no plate outside the storey above to read`];
    const bare = samples.filter(p => (lowerRoofAt(b, storey, p) ?? -Infinity) < plan.plate + SHELL_TOLERANCE_CM);
    return bare.length ? [`storey ${storey} island ${island} is swallowed and no lower roof stands over ${bare.length} of ${samples.length} samples of it, first (${bare[0].x}, ${bare[0].y})`] : [];
  });
}
