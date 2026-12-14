// Spec decision 15 as amended (journal decision 111, F41): after the imprint, every output triangle lies wholly within
// one winning region, and its tag is that region's winner. Journal decision 122, F-A: the test is exact, a polygon
// test of each triangle against the raw faces, where seven sample points per triangle missed straddles a dense check
// caught. It reads the raw faces through `regions.ts`'s `prepareRawTri` area floor and decision 14's `retagCompare`,
// and the build's plane clusters for identity, and clips with `convex-2d.ts` in `planeFrame`'s frame, but none of `regions.ts`'s
// containment reads (F-B).
import {FaceTag, Vec3, identityKey, retagCompare, samePlane, tagLabel} from '../src/tags.ts';
import {ShellUnion, prepareRawTri} from '../src/union.ts';
import {HELD_INSET_CM, RETAG_SLACK_CM, planeFrame} from '../src/regions.ts';
import {AREA_EPS_PER_CM2, Convex, area2, ccw, erode, minus, orient2, overlap, uncoveredArea} from '../src/convex-2d.ts';
import {pointAt} from '../src/vec3.ts';
import type {Vec2} from 'manifold-3d';

/** What the region invariant reads of a union. */
export type RegionSource = Pick<ShellUnion, 'label' | 'mesh' | 'triTags' | 'tags' | 'parts'>;

/** Whether point `q` lies in the counter-clockwise triangle, allowing `slack` outside each side. */
const holds = (tri: Convex, q: Vec2, slack: number): boolean => [0, 1, 2].every(i => {
  const a = tri[i], b = tri[(i + 1) % 3];
  return orient2(a, b, q) / Math.hypot(b[0] - a[0], b[1] - a[1]) >= -slack;
});

/**
 * Every output triangle that does not lie wholly within one winning region, or whose tag is not its region's winner,
 * as text; empty when the union passes. Each identity's region on the triangle's oriented plane is the union of its raw
 * triangles; the winner is the strongest identity (decision 14) whose region meets the triangle, eroded by
 * `HELD_INSET_CM`, in positive area. The triangle straddles when its eroded self is not wholly covered by the
 * winner's region and a weaker identity's region meets what is left; a part covered by no region is unheld. An Internal
 * triangle that stayed Internal takes no part (decision 14). One the re-tag pass relabelled (BSA.D404) is read as a whole:
 * its tag must be the strongest identity whose region covers all of it, and there must be one.
 */
export function winningRegionViolations(u: RegionSource): string[] {
  const {table, planes, clusters} = u.tags;
  const raw: Vec3[][][] = table.map(() => []);
  for (const part of u.parts) {
    const {positions: P, tris, faceIDs} = part.soup;
    for (let t = 0; t < tris.length / 3; t++) {
      const f = faceIDs[t];
      const v = (j: number): Vec3 => [P[3 * tris[3 * t + j]], P[3 * tris[3 * t + j] + 1], P[3 * tris[3 * t + j] + 2]];
      if (prepareRawTri(v(0), v(1), v(2), planes[f].n)) raw[f].push([v(0), v(1), v(2)]);
    }
  }
  const peers = new Map<number, number[]>();
  const peersOf = (f: number): number[] => {
    let got = peers.get(f);
    if (!got) {
      got = table.map((_, g) => g).filter(g => table[g].kind !== 'Internal' && samePlane(planes[f], planes[g]));
      peers.set(f, got);
    }
    return got;
  };

  const out: string[] = [];
  const P = u.mesh.positions, T = u.mesh.tris;
  for (let t = 0; t < T.length / 3; t++) {
    const f = u.mesh.faceIDs[t];
    const relabelled = table[f].kind === 'Internal';
    if (relabelled && u.triTags[t].kind === 'Internal') continue;
    // The plane's own 2D frame, unforeshortened: every point is read in it after projection onto the plane.
    const to2 = planeFrame(planes[f]);

    // Each identity on the plane with its raw triangles, strongest first.
    const byIdentity = new Map<string, {tag: FaceTag; tris: Convex[]}>();
    for (const g of peersOf(f)) {
      const k = identityKey(table[g], planes[f], clusters);
      let entry = byIdentity.get(k);
      if (!entry) { entry = {tag: table[g], tris: []}; byIdentity.set(k, entry); }
      for (const r of raw[g]) entry.tris.push(ccw(r.map(to2)));
    }
    const identities = [...byIdentity.entries()].sort((a, b) => retagCompare(a[1].tag, b[1].tag));

    const corners = [0, 1, 2].map(j => to2(pointAt(P, T[3 * t + j])));
    const tri2 = ccw(corners);
    const where = `${u.label}: triangle ${t} (${[0, 1, 2].map(j => [0, 1, 2].map(a => P[3 * T[3 * t + j] + a].toFixed(2)).join(',')).join(' / ')})`;
    const eroded = erode(tri2, HELD_INSET_CM);
    let winner: string | undefined;
    if (relabelled) {
      // A relabelled Internal triangle is held whole; one too thin to erode is read uneroded.
      const read = eroded ?? tri2;
      const eps = AREA_EPS_PER_CM2 * Math.max(1, area2(read));
      // At or under the area tolerance every uncovered area passes, so such a triangle needs one raw triangle holding all three corners (BSA.D417).
      const holdsWhole = (e: {tris: Convex[]}): boolean =>
        area2(read) <= eps ? e.tris.some(r => tri2.every(c => holds(r, c, RETAG_SLACK_CM))) : uncoveredArea([read], e.tris) <= eps;
      winner = identities.find(([, e]) => holdsWhole(e))?.[0];
      if (!winner) { out.push(`${where} is tagged ${tagLabel(u.triTags[t])}, though no identity's raw faces hold all of it`); continue; }
    } else if (!eroded) {
      // Too thin to erode: read at the centroid, as the re-tag pass does.
      const c: Vec2 = [(tri2[0][0] + tri2[1][0] + tri2[2][0]) / 3, (tri2[0][1] + tri2[1][1] + tri2[2][1]) / 3];
      winner = identities.find(([, e]) => e.tris.some(r => holds(r, c, 0)))?.[0];
      if (!winner) { out.push(`${where}: its centroid lies on no raw face`); continue; }
    } else {
      const eps = AREA_EPS_PER_CM2 * Math.max(1, area2(eroded));
      const meets = (pieces: Convex[], tris: Convex[]): boolean => pieces.reduce((s, p) => s + tris.reduce((x, r) => x + overlap(p, r), 0), 0) > eps;
      const w = identities.find(([, e]) => meets([eroded], e.tris));
      if (!w) { out.push(`${where}: lies on no raw face`); continue; }
      winner = w[0];
      let left: Convex[] = [eroded];
      for (const r of w[1].tris) left = left.flatMap(p => minus(p, r));
      if (left.reduce((s, p) => s + area2(p), 0) > eps) {
        const other = identities.find(([k, e]) => k !== winner && meets(left, e.tris));
        if (other) out.push(`${where} straddles regions won by ${[winner, other[0]].sort().join(' and ')}`);
        else out.push(`${where}: part of it lies on no raw face`);
        continue;
      }
    }
    // Journal decision 272: a tuck's layer is labelled Tuck after the re-tag, keeping its storey, wall and plane; it is
    // read as the kind the re-tag gave it, the winner's.
    const tag = u.triTags[t];
    const won = byIdentity.get(winner)?.tag.kind;
    const own = identityKey(tag.kind === 'Tuck' && won ? {...tag, kind: won} : tag, planes[f], clusters);
    if (own !== winner) out.push(`${where} is tagged ${tagLabel(u.triTags[t])} in a region won by ${winner}`);
  }
  return out;
}
