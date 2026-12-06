import type { StrokePoint } from '@proc-geo/core';
import { CAPTURE_GATE_VARIANT_DEFAULTS, RETRACE_VARIANT_DEFAULTS, gateCapture } from '@proc-geo/core';
import { usePenStrokeStore } from '../../src/stores/usePenStrokeStore';
import { diagonalOutAndBack, outAndBackToStart } from '../fixtures/pen-captures';

const CORRIDOR = RETRACE_VARIANT_DEFAULTS.corridor;
const MIN_DISTANCE_GATE = CAPTURE_GATE_VARIANT_DEFAULTS['min-distance'];

beforeEach(() => {
    usePenStrokeStore.setState(usePenStrokeStore.getInitialState(), true);
});

/** What the canvas does: pen-down, the live session holds the samples, pen-up hands them over once. */
function drawStroke(capture: StrokePoint[]): void {
    const store = usePenStrokeStore.getState();
    store.beginStroke();
    store.endStroke(capture);
}

describe('defaults', () => {
    it('turns the gate and the retrace on, and live fit off', () => {
        const state = usePenStrokeStore.getState();
        expect(state.captureGate).toEqual(MIN_DISTANCE_GATE);
        expect(state.retrace).toEqual(CORRIDOR);
        expect(state.liveFitEnabled).toBe(false);
        expect(state.capture).toEqual([]);
    });
});

describe('beginStroke and endStroke', () => {
    it('begins by wiping the previous stroke and marking the pen down', () => {
        drawStroke(diagonalOutAndBack());
        usePenStrokeStore.getState().beginStroke();
        const state = usePenStrokeStore.getState();
        expect(state.isDrawing).toBe(true);
        expect(state.capture).toEqual([]);
        expect(state.result).toBeNull();
        expect(state.copySummary).toBeNull();
    });

    it('stores the whole ungated capture once at pen-up and runs the pipeline on it', () => {
        const capture = diagonalOutAndBack();
        drawStroke(capture);
        const state = usePenStrokeStore.getState();
        expect(state.isDrawing).toBe(false);
        expect(state.capture).toEqual(capture);
        expect(state.result).not.toBeNull();
        expect(state.result?.retrace.admittedCount).toBe(gateCapture(capture, MIN_DISTANCE_GATE).length);
        expect(state.result?.retrace.eraseEvents).toBe(1);
        expect(state.result?.raw.length).toBeLessThan(state.result?.retrace.admittedCount ?? 0);
        expect(state.copySummary).not.toBeNull();
    });

    it('ignores a pen-up that has no pen-down', () => {
        usePenStrokeStore.getState().endStroke(diagonalOutAndBack());
        const state = usePenStrokeStore.getState();
        expect(state.capture).toEqual([]);
        expect(state.result).toBeNull();
    });

    it('keeps a result but no copy summary when the retrace leaves a single point', () => {
        drawStroke(outAndBackToStart());
        const state = usePenStrokeStore.getState();
        expect(state.result?.raw).toHaveLength(1);
        expect(state.copySummary).toBeNull();
    });
});

describe('changing a retrace or gate setting recomputes from the stored capture', () => {
    it('replays the same capture under a new retrace', () => {
        drawStroke(diagonalOutAndBack());
        const stored = usePenStrokeStore.getState().capture;
        const erased = usePenStrokeStore.getState().result?.raw.length ?? 0;

        usePenStrokeStore.getState().setRetrace({ variant: 'pass-through' });
        const kept = usePenStrokeStore.getState();
        expect(kept.capture).toBe(stored);
        expect(kept.result?.retrace.eraseEvents).toBe(0);
        expect(kept.result?.raw.length).toBe(kept.result?.retrace.admittedCount);
        expect(kept.result?.raw.length).toBeGreaterThan(erased);

        usePenStrokeStore.getState().setRetrace(CORRIDOR);
        expect(usePenStrokeStore.getState().result?.raw.length).toBe(erased);
    });

    it('replays the same capture under a new gate', () => {
        const capture = diagonalOutAndBack();
        drawStroke(capture);
        usePenStrokeStore.getState().setCaptureGate({ variant: 'pass-through' });
        expect(usePenStrokeStore.getState().result?.retrace.admittedCount).toBe(capture.length);
    });

    it('does not recompute when only live fit changes', () => {
        drawStroke(diagonalOutAndBack());
        const before = usePenStrokeStore.getState().result;
        usePenStrokeStore.getState().setLiveFitEnabled(true);
        expect(usePenStrokeStore.getState().liveFitEnabled).toBe(true);
        expect(usePenStrokeStore.getState().result).toBe(before);
    });
});

describe('setRetrace', () => {
    it('raises an exit radius that is below the capture radius up to it', () => {
        usePenStrokeStore.getState().setRetrace({ ...CORRIDOR, captureRadius: 20, exitRadius: 12 });
        expect(usePenStrokeStore.getState().retrace).toEqual({ ...CORRIDOR, captureRadius: 20, exitRadius: 20 });
    });

    it('leaves an exit radius at or above the capture radius as given', () => {
        usePenStrokeStore.getState().setRetrace({ ...CORRIDOR, captureRadius: 8, exitRadius: 8 });
        expect(usePenStrokeStore.getState().retrace).toEqual({ ...CORRIDOR, captureRadius: 8, exitRadius: 8 });
        usePenStrokeStore.getState().setRetrace({ ...CORRIDOR, captureRadius: 8, exitRadius: 30 });
        expect(usePenStrokeStore.getState().retrace).toEqual({ ...CORRIDOR, captureRadius: 8, exitRadius: 30 });
    });

    it('stores a pass-through retrace as given', () => {
        usePenStrokeStore.getState().setRetrace({ variant: 'pass-through' });
        expect(usePenStrokeStore.getState().retrace).toEqual({ variant: 'pass-through' });
    });
});

describe('clearStroke', () => {
    it('drops the capture and the result', () => {
        drawStroke(diagonalOutAndBack());
        usePenStrokeStore.getState().clearStroke();
        const state = usePenStrokeStore.getState();
        expect(state.capture).toEqual([]);
        expect(state.result).toBeNull();
        expect(state.copySummary).toBeNull();
    });
});
