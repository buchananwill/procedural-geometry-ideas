// Covered-storey roofs decisions 29, 30, 32 and 33 (BSA.D433): where a cricket's ridge stands and where it ends (`cricketRidge`), and the junctions a shell
// refuses (`storeyJunctions`), on shells made by hand, so every rule is read from a few faces. The trough lies along x on y = 0 at height 10, from x = 0 to 100,
// its line facing +y: `front` is the side at y > 0 and `back` the side at y < 0. The plate is 0.
import {describe, expect, it} from 'vitest';
import {CRICKET_EMBED_CM, CRICKET_TOP_MARGIN_CM, Junction, cricketPieces, cricketRidge, storeyJunctions, withOwnBuilding} from '../src/cricket.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import type {ShellEdge} from '../src/edges.ts';
import type {ShellFace} from '../src/faces.ts';
import {ring} from '../src/fixture.ts';
import {planStorey} from '../src/storey.ts';
import type {TroughShell} from '../src/trough.ts';
import {gableFace, handFace, shellOf, strip, stripX} from './hand-shells.ts';
import {shellFixture} from './test-builds.ts';

const TROUGH_Z = 10;

/** The junction of the trough, its back a vertical face (the gable faces `gables`, by their ids in the shell) or a roof. */
const junction = (back: Junction['back']): Junction => ({line: {axis: 'y', at: 0, n: '+y'}, lo: 0, hi: 100, z: TROUGH_Z, back});

/** The roof in front of the trough: it rises one cm for every cm from the line, from 10 at the line to 110 at y = 100. */
const FRONT_ROOF = strip(10, 0, TROUGH_Z, 100, 110);

/** The top of the solid behind a face standing on the line: flat at height `z`, over y -100 to 0. */
const behindTop = (z: number): ShellFace => strip(11, -100, z, 0, z);

describe('decision 33: the ridge ends where each side first stands the clearance over it', () => {
  it('against a face the back end is the embed, and the front end is where the front roof stands the clearance over the ridge', () => {
    const ridge = cricketRidge(shellOf(gableFace(0, 0, 100, TROUGH_Z, 50, 60), behindTop(60), FRONT_ROOF), junction({kind: 'face', faces: [0]}), 0);
    expect(ridge?.back).toEqual({kind: 'face', z: 60, at: 0});
    expect(ridge?.z).toBeCloseTo(60 - CRICKET_TOP_MARGIN_CM, 9);
    expect(ridge?.backEnd).toBe(CRICKET_EMBED_CM);
    expect(ridge?.frontEnd).toBeCloseTo(60 - CRICKET_TOP_MARGIN_CM + SHELL_TOLERANCE_CM - TROUGH_Z, 9);
  });

  it('against a roof the back end is where the back roof first stands the clearance over the ridge', () => {
    const backRoof = strip(12, -100, 110, 0, TROUGH_Z);
    const ridge = cricketRidge(shellOf(backRoof, FRONT_ROOF), junction({kind: 'roof'}), 0);
    expect(ridge?.back.kind).toBe('peak');
    expect(ridge?.z).toBeCloseTo(110 - CRICKET_TOP_MARGIN_CM, 9);
    expect(ridge?.backEnd).toBeCloseTo(110 - CRICKET_TOP_MARGIN_CM + SHELL_TOLERANCE_CM - TROUGH_Z, 9);
  });

  it('the surface decides what stands behind the trough: a surface that steps up at the line ends the back at the embed, whatever the junction records', () => {
    const ridge = cricketRidge(shellOf(behindTop(60), FRONT_ROOF), junction({kind: 'roof'}), 0);
    expect(ridge?.back.kind).toBe('face');
    expect(ridge?.backEnd).toBe(CRICKET_EMBED_CM);
  });
});

describe('decision 32: a junction whose ridge or end is found nowhere builds none, and keeps its trough', () => {
  it('a lower target that stands no more than the margin over the trough has no ridge, and one that stands more has', () => {
    expect(cricketRidge(shellOf(behindTop(TROUGH_Z + CRICKET_TOP_MARGIN_CM - 0.01), FRONT_ROOF), junction({kind: 'face', faces: []}), 0)).toBeUndefined();
    expect(cricketRidge(shellOf(behindTop(TROUGH_Z + 1), FRONT_ROOF), junction({kind: 'face', faces: []}), 0)).toBeDefined();
  });

  it('a front side that steps up at the line has no run to reach the ridge on: the end is found nowhere, so no ridge', () => {
    const wallTop = strip(13, 0, 100, 100, 100);
    expect(cricketRidge(shellOf(behindTop(60), wallTop), junction({kind: 'face', faces: []}), 0)).toBeUndefined();
    expect(cricketRidge(shellOf(behindTop(60), FRONT_ROOF), junction({kind: 'face', faces: []}), 0)).toBeDefined();
  });
});

describe('decision 29: the ridge stands over the apex of a Gable face behind the trough where it lies strictly inside the band, and over the band\'s middle otherwise', () => {
  const atFor = (...gables: ShellFace[]): number | undefined => cricketRidge(
    shellOf(...gables, behindTop(60), FRONT_ROOF), junction({kind: 'face', faces: gables.map(g => g.id)}), 0)?.at;

  it('an apex inside the band takes the ridge', () => {
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 30, 60))).toBe(30);
  });

  it('an apex outside the band leaves the ridge over the middle', () => {
    expect(atFor(gableFace(0, -50, 50, TROUGH_Z, -20, 60))).toBe(50);
  });

  it('an apex within the shell tolerance of a tip is no apex inside the band (BSA.D443): the ridge stands over the middle, so no rake is a hair from vertical', () => {
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, SHELL_TOLERANCE_CM / 2, 60))).toBe(50);
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 100 - SHELL_TOLERANCE_CM / 2, 60))).toBe(50);
  });

  it('an apex a little more than the shell tolerance from a tip is inside the band', () => {
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 2 * SHELL_TOLERANCE_CM, 60))).toBe(2 * SHELL_TOLERANCE_CM);
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 100 - 2 * SHELL_TOLERANCE_CM, 60))).toBe(100 - 2 * SHELL_TOLERANCE_CM);
  });

  it('of several apexes inside one band, the highest takes the ridge', () => {
    expect(atFor(gableFace(0, 0, 50, TROUGH_Z, 30, 50), gableFace(1, 50, 100, TROUGH_Z, 70, 60))).toBe(70);
    expect(atFor(gableFace(0, 0, 50, TROUGH_Z, 30, 60), gableFace(1, 50, 100, TROUGH_Z, 70, 50))).toBe(30);
  });

  it('a face that is no Gable has no apex: the ridge stands over the middle', () => {
    const wall = handFace(0, 'Wall', [0, 0, TROUGH_Z], [100, 0, TROUGH_Z], [30, 0, 60]);
    expect(atFor(wall)).toBe(50);
  });
});

describe('decisions 26 and 33: a ridge the placement cannot read onto a plan builds no cricket, and keeps its trough', () => {
  /** A face that falls toward a level edge along +y from the left, `rise` per cm, as `trough.test.ts` makes one. */
  const side = (id: number, sign: 1 | -1): ShellFace => {
    const rise = 0.5, len = Math.hypot(rise, 1);
    return {...handFace(id, 'Roof', [0, 0, 0], [1, 0, 0], [0, 1, 0]), normal: [(sign * rise) / len, 0, 1 / len]};
  };
  const edge = (a: [number, number, number], b: [number, number, number]): ShellEdge => ({id: 0, kind: 'Valley', a, b, v: [0, 1], faces: [0, 1]});
  const troughShell = (a: [number, number, number], b: [number, number, number]): TroughShell => ({faces: [side(0, 1), side(1, -1)], edges: [edge(a, b)]});

  it('a ridge along an axis is a junction, which a plan must hold: with no plan to hold it the read is an error', () => {
    expect(() => storeyJunctions(troughShell([0, 0, 10], [0, 100, 10]), [], 0)).toThrow(/which no plan holds/);
  });

  it('a ridge on no axis, a diagonal trough, builds no cricket: no junction, and no error', () => {
    expect(storeyJunctions(troughShell([0, 0, 10], [100, 100, 10]), [], 0)).toEqual([]);
  });
});

describe('decision 33: a back end never leaves the owner\'s roof island, along any line of the band', () => {
  // An L-shaped island: [0, 0, 1000, 600] and [300, 600, 1000, 1000] at 45 degrees, so behind a line at x = 323 its edge stands 323 cm back for y under 600, and 23 cm back over it.
  const plan = planStorey(shellFixture('LIsland', [ring([0, 0, 1000, 600], 0, 1, 45), ring([300, 600, 1000, 1000], 0, 1, 45)]), 0);
  const line = {axis: 'x', at: 323, n: '+x'} as const;
  // Behind the line the roof rises 0.5 cm a cm to 50 cm over the trough, in front 1 cm a cm to 100 over it: the lower, 60, sets the ridge, 99.82 cm back.
  const back = stripX(0, 223, plan.plate + 60, 323, plan.plate + TROUGH_Z), front = stripX(1, 323, plan.plate + TROUGH_Z, 423, plan.plate + 110);
  const shell = shellOf(back, front);
  const on = (lo: number, hi: number): Junction => ({line, lo, hi, z: TROUGH_Z, back: {kind: 'roof'}});

  it('a band over the island\'s deep part builds its cricket, ending 99.82 cm back', () => {
    const [c, ...rest] = cricketPieces(withOwnBuilding(plan), [on(100, 500)], shell);
    expect(rest).toEqual([]);
    expect(c.ridge.backEnd).toBeCloseTo((60 - CRICKET_TOP_MARGIN_CM + SHELL_TOLERANCE_CM - TROUGH_Z) / 0.5, 6);
  });

  it('a band whose middle stands over the deep part but whose end stands over the notch builds none: the piece ends 23 cm back there, where its section stands out of the roof', () => {
    expect(cricketPieces(withOwnBuilding(plan), [on(300, 700)], shell)).toEqual([]);
  });
});
