// The shell's top, walked (covered-storey roofs decisions 30 and 33, BSA.D433): from a cricket's trough, along the vertical plane square to it,
// into one side, over the upward faces of the cricket-free shell. The walk gives the side's target (the first peak the surface climbs to, or the
// top of the vertical face it meets at the line), where the surface first stands at a height (a ridge end), and the surface's height at a depth
// (the end check). It follows the face it stands on from face to face and never jumps to a higher face overhead, so a storey bridging over the
// roof is no part of the walk.
import type {ShellFace} from './faces.ts';
import type {LineId} from './ring-forms.ts';
import {axesOfLine, facingOfLine} from './rise.ts';
import type {TroughShell} from './trough.ts';

/** Which way a walk goes from the trough's line: into the roof or face behind it, or into the roof in front. */
export type WalkSide = 'back' | 'front';

/** A cross-section chord of one upward face along the walk's plane: `u` the distance from the line into the side, `z` the world height. */
interface Chord { u1: number; z1: number; u2: number; z2: number }

/** One straight run of the walk: from distance `a` at height `za` to `b` at `zb`. */
export interface Run { a: number; za: number; b: number; zb: number }

/** What a walk ends on: the target (a vertical face's top at the line, or a peak), its world height `z` and its distance `at` from the line. */
export interface WalkTarget { kind: 'face' | 'peak'; z: number; at: number }

/** What a walk found: its target, and the runs climbed to it. */
export interface SurfaceWalk extends WalkTarget { runs: Run[] }

/** Coordinates within this are one: two breakpoints of the walk, or two lines across a trough's band. */
export const COORD_EPS = 1e-3;

/** A step of the top larger than this is a vertical face (up) or the shell falling away (down). */
const JUMP_CM = 0.05;

/** A run of the top rising less than this per cm has stopped rising. */
const RISE_MIN = 1e-4;

/** A face is upward where its normal's z exceeds this. */
const UP_EPS = 1e-6;

/** Where `face`'s loops cross the vertical plane `held = s`, as `free` coordinates, ascending: `held` and `free` are the two plan axes. */
export function crossingsOf(face: ShellFace, held: number, free: number, s: number): number[] {
  const crossings = face.loops.flatMap(loop => loop.flatMap((p, i) => {
    const q = loop[(i + 1) % loop.length];
    if ((p[held] > s) === (q[held] > s)) return [];
    const t = (s - p[held]) / (q[held] - p[held]);
    return [p[free] + t * (q[free] - p[free])];
  }));
  return crossings.sort((a, b) => a - b);
}

/** The chords of one upward `face` on the plane `along = s`, `sign` turning its `across` coordinate into the distance from the line (`at`) into the side. */
function chordsOfFace(face: ShellFace, line: LineId, s: number, sign: number): Chord[] {
  const {along, across} = axesOfLine(line.axis);
  const crossings = crossingsOf(face, along, across, s);
  const zAt = (c: number): number => (face.offset - face.normal[along] * s - face.normal[across] * c) / face.normal[2];
  const chords: Chord[] = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const [ua, ub] = [(crossings[i] - line.at) * sign, (crossings[i + 1] - line.at) * sign];
    const [u1, u2] = ua <= ub ? [ua, ub] : [ub, ua];
    const [c1, c2] = ua <= ub ? [crossings[i], crossings[i + 1]] : [crossings[i + 1], crossings[i]];
    if (u2 <= COORD_EPS || u2 - u1 <= COORD_EPS) continue;
    chords.push({u1, z1: zAt(c1), u2, z2: zAt(c2)});
  }
  return chords;
}

/** The sign that turns a distance from `line` into `side` into a step of the `across` coordinate. */
export const sideSign = (line: LineId, side: WalkSide): number => facingOfLine(line) * (side === 'front' ? 1 : -1);

/** The chords of every upward face of `shell` on the vertical plane `along = s`, as distances from the line into `side`. */
function chordsOn(shell: TroughShell, line: LineId, s: number, side: WalkSide): Chord[] {
  const sign = sideSign(line, side);
  return shell.faces.filter(f => f.normal[2] > UP_EPS).flatMap(f => chordsOfFace(f, line, s, sign));
}

const valueAt = (c: Chord, u: number): number => c.z1 + ((c.z2 - c.z1) * (u - c.u1)) / (c.u2 - c.u1);

/** The breakpoints of the top from 0 outward. */
function breaksOf(chords: readonly Chord[]): number[] {
  const all = [0, ...chords.flatMap(c => [c.u1, c.u2]).filter(u => u > COORD_EPS)].sort((a, b) => a - b);
  return all.filter((u, i) => i === 0 || u - all[i - 1] > COORD_EPS);
}

/** The chords over the middle of (a, b). */
const covering = (chords: readonly Chord[], a: number, b: number): Chord[] => chords.filter(c => c.u1 <= (a + b) / 2 && c.u2 >= (a + b) / 2);

/**
 * The surface the walk stands on over a stretch (a, b): its chord, whether the walk stays `on` the surface it stood on or steps `up` onto a higher one,
 * and where the walk stands on it: height `zStart` at `a`, and height `zEnd` at `end`, where the chord or the stretch ends first.
 */
interface SurfaceOver { chord: Chord; step: 'on' | 'up'; zStart: number; end: number; zEnd: number }

/**
 * The surface the walk stands on over (a, b), having stood at height `prev` at `a`: the chord that continues from `prev` (within `JUMP_CM`),
 * else the lowest chord above it (the top of the solid past a vertical face), else none (the shell falls away). Never the highest face.
 */
function surfaceOver(chords: readonly Chord[], a: number, b: number, prev: number): SurfaceOver | undefined {
  const here = covering(chords, a, b);
  const near = here.filter(c => Math.abs(valueAt(c, a) - prev) <= JUMP_CM).sort((p, q) => Math.abs(valueAt(p, a) - prev) - Math.abs(valueAt(q, a) - prev));
  const above = here.filter(c => valueAt(c, a) > prev).sort((p, q) => valueAt(p, a) - valueAt(q, a));
  const chord = near[0] ?? above[0];
  if (!chord) return undefined;
  const end = Math.min(b, chord.u2);
  return {chord, step: near.length ? 'on' : 'up', zStart: valueAt(chord, a), end, zEnd: valueAt(chord, end)};
}

/** One stretch (a, b) of a walk: the height `prev` it stood at on reaching `a`, and the surface it then stands on. */
interface SurfaceStop { a: number; b: number; prev: number; over: SurfaceOver | undefined }

/**
 * The walk's stretches from the line outward, from height `z0` and over distances under `limit`, one per breakpoint of the top. The walk ends
 * with the first stretch it finds no surface over, which it yields, or before the first stretch that steps up past the line, which it does not: a
 * roof overhead past an eave, or running into a face, is no surface the walk stands on (BSA.D461, F2). Each reader of the walk takes the stretches
 * it needs and stops where it has what it asks.
 */
function* followSurface(chords: readonly Chord[], z0: number, limit = Infinity): Generator<SurfaceStop> {
  const stops = breaksOf(chords).filter(u => u < limit);
  let prev = z0;
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i], b = Math.min(stops[i + 1] ?? a + 1e6, limit);
    const over = surfaceOver(chords, a, b, prev);
    if (over?.step === 'up' && a > COORD_EPS) return;
    yield {a, b, prev, over};
    if (!over) return;
    prev = over.zEnd;
  }
}

/** The lowest the surface stands over (0, `embed`] past a vertical face at the line whose top is `top` there, followed run by run. */
function lowestBehind(chords: readonly Chord[], top: number, embed: number): number {
  let low = top;
  for (const {over} of followSurface(chords, top, embed)) {
    if (!over || over.step === 'up') break;
    low = Math.min(low, over.zStart, over.zEnd);
  }
  return low;
}

/**
 * The walk from the trough (world height `z0`) along the plane `along = s` into `side`. A step up at the line is the vertical face behind the
 * trough, whose target is read over the `embed` strip behind it, since the cricket's back face stands there and the top may fall away behind the
 * face (a gable's apex on a roof hipped behind it). Further on, a step up is a roof running into a face or under a ceiling, where the walk ends
 * (`followSurface`): its target is the roof's own height there, never the top of what it runs into.
 */
export function walkSurface(shell: TroughShell, line: LineId, s: number, z0: number, side: WalkSide, embed: number): SurfaceWalk {
  const chords = chordsOn(shell, line, s, side), runs: Run[] = [];
  const done = (kind: SurfaceWalk['kind'], z: number, at: number): SurfaceWalk => ({kind, z, at, runs});
  let [z, at] = [z0, 0];
  for (const {a, prev, over} of followSurface(chords, z0)) {
    if (!over) return done('peak', prev, a);
    if (over.step === 'up') return done('face', lowestBehind(chords, over.zStart, embed), a);
    if ((over.zEnd - over.zStart) / (over.end - a) <= RISE_MIN) return done('peak', over.zStart, a);
    runs.push({a, za: over.zStart, b: over.end, zb: over.zEnd});
    [z, at] = [over.zEnd, over.end];
  }
  return done('peak', z, at);
}

/** Where along the walk the surface first reaches world height `h`; undefined where it never does. */
export function walkReach(walk: SurfaceWalk, h: number): number | undefined {
  const run = walk.runs.find(r => r.zb >= h);
  return run && (run.za >= h ? run.a : run.a + ((h - run.za) * (run.b - run.a)) / (run.zb - run.za));
}

/**
 * The surface's height at distance `u` along the plane `along = s`, followed from the trough (height `z0`) past every peak, and ending where the walk
 * ends (`followSurface`): minus infinity where the shell falls away or steps up past the line. A step up at the line is the vertical face behind the
 * trough, whose top the surface goes on over.
 */
export function surfaceHeightAt(shell: TroughShell, line: LineId, s: number, z0: number, side: WalkSide, u: number): number {
  for (const {a, over} of followSurface(chordsOn(shell, line, s, side), z0)) {
    if (!over) return -Infinity;
    if (u <= over.end) return valueAt(over.chord, Math.max(u, a));
  }
  return -Infinity;
}
