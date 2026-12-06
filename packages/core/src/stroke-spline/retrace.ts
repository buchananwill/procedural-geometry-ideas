import type { Vector2 } from '../straight-skeleton/types';
import type { CorridorRetraceConfig, RetraceConfig, RetraceTally, StrokePoint } from './types';
import { distanceBetween, lerpStrokePoint } from './stroke-point';

export type RetracePhase = 'drawing' | 'pending' | 'engaged';

/** Owned by the caller and mutated only by `stepRetrace` and `finishRetrace`, as the C++ struct will be. */
export interface RetraceState {
    phase: RetracePhase;
    kept: StrokePoint[]; // the committed stroke
    keptArc: number[]; // cumulative arc length, index-matched to `kept`; keptArc[0] === 0
    pending: StrokePoint[]; // drawn, not yet committed
    motionTrail: StrokePoint[]; // recent offered samples, for the motion chord
}

export type RetraceAction = 'append' | 'pend' | 'flush' | 'engage' | 'cut' | 'drop' | 'disengage';

/** `kept` was truncated to its first `keepCount` points; when t > 0 a point lerped from old kept[keepCount - 1] to old kept[keepCount] at `t` was appended. */
export interface RetraceCut {
    keepCount: number;
    t: number;
}

export interface RetraceStepResult {
    action: RetraceAction;
    cut: RetraceCut | null; // non-null exactly when action is 'engage' or 'cut'
    removed: StrokePoint[]; // kept points the cut removed, in stroke order
    droppedPending: StrokePoint[]; // non-empty only when action is 'engage'
}

export interface RetraceResult extends RetraceTally {
    points: StrokePoint[];
}

/** The nearest point of a gate-passing kept segment to the pen: on segment `segment`, at parameter `t`. */
interface RetraceProjection {
    segment: number;
    t: number;
    distance: number;
    atEnd: boolean;
}

type CutAction = 'engage' | 'cut';
type PlainAction = Exclude<RetraceAction, CutAction>;

/** The relations in which no cut is possible: the pen has no direction, is off the stroke, or is at its end. */
type PlainKind = 'undetermined' | 'outside' | 'at-end';

/** Behind the kept end; `retreating` has moved at least `engageDistance` from it. */
type BehindKind = 'hesitating' | 'retreating';

interface PlainRelation {
    kind: PlainKind;
}

interface BehindRelation {
    kind: BehindKind;
    projection: RetraceProjection; // where a cut would be made
}

/** Where the pen stands against the kept stroke. */
type PenRelation = PlainRelation | BehindRelation;

function isBehind(relation: PenRelation): relation is BehindRelation {
    return relation.kind === 'hesitating' || relation.kind === 'retreating';
}

/** Decisions 13 to 15, one row per phase, for the relations in which no cut is possible. */
const PLAIN_ACTION_BY_PHASE: Record<RetracePhase, Record<PlainKind, PlainAction>> = {
    drawing: { undetermined: 'append', outside: 'append', 'at-end': 'append' },
    pending: { undetermined: 'pend', outside: 'flush', 'at-end': 'flush' },
    engaged: { undetermined: 'drop', outside: 'disengage', 'at-end': 'disengage' },
};

/** Decisions 13 to 15, one row per phase, for the pen behind the kept end. */
const BEHIND_ACTION_BY_PHASE: Record<RetracePhase, Record<BehindKind, RetraceAction>> = {
    drawing: { hesitating: 'pend', retreating: 'engage' },
    pending: { hesitating: 'pend', retreating: 'engage' },
    engaged: { hesitating: 'cut', retreating: 'cut' },
};

export function createRetraceState(): RetraceState {
    return { phase: 'drawing', kept: [], keptArc: [], pending: [], motionTrail: [] };
}

function appendKept(state: RetraceState, sample: StrokePoint): void {
    const { kept, keptArc } = state;
    const count = kept.length;
    keptArc.push(count === 0 ? 0 : keptArc[count - 1] + distanceBetween(sample, kept[count - 1]));
    kept.push(sample);
}

/** Index of the newest trail entry at least `chord` from `p`, or -1. */
function newestChordIndex(trail: StrokePoint[], p: StrokePoint, chord: number): number {
    for (let i = trail.length - 1; i >= 0; i--) {
        if (distanceBetween(trail[i], p) >= chord) return i;
    }
    return -1;
}

/** The unit motion direction of `p`, or null when it is undetermined: no entry a chord away, or a zero-length chord (decision 7). */
function motionDirection(trail: StrokePoint[], p: StrokePoint, chord: number): Vector2 | null {
    const index = newestChordIndex(trail, p, chord);
    if (index < 0) return null;
    const length = distanceBetween(trail[index], p);
    if (length === 0) return null;
    return { x: (p.x - trail[index].x) / length, y: (p.y - trail[index].y) / length };
}

function advanceMotionTrail(trail: StrokePoint[], p: StrokePoint, chord: number): void {
    const index = newestChordIndex(trail, p, chord);
    if (index > 0) trail.splice(0, index);
    trail.push(p);
}

/**
 * The nearest point to `p` among the gate-passing positive-length kept segments
 * inside the search window, ties going to the later segment (decisions 8 to 10).
 */
function findProjection(
    state: RetraceState,
    p: StrokePoint,
    direction: Vector2 | null,
    config: CorridorRetraceConfig,
): RetraceProjection | null {
    const { kept, keptArc } = state;
    if (direction === null || kept.length < 2) return null;
    const keptLength = keptArc[kept.length - 1];
    const windowStart = Math.max(0, keptLength - config.searchWindow);
    const gateDot = -Math.cos((config.maxAngleDeg * Math.PI) / 180);
    let best: RetraceProjection | null = null;
    for (let i = kept.length - 2; i >= 0 && keptArc[i + 1] > windowStart; i--) {
        const length = keptArc[i + 1] - keptArc[i];
        if (length <= 0) continue;
        const a = kept[i];
        const b = kept[i + 1];
        const tx = (b.x - a.x) / length;
        const ty = (b.y - a.y) / length;
        if (direction.x * tx + direction.y * ty > gateDot) continue;
        const along = ((p.x - a.x) * tx + (p.y - a.y) * ty) / length;
        const t = Math.min(1, Math.max((windowStart - keptArc[i]) / length, 0, along));
        const distance = distanceBetween(p, lerpStrokePoint(a, b, t));
        if (best === null || distance < best.distance) {
            best = { segment: i, t, distance, atEnd: t === 1 && keptArc[i + 1] === keptLength };
        }
    }
    return best;
}

function classifyPen(
    state: RetraceState,
    p: StrokePoint,
    direction: Vector2 | null,
    projection: RetraceProjection | null,
    config: CorridorRetraceConfig,
): PenRelation {
    if (direction === null) return { kind: 'undetermined' };
    const radius = state.phase === 'engaged' ? config.exitRadius : config.captureRadius;
    if (projection === null || projection.distance > radius) return { kind: 'outside' };
    if (projection.atEnd) return { kind: 'at-end' };
    const retreat = distanceBetween(p, state.kept[state.kept.length - 1]);
    return { kind: retreat >= config.engageDistance ? 'retreating' : 'hesitating', projection };
}

interface KeptCut {
    cut: RetraceCut;
    removed: StrokePoint[];
}

/** Decision 16: truncate at the projection, then re-append the exact projected point. */
function cutKept(state: RetraceState, projection: RetraceProjection): KeptCut {
    const { kept, keptArc } = state;
    const keepCount = projection.segment + 1;
    const removed = kept.slice(keepCount);
    const joint = projection.t > 0 ? lerpStrokePoint(kept[projection.segment], kept[keepCount], projection.t) : null;
    kept.length = keepCount;
    keptArc.length = keepCount;
    if (joint !== null) appendKept(state, joint);
    return { cut: { keepCount, t: projection.t }, removed };
}

function uncutStep(action: RetraceAction): RetraceStepResult {
    return { action, cut: null, removed: [], droppedPending: [] };
}

function flushPending(state: RetraceState): void {
    for (const held of state.pending) appendKept(state, held);
    state.pending = [];
    state.phase = 'drawing';
}

function applyPlain(state: RetraceState, action: PlainAction, sample: StrokePoint): RetraceStepResult {
    switch (action) {
        case 'append':
            appendKept(state, sample);
            return uncutStep(action);
        case 'pend':
            state.pending.push(sample);
            state.phase = 'pending';
            return uncutStep(action);
        case 'flush':
            flushPending(state);
            appendKept(state, sample);
            return uncutStep(action);
        case 'drop':
            return uncutStep(action);
        case 'disengage':
            appendKept(state, sample);
            state.phase = 'drawing';
            return uncutStep(action);
        default: {
            const _exhaustive: never = action;
            return _exhaustive;
        }
    }
}

function applyCut(state: RetraceState, action: CutAction, projection: RetraceProjection): RetraceStepResult {
    const { cut, removed } = cutKept(state, projection);
    const step: RetraceStepResult = { action, cut, removed, droppedPending: [] };
    if (action === 'engage') {
        step.droppedPending = state.pending;
        state.pending = [];
        state.phase = 'engaged';
    }
    return step;
}

function applyRelation(state: RetraceState, sample: StrokePoint, relation: PenRelation): RetraceStepResult {
    if (!isBehind(relation)) return applyPlain(state, PLAIN_ACTION_BY_PHASE[state.phase][relation.kind], sample);
    const action = BEHIND_ACTION_BY_PHASE[state.phase][relation.kind];
    return action === 'engage' || action === 'cut'
        ? applyCut(state, action, relation.projection)
        : applyPlain(state, action, sample);
}

function stepCorridor(state: RetraceState, sample: StrokePoint, config: CorridorRetraceConfig): RetraceStepResult {
    const direction = motionDirection(state.motionTrail, sample, config.motionChord);
    const projection = findProjection(state, sample, direction, config);
    const relation = classifyPen(state, sample, direction, projection, config);
    const step = applyRelation(state, sample, relation);
    advanceMotionTrail(state.motionTrail, sample, config.motionChord);
    return step;
}

/** The unit the C++ team ports: reads no clock, mutates only `state`. */
export function stepRetrace(state: RetraceState, sample: StrokePoint, config: RetraceConfig): RetraceStepResult {
    switch (config.variant) {
        case 'pass-through':
            appendKept(state, sample);
            return uncutStep('append');
        case 'corridor':
            return stepCorridor(state, sample, config);
        default: {
            const _exhaustive: never = config;
            return _exhaustive;
        }
    }
}

/** Pen-up: a hesitation that never reached the engage distance is not an erase, so it is kept. */
export function finishRetrace(state: RetraceState): void {
    flushPending(state);
}

export function retraceStroke(samples: StrokePoint[], config: RetraceConfig): RetraceResult {
    const state = createRetraceState();
    let eraseEvents = 0;
    let erasedSamples = 0;
    for (const sample of samples) {
        const step = stepRetrace(state, sample, config);
        if (step.action === 'engage') eraseEvents++;
        erasedSamples += step.removed.length + step.droppedPending.length;
    }
    finishRetrace(state);
    return { points: state.kept, eraseEvents, erasedSamples };
}
