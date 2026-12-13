// The backstop guard (covered-storey roofs decision 32 as extended by BSA.D461, F3): after the second union, the crickets whose footprint holds a defect
// of the final shell. Placement refuses on what the cricket-free shell shows (the margin, an end found nowhere, the end check), so a cricket whose own
// geometry makes an inverse ridge or an upright face in view is not seen until the final shell is read. The build turns such a cricket away and unions
// again without it, until none is left, so the trough stays and the standard invariant names it.
import {SHELL_TOLERANCE_CM} from './constants.ts';
import {CRICKET_UPRIGHT, cricketKey, cricketStubs} from './cricket.ts';
import {pieceRect} from './rise.ts';
import {BBox, bboxOf} from './roof/model.ts';
import {StoreyPlan, cricketsOfPlan} from './storey.ts';
import type {Vec3} from './tags.ts';
import {TroughShell, inverseRidges} from './trough.ts';

/** An upright face smaller than this is round-off, no face. */
const MIN_UPRIGHT_AREA_CM2 = 1e-4;

/** Whether the plan segment from `a` to `b` meets `box`, widened by the shell's tolerance. */
function segmentMeetsBox(a: Vec3, b: Vec3, box: BBox): boolean {
  let [t0, t1] = [0, 1];
  for (const [p, d, lo, hi] of [[a[0], b[0] - a[0], box.x0, box.x1], [a[1], b[1] - a[1], box.y0, box.y1]]) {
    const [from, to] = [lo - SHELL_TOLERANCE_CM, hi + SHELL_TOLERANCE_CM];
    if (Math.abs(d) < 1e-12) {
      if (p < from || p > to) return false;
    } else {
      const [u, v] = [(from - p) / d, (to - p) / d];
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
  }
  return t0 <= t1;
}

/** The plan segment an upright face stands on: between its loops' least and greatest points, by x then y. */
function uprightSpan(loops: readonly (readonly Vec3[])[]): [Vec3, Vec3] {
  const points = loops.flat().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return [points[0], points[points.length - 1]];
}

/**
 * The crickets of `plans`, by `cricketKey`, whose footprint holds a defect of the final `shell`: an inverse ridge (decision 76: each cricket's own stubs
 * exempt) lying between the cricket's plate and its ridge's height, or an upright face (`CRICKET_UPRIGHT`) of a part from `firstCricketPart` on, the parts
 * the crickets built. A footprint is the plan rectangle of the cricket's piece, widened by the shell's tolerance.
 */
export function heldCrickets(shell: TroughShell, plans: readonly StoreyPlan[], firstCricketPart: number): string[] {
  const ridges = inverseRidges(shell, cricketStubs(plans));
  const uprights = shell.faces
    .filter(f => f.tag.part >= firstCricketPart && Math.abs(f.normal[2]) < CRICKET_UPRIGHT && f.area > MIN_UPRIGHT_AREA_CM2)
    .map(f => uprightSpan(f.loops));
  return plans.flatMap(plan => cricketsOfPlan(plan).flatMap(({junction, ridge, piece}) => {
    const box = bboxOf(pieceRect(plan.building, piece));
    const [floor, top] = [plan.plate - SHELL_TOLERANCE_CM, plan.plate + ridge.z + SHELL_TOLERANCE_CM];
    const holdsRidge = ridges.some(r => segmentMeetsBox(r.a, r.b, box) && Math.min(r.a[2], r.b[2]) >= floor && Math.max(r.a[2], r.b[2]) <= top);
    return holdsRidge || uprights.some(([a, b]) => segmentMeetsBox(a, b, box)) ? [cricketKey(plan.storey, junction)] : [];
  }));
}
