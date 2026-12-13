// The backstop guard of covered-storey roofs decision 32 (BSA.D461, F3), read off the second union's own shell.
import {NEGLIGIBLE_AREA_CM2, SHELL_TOLERANCE_CM} from './constants.ts';
import {CRICKET_UPRIGHT, cricketKey, cricketStubs, isCricketPart} from './cricket.ts';
import {segmentMeetsBox} from './plan-region.ts';
import {pieceRect} from './rise.ts';
import {BBox, Pt, bboxOf} from './roof/model.ts';
import {RawPart, StoreyPlan, cricketsOfPlan} from './storey.ts';
import type {Vec3} from './tags.ts';
import {TroughShell, inverseRidges} from './trough.ts';

/** Whether the plan segment from `a` to `b` meets `box`, widened by the shell's tolerance. */
const meetsFootprint = (a: Vec3, b: Vec3, box: BBox): boolean => {
  const plan = (p: Vec3): Pt => ({x: p[0], y: p[1]});
  return segmentMeetsBox(plan(a), plan(b), box, SHELL_TOLERANCE_CM);
};

/** The plan segment an upright face stands on: between its loops' least and greatest points, by x then y. */
function uprightSpan(loops: readonly (readonly Vec3[])[]): [Vec3, Vec3] {
  const points = loops.flat().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return [points[0], points[points.length - 1]];
}

/**
 * The crickets of `plans`, by `cricketKey`, whose footprint holds a defect of the final `shell`, read from the union's raw `parts`: an inverse ridge
 * (decision 76: each cricket's own stubs exempt) lying between the cricket's plate and its ridge's height, or an upright face (`CRICKET_UPRIGHT`) of a
 * cricket's part. A footprint is the plan rectangle of the cricket's piece, widened by the shell's tolerance.
 */
export function heldCrickets(shell: TroughShell, parts: readonly RawPart[], plans: readonly StoreyPlan[]): string[] {
  const ridges = inverseRidges(shell, cricketStubs(plans));
  const cricketPartIds = new Set(parts.filter(isCricketPart).map(part => part.id));
  const uprights = shell.faces
    .filter(f => cricketPartIds.has(f.tag.part) && Math.abs(f.normal[2]) < CRICKET_UPRIGHT && f.area > NEGLIGIBLE_AREA_CM2)
    .map(f => uprightSpan(f.loops));
  return plans.flatMap(plan => cricketsOfPlan(plan).flatMap(({junction, ridge, piece}) => {
    const box = bboxOf(pieceRect(plan.building, piece));
    const [floor, top] = [plan.plate - SHELL_TOLERANCE_CM, plan.plate + ridge.z + SHELL_TOLERANCE_CM];
    const holdsRidge = ridges.some(r => meetsFootprint(r.a, r.b, box) && Math.min(r.a[2], r.b[2]) >= floor && Math.max(r.a[2], r.b[2]) <= top);
    const holdsUpright = uprights.some(([a, b]) => meetsFootprint(a, b, box));
    return holdsRidge || holdsUpright ? [cricketKey(plan.storey, junction)] : [];
  }));
}
