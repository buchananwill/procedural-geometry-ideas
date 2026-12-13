// `solveRoofParts` re-types `runB`'s logic (the weights, the solve loop, the default faces, the pieces loop), so this
// checks the two agree: every roof-gable case, built as one storey of raw parts from `solveRoofParts` and unioned, must
// stand at `runB`'s height plus the plate at every grid point strictly inside its footprint. The courtyards 9a to 9d
// are each one island with its hole (holed roof decision 36).
import {beforeAll, describe, expect, it} from 'vitest';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {CASES} from '../src/roof/cases.ts';
import {runB} from '../src/roof/algoB.ts';
import {Building, Pt, bboxOf, cross, dot, sub} from '../src/roof/model.ts';
import {CRICKET_LABEL, CRICKET_UPRIGHT, cricketStubs} from '../src/cricket.ts';
import {pieceRect} from '../src/rise.ts';
import {cricketsOf, cricketsOfPlan, planBuilding} from '../src/storey.ts';
import {inverseRidges} from '../src/trough.ts';
import {BuildOptions} from '../src/build-options.ts';
import {readTroughShell, unionStaged} from '../src/union.ts';
import {inBox} from './shell-queries.ts';
import {topHeight} from './top-surface.ts';

const PLATE = 300;
const STEP = 25;
/**
 * The grid's offsets from the bounding box corner. Half a step plus 0.3 cm in x and 0.7 cm in y keeps x - y and
 * x + y off the lattice, so no point lies on a 45 degree hip line through the cases' 50 cm corners. On such a line
 * `runB`'s point-in-polygon can fall into the float crack between two skeleton faces and return null (case 7i at
 * (62.5, 437.5), where the union stands at the right 362.5).
 */
const OFFSET_X = STEP / 2 + 0.3;
const OFFSET_Y = STEP / 2 + 0.7;
/** Grid points this close to a wall line are not strictly inside. */
const WALL_CLEARANCE = 0.5;

/**
 * `runB` places no cricket, so the union it is compared with is the build's cricket-free shell: `{crickets: false}` makes the
 * build its first union (covered-storey roofs decision 35), which no cricket's faces lift. Crickets-on, the union stands
 * above `runB` over each cricket's patch: cases 2d, 4j and 8a were red from U3's crickets (BSA.F143) until this compared like with like.
 */
const CRICKET_FREE: BuildOptions = {crickets: false};
/** The junction reader `unionStaged` takes: with crickets off it is never called, so a call is a fault. */
const readNoJunction = (): never => { throw new Error('crickets are off: no junction is read'); };

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

function clearOfWalls(b: Building, p: Pt): boolean {
  return b.walls.every(w => {
    const t = dot(sub(p, w.a), w.dir);
    if (t < -WALL_CLEARANCE || t > w.len + WALL_CLEARANCE) return true;
    return Math.abs(cross(w.dir, sub(p, w.a))) > WALL_CLEARANCE;
  });
}

/** Cases 9a to 9d, the courtyards: each one island with its hole, as `buildCourtyard` builds it (holed roof decision 36). */
const courtyards = CASES.filter(c => c.build().comps.some(comp => comp.holes.length > 0));

/**
 * The union's surviving Cheek identities per case, as measured after journal decision 75 put every wall-line face
 * under Gable; a case not listed has none. Each is a B CHEEK, and each surviving face is a band end on no wall line:
 * - 2b: wall 1 (x=1000 y[0,150]), on y = 150 facing +y, 11250 cm²;
 * - 4b: wall 5 (x=1000 y[150,350]), on y = 150 facing -y and on y = 350 facing +y, 11250 cm² each;
 * - 8b: wall 1 (y=0 x[800,1000]), on x = 800 facing -x, 17500 cm².
 *
 * Journal decision 96 keys a Cheek's identity by its oriented plane, not its wall, so 4b's two faces of wall 5 on two
 * planes are two identities: 4b is re-measured 1 -> 2. The faces and their areas are unchanged.
 */
const MEASURED_CHEEKS: Record<string, number> = {'2b': 1, '4b': 2, '8b': 1};

/** The cases whose roofs hold a trough, so that the default build places a cricket on each (BSA.F143): the cases above compare these with crickets off. */
const CRICKET_CASES: readonly string[] = ['2d', '4j', '8a'];

describe('solveRoofParts agrees with runB', () => {
  it('covers every case: all 53, the four courtyards 9a to 9d among them', () => {
    expect(CASES.length).toBe(53);
    expect(courtyards.map(c => c.id)).toEqual(['9a', '9b', '9c', '9d']);
  });

  it.each(CASES)('case $id: the union top surface is runB plus the plate', c => {
    const b = c.build();
    const u = unionStaged(wasm, `case ${c.id}`, [planBuilding(`case ${c.id}`, 0, 0, PLATE, b)], readNoJunction, CRICKET_FREE).union;
    expect(u.status).toBe('NoError');
    expect(u.closed).toBe(true);
    // A courtyard's ring is one tunnel from the ground to the sky. (Other cases are not pinned here: 8e is two islands,
    // which Manifold counts as genus -1.)
    if (courtyards.includes(c)) expect(u.genus).toBe(1);
    // No Internal face survives: the plate caps are each other's partners.
    expect(u.survivingInternal).toBe(0);
    expect(u.cheeks).toBe(MEASURED_CHEEKS[c.id] ?? 0);
    const surface = runB(b, {far: 'plane'});
    const misses: string[] = [];
    let checked = 0;
    for (let x = b.bbox.x0 + OFFSET_X; x < b.bbox.x1; x += STEP) {
      for (let y = b.bbox.y0 + OFFSET_Y; y < b.bbox.y1; y += STEP) {
        const p = {x, y};
        if (!b.inside(p) || !clearOfWalls(b, p)) continue;
        checked++;
        const want = surface.eval(p);
        const got = topHeight(u.mesh, p);
        if (!want || got === undefined) { misses.push(`(${x},${y}): runB ${want?.h ?? 'null'}, union ${got}`); continue; }
        if (Math.abs(got - (want.h + PLATE)) > SHELL_TOLERANCE_CM) misses.push(`(${x},${y}): runB ${want.h + PLATE}, union ${got}`);
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(misses.slice(0, 10)).toEqual([]);
  }, 60_000);

  // BSA.D461, F14: the crickets cases 2d, 4j and 8a place are no part of the comparison above, so each case is built again with crickets on. Its final shell holds no inverse ridge (decision 76)
  // and no upright face of a cricket's part in view (decision 78's vertical-face reading), and its top surface is runB's plus the plate outside every cricket's plan rectangle, and no lower inside one.
  it.each(CASES)('case $id: built with crickets on, it holds no inverse ridge and no vertical face of a cricket, and agrees with runB outside its crickets', c => {
    const b = c.build();
    const staged = unionStaged(wasm, `case ${c.id}`, [planBuilding(`case ${c.id}`, 0, 0, PLATE, b)], readTroughShell);
    const {union: u} = staged, crickets = cricketsOf(u.plans);
    expect(u.status).toBe('NoError');
    expect(u.closed).toBe(true);
    expect(crickets.length > 0).toBe(CRICKET_CASES.includes(c.id));
    const shell = readTroughShell(u);
    expect(inverseRidges(shell, cricketStubs(u.plans)).map(r => `inverse ridge from (${r.a}) to (${r.b})`)).toEqual([]);
    const cricketPartIds = new Set(u.parts.filter(part => part.name.includes(CRICKET_LABEL)).map(part => part.id));
    expect(shell.faces.filter(f => cricketPartIds.has(f.tag.part) && Math.abs(f.normal[2]) < CRICKET_UPRIGHT && f.area > 1e-4).map(f => `${f.tag.kind} face ${f.id} of ${f.area.toFixed(1)} cm2`)).toEqual([]);
    const boxes = u.plans.flatMap(plan => cricketsOfPlan(plan).map(k => bboxOf(pieceRect(plan.building, k.piece))));
    const surface = runB(b, {far: 'plane'});
    const misses: string[] = [];
    for (let x = b.bbox.x0 + OFFSET_X; x < b.bbox.x1; x += STEP) {
      for (let y = b.bbox.y0 + OFFSET_Y; y < b.bbox.y1; y += STEP) {
        const p = {x, y}, want = surface.eval(p), got = topHeight(u.mesh, p);
        if (!b.inside(p) || !clearOfWalls(b, p) || !want || got === undefined) continue;
        const over = got - (want.h + PLATE);
        if (over < -SHELL_TOLERANCE_CM || (over > SHELL_TOLERANCE_CM && !boxes.some(box => inBox(p, box)))) misses.push(`(${x},${y}): runB ${want.h + PLATE}, union ${got}`);
      }
    }
    expect(misses.slice(0, 10)).toEqual([]);
  }, 60_000);
});
