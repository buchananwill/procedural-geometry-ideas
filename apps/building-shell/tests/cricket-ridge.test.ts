// Covered-storey roofs decisions 29, 30, 32 and 33 (BSA.D433): where a cricket's ridge stands and where it ends (`cricketRidge`), and the junctions a shell
// refuses (`storeyJunctions`), on shells made by hand, so every rule is read from a few faces. The trough lies along x on y = 0 at height 10, from x = 0 to 100,
// its line facing +y: `front` is the side at y > 0 and `back` the side at y < 0. The plate is 0.
import {describe, expect, it} from 'vitest';
import {CRICKET_EMBED_CM, CRICKET_SINK_CM, CRICKET_TOP_MARGIN_CM, CRICKET_UPRIGHT, Junction, cricketPieces, cricketRidge, storeyJunctions, withOwnBuilding} from '../src/cricket.ts';
import {SHELL_TOLERANCE_CM} from '../src/constants.ts';
import type {ShellEdge} from '../src/edges.ts';
import type {ShellFace} from '../src/faces.ts';
import {ring} from '../src/fixture.ts';
import type {LineId} from '../src/ring-forms.ts';
import {planStorey} from '../src/storey.ts';
import type {TroughShell} from '../src/trough.ts';
import type {Vec3} from '../src/tags.ts';
import {bareFace, fallingFaces, gableFace, handFace, levelEdge, shellOf, strip, stripX, upFace} from './hand-shells.ts';
import {shellFixture} from './test-builds.ts';

const TROUGH_Z = 10;

/** The junction of the trough, its back a vertical face (the faces `back` names, by their ids in the shell) or a roof. */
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

describe('decision 29: the ridge stands over the apex of a Gable face behind the trough where it lies inside the band and gives no upright rake, and over the band\'s middle otherwise', () => {
  const atFor = (...gables: ShellFace[]): number | undefined => cricketRidge(
    shellOf(...gables, behindTop(60), FRONT_ROOF), junction({kind: 'face', faces: gables.map(g => g.id)}), 0)?.at;

  it('an apex inside the band takes the ridge', () => {
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 30, 60))).toBe(30);
  });

  it('an apex outside the band leaves the ridge over the middle', () => {
    expect(atFor(gableFace(0, -50, 50, TROUGH_Z, -20, 60))).toBe(50);
  });

  // The ridge stands 59.9 cm, so its rakes rise 59.9 - 10 + `CRICKET_SINK_CM` = 50.9 cm over the distance from a tip to the apex.
  const RISE = 60 - CRICKET_TOP_MARGIN_CM - TROUGH_Z + CRICKET_SINK_CM;
  /** The distance from a tip at which a rake rising `RISE` stands exactly `CRICKET_UPRIGHT` from the horizontal: its tangent is then 1 / `CRICKET_UPRIGHT`. */
  const UPRIGHT_RUN = RISE * CRICKET_UPRIGHT;

  it.each([SHELL_TOLERANCE_CM / 2, 2 * SHELL_TOLERANCE_CM, UPRIGHT_RUN * 0.99])('an apex %f cm from a tip gives an upright rake (BSA.D445): the ridge stands over the middle', run => {
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, run, 60))).toBe(50);
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 100 - run, 60))).toBe(50);
  });

  it('an apex a hair beyond the upright rake is inside the band: the ridge stands over it', () => {
    const run = UPRIGHT_RUN * 1.01;
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, run, 60))).toBe(run);
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 100 - run, 60))).toBe(100 - run);
  });

  it('an apex at a tip is no apex inside the band', () => {
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 0, 60))).toBe(50);
    expect(atFor(gableFace(0, 0, 100, TROUGH_Z, 100, 60))).toBe(50);
  });

  it('of several apexes inside one band, the highest takes the ridge', () => {
    expect(atFor(gableFace(0, 0, 50, TROUGH_Z, 30, 50), gableFace(1, 50, 100, TROUGH_Z, 70, 60))).toBe(70);
    expect(atFor(gableFace(0, 0, 50, TROUGH_Z, 30, 60), gableFace(1, 50, 100, TROUGH_Z, 70, 50))).toBe(30);
  });

  it('where the highest apex gives an upright rake, the next highest takes the ridge', () => {
    expect(atFor(gableFace(0, 0, 50, TROUGH_Z, 2 * SHELL_TOLERANCE_CM, 60), gableFace(1, 50, 100, TROUGH_Z, 70, 50))).toBe(70);
  });

  it('a face that is no Gable has no apex: the ridge stands over the middle', () => {
    const wall = handFace(0, 'Wall', [0, 0, TROUGH_Z], [100, 0, TROUGH_Z], [30, 0, 60]);
    expect(atFor(wall)).toBe(50);
  });
});

describe('decisions 26 and 33: a ridge the placement cannot read onto a plan builds no cricket, and keeps its trough', () => {
  /** The `id`th edge of a trough along y at x = 0, z = 10, from `y0` to `y1`, between `faces`. */
  const edge = (id: number, y0: number, y1: number, faces: [number, number] = [0, 1]): ShellEdge => ({...levelEdge(id, [0, y0, 10], [0, y1, 10], [id, id + 1]), faces});
  const troughShell = (a: Vec3, b: Vec3): TroughShell => ({faces: fallingFaces(0.5), edges: [levelEdge(0, a, b, [0, 1])]});
  /** A trough along y at x = 0, z = 10, whose face 0 is the vertical face `wall`, its normal as given, and face 1 a roof falling toward it from +x. */
  const wallShell = (normal: Vec3): TroughShell => ({faces: [bareFace(0, 'Wall', normal), fallingFaces(0.5)[1]], edges: [edge(0, 0, 100)]});

  it('a ridge along an axis is a junction, which a plan must hold: with no plan to hold it the read is an error', () => {
    expect(() => storeyJunctions(troughShell([0, 0, 10], [0, 100, 10]), [], 0)).toThrow(/which no plan holds/);
    expect(() => storeyJunctions(wallShell([1, 0, 0]), [], 0)).toThrow(/which no plan holds/);
  });

  it('a ridge on no axis, a diagonal trough, builds no cricket: no junction, and no error', () => {
    expect(storeyJunctions(troughShell([0, 0, 10], [100, 100, 10]), [], 0)).toEqual([]);
  });

  it('a vertical face that stands over the trough slantwise, under 0.5 of its normal across the line, builds no cricket', () => {
    expect(storeyJunctions(wallShell([0.3, Math.sqrt(1 - 0.09), 0]), [], 0)).toEqual([]);
  });

  it('vertical faces that face apart across the line build no cricket: a wall on each side of the trough', () => {
    const faces = [bareFace(0, 'Wall', [1, 0, 0]), bareFace(1, 'Wall', [-1, 0, 0]), ...fallingFaces(0.5).map(f => ({...f, id: f.id + 2}))];
    const edges = [edge(0, 0, 50, [0, 3]), edge(1, 50, 100, [2, 1])];
    expect(storeyJunctions({faces, edges}, [], 0)).toEqual([]);
  });

  it('a roof on the side of a vertical face that faces the trough builds no cricket: the roof and the wall face one way', () => {
    const faces = [bareFace(0, 'Wall', [1, 0, 0]), ...fallingFaces(0.5).map(f => ({...f, id: f.id + 1})), bareFace(3, 'Roof', fallingFaces(0.5)[1].normal)];
    const edges = [edge(0, 0, 50, [0, 2]), edge(1, 50, 100, [1, 3])];
    expect(storeyJunctions({faces, edges}, [], 0)).toEqual([]);
  });
});

describe('decision 33 (BSA.D461): the end check reads where a face edge crosses the end line, and stops where the walk stops', () => {
  // The trough of the file's header on a plate of its own, behind it a flat face top at 60 and in front a roof rising one cm a cm: the ridge stands at 59.9 over
  // x = 50, its rakes rise 1.018 cm a cm from each tip, and its front end stands 49.91 cm out, where the roof stands 59.91.
  const plan = planStorey(shellFixture('EndCheck', [ring([0, -200, 100, 200], 0, 1, 45)]), 0);
  const P = plan.plate;
  const on = junction({kind: 'face', faces: []});
  const top = strip(11, -100, P + 60, 0, P + 60);
  const built = (...front: ShellFace[]): number => cricketPieces(withOwnBuilding(plan), [on], shellOf(top, ...front)).length;
  const roof = (id: number, x0: number, x1: number, y1: number): ShellFace =>
    upFace(id, [x0, 0, P + 10], [x1, 0, P + 10], [x1, y1, P + 10 + y1], [x0, y1, P + 10 + y1]);

  /** The front roof, z = 10 + y over y 0 to 100, with a notch whose two planar faces meet in a valley from (35, 40, 50) to (38, 100, 10): audit probe 3. */
  const notched = (): ShellFace[] => [
    upFace(10, [0, 0, P + 10], [100, 0, P + 10], [100, 100, P + 110], [40, 100, P + 110], [35, 40, P + 50], [30, 100, P + 110], [0, 100, P + 110]),
    upFace(11, [35, 40, P + 50], [38, 100, P + 10], [30, 100, P + 110]),
    upFace(12, [35, 40, P + 50], [40, 100, P + 110], [38, 100, P + 10]),
  ];

  it('control: the roof without its notch takes the cricket', () => {
    expect(built(roof(10, 0, 100, 100))).toBe(1);
  });

  it('F1: a valley that crosses the end line between two of its lines stands the section out of the surface, so no cricket (probe 3: 1.7 cm out at x = 35.5)', () => {
    expect(built(...notched())).toBe(0);
  });

  /**
   * The notched roof with its valley's far end `B` set so that, where the valley crosses the end line, the surface stands `over` cm over the cricket's section: the section
   * there rises 1.018 cm a cm from the tip (the ridge 59.9 over x = 50), so over x = 35 + 3t, t = 9.91 / 60, it stands at 9 + 1.018 x.
   */
  const valleyOver = (over: number): ShellFace[] => {
    const t = 9.91 / 60, x = 35 + 3 * t;
    const bz = 50 + (9 + (((59.9 - TROUGH_Z + CRICKET_SINK_CM) / 50) * x) + over - 50) / t;
    return [
      upFace(10, [0, 0, P + 10], [100, 0, P + 10], [100, 100, P + 110], [40, 100, P + 110], [35, 40, P + 50], [30, 100, P + 110], [0, 100, P + 110]),
      upFace(11, [35, 40, P + 50], [38, 100, P + bz], [30, 100, P + 110]),
      upFace(12, [35, 40, P + 50], [40, 100, P + 110], [38, 100, P + bz]),
    ];
  };

  it('F21: an end that stands inside the clearance of decision 19 is no end in the roof: a valley 0.005 cm over the section at the end line builds no cricket, and one 0.02 cm over builds', () => {
    expect(built(...valleyOver(0.005))).toBe(0);
    expect(built(...valleyOver(0.02))).toBe(1);
  });

  /** The top of the solid behind the trough over x from `x0` to `x1`, at height `z`. */
  const behindOver = (id: number, x0: number, x1: number, z: number): ShellFace => upFace(id, [x0, -100, P + z], [x1, -100, P + z], [x1, 0, P + z], [x0, 0, P + z]);
  const FRONT = roof(10, 0, 100, 100);

  it('F4: where the faces behind the trough stand lower along the band than at the ridge, the back strip would show above them, so no cricket', () => {
    const level = [behindOver(11, 0, 100, 60)];
    const stepped = [behindOver(11, 0, 60, 60), behindOver(12, 60, 100, 20)];
    expect(cricketPieces(withOwnBuilding(plan), [on], shellOf(...level, FRONT)).length).toBe(1);
    expect(cricketPieces(withOwnBuilding(plan), [on], shellOf(...stepped, FRONT)).length).toBe(0);
  });

  it('F4: a line along the band with no face behind the trough reads no face\'s top: the band\'s end, where the wall stops short, refuses nothing', () => {
    expect(cricketPieces(withOwnBuilding(plan), [on], shellOf(behindOver(11, 5, 100, 60), FRONT)).length).toBe(1);
  });

  const overhead = upFace(22, [0, 0, P + 200], [100, 0, P + 200], [100, 100, P + 200], [0, 100, P + 200]);

  it('control: a roof that runs on under a flat roof overhead takes the cricket', () => {
    expect(built(roof(20, 0, 30, 100), roof(21, 30, 100, 100), overhead)).toBe(1);
  });

  it('F2: a roof that ends in an eave under a roof overhead is no surface at the end past the eave, so the section stands out there, and no cricket (probe 1)', () => {
    expect(built(roof(20, 0, 30, 30), roof(21, 30, 100, 100), overhead)).toBe(0);
  });
});

describe('decision 33: a back end never leaves the owner\'s roof island, along any line of the band', () => {
  // An L-shaped island: [0, 0, 1000, 600] and [300, 600, 1000, 1000] at 45 degrees, so behind a line at x = 323 its edge stands 323 cm back for y under 600, and 23 cm back over it.
  const plan = planStorey(shellFixture('LIsland', [ring([0, 0, 1000, 600], 0, 1, 45), ring([300, 600, 1000, 1000], 0, 1, 45)]), 0);
  const line: LineId = {axis: 'x', at: 323, n: '+x'};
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

  describe('BSA.D463, T-F14: a notch narrower than the lines of the band', () => {
    // The second Ring is 30 cm wide, y 600 to 630, so the island's edge stands 23 cm back over those 30 cm of the band 100 to 700 and 323 cm back elsewhere. The band's lines
    // (tenths, every 60 cm, and its ends) fall at 580 and 640 either side of the notch, so no line of the band lies over it.
    const narrow = planStorey(shellFixture('LNotch', [ring([0, 0, 1000, 600], 0, 1, 45), ring([300, 600, 1000, 630], 0, 1, 45)]), 0);
    const shellOver = shellOf(stripX(0, 223, narrow.plate + 60, 323, narrow.plate + TROUGH_Z), stripX(1, 323, narrow.plate + TROUGH_Z, 423, narrow.plate + 110));

    it('control: a band that ends before the notch builds its cricket', () => {
      expect(cricketPieces(withOwnBuilding(narrow), [on(100, 590)], shellOver).length).toBe(1);
    });

    it('the section at the notch stands 1.9 cm out of the roof 23 cm back, so a band over the notch builds none', () => {
      const [lo, hi, s] = [100, 700, 615];
      const rise = 60 - CRICKET_TOP_MARGIN_CM - TROUGH_Z + CRICKET_SINK_CM;
      const section = TROUGH_Z - CRICKET_SINK_CM + (rise / (400 - lo)) * Math.min(s - lo, hi - s);
      const roofBack23 = TROUGH_Z + 0.5 * 23;
      expect(section - roofBack23).toBeCloseTo(1.9, 1);
      expect(cricketPieces(withOwnBuilding(narrow), [on(lo, hi)], shellOver)).toEqual([]);
    });
  });
});
