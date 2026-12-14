// Covered-storey roofs decision 32's backstop guard (BSA.D461, F3): after the second union the build reads the final shell, and a cricket whose footprint
// holds an inverse ridge or an upright face of a cricket's part is turned away, the second union built again without it. The unit tests read
// `heldCrickets` on FrontBlock's one cricket, with a defect planted where each reading looks; the build tests hand the placement a shell that lies about a
// roof, so it places a cricket whose end stands out of the real roof, and the build must turn it away. The tests' own readings (`cricketEnds`,
// `inverseRidgeViolations`) stay theirs, independent of the guard (BSA.D445).
import {beforeAll, describe, expect, it} from 'vitest';
import {cricketKey, withCrickets} from '../src/cricket.ts';
import {heldCrickets} from '../src/cricket-guard.ts';
import type {ShellFace} from '../src/faces.ts';
import {goldenText, unionStages} from '../src/golden.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {BuildingShell, ShellBuild, buildShellDetailed, buildShellFromUnion, readFirstUnion} from '../src/shell.ts';
import {buildCrickets, buildStoreyParts, cricketsOf, cricketsOfPlan, makePartContext} from '../src/storey.ts';
import {makeShellTags} from '../src/tags.ts';
import type {Vec3} from '../src/tags.ts';
import {unionRawParts, unionShellStaged} from '../src/union.ts';
import {cricketEnds} from './cricket-ends.ts';
import {covered, golden} from './covered-roofs.ts';
import {fallingFaces, levelEdge} from './hand-shells.ts';
import {inverseRidgeViolations} from './shell-invariants.ts';
import {cricketBoxes, cricketParts, plantedFace, withFace} from './shell-queries.ts';
import {decidedStoreys, found} from './test-builds.ts';

const FRONT_BLOCK = covered('FrontBlock');
const COURT_16 = golden('Court16Seed1h250');

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

/** FrontBlock's build, with its one cricket: its key, its plan rectangle and the id of the first part a cricket built. */
async function frontBlock() {
  const b = await buildShellDetailed(FRONT_BLOCK);
  const [plan] = b.union.plans, [cricket] = cricketsOfPlan(plan);
  return {b, plan, key: cricketKey(plan.storey, cricket.junction), box: cricketBoxes(b)[0], cricketPart: cricketParts(b)[0].id};
}

/** The id of a raw part of a storey: one no cricket built. */
const storeyPart = (b: ShellBuild): number => found(b.union.parts.find(p => !cricketParts(b).includes(p)), 'a storey part').id;

describe('heldCrickets: the crickets whose footprint holds a defect of the final shell', () => {
  it('names none in a clean final shell: FrontBlock\'s own', async () => {
    const {b} = await frontBlock();
    expect(heldCrickets(b.shell, b.union.parts, b.union.plans)).toEqual([]);
  });

  it('an inverse ridge the cricket\'s stubs do not cover: the cricket-free shell, read against the cricket, holds its trough', async () => {
    const {b, key} = await frontBlock();
    expect(inverseRidgeViolations({shell: b.cricketFree, union: b.union}).length).toBeGreaterThan(0);
    expect(heldCrickets(b.cricketFree, b.union.parts, b.union.plans)).toEqual([key]);
  });

  describe('a trough planted in a hand shell, along y at x = 500 from y = 390 to 410 (the cricket stands on y = 400, x 400 to 600)', () => {
    const trough = (x: number, z: number, y0: number, y1: number) => ({
      faces: fallingFaces(0.5), edges: [levelEdge(0, [x, y0, z], [x, y1, z], [0, 1])],
    });

    it('holds the cricket where it lies in the footprint, between the plate and the ridge', async () => {
      const {plan, key, b} = await frontBlock();
      expect(heldCrickets(trough(500, plan.plate + 100, 390, 410), b.union.parts, b.union.plans)).toEqual([key]);
    });

    it('holds none where it lies beside the footprint', async () => {
      const {plan, b} = await frontBlock();
      expect(heldCrickets(trough(700, plan.plate + 100, 390, 410), b.union.parts, b.union.plans)).toEqual([]);
      expect(heldCrickets(trough(500, plan.plate + 100, 300, 350), b.union.parts, b.union.plans)).toEqual([]);
    });

    it('holds none where it lies over the cricket\'s ridge, on a storey above', async () => {
      const {plan, b} = await frontBlock();
      expect(heldCrickets(trough(500, plan.plate + 400, 390, 410), b.union.parts, b.union.plans)).toEqual([]);
    });
  });

  describe('an upright face planted in the final shell', () => {
    /** An upright Cheek of part `part`, on the plane y = `y`, from x = 450 to 550 and 20 cm high over the plate. */
    const upright = (y: number, plate: number, part: number) =>
      plantedFace('Cheek', {part}, [0, 1, 0], [[450, y, plate], [550, y, plate], [550, y, plate + 20], [450, y, plate + 20]]);

    it('holds the cricket whose footprint the face of a cricket part stands in', async () => {
      const {b, plan, box, key, cricketPart} = await frontBlock();
      const planted = withFace(b, upright(box.y0 + 1, plan.plate, cricketPart));
      expect(heldCrickets(planted.shell, b.union.parts, b.union.plans)).toEqual([key]);
    });

    it('holds none for a face of a storey\'s own part, or one standing outside the footprint', async () => {
      const {b, plan, box, cricketPart} = await frontBlock();
      expect(heldCrickets(withFace(b, upright(box.y0 + 1, plan.plate, storeyPart(b))).shell, b.union.parts, b.union.plans)).toEqual([]);
      expect(heldCrickets(withFace(b, upright(box.y1 + 50, plan.plate, cricketPart)).shell, b.union.parts, b.union.plans)).toEqual([]);
    });

    it('holds none for a sloped face, nor an upright one too small to be a face', async () => {
      const {b, plan, box, cricketPart} = await frontBlock();
      const sloped = plantedFace('Roof', {part: cricketPart}, [0, 0.6, 0.8], [[450, box.y0 + 1, plan.plate], [550, box.y0 + 1, plan.plate], [550, box.y0 + 1, plan.plate + 20]]);
      expect(heldCrickets(withFace(b, sloped).shell, b.union.parts, b.union.plans)).toEqual([]);
      const sliver: Vec3[] = [[450, box.y0 + 1, plan.plate], [450.001, box.y0 + 1, plan.plate], [450.001, box.y0 + 1, plan.plate + 0.01]];
      expect(heldCrickets(withFace(b, {...plantedFace('Cheek', {part: cricketPart}, [0, 1, 0], sliver), area: 1e-5}).shell, b.union.parts, b.union.plans)).toEqual([]);
    });
  });
});

describe('the build turns away a cricket whose final shell holds a defect, and unions again without it (BSA.D461, F3)', () => {
  /** How far the roof the lie covers stands higher in the shell the placement reads than in the shell built: the placement believes its trough, and every roof about it, this much up. */
  const LIE_CM = 5;

  /** The shell with the faces `lied` about raised by `LIE_CM`, and each of their edges with them: the junctions are the same, and the placement reads a trough, and a roof, that stand higher. */
  const liar = (lied: (face: ShellFace) => boolean) => (shell: BuildingShell): BuildingShell => {
    const up = (p: Vec3): Vec3 => [p[0], p[1], p[2] + LIE_CM];
    return {
      ...shell,
      faces: shell.faces.map(f => (lied(f) ? {...f, offset: f.offset + LIE_CM * f.normal[2]} : f)),
      edges: shell.edges.map(e => (e.faces.some(i => lied(shell.faces[i])) ? {...e, a: up(e.a), b: up(e.b)} : e)),
    };
  };
  const storeyZeroRoofs = (face: ShellFace): boolean => face.tag.kind === 'Roof' && face.tag.storey === 0;

  it('control: the placement alone, given the lying shell, builds FrontBlock\'s cricket', async () => {
    const honest = await buildShellDetailed(FRONT_BLOCK);
    const believed = withCrickets(liar(storeyZeroRoofs)(honest.cricketFree), decidedStoreys(wasm, FRONT_BLOCK), new Set());
    expect(cricketsOf(believed).length).toBe(1);
  });

  it('the build given that shell holds no cricket: the cricket stands out of the real roof at its front end, and is turned away', async () => {
    const staged = await unionShellStaged(FRONT_BLOCK, first => liar(storeyZeroRoofs)(readFirstUnion(FRONT_BLOCK)(first)));
    const b = buildShellFromUnion(FRONT_BLOCK, staged.union, undefined);
    expect(cricketsOf(b.union.plans)).toEqual([]);
    expect(staged.cricketFree).toBeUndefined();
    expect(cricketEnds(b).verticalFaces).toEqual([]);
    expect(inverseRidgeViolations(b).length).toBeGreaterThan(0);
  });

  it('a build that turns every cricket away is its first union, whose tag table holds no cricket\'s plane (BSA.D463, S-F3)', async () => {
    const [off, turned] = await Promise.all([
      unionShellStaged(FRONT_BLOCK, readFirstUnion(FRONT_BLOCK), {crickets: false}),
      unionShellStaged(FRONT_BLOCK, first => liar(storeyZeroRoofs)(readFirstUnion(FRONT_BLOCK)(first))),
    ]);
    expect(cricketsOf(turned.union.plans)).toEqual([]);
    expect(turned.union.tags).toEqual(off.union.tags);
  });

  describe('Court16Seed1h250, whose two crickets stand on y = 450, over x 100 to 300 and 500 to 650: the same lie turns one away and not the other', () => {
    const keysOf = (plans: ShellBuild['union']['plans']): string[] => plans.flatMap(plan => cricketsOfPlan(plan).map(c => cricketKey(plan.storey, c.junction)));

    it('control: the placement alone, given the lying shell, builds both', async () => {
      const honest = await buildShellDetailed(COURT_16);
      expect(cricketsOf(honest.union.plans).length).toBe(2);
      expect(cricketsOf(withCrickets(liar(storeyZeroRoofs)(honest.cricketFree), decidedStoreys(wasm, COURT_16), new Set())).length).toBe(2);
    });

    it('the build keeps one cricket and turns the other away: its union is that of a build that never placed the one turned away', async () => {
      const honest = await buildShellDetailed(COURT_16);
      const lied = liar(storeyZeroRoofs)(honest.cricketFree);
      const staged = await unionShellStaged(COURT_16, first => liar(storeyZeroRoofs)(readFirstUnion(COURT_16)(first)));
      const decided = decidedStoreys(wasm, COURT_16);
      const placed = keysOf(withCrickets(lied, decided, new Set()));
      const [kept] = keysOf(staged.union.plans);
      expect(keysOf(staged.union.plans)).toEqual([kept]);
      expect(placed).toContain(kept);
      expect(staged.cricketFree).toBeDefined();
      // The union of the storeys and the kept cricket alone, built as the build builds it, with no guard: the placement is the lying shell's, less the cricket turned away.
      const plans = withCrickets(lied, decided, new Set(placed.filter(key => key !== kept)));
      const ctx = makePartContext(wasm, makeShellTags());
      for (const plan of decided) buildStoreyParts(ctx, plan);
      for (const plan of plans) buildCrickets(ctx, plan);
      const expected = unionRawParts(wasm, COURT_16.name, plans, ctx.parts, ctx.tags);
      expect(keysOf(expected.plans)).toEqual([kept]);
      expect(goldenText(unionStages(COURT_16.name, staged.union)) === goldenText(unionStages(COURT_16.name, expected))).toBe(true);
    });
  });
});

describe('buildShellFromUnion takes the cricket-free shell explicitly (BSA.D461, F8)', () => {
  it('refuses a union that holds crickets, given none, and builds it given the build\'s own', async () => {
    const b = await buildShellDetailed(FRONT_BLOCK);
    expect(cricketsOf(b.union.plans).length).toBeGreaterThan(0);
    expect(() => buildShellFromUnion(FRONT_BLOCK, b.union, undefined)).toThrow(`${FRONT_BLOCK.name}: the union holds crickets, so the shell of the first union, with none, must be given`);
    expect(buildShellFromUnion(FRONT_BLOCK, b.union, b.cricketFree).cricketFree).toBe(b.cricketFree);
  });
});
