import type { StrokePipelineResult, StrokePoint } from '@proc-geo/core';
import { runStrokePipeline } from '@proc-geo/core';
import { usePenStrokeStore } from '../../src/stores/usePenStrokeStore';
import { pipelineConfigOf } from '../../src/components/pen-stroke/pen-stroke-config';
import type { LiveStrokeSession, LiveStrokeSettings } from '../../src/components/pen-stroke/live-stroke-session';
import {
    GHOST_LIFETIME_MS,
    liveVisiblePoints,
    offerLiveSample,
    openLiveStrokeSession,
    pruneGhosts,
    snapshotLiveSettings,
} from '../../src/components/pen-stroke/live-stroke-session';
import {
    RECORDED_CAPTURES,
    cornerCapture,
    diagonalOutAndBack,
    loopCapture,
} from '../fixtures/pen-captures';

const STORE_DEFAULTS = usePenStrokeStore.getInitialState();
const FRAME_MS = 16;
const START_MS = 1000;

function liveSettings(overrides: Partial<LiveStrokeSettings> = {}): LiveStrokeSettings {
    return { ...snapshotLiveSettings(STORE_DEFAULTS), ...overrides };
}

/** The pen-up result: the whole pipeline run once over a capture, with the store's defaults. */
function batchResult(capture: StrokePoint[]): StrokePipelineResult {
    return runStrokePipeline(capture, pipelineConfigOf(STORE_DEFAULTS));
}

/** Plays a capture into a session sample by sample, one frame apart. */
function playCapture(capture: StrokePoint[], settings: LiveStrokeSettings): LiveStrokeSession {
    const session = openLiveStrokeSession(capture[0], settings, START_MS);
    capture.slice(1).forEach((sample, i) => offerLiveSample(session, sample, START_MS + (i + 1) * FRAME_MS));
    return session;
}

describe('what is drawn under the pen is what the pen-up result shows', () => {
    it.each(RECORDED_CAPTURES)('%s', (_name, makeCapture) => {
        const capture = makeCapture();
        const session = playCapture(capture, liveSettings());
        expect(liveVisiblePoints(session)).toEqual(batchResult(capture).raw);
        expect(session.capture).toEqual(capture);
    });

    it('erases a diagonal out-and-back, and keeps a loop and a 60 degree corner whole', () => {
        expect(batchResult(diagonalOutAndBack()).retrace.eraseEvents).toBe(1);
        expect(batchResult(loopCapture()).retrace.eraseEvents).toBe(0);
        expect(batchResult(cornerCapture()).retrace.eraseEvents).toBe(0);
    });
});

describe('snapshotLiveSettings', () => {
    it('takes the gate and retrace from the store and runs the live fit with both stages off', () => {
        const settings = snapshotLiveSettings(STORE_DEFAULTS);
        expect(settings.captureGate).toBe(STORE_DEFAULTS.captureGate);
        expect(settings.retrace).toBe(STORE_DEFAULTS.retrace);
        expect(settings.pipeline.captureGate).toEqual({ variant: 'pass-through' });
        expect(settings.pipeline.retrace).toEqual({ variant: 'pass-through' });
        expect(settings.pipeline.smoothing).toBe(STORE_DEFAULTS.smoothing);
        expect(settings.liveFit).toBe(false);
    });
});

describe('offerLiveSample', () => {
    it('records every offered sample and the head, but steps the retrace only on admitted ones', () => {
        const session = openLiveStrokeSession({ x: 0, y: 0, t: 0 }, liveSettings(), START_MS);
        const refused = { x: 1, y: 0, t: 8 };
        offerLiveSample(session, refused, START_MS + FRAME_MS);
        expect(session.capture).toHaveLength(2);
        expect(session.head).toBe(refused);
        expect(session.lastAdmitted).toEqual({ x: 0, y: 0, t: 0 });
        expect(session.retrace.kept).toHaveLength(1);

        const admitted = { x: 3, y: 0, t: 16 };
        offerLiveSample(session, admitted, START_MS + 2 * FRAME_MS);
        expect(session.lastAdmitted).toBe(admitted);
        expect(session.retrace.kept).toHaveLength(2);
    });

    it('opens with the first sample admitted', () => {
        const first = { x: 5, y: 5, t: 0 };
        const session = openLiveStrokeSession(first, liveSettings(), START_MS);
        expect(session.lastAdmitted).toBe(first);
        expect(liveVisiblePoints(session)).toEqual([first]);
    });
});

describe('ghosts', () => {
    it('joins each erased stretch to the stroke at the new kept end, and prunes them by age', () => {
        const capture = diagonalOutAndBack();
        const session = openLiveStrokeSession(capture[0], liveSettings(), START_MS);
        let seen = 0;
        capture.slice(1).forEach((sample, i) => {
            offerLiveSample(session, sample, START_MS + (i + 1) * FRAME_MS);
            if (session.ghosts.length === seen) return;
            seen = session.ghosts.length;
            const ghost = session.ghosts[seen - 1];
            const tip = session.retrace.kept[session.retrace.kept.length - 1];
            expect(ghost.points[0]).toEqual({ x: tip.x, y: tip.y });
            expect(ghost.points.length).toBeGreaterThanOrEqual(2);
        });
        expect(session.ghosts.length).toBeGreaterThan(0);

        const newest = session.ghosts[session.ghosts.length - 1].bornMs;
        pruneGhosts(session, newest + GHOST_LIFETIME_MS);
        expect(session.ghosts[session.ghosts.length - 1].bornMs).toBe(newest);
        pruneGhosts(session, newest + GHOST_LIFETIME_MS + 1);
        expect(session.ghosts).toEqual([]);
    });

    it('leaves no ghost behind a stroke that erases nothing', () => {
        expect(playCapture(loopCapture(), liveSettings()).ghosts).toEqual([]);
    });
});

describe('live fit', () => {
    it('refits the visible stroke on every admitted sample when on, and never when off', () => {
        const capture = diagonalOutAndBack();
        const off = playCapture(capture, liveSettings({ liveFit: false }));
        expect(off.liveFit).toBeNull();

        const on = playCapture(capture, liveSettings({ liveFit: true }));
        const visible = liveVisiblePoints(on);
        expect(on.liveFit).not.toBeNull();
        expect(on.liveFit?.raw).toEqual(visible);
        expect(on.liveFit?.correspondence).toHaveLength(visible.length);
    });

    it('has no fit while fewer than two points are visible', () => {
        const session = openLiveStrokeSession({ x: 0, y: 0, t: 0 }, liveSettings({ liveFit: true }), START_MS);
        expect(session.liveFit).toBeNull();
    });
});
