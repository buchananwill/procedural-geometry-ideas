import {
    CAPTURE_GATE_VARIANT_DEFAULTS,
    DEFAULT_STROKE_PIPELINE_CONFIG,
    RETRACE_VARIANT_DEFAULTS,
    createRetraceState,
    finishRetrace,
    gateCapture,
    retraceStroke,
    runStrokePipeline,
    stepRetrace,
} from '@proc-geo/core';
import type {
    RetraceConfig,
    RetraceState,
    RetraceStepResult,
    StrokePipelineConfig,
    StrokePoint,
    Vector2,
} from '@proc-geo/core';
import { createStrokeSampler, polyline } from '@proc-geo/test-fixtures';

const SPACING = 3;
const SAMPLE_INTERVAL_MS = 16;
const CORRIDOR = RETRACE_VARIANT_DEFAULTS.corridor;
const PASS_THROUGH: RetraceConfig = { variant: 'pass-through' };

/** C++-like density: a sample every 3 px of arc length along each segment, and every vertex. */
const { trace: sampleVertices, arc: arcVertices } = createStrokeSampler(SPACING, SAMPLE_INTERVAL_MS);

function loopStroke(radius: number): StrokePoint[] {
    const center = { x: 300, y: 300 };
    const sweep = 2 * Math.PI + 30 / radius;
    return sampleVertices(arcVertices(center, radius, 0, sweep));
}

function outAndBack(): StrokePoint[] {
    return sampleVertices(polyline([0, 0], [200, 0], [100, 0]));
}

function hairpin(): StrokePoint[] {
    return sampleVertices([
        ...polyline([0, 0], [150, 0]),
        ...arcVertices({ x: 150, y: 3 }, 3, -Math.PI / 2, Math.PI).slice(1),
        ...polyline([0, 6]),
    ]);
}

function sixtyDegreeCorner(): StrokePoint[] {
    const radians = (60 * Math.PI) / 180;
    const end = { x: 150 - 150 * Math.cos(radians), y: 150 * Math.sin(radians) };
    return sampleVertices([...polyline([0, 0], [150, 0]), end]);
}

function wideSwitchback(): StrokePoint[] {
    return sampleVertices([
        ...polyline([0, 0], [150, 0]),
        ...arcVertices({ x: 150, y: 12 }, 12, -Math.PI / 2, Math.PI).slice(1),
        ...polyline([0, 24]),
    ]);
}

function jitterAtPause(): StrokePoint[] {
    const approach = sampleVertices(polyline([0, 0], [100, 0]));
    const jitter = Array.from({ length: 24 }, (_, k) => ({
        x: 100 + 2.5 * Math.cos(2.4 * k),
        y: 2.5 * Math.sin(2.4 * k),
        t: (approach.length + k) * SAMPLE_INTERVAL_MS,
    }));
    const onward = sampleVertices(polyline([100, 0], [160, 0])).slice(1);
    const resumeAt = approach.length + jitter.length;
    return [
        ...approach,
        ...jitter,
        ...onward.map((p, i) => ({ ...p, t: (resumeAt + i) * SAMPLE_INTERVAL_MS })),
    ];
}

function retraceToStart(): StrokePoint[] {
    return sampleVertices(polyline([0, 0], [120, 0], [0, 0]));
}

function retraceThroughStart(): StrokePoint[] {
    return sampleVertices(polyline([0, 0], [120, 0], [0, 0], [-30, 0]));
}

function resumeFromCut(): StrokePoint[] {
    return sampleVertices(polyline([0, 0], [150, 0], [90, 0], [90, 60]));
}

function hesitationThatTurnsAway(): StrokePoint[] {
    return sampleVertices(polyline([0, 0], [150, 0], [138, 0], [138, 60]));
}

function hesitationAtPenUp(): StrokePoint[] {
    return sampleVertices(polyline([0, 0], [150, 0], [138, 0]));
}

interface NamedFixture {
    name: string;
    samples: StrokePoint[];
}

const FIXTURES: NamedFixture[] = [
    { name: 'out and back', samples: outAndBack() },
    { name: 'hairpin inside the corridor', samples: hairpin() },
    { name: '60 degree corner', samples: sixtyDegreeCorner() },
    { name: 'loop of radius 40', samples: loopStroke(40) },
    { name: 'loop of radius 8', samples: loopStroke(8) },
    { name: 'switchback wider than the corridor', samples: wideSwitchback() },
    { name: 'jitter at a pause', samples: jitterAtPause() },
    { name: 'retrace to the start', samples: retraceToStart() },
    { name: 'retrace through the start', samples: retraceThroughStart() },
    { name: 'drawing resumes from the cut', samples: resumeFromCut() },
    { name: 'hesitation that turns away', samples: hesitationThatTurnsAway() },
    { name: 'hesitation at pen-up', samples: hesitationAtPenUp() },
];

const FIXTURE_ROWS = FIXTURES.map((fixture): [string, StrokePoint[]] => [fixture.name, fixture.samples]);

interface SteppedStroke {
    state: RetraceState;
    steps: RetraceStepResult[];
}

function stepThrough(samples: StrokePoint[], config: RetraceConfig): SteppedStroke {
    const state = createRetraceState();
    const steps = samples.map((sample) => stepRetrace(state, sample, config));
    finishRetrace(state);
    return { state, steps };
}

function countActions(steps: RetraceStepResult[], action: RetraceStepResult['action']): number {
    return steps.filter((step) => step.action === action).length;
}

function keptState(points: [number, number][], phase: RetraceState['phase']): RetraceState {
    const state = createRetraceState();
    for (const [x, y] of points) {
        stepRetrace(state, { x, y, t: state.kept.length * SAMPLE_INTERVAL_MS }, PASS_THROUGH);
    }
    state.phase = phase;
    return state;
}

function xs(points: StrokePoint[]): number[] {
    return points.map((p) => p.x);
}

/** The point a fraction `t` of the way from `a` to `b`, written out so it checks the lerp the stage uses. */
function lerpBetween(a: StrokePoint, b: StrokePoint, t: number): StrokePoint {
    return { x: a.x * (1 - t) + b.x * t, y: a.y * (1 - t) + b.y * t, t: a.t * (1 - t) + b.t * t };
}

function expectPointsClose(actual: StrokePoint[], expected: StrokePoint[]): void {
    expect(actual).toHaveLength(expected.length);
    actual.forEach((p, i) => {
        expect(p.x).toBeCloseTo(expected[i].x, 9);
        expect(p.y).toBeCloseTo(expected[i].y, 9);
        expect(p.t).toBeCloseTo(expected[i].t, 9);
    });
}

describe('retraceStroke: the erase cases', () => {
    it('erases a straight out-and-back down to the point the pen returned to', () => {
        const result = retraceStroke(outAndBack(), CORRIDOR);
        const last = result.points[result.points.length - 1];
        expect(last.x).toBeCloseTo(100, 9);
        expect(last.y).toBe(0);
        result.points.forEach((p) => expect(p.y).toBe(0));
        const x = xs(result.points);
        x.slice(1).forEach((value, i) => expect(value).toBeGreaterThan(x[i]));
        expect(result.eraseEvents).toBe(1);
        // Engaging at x = 179 removes the 9 kept points past the cut and drops 5 pending samples; each of the
        // next 26 cuts removes an original point and the previous joint; the last cut, at x = 100, removes one joint.
        expect(result.erasedSamples).toBe(9 + 5 + 26 * 2 + 1);
    });

    it('erases a hairpin whose return leg runs inside the corridor', () => {
        const result = retraceStroke(hairpin(), CORRIDOR);
        expect(result.eraseEvents).toBe(1);
        result.points.forEach((p) => expect(p.x).toBeLessThanOrEqual(3 + 1e-9));
    });

    it('keeps a meant 60 degree corner', () => {
        const samples = sixtyDegreeCorner();
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points).toEqual(samples);
        expect(result.eraseEvents).toBe(0);
    });

    it.each([40, 8])('keeps a loop of radius %d that closes on its start and runs 30 px past it', (radius) => {
        const samples = loopStroke(radius);
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points).toEqual(samples);
        expect(result.eraseEvents).toBe(0);
    });

    it('keeps a switchback wider than the corridor', () => {
        const samples = wideSwitchback();
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points).toEqual(samples);
        expect(result.eraseEvents).toBe(0);
    });

    it('does not erase on jitter at a pause', () => {
        const samples = jitterAtPause();
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points).toEqual(samples);
        expect(result.eraseEvents).toBe(0);
    });

    it('keeps the first sample when retracing back to the start, and draws on from it', () => {
        const toStart = retraceStroke(retraceToStart(), CORRIDOR);
        expect(toStart.points[0]).toEqual({ x: 0, y: 0, t: 0 });
        toStart.points.forEach((p) => expect(p.x).toBeLessThanOrEqual(3 + 1e-9));

        const samples = retraceThroughStart();
        const through = retraceStroke(samples, CORRIDOR);
        expect(through.points[0]).toEqual(samples[0]);
        through.points.slice(1).forEach((p) => expect(p.x).toBeLessThan(0));
        expect(through.points[through.points.length - 1].x).toBe(-30);
    });

    it('resumes drawing from the cut', () => {
        const result = retraceStroke(resumeFromCut(), CORRIDOR);
        expect(result.eraseEvents).toBe(1);
        result.points.forEach((p) => {
            expect(p.x).toBeLessThanOrEqual(90);
            if (p.y > 0) expect(p.x).toBe(90);
        });
        const last = result.points[result.points.length - 1];
        expect(last).toMatchObject({ x: 90, y: 60 });
    });
});

// Decision 19: the 30 degree ceiling needs the kept end at the corner. A stroke sampled at 3 px extends the kept end
// onto the return leg before the motion chord reads backwards, so the cone it gets is about 22.4 degrees, or 19.5 when
// the second sample, exactly one chord from the corner, also appends. These legs sit either side of both, inside the
// ceiling: 15 degrees engages and 26 degrees never engages.
describe('retraceStroke: the erase cone of a sampled return leg', () => {
    const LEG_LENGTH = 30;

    function outThenReturnAt(degrees: number): StrokePoint[] {
        const radians = (degrees * Math.PI) / 180;
        const corner = { x: 150, y: 0 };
        const legEnd = { x: corner.x - LEG_LENGTH * Math.cos(radians), y: LEG_LENGTH * Math.sin(radians) };
        return sampleVertices([{ x: 0, y: 0 }, corner, legEnd]);
    }

    it('erases a return leg 15 degrees off the stroke, back along the line to where the pen ended', () => {
        const result = retraceStroke(outThenReturnAt(15), CORRIDOR);
        const last = result.points[result.points.length - 1];
        expect(result.eraseEvents).toBe(1);
        expect(last.x).toBeCloseTo(150 - LEG_LENGTH * Math.cos((15 * Math.PI) / 180), 9);
        expect(last.y).toBeCloseTo(0, 9);
        result.points.forEach((p) => expect(p.y).toBeCloseTo(0, 9));
    });

    it('keeps a return leg 26 degrees off the stroke, which leaves the corridor before it can engage', () => {
        const samples = outThenReturnAt(26);
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.eraseEvents).toBe(0);
        expect(result.points).toEqual(samples);
    });
});

describe('retraceStroke: pending samples', () => {
    it('flushes a hesitation that turned away, keeping every sample in order', () => {
        const samples = hesitationThatTurnsAway();
        const { steps } = stepThrough(samples, CORRIDOR);
        expect(countActions(steps, 'pend')).toBeGreaterThan(0);
        expect(countActions(steps, 'flush')).toBe(1);
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points).toEqual(samples);
        expect(result.eraseEvents).toBe(0);
    });

    it('keeps a hesitation still pending at pen-up, because it never reached the engage distance', () => {
        const samples = hesitationAtPenUp();
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points).toEqual(samples);
        expect(result.eraseEvents).toBe(0);
    });

    it('reports the pending samples dropped on engagement', () => {
        const { steps } = stepThrough(outAndBack(), CORRIDOR);
        const engage = steps.find((step) => step.action === 'engage');
        expect(engage?.droppedPending.length).toBe(5);
        expect(engage?.cut).not.toBeNull();
    });

    it('draws on from the cut: engaging, cutting along the line, then disengaging at the end', () => {
        const { steps } = stepThrough(resumeFromCut(), CORRIDOR);
        expect(countActions(steps, 'engage')).toBe(1);
        expect(countActions(steps, 'disengage')).toBe(1);
        expect(countActions(steps, 'cut')).toBeGreaterThan(10);
    });
});

describe('stepRetrace: the step contract', () => {
    // The step the C++ host copies onto RawSamplesWorld (decision 17): from the cut alone, truncate to keepCount,
    // then append the lerp at t of the two old kept points either side of the cut.
    it('reports a cut from which kept is rebuilt: truncate to keepCount, then append the lerp at t', () => {
        const state = createRetraceState();
        let joints = 0;
        for (const sample of outAndBack()) {
            const before = state.kept.slice();
            const step = stepRetrace(state, sample, CORRIDOR);
            if (step.cut === null) {
                expect(step.removed).toEqual([]);
                continue;
            }
            expect(step.action === 'engage' || step.action === 'cut').toBe(true);
            const { keepCount, t } = step.cut;
            expect(step.removed).toEqual(before.slice(keepCount));
            const mirror = before.slice(0, keepCount);
            if (t > 0) {
                mirror.push(lerpBetween(before[keepCount - 1], before[keepCount], t));
                joints++;
            }
            expectPointsClose(state.kept, mirror);
        }
        expect(joints).toBeGreaterThan(0);
    });

    it('keeps keptArc the running arc length of kept, from zero, through every cut', () => {
        const { state } = stepThrough(outAndBack(), CORRIDOR);
        expect(state.keptArc.length).toBe(state.kept.length);
        expect(state.keptArc[0]).toBe(0);
        let arc = 0;
        state.kept.forEach((p, i) => {
            if (i > 0) arc += Math.hypot(p.x - state.kept[i - 1].x, p.y - state.kept[i - 1].y);
            expect(state.keptArc[i]).toBeCloseTo(arc, 9);
        });
    });

    it('never mutates a sample and keeps the offered sample objects themselves', () => {
        const samples = outAndBack().map((p) => Object.freeze({ ...p }));
        const result = retraceStroke(samples, CORRIDOR);
        expect(result.points[0]).toBe(samples[0]);
        expect(result.points[1]).toBe(samples[1]);
    });

    it('drops a sample whose direction is undetermined while engaged', () => {
        const state = keptState([[0, 0], [3, 0], [6, 0]], 'engaged');
        const step = stepRetrace(state, { x: 4, y: 0, t: 99 }, CORRIDOR);
        expect(step.action).toBe('drop');
        expect(step.cut).toBeNull();
        expect(state.kept).toHaveLength(3);
        expect(state.phase).toBe('engaged');
    });

    it('disengages and draws on when the pen leaves the exit radius while still moving backwards', () => {
        const state = keptState([[0, 0], [3, 0], [6, 0]], 'engaged');
        state.motionTrail.push({ x: 11, y: 13, t: 0 });
        const sample = { x: 4, y: 13, t: 99 };
        const step = stepRetrace(state, sample, CORRIDOR);
        expect(step.action).toBe('disengage');
        expect(step.cut).toBeNull();
        expect(state.phase).toBe('drawing');
        expect(state.kept[state.kept.length - 1]).toBe(sample);
    });

    it('disengages and draws on when the motion turns off the line past the direction gate while engaged', () => {
        const state = keptState([[0, 0], [3, 0], [6, 0]], 'engaged');
        state.motionTrail.push({ x: 10, y: 0, t: 0 });
        const sample = { x: 4, y: 30, t: 99 };
        const step = stepRetrace(state, sample, CORRIDOR);
        expect(step.action).toBe('disengage');
        expect(state.phase).toBe('drawing');
        expect(state.kept[state.kept.length - 1]).toBe(sample);
    });

    it('measures the corridor against the exit radius while engaged and the capture radius otherwise', () => {
        const probe = { x: 3, y: 10, t: 99 };
        const retreating = (phase: RetraceState['phase']) => {
            const state = keptState([[0, 0], [3, 0], [6, 0]], phase);
            state.motionTrail.push({ x: 9, y: 10, t: 0 });
            return stepRetrace(state, probe, CORRIDOR).action;
        };
        expect(retreating('engaged')).toBe('cut');
        expect(retreating('drawing')).toBe('append');
    });

    // Decision 19: a straight return leg engages while engageDistance * sin(angle) <= captureRadius, so the ceiling is
    // asin(8 / 16) = 30 degrees at the defaults, reached with the kept end at the corner. The pen is placed just past
    // the engage distance along the leg; the cone a sampled stroke gets is tested above.
    const CONE_ROWS: [number, RetraceStepResult['action']][] = [
        [29.9, 'engage'],
        [30.1, 'append'],
    ];
    it.each(CONE_ROWS)('treats a return leg %d degrees off the stroke, just past the engage distance, as %s', (degrees, action) => {
        const radians = (degrees * Math.PI) / 180;
        const endX = 150;
        const legPoint = (distanceFromEnd: number) => ({
            x: endX - distanceFromEnd * Math.cos(radians),
            y: distanceFromEnd * Math.sin(radians),
        });
        const state = keptState(
            Array.from({ length: 51 }, (_, i): [number, number] => [i * 3, 0]),
            'drawing',
        );
        state.motionTrail.push({ ...legPoint(9.0001), t: 0 });
        const step = stepRetrace(state, { ...legPoint(16.0001), t: 99 }, CORRIDOR);
        expect(step.action).toBe(action);
    });

    it('seeks the projection only within the search window of the kept end', () => {
        const line = Array.from({ length: 68 }, (_, i): [number, number] => [i * 3, 0]);
        const sample = { x: 50, y: 0, t: 999 };
        const stepWithWindow = (searchWindow: number) => {
            const state = keptState(line, 'drawing');
            state.motionTrail.push({ x: 56, y: 0, t: 0 });
            return stepRetrace(state, sample, { ...CORRIDOR, searchWindow }).action;
        };
        expect(stepWithWindow(64)).toBe('append');
        expect(stepWithWindow(300)).toBe('engage');
    });

    it('has no projection on a kept stroke of one point, so retracing past the anchor draws on', () => {
        const state = keptState([[0, 0]], 'drawing');
        state.motionTrail.push({ x: 6, y: 0, t: 0 });
        const step = stepRetrace(state, { x: 0, y: 0, t: 99 }, CORRIDOR);
        expect(step.action).toBe('append');
        expect(state.kept).toHaveLength(2);
    });

    it('holds a sample whose direction is undetermined as pending while pending', () => {
        const state = keptState([[0, 0], [3, 0], [6, 0]], 'pending');
        const step = stepRetrace(state, { x: 4, y: 0, t: 99 }, CORRIDOR);
        expect(step.action).toBe('pend');
        expect(state.pending).toHaveLength(1);
        expect(state.phase).toBe('pending');
        expect(state.kept).toHaveLength(3);
    });

    it('flushes the pending samples and appends the sample when the pen reaches the kept end while pending', () => {
        const state = keptState([[0, 0], [3, 0], [6, 0]], 'pending');
        const held = { x: 7, y: 0, t: 50 };
        const sample = { x: 8, y: 1, t: 99 };
        state.pending.push(held);
        state.motionTrail.push({ x: 14, y: 1, t: 0 });
        const step = stepRetrace(state, sample, CORRIDOR);
        expect(step.action).toBe('flush');
        expect(state.phase).toBe('drawing');
        expect(state.pending).toEqual([]);
        expect(state.kept.slice(3)).toEqual([held, sample]);
    });

    it('gives a tie between two segments to the later one', () => {
        const state = keptState([[0, 0], [10, 0], [20, 0]], 'engaged');
        state.motionTrail.push({ x: 16, y: 5, t: 0 });
        const step = stepRetrace(state, { x: 10, y: 5, t: 99 }, CORRIDOR);
        expect(step.action).toBe('cut');
        expect(step.cut).toEqual({ keepCount: 2, t: 0 });
    });

    it('passes a motion exactly at the maximum angle and refuses one past it', () => {
        const strict = { ...CORRIDOR, maxAngleDeg: 0 };
        const stepAfter = (trailEntry: Vector2) => {
            const state = keptState([[0, 0], [3, 0], [6, 0]], 'engaged');
            state.motionTrail.push({ ...trailEntry, t: 0 });
            return stepRetrace(state, { x: 4, y: 0, t: 99 }, strict).action;
        };
        expect(stepAfter({ x: 10, y: 0 })).toBe('cut');
        expect(stepAfter({ x: 10, y: 0.01 })).toBe('disengage');
    });

    it('treats a zero-length motion chord as an undetermined direction, never a NaN one', () => {
        const state = keptState([[0, 0], [3, 0], [6, 0]], 'engaged');
        state.motionTrail.push({ x: 4, y: 0, t: 0 });
        const step = stepRetrace(state, { x: 4, y: 0, t: 99 }, { ...CORRIDOR, motionChord: 0 });
        expect(step.action).toBe('drop');
        expect(step.cut).toBeNull();
        expect(state.kept).toHaveLength(3);
        expect(state.phase).toBe('engaged');
    });
});

describe('the batch fold equals the incremental steps', () => {
    it.each(FIXTURE_ROWS)('%s', (_name, samples) => {
        const { state, steps } = stepThrough(samples, CORRIDOR);
        const folded = retraceStroke(samples, CORRIDOR);
        expect(folded.points).toEqual(state.kept);
        expect(folded.eraseEvents).toBe(countActions(steps, 'engage'));
    });

    // Conservation: a sample enters the kept stroke unless it is dropped or is the sample a cut is made at, a cut
    // that lands inside a segment adds one joint, and whatever then is not in the final stroke was erased.
    it.each(FIXTURE_ROWS)('%s erases every point that entered the kept stroke and is not in it', (_name, samples) => {
        const { steps } = stepThrough(samples, CORRIDOR);
        const entered = samples.length - countActions(steps, 'drop') - countActions(steps, 'cut') - countActions(steps, 'engage');
        const joints = steps.filter((step) => step.cut !== null && step.cut.t > 0).length;
        const folded = retraceStroke(samples, CORRIDOR);
        expect(folded.erasedSamples).toBe(entered + joints - folded.points.length);
    });

    it.each(FIXTURE_ROWS)('%s keeps its first sample', (_name, samples) => {
        expect(retraceStroke(samples, CORRIDOR).points[0]).toEqual(samples[0]);
    });
});

describe('pass-through', () => {
    it('retraceStroke returns a new array equal to its input with a zero tally', () => {
        const samples = outAndBack();
        const result = retraceStroke(samples, PASS_THROUGH);
        expect(result.points).toEqual(samples);
        expect(result.points).not.toBe(samples);
        expect(result.eraseEvents).toBe(0);
        expect(result.erasedSamples).toBe(0);
    });

    it('appends every sample and keeps no motion trail', () => {
        const { state, steps } = stepThrough(outAndBack(), PASS_THROUGH);
        expect(steps.every((step) => step.action === 'append')).toBe(true);
        expect(state.motionTrail).toEqual([]);
    });

    it('gateCapture returns a new array of its input values', () => {
        const samples = outAndBack();
        const gated = gateCapture(samples, { variant: 'pass-through' });
        expect(gated).toEqual(samples);
        expect(gated).not.toBe(samples);
    });

    it('runStrokePipeline with both stages omitted deep-equals both explicitly pass-through', () => {
        const samples = outAndBack();
        const explicit: StrokePipelineConfig = {
            ...DEFAULT_STROKE_PIPELINE_CONFIG,
            captureGate: { variant: 'pass-through' },
            retrace: { variant: 'pass-through' },
        };
        expect(DEFAULT_STROKE_PIPELINE_CONFIG.captureGate).toBeUndefined();
        expect(DEFAULT_STROKE_PIPELINE_CONFIG.retrace).toBeUndefined();
        expect(runStrokePipeline(samples, DEFAULT_STROKE_PIPELINE_CONFIG)).toEqual(
            runStrokePipeline(samples, explicit),
        );
    });
});

describe('runStrokePipeline with the gate and retrace on', () => {
    const SANDBOX_CONFIG: StrokePipelineConfig = {
        ...DEFAULT_STROKE_PIPELINE_CONFIG,
        captureGate: CAPTURE_GATE_VARIANT_DEFAULTS['min-distance'],
        retrace: CORRIDOR,
    };

    function denseOutAndBack(): StrokePoint[] {
        const capture: StrokePoint[] = [];
        const push = (x: number) => capture.push({ x, y: 0, t: capture.length * 4 });
        for (let x = 0; x <= 200; x++) push(x);
        for (let x = 199; x >= 100; x--) push(x);
        return capture;
    }

    it('makes result.raw the retraced gated capture and keeps the correspondence matched to it', () => {
        const capture = denseOutAndBack();
        const result = runStrokePipeline(capture, SANDBOX_CONFIG);
        const gated = gateCapture(capture, CAPTURE_GATE_VARIANT_DEFAULTS['min-distance']);
        const expected = retraceStroke(gated, CORRIDOR);
        expect(result.raw).toEqual(expected.points);
        expect(result.retrace).toEqual({
            admittedCount: gated.length,
            eraseEvents: expected.eraseEvents,
            erasedSamples: expected.erasedSamples,
        });
        expect(result.retrace.eraseEvents).toBe(1);
        expect(result.retrace.admittedCount).toBeLessThan(capture.length);
        expect(result.correspondence.length).toBe(result.raw.length);
    });

    it('gives a one-point stroke from a single-sample capture, with no fit', () => {
        const result = runStrokePipeline([{ x: 10, y: 10, t: 0 }], SANDBOX_CONFIG);
        expect(result.raw).toHaveLength(1);
        expect(result.fit).toBeNull();
        expect(result.correspondence).toEqual([{ x: 10, y: 10 }]);
        expect(result.closed).toBe(false);
        expect(result.corners.cornerIndices).toEqual([]);
        expect(result.retrace).toEqual({ admittedCount: 1, eraseEvents: 0, erasedSamples: 0 });
    });

    it('skips the later stages for an empty capture', () => {
        const result = runStrokePipeline([], SANDBOX_CONFIG);
        expect(result.raw).toEqual([]);
        expect(result.smoothed).toEqual([]);
        expect(result.corners.points).toEqual([]);
        expect(result.correspondence).toEqual([]);
    });
});
