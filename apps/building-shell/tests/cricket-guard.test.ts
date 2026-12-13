// Covered-storey roofs decision 32's backstop guard (BSA.D461, F3): after the second union the build reads the final shell, and a cricket whose footprint
// holds an inverse ridge or an upright face of a cricket's part is turned away, the second union built again without it. The unit tests read
// `heldCrickets` on FrontBlock's one cricket, with a defect planted where each reading looks; the build test hands the placement a shell that lies about the
// front roof, so it places a cricket whose end stands out of the real roof, and the build must turn it away. The tests' own readings (`cricketEnds`,
// `inverseRidgeViolations`) stay theirs, independent of the guard (BSA.D445).
import {beforeAll, describe, expect, it} from 'vitest';
import {withCutsAndEnds} from '../src/bury.ts';
import {withDrops} from '../src/cover.ts';
import {CRICKET_LABEL, cricketKey, withCrickets} from '../src/cricket.ts';
import {heldCrickets} from '../src/cricket-guard.ts';
import type {ShellFace} from '../src/faces.ts';
import type {ShellFixture} from '../src/fixture.ts';
import {storeysOf} from '../src/fixture.ts';
import {Wasm, getManifold} from '../src/manifold.ts';
import {ShellBuild, buildShellDetailed, buildShellFromUnion} from '../src/shell.ts';
import {StoreyPlan, cricketsOf, cricketsOfPlan, planStorey} from '../src/storey.ts';
import type {Vec3} from '../src/tags.ts';
import {unionShellStaged} from '../src/union.ts';
import {cricketEnds} from './cricket-ends.ts';
import {covered} from './covered-roofs.ts';
import {fallingFaces, levelEdge} from './hand-shells.ts';
import {inverseRidgeViolations} from './shell-invariants.ts';
import {cricketBoxes, plantedFace, withFace} from './shell-queries.ts';
import {found} from './test-builds.ts';

const FRONT_BLOCK = covered('FrontBlock');

let wasm: Wasm;
beforeAll(async () => { wasm = await getManifold(); });

/** Every storey of `f` planned and decided as the pipeline decides it before any cricket. */
const decided = (f: ShellFixture): StoreyPlan[] => withCutsAndEnds(wasm, withDrops(wasm, storeysOf(f).map(n => planStorey(f, n))));

/** The id of the first raw part a cricket built, read off the parts' names. */
const firstCricketPart = (b: ShellBuild): number => found(b.union.parts.find(p => p.name.includes(CRICKET_LABEL)), 'a cricket part').id;

/** FrontBlock's build, with its one cricket: its key, its plan rectangle and the id of the first part a cricket built. */
async function frontBlock() {
  const b = await buildShellDetailed(FRONT_BLOCK);
  const [plan] = b.union.plans, [cricket] = cricketsOfPlan(plan);
  return {b, plan, key: cricketKey(plan.storey, cricket.junction), box: cricketBoxes(b)[0], first: firstCricketPart(b)};
}

describe('heldCrickets: the crickets whose footprint holds a defect of the final shell', () => {
  it('names none in a clean final shell: FrontBlock\'s own', async () => {
    const {b, first} = await frontBlock();
    expect(heldCrickets(b.shell, b.union.plans, first)).toEqual([]);
  });

  it('an inverse ridge the cricket\'s stubs do not cover: the cricket-free shell, read against the cricket, holds its trough', async () => {
    const {b, key, first} = await frontBlock();
    expect(inverseRidgeViolations({shell: b.cricketFree, union: b.union}).length).toBeGreaterThan(0);
    expect(heldCrickets(b.cricketFree, b.union.plans, first)).toEqual([key]);
  });

  describe('a trough planted in a hand shell, along y at x = 500 from y = 390 to 410 (the cricket stands on y = 400, x 400 to 600)', () => {
    const trough = (x: number, z: number, y0: number, y1: number) => ({
      faces: fallingFaces(0.5), edges: [levelEdge(0, [x, y0, z], [x, y1, z], [0, 1])],
    });

    it('holds the cricket where it lies in the footprint, between the plate and the ridge', async () => {
      const {plan, key, first, b} = await frontBlock();
      expect(heldCrickets(trough(500, plan.plate + 100, 390, 410), b.union.plans, first)).toEqual([key]);
    });

    it('holds none where it lies beside the footprint', async () => {
      const {plan, first, b} = await frontBlock();
      expect(heldCrickets(trough(700, plan.plate + 100, 390, 410), b.union.plans, first)).toEqual([]);
      expect(heldCrickets(trough(500, plan.plate + 100, 300, 350), b.union.plans, first)).toEqual([]);
    });

    it('holds none where it lies over the cricket\'s ridge, on a storey above', async () => {
      const {plan, first, b} = await frontBlock();
      expect(heldCrickets(trough(500, plan.plate + 400, 390, 410), b.union.plans, first)).toEqual([]);
    });
  });

  describe('an upright face planted in the final shell', () => {
    /** An upright Cheek of part `part`, on the plane y = `y`, from x = 450 to 550 and 20 cm high over the plate. */
    const upright = (y: number, plate: number, part: number) =>
      plantedFace('Cheek', {part}, [0, 1, 0], [[450, y, plate], [550, y, plate], [550, y, plate + 20], [450, y, plate + 20]]);

    it('holds the cricket whose footprint the face of a cricket part stands in', async () => {
      const {b, plan, box, key, first} = await frontBlock();
      const planted = withFace(b, upright(box.y0 + 1, plan.plate, first));
      expect(heldCrickets(planted.shell, b.union.plans, first)).toEqual([key]);
    });

    it('holds none for a face of a storey\'s own part, or one standing outside the footprint', async () => {
      const {b, plan, box, first} = await frontBlock();
      expect(heldCrickets(withFace(b, upright(box.y0 + 1, plan.plate, first - 1)).shell, b.union.plans, first)).toEqual([]);
      expect(heldCrickets(withFace(b, upright(box.y1 + 50, plan.plate, first)).shell, b.union.plans, first)).toEqual([]);
    });

    it('holds none for a sloped face, nor an upright one too small to be a face', async () => {
      const {b, plan, box, first} = await frontBlock();
      const sloped = plantedFace('Roof', {part: first}, [0, 0.6, 0.8], [[450, box.y0 + 1, plan.plate], [550, box.y0 + 1, plan.plate], [550, box.y0 + 1, plan.plate + 20]]);
      expect(heldCrickets(withFace(b, sloped).shell, b.union.plans, first)).toEqual([]);
      const sliver: Vec3[] = [[450, box.y0 + 1, plan.plate], [450.001, box.y0 + 1, plan.plate], [450.001, box.y0 + 1, plan.plate + 0.01]];
      expect(heldCrickets(withFace(b, {...plantedFace('Cheek', {part: first}, [0, 1, 0], sliver), area: 1e-5}).shell, b.union.plans, first)).toEqual([]);
    });
  });
});

describe('the build turns away a cricket whose final shell holds a defect, and unions again without it (BSA.D461, F3)', () => {
  /** How far the roof of storey 0 stands higher in the shell the placement reads than in the shell built: the placement believes its trough, and every roof about it, this much up. */
  const LIE_CM = 5;

  /** The shell with the Roof faces of storey 0 raised by `LIE_CM`, and each of their edges with them: the junctions are the same, and the placement reads a trough, and a roof, that stand higher. */
  const liar = (shell: ShellBuild['shell']): ShellBuild['shell'] => {
    const raised = (face: ShellFace): boolean => face.tag.kind === 'Roof' && face.tag.storey === 0;
    const up = (p: Vec3): Vec3 => [p[0], p[1], p[2] + LIE_CM];
    return {
      ...shell,
      faces: shell.faces.map(f => (raised(f) ? {...f, offset: f.offset + LIE_CM * f.normal[2]} : f)),
      edges: shell.edges.map(e => (e.faces.some(i => raised(shell.faces[i])) ? {...e, a: up(e.a), b: up(e.b)} : e)),
    };
  };

  it('control: the placement alone, given the lying shell, builds FrontBlock\'s cricket', async () => {
    const honest = await buildShellDetailed(FRONT_BLOCK);
    const believed = withCrickets(liar(honest.cricketFree), decided(FRONT_BLOCK), new Set());
    expect(cricketsOf(believed).length).toBe(1);
  });

  it('the build given that shell holds no cricket: the cricket stands out of the real roof at its front end, and is turned away', async () => {
    const staged = await unionShellStaged(FRONT_BLOCK, first => liar(buildShellFromUnion(FRONT_BLOCK, first, undefined).shell));
    const b = buildShellFromUnion(FRONT_BLOCK, staged.union, undefined);
    expect(cricketsOf(b.union.plans)).toEqual([]);
    expect(staged.cricketFree).toBeUndefined();
    expect(cricketEnds(b).verticalFaces).toEqual([]);
    expect(inverseRidgeViolations(b).length).toBeGreaterThan(0);
  });
});
