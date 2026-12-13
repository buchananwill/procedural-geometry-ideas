// The shell's top, walked (covered-storey roofs decisions 30 and 33, BSA.D433): from a cricket's trough, along the vertical plane square to it,
// into one side, over the upward faces of the cricket-free shell. The walk gives the side's target (the first peak the surface climbs to, or the
// top of the vertical face it meets at the line), where the surface first stands at a height (a ridge end), and the surface's height at a depth
// (the end check). It follows the face it stands on from face to face and never jumps to a higher face overhead, so a storey bridging over the
// roof is no part of the walk.
import type {LineId} from './ring-forms.ts';
import {inwardOf} from './rise.ts';
import type {TroughShell} from './trough.ts';

/** Which way a walk goes from the trough's line: into the roof or face behind it, or into the roof in front. */
export type WalkSide = 'back' | 'front';

/** A cross-section chord of one upward face along the walk's plane: `u` the distance from the line into the side, `z` the world height. */
interface Chord { u1: number; z1: number; u2: number; z2: number }

/** One straight run of the walk: from distance `a` at height `za` to `b` at `zb`. */
interface Run { a: number; za: number; b: number; zb: number }

/** What a walk found: the target (a vertical face's top at the line, or a peak), its world height and its distance from the line, and the runs climbed to it. */
export interface SurfaceWalk { kind: 'face' | 'peak'; z: number; at: number; runs: Run[] }

/** Two breakpoints nearer than this are one. */
const BREAK_EPS = 1e-3;

/** A step of the top larger than this is a vertical face (up) or the shell falling away (down). */
const JUMP_CM = 0.05;

/** A run of the top rising less than this per cm has stopped rising. */
const RISE_MIN = 1e-4;

/** A face is upward where its normal's z exceeds this. */
const UP_EPS = 1e-6;

/** The world axes a line runs `along` and is crossed `across`. */
const axesOf = (line: LineId): {along: number; across: number} => (line.axis === 'y' ? {along: 0, across: 1} : {along: 1, across: 0});

/** The chords of every upward face of `shell` on the vertical plane `along = s`, as distances from the line into `side`. */
function chordsOn(shell: TroughShell, line: LineId, s: number, side: WalkSide): Chord[] {
  const {along, across} = axesOf(line);
  const n = inwardOf(line.n), sign = (line.axis === 'y' ? n.y : n.x) * (side === 'front' ? 1 : -1);
  const out: Chord[] = [];
  for (const f of shell.faces) {
    if (f.normal[2] <= UP_EPS) continue;
    const crossings: number[] = [];
    for (const loop of f.loops) {
      loop.forEach((p, i) => {
        const q = loop[(i + 1) % loop.length];
        if ((p[along] > s) === (q[along] > s)) return;
        const t = (s - p[along]) / (q[along] - p[along]);
        crossings.push(p[across] + t * (q[across] - p[across]));
      });
    }
    crossings.sort((a, b) => a - b);
    const zAt = (c: number): number => (f.offset - f.normal[along] * s - f.normal[across] * c) / f.normal[2];
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const [ua, ub] = [(crossings[i] - line.at) * sign, (crossings[i + 1] - line.at) * sign];
      const [u1, u2] = ua <= ub ? [ua, ub] : [ub, ua];
      const [c1, c2] = ua <= ub ? [crossings[i], crossings[i + 1]] : [crossings[i + 1], crossings[i]];
      if (u2 <= BREAK_EPS || u2 - u1 <= BREAK_EPS) continue;
      out.push({u1, z1: zAt(c1), u2, z2: zAt(c2)});
    }
  }
  return out;
}

const valueAt = (c: Chord, u: number): number => c.z1 + ((c.z2 - c.z1) * (u - c.u1)) / (c.u2 - c.u1);

/** The breakpoints of the top from 0 outward. */
function breaksOf(chords: readonly Chord[]): number[] {
  const all = [0, ...chords.flatMap(c => [c.u1, c.u2]).filter(u => u > BREAK_EPS)].sort((a, b) => a - b);
  return all.filter((u, i) => i === 0 || u - all[i - 1] > BREAK_EPS);
}

/** The chords over the middle of (a, b). */
const covering = (chords: readonly Chord[], a: number, b: number): Chord[] => chords.filter(c => c.u1 <= (a + b) / 2 && c.u2 >= (a + b) / 2);

/**
 * The surface the walk stands on over (a, b), having stood at height `prev` at `a`: the chord that continues from `prev` (within `JUMP_CM`),
 * else the lowest chord above it (the top of the solid past a vertical face), else none (the shell falls away). Never the highest face.
 */
function surfaceOver(chords: readonly Chord[], a: number, b: number, prev: number): {chord: Chord; step: 'on' | 'up'} | undefined {
  const here = covering(chords, a, b);
  const near = here.filter(c => Math.abs(valueAt(c, a) - prev) <= JUMP_CM).sort((p, q) => Math.abs(valueAt(p, a) - prev) - Math.abs(valueAt(q, a) - prev));
  if (near.length) return {chord: near[0], step: 'on'};
  const above = here.filter(c => valueAt(c, a) > prev).sort((p, q) => valueAt(p, a) - valueAt(q, a));
  return above.length ? {chord: above[0], step: 'up'} : undefined;
}

/** The lowest the surface stands over (0, `embed`] past a vertical face at the line whose top is `top` there, followed run by run. */
function lowestBehind(chords: readonly Chord[], top: number, embed: number): number {
  const stops = breaksOf(chords).filter(u => u < embed);
  let prev = top, low = top;
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i], b = Math.min(stops[i + 1] ?? embed, embed);
    const on = surfaceOver(chords, a, b, prev);
    if (!on || on.step === 'up') break;
    const zEnd = valueAt(on.chord, Math.min(b, on.chord.u2));
    low = Math.min(low, valueAt(on.chord, a), zEnd);
    prev = zEnd;
  }
  return low;
}

/**
 * The walk from the trough (world height `z0`) along the plane `along = s` into `side`. A step up at the line is the vertical face behind the
 * trough, whose target is read over the `embed` strip behind it, since the cricket's back face stands there and the top may fall away behind the
 * face (a gable's apex on a roof hipped behind it). Further on, a step up is a roof running into a face or under a ceiling: its target is the
 * roof's own height there, never the top of what it runs into.
 */
export function walkSurface(shell: TroughShell, line: LineId, s: number, z0: number, side: WalkSide, embed: number): SurfaceWalk {
  const chords = chordsOn(shell, line, s, side), stops = breaksOf(chords), runs: Run[] = [];
  let prev = z0;
  const done = (kind: SurfaceWalk['kind'], z: number, at: number): SurfaceWalk => ({kind, z, at, runs});
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i], b = stops[i + 1] ?? a + 1e6;
    const on = surfaceOver(chords, a, b, prev);
    if (!on) return done('peak', prev, a);
    const end = Math.min(b, on.chord.u2), start = valueAt(on.chord, a), zEnd = valueAt(on.chord, end);
    if (on.step === 'up') return a <= BREAK_EPS ? done('face', lowestBehind(chords, start, embed), a) : done('peak', prev, a);
    if ((zEnd - start) / (end - a) <= RISE_MIN) return done('peak', start, a);
    runs.push({a, za: start, b: end, zb: zEnd});
    prev = zEnd;
  }
  return done('peak', prev, stops[stops.length - 1]);
}

/** Where along the walk the surface first reaches world height `h`; undefined where it never does. */
export function walkReach(walk: SurfaceWalk, h: number): number | undefined {
  for (const r of walk.runs) if (r.zb >= h) return r.za >= h ? r.a : r.a + ((h - r.za) * (r.b - r.a)) / (r.zb - r.za);
  return undefined;
}

/** The surface's height at distance `u` along the plane `along = s`, followed from the trough (height `z0`) past every peak; minus infinity where it falls away. */
export function surfaceHeightAt(shell: TroughShell, line: LineId, s: number, z0: number, side: WalkSide, u: number): number {
  const chords = chordsOn(shell, line, s, side), stops = breaksOf(chords);
  let prev = z0;
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i], b = stops[i + 1] ?? a + 1e6;
    const on = surfaceOver(chords, a, b, prev);
    if (!on) return -Infinity;
    if (u <= Math.min(b, on.chord.u2)) return valueAt(on.chord, Math.max(u, a));
    prev = valueAt(on.chord, Math.min(b, on.chord.u2));
  }
  return -Infinity;
}
