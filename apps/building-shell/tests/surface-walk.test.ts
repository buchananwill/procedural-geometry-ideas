// Covered-storey roofs decisions 30 and 33 (BSA.D433): the walk of the shell's top (`surface-walk.ts`), on shells made by hand, so every branch of it is
// read from a few upward faces. The line is on y = 0, facing +y: the trough lies along x, `front` is the side at y > 0 and `back` the side at y < 0, and the
// walk's plane is x = 50. A face is given by the corners of its loop, its plane read from them.
import {describe, expect, it} from 'vitest';
import type {ShellFace} from '../src/faces.ts';
import type {LineId} from '../src/ring-forms.ts';
import {SurfaceWalk, WalkSide, surfaceHeightAt, walkReach, walkSurface} from '../src/surface-walk.ts';
import {shellOf, strip, upFace} from './hand-shells.ts';

const LINE: LineId = {axis: 'y', at: 0, n: '+y'};
const S = 50;

/** A walk with its heights and distances rounded to 1e-9 cm: the planes the faces give carry round-off (a run of 10 to 60 reads 60.00000000000001 at its top). */
function read(w: SurfaceWalk): SurfaceWalk {
  const r = (n: number): number => Math.round(n * 1e9) / 1e9;
  return {...w, z: r(w.z), at: r(w.at), runs: w.runs.map(run => ({a: r(run.a), za: r(run.za), b: r(run.b), zb: r(run.zb)}))};
}

/** The walk from the trough at height 10 into `side` over `faces`, rounded. */
const walk = (faces: readonly ShellFace[], side: WalkSide = 'front', embed = 0): SurfaceWalk => read(walkSurface(shellOf(...faces), LINE, S, 10, side, embed));

describe('walkSurface: the target a walk finds, and the runs it climbed', () => {
  it('a roof that falls away at its edge ends in a peak at its last height, over the runs it climbed', () => {
    expect(walk([strip(0, 0, 10, 100, 60)])).toEqual({kind: 'peak', z: 60, at: 100, runs: [{a: 0, za: 10, b: 100, zb: 60}]});
  });

  it('a ridge is a peak: the walk stops where the surface stops rising, and the run over the ridge is none', () => {
    expect(walk([strip(0, 0, 10, 40, 30), strip(1, 40, 30, 100, 0)])).toEqual({kind: 'peak', z: 30, at: 40, runs: [{a: 0, za: 10, b: 40, zb: 30}]});
  });

  it('a level run is a peak at its start, over no run', () => {
    expect(walk([strip(0, 0, 10, 100, 10)])).toEqual({kind: 'peak', z: 10, at: 0, runs: []});
  });

  it('a roof that runs into a face mid-walk targets its own height there, never the top of what it runs into', () => {
    expect(walk([strip(0, 0, 10, 50, 35), strip(1, 50, 100, 100, 100)])).toEqual({kind: 'peak', z: 35, at: 50, runs: [{a: 0, za: 10, b: 50, zb: 35}]});
  });

  it('a gap in the shell is the shell falling away: the walk ends there, and never jumps to a higher face beyond it', () => {
    expect(walk([strip(0, 0, 10, 30, 25), strip(1, 50, 25, 100, 50)])).toEqual({kind: 'peak', z: 25, at: 30, runs: [{a: 0, za: 10, b: 30, zb: 25}]});
  });

  it('a step up at the line is a vertical face behind it: the target is its top', () => {
    expect(walk([strip(0, -100, 100, 0, 100)], 'back', 0.5)).toEqual({kind: 'face', z: 100, at: 0, runs: []});
  });

  it('a face whose top falls away behind it takes the lowest the top stands over the embed strip: a gable\'s apex on a roof hipped behind it', () => {
    expect(walk([strip(0, -100, 100 - 0.4 * 100, 0, 100)], 'back', 0.5)).toEqual({kind: 'face', z: 99.8, at: 0, runs: []});
  });

  it('a face whose top rises behind it takes its height at the line: the lowest over the strip is the top itself', () => {
    expect(walk([strip(0, -100, 100 + 0.4 * 100, 0, 100)], 'back', 0.5)).toEqual({kind: 'face', z: 100, at: 0, runs: []});
  });

  it('a face is read over the embed strip only: with no embed the top is the height at the line', () => {
    expect(walk([strip(0, -100, 60, 0, 100)], 'back', 0).z).toBe(100);
  });

  it('reads each side from the line: the same shell gives the back its own roof', () => {
    const faces = [strip(0, 0, 10, 100, 60), strip(1, -100, 40, 0, 10)];
    expect(walk(faces, 'front').z).toBe(60);
    expect(walk(faces, 'back')).toEqual({kind: 'peak', z: 40, at: 100, runs: [{a: 0, za: 10, b: 100, zb: 40}]});
  });

  it('reads the faces on its own plane only: a face the plane x = 50 misses is no part of the walk', () => {
    expect(walk([upFace(0, [60, 0, 10], [100, 0, 10], [100, 100, 60], [60, 100, 60])])).toEqual({kind: 'peak', z: 10, at: 0, runs: []});
  });

  it('ignores a face that faces down', () => {
    const down: ShellFace = {...strip(0, 0, 10, 100, 60), normal: [0, 0, -1], offset: -10};
    expect(walk([down])).toEqual({kind: 'peak', z: 10, at: 0, runs: []});
  });
});

describe('walkReach: where the walk first stands at a height', () => {
  const reached = read(walkSurface(shellOf(strip(0, 0, 10, 100, 60)), LINE, S, 10, 'front', 0));

  it('is inside the run where the run crosses the height', () => {
    expect(walkReach(reached, 35)).toBeCloseTo(50, 9);
  });

  it('is the start of the run at the run\'s own start height', () => {
    expect(walkReach(reached, 10)).toBe(0);
  });

  it('is the start of a run that begins above the height', () => {
    expect(walkReach(reached, 5)).toBe(0);
  });

  it('is the run\'s end at its top height', () => {
    expect(walkReach(reached, 60)).toBeCloseTo(100, 9);
  });

  it('is none above the peak', () => {
    expect(walkReach(reached, 60.01)).toBeUndefined();
  });

  it('is none for a walk that climbed nothing', () => {
    expect(walkReach(walkSurface(shellOf(strip(0, 0, 10, 100, 10)), LINE, S, 10, 'front', 0), 10)).toBeUndefined();
  });
});

describe('surfaceHeightAt: the shell\'s height at a distance, followed past every peak', () => {
  const shell = shellOf(strip(0, 0, 10, 40, 30), strip(1, 40, 30, 100, 0));

  it('is the rising roof\'s height before the peak', () => {
    expect(surfaceHeightAt(shell, LINE, S, 10, 'front', 20)).toBeCloseTo(20, 9);
  });

  it('follows the roof past its peak, down the far side', () => {
    expect(surfaceHeightAt(shell, LINE, S, 10, 'front', 70)).toBeCloseTo(15, 9);
  });

  it('is the height at the line at distance 0', () => {
    expect(surfaceHeightAt(shell, LINE, S, 10, 'front', 0)).toBeCloseTo(10, 9);
  });

  it('is minus infinity where the shell falls away, and beyond a gap', () => {
    const gapped = shellOf(strip(0, 0, 10, 30, 25), strip(1, 50, 25, 100, 50));
    expect(surfaceHeightAt(gapped, LINE, S, 10, 'front', 40)).toBe(-Infinity);
    expect(surfaceHeightAt(gapped, LINE, S, 10, 'front', 70)).toBe(-Infinity);
  });

  it('is minus infinity past the last face', () => {
    expect(surfaceHeightAt(shell, LINE, S, 10, 'front', 150)).toBe(-Infinity);
  });

  it('ends where the walk steps up past the line, as the walk does: a roof overhead past an eave is no surface (BSA.D461, F2)', () => {
    const stepped = shellOf(strip(0, 0, 10, 50, 35), strip(1, 50, 100, 100, 100));
    expect(surfaceHeightAt(stepped, LINE, S, 10, 'front', 40)).toBeCloseTo(30, 9);
    expect(surfaceHeightAt(stepped, LINE, S, 10, 'front', 80)).toBe(-Infinity);
  });

  it('ends under a roof overhead past an eave that the roof under it ends at', () => {
    const overhead = shellOf(strip(0, 0, 10, 30, 25), strip(1, 0, 200, 100, 200));
    expect(surfaceHeightAt(overhead, LINE, S, 10, 'front', 20)).toBeCloseTo(20, 9);
    expect(surfaceHeightAt(overhead, LINE, S, 10, 'front', 60)).toBe(-Infinity);
  });

  it('goes on over the top of a vertical face at the line: the step up at the line is the face behind the trough', () => {
    const behind = shellOf(strip(0, -100, 100, 0, 100));
    expect(surfaceHeightAt(behind, LINE, S, 10, 'back', 50)).toBeCloseTo(100, 9);
  });
});
